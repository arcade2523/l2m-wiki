// 이교도의 카타콤 시즌 보상 공략 글 생성 (공식 공지 2026-12-21 3건 기준). 실행: node tools/render-catacomb-post.js content/guides/20261221-catacomb-season-rewards.md
const fs = require('fs');
const out = process.argv[2];
const R = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'];
const d = v => (v === null || v === undefined || v === 0) ? '—' : (typeof v === 'number' ? v.toLocaleString('en-US') : v);

// ── 5번 선택 상자 표 (아이콘: data/catacomb-icons.tsv = PLAYNC API 검색 결과)
const path = require('path');
const ICON = new Map(fs.readFileSync(path.join(__dirname, '../data/catacomb-icons.tsv'), 'utf8').trim().split('\n')
  .map(l => l.split('\t')).map(([name, id, grade, img]) => [name, { grade: +grade, img }]));
const GRADE = { 3: ['희귀', 'g-rare'], 4: ['영웅', 'g-hero'], 5: ['전설', 'g-legend'], 6: ['신화', 'g-myth'] };
const ico = (full, fallbackGrade) => {
  const x = ICON.get(full) || (fallbackGrade ? { grade: fallbackGrade, img: [...ICON.values()].find(v => v.grade === fallbackGrade && /SkillBook/.test(v.img)).img } : null);
  return x ? `<img class="ico ${(GRADE[x.grade] || ['', 'g-common'])[1]}" src="${x.img}" alt="" width="32" height="32" loading="lazy">` : '<span class="ico none">—</span>';
};

