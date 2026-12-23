// Draws the top graphic of the 아가시온 원정대 guide (상급 정령탄 piles) and writes it into the .md as one line.
// 1 icon = 5,000 상급 정령탄 (11 vs 5). Styles: .ag-hero in src/site.css.  Run: node tools/render-agathion-hero.js
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '..', 'content/guides/20261220-agathion-expedition.md');
const PNG = fs.readFileSync(path.join(__dirname, '..', 'public/uploads/agathion-expedition/soulshot.png'));   // in-game 상급 정령탄 icon, cut out
const [PW, PH] = [PNG.readUInt32BE(16), PNG.readUInt32BE(20)], CW = 150, CH = CW * PH / PW;
const f = n => +n.toFixed(1);

// 3 lying side by side per layer
function pile(cx, by, n) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const layer = Math.floor(k / 3), i = k % 3;   // back → front
    out.push(`<use href="#agc" x="${f(cx + (i - 1) * 40)}" y="${f(by + (i - 1) * 21 - layer * 46)}" style="--d:${k}"/>`);
  }
  return out.join('');
}
function island(cx, cy, top, left, right) {
  const w = 150, h = 78, d = 26;
  return `<path fill="${left}" d="M${cx - w} ${cy}l${w} ${h}v${d + 44}l-38-34-30 8-44-36-24-4z"/>`
    + `<path fill="${right}" d="M${cx + w} ${cy}l${-w} ${h}v${d + 44}l34-40 34 4 40-38 30-2z"/>`
    + `<path fill="${top}" d="M${cx} ${cy - h}l${w} ${h}-${w} ${h}-${w}-${h}z"/>`;
}
const slime = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="1" rx="11" ry="4" fill="#000" opacity=".28"/><path fill="#8fd06a" d="M-10 0c0-9 4-15 10-15s10 6 10 15c-5 3-15 3-20 0z"/><path fill="#b9ec93" d="M-6-7c1-4 3-6 6-6-3 2-4 4-4 7z"/><circle cx="-3.500" cy="-5" r="1.500" fill="#16240f"/><circle cx="3.500" cy="-5" r="1.500" fill="#16240f"/></g>`;
const brute = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="1" rx="15" ry="5" fill="#000" opacity=".32"/><path fill="#e8d9c0" d="M-9-21l-7-9 1 13zM9-21l7-9-1 13z"/><path fill="#b23a35" d="M-14 0c-1-14 3-25 14-25S15-14 14 0c-7 4-21 4-28 0z"/><path fill="#d9625a" d="M-9-13c1-6 4-9 8-9-3 2-5 5-5 9z"/><path fill="#ffd76a" d="M-8-13l6 3-5 2zM8-13l-6 3 5 2z"/><path stroke="#3d0f0d" stroke-width="2" stroke-linecap="round" d="M-4-4h8"/></g>`;

const L = 160, R = 480, Y = 292;
const svg = `<svg viewBox="0 22 640 420" role="img" aria-label="상급 정령탄 더미 비교. 1레벨 윈드멜드 등 5만 5천 개, 9레벨 실피르의 갈대숲 등 2만 5천 개">`
  + `<defs><image id="agc" x="${f(-CW / 2)}" y="${f(-CH + 30)}" width="${CW}" height="${f(CH)}" href="data:image/png;base64,${PNG.toString('base64')}"/></defs>`
  + island(L, Y, '#3f7d4c', '#6b4a2f', '#4b321f') + island(R, Y, '#5a4a57', '#43333f', '#2e222b')
  + `<g class="ag-pile">${pile(L, Y, 11)}</g><g class="ag-pile">${pile(R, Y, 5)}</g>`
  + [[56, 306, 1.1], [84, 322, 1.1], [112, 337, 1.1], [141, 353, 1.15], [179, 353, 1.15], [208, 337, 1.1], [236, 322, 1.1], [264, 306, 1.1]].map(a => slime(...a)).join('')
  + [[408, 334, 1.25], [552, 334, 1.25]].map(a => brute(...a)).join('')
  + `</svg>`;

