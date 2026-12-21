// 주간 거래소 시세 기록기.
// data/prices/watchlist.json 의 아이템을 PLAYNC 개발자센터 리니지2M API로 조회해
// data/prices/history.json 에 오늘 날짜(KST) 스냅샷 하나를 추가한다. 같은 날 다시 돌리면 그날 것을 덮어쓴다.
//
// 실행: L2M_API_KEY=발급받은키 node tools/fetch-prices.js
//   --probe "검색어"  : 기록하지 않고 검색 결과만 출력(목록 정할 때 사용)
//
// 데이터 출처 표기 의무: 페이지 하단에 "Powered by PLAYNC Developers"
const fs = require("fs");
const path = require("path");

const API = "https://dev-api.plaync.com/l2m/v1.0";
const KEY = process.env.L2M_API_KEY;
const ROOT = path.join(__dirname, "..");
const WATCH = path.join(ROOT, "data/prices/watchlist.json");
const HIST = path.join(ROOT, "data/prices/history.json");

if (!KEY) {
  console.error("L2M_API_KEY 환경변수가 없습니다.");
  process.exit(1);
}

let calls = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(p, params = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null)
  ).toString();
  const url = `${API}${p}${qs ? "?" + qs : ""}`;
  for (let attempt = 1; attempt <= 8; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(20000) });
    } catch (e) {
      // 네트워크 끊김(fetch failed)·시간 초과는 점점 길게 쉬고 다시
      if (attempt === 8) throw new Error(`${e.message} ${p} ${qs}`);
      await sleep(3000 * attempt);
      continue;
    }
    if (res.ok) return res.json();
    const body = await res.text();
    if (res.status === 401 || attempt === 8) {
      throw new Error(`${res.status} ${p} ${body.slice(0, 200)}`);
    }
    await sleep(1000 * attempt);
  }
}

// 검색어 하나의 결과 전부(페이지 넘김). 서버 미지정 = 전체 서버.
async function searchAll(keyword) {
  const rows = [];
  // 한 쪽 최대 30줄(size를 키워도 30). 장비는 22월드×강화 수치라 40쪽이 넘으므로 끝까지 읽는다(상한 10000줄).
  for (let page = 1; page <= 340; page++) {
    const r = await call("/market/items/search", { search_keyword: keyword, page, size: 30 });
    calls++;
    rows.push(...(r.contents || []));
    if (!r.pagination || page >= r.pagination.last_page) break;
    await sleep(300);
  }
  return rows;
}

const kstDate = () =>
  new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

// 가격 통계의 now/min/max 는 {unit_price} 또는 서버별 맵일 수 있어 둘 다 처리
function price(v) {
  if (!v) return null;
  if (typeof v.unit_price === "number") return v.unit_price;
  const vals = Object.values(v).map((x) => x && x.unit_price).filter((n) => typeof n === "number");
  return vals.length ? Math.min(...vals) : null;
}

async function probe(keyword) {
  if (keyword === "__raw") {
    // API 구조 확인용: 검색 한 줄 원본, 서버 목록 후보 주소
    const ws = await call("/market/servers");
    console.log("WORLDS", ws.map((w) => `${w.world_name}:${w.world_id}:${w.servers.length}`).join(","));
    for (const q of [{ size: 100 }, { size: 1000 }, { size: 30, server_id: 1011 }, { size: 30, enchant_level: 7 }, { size: 30, server_id: 1011, enchant_level: 7 }]) {
      try {
        const r = await call("/market/items/search", { search_keyword: "다이너스티 소드", page: 1, ...q });
        console.log("Q", JSON.stringify(q), "got", r.contents.length, JSON.stringify(r.pagination), [...new Set(r.contents.map((x) => x.server_name))].slice(0, 5).join("/"), [...new Set(r.contents.map((x) => x.enchant_level))].join("/"));
      } catch (e) { console.log("Q", JSON.stringify(q), "x", e.message.slice(0, 150)); }
    }
    const st = await call("/market/items/100120003/price", { enchant_level: 7 }).catch(e => e.message);
    console.log("PRICE", JSON.stringify(st).slice(0, 3000));
    return;
  }
  if (keyword.startsWith("__icons ")) {
    // 아이콘 주소 찾기: "__icons 이름|이름|..." → 검색 1쪽만 읽어 이름이 같은 줄의 item_id·등급·이미지를 출력
    for (const name of keyword.slice(8).split("|").map((s) => s.trim()).filter(Boolean)) {
      try {
        const r = await call("/market/items/search", { search_keyword: name, page: 1, size: 30 });
        const rows = r.contents || [];
        const hit = rows.find((x) => x.item_name === name) || rows.find((x) => x.item_name.startsWith(name));
        console.log(hit ? `ICON\t${name}\t${hit.item_name}\t${hit.item_id}\t${hit.grade}\t${hit.image}`
          : `NONE\t${name}\t${[...new Set(rows.map((x) => x.item_name))].slice(0, 4).join(" / ")}`);
      } catch (e) { console.log(`ERR\t${name}\t${e.message.slice(0, 120)}`); }
      await sleep(250);
    }
    return;
  }
  const rows = await searchAll(keyword);
  // 이름·강화별로 묶어 매물 있는 서버 수만 요약
  const g = new Map();
  for (const r of rows) {
    const k = `${r.item_id}\t${r.grade}\t${r.item_name}\t+${r.enchant_level}`;
    if (!g.has(k)) g.set(k, { n: 0, listed: 0, low: null });
    const x = g.get(k);
    x.n++;
    if (r.now_min_unit_price > 0) {
      x.listed++;
      x.low = x.low == null ? r.now_min_unit_price : Math.min(x.low, r.now_min_unit_price);
    }
  }
  for (const [k, x] of g) console.log(`${k}\t서버 ${x.n}\t매물 ${x.listed}\t최저 ${x.low ?? "-"}`);
  console.log(`총 ${rows.length}건`);
}

