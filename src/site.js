// Shared behaviour: topic filters, guide search, video player, trade/clan boards.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e){ return null; } },
    set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e){ return false; } },
  };

  // ----- visitor count: each browser is counted once per day (KST) on whatever page it opens first.
  // Free counter at abacus.jasoncameron.dev; no personal data is sent. The home page shows today's and the total count.
  (() => {
    const API = 'https://abacus.jasoncameron.dev', NS = 'l2m-wiki-arcade2523';
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const fresh = store.get('l2mwiki-visit') !== day;
    const call = (op, key) => fetch(`${API}/${op}/${NS}/${key}`).then(r => r.ok ? r.json() : { value: 0 }).then(j => j.value || 0);
    const op = fresh ? 'hit' : 'get';
    Promise.all([call(op, 'day-' + day), call(op, 'total')]).then(([today, total]) => {
      if (fresh) store.set('l2mwiki-visit', day);
      const t = $('#mxToday'), a = $('#mxTotal');
      if (t) t.textContent = today.toLocaleString('ko-KR');
      if (a) a.textContent = ' · 누적 ' + total.toLocaleString('ko-KR');
    }).catch(() => { const t = $('#mxToday'); if (t) t.textContent = '–'; });
  })();

  // ----- light / dark toggle (light is the default; the choice is remembered per browser) -----
  const themeBtn = $('#mxTheme');
  if (themeBtn) themeBtn.addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('l2mwiki-theme', dark ? 'dark' : 'light'); } catch (e){}
  });

  // ----- filter chips + text search over a card list -----
  $$('[data-filter]').forEach(box => {
    const list = $(box.dataset.filter);
    if (!list) return;
    const items = $$('[data-cat]', list);
    const input = box.dataset.search ? $(box.dataset.search) : null;
    const empty = box.dataset.empty ? $(box.dataset.empty) : null;
    const limit = +box.dataset.limit || Infinity;
    let cat = 'all';
    const apply = () => {
      const q = input ? input.value.trim().toLowerCase() : '';
      let shown = 0;
      for (const it of items){
        const ok = (cat === 'all' || it.dataset.cat === cat) && (!q || it.dataset.text.includes(q));
        it.hidden = !(ok && shown < limit);
        if (ok) shown++;
      }
      if (empty) empty.hidden = shown > 0;
    };
    box.addEventListener('click', e => {
      const b = e.target.closest('.mx-chip'); if (!b) return;
      cat = b.dataset.cat;
      $$('.mx-chip', box).forEach(x => x.setAttribute('aria-pressed', x === b));
      apply();
    });
    if (input){
      const q = new URLSearchParams(location.search).get('q');
      if (q) input.value = q;
      input.addEventListener('input', apply);
    }
    apply();
  });

  // ----- video page: click a row to play it -----
  const player = $('#mxPlayer');
  if (player){
    $$('.mx-vrow').forEach(row => row.addEventListener('click', () => {
      player.src = `https://www.youtube-nocookie.com/embed/${row.dataset.id}?autoplay=1&rel=0`;
      $$('.mx-vrow').forEach(r => r.setAttribute('aria-current', r === row));
      $('#mxPlayerTitle').textContent = row.dataset.title;
      player.scrollIntoView({ block: 'nearest' });
    }));
  }

  // ----- boards (trade / clan / suggest): everyone reads every post; writes go through checked DB functions -----
  const DB = 'https://emcahtrzhbnyptosmvwd.supabase.co', DBKEY = 'sb_publishable_WceQ_7rzIUU_QQ63DLcm3Q_GR0Ssqdp';
  const dbGet = q => fetch(`${DB}/rest/v1/${q}`, { headers: { apikey: DBKEY } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('목록을 불러오지 못했어요')));
  const dbCall = (fn, args) => fetch(`${DB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: DBKEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  }).then(async r => {
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e){}
    if (!r.ok) throw new Error((j && j.message) || '잠시 후 다시 시도해 주세요');
    return j;
  });
  const ago = iso => {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return '방금';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전';
    return new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
  };
  const DONE = { trade: '거래 완료', clan: '모집 완료', suggest: '반영 완료' };
  const FIRST = { trade: '팝니다', clan: '혈맹원 모집', suggest: '' };
  const COLS = 'id,board,kind,server,title,price,style,play_time,contact,body,nick,done,reply_count,created_at';

  // home page: newest three posts of each board
  $$('[data-live]').forEach(box => {
    const b = box.dataset.live;
    dbGet(`posts?select=id,kind,title,done&board=eq.${b}&order=created_at.desc&limit=3`).then(rows => {
      box.innerHTML = rows.length ? rows.map(p => `<a href="${box.nextElementSibling.getAttribute('href')}#p${p.id}"><span class="mx-badge ${p.done ? 'done' : p.kind === FIRST[b] ? 'sell' : 'buy'}">${esc(p.done ? DONE[b] : p.kind)}</span><span class="t">${esc(p.title)}</span></a>`).join('')
        : '<div class="mx-mini-empty">아직 글이 없어요. 첫 글을 올려 보세요.</div>';
    }).catch(() => { box.innerHTML = '<div class="mx-mini-empty">글을 불러오지 못했어요.</div>'; });
  });

  const board = $('#mxBoard');
  if (board){
    const kind = board.dataset.board;
    const form = $('#mxForm'), err = $('#mxFormErr');
    const fServer = $('#fServer'), fType = $('#fType'), fText = $('#fText'), fHide = $('#fHideDone');
    const NICK = 'l2mwiki-nick';
    let all = [], open = new Set(location.hash.startsWith('#p') ? [+location.hash.slice(2)] : []);
    const replies = {};
    // admin mode: the admin password is kept only for this tab (sessionStorage) and checked by the database
    const AKEY = 'l2mwiki-admin';
    let admin = (() => { try { return sessionStorage.getItem(AKEY) || ''; } catch (e){ return ''; } })();
    const picked = new Set();
    const adminCall = (fn, args) => dbCall(fn, { ...args, p_pw: admin }).then(r => {
      if (r === -1 || r === false) throw new Error('관리자 비밀번호가 맞지 않아요');
      return r;
    }).catch(e => { if (/function|schema cache/i.test(e.message)) e.message = '관리자 기능이 아직 설정되지 않았어요 (supabase/admin.sql 실행 필요)'; throw e; });

    const meta = p => [
      p.server && `<span>${esc(p.server)} 서버</span>`,
      p.style && `<span>성향: ${esc(p.style)}</span>`,
      p.play_time && `<span>활동: ${esc(p.play_time)}</span>`,
      p.contact && `<span>연락: ${esc(p.contact)}</span>`,
      `<span>${esc(p.nick)}</span>`,
    ].filter(Boolean).join('');
    const thread = p => {
      const rs = replies[p.id];
      const list = !rs ? '<p class="muted">답글을 불러오는 중…</p>'
        : rs.length ? rs.map(r => `<div class="mx-reply"><b>${esc(r.nick)}</b><span class="when">${ago(r.created_at)}</span><button class="del" data-rdel="${r.id}" data-post="${p.id}">삭제</button><p>${esc(r.body)}</p></div>`).join('')
        : '<p class="muted">아직 답글이 없어요.</p>';
      return `<div class="mx-thread">
        ${p.body ? `<p class="mx-body">${esc(p.body)}</p>` : ''}
        <div class="mx-replies">${list}</div>
        <form class="mx-rform" data-post="${p.id}">
          <input name="nick" placeholder="닉네임" maxlength="16" value="${esc(store.get(NICK) || '')}" aria-label="닉네임">
          <input name="pw" type="password" placeholder="비밀번호(삭제용)" maxlength="40" aria-label="답글 비밀번호" autocomplete="new-password">
          <input name="body" class="grow" placeholder="답글 쓰기 (300자까지)" maxlength="300" aria-label="답글 내용">
          <button class="mx-btn primary">등록</button>
          <span class="err" role="alert"></span>
        </form>
        <div class="own"><button class="act" data-done="${p.id}">${p.done ? '완료 취소' : DONE[kind] + '로 표시'}</button><button class="del" data-del="${p.id}">글 삭제</button></div>
      </div>`;
    };
    const row = p => `
      <div class="mx-post${p.done ? ' done' : ''}${open.has(p.id) ? ' open' : ''}" id="p${p.id}">
        ${admin ? `<span class="lead"><input type="checkbox" class="pick" data-pick="${p.id}"${picked.has(p.id) ? ' checked' : ''} aria-label="선택">` : ''}${p.done ? `<span class="mx-badge done">${DONE[kind]}</span>` : `<span class="mx-badge ${kind === 'suggest' ? 'ex' : p.kind === FIRST[kind] ? 'sell' : 'buy'}">${esc(p.kind)}</span>`}${admin ? '</span>' : ''}
        <button class="tt" data-open="${p.id}" aria-expanded="${open.has(p.id)}">${esc(p.title)}${p.reply_count ? ` <span class="rc">답글 ${p.reply_count}</span>` : ''}</button>
        <span class="rt">${p.price ? `<span class="price">${esc(p.price)}</span><br>` : ''}<span class="num" style="color:var(--muted)">${ago(p.created_at)}</span></span>
        <span class="sub">${meta(p)}</span>
        ${open.has(p.id) ? thread(p) : ''}
      </div>`;

    const render = () => {
      if (fServer){
        const cur = fServer.value, servers = [...new Set(all.map(p => p.server).filter(Boolean))].sort();
        fServer.innerHTML = '<option value="">모든 서버</option>' + servers.map(s => `<option${s === cur ? ' selected' : ''}>${esc(s)}</option>`).join('');
      }
      const q = fText.value.trim().toLowerCase();
      const rows = all.filter(p => (!fServer || !fServer.value || p.server === fServer.value) && (!fType.value || p.kind === fType.value)
        && (!fHide.checked || !p.done) && (!q || (p.title + ' ' + p.body).toLowerCase().includes(q)));
      board.innerHTML = rows.length ? rows.map(row).join('')
        : `<div class="mx-empty" style="border:0">${all.length ? '조건에 맞는 글이 없습니다.' : '아직 글이 없습니다. 첫 글을 올려 보세요.'}</div>`;
      $('#mxCount').textContent = rows.length + '건';
      $('#mxAdminBar').hidden = !admin; $('#mxAdmin').hidden = !!admin;
      $('#mxPicked').textContent = picked.size + '개 선택';
    };
    const loadReplies = id => dbGet(`replies?select=id,nick,body,created_at&post_id=eq.${id}&order=created_at`)
      .then(rs => { replies[id] = rs; render(); }).catch(() => { replies[id] = []; render(); });
    const load = () => dbGet(`posts?select=${COLS}&board=eq.${kind}&order=created_at.desc&limit=300`).then(rows => {
      all = rows; render(); open.forEach(loadReplies);
      const t = location.hash && $(location.hash); if (t) t.scrollIntoView({ block: 'center' });
    }).catch(e => { board.innerHTML = `<div class="mx-empty" style="border:0">${esc(e.message)}. 새로고침해 보세요.</div>`; });

    [fServer, fType, fHide].forEach(el => el && el.addEventListener('change', render));
    fText.addEventListener('input', render);
    $('#mxWrite').addEventListener('click', () => {
      form.hidden = !form.hidden;
      if (!form.hidden){ if (!form.nick.value) form.nick.value = store.get(NICK) || ''; form.querySelector('input,select').focus(); }
    });
    $('#mxCancel').addEventListener('click', () => { form.hidden = true; err.textContent = ''; });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form).entries());
      const btn = form.querySelector('.acts .primary'); btn.disabled = true; err.textContent = '';
      dbCall('create_post', { p_board: kind, p_kind: d.kind || '', p_server: d.server || '', p_title: d.title || '', p_price: d.price || '',
        p_style: d.style || '', p_play_time: d.play_time || '', p_contact: d.contact || '', p_body: d.body || '', p_nick: d.nick || '', p_pw: d.pw || '' })
        .then(() => { store.set(NICK, d.nick.trim()); form.reset(); form.hidden = true; return load(); })
        .catch(x => { err.textContent = x.message; }).finally(() => { btn.disabled = false; });
    });
    board.addEventListener('click', e => {
      const o = e.target.closest('[data-open]');
      if (o){ const id = +o.dataset.open; if (open.has(id)) open.delete(id); else { open.add(id); if (!replies[id]) loadReplies(id); } render(); return; }
      const d = e.target.closest('[data-done]');
      if (d){
        const p = all.find(x => x.id === +d.dataset.done);
        if (admin){ adminCall('admin_set_done', { p_ids: [p.id], p_done: !p.done }).then(load).catch(x => alert(x.message)); return; }
        const pw = prompt('글 쓸 때 정한 비밀번호를 입력하세요');
        if (pw) dbCall('set_post_done', { p_id: p.id, p_pw: pw, p_done: !p.done }).then(load).catch(x => alert(x.message));
        return;
      }
      const x = e.target.closest('[data-del]');
      if (x){
        if (admin){ if (confirm('이 글을 지울까요? 답글도 함께 지워집니다.')) adminCall('admin_delete_posts', { p_ids: [+x.dataset.del] }).then(load).catch(y => alert(y.message)); return; }
        const pw = prompt('글을 지우려면 글 비밀번호를 입력하세요. 답글도 함께 지워집니다.');
        if (pw) dbCall('delete_post', { p_id: +x.dataset.del, p_pw: pw }).then(load).catch(y => alert(y.message));
        return;
      }
      const r = e.target.closest('[data-rdel]');
      if (r){
        if (admin){ adminCall('admin_delete_reply', { p_id: +r.dataset.rdel }).then(() => { delete replies[r.dataset.post]; return load(); }).catch(y => alert(y.message)); return; }
        const pw = prompt('답글을 지우려면 답글 비밀번호를 입력하세요');
        if (pw) dbCall('delete_reply', { p_id: +r.dataset.rdel, p_pw: pw }).then(() => { delete replies[r.dataset.post]; return load(); }).catch(y => alert(y.message));
      }
    });
    board.addEventListener('change', e => {
      const c = e.target.closest('[data-pick]'); if (!c) return;
      if (c.checked) picked.add(+c.dataset.pick); else picked.delete(+c.dataset.pick);
      $('#mxPicked').textContent = picked.size + '개 선택';
    });
    $('#mxAdmin').addEventListener('click', () => {
      const pw = prompt('관리자 비밀번호를 입력하세요'); if (!pw) return;
      dbCall('admin_check', { p_pw: pw }).then(ok => {
        if (!ok) throw new Error('관리자 비밀번호가 맞지 않아요');
        admin = pw; try { sessionStorage.setItem(AKEY, pw); } catch (e){}
        render();
      }).catch(e => alert(/function|schema cache/i.test(e.message) ? '관리자 기능이 아직 설정되지 않았어요 (supabase/admin.sql 실행 필요)' : e.message));
    });
    $('#mxAdminBar').addEventListener('click', e => {
      const b = e.target.closest('[data-admin]'); if (!b) return;
      const act = b.dataset.admin, ids = [...picked];
      if (act === 'off'){ admin = ''; picked.clear(); try { sessionStorage.removeItem(AKEY); } catch (x){} render(); return; }
      if (act === 'all'){ $('[data-pick]', board).forEach(c => picked.add(+c.dataset.pick)); render(); return; }
      if (!ids.length){ alert('먼저 글을 선택하세요'); return; }
      if (act === 'del' && !confirm(ids.length + '개 글을 지울까요? 답글도 함께 지워지고 되돌릴 수 없어요.')) return;
      (act === 'del' ? adminCall('admin_delete_posts', { p_ids: ids }) : adminCall('admin_set_done', { p_ids: ids, p_done: true }))
        .then(() => { picked.clear(); return load(); }).catch(x => alert(x.message));
    });
    board.addEventListener('submit', e => {
      const f = e.target.closest('.mx-rform'); if (!f) return;
      e.preventDefault();
      const id = +f.dataset.post, rerr = $('.err', f), btn = $('button', f);
      btn.disabled = true; rerr.textContent = '';
      dbCall('add_reply', { p_post_id: id, p_nick: f.nick.value, p_body: f.body.value, p_pw: f.pw.value })
        .then(() => { store.set(NICK, f.nick.value.trim()); delete replies[id]; return load(); })
        .catch(x => { rerr.textContent = x.message; btn.disabled = false; });
    });
    load();
  }

  // ----- 궁금한것: questions from anyone, answers only from the admin (supabase/qna.sql) -----
  const qna = $('#mxQna');
  if (qna){
    const form = $('#qaForm'), err = $('#qaErr'), fil = $('#qaFilter'), txt = $('#qaText');
    const AKEY = 'l2mwiki-admin', NICK = 'l2mwiki-nick';
    let admin = (() => { try { return sessionStorage.getItem(AKEY) || ''; } catch (e){ return ''; } })();
    let all = [], ans = {};
    const adminCall = (fn, args) => dbCall(fn, { ...args, p_pw: admin }).then(r => {
      if (r === -1 || r === false) throw new Error('관리자 비밀번호가 맞지 않아요');
      return r;
    }).catch(e => { if (/function|schema cache/i.test(e.message)) e.message = '질문 게시판이 아직 설정되지 않았어요 (supabase/qna.sql 실행 필요)'; throw e; });
    const lines = s => esc(s).replace(/\n/g, '<br>');
    const item = p => {
      const as = ans[p.id] || [];
      return `<div class="mx-qa${p.done ? ' done' : ''}" id="p${p.id}">
        <div class="q"><span class="mk">Q</span><p>${lines(p.body || p.title)}</p><span class="mx-badge ${p.done ? 'done' : 'wait'}">${p.done ? '답변완료' : '답변 대기'}</span></div>
        <div class="who">${esc(p.nick)} · ${ago(p.created_at)}${admin ? ` · <button class="del" data-qdel="${p.id}">질문 삭제</button>` : ''}</div>
        ${as.map(a => `<div class="a"><span class="mk">ㄴ</span><div><b>오락실</b><span class="when">${ago(a.created_at)}</span>${admin ? `<button class="del" data-adel="${a.id}" data-post="${p.id}">삭제</button>` : ''}<p>${lines(a.body)}</p></div></div>`).join('')}
        ${admin ? `<form class="mx-answer" data-post="${p.id}"><textarea name="body" rows="2" maxlength="1000" placeholder="${as.length ? '답변 더 달기' : '답변 쓰기'}" aria-label="답변"></textarea><button class="mx-btn primary">답변 달기</button><span class="err" role="alert"></span></form>` : ''}
      </div>`;
    };
    const render = () => {
      const q = txt.value.trim().toLowerCase(), f = fil.value;
      const rows = all.filter(p => (!f || (f === 'done') === !!p.done)
        && (!q || (p.body + ' ' + (ans[p.id] || []).map(a => a.body).join(' ')).toLowerCase().includes(q)));
      qna.innerHTML = rows.length ? rows.map(item).join('')
        : `<div class="mx-empty" style="border:0">${all.length ? '조건에 맞는 질문이 없습니다.' : '아직 질문이 없어요. 첫 질문을 남겨 보세요.'}</div>`;
      $('#qaCount').textContent = rows.length + '건';
      $('#qaAdminBar').hidden = !admin; $('#qaAdmin').hidden = !!admin;
    };
    const load = () => dbGet(`posts?select=id,title,body,nick,done,created_at&board=eq.qna&order=created_at.desc&limit=300`).then(rows => {
      all = rows;
      const ids = rows.filter(p => p.done || admin).map(p => p.id);
      return ids.length ? dbGet(`replies?select=id,post_id,body,created_at&post_id=in.(${ids.join(',')})&order=created_at`) : [];
    }).then(rs => {
      ans = {}; rs.forEach(r => (ans[r.post_id] = ans[r.post_id] || []).push(r));
      render();
      const t = location.hash && $(location.hash); if (t) t.scrollIntoView({ block: 'center' });
    }).catch(e => { qna.innerHTML = `<div class="mx-empty" style="border:0">${esc(e.message)}. 새로고침해 보세요.</div>`; });

    form.nick.value = store.get(NICK) || '';
    form.addEventListener('submit', e => {
      e.preventDefault();
      const btn = $('button', form); btn.disabled = true; err.textContent = '';
      dbCall('ask_question', { p_body: form.body.value, p_nick: form.nick.value })
        .then(() => { if (form.nick.value.trim()) store.set(NICK, form.nick.value.trim()); form.body.value = ''; return load(); })
        .catch(x => { err.textContent = /function|schema cache/i.test(x.message) ? '질문 게시판을 준비 중이에요. 잠시 뒤에 다시 시도해 주세요.' : x.message; })
        .finally(() => { btn.disabled = false; });
    });
    fil.addEventListener('change', render);
    txt.addEventListener('input', render);
    qna.addEventListener('submit', e => {
      const f = e.target.closest('.mx-answer'); if (!f) return;
      e.preventDefault();
      const btn = $('button', f), ferr = $('.err', f); btn.disabled = true; ferr.textContent = '';
      adminCall('admin_answer', { p_id: +f.dataset.post, p_body: f.body.value }).then(load)
        .catch(x => { ferr.textContent = x.message; btn.disabled = false; });
    });
    qna.addEventListener('click', e => {
      const d = e.target.closest('[data-qdel]');
      if (d){ if (confirm('이 질문을 지울까요? 답변도 함께 지워집니다.')) adminCall('admin_delete_posts', { p_ids: [+d.dataset.qdel] }).then(load).catch(x => alert(x.message)); return; }
      const a = e.target.closest('[data-adel]');
      if (a && confirm('이 답변을 지울까요?')){
        const pid = +a.dataset.post, left = (ans[pid] || []).length - 1;
        adminCall('admin_delete_reply', { p_id: +a.dataset.adel })
          .then(() => left ? null : adminCall('admin_set_done', { p_ids: [pid], p_done: false })).then(load).catch(x => alert(x.message));
      }
    });
    $('#qaAdmin').addEventListener('click', () => {
      const pw = prompt('관리자 비밀번호를 입력하세요'); if (!pw) return;
      dbCall('admin_check', { p_pw: pw }).then(ok => {
        if (!ok) throw new Error('관리자 비밀번호가 맞지 않아요');
        admin = pw; try { sessionStorage.setItem(AKEY, pw); } catch (e){}
        load();
      }).catch(e => alert(e.message));
    });
    $('#qaAdminOff').addEventListener('click', () => { admin = ''; try { sessionStorage.removeItem(AKEY); } catch (e){} load(); });
    load();
  }
})();

// article photos: tap to open full size (tall images scroll inside the viewer)
(() => {
  const prose = document.querySelector('.mx-prose');
  if (!prose) return;
  prose.addEventListener('click', e => {
    const img = e.target.closest('img');
    if (!img || img.closest('a')) return;
    const box = document.createElement('div');
    box.className = 'mx-zoom';
    box.innerHTML = `<button class="mx-zoom-x" aria-label="닫기">✕</button><img src="${img.currentSrc || img.src}" alt="${(img.alt || '').replace(/"/g, '&quot;')}">`;
    const close = () => { box.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
    const onKey = ev => { if (ev.key === 'Escape') close(); };
    box.addEventListener('click', ev => { if (ev.target === box || ev.target.closest('.mx-zoom-x')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    document.body.appendChild(box);
  });
})();
