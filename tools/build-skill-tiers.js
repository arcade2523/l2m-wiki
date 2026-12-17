// 스킬 티어표 데이터: data/skill-groups.json 의 스킬 이름마다 거래소 스킬북을 찾아
// 아이콘·스킬북 이름·등급을 붙인다 → data/skill-tiers.json
// 실행: L2M_API_KEY=키 node tools/build-skill-tiers.js
const fs = require("fs");
const path = require("path");

const SRC = require("../data/skill-groups.json");
const API = "https://dev-api.plaync.com/l2m/v1.0";
const KEY = process.env.L2M_API_KEY;
if (!KEY) {
  console.error("L2M_API_KEY 환경변수가 없습니다.");
  process.exit(1);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function search(q, page = 1) {
  const r = await fetch(`${API}/market/items/search?${new URLSearchParams({ search_keyword: q, size: 30, page })}`, {
    headers: { Authorization: `Bearer ${KEY}` },
  });
  if (!r.ok) throw new Error(`${r.status} ${q}`);
  return r.json();
}
// 스킬북 이름 앞부분 → 무기 계열
const BOOK_CLASS = {
  "전투 기술서": "한손검", "이도류 비전서": "이도류", "암살 비급": "단검", "궁술 교본": "활", "마도서": "지팡이",
  "사제의 기록": "오브", "창술서": "창", "대검 전술서": "대검", "석궁 훈련서": "석궁", "마검 비술서": "체인소드",
  "세검 지도서": "레이피어", "마법 공학서": "매직캐논", "쌍도끼 전승서": "쌍도끼", "고대 영혼서": "소울 브레이커", "투사의 수기": "디스트로이어",
};
const classOf = (book, name) => {
  const p = Object.keys(BOOK_CLASS).find((k) => book.startsWith(k + " ("));
  if (p) return BOOK_CLASS[p];
  const m = name.match(/\((.+)\)$/); // 어쏘리티 (한손검)
  return m ? m[1] : "";
};
const norm = (s) => s.replace(/\s+/g, "").replace(/Ⅰ/g, "I").replace(/Ⅱ/g, "II").replace(/Ⅲ/g, "III");

// 스킬북 이름 "이도류 비전서 (크랙다운)" → 괄호 안이 스킬 이름
// 공지 표기와 스킬북 이름이 다른 것, 검색에 안 잡혀 ID로 직접 조회하는 것
const ALIAS = { "엔세스트럴 체인": "앤세스트럴 체인", 하이큐어: "하이 큐어" };
const FIXED_ID = { "루미너스 힐": 500362010, 헤일로: 500362014, "글로우 힐": 500363011, "그레이트 힐": 500363013 };
const GRADE_NO = { 신화: 6, 전설: 5, 영웅: 4, 희귀: 3 };

async function findBook(skill) {
  if (FIXED_ID[skill]) {
    const r = await fetch(`${API}/market/items/${FIXED_ID[skill]}`, { headers: { Authorization: `Bearer ${KEY}` } }).then((x) => x.json());
    return { item_id: r.item_id, item_name: r.item_name, image: r.image, grade: GRADE_NO[r.grade_name] };
  }
  skill = ALIAS[skill] || skill;
  const want = norm(skill);
  const tries = [skill, skill.replace(/\s+/g, "")];
  // "어쏘리티 (한손검)" 같은 이름은 괄호 앞 단어로 검색
  if (/\(/.test(skill)) tries.push(skill.split(" (")[0]);
  // "힐"처럼 결과가 넘치는 이름은 스킬북 이름 통째로
  for (const p of Object.keys(BOOK_CLASS)) tries.push(`${p} (${skill})`, `${p} (${skill.replace(/\s+/g, "")})`);
  for (const q of [...new Set(tries)]) {
    for (let page = 1; page <= 5; page++) {
      const r = await search(q, page);
      await sleep(80);
      const hit = (r.contents || []).find((x) => {
        const m = x.item_name.match(/\((.+)\)\s*$/);
        return (m && norm(m[1]) === want) || norm(x.item_name) === want;
      });
      if (hit) return hit;
      if (!r.pagination || page >= r.pagination.last_page) break;
    }
  }
  return null;
}

(async () => {
  const out = {};
  const missing = [];
  for (const [grade, groups] of Object.entries(SRC.groups)) {
    out[grade] = {};
    for (const [g, names] of Object.entries(groups)) {
      const list = [];
      for (const name of names) {
        const b = await findBook(name);
        if (!b) missing.push(`${grade}/${g}/${name}`);
        list.push(
          b
            ? { name, book: b.item_name, cls: classOf(b.item_name, name), item_id: b.item_id, grade: b.grade, image: b.image }
            : { name, cls: classOf("", name) }
        );
      }
      out[grade][g] = list;
      console.log(grade, g, list.map((x) => x.book || `×${x.name}`).join(", "));
    }
  }
  fs.writeFileSync(
    path.join(__dirname, "../data/skill-tiers.json"),
    JSON.stringify({ source: SRC.source, api: "Powered by PLAYNC Developers", groups: out }, null, 1) + "\n"
  );
  if (missing.length) console.warn("못 찾음:", missing.join(" / "));
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
