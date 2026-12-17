// 무기 티어표 데이터 만들기.
// 티어 구분: 리니지2M 공지 「프리 클래스 체인지 (전체) 상품 안내」(2026-12-09)의
// '상호 교체 가능 장비 목록' 무기 줄. 같은 줄 = 서로 교체되는 같은 티어. 위 줄일수록 높은 티어.
// 아이콘·등급·계열은 PLAYNC 개발자센터 API로 채운다.
// 실행: L2M_API_KEY=키 node tools/build-weapon-tiers.js → data/weapon-tiers.json
const fs = require("fs");
const path = require("path");

const SOURCE = {
  title: "[안내] 프리 클래스 체인지 (전체) 상품 안내 (전체 월드)",
  date: "2026-12-09",
  url: "https://lineage2m.plaync.com/board/notice/view?articleId=6b185ab8784f350278104ff6",
};

// 공지 순서 그대로(높은 티어 → 낮은 티어). 전설·영웅 구간만.
const TIERS = [
  ["다이너스티 소드", "다이너스티 듀얼 소드", "다이너스티 슬레이어", "다이너스티 보우", "다이너스티 스태프", "다이너스티 오브", "다이너스티 핼버드", "다이너스티 크로스보우", "다이너스티 버스터", "다이너스티 체인소드", "다이너스티 레이피어", "다이너스티 캐논", "다이너스티 트윈 액스", "다이너스티 소울 브레이커", "다이너스티 디스트로이어"],
  ["포가튼 블레이드", "페리 엘", "다인슬라이프", "드라코닉 보우", "아스트라페", "세이크리디움", "타이폰 스피어", "사룽가", "라바몬드 쏘우", "파이씰 체인소드", "미스틸테인", "바살트 캐논", "우콘바사라", "코스믹 블레이드", "가이아 크래셔"],
  ["칼라드볼그", "아스타로트", "나가스톰", "샤이드 보우", "임페리얼 스탭", "아르카나 오브", "세인트 스피어", "루드커터 크로스보우", "페더아이 버스터", "핀 인빈시블 체인소드", "베스페르 핀서", "인피니티 블래스터", "파라슈", "터미누스 에스트", "테네브리스"],
  ["신탁의 아크엔젤 블레이드", "신탁의 아크엔젤 듀얼 소드", "신탁의 아크엔젤 슬레이어", "신탁의 아크엔젤 보우", "신탁의 아크엔젤 스태프", "신탁의 아크엔젤 오브", "신탁의 아크엔젤 핼버드", "신탁의 아크엔젤 크로스보우", "신탁의 아크엔젤 버스터", "신탁의 아크엔젤 체인소드", "신탁의 아크엔젤 레이피어", "신탁의 아크엔젤 블래스터", "신탁의 아크엔젤 트윈 액스", "신탁의 아크엔젤 소울 브레이커", "신탁의 아크엔젤 디스트로이어"],
  ["가디언스 소드", "데스 로드 듀얼 소드", "플레임 브레이커", "플라즈마 보우", "블러디 네뷸라이트", "엘리시온", "아스칼론", "버스트 어벤져", "드래곤 슬레이어", "드래곤 헌터", "레바테인", "제피로스", "미티어 임팩트", "흐룬팅", "드래곤 스케일"],
  ["소드 오브 발할라", "마르딜의 분노", "소울세퍼레이터", "영혼의 활", "정령의 지팡이", "영혼의 눈", "핼버드", "소울 슈터", "헤븐즈 윙블레이드", "페인 오브 가드네스", "바리사다", "스코필드", "블러디 앵기쉬", "소드 오브 미라클", "다크 레기온", "크루마의 뿔", "카르니움 보우", "세계수의 가지", "드래곤 플레임 헤드", "탈룸 글레이브", "쏜 크로스보우", "카오스 브레이커", "그람", "오트클레르", "디바인 블래스터", "클라렌트", "태양의 심판자", "영혼의 검", "윙 디스트로이어", "영혼의 디스트로이어"],
  ["아크엔젤 블레이드", "아크엔젤 듀얼 소드", "아크엔젤 슬레이어", "아크엔젤 보우", "아크엔젤 스태프", "아크엔젤 오브", "아크엔젤 핼버드", "아크엔젤 크로스보우", "아크엔젤 버스터", "아크엔젤 체인소드", "아크엔젤 레이피어", "아크엔젤 블래스터", "아크엔젤 트윈 액스", "아크엔젤 소울 브레이커", "아크엔젤 디스트로이어"],
  ["시르 블레이드", "탈룸 듀얼 소드", "악마의 단검", "해저드 보우", "데이몬의 결정", "스타카토 퀸의 지팡이", "핸드 오브 카브리오", "랜시아", "둠 싱어", "티르빙", "불트강", "글로리어스", "둠 크러셔", "퓨리어스 버서커", "프로스트 바이트", "프로즌 크래셔"],
];

const API = "https://dev-api.plaync.com/l2m/v1.0";
const KEY = process.env.L2M_API_KEY;
if (!KEY) {
  console.error("L2M_API_KEY 환경변수가 없습니다.");
  process.exit(1);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(p, q = {}) {
  const r = await fetch(`${API}${p}?${new URLSearchParams(q)}`, { headers: { Authorization: `Bearer ${KEY}` } });
  if (!r.ok) throw new Error(`${r.status} ${p}`);
  return r.json();
}

// 공지 표기와 API 이름이 다르거나 검색 결과가 넘치는 무기
const ALIAS = { "프로스트 바이트": "프로스트바이트" };
const FIXED_ID = { 핼버드: 100730004 };

(async () => {
  const tiers = [];
  const missing = [];
  for (const names of TIERS) {
    const items = [];
    for (const name of names) {
      let id = FIXED_ID[name];
      if (!id) {
        const key = ALIAS[name] || name;
        const s = await call("/market/items/search", { search_keyword: key, size: 30 });
        id = (s.contents || []).find((x) => x.item_name === key)?.item_id;
        await sleep(100);
      }
      if (!id) {
        // 신탁의 아크엔젤 무기처럼 거래 불가 아이템은 API에 없다 → 이름만 표시
        missing.push(name);
        items.push({ name });
        continue;
      }
      const info = await call(`/market/items/${id}`);
      await sleep(100);
      items.push({
        name,
        item_id: id,
        grade: info.grade_name,
        category: info.trade_category_name,
        image: info.image,
      });
    }
    tiers.push(items);
    console.log(items.map((i) => `${i.name}(${i.grade || "?"}/${i.category || "?"})`).join(", "));
  }
  fs.writeFileSync(
    path.join(__dirname, "../data/weapon-tiers.json"),
    JSON.stringify({ source: SOURCE, api: "Powered by PLAYNC Developers", tiers }, null, 1) + "\n"
  );
  if (missing.length) console.warn("API에서 못 찾음:", missing.join(", "));
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