// 등급표: 등급 버튼(CSS만 쓰는 탭)으로 한 등급씩 보여 주고, 표는 「아이템 | Ⅰ | Ⅱ | Ⅲ | Ⅳ」 5칸이라 좌우 스크롤이 없다.
// 값이 '상급 초월 15'처럼 글자+숫자면 글자를 아이템 이름에 넣는다(예: 상급 초월 각성의 물약 15).
const NAME = {
  pot: p => `${p} 각성의 물약`,
  book: p => `${p} 계승자의 서 선택 상자`,
  soul: p => `${p} 영혼석 획득권 (1회)`,
  holy: p => ({ '전설 선택': '방어구 신성 부여 주문서 선택 상자 (전설)', '전설 랜덤': '방어구 신성 부여 주문서 상자 (전설·랜덤)', '영웅 선택': '방어구 신성 부여 주문서 선택 상자 (영웅)' })[p],
};
const split = v => { const m = String(v).match(/^(.*?)\s*([\d,]+)$/); return m && m[1] ? [m[1], +m[2].replace(/,/g, '')] : [null, v]; };
const small = name => name.replace(/ \(([^)]*)\)$/, ' <small>($1)</small>');
let tabNo = 0;
function table(cols, grades){
  const id = `tb${++tabNo}`;
  const inputs = grades.map((g, i) => `<input type="radio" name="${id}" id="${id}-${i}"${i === 0 ? ' checked' : ''}><label for="${id}-${i}">${g.name}</label>`).join('');
  const panels = grades.map(g => {
    const rows = [];
    for (const [k, label] of cols){
      const v = g[k]; if (v === undefined) continue;
      const vals = (Array.isArray(v) ? v : [v, v, v, v]).map(split);
      const prefix = vals[0][0];
      const name = prefix ? NAME[k](prefix) : label;
      rows.push(`<tr><th><span class="it">${rewardIco(name)}<span>${small(name)}</span></span></th>${vals.map(x => `<td>${d(x[1])}</td>`).join('')}</tr>`);
    }
    return `<div class="panel"><table class="tall icons"><thead><tr><th>${g.name} 보상</th>${R.map(r => `<th><span class="gn">${g.name}</span>${r}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }).join('\n');
  return `<div class="gtabs">${inputs}\n${panels}</div>`;
}
// 순위표도 같은 모양: 아이템이 줄, 순위가 칸
function rankTable(cols, ranks){
  const rows = cols.filter(([k]) => ranks.some(r => r[k])).map(([k, label]) => `<tr><th><span class="it">${rewardIco(label)}<span>${small(label)}</span></span></th>${ranks.map(r => `<td>${d(r[k])}</td>`).join('')}</tr>`);
  return `<table class="tall icons"><thead><tr><th>순위 보상</th>${ranks.map(r => `<th>${r.name}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

// ── 오리진(기존·라울/데스나이트) 개인전
const oSoloCols = [['aga','마스터 아가시온 획득권 (11회)'],['jip','최상급 집혼석 (11회)'],['pot','각성의 물약'],['book','계승자의 서 선택 상자'],['skin','상급 클래스 스킨 획득권 (11회)'],['jang','장인의 무기 강화 주문서'],['soul','영혼석 획득권 (1회)']];
const oSolo = [
  { name:'챔피언', aga:[15,14,13,12], jip:[45,42,39,37], pot:[15,14,13,12].map(n=>`상급 초월 ${n}`), book:'영광의 전설 1', skin:[5,5,4,4], jang:[13,11,9,7], soul:'전설 1' },
  { name:'위너',   aga:[12,11,10,10], jip:[35,33,31,29], pot:[11,11,10,10].map(n=>`상급 초월 ${n}`), book:'전설 1', skin:3, jang:[5,3,2,1], soul:'영웅 1' },
  { name:'마스터', aga:[9,8,8,7], jip:[27,25,23,21], pot:[35,33,30,27].map(n=>`상급 ${n}`), book:'영웅 1', skin:2 },
  { name:'베테랑', aga:[6,6,5,5], jip:[18,17,16,15], pot:[25,23,20,17].map(n=>`상급 ${n}`), book:'영웅 1', skin:1 },
  { name:'비기너', aga:[4,4,3,3], jip:[10,7,5,3], pot:[15,13,10,7].map(n=>`상급 ${n}`), book:'희귀 1' },
];
const oSoloRankCols = [['hi','상급 역사서 상자 (6~10장)'],['his','역사서 상자 (1~10장)'],['holy','전설 신성 부여 주문서 선택 상자']];
const oSoloRank = [ {name:'1등',hi:1,his:2,holy:5},{name:'2등',his:2,holy:5},{name:'3등',his:1,holy:5},{name:'4~10등',holy:5} ];

// ── 오리진 혈맹전
const oClanCols = [['cls','마스터 클래스 획득권 (11회)'],['jip','최상급 집혼석 (11회)'],['pure','퓨어 엘릭서'],['mark','혈맹의 표식 상자'],['art','화려한 아티팩트 획득권 (11회)'],['holy','방어구 신성 부여 주문서'],['kr','강화된 만능의 열쇠 선택 상자 (희귀)'],['kh','강화된 만능의 열쇠 선택 상자 (영웅)'],['ink','협동의 마력이 깃든 잉크 상자']];
const oClan = [
  { name:'챔피언', cls:[15,14,13,12], jip:[45,42,39,37], pure:[120,115,110,105], mark:[12,12,11,11], art:10, holy:'전설 선택 1', kr:[10,10,7,7], kh:[4,4,3,3], ink:[10,8,7,6] },
  { name:'위너',   cls:[12,11,10,10], jip:[35,33,31,29], pure:[100,95,90,85], mark:[10,10,9,9], art:8, holy:'전설 랜덤 1', kr:[5,5,4,4], kh:[2,2,1,1], ink:[5,3,2,1] },
  { name:'마스터', cls:[9,8,8,7], jip:[27,25,23,21], pure:[80,75,70,65], mark:[8,8,7,7], art:6, holy:'영웅 선택 1', kr:[2,2,1,1] },
  { name:'베테랑', cls:[6,6,5,5], jip:[18,17,16,15], pure:[60,55,50,45], mark:[4,4,3,3], art:4 },
  { name:'비기너', cls:[4,4,3,3], jip:[10,7,5,3], pure:[40,35,30,25], mark:[2,2,1,1] },
];
const oClanRankCols = [['cls','마스터 클래스 획득권 (11회)'],['key','만능의 열쇠 선택 상자 (영웅)'],['pot','중급 초월 각성의 물약'],['water','축복받은 아인하사드의 성수']];
const oClanRank = [ {name:'1등',cls:7,key:'화려한 강화된 1',pot:40,water:50},{name:'2등',cls:5,key:'강화된 1',pot:30,water:40},{name:'3등',cls:3,pot:20,water:30},{name:'4~5등',cls:1,pot:10,water:20} ];

// ── 리저브 월드 개인전
const rSoloCols = [['aga','영롱한 아가시온 획득권 (11회)'],['relic','은총의 성물'],['feather','축복의 깃털'],['book','계승자의 서 선택 상자'],['cw','저주받은 무기 강화 주문서'],['ca','저주받은 방어구 강화 주문서'],['bw','축복받은 무기 강화 주문서'],['ink','마력이 깃든 잉크 결정 (전설)'],['parch','마력이 깃든 양피지']];
const rSolo = [
  { name:'위너',   aga:[17,16,15,14], relic:[2000,1700,1500,1300], feather:15, book:'영웅 1', cw:1, ca:1, ink:[3,3,2,2] },
  { name:'마스터', aga:[13,12,11,10], relic:[1000,900,800,700], feather:10, book:'영웅 1', cw:1, ink:1 },
  { name:'베테랑', aga:[9,8,7,6], relic:[600,500,400,300], feather:5, book:'희귀 1', bw:[5,4,3,2] },
  { name:'비기너', aga:[5,4,3,3], relic:200, bw:1, parch:[200,150,120,100] },
];
const rSoloRankCols = [['book','전설 계승자의 서 선택 상자'],['recipe','영웅 레시피 조각 선택 상자']];
const rSoloRank = [ {name:'1등',book:1,recipe:90},{name:'2등',book:1,recipe:60},{name:'3등',book:1,recipe:30},{name:'4~10등',book:1} ];

// ── 리저브 월드 혈맹전
const rClanCols = [['cls','영롱한 클래스 획득권 (11회)'],['jip','상급 집혼석 (11회)'],['pure','퓨어 엘릭서'],['pot','각성의 물약'],['medal','협력의 훈장 상자'],['crys','협력의 고급 결정체 상자'],['kr','만능의 열쇠 선택 상자 (희귀)'],['kh','만능의 열쇠 선택 상자 (영웅)']];
const rClan = [
  { name:'위너',   cls:[17,16,15,14], jip:[20,20,18,18], pure:[20,19,18,17], pot:[7,7,5,5].map(n=>`상급 ${n}`), medal:[15,15,14,14], crys:[10,10,9,9], kr:[5,5,4,4], kh:[2,2,1,1] },
  { name:'마스터', cls:[13,12,11,10], jip:[16,16,15,15], pure:[15,15,14,14], pot:[3,3,2,2].map(n=>`상급 ${n}`), medal:[13,12,11,11], crys:8, kr:[2,1,1,1] },
  { name:'베테랑', cls:[9,8,7,6], jip:[14,13,12,11], pure:[13,12,11,10], pot:[15,15,13,13].map(n=>`중급 ${n}`), medal:[10,10,9,9], crys:7 },
  { name:'비기너', cls:[5,4,3,3], jip:[10,9,8,7], pure:[9,8,7,6], pot:[10,7,5,3].map(n=>`중급 ${n}`), medal:[8,8,7,7], crys:6 },
];
const rClanRankCols = [['recipe','영웅 레시피 조각 선택 상자'],['key','강화된 만능의 열쇠 선택 상자 (영웅)'],['jip','영웅 집혼석 (1회)'],['pot','상급 각성의 물약']];
const rClanRank = [ {name:'1등',recipe:90,key:1,jip:3,pot:10},{name:'2등',recipe:60,jip:2,pot:5},{name:'3등',recipe:30,jip:1,pot:5},{name:'4~5등',jip:1,pot:3} ];

const legendBooks = ['앱솔루트 어큐러시 Ⅲ','이뮤니티','레지스트 릴랩스 Ⅱ','위닝 멘탈리티','이베이젼 Ⅱ','인크리즈 스턴 Ⅱ','퍼니시먼트','인크리즈 어택 스피드','퀵 스펠','이터널 라이프','인빈시블 챔피언','하이 포션 Ⅲ','쓰러스터 Ⅲ'];
const gloryExtra = ['스턴 레지스트 Ⅱ','인크리즈 홀드 Ⅱ','서프레션 Ⅱ','컷 오프 이베이젼','프로븐 마인드셋','트리플 레지스트','머슬 메모리'];
const rLegendBooks = [...legendBooks, '인캐퍼빌리티'];
const rHeroBooks = ['인크리즈 스트렝스','인크리즈 덱스터리티','인크리즈 인텔리전스','인크리즈 어질리티','인크리즈 위즈덤','인크리즈 컨스티튜션','샐베이션','스턴 레지스트 Ⅰ','홀드 레지스트','인크리즈 스킬 파워 Ⅰ','인크리즈 리덕션','하이 어큐러시','하이 포션 Ⅱ','로얄 웨폰 마스터리','웨폰 블록 Ⅲ','슬레이 리게인 Ⅱ','쓰러스터 Ⅱ','레지스트 릴랩스 Ⅰ','인크리즈 더블 Ⅱ','더블 레지스트 Ⅱ','이베이젼 Ⅰ','스킬 블록 Ⅱ','대미지 블록 Ⅱ','앱솔루트 어큐러시 Ⅱ','스턴 배리어 Ⅱ','헌팅 페이션스 Ⅰ'];
const rRareBooks = ['인크리즈 크리티컬','어큐러시','웨폰 마스터리','이베이젼 마스터리','카오스 헌터','인크리즈 더블 Ⅰ','더블 레지스트 Ⅰ','피어스 리덕션 Ⅰ','디펜시브 스킬 파워','스티픈 레지스트','엑스트라 힐링','블레이드 컨트롤 Ⅲ','애로우 컨트롤 Ⅲ','매직 컨트롤 Ⅲ','웨폰 블록 Ⅱ','릴렉스 Ⅲ','하이 포션 Ⅰ','슬레이 리게인 Ⅰ','쓰러스터 Ⅰ','스킬 블록 Ⅰ','대미지 블록 Ⅰ','임프로브 블레이드 Ⅱ','임프로브 애로우 Ⅱ','임프로브 매직 Ⅱ','앱솔루트 어큐러시 Ⅰ','스턴 배리어 Ⅰ','헤이트 레지스트 Ⅰ','사일런스 레지스트 Ⅰ','메탈 바디'];
const holyLegend = ['무기: 그랑카인의 심판 · 실렌의 분노 · 파아그리오의 업화 · 사이하의 섬광 · 마프르의 선고 · 아인하사드의 권능','상의: 그랑카인의 돌풍 · 실렌의 정복 · 에바의 수호 · 사이하의 은총','하의: 마프르의 제왕 · 사이하의 강림 · 아인하사드의 각성','망토: 아인하사드의 격노'];
const holyHero = ['상의: 그랑카인의 위세 · 실렌의 날개 · 에바의 가호 · 사이하의 정화','하의: 마프르의 초월 · 사이하의 여명 · 마프르의 신성 · 아인하사드의 숙명','망토: 파아그리오의 복수 · 사이하의 작열 · 아인하사드의 결투'];


// 보상표 아이콘: 공식 API에 그 아이템 그림이 있으면 그것, 선택 상자는 안에 든 아이템 그림(API)으로 대신 보여 준다
const INSIDE = {
  '영광의 전설 계승자의 서 선택 상자': '계승자의 서 (이뮤니티)', '전설 계승자의 서 선택 상자': '계승자의 서 (이뮤니티)',
  '영웅 계승자의 서 선택 상자': '계승자의 서 (샐베이션)', '희귀 계승자의 서 선택 상자': '계승자의 서 (어큐러시)',
  '전설 신성 부여 주문서 선택 상자': '무기 신성 부여 주문서 (그랑카인의 심판)',
  '방어구 신성 부여 주문서 선택 상자 (전설)': '상의 신성 부여 주문서 (그랑카인의 돌풍)', '방어구 신성 부여 주문서 상자 (전설·랜덤)': '상의 신성 부여 주문서 (그랑카인의 돌풍)',
  '방어구 신성 부여 주문서 선택 상자 (영웅)': '상의 신성 부여 주문서 (그랑카인의 위세)',
};
// API에 없는 각인 아이템: 사용자가 준 게임 캡처에서 잘라 배경을 지운 아이콘 (public/uploads/catacomb/)
const CAPTURE = { '상급 각성의 물약': 'awaken-potion-high.png', '퓨어 엘릭서': 'pure-elixir.png' };
const rewardIco = name => CAPTURE[name] ? `<img src="/uploads/catacomb/${CAPTURE[name]}" class="ico g-common" alt="" width="32" height="32" loading="lazy">` : ICON.has(name) ? ico(name) : INSIDE[name] ? ico(INSIDE[name]) : '<span class="ico blank"></span>';
const book = b => `계승자의 서 (${b})`;
const Y = '✓', NO = '';
const oBookAll = [...legendBooks, ...gloryExtra];
const oBookTable = `<table class="icons"><thead><tr><th></th><th>계승자의 서</th><th>전설 상자<br>(위너)</th><th>영광의 전설 상자<br>(챔피언)</th></tr></thead><tbody>\n` +
  oBookAll.map(b => `<tr><td>${ico(book(b))}</td><th>${b}</th><td class="c">${legendBooks.includes(b) ? Y : NO}</td><td class="c">${Y}</td></tr>`).join('\n') + '\n</tbody></table>';
const holyL = [['무기','그랑카인의 심판'],['무기','실렌의 분노'],['무기','파아그리오의 업화'],['무기','사이하의 섬광'],['무기','마프르의 선고'],['무기','아인하사드의 권능'],['상의','그랑카인의 돌풍'],['상의','실렌의 정복'],['상의','에바의 수호'],['상의','사이하의 은총'],['하의','마프르의 제왕'],['하의','사이하의 강림'],['하의','아인하사드의 각성'],['망토','아인하사드의 격노']];
const holyH = [['상의','그랑카인의 위세'],['상의','실렌의 날개'],['상의','에바의 가호'],['상의','사이하의 정화'],['하의','마프르의 초월'],['하의','사이하의 여명'],['하의','마프르의 신성'],['하의','아인하사드의 숙명'],['망토','파아그리오의 복수'],['망토','사이하의 작열'],['망토','아인하사드의 결투']];
const holyName = ([part, n]) => `${part} 신성 부여 주문서 (${n})`;
const holyLegendTable = `<table class="icons"><thead><tr><th></th><th>주문서</th><th>부위</th><th>개인전 순위<br>(선택)</th><th>혈맹 챔피언 선택<br>혈맹 위너 랜덤</th></tr></thead><tbody>\n` +
  holyL.map(h => `<tr><td>${ico(holyName(h))}</td><th>${h[1]}</th><td class="c">${h[0]}</td><td class="c">${Y}</td><td class="c">${h[0] === '무기' ? NO : Y}</td></tr>`).join('\n') + '\n</tbody></table>';
const holyHeroTable = `<table class="icons"><thead><tr><th></th><th>주문서</th><th>부위</th></tr></thead><tbody>\n` +
  holyH.map(h => `<tr><td>${ico(holyName(h))}</td><th>${h[1]}</th><td class="c">${h[0]}</td></tr>`).join('\n') + '\n</tbody></table>';
// 긴 목록: 화면 폭에 맞춰 칸 수가 바뀌는 격자(넓으면 3칸, 휴대폰은 2칸)
function grid(list){
  return `<div class="icon-grid">${list.map(b => `<div>${ico(book(b), 3)}<span>${b}</span></div>`).join('')}</div>`;
}
const plainTable = `<table class="icons"><thead><tr><th>상자</th><th>고를 수 있는 아이템</th><th>나오는 곳</th></tr></thead><tbody>\n` +
  `<tr><th>영웅 레시피 조각 선택 상자</th><td class="l">영웅 무기 제작 레시피 조각<br>영웅 방어구 제작 레시피 조각<br>영웅 장신구 제작 레시피 조각</td><td class="l">개인전 1~3등<br>혈맹전 1~3등</td></tr>\n` +
  `<tr><th>강화된 만능의 열쇠 선택 상자 (영웅)</th><td class="l">만능의 장신구 열쇠<br>+4 만능의 방어구 열쇠<br>+6 만능의 특수 방어구 열쇠<br>만능의 시길 열쇠<br>+6 만능의 무기 열쇠</td><td class="l">혈맹전 1등</td></tr>\n</tbody></table>`;

const N1 = 'https://lineage2m.plaync.com/board/notice/view?articleId=6b28c8945afb139813518308';
const N2 = 'https://lineage2m.plaync.com/board/notice/view?articleId=6b28c8945afb139813518306';
const N3 = 'https://lineage2m.plaync.com/board/notice/view?articleId=6b28c8945afb139813518304';

const md = `---
title: 리니지2M 이교도의 카타콤 시즌 보상 정리 — 오리진·리저브 월드 개인전/혈맹전 (12/23 종료)
date: 2026-12-21
category: 업데이트
summary: 12월 23일(수) 오전 10시에 끝나는 이교도의 카타콤 개인전·혈맹전 시즌 보상을 서버별로 정리했습니다. 오리진(기존 서버·라울/데스나이트)과 리저브 월드의 등급별 보상, 순위 보상, 선택 상자 구성까지 한 표로 비교할 수 있습니다.
---

이교도의 카타콤 개인전·혈맹전 시즌이 **2026년 12월 23일(수) 오전 10시**에 끝납니다. 시즌 종료 시점의 등급과 순위에 따라 보상이 **우편으로 순차 지급**됩니다. 공식 공지 3건(오리진 기존 서버, 오리진 라울/데스나이트, 리저브 월드)을 표로 정리했습니다.

> **한눈에 보기**
> - 시즌 종료: **12/23(수) 오전 10시** (개인전·혈맹전 동시)
> - 다음 시즌: **12/23(수) 오전 10시 ~ 2027년 3월 17일(수) 오전 10시**
> - **오리진 기존 서버와 라울/데스나이트 서버는 보상이 완전히 같습니다.** 리저브 월드만 보상 구성이 다릅니다.
> - 리저브 월드에는 **챔피언 등급 보상이 없고** 위너가 최고 등급입니다.
> - 혈맹전은 **참가 5회 미만인 혈맹원에게 시즌 보상이 지급되지 않습니다.**
> - 모든 보상은 (각인) 아이템입니다.

**바로 가기:** [오리진 개인전](#o-solo) · [오리진 혈맹전](#o-clan) · [리저브 개인전](#r-solo) · [리저브 혈맹전](#r-clan) · [선택 상자 구성](#boxes)

---

<h2 id="o-solo">1. 오리진 (기존 서버·라울/데스나이트) — 개인전</h2>

### 등급별 시즌 보상

등급 버튼을 누르면 그 등급의 Ⅰ~Ⅳ 단계 보상이 나옵니다. Ⅰ이 가장 높고, 숫자는 개수입니다. 아이콘은 PLAYNC 공식 API 이미지입니다. 선택 상자는 안에 든 아이템 그림으로 보여 주고, 획득권·집혼석처럼 거래소에 없는 각인 전용 아이템은 API에 그림이 없어 비워 두었습니다(일부는 게임 화면에서 가져온 아이콘).

${table(oSoloCols, oSolo)}

- **챔피언만** 「영광의 전설 계승자의 서 선택 상자」와 「전설 영혼석 획득권」이 나옵니다. 위너는 일반 「전설 계승자의 서 선택 상자」와 영웅 영혼석입니다.
- 각성의 물약은 챔피언·위너가 **상급 초월**, 마스터 이하는 **상급**입니다.
- 장인의 무기 강화 주문서는 위너까지만 나옵니다. 위너Ⅳ는 1장뿐이라 챔피언Ⅳ(7장)와 차이가 큽니다.

### 순위 보상 (개인전 1~10등)

${rankTable(oSoloRankCols, oSoloRank)}

---

<h2 id="o-clan">2. 오리진 (기존 서버·라울/데스나이트) — 혈맹전</h2>

### 등급별 시즌 보상

참가 횟수가 5회 미만인 혈맹원은 받지 못합니다.

${table(oClanCols, oClan)}

- 방어구 신성 부여 주문서: 챔피언은 **전설 선택 상자**(원하는 것 1개 고름), 위너는 **전설 상자**(정해진 확률로 1개 랜덤), 마스터는 **영웅 선택 상자**입니다.
- 강화된 만능의 열쇠(영웅)와 잉크 상자는 위너까지만 나옵니다.

### 순위 보상 (혈맹전 1~5등)

${rankTable(oClanRankCols, oClanRank)}

---

<h2 id="r-solo">3. 리저브 월드 — 개인전</h2>

### 등급별 시즌 보상

리저브 월드는 **위너가 최고 등급**입니다.

${table(rSoloCols, rSolo)}

- 위너만 「저주받은 방어구 강화 주문서」와 잉크 결정 2~3개가 나옵니다. 저주받은 무기 강화 주문서는 마스터까지 나옵니다.
- 비기너는 계승자의 서 상자 대신 **마력이 깃든 양피지**가 나옵니다.

### 순위 보상 (개인전 1~10등)

${rankTable(rSoloRankCols, rSoloRank)}

---

<h2 id="r-clan">4. 리저브 월드 — 혈맹전</h2>

### 등급별 시즌 보상

참가 횟수가 5회 미만인 혈맹원은 받지 못합니다.

${table(rClanCols, rClan)}

- 각성의 물약은 위너·마스터가 **상급**, 베테랑·비기너가 **중급**입니다.
- 만능의 열쇠 선택 상자(영웅)는 위너만 나옵니다.

### 순위 보상 (혈맹전 1~5등)

${rankTable(rClanRankCols, rClanRank)}

---

<h2 id="boxes">5. 선택 상자에서 고를 수 있는 것</h2>

선택 상자는 열 때 목록에서 1개를 골라 받습니다. 단, 오리진 혈맹 위너의 「방어구 신성 부여 주문서 상자 (전설)」는 고르지 않고 **정해진 확률로 1개**가 나옵니다. 아이콘은 PLAYNC 공식 API 이미지입니다.

### 5-1. 오리진 — 계승자의 서

챔피언 보상인 「영광의 전설」 상자는 일반 전설 상자(위너 보상)보다 **7종이 더 많습니다.** 아래 표에서 ✓가 하나뿐인 줄이 영광의 전설에만 있는 서입니다.

${oBookTable}

### 5-2. 오리진 — 신성 부여 주문서

**전설** — 개인전 순위 보상 상자(14종)와 혈맹전 챔피언·위너 상자(방어구 8종)

${holyLegendTable}

**영웅** — 혈맹전 마스터 보상 「방어구 신성 부여 주문서 선택 상자 (영웅)」 11종

${holyHeroTable}

### 5-3. 리저브 월드 — 계승자의 서

**전설 계승자의 서 선택 상자** — 개인전 순위 보상, 14종

${grid(rLegendBooks)}

**영웅 계승자의 서 선택 상자** — 개인전 위너·마스터 보상, 26종

${grid(rHeroBooks)}

**희귀 계승자의 서 선택 상자** — 개인전 베테랑 보상, 29종

${grid(rRareBooks)}

### 5-4. 리저브 월드 — 레시피 조각·만능의 열쇠

거래소에서 거래되지 않는 아이템이라 공식 API에 이미지가 없어 이름만 적었습니다.

${plainTable}

**출처:** 리니지2M 공식 공지 (2026-12-21 게시) — [오리진 기존 서버](${N1}) · [라울/데스나이트 서버](${N2}) · [리저브 월드](${N3})  \n아이템 이미지: Powered by PLAYNC Developers
`;
fs.writeFileSync(out, md);
console.log('ok', md.length);
