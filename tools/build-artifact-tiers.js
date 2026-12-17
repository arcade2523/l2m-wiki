// 아티팩트 티어표 데이터: data/artifact-groups.json 의 카드("스킬:유형")마다
// 거래소에서 카드(아이콘·등급)와 그 스킬의 스킬북(→ 무기 계열)을 찾는다 → data/artifact-tiers.json
// 실행: L2M_API_KEY=키 node tools/build-artifact-tiers.js
const fs = require("fs");
const path = require("path");

const SRC = require("../data/artifact-groups.json");
const API = "https://dev-api.plaync.com/l2m/v1.0";
const KEY = process.env.L2M_API_KEY;
if (!KEY) {
  console.error("L2M_API_KEY 환경변수가 없습니다.");
  process.exit(1);
}
const BOOK_CLASS = {
  "전투 기술서": "한손검", "이도류 비전서": "이도류", "암살 비급": "단검", "궁술 교본": "활", "마도서": "지팡이",
  "사제의 기록": "오브", "창술서": "창", "대검 전술서": "대검", "석궁 훈련서": "석궁", "마검 비술서": "체인소드",
  "세검 지도서": "레이피어", "마법 공학서": "매직캐논", "쌍도끼 전승서": "쌍도끼", "고대 영혼서": "소울 브레이커", "투사의 수기": "디스트로이어",
};
const GRADE_NO = { 신화: 6, 전설: 5, 영웅: 4 };
const norm = (s) => s.replace(/\s+/g, "").replace(/Ⅰ/g, "I").replace(/Ⅱ/g, "II").replace(/Ⅲ/g, "III").replace(/Ⅳ/g, "IV");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cache = new Map();
async function searchAll(q) {
  if (cache.has(q)) return cache.get(q);
  const rows = [];
  for (let page = 1; page <= 8; page++) {
    const r = await fetch(`${API}/market/items/search?${new URLSearchParams({ search_keyword: q, size: 30, page })}`, {
      headers: { Authorization: `Bearer ${KEY}` },
    }).then((x) => x.json());
    await sleep(60);
    rows.push(...(r.contents || []));
    if (!r.pagination || page >= r.pagination.last_page) break;
  }
  cache.set(q, rows);
  return rows;
}

// 아티팩트 카드 아이콘은 등급마다 한 장이라, 거래소에 없는 카드도 등급 아이콘을 쓴다
const ICON = (g) => `https://assets.playnccdn.com/gamedata/powerbook/l2m/icon/Icon_128/Item/Icon_Item_Usable_ArtifactCard_0${g}.png`;

async function lookup(card, grade) {
  const skill = card.split(":")[0];
  // 카드 이름 통째로 먼저(짧은 스킬 이름은 검색 결과가 넘쳐서), 그다음 스킬 이름으로
  const rows = [...(await searchAll(card)), ...(await searchAll(skill))];
  const want = norm(card);
  const hit = rows.find((x) => norm(x.item_name) === want && x.grade === GRADE_NO[grade]) || rows.find((x) => norm(x.item_name) === want);
  const book = rows.find((x) => {
    const m = x.item_name.match(/^(.+?) \((.+)\)$/);
    return m && BOOK_CLASS[m[1]] && norm(m[2]) === norm(skill);
  });
  let cls = book ? BOOK_CLASS[book.item_name.match(/^(.+?) \(/)[1]] : "";
  if (!cls) {
    for (const [pre, c] of Object.entries(BOOK_CLASS)) {
      const r = await searchAll(`${pre} (${skill})`);
      if (r.some((x) => norm(x.item_name) === norm(`${pre} (${skill})`))) {
        cls = c;
        break;
      }
    }
  }
  return { card, skill, cls, item_id: hit ? hit.item_id : null, image: ICON(GRADE_NO[grade]), listed: !!hit };
}

(async () => {
  const out = {};
  const missing = [];
  for (const [grade, groups] of Object.entries(SRC.groups)) {
    out[grade] = {};
    for (const [g, cards] of Object.entries(groups)) {
      const list = [];
      for (const c of cards) {
        const r = await lookup(c, grade);
        if (!r.listed || !r.cls) missing.push(`${grade}/${g}/${c}${r.listed ? "" : " [거래소에 카드 없음]"}${r.cls ? "" : " [계열 모름]"}`);
        list.push(r);
      }
      out[grade][g] = list;
      const per = {};
      list.forEach((x) => (per[x.cls] = (per[x.cls] || 0) + 1));
      console.log(grade, g, list.length, JSON.stringify(per));
    }
  }
  fs.writeFileSync(
    path.join(__dirname, "../data/artifact-tiers.json"),
    JSON.stringify({ source: SRC.source, api: "Powered by PLAYNC Developers", groups: out }, null, 1) + "\n"
  );
  if (missing.length) console.warn("확인 필요:\n" + missing.join("\n"));
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
