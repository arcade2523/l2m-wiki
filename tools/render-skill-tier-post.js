// data/skill-tiers.json → 공략 글 content/guides/20261217-skill-tier.md
// 줄 순서·이름(사용자 결정 2026-12-17, 표는 맨 위가 가장 좋은 줄):
// - 공지 그룹 1이 맨 위. 신화는 4차~1차 신화, 전설은 11전설~1~3전설처럼 게임에서 부르는 이름으로.
// - 신화 그룹 5~7(어쏘리티·디그니티·올마이티)은 공통 스킬이라 뺀다. 줄 아래 '공지 그룹 N' 표시는 하지 않는다.
// 실행: node tools/render-skill-tier-post.js (API 키 필요 없음)
const fs = require("fs");
const pick = require("./tier-picker");
const path = require("path");

const data = require("../data/skill-tiers.json");
const OUT = path.join(__dirname, "../content/guides/20261217-skill-tier.md");
const COLS = ["한손검", "이도류", "단검", "활", "지팡이", "오브", "창", "석궁", "대검", "체인소드", "레이피어", "매직캐논", "쌍도끼", "소울 브레이커", "디스트로이어"];
const GCLS = { 신화: "g6", 전설: "g5", 영웅: "g4" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const short = (n) => n.replace(/\s*\((한손검|이도류|단검|활|지팡이|오브|창|대검|석궁|체인소드|레이피어|매직캐논|쌍도끼|소울 브레이커|디스트로이어)\)$/, "");

// 등급별로 [공지 그룹 번호, 줄 이름]을 위에서부터
const ROWS = {
  신화: [[1, "4차 신화"], [2, "3차 신화"], [3, "2차 신화"], [4, "1차 신화"]],
  전설: [[1, "10전설"], [2, "9전설"], [3, "8전설"], [4, "6~7전설"], [5, "5전설"], [6, "4전설"], [7, "1~3전설"]],
  영웅: [[1, "영웅 1티어", "9영스"], [2, "영웅 2티어"], [3, "영웅 3티어"], [4, "영웅 4티어"], [5, "영웅 5티어"], [6, "영웅 6티어"]],
};
const counts = {};
function table(grade) {
  const groups = data.groups[grade];
  counts[grade] = ROWS[grade].length;
  const g = GCLS[grade];
  const rows = ROWS[grade].map(([num, label, note]) => {
    const cells = COLS.map(() => []);
    for (const s of groups[num]) {
      const c = COLS.indexOf(s.cls);
      if (c >= 0) cells[c].push(s);
    }
    const head = `<div class="wt-tier ${g}"><b>${label}</b>${note ? `<small>${note}</small>` : ""}</div>`;
    const tds = cells
      .map(
        (list, ci) =>
          `<div class="wt-cell ac${ci}">${list
            .map(
              (s) =>
                `<span class="wt-item ${g}" title="${esc(s.book || s.name)}"><img src="${esc(s.image)}" alt="${esc(s.book || s.name)}" loading="lazy" width="40" height="40"><em>${esc(short(s.name))}</em></span>`
            )
            .join("")}</div>`
      )
      .join("");
    return `<div class="wt-row">${head}${tds}</div>`;
  });
  const headRow = `<div class="wt-row wt-headrow"><div class="wt-tier"></div>${COLS.map((c, ci) => `<div class="wt-cell wt-col ac${ci}">${c}</div>`).join("")}</div>`;
  return `<div class="wt-scroll"><div class="wt wt-skill">${headRow}${rows.join("")}</div></div>`;
}

const tMyth = table("신화");
const tLeg = table("전설");
const tHero = table("영웅");

const md = `---
title: 리니지2M 스킬 티어표 — 신화·전설·영웅 15계열 스킬, 공식 클래스 체인지 그룹 기준
date: 2026-12-17
category: 정보
summary: 리니지2M 공식 공지(프리 클래스 체인지 교체 가능 스킬 목록)의 그룹을 기준으로 신화·전설·영웅 스킬을 티어별로 정리했습니다. 같은 줄의 스킬은 클래스 체인지 때 서로 교체되는 같은 그룹입니다.
---

내 스킬이 다른 계열의 어떤 스킬과 같은 급인지 한눈에 보이도록 정리했습니다. 기준은 리니지2M 공식 공지에 나온 **클래스 체인지 교체 가능 스킬 목록**입니다. 같은 줄의 스킬은 클래스 체인지 때 서로 바꿀 수 있는 같은 그룹입니다.

> **보는 법**
> - 등급마다 **맨 위 줄이 가장 좋은 스킬**입니다.
> - 신화는 4차 신화부터 1차 신화까지, 전설은 10전설부터 1~3전설까지 게임에서 부르는 이름으로 적었습니다. 영웅은 1티어부터 6티어까지입니다.
> - 아래 **내 직업 스킬 보기**에서 계열을 고르면 그 계열 스킬만 크게 보입니다. 처음에는 15계열 전체 표가 보이고, '전체 표'를 누르면 다시 전체로 돌아옵니다(가로 줄 하나가 같은 급).
> - 아이콘은 스킬북 그림이라 같은 계열·등급이면 모양이 같습니다. 스킬은 아래 이름으로 구분하세요.

<div class="ap">${pick("내 직업 스킬 보기", COLS, "스킬")}<div class="ap-body"><h2>신화 스킬</h2>${tMyth}<h2>전설 스킬</h2>${tLeg}<h2>영웅 스킬</h2>${tHero}</div></div>

## 티어 구분 기준

티어는 리니지2M 공지 「${data.source.title}」(${data.source.date})의 **교체 가능 스킬 목록(오리진 월드)** 그룹을 옮겼습니다.

- 공지 원문: <${data.source.url}>
- 등급마다 공지의 그룹 1을 맨 위에 두었습니다. 신화 4차~1차는 공지 그룹 1~4, 전설 10전설~1~3전설은 공지 그룹 1~7, 영웅 1~6티어는 공지 그룹 1~6입니다.
- 신화 그룹 5~7(어쏘리티·디그니티·올마이티)은 모든 계열에 같은 이름으로 있는 공통 스킬이라 표에서 뺐습니다.
- 1~3전설(공지 그룹 7)은 공지에 "그룹 1~6을 제외한 모든 전설 스킬"이라고만 적혀 있습니다. 거래소 API에서 계열마다 전설 스킬북을 모두 찾아, 그룹 1~6과 마스터리 스킬을 뺀 나머지를 넣었습니다. 계열마다 3개씩, 모두 45개입니다.
- 6~7전설(공지 그룹 4)은 계열마다 스킬이 두 개씩이라 한 칸에 두 개가 들어갑니다.
- 영웅 6티어(공지 그룹 6)도 공지에 "그룹 1~5를 제외한 모든 영웅 스킬"이라고만 적혀 있어, 같은 방법으로 그룹 1~5와 '기타' 그룹을 뺀 나머지를 넣었습니다. 계열마다 4개씩, 모두 60개입니다.
- 마스터리 스킬(임페리얼·로얄·레전더리·그랜드 등)과 영웅 '기타 2'(마스터 오브 컴뱃·마인드 오브 챔피언 등)처럼 '기타'로 묶인 그룹은 표에서 뺐습니다.

<p class="wt-credit">스킬북 아이콘·등급 정보: Powered by PLAYNC Developers</p>
`;

fs.writeFileSync(OUT, md);
console.log("작성:", path.relative(process.cwd(), OUT), counts);
