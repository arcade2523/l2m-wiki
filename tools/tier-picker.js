// 티어표 위 "내 직업 ○○ 보기" 고르기(라디오 + CSS만, src/site.css의 .ap 규칙). 계열 칸에는 ac{번호} 클래스를 붙인다.
module.exports = function pick(title, cols, what) {
  const chips =
    cols.map((c, ci) => `<input type="radio" name="ap" id="ap${ci}" class="ap-one"><label for="ap${ci}">${c}</label>`).join("") +
    `<input type="radio" name="ap" id="ap-all" checked><label for="ap-all" class="ap-alllbl">전체 표</label>`;
  return (
    `<div class="ap-pick"><b class="ap-title">${title}</b><div class="ap-chips">${chips}</div></div>` +
    `<p class="ap-hint">아래는 15계열 전체 표입니다. 위에서 내 직업(무기 계열)을 누르면 그 계열 ${what}만 크게 보이고, '전체 표'를 누르면 다시 전체로 돌아옵니다.</p>`
  );
};