// 수집 목록: 사이트 관리자 화면에서 고치는 수파베이스 표(price_watch)를 먼저 쓰고, 못 읽으면 watchlist.json.
// kind → 강화 범위: 무기 +7 이상, 방어구 +5 이상, 장신구 +0 이상 전부, 장비(+0) = +0만, 소모품 = 전부
const DB = "https://emcahtrzhbnyptosmvwd.supabase.co", DBKEY = "sb_publishable_WceQ_7rzIUU_QQ63DLcm3Q_GR0Ssqdp"; // 공개용 키(사이트에 이미 들어 있음)
async function loadWatch() {
  try {
    const res = await fetch(`${DB}/rest/v1/price_watch?select=keyword,grp,kind,featured&active=eq.true&order=sort.asc,id.asc`, { headers: { apikey: DBKEY } });
    if (!res.ok) throw new Error(res.status);
    const rows = await res.json();
    if (!rows.length) throw new Error("빈 목록");
    console.log(`수집 목록: 관리자 표 ${rows.length}종`);
    return rows.map((r) => ({
      keyword: r.keyword,
      group: r.grp || r.kind,
      featured: r.featured,
      ...(r.kind === "무기" ? { minEnchant: 7 } : r.kind === "방어구" ? { minEnchant: 5 } : r.kind === "장신구" ? { minEnchant: 0 } : r.kind === "장비(+0)" ? { enchant: [0] } : {}),
    }));
  } catch (e) {
    console.warn("관리자 표를 못 읽어 watchlist.json 사용:", e.message);
    return JSON.parse(fs.readFileSync(WATCH, "utf8")).items;
  }
}

async function main() {
  const i = process.argv.indexOf("--probe");
  if (i > -1) return probe(process.argv[i + 1] || "");

  const watch = await loadWatch();
  const hist = fs.existsSync(HIST)
    ? JSON.parse(fs.readFileSync(HIST, "utf8"))
    : { items: {}, snapshots: [] };

  const date = kstDate();
  const prices = {};
  const missing = [];

  // 월드 목록(본서버·신섭 구분은 페이지에서)
  const worlds = await call("/market/servers");
  calls++;
  hist.worlds = worlds.map((w) => ({ id: w.world_id, name: w.world_name }));

  // 검색은 월드마다 (아이템, 강화) 한 줄씩 돌려준다: now_min_unit_price = 그 월드 현재 최저가, avg_unit_price = 평균 거래가.
  // 월드별 값을 그대로 저장하고, 본서버·신섭·전체 묶음 계산은 페이지에서 한다.
  for (const w of watch) {
    const want = (lv) =>
      w.enchant?.length ? w.enchant.includes(lv) : w.minEnchant != null ? lv >= w.minEnchant : true;
    let found;
    try {
      found = await searchAll(w.keyword);
    } catch (e) {
      console.warn("검색 실패(건너뜀):", w.keyword, e.message);
      missing.push(w.keyword);
      continue;
    }
    const rows = found.filter((r) => r.item_name === w.keyword && want(r.enchant_level));
    if (!rows.length) missing.push(w.keyword);
    const groups = new Map();
    for (const r of rows) {
      const key = `${r.item_id}+${r.enchant_level}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    for (const [key, rs] of groups) {
      const r = rs[0];
      hist.items[key] = {
        item_id: r.item_id,
        name: r.item_name,
        enchant: r.enchant_level,
        grade: r.grade,
        image: r.image,
        group: w.group || "",
      };
      const per = {};
      for (const x of rs) {
        const now = x.now_min_unit_price > 0 ? x.now_min_unit_price : null;
        const avg = x.avg_unit_price > 0 ? x.avg_unit_price : null;
        if (now != null || avg != null) per[x.server_id] = [now, avg];
      }
      if (Object.keys(per).length) prices[key] = { w: per };
    }
    await sleep(150);
  }

  hist.snapshots = hist.snapshots.filter((s) => s.date !== date);
  hist.snapshots.push({ date, prices });
  hist.snapshots.sort((a, b) => a.date.localeCompare(b.date));
  hist.updated = new Date().toISOString();
  hist.watch = watch.map((w) => ({ keyword: w.keyword, group: w.group, featured: !!w.featured }));
  hist.missing = missing;
  hist.source = "Powered by PLAYNC Developers";

  fs.mkdirSync(path.dirname(HIST), { recursive: true });
  fs.writeFileSync(HIST, JSON.stringify(hist, null, 1) + "\n");
  console.log(`${date}: ${Object.keys(prices).length}개 기록, API 호출 ${calls}건`);
  if (missing.length) console.warn("검색 결과 없음:", missing.join(", "));
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