const html = `<div class="ag-hero"><p class="ag-title"><span>같은 정령을 보냈는데</span> <strong>상급 정령탄 2.2배</strong></p>${svg}`
  + `<div class="ag-cols"><div class="ag-win"><b><i>1레벨</i> 윈드멜드 등</b><strong>5만 5천 개</strong><span>76,211마리 처치</span></div><div><b><i>9레벨</i> 실피르의 갈대숲 등</b><strong>2만 5천 개</strong><span>32,177마리 처치</span></div></div>`
  + `<p class="ag-note">여러 맵에 나눠 보낸 1회차와 2회차의 전체 합계. 그림 1개 = 상급 정령탄 5,000개</p></div>`;

// Second graphic (추가 보상): 신화 1 + 전설 3, all at the same stage, lands exactly on each reward tier. 전설 = stage, 신화 = 4 + stage.
const STEPS = [
  ['Ⅴ', 'Ⅳ', 21, ['token'], '원정 성공 증표'],
  ['Ⅳ', 'Ⅳ', 20, ['thrill'], '정령의 전율<br>+ 지역별 장인 제작 레시피'],
  ['Ⅲ', 'Ⅲ', 16, ['gem'], '정령의 원석'],
  ['Ⅱ', 'Ⅱ', 12, ['scale'], '용의 비늘'],
  ['Ⅰ', 'Ⅰ', 8, [], '지역별 소모품'],
];
// what differs by region: the 8-point consumable and the 20-point recipe  [colour key, icon, region, item]
const REGIONS = {
  8: [['wind', 'wind', '바람', '사이하의 숨결'], ['earth', 'earth', '땅', '고급 체력 회복제'], ['water', 'water', '물', '마나 비약'], ['powder', 'powder', '불', '초월 각성의 가루']],
  20: [['wind', 'recipe', '바람', '마스터 집혼석 레시피 조각'], ['earth', 'recipe', '땅', '마스터 아가시온 획득권 레시피 조각'], ['water', 'recipe', '물', '마스터 클래스 획득권 레시피 조각'], ['powder', 'box', '불', '레시피 조각 상자']],
};
const regions = score => REGIONS[score] ? `<span class="ag-reg">${REGIONS[score].map(([c, n, m, t]) => `<span class="r-${c}"><img src="/uploads/agathion-expedition/reward-${n}.jpg" alt="" width="44" height="44"><span><b>${m} 맵</b>${t}</span></span>`).join('')}</span>` : '';
const steps = `<div class="ag-hero ag-steps"><p class="ag-title"><span>추가 보상 8점, 전설 4마리보다 쉬운 조합</span> <strong>신화 1 + 전설 3</strong></p><ol>`
  + STEPS.map(([my, le, score, icons, text], k) => `<li style="--k:${k}"><span class="ag-who"><span class="ag-m"><b>신화</b> ${my}단계</span><span class="ag-l"><b>전설</b> ${le}단계 ×3</span></span><strong>${score}점</strong><span class="ag-get">${icons.map(n => `<img src="/uploads/agathion-expedition/reward-${n}.jpg" alt="" width="44" height="44">`).join('')}<em>+ ${text}</em></span>${regions(score)}</li>`).join('')
  + `</ol><p class="ag-note">4마리 모두 맵과 상성이 맞는 같은 속성일 때. 위 칸으로 갈수록 아래 칸 보상도 모두 함께 나옵니다. 비늘 아이콘은 불 지역 예시</p></div>`;

let s = fs.readFileSync(FILE, 'utf8');
const put = (re, block, fallback) => { s = re.test(s) ? s.replace(re, () => block) : fallback(s); };
put(/^<div class="ag-hero">.*$/m, html, t => t.replace(/\n---\n\n/, () => `\n---\n\n${html}\n\n`));
put(/^<div class="ag-hero ag-steps">.*$/m, steps, t => t.replace(/^(### 추가 보상 .*)$/m, m => `${m}\n\n${steps}`));
fs.writeFileSync(FILE, s);
console.log('hero', html.length, 'steps', steps.length, 'bytes');
