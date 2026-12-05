// 아이디어 노트: a private post-it board. Notes and photos live in the Supabase database (supabase/notes.sql)
// and are read and written only with the admin password, so nobody else can see them.
// "공략으로 올리기" still writes a guide file to GitHub, so it asks for the GitHub token the first time.
(() => {
  const C = window.NT_CONFIG;
  if (!C) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k){ try { return localStorage.getItem(k); } catch (e){ return null; } },
    set(k, v){ try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (e){ return false; } },
  };
  const TOKEN_KEY = 'l2mwiki-notes-token', PW_KEY = 'l2mwiki-notes-admin', SEEN_KEY = 'l2mwiki-suggest-seen';
  const API = `https://api.github.com/repos/${C.repo}`;
  const rpc = (fn, args) => fetch(`${C.db}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: C.dbKey, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  }).then(async r => {
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e){}
    if (!r.ok) throw new Error((j && j.message) || '저장소에 연결하지 못했습니다');
    return j;
  });
  // calls that need the admin password: null (list) / -1 means the password was wrong
  const adm = (fn, args) => rpc(fn, { p_pw: state.pw, ...args }).then(r => {
    if ((r === null && fn === 'notes_list') || r === -1){ const e = new Error('관리자 비밀번호가 맞지 않습니다'); e.auth = true; throw e; }
    return r;
  });

  // report: types that end in a message to the game company (copy button + "sent" checkbox)
  const TYPES = {
    guide:   { name: '팁·공략' },
    video:   { name: '영상' },
    bug:     { name: '버그·수정요청', report: { head: '[리니지2M 버그 제보]', copy: '제보문 복사', check: '게임사에 제보함', done: '제보함' } },
    suggest: { name: '제안', report: { head: '[리니지2M 개선 제안]', copy: '제안문 복사', check: '게임사에 전달함', done: '전달함' } },
  };
  // older notes used a separate "tip" type; it is now part of 팁·공략
  const normalize = list => (Array.isArray(list) ? list : []).map(n => n.type === 'tip' ? { ...n, type: 'guide' } : n);
  const COLS = [['idea', '번뜩임'], ['draft', '정리 중'], ['done', '완료']];
  // fields to flesh out a note, per type; progress = filled / total
  const GUIDE_TPL = [['summary', '한 줄 요약'], ['when', '언제 쓰는 팁인가요'], ['proof', '근거 (스샷 설명, 수치)'], ['caution', '주의할 점'], ['video', '관련 영상 주소']];
  const TPL = {
    guide: GUIDE_TPL,
    video: [['thumb', '썸네일 문구'], ['scenes', '핵심 장면'], ['script', '대본 한 줄'], ['refs', '참고 자료']],
    bug: [['where', '발생 위치와 상황'], ['steps', '재현 방법'], ['expected', '기대한 동작'], ['actual', '실제 동작'], ['when', '발생 일시와 서버']],
    suggest: [['what', '무엇을 제안하나요'], ['pain', '지금 불편한 점'], ['idea', '이렇게 바뀌면 좋겠다'], ['effect', '바뀌면 좋아지는 점'], ['refs', '참고 자료 (스샷 설명, 다른 게임 사례)']],
  };

  const state = { notes: [], pw: store.get(PW_KEY), token: store.get(TOKEN_KEY), sugg: [], showDoneSugg: false, type: 'guide', filter: 'all', tag: null, q: '', col: 'idea', open: null, file: null, loaded: false };
  let queue = Promise.resolve();

  // ---------- helpers ----------
  const now = () => new Date().toISOString();
  const day = iso => (iso || '').slice(0, 10);
  const firstLine = t => (t || '').split('\n')[0].trim() || '(제목 없음)';
  // card / guide title: the first line without its #tags (tags are shown separately)
  const title = t => firstLine(t).replace(/#[^\s#,.]+/g, '').replace(/\s+/g, ' ').trim() || firstLine(t);
  const parseTags = t => [...new Set([...(t || '').matchAll(/#([^\s#,.]+)/g)].map(m => m[1]))];
  const progress = n => { const f = TPL[n.type] || []; const done = f.filter(([k]) => (n.fields || {})[k] && String(n.fields[k]).trim()).length; return [done, f.length]; };
  const encode = s => { const b = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(bin); };
  const decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));
  const imgCache = {};
  // photos are stored in the database as "db:<id>"; they are fetched after the sheet is drawn
  const fillImages = () => $$('img[data-dbimg]').forEach(async img => {
    const id = img.dataset.dbimg;
    if (!imgCache[id]) imgCache[id] = adm('note_image_get', { p_id: id }).catch(() => null);
    const src = await imgCache[id];
    if (src){ img.src = src; img.removeAttribute('data-dbimg'); if (img.parentNode.tagName === 'A') img.parentNode.href = src; }
  });
  const stamp = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; };

  function status(text, bad){
    const el = $('#ntStatus');
    el.textContent = text;
    el.classList.toggle('bad', !!bad);
  }

  // ---------- GitHub (only for "공략으로 올리기") ----------
  async function gh(path, opt = {}){
    if (!state.token){
      const t = (prompt('공략으로 올리려면 GitHub 토큰이 필요합니다 (github_pat_로 시작, 이 기기에 한 번만 저장)') || '').trim();
      if (!t) throw new Error('토큰 없음');
      state.token = t; store.set(TOKEN_KEY, t);
    }
    const r = await fetch(API + path, { ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${state.token}`, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (!r.ok){ if (r.status === 401){ state.token = null; store.set(TOKEN_KEY, null); } const e = new Error(`GitHub ${r.status}`); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json();
  }
  const putFile = (path, b64, message, sha) => gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: b64, branch: C.branch, ...(sha ? { sha } : {}) }) });

  // ---------- database ----------
  const readNotes = () => adm('notes_list', {}).then(list => ({ notes: normalize(list) }));
  // apply a change on screen right away, then save only the notes that changed (one save at a time)
  function commit(message, mutate){
    const before = new Map(state.notes.map(n => [n.id, JSON.stringify(n)]));
    mutate(state.notes);
    render();
    const after = new Map(state.notes.map(n => [n.id, n]));
    const changed = state.notes.filter(n => before.get(n.id) !== JSON.stringify(n));
    const removed = [...before.keys()].filter(id => !after.has(id));
    status('저장 중…');
    queue = queue.then(async () => {
      if (changed.length) await adm('notes_put', { p_notes: changed });
      if (removed.length) await adm('notes_remove', { p_ids: removed });
      status('저장됨 · ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }));
    }).catch(e => {
      status(e.auth ? '저장하지 못했습니다. 관리자 비밀번호를 다시 입력해 주세요.' : '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', true);
      if (e.auth) signOut(); else load();
    });
    return queue;
  }

  // phone screenshots are shrunk to 1600px JPEG before upload
  function shrink(file){
    return new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        ok(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => fail(new Error('image'));
      img.src = URL.createObjectURL(file);
    });
  }
  async function uploadImage(file, id){
    const data = await shrink(file);
    const imgId = `${id}-${Date.now().toString(36)}`;
    await adm('note_image_put', { p_id: imgId, p_data: data });
    imgCache[imgId] = Promise.resolve(data);
    return 'db:' + imgId;
  }

  // ---------- render ----------
  function render(){
    const editable = !!state.pw;
    $('#ntAuth').hidden = editable;
    $('#ntQuick').hidden = !editable;
    $('#ntSignedIn').hidden = !editable;
    $('#ntMain').hidden = !editable;
    renderSugg();
    if (!editable) return;

    // filters
    const tags = [...new Set(state.notes.flatMap(n => n.tags || []))].sort();
    $('#ntFilter').innerHTML = [['all', '전체'], ...Object.entries(TYPES).map(([k, t]) => [k, t.name])]
      .map(([k, v]) => `<button class="mx-chip" data-f="${k}" aria-pressed="${state.filter === k}" style="--cc:var(--nt-${k === 'all' ? 'all' : k})"><i></i>${v} <span class="n">${k === 'all' ? state.notes.length : state.notes.filter(n => n.type === k).length}</span></button>`).join('')
      + tags.map(t => `<button class="nt-tag${state.tag === t ? ' on' : ''}" data-tag="${esc(t)}">#${esc(t)}</button>`).join('');

    const q = state.q.trim().toLowerCase();
    const show = state.notes.filter(n => (state.filter === 'all' || n.type === state.filter) && (!state.tag || (n.tags || []).includes(state.tag))
      && (!q || (n.text + ' ' + Object.values(n.fields || {}).join(' ')).toLowerCase().includes(q)));

    $('#ntTabs').innerHTML = COLS.map(([k, v]) => `<button data-col="${k}" aria-pressed="${state.col === k}">${v} <span>${show.filter(n => n.status === k).length}</span></button>`).join('');
    $('#ntBoard').dataset.col = state.col;
    $('#ntBoard').innerHTML = COLS.map(([k, v]) => {
      const list = show.filter(n => n.status === k);
      return `<section class="nt-col" data-status="${k}">
        <h3>${v} <span>${list.length}</span></h3>
        <div class="nt-drop">${list.length ? list.map(card).join('') : `<p class="nt-empty">${!state.loaded ? '불러오는 중…' : k === 'idea' ? (editable ? '떠오른 걸 위 칸에 한 줄로 적어 보세요.' : '아직 메모가 없습니다.') : k === 'draft' ? '살을 붙이고 있는 메모가 여기에 옵니다.' : '공략으로 올렸거나 제보·제안을 마친 메모가 여기에 옵니다.'}</p>`}</div>
      </section>`;
    }).join('');
  }
  function card(n){
    const [d, t] = progress(n);
    return `<article class="nt-card s-${n.status}" style="--tc:var(--nt-${n.type})" data-id="${n.id}" draggable="true" tabindex="0" role="button" aria-label="${esc(title(n.text))} 열기">
      <span class="nt-chip">${TYPES[n.type] ? TYPES[n.type].name : n.type}</span>
      <h4>${esc(title(n.text))}</h4>
      ${(n.tags || []).length ? `<div class="nt-tags">${n.tags.map(x => `<span>#${esc(x)}</span>`).join('')}</div>` : ''}
      ${n.status === 'draft' ? `<div class="nt-prog" title="채운 항목 ${d}/${t}"><i style="width:${t ? d / t * 100 : 0}%"></i></div>` : ''}
      <div class="nt-meta">${day(n.updated || n.created)}${(n.images || []).length ? ` · 사진 ${n.images.length}` : ''}${n.status === 'draft' ? ` · ${d}/${t}` : ''}${n.guide ? ' · 공략 게시' : ''}${n.reported && TYPES[n.type] && TYPES[n.type].report ? ' · ' + TYPES[n.type].report.done : ''}</div>
    </article>`;
  }

  // ---------- detail sheet ----------
  function openSheet(id){
    const n = state.notes.find(x => x.id === id);
    if (!n) return;
    state.open = id;
    const ro = '';
    const fields = TPL[n.type] || [];
    $('#ntSheetBody').innerHTML = `
      <div class="nt-sh-top">
        <div class="nt-types" role="group" aria-label="분류">${Object.entries(TYPES).map(([k, t]) => `<button type="button" data-stype="${k}" aria-pressed="${n.type === k}" style="--tc:var(--nt-${k})"${ro}>${t.name}</button>`).join('')}</div>
        <button type="button" class="nt-x" data-close aria-label="닫기">✕</button>
      </div>
      <label class="nt-f"><span>메모 <em>첫 줄이 제목이 됩니다 · #태그</em></span><textarea id="shText" rows="4"${ro}>${esc(n.text)}</textarea></label>
      <div class="nt-steps" role="group" aria-label="단계">${COLS.map(([k, v]) => `<button type="button" data-sstatus="${k}" aria-pressed="${n.status === k}"${ro}>${v}</button>`).join('')}</div>
      <h5>살 붙이기 <span id="shProg">${progress(n).join('/')}</span></h5>
      ${fields.map(([k, label]) => `<label class="nt-f"><span>${label}</span><textarea data-field="${k}" rows="${k === 'video' || k === 'thumb' || k === 'summary' ? 1 : 2}"${ro}>${esc((n.fields || {})[k] || '')}</textarea></label>`).join('')}
      ${TYPES[n.type] && TYPES[n.type].report ? `<label class="nt-check"><input type="checkbox" id="shReported"${n.reported ? ' checked' : ''}${ro}>${TYPES[n.type].report.check}</label>` : ''}
      <h5>사진 <span>${(n.images || []).length}</span></h5>
      <div class="nt-imgs">${(n.images || []).map(p => p.startsWith('db:') ? `<a target="_blank" rel="noopener"><img data-dbimg="${esc(p.slice(3))}" alt="첨부 사진"></a>` : '').join('')}
        <label class="nt-addimg">＋ 사진 추가<input type="file" accept="image/*" id="shFile" hidden></label></div>
      ${n.guide ? `<p class="nt-done">공략으로 게시했습니다 · <a href="../guides/${esc(n.guide)}.html">공략 보기</a> (올린 직후에는 2~3분 걸립니다)</p>` : ''}
      ${state.pw ? `<div class="nt-acts">
        ${TYPES[n.type] && TYPES[n.type].report ? `<button type="button" class="mx-btn" data-copybug>${TYPES[n.type].report.copy}</button>` : ''}
        ${n.guide ? '' : `<span class="nt-promote"><select id="shCat" aria-label="공략 주제">${C.cats.map(c => `<option${c === (n.type === 'bug' || n.type === 'suggest' ? '업데이트' : '정보') ? ' selected' : ''}>${c}</option>`).join('')}</select><button type="button" class="mx-btn${TYPES[n.type] && TYPES[n.type].report ? '' : ' primary'}" data-promote>공략으로 올리기</button></span>`}
        <button type="button" class="mx-btn nt-del" data-del>삭제</button>
      </div>` : ''}
      <p class="nt-sh-msg" id="shMsg" role="status"></p>`;
    $('#ntSheet').hidden = false;
    fillImages();
    document.body.classList.add('nt-lock');
    setTimeout(() => $('#shText') && $('#shText').focus(), 0);
  }
  // read the sheet back into a note object (null when nothing changed)
  function collect(){
    const n = state.notes.find(x => x.id === state.open);
    if (!n || !state.pw) return null;
    const text = $('#shText').value.trim();
    const fields = {};
    $$('[data-field]').forEach(t => { if (t.value.trim()) fields[t.dataset.field] = t.value.trim(); });
    const rep = $('#shReported');
    const next = { ...n, text: text || n.text, tags: parseTags(text), fields, ...(rep ? { reported: rep.checked } : {}) };
    // writing details on a fresh idea moves it to "정리 중"
    if (next.status === 'idea' && Object.keys(fields).length && !Object.keys(n.fields || {}).length) next.status = 'draft';
    const same = JSON.stringify({ ...n, updated: 0 }) === JSON.stringify({ ...next, updated: 0 });
    return same ? null : { ...next, updated: now() };
  }
  function closeSheet(){
    const next = collect();
    if (next) commit('수정 · ' + firstLine(next.text), ns => { const i = ns.findIndex(x => x.id === next.id); if (i >= 0) ns[i] = next; });
    state.open = null;
    $('#ntSheet').hidden = true;
    document.body.classList.remove('nt-lock');
  }
  function patchOpen(change, message){
    const next = collect() || { ...state.notes.find(x => x.id === state.open) };
    change(next);
    next.updated = now();
    return commit(message + ' · ' + firstLine(next.text), ns => { const i = ns.findIndex(x => x.id === next.id); if (i >= 0) ns[i] = { ...next }; }).then(() => openSheet(next.id));
  }

  async function promote(){
    const msg = $('#shMsg');
    const next = collect() || { ...state.notes.find(x => x.id === state.open) };
    const cat = $('#shCat').value, slug = stamp();
    msg.textContent = '공략으로 올리는 중…';
    try {
      const imgs = [];
      for (const p of next.images || []){                       // copy photos to the site's uploads folder
        if (!p.startsWith('db:')) continue;
        const data = await adm('note_image_get', { p_id: p.slice(3) });
        if (!data) continue;
        const name = 'notes-' + p.slice(3) + '.jpg';
        await putFile(`public/uploads/${name}`, data.split(',')[1], '공략 사진: ' + name);
        imgs.push('/uploads/' + name);
      }
      const lines = next.text.split('\n'), heading = title(next.text);
      const f = next.fields || {}, labels = Object.fromEntries((TPL[next.type] || []).map(([k, l]) => [k, l]));
      const body = [lines.slice(1).join('\n').trim(),
        ...Object.entries(f).filter(([k]) => k !== 'summary' && k !== 'video').map(([k, v]) => `## ${labels[k] || k}\n\n${v}`),
        ...(f.video ? [`## 관련 영상\n\n${f.video.trim()}`] : []),
        ...imgs.map(src => `![](${src})`)].filter(Boolean).join('\n\n');
      const md = `---\ntitle: ${JSON.stringify(heading)}\ndate: ${slug.slice(0, 4)}-${slug.slice(4, 6)}-${slug.slice(6, 8)}\ncategory: ${JSON.stringify(cat)}\nsummary: ${JSON.stringify(f.summary || '')}\n${imgs[0] ? `cover: ${imgs[0]}\n` : ''}draft: false\n---\n\n${body}\n`;
      await putFile(`content/guides/${slug}.md`, encode(md), '공략 글: ' + heading);
      next.status = 'done'; next.guide = slug; next.updated = now();
      await commit('공략으로 올림 · ' + heading,ns => { const i = ns.findIndex(x => x.id === next.id); if (i >= 0) ns[i] = { ...next }; });
      openSheet(next.id);
    } catch (e){
      msg.textContent = '올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
      msg.classList.add('bad');
    }
  }

  // text to paste into the game company's support form (bugs and suggestions)
  function bugText(n){
    const f = n.fields || {}, t = TYPES[n.type] || TYPES.bug;
    return [`${t.report.head} ${title(n.text)}`, ...(TPL[n.type] || []).map(([k, l]) => `- ${l}: ${f[k] || '-'}`), n.text.split('\n').slice(1).join('\n').trim()].filter(Boolean).join('\n');
  }

  // ---------- suggestions from the public 건의사항 board ----------
  // posts newer than the last "확인함" click get a 새 글 mark; the checkbox marks the post 반영 완료 on the board
  function loadSugg(){
    fetch(`${C.db}/rest/v1/posts?select=id,kind,title,body,nick,done,reply_count,created_at&board=eq.suggest&order=created_at.desc&limit=200`, { headers: { apikey: C.dbKey } })
      .then(r => r.ok ? r.json() : []).then(list => { state.sugg = list; renderSugg(); }).catch(() => {});
  }
  function renderSugg(){
    const box = $('#ntSugg');
    if (!state.pw){ box.hidden = true; return; }
    const seen = store.get(SEEN_KEY) || '';
    const open = state.sugg.filter(p => !p.done), fresh = state.sugg.filter(p => p.created_at > seen);
    const list = state.showDoneSugg ? state.sugg : open;
    box.hidden = false;
    box.innerHTML = `<div class="nt-sg-head">
        <b>건의사항</b><span>남은 건의 ${open.length}개${fresh.length ? ` · <em>새 글 ${fresh.length}</em>` : ''}</span>
        <label class="nt-check"><input type="checkbox" id="sgShowDone"${state.showDoneSugg ? ' checked' : ''}>반영 완료도 보기</label>
        ${fresh.length ? '<button type="button" class="mx-btn" data-sgseen>새 글 다 봤음</button>' : ''}
      </div>
      ${list.length ? `<ul>${list.map(p => `<li class="${p.done ? 'done' : ''}">
        <label class="nt-sg-ck" title="체크하면 건의사항 게시판에 반영 완료로 표시됩니다"><input type="checkbox" data-sgdone="${p.id}"${p.done ? ' checked' : ''}>반영</label>
        ${p.created_at > seen ? '<span class="nt-sg-new">새 글</span>' : ''}
        <span class="nt-sg-kind">${esc(p.kind)}</span>
        <a href="../suggest/index.html#p${p.id}" target="_blank" rel="noopener">${esc(p.title)}</a>
        <span class="nt-sg-meta">${esc(p.nick)} · ${day(p.created_at)}${p.reply_count ? ` · 답글 ${p.reply_count}` : ''}</span>
        ${state.notes.some(n => n.suggestId === p.id) ? '<span class="nt-sg-memo" aria-disabled="true">메모 있음</span>'
          : `<button type="button" class="nt-sg-memo" data-sgmemo="${p.id}" title="이 건의를 아이디어 노트 메모로 만들기">메모로</button>`}
      </li>`).join('')}</ul>` : `<p class="nt-sg-empty">${state.sugg.length ? '남은 건의가 없습니다.' : '아직 들어온 건의가 없습니다.'}</p>`}`;
  }
  $('#ntSugg').addEventListener('change', e => {
    if (e.target.id === 'sgShowDone'){ state.showDoneSugg = e.target.checked; renderSugg(); return; }
    const c = e.target.closest('[data-sgdone]'); if (!c) return;
    const id = +c.dataset.sgdone, done = c.checked;
    adm('admin_set_done', { p_ids: [id], p_done: done })
      .then(() => { const p = state.sugg.find(x => x.id === id); if (p) p.done = done; renderSugg(); })
      .catch(x => { c.checked = !done; status(x.message, true); });
  });
  $('#ntSugg').addEventListener('click', e => {
    if (e.target.closest('[data-sgseen]')){ store.set(SEEN_KEY, new Date().toISOString()); renderSugg(); return; }
    const m = e.target.closest('[data-sgmemo]'); if (!m) return;
    const p = state.sugg.find(x => x.id === +m.dataset.sgmemo); if (!p) return;
    const id = 'n' + Date.now().toString(36), text = `[건의] ${p.title}\n${p.body}\n#건의 (건의사항 게시판 · ${p.nick})`;
    const note = { id, type: 'guide', status: 'idea', text, tags: parseTags(text), fields: {}, images: [], created: now(), updated: now(), suggestId: p.id };
    state.col = 'idea';
    commit('건의 가져옴 · ' + p.title, ns => { ns.unshift(note); });
  });

  // ---------- load + events ----------
  async function load(){
    try {
      const { notes } = await readNotes();
      state.notes = Array.isArray(notes) ? notes : [];
      state.loaded = true;
      render();
    } catch (e){
      state.loaded = true;
      render();
      if (e.auth){ signOut(); $('#ntAuthErr').textContent = e.message; return; }
      status('메모를 불러오지 못했습니다. 새로고침해 주세요.', true);
    }
  }

  function signOut(){ store.set(PW_KEY, null); state.pw = null; state.notes = []; state.loaded = false; render(); }
  $('#ntConnect').addEventListener('submit', async e => {
    e.preventDefault();
    const input = $('#ntToken'), err = $('#ntAuthErr'), t = input.value;
    if (!t){ err.textContent = '관리자 비밀번호를 입력해 주세요.'; return; }
    try {
      if (!(await rpc('admin_check', { p_pw: t }))){ err.textContent = '관리자 비밀번호가 맞지 않습니다.'; return; }
      state.pw = t;
      if (!store.set(PW_KEY, t)) err.textContent = '이 브라우저에 저장할 수 없어서, 새로고침하면 다시 입력해야 합니다.';
      input.value = ''; err.textContent = '';
      render(); load(); loadSugg();
    } catch (x){ err.textContent = x.message; }
  });
  $('#ntSignOut').addEventListener('click', signOut);

  $('#ntTypes').addEventListener('click', e => {
    const b = e.target.closest('[data-type]'); if (!b) return;
    state.type = b.dataset.type;
    $$('#ntTypes [data-type]').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  $('#ntFile').addEventListener('change', e => {
    state.file = e.target.files[0] || null;
    $('#ntFileName').textContent = state.file ? '사진 1장 첨부' : '';
  });
  $('#ntQuick').addEventListener('submit', async e => {
    e.preventDefault();
    const input = $('#ntText'), text = input.value.trim();
    if (!text){ status('한 줄이라도 적어 주세요.', true); input.focus(); return; }
    const id = 'n' + Date.now().toString(36);
    const file = state.file;
    input.value = ''; state.file = null; $('#ntFile').value = ''; $('#ntFileName').textContent = '';
    let images = [];
    if (file){
      status('사진 올리는 중…');
      try { images = [await uploadImage(file, id)]; } catch (x){ status('사진을 올리지 못했습니다. 메모만 저장합니다.', true); }
    }
    const note = { id, type: state.type, status: 'idea', text, tags: parseTags(text), fields: {}, images, created: now(), updated: now() };
    if (state.col !== 'idea'){ state.col = 'idea'; }
    commit('추가 · ' + firstLine(text), ns => { if (!ns.some(x => x.id === id)) ns.unshift(note); });
  });

  $('#ntFilter').addEventListener('click', e => {
    const f = e.target.closest('[data-f]'); if (f){ state.filter = f.dataset.f; render(); return; }
    const t = e.target.closest('[data-tag]'); if (t){ state.tag = state.tag === t.dataset.tag ? null : t.dataset.tag; render(); }
  });
  $('#ntSearch').addEventListener('input', e => { state.q = e.target.value; render(); });
  $('#ntTabs').addEventListener('click', e => { const b = e.target.closest('[data-col]'); if (b){ state.col = b.dataset.col; render(); } });

  const board = $('#ntBoard');
  board.addEventListener('click', e => { const c = e.target.closest('.nt-card'); if (c) openSheet(c.dataset.id); });
  board.addEventListener('keydown', e => { const c = e.target.closest('.nt-card'); if (c && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); openSheet(c.dataset.id); } });
  // drag a card to another column
  board.addEventListener('dragstart', e => { const c = e.target.closest('.nt-card'); if (c){ e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('dragging'); } });
  board.addEventListener('dragend', e => { const c = e.target.closest('.nt-card'); if (c) c.classList.remove('dragging'); $$('.nt-col.over').forEach(x => x.classList.remove('over')); });
  board.addEventListener('dragover', e => { const col = e.target.closest('.nt-col'); if (col && state.pw){ e.preventDefault(); $$('.nt-col').forEach(x => x.classList.toggle('over', x === col)); } });
  board.addEventListener('drop', e => {
    const col = e.target.closest('.nt-col'); if (!col || !state.pw) return;
    e.preventDefault(); col.classList.remove('over');
    const id = e.dataTransfer.getData('text/plain'), to = col.dataset.status;
    const n = state.notes.find(x => x.id === id);
    if (n && n.status !== to) commit('이동 · ' + firstLine(n.text), ns => { const x = ns.find(y => y.id === id); if (x){ x.status = to; x.updated = now(); } });
  });

  const sheet = $('#ntSheet');
  sheet.addEventListener('click', e => {
    if (e.target === sheet || e.target.closest('[data-close]')){ closeSheet(); return; }
    const ty = e.target.closest('[data-stype]'); if (ty){ patchOpen(n => { n.type = ty.dataset.stype; }, '분류 변경'); return; }
    const st = e.target.closest('[data-sstatus]'); if (st){ patchOpen(n => { n.status = st.dataset.sstatus; }, '이동'); return; }
    if (e.target.closest('[data-promote]')){ promote(); return; }
    if (e.target.closest('[data-copybug]')){
      const n = collect() || state.notes.find(x => x.id === state.open), msg = $('#shMsg');
      navigator.clipboard.writeText(bugText(n)).then(() => { msg.textContent = (n.type === 'suggest' ? '제안문' : '제보문') + '을 복사했습니다. 고객센터 문의 칸에 붙여 넣으세요.'; }, () => { msg.textContent = '복사하지 못했습니다. 브라우저 설정을 확인해 주세요.'; });
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del){
      if (!del.classList.contains('armed')){ del.classList.add('armed'); del.textContent = '한 번 더 누르면 삭제'; return; }
      const id = state.open, n = state.notes.find(x => x.id === id);
      state.open = null; sheet.hidden = true; document.body.classList.remove('nt-lock');
      commit('삭제 · ' + firstLine(n ? n.text : ''), ns => { const i = ns.findIndex(x => x.id === id); if (i >= 0) ns.splice(i, 1); });
    }
  });
  sheet.addEventListener('input', e => { if (e.target.matches('[data-field]')){ const n = collect(); if (n) $('#shProg').textContent = progress(n).join('/'); } });
  sheet.addEventListener('change', async e => {
    if (e.target.id !== 'shFile' || !e.target.files[0]) return;
    const msg = $('#shMsg'); msg.textContent = '사진 올리는 중…';
    try { const p = await uploadImage(e.target.files[0], state.open); patchOpen(n => { n.images = [...(n.images || []), p]; }, '사진 추가'); }
    catch (x){ msg.textContent = '사진을 올리지 못했습니다.'; }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
  window.addEventListener('beforeunload', e => { if (!sheet.hidden && collect()){ e.preventDefault(); e.returnValue = ''; } });

  render();
  if (state.pw){ load(); loadSugg(); }
})();
