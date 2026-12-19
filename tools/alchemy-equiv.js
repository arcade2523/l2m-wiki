// 연금 재료 동등표: data/alchemy-raw/_meta_{normal,advanced}.json (purple2m 재료 표기) → readable HTML.
// Notation: 파=희귀, 녹=고급, 영=영웅, "N/M" = +N 강화 / 안전 강화 M (0 장신구, 4 무기, 6 방어구), 앞에 '영웅'이 붙으면 영웅 등급.
const fs = require('fs'), path = require('path');
const RAW = path.join(__dirname, '..', 'data', 'alchemy-raw');
const KIND = { normal: '일반 연금', advanced: '상급 연금' };
const TYPE = { 0: '장신구', 4: '무기', 6: '방어구' };
const GRADE = { 파: '희귀', 녹: '고급', 영: '영웅' };
const GCOL = { 고급: 'var(--g2)', 희귀: 'var(--g3)', 영웅: 'var(--g4)' };

// one material token → { key, grade, text, rank } (rank only orders chips: grade, then enchant)
function mat(t){
  t = t.trim();
  if (GRADE[t]) return { key: t, grade: GRADE[t], text: GRADE[t], plus: -1 };
  let m = t.match(/^(영웅|희귀)?(\d+)\/(\d+)$/);
  if (m) { const grade = m[1] || '희귀'; return { key: `${grade}+${m[2]}${TYPE[m[3]] || '?'}`, grade, text: `${grade} +${m[2]} ${TYPE[m[3]] || `(안전 ${m[3]})`}`, plus: +m[2] }; }
  m = t.match(/^(영웅|희귀)\+(\d+)(무기|악세|방어구)$/);
  if (m) { const ty = m[3] === '악세' ? '장신구' : m[3]; return { key: `${m[1]}+${m[2]}${ty}`, grade: m[1], text: `${m[1]} +${m[2]} ${ty}`, plus: +m[2] }; }
  return { key: t, grade: '', text: t, plus: 0 };
}
const GORDER = ['영웅', '희귀', '고급', ''];
const parse = s => s.split(',').map(mat);
const sortMats = list => list.slice().sort((a, b) => GORDER.indexOf(a.grade) - GORDER.indexOf(b.grade) || b.plus - a.plus || a.text.localeCompare(b.text, 'ko'));
function group(list){
  const m = new Map();
  for (const x of sortMats(list)) { const g = m.get(x.key); g ? g.n++ : m.set(x.key, { ...x, n: 1 }); }
  return [...m.values()];
}
module.exports = function equivHtml(esc){
  const chip = g => `<span class="eq-chip" style="--gc:${GCOL[g.grade] || 'var(--muted)'}"><i></i>${esc(g.text)}${g.n > 1 ? ` <b>×${g.n}</b>` : ''}</span>`;
  const combo = list => group(list).map(chip).join('');
  const plain = list => group(list).map(g => g.text + (g.n > 1 ? ` ×${g.n}` : '')).join(' + ');
  let tables = '';
  const swaps = [];
  for (const kind of Object.keys(KIND)){
    const meta = JSON.parse(fs.readFileSync(path.join(RAW, `_meta_${kind}.json`), 'utf8')).filter(r => r.mats && r.mats.length);
    tables += `<h3>${KIND[kind]}: 단계를 여는 재료 조합</h3>
<div class="scroll"><table class="eq-table"><thead><tr><th>단계</th><th>이 중 하나를 넣으면 같은 단계 (조합 ${meta.reduce((a, r) => a + r.mats.length, 0)}개)</th></tr></thead><tbody>
${meta.map(r => `<tr><th scope="row">${r.n}단계</th><td>${r.mats.map(s => `<div class="eq-combo">${combo(parse(s))}</div>`).join('')}</td></tr>`).join('\n')}
</tbody></table></div>`;
    // pairs of combos in one step that differ only in a few slots → "these can replace each other"
    for (const r of meta){
      const combos = r.mats.map(parse);
      for (let i = 0; i < combos.length; i++) for (let j = i + 1; j < combos.length; j++){
        const a = combos[i].map(x => x.key), b = combos[j].map(x => x.key);
        const rest = [...b], onlyA = [];
        for (const k of a){ const p = rest.indexOf(k); p >= 0 ? rest.splice(p, 1) : onlyA.push(k); }
        const common = a.slice(); for (const k of onlyA) common.splice(common.indexOf(k), 1);
        if (onlyA.length !== 1 || rest.length !== 1) continue;            // one slot differs → those two items fill the same slot
        swaps.push({ kind, n: r.n, a: combos[i].find(x => x.key === onlyA[0]), b: combos[j].find(x => x.key === rest[0]) });
      }
    }
  }
  // join the one-slot swaps of a step into groups: A = B, B = C → A = B = C
  const groups = [];
  for (const s of swaps){
    const tag = s.kind + s.n;
    const hit = groups.filter(g => g.tag === tag && (g.keys.has(s.a.key) || g.keys.has(s.b.key)));
    const g = hit[0] || (groups.push({ tag, kind: s.kind, n: s.n, keys: new Set(), items: [] }), groups[groups.length - 1]);
    for (const o of hit.slice(1)){ for (const it of o.items) if (!g.keys.has(it.key)) { g.keys.add(it.key); g.items.push(it); } groups.splice(groups.indexOf(o), 1); }
    for (const it of [s.a, s.b]) if (!g.keys.has(it.key)) { g.keys.add(it.key); g.items.push(it); }
  }
  const merged = [];
  for (const g of groups){
    const sig = g.kind + '|' + [...g.keys].sort().join(',');
    const m = merged.find(x => x.sig === sig);
    m ? m.steps.push(g.n) : merged.push({ sig, kind: g.kind, steps: [g.n], items: g.items });
  }
  // 영웅 아이템 연금 등급 + 전설 노리는 순서 (_hero_tiers.json, 12/19 제보)
  const H = JSON.parse(fs.readFileSync(path.join(RAW, '_hero_tiers.json'), 'utf8'));
  // 셋 다 영웅이라 색은 영웅 빨강 하나, 높은 등급일수록 왼쪽 줄을 굵게
  const tierHtml = H.tiers.map(t => `<div class="ht-kind"><h4>${esc(t.kind)}${t.note ? ` <small>${esc(t.note)}</small>` : ''}</h4>${t.rows.map((r, i) =>
    `<div class="ht-row" style="--tw:${t.ordered ? 3 + i * 3 : 4}px"><b>${esc(r.tier)}</b><div>${r.items.map(x => `<span>${esc(x)}</span>`).join('')}</div></div>${i < t.rows.length - 1 ? (t.ordered ? '<div class="ht-lt">↓ 연금 점수 더 높음</div>' : '<div class="ht-gap"></div>') : ''}`).join('')}</div>`).join('');
  const routeHtml = H.route.map(r => `<li class="ht-step"><div class="ht-sh"><span class="ht-n">${r.step}</span><span class="ht-k">${esc(r.kind)}</span><b>${esc(r.title)}</b></div>
    <div class="ht-mats">${r.mats.map(m => `<span>${esc(m)}</span>`).join('<i>+</i>')}</div>
    <ul>${r.out.map(o => `<li${o.main ? ' class="main"' : ''}><span>${o.s}번 슬롯</span>${esc(o.text)}</li>`).join('')}</ul></li>`).join('');
  const heroHtml = `
  <h3 id="hero-tier">같은 영웅이라도 연금 점수가 다릅니다</h3>
  <p class="eq-note">영웅 아이템은 연금에서 <b>일반 &lt; 상급 &lt; 최상급</b>으로 나뉩니다. 같은 줄 안의 아이템끼리는 강화 수치가 같으면 서로 바꿔 넣어도 되고, 줄이 다르면 점수가 달라 결과도 달라집니다.</p>
  <div class="ht-grid">${tierHtml}</div>
  <h3 id="legend-route">전설을 노리는 연금 순서</h3>
  <p class="eq-note">앞 단계에서 나온 영웅 방어구를 다음 단계 재료로 쓰며 올라가는 순서입니다. 굵은 줄이 노리는 슬롯입니다.</p>
  <ol class="ht-route">${routeHtml}</ol>
  <p class="eq-note">${esc(H.more)} 출처 — ${esc(H.credit)}.</p>`;
  const swapRows = merged.map(g => `<tr><td>${KIND[g.kind]} ${g.steps.join('·')}단계</td><td>${sortMats(g.items).map(x => chip({ ...x, n: 1 })).join('<span class="eq-eq">=</span>')}</td></tr>`).join('\n');
  return `
<section class="mx-sec eq-wrap" id="equiv">
  <div class="mx-h"><h2>연금 재료 동등표</h2><p>같은 단계를 여는 재료끼리 묶었습니다. 등급·종류·강화 수치가 같으면 이름이 달라도 같은 재료지만, <b>영웅 아이템은 그 안에서 일반·상급·최상급</b>으로 다시 나뉩니다.</p></div>
${heroHtml}
  <h3>원본 데이터로 본 단계별 재료</h3>
  <div class="eq-legend">
    <p><b>표기 읽는 법.</b> 원본 데이터(purple2m)는 재료를 아이템 이름 없이 <b>등급 · 강화 수치 / 안전 강화 수치</b>로만 적습니다. 안전 강화가 0이면 장신구, 4면 무기, 6이면 방어구입니다. 예: <code>7/4</code> = 희귀 +7 무기, <code>6/6</code> = 희귀 +6 방어구, <code>영웅3/0</code> = 영웅 +3 장신구. 강화 수치 없이 등급만 적힌 칸(희귀, 영웅)은 그 등급의 아무 아이템입니다.</p>
    <p>희귀 아이템은 이 표기대로 이름과 상관없이 같은 칸입니다. 영웅은 위 등급표처럼 일반·상급·최상급이 다르고(예: 다크·마제·악몽 방어구끼리는 같음), 영웅 방어구는 안전 강화가 4인 것(다크·월령급 등)과 6인 것(네비트·테르시 등)이 있어 위 표기 규칙(4 = 무기)이 맞지 않습니다. 원본 데이터의 '영웅' 칸은 일반 영웅 기준으로 보세요.</p>
  </div>
  <h3>서로 바꿔 넣어도 같은 단계가 되는 재료</h3>
  <p class="eq-note">같은 단계 조합 가운데 딱 한 칸만 다른 것끼리 묶었습니다. 나머지 재료는 그대로 두고 그 한 칸을 묶음 안의 어떤 재료로 바꿔도 같은 단계가 열립니다. 아래 '단계를 여는 재료 조합'에서 나머지 재료를 확인하세요.</p>
  <div class="scroll"><table class="eq-table eq-swap"><thead><tr><th>단계</th><th>한 칸을 이 중 무엇으로 채워도 같은 단계</th></tr></thead><tbody>
${swapRows}
  </tbody></table></div>
  ${tables}
  <p class="eq-note">데이터 출처: purple2m 연금 데이터(2023년 기준). 단계 안의 조합은 "이렇게 넣으면 이 단계가 열린다"는 예시이며 정확한 연금 점수는 공개되어 있지 않습니다. 현재 게임과 다를 수 있으니 다른 조합을 확인하면 건의사항에 알려 주세요.</p>
</section>`;
};
