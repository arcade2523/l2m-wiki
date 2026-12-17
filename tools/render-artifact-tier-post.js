// data/artifact-tiers.json → 공략 글 content/guides/20261217-artifact-tier.md
// 공지 그룹 1이 맨 위 = 1티어(사용자 결정 2026-12-17). 티어 번호는 등급마다 따로.
// 실행: node tools/render-artifact-tier-post.js (API 키 필요 없음)
const fs = require("fs");
const path = require("path");

const data = require("../data/artifact-tiers.json");
const OUT = path.join(__dirname, "../content/guides/20261217-artifact-tier.md");
const COLS = ["한손검", "이도류", "단검", "활", "지팡이", "오브", "창", "석궁", "대검", "체인소드", "레이피어", "매직캐논", "쌍도끼", "소울 브레이커", "디스트로이어"];
const GCLS = { 신화: "g6", 전설: "g5", 영웅: "g4" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const counts = {};
function table(grade) {
  const groups = data.groups[grade];
  const nums = Object.keys(groups).map(Number).sort((a, b) => a - b);
  counts[grade] = nums.length;
  const g = GCLS[grade];
  const rows = nums.map((num, i) => {
    const cells = COLS.map(() => []);
    for (const s of groups[num]) {
      const c = COLS.indexOf(s.cls);
      if (c >= 0) cells[c].push(s);
    }
    const label = nums.length === 1 ? grade : `${grade} ${i + 1}티어`;
    const head = `<div class="wt-tier ${g}"><b>${label}</b></div>`;
    const tds = cells
      .map(
        (list, ci) =>
          `<div class="wt-cell ac${ci}">${list
            .map((s) => {
              const [skill, kind] = s.card.split(":");
              return `<span class="wt-item ${g}" title="${esc(s.card)}"><img src="${esc(s.image)}" alt="${esc(s.card)}" loading="lazy" width="32" height="32"><em>${esc(skill)}<br><i>${esc(kind)}</i></em></span>`;
            })
            .join("")}</div>`
      )
      .join("");
    return `<div class="wt-row">${head}${tds}</div>`;
  });
  const headRow = `<div class="wt-row wt-headrow"><div class="wt-tier"></div>${COLS.map((c, ci) => `<div class="wt-cell wt-col ac${ci}">${c}</div>`).join("")}</div>`;
  return `<div class="wt-scroll"><div class="wt wt-art">${headRow}${rows.join("")}</div></div>`;
}

const tMyth = table("신화");
const tLeg = table("전설");
const tHero = table("영웅");
const pick =
  `<div class="ap-pick"><b class="ap-title">내 직업 아티팩트 보기</b><div class="ap-chips">` +
  COLS.map((c, ci) => `<input type="radio" name="ap" id="ap${ci}" class="ap-one"><label for="ap${ci}">${c}</label>`).join("") +
  `<input type="radio" name="ap" id="ap-all" checked><label for="ap-all" class="ap-alllbl">전체 표</label></div></div>`;
const section =
  `<div class="ap">${pick}<p class="ap-hint">아래는 15계열 전체 표입니다. 위에서 내 직업(무기 계열)을 누르면 그 계열 아티팩트 카드만 크게 보이고, '전체 표'를 누르면 다시 전체로 돌아옵니다.</p>` +
  `<div class="ap-body"><h2>신화 아티팩트</h2>${tMyth}<h2>전설 아티팩트</h2>${tLeg}<h2>영웅 아티팩트</h2>${tHero}</div></div>`;
const total = Object.values(data.groups).flatMap((gs) => Object.values(gs)).flat().length;

const md = `---
title: 리니지2M 아티팩트 티어표 — 신화·전설·영웅 아티팩트 카드 15계열, 공식 클래스 체인지 그룹 기준
date: 2026-12-17
category: 정보
summary: 리니지2M 공식 공지(프리 클래스 체인지 교체 가능 아티팩트 카드 목록)의 그룹을 기준으로 신화·전설·영웅 아티팩트 카드 ${total}장을 무기 계열별로 정리했습니다. 같은 줄의 카드는 클래스 체인지 때 서로 교체되는 같은 그룹입니다.
---

내 아티팩트 카드가 다른 계열의 어떤 카드와 같은 급인지 한눈에 보이도록 정리했습니다. 기준은 리니지2M 공식 공지에 나온 **클래스 체인지 교체 가능 아티팩트 카드 목록**입니다. 같은 줄의 카드는 클래스 체인지 때 서로 바꿀 수 있는 같은 그룹입니다.

> **보는 법**
> - 티어는 등급마다 따로 셉니다. **1티어가 그 등급에서 가장 높은 티어**이고, 표에서 맨 위 줄입니다.
> - 신화는 한 줄, 전설은 1~${counts["전설"]}티어, 영웅은 1~${counts["영웅"]}티어입니다.
> - 아래 **내 직업 아티팩트 보기**에서 계열을 고르면 그 계열 카드만 티어별로 크게 보입니다. 처음에는 15계열 전체 표가 보이고, '전체 표'를 누르면 다시 전체로 돌아옵니다.
> - 카드마다 위에는 강화하는 스킬, 아래에는 카드 유형(결의·파쇄·집중·맹공·보호 등)을 적었습니다. 아이콘은 등급마다 같은 그림입니다.

${section}

## 티어 구분 기준

티어는 리니지2M 공지 「${data.source.title}」(${data.source.date})의 **교체 가능 아티팩트 카드 목록(오리진 월드)** 그룹을 옮겼습니다.

- 공지 원문: <${data.source.url}>
- 등급마다 공지의 그룹 1을 1티어(맨 위)로 두었습니다. 신화는 그룹이 하나뿐이라 한 줄입니다.
- 공지의 카드 목록은 계열 순서가 아니라서, 카드가 강화하는 스킬의 스킬북(거래소 API)으로 어느 계열 카드인지 찾아 칸을 나눴습니다. 줄마다 모든 계열이 같은 수의 카드를 가집니다.
- 공지 기준으로 아티팩트 카드는 영웅 13번, 전설 5번, 신화 1번까지 교체할 수 있습니다.
- 같은 스킬을 강화하는 카드는 같은 등급에서 1장만 장착할 수 있습니다.

<p class="wt-credit">아티팩트 카드 아이콘·스킬 계열 정보: Powered by PLAYNC Developers</p>
`;

fs.writeFileSync(OUT, md);
console.log("작성:", path.relative(process.cwd(), OUT), counts, total);
