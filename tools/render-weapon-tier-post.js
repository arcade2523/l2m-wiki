// data/weapon-tiers.json → 공략 글 content/guides/20261217-weapon-tier.md
// 표는 맨 위가 가장 높은 티어, 맨 아래가 가장 낮은 티어(아래에서 위로 올라가며 읽는다).
// 실행: node tools/render-weapon-tier-post.js (API 키 필요 없음)
const fs = require("fs");
const pick = require("./tier-picker");
const path = require("path");

const data = require("../data/weapon-tiers.json");
const OUT = path.join(__dirname, "../content/guides/20261217-weapon-tier.md");

// 공지에 적힌 계열 순서
const COLS = ["한손검", "이도류", "단검", "활", "지팡이", "오브", "창", "석궁", "대검", "체인소드", "레이피어", "매직캐논", "쌍도끼", "소울 브레이커", "디스트로이어"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// 티어 번호는 등급마다 따로 센다: 그 등급에서 가장 좋은 줄이 1티어(전설 1~3티어, 영웅 1~4티어)
const gradeOf = (items) => items.map((x) => x.grade).find(Boolean) || "";
const seen = {};
const tierNos = data.tiers.map((items) => (seen[gradeOf(items)] = (seen[gradeOf(items)] || 0) + 1));
const counts = { ...seen };
const rows = data.tiers.map((items, i) => {
  const tierNo = tierNos[i];
  const cells = COLS.map(() => []);
  items.forEach((it, j) => {
    // API 정보가 없는 무기는 공지 순서 = 계열 순서로 배치
    const col = it.category ? COLS.indexOf(it.category) : j;
    cells[col >= 0 ? col : j].push(it);
  });
  const grades = [...new Set(items.map((x) => x.grade).filter(Boolean))];
  const grade = grades[0] || "";
  const gcls = grade === "전설" ? "g5" : grade === "영웅" ? "g4" : "g0";
  const label = items[0].name.split(" ")[0] === "다이너스티" ? "다이너스티" : "";
  const head = `<div class="wt-tier ${gcls}"><b>${grade} ${tierNo}티어</b>${label ? `<small>${label}</small>` : ""}</div>`;
  const tds = cells
    .map((list, ci) =>
      `<div class="wt-cell ac${ci}">${list
        .map((it) =>
          it.image
            ? `<span class="wt-item ${gcls}" title="${esc(it.name)}"><img src="${esc(it.image)}" alt="${esc(it.name)}" loading="lazy" width="48" height="48"><em>${esc(it.name)}</em></span>`
            : `<span class="wt-item noimg" title="${esc(it.name)}"><i>?</i><em>${esc(it.name)}</em></span>`
        )
        .join("")}</div>`
    )
    .join("");
  return `<div class="wt-row">${head}${tds}</div>`;
});

const headRow = `<div class="wt-row wt-headrow"><div class="wt-tier"></div>${COLS.map((c, ci) => `<div class="wt-cell wt-col ac${ci}">${c}</div>`).join("")}</div>`;
const table = `<div class="ap">${pick("내 직업 무기 보기", COLS, "무기")}<div class="ap-body"><div class="wt-scroll"><div class="wt">${headRow}${rows.join("")}</div></div></div></div>`;

const md = `---
title: 리니지2M 무기 티어표 — 전설·영웅 15계열 무기, 공식 클래스 체인지 기준
date: 2026-12-17
category: 정보
summary: 리니지2M 공식 공지(프리 클래스 체인지 상호 교체 장비 목록)를 기준으로 전설·영웅 무기를 티어별로 정리했습니다. 같은 줄의 무기는 클래스 체인지 때 서로 교체되는 같은 티어입니다. 15계열 무기 아이콘으로 한눈에 비교할 수 있습니다.
---

내 무기가 다른 계열의 어떤 무기와 같은 급인지 한눈에 보이도록 정리했습니다. 기준은 리니지2M 공식 공지에 나온 **클래스 체인지 상호 교체 장비 목록**입니다. 같은 줄에 있는 무기는 클래스 체인지 때 서로 바꿀 수 있는 같은 티어입니다.

> **보는 법**
> - 티어는 등급마다 따로 셉니다. **1티어가 그 등급에서 가장 좋은 무기**입니다. 전설은 1~${counts["전설"]}티어, 영웅은 1~${counts["영웅"]}티어입니다.
> - 표는 위쪽일수록 좋은 무기입니다. 맨 위가 전설 1티어, 맨 아래가 영웅 ${counts["영웅"]}티어입니다.
> - 아래 **내 직업 무기 보기**에서 계열을 고르면 그 계열 무기만 티어별로 크게 보입니다. 처음에는 15계열 전체 표가 보이고, '전체 표'를 누르면 다시 전체로 돌아옵니다(가로 줄 하나가 한 티어).
> - 한 칸에 무기가 두 개면 그 계열은 같은 티어 무기가 두 종류라는 뜻입니다.
> - 이름 색은 등급입니다. 보라색은 전설, 빨간색은 영웅입니다.

${table}

## 티어 구분 기준

티어는 리니지2M 공지 「${data.source.title}」(${data.source.date})의 **상호 교체 가능 장비 목록**에서 무기 줄을 그대로 옮겼습니다. 공지에 위에서부터 적힌 순서가 높은 티어입니다. 이 글에는 전설과 영웅 등급 구간만 담았습니다.

- 공지 원문: <${data.source.url}>
- 공지에는 계열별 무기가 같은 줄에 묶여 있을 뿐, 줄마다 이름은 붙어 있지 않습니다. 티어 번호(전설 1~${counts["전설"]}티어, 영웅 1~${counts["영웅"]}티어)는 보기 쉽게 이 글에서 붙였습니다.
- 공지의 **신탁의 아크엔젤** 무기 줄은 거래소에 올라오지 않는 아이템이라 공식 정보(아이콘·등급)를 받을 수 없어 이 표에서 뺐습니다.

## 같은 티어라도 옵션은 다릅니다

같은 티어는 "클래스 체인지 때 서로 교체되는 급"이라는 뜻입니다. 옵션까지 같지는 않습니다. 예를 들어 전설 1티어 다이너스티 무기는 무기 대미지가 40~45로 가장 높고 아케인 브레이크가 붙습니다. 전설 2티어의 포가튼 블레이드·페리 엘 같은 무기에는 PVP 추가 대미지와 레전더리 포스가 붙습니다.

<p class="wt-credit">아이템 아이콘·등급·계열 정보: Powered by PLAYNC Developers</p>
`;

fs.writeFileSync(OUT, md);
console.log("작성:", path.relative(process.cwd(), OUT));
