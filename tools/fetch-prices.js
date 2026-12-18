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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(p, params = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null)
  ).toString();
  const url = `${API}${p}${qs ? "?" + qs : ""}`;
  for (let attempt = 1; attempt <= 5; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
    } catch (e) {
      // 네트워크 끊김(fetch failed)은 잠시 쉬고 다시
      if (attempt === 5) throw e;
      await sleep(2000 * attempt);
      continue;
    }
    if (res.ok) return res.json();
    const body = await res.text();
    if (res.status === 401 || attempt === 5) {
      throw new Error(`${res.status} ${p} ${body.slice(0, 200)}`);
    }
    await sleep(1000 * attempt);
  }
}

// 검색어 하나의 결과 전부(페이지 넘김). 서버 미지정 = 전체 서버.
async function searchAll(keyword) {
  const rows = [];
  for (let page = 1; page <= 10; page++) {
    const r = await call("/market/items/search", { search_keyword: keyword, page, size: 30 });
    rows.push(...(r.contents || []));
    if (!r.pagination || page >= r.pagination.last_page) break;
    await sleep(150);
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

async function main() {
  const i = process.argv.indexOf("--probe");
  if (i > -1) return probe(process.argv[i + 1] || "");

  const watch = JSON.parse(fs.readFileSync(WATCH, "utf8")).items;
  const hist = fs.existsSync(HIST)
    ? JSON.parse(fs.readFileSync(HIST, "utf8"))
    : { items: {}, snapshots: [] };

  const date = kstDate();
  const prices = {};
  const missing = [];

  // 검색은 서버마다 한 줄씩 돌려주므로 (아이템, 강화) 묶음으로 모으고,
  // 시세는 서버를 지정하지 않은 가격 통계(전체 서버 합산)로 기록한다.
  for (const w of watch) {
    const rows = (await searchAll(w.keyword)).filter(
      (r) => r.item_name === w.keyword && (!w.enchant?.length || w.enchant.includes(r.enchant_level))
    );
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
      let stat = null;
      try {
        stat = await call(`/market/items/${r.item_id}/price`, { enchant_level: r.enchant_level });
      } catch (e) {
        console.warn("가격 통계 실패:", key, e.message);
      }
      const listed = rs.filter((x) => x.now_min_unit_price > 0).length;
      prices[key] = {
        now: price(stat?.now), // 전체 서버 현재 최저가
        avg: price(stat?.avg), // 서버별 평균 거래가의 평균
        min: price(stat?.min),
        max: price(stat?.max),
        listed, // 현재 매물이 있는 서버(월드) 수
      };
      await sleep(150);
    }
    await sleep(150);
  }

  hist.snapshots = hist.snapshots.filter((s) => s.date !== date);
  hist.snapshots.push({ date, prices });
  hist.snapshots.sort((a, b) => a.date.localeCompare(b.date));
  hist.updated = new Date().toISOString();
  hist.source = "Powered by PLAYNC Developers";

  fs.mkdirSync(path.dirname(HIST), { recursive: true });
  fs.writeFileSync(HIST, JSON.stringify(hist, null, 1) + "\n");
  console.log(`${date}: ${Object.keys(prices).length}개 기록`);
  if (missing.length) console.warn("검색 결과 없음:", missing.join(", "));
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
