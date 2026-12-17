// data/skill-tiers.json → 공략 글 content/guides/20261217-skill-tier.md
// 티어(사용자 결정 2026-12-17, 표는 1티어가 맨 위):
// - 전설·영웅: 공지 그룹 번호를 거꾸로(가장 큰 그룹 번호가 1티어)
// - 신화: 공통 스킬 그룹 5~7(어쏘리티·디그니티·올마이티)은 빼고, 그룹 1이 1티어 ~ 그룹 4가 4티어
// 실행: node tools/render-skill-tier-post.js (API 키 필요 없음)
const fs = require("fs");
const path = require("path");

const data = require("../data/skill-tiers.json");
const OUT = path.join(__dirname, "../content/guides/20261217-skill-tier.md");
const COLS = ["한손검", "이도류", "단검", "활", "지팡이", "오브", "창", "석궁", "대검", "체인소드", "레이피어", "매직캐논", "쌍도끼", "소울 브레이커", "디스트로이어"];
const GCLS = { 신화: "g6", 전설: "g5", 영웅: "g4" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const short = (n) => n.replace(/\s*\((한손검|이도류|단검|활|지팡이|오브|창|대검|석궁|체인소드|레이피어|매직캐논|쌍도끼|소울 브레이커|디스트로이어)\)$/, "");

const EXCLUDE = { 신화: [5, 6, 7] }; // 모든 계열 공통 스킬
const ASCENDING = { 신화: true }; // 그룹 번호 그대로 = 티어 번호
const counts = {};
function table(grade) {
  const groups = data.groups[grade];
  const nums = Object.keys(groups)
    .map(Number)
    .filter((n) => !(EXCLUDE[grade] || []).includes(n))
    .sort((a, b) => (ASCENDING[grade] ? a - b : b - a));
  counts[grade] = nums.length;
  const g = GCLS[grade];
  const rows = nums.map((num, i) => {
    const cells = COLS.map(() => []);
    for (const s of groups[num]) {
      const c = COLS.indexOf(s.cls);
      if (c >= 0) cells[c].push(s);
    }
    const head = `<div class="wt-tier ${g}"><b>${grade} ${i + 1}티어</b><small>공지 그룹 ${num}</small></div>`;
    const tds = cells
      .map(
        (list) =>
          `<div class="wt-cell">${list
            .map(
              (s) =>
                `<span class="wt-item ${g}" title="${esc(s.book || s.name)}"><img src="${esc(s.image)}" alt="${esc(s.book || s.name)}" loading="lazy" width="40" height="40"><em>${esc(short(s.name))}</em></span>`
            )
            .join("")}</div>`
      )
      .join("");
    return `<div class="wt-row">${head}${tds}</div>`;
  });
  const headRow = `<div class="wt-row wt-headrow"><div class="wt-tier"></div>${COLS.map((c) => `<div class="wt-cell wt-col">${c}</div>`).join("")}</div>`;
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
> - 티어는 등급마다 따로 셉니다. **1티어가 그 등급에서 가장 높은 티어**이고, 표에서 맨 위 줄입니다.
> - 신화는 1~${counts["신화"]}티어, 전설은 1~${counts["전설"]}티어, 영웅은 1~${counts["영웅"]}티어입니다.
> - 가로 줄 하나가 한 티어이고, 세로 칸은 무기 계열입니다. 표가 넓으니 옆으로 밀어서 보세요.
> - 아이콘은 스킬북 그림이라 같은 계열·등급이면 모양이 같습니다. 스킬은 아래 이름으로 구분하세요.

## 신화 스킬

${tMyth}

## 전설 스킬

${tLeg}

## 영웅 스킬

${tHero}

## 티어 구분 기준

티어는 리니지2M 공지 「${data.source.title}」(${data.source.date})의 **교체 가능 스킬 목록(오리진 월드)** 그룹을 옮겼습니다.

- 공지 원문: <${data.source.url}>
- 공지는 그룹 번호만 매겨 두었고, 어느 그룹이 더 좋은지는 적혀 있지 않습니다. 이 글의 순서는 다음과 같이 정했습니다. 줄마다 원래 공지의 그룹 번호도 함께 적었습니다.
  - 전설·영웅: **그룹 번호가 클수록 높은 티어**로 보고 거꾸로 매겼습니다.
  - 신화: 그룹 1이 1티어, 그룹 4가 4티어입니다.
- 신화 그룹 5~7(어쏘리티·디그니티·올마이티)은 모든 계열에 같은 이름으로 있는 공통 스킬이라 표에서 뺐습니다.
- 전설 1티어(공지 그룹 7)는 공지에 "그룹 1~6을 제외한 모든 전설 스킬"이라고만 적혀 있습니다. 거래소 API에서 계열마다 전설 스킬북을 모두 찾아, 그룹 1~6과 마스터리 스킬을 뺀 나머지를 넣었습니다. 계열마다 3개씩, 모두 45개입니다.
- 전설 4티어(공지 그룹 4)는 계열마다 스킬이 두 개씩이라 한 칸에 두 개가 들어갑니다.
- "그룹 1~5를 제외한 모든 영웅 스킬"(영웅 그룹 6)과, 마스터리 스킬(임페리얼·로얄·레전더리·그랜드 등)을 묶은 '기타' 그룹은 표에서 뺐습니다.

<p class="wt-credit">스킬북 아이콘·등급 정보: Powered by PLAYNC Developers</p>
`;

fs.writeFileSync(OUT, md);
console.log("작성:", path.relative(process.cwd(), OUT), counts);
