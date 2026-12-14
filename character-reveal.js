(() => {
  const SFX = window.SFX || { play() {} };   // ไม่มี sfx.js ก็เล่นได้ปกติ แค่ไม่มีเสียง
  const $ = s => document.querySelector(s);
  const CHARS = REVEAL_CHARACTERS;
  /* ความเร็วตอนเฉลย (มิลลิวินาที) — ยิ่งเลขมากยิ่งช้า
     จังหวะนี้เป็นส่วนของตัวเกม จึงทำงานเสมอ ไม่ขึ้นกับการตั้งค่า "ลดการเคลื่อนไหว" ของเครื่อง */
  const T = {
    startDelay:    700,    // รอก่อนเริ่มเปิดแผ่นแรก
    step:          { normal: 109, challenge: 114 },   // ระยะห่างระหว่างแผ่นตอนเฉลย/ยอมแพ้ (แยกตามโหมด)
    fade:          900,    // แต่ละแผ่นใช้เวลาจางหายเท่าไร
    holdNormal:    1500,   // ค้างหลังเปิดครบ (โหมดง่าย)
    holdChallenge: 500,    // ค้างหน้าโจทย์หลังเปิดครบ (โหมดท้าทาย) 0.5 วิ แล้วเริ่มซูมออก
    zoom:          6000,   // เวลาซูมออกเป็นภาพเต็ม
    overHold:      2500,   // จบเกมเพราะคะแนนหมด: ค้างให้ดูเฉลยก่อนขึ้นกล่อง "จบเกม"
    overHoldSkip:  700,    // ...ถ้ากดข้าม
    reframe:       900     // เฉลยแล้วภาพค่อยๆ เลื่อน/ซูมกลับเป็นภาพต้นฉบับ (โหมดง่าย)
  };

  // โหมดง่าย: ทุกรอบซูมภาพเข้าแล้วเลื่อนแบบสุ่ม เพื่อไม่ให้หน้าตัวละครอยู่ตรงกลางกระดานเสมอ (ช่อง 12–13)
  //   ภาพเต็มกรอบเสมอ (ซูมก่อนเลื่อน จึงไม่มีขอบว่าง) · เลื่อนได้สูงสุด (zoom-1)/2 ของกรอบต่อด้าน
  const FRAME = {
    zoomMin: 1.25, zoomMax: 1.40,   // ช่วงซูม
    shiftX:  [.75, 1],              // เลื่อนแนวนอน กี่ส่วนของระยะสูงสุด (ทิศซ้าย/ขวาสุ่ม)
    shiftY:  [.40, 1]               // เลื่อนแนวตั้ง (ทิศบน/ล่างสุ่ม)
  };
  function randomFrame() {
    const r = (a, b) => a + Math.random() * (b - a), sign = () => (Math.random() < .5 ? -1 : 1);
    const z = r(FRAME.zoomMin, FRAME.zoomMax), max = (z - 1) / 2 * 100;     // % ของกรอบ
    const tx = sign() * r(...FRAME.shiftX) * max, ty = sign() * r(...FRAME.shiftY) * max;
    return 'translate(' + tx.toFixed(2) + '%, ' + ty.toFixed(2) + '%) scale(' + z.toFixed(3) + ')';
  }
  const ZOOM_EASE = 'cubic-bezier(.45, .05, .25, 1)';
  const ALL_DONE = 'เล่นโจทย์ในโหมดนี้ครบทุกข้อแล้ว · กด “ประวัติ” มุมขวาล่างแล้วเลือก “ล้างความคืบหน้า” เพื่อเริ่มใหม่ หรือรออัปเดตโจทย์ใหม่';

  const CFG = {
    normal:    { label: 'โหมดง่าย', cols: 8, rows: 4, pool: REVEAL_NORMAL.slice() },
    challenge: { label: 'โหมดท้าทาย', cols: 9, rows: 5, pool: Object.keys(REVEAL_CHALLENGE) }
  };

  /* ---------- ระบบความคืบหน้า (แนวเดียวกับ Order Up!) ----------
     จดลง localStorage ของเบราว์เซอร์ แยกตามโหมด จึงไม่หายเมื่อรีเฟรช/กลับหน้าแรก/เลือกโหมดใหม่
       used  = ชื่อโจทย์ที่ออกแล้ว (จดตั้งแต่โจทย์ขึ้นหน้าจอ) → "เล่นต่อ" จะสุ่มเฉพาะข้อที่ยังไม่เคยออก
       round = เลขข้อล่าสุด · hist = ประวัติคะแนนแต่ละข้อที่จบแล้ว
       cur   = ข้อที่เล่นค้างอยู่ (แผ่นที่เปิดแล้ว/คะแนน/ครั้งที่ทายผิด/ชื่อที่ทายแล้ว) ไว้เล่นต่อเมื่อกลับมาเลือกโหมดเดิม
     ล้างได้ทีละโหมดจากปุ่ม "ล้างความคืบหน้า" ท้ายแท็บประวัติ */
  const KEY = 'characterRevealProgress';
  const MODES = ['normal', 'challenge'];
  const blank = () => ({
    used: { normal: [], challenge: [] }, round: { normal: 0, challenge: 0 },
    hist: { normal: [], challenge: [] }, cur: { normal: null, challenge: null }
  });
  function load() {
    const s = blank();
    try {
      const d = JSON.parse(localStorage.getItem(KEY)) || {};
      MODES.forEach(m => {
        if (Array.isArray(d.used && d.used[m])) s.used[m] = d.used[m].filter(x => typeof x === 'string');
        if (Array.isArray(d.hist && d.hist[m])) s.hist[m] = d.hist[m].filter(e => e && typeof e.name === 'string' && Number.isFinite(e.n) && Number.isFinite(e.score));
        if (Number.isInteger(d.round && d.round[m])) s.round[m] = d.round[m];
        if (d.cur && d.cur[m] && typeof d.cur[m] === 'object') s.cur[m] = d.cur[m];
      });
    } catch (e) { /* อ่านไม่ได้ = เริ่มใหม่ */ }
    return s;
  }
  let save = load();
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* เบราว์เซอร์บล็อกการจด: เล่นต่อได้ แค่ไม่ถูกจำข้ามหน้า */ } };
  const unused = m => CFG[m].pool.filter(n => !save.used[m].includes(n));
  const hasLeft = () => unused(mode).length > 0;
  const assetBase = (m, name) => 'images/reveal/' + (m === 'normal' ? 'normal/' : 'challenge/') + enc(name);

  let mode = null, S = null, active = -1, matches = [], matchLang = 'th';

  const el = {
    screens: { mode: $('#screen-mode'), play: $('#screen-play'), end: $('#screen-end') },
    score: $('#score'), board: $('#board'), grid: $('#grid'),
    main: $('#img-main'), full: $('#img-full'), input: $('#guess'), sug: $('#suggest'),
    guessRow: $('#guess-row'), resultRow: $('#result-row'), resultText: $('#result-text'),
    hint: $('#hint'), skip: $('#skip'), toSummary: $('#to-summary'),
    endScore: $('#end-score'), endNote: $('#end-note'), dlg: $('#confirm'),
    histBtn: $('#hist-toggle'), histPanel: $('#hist-panel'), histList: $('#hist-list'),
    histSub: $('#hist-sub'), histEmpty: $('#hist-empty'), histCount: $('#hist-count'), histReset: $('#hist-reset')
  };

  const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const squash = s => norm(s).replace(/\s/g, '');
  const level = n => (n >= 60 ? 'high' : n >= 30 ? 'mid' : 'low');
  const enc = n => encodeURIComponent(n);
  const show = id => {
    Object.entries(el.screens).forEach(([k, s]) => { s.hidden = k !== id; });
    el.histBtn.hidden = id === 'mode';
    if (id === 'mode') setHist(false);
    if (id !== 'play') setInfo(false);
    scrollTo(0, 0);
  };
  const later = (fn, ms) => { S.timers.push(setTimeout(fn, ms)); };
  const say = (t, err) => { el.hint.textContent = t || ''; el.hint.classList.toggle('err', !!err); };

  /* ---------- คะแนน ----------
     แผ่นแรกฟรี จากนั้นหักแผ่นละ 5 จนเหลือ 50 หรือน้อยกว่า
     แล้วเฉลี่ยคะแนนที่เหลือกับแผ่นที่ยังปิดอยู่ (เปิดแผ่นสุดท้าย = 0 พอดี)
     ทายผิด: หัก 5, 10, 15 ... · คะแนนเหลือ 0 = จบเกม */
  const WRONG_STEP = 5;
  const nextCost = () => !S.opened ? 0 : S.score > 50 ? 5 : Math.ceil(S.score / (S.total - S.opened));

  function renderScore(pop) {
    el.score.textContent = S.score + '/100';
    el.score.dataset.level = level(S.score);
    if (pop) { el.score.classList.remove('pop'); void el.score.offsetWidth; el.score.classList.add('pop'); }
  }

  /* ---------- เริ่มโจทย์ ---------- */
  function pick() {
    const left = unused(mode);
    if (!left.length) return null;
    const n = left[Math.floor(Math.random() * left.length)];
    save.used[mode].push(n);
    return n;
  }

  // ข้อที่ค้างไว้ของโหมดนั้น (ตรวจความถูกต้องก่อน ถ้าเสียหรือโจทย์ถูกถอดจากรายการแล้วก็ทิ้ง)
  function savedPuzzle(m) {
    const c = save.cur[m];
    if (!c) return null;
    const total = CFG[m].cols * CFG[m].rows;
    const ok = CFG[m].pool.includes(c.name) && Number.isInteger(c.n) && Array.isArray(c.open) && Array.isArray(c.tried)
      && c.open.every(i => Number.isInteger(i) && i >= 0 && i < total) && Number.isFinite(c.score) && c.score > 0 && c.score <= 100
      && Number.isInteger(c.wrong) && c.wrong >= 0 && c.tried.every(x => typeof x === 'string');
    if (!ok) { save.cur[m] = null; persist(); return null; }
    return c;
  }

  // จดสถานะข้อที่กำลังเล่น (เรียกทุกครั้งที่เปิดแผ่น / ทายผิด / เริ่มข้อ)
  function saveCur() {
    if (!S || S.done) return;
    save.cur[S.mode] = {
      name: S.name, n: S.n, score: S.score, wrong: S.wrong, tried: [...S.tried], frame: S.frame,
      open: [...el.grid.children].flatMap((t, i) => (t.classList.contains('open') ? [i] : []))
    };
    persist();
  }

  // จบข้อ: จดผลลงประวัติทันที (ไม่รอให้เฉลยจบ) กันรีเฟรชกลางเฉลยแล้วได้ข้อเดิมกลับมาเล่นซ้ำ
  // ส่วนที่แสดงในแท็บประวัติยังรอ logHistory() ตอนเฉลยเสร็จ เพื่อไม่สปอยล์ระหว่างเฉลย
  function commit() {
    if (S.entry) return;
    S.entry = { n: S.n, name: S.name, score: S.final };
    save.hist[S.mode].push(S.entry);
    save.cur[S.mode] = null;
    persist();
  }

  // saved = ข้อที่ค้างไว้ (ถ้ามี) → เล่นต่อข้อนั้น · ไม่มี = สุ่มข้อใหม่จากโจทย์ที่ยังไม่เคยออก
  function startPuzzle(saved) {
    const name = saved ? saved.name : pick();
    if (!name) return false;
    const c = CFG[mode];
    if (!saved) save.round[mode]++;
    const base = assetBase(mode, name);
    S = { name, total: c.cols * c.rows, opened: 0, wrong: 0, score: 100, done: false, skipped: false, timers: [], tried: new Set(),
          won: false, over: false, mode, n: saved ? saved.n : save.round[mode], logged: false, frame: null };
    el.grid.style.setProperty('--cols', c.cols);
    el.grid.style.setProperty('--rows', c.rows);
    el.grid.innerHTML = '';
    if (goDlg.open) goDlg.close();
    el.board.classList.remove('sweeping', 'started');
    el.board.style.setProperty('--fade', T.fade + 'ms');
    for (let i = 0; i < S.total; i++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tile'; b.dataset.i = i; b.setAttribute('aria-label', 'แผ่นป้ายที่ ' + (i + 1));
      b.textContent = i + 1;                       // เลขแผ่น ไล่ซ้าย→ขวา แล้วขึ้นแถวถัดไป
      el.grid.appendChild(b);
    }
    el.full.hidden = true; el.full.style.transition = 'none'; el.full.style.transform = 'none';
    el.main.style.transition = 'none';
    S.frame = mode === 'normal' ? ((saved && saved.frame) || randomFrame()) : null;   // เล่นต่อ = ใช้การซูม/เลื่อนภาพเดิม
    el.main.style.transform = S.frame || 'none';
    el.main.onerror = () => say('โหลดรูปไม่ได้: ' + name, true);
    el.main.src = mode === 'normal' ? base + '_normal.webp' : base + '_crop.webp';
    if (mode === 'challenge') { S.pre = new Image(); S.pre.src = base + '_full.webp'; el.full.src = base + '_full.webp'; }
    el.input.value = ''; closeSuggest(); say('');
    el.guessRow.hidden = false; el.resultRow.hidden = true; el.toSummary.hidden = true; againPlay.hidden = true; el.skip.hidden = false;
    if (saved) {   // คืนสถานะข้อที่ค้างไว้: แผ่นที่เปิดแล้ว · คะแนน · จำนวนครั้งที่ทายผิด · ชื่อที่ทายไปแล้ว
      saved.open.forEach(i => { const t = el.grid.children[i]; if (t) t.classList.add('open'); });
      S.opened = saved.open.length;
      S.score = saved.score; S.wrong = saved.wrong;
      saved.tried.forEach(x => S.tried.add(x));
      if (S.opened) el.board.classList.add('started');
      say('เล่นต่อจากข้อที่ค้างไว้');
    }
    renderScore(false);
    saveCur();
    updateHistMeta();
    show('play');
    return true;
  }

  /* ---------- กล่องยืนยัน ---------- */
  let onOk = null;
  function ask(title, sub, ok) {
    $('#dlg-title').textContent = title; $('#dlg-sub').textContent = sub; onOk = ok; el.dlg.showModal();
  }
  $('#dlg-ok').onclick = () => { SFX.play('confirm'); el.dlg.close(); const f = onOk; onOk = null; if (f) f(); };
  $('#dlg-no').onclick = () => { SFX.play('cancel'); el.dlg.close(); onOk = null; };

  el.grid.addEventListener('click', e => {
    const t = e.target.closest('.tile');
    if (!t || S.done || t.classList.contains('open')) return;
    const i = +t.dataset.i;
    const c = nextCost();
    const cost = c === 0 ? 'แผ่นแรกเปิดฟรี' : 'คะแนนจะลด ' + c + (c >= S.score ? ' · คะแนนจะหมดและจบเกม' : '');
    SFX.play('select');
    ask('ยืนยันเปิดแผ่นป้าย', cost, () => openTile(i));
  });

  function openTile(i) {
    const t = el.grid.children[i];
    if (S.done || t.classList.contains('open')) return;
    el.board.classList.add('started');
    t.classList.add('open');
    S.score = Math.max(0, S.score - nextCost());
    S.opened++;
    SFX.play('flip', S.opened / S.total);
    renderScore(true);
    saveCur();
    if (S.score <= 0) gameOver();
  }

  /* ---------- จบเกมเพราะคะแนนหมด ---------- */
  const goDlg = $('#gameover');
  function gameOver() {
    S.done = true; S.over = true; S.final = 0;
    SFX.play('gameover');
    $('#go-sub').textContent = 'คะแนนเหลือ 0/100';
    closeSuggest(); el.input.blur();
    finish();                       // เฉลยโจทย์ก่อน (ไล่เปิดแผ่น / ซูมออก) แล้ว done() จะขึ้นกล่อง "จบเกม" ให้
  }
  // ปิดเองไม่ได้: กัน Esc (และ Esc ซ้ำที่เบราว์เซอร์บางตัวยอมให้ปิด) ต้องเลือกปุ่มเท่านั้น
  goDlg.addEventListener('cancel', e => e.preventDefault());
  goDlg.addEventListener('close', () => { if (S && S.over && !goDlg.open) goDlg.showModal(); });
  $('#go-restart').onclick = () => {
    S.over = false; goDlg.close();
    if (startPuzzle()) return;
    S.over = true; $('#go-sub').textContent = ALL_DONE; goDlg.showModal();
  };

  /* ---------- ทาย + ช่องค้นหาชื่อ ---------- */
  const lang = s => (/[\u0E00-\u0E7F]/.test(s) ? 'th' : 'en');

  function closeSuggest() { el.sug.hidden = true; el.input.setAttribute('aria-expanded', 'false'); active = -1; }

  function updateSuggest() {
    const q = squash(el.input.value);
    if (!q) { closeSuggest(); return; }
    matchLang = lang(el.input.value);
    matches = CHARS.filter(c => squash(c[matchLang]).includes(q))
      .sort((a, b) => (squash(a[matchLang]).startsWith(q) ? 0 : 1) - (squash(b[matchLang]).startsWith(q) ? 0 : 1))
      .slice(0, 40);
    if (!matches.length) { closeSuggest(); return; }
    el.sug.innerHTML = '';
    matches.forEach((c, i) => {
      const li = document.createElement('li');
      li.role = 'option'; li.textContent = c[matchLang]; li.dataset.i = i;
      if (S && S.tried.has(c.th)) li.classList.add('tried');
      el.sug.appendChild(li);
    });
    active = -1;
    el.sug.hidden = false; el.input.setAttribute('aria-expanded', 'true');
    const r = el.input.getBoundingClientRect();
    const below = innerHeight - r.bottom - 14, above = r.top - 14;
    const up = below < 200 && above > below;
    el.sug.classList.toggle('up', up);
    el.sug.style.maxHeight = Math.max(110, Math.min(260, up ? above : below)) + 'px';
  }

  function choose(i) {
    const c = matches[i];
    if (!c || S.tried.has(c.th)) return;
    el.input.value = c[matchLang];
    SFX.play('select');
    closeSuggest(); say('');
  }

  function moveActive(d) {
    const items = [...el.sug.children].filter(li => !li.classList.contains('tried'));
    if (!items.length) return;
    const cur = items.findIndex(li => li.getAttribute('aria-selected') === 'true');
    items.forEach(li => li.removeAttribute('aria-selected'));
    const n = items[(cur + d + items.length) % items.length];
    n.setAttribute('aria-selected', 'true'); n.scrollIntoView({ block: 'nearest' });
    active = +n.dataset.i;
  }

  el.input.addEventListener('input', () => { say(''); updateSuggest(); });
  el.input.addEventListener('blur', () => setTimeout(closeSuggest, 120));
  el.input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (el.sug.hidden) updateSuggest(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Escape') closeSuggest();
    else if (e.key === 'Enter') { e.preventDefault(); if (!el.sug.hidden && active >= 0) choose(active); else submitGuess(); }
  });
  el.sug.addEventListener('mousedown', e => e.preventDefault());
  el.sug.addEventListener('click', e => { const li = e.target.closest('li'); if (li) choose(+li.dataset.i); });
  $('#guess-btn').onclick = submitGuess;

  function submitGuess() {
    if (S.done) return;
    const q = norm(el.input.value);
    const c = CHARS.find(x => norm(x.th) === q || norm(x.en) === q);
    if (!c) { SFX.play('error'); say('เลือกชื่อนักเรียนจากรายการก่อนทาย', true); return; }
    if (S.tried.has(c.th)) { SFX.play('error'); say('ชื่อนี้ทายไปแล้ว ลองชื่ออื่น', true); return; }
    closeSuggest();
    if (c.th === S.name) { S.won = true; SFX.play('correct'); finish(); return; }
    S.tried.add(c.th);
    const pen = WRONG_STEP * (S.wrong + 1);
    S.wrong++;
    S.score = Math.max(0, S.score - pen);
    renderScore(true);
    el.input.value = '';
    el.input.classList.remove('shake'); void el.input.offsetWidth; el.input.classList.add('shake');
    saveCur();
    if (S.score <= 0) { gameOver(); return; }
    SFX.play('wrong');
    say('✖ ไม่ใช่ตัวละครนี้ หัก ' + pen + ' คะแนน' + (pen + WRONG_STEP >= S.score ? ' · ผิดอีกครั้งจะจบเกม' : ' · ถ้าผิดอีกจะหัก ' + (pen + WRONG_STEP)), true);
  }

  /* ---------- เฉลย: เปิดแผ่นที่เหลือทีละแผ่น → (ท้าทาย) ค้างภาพ → ซูมออก ---------- */
  const info = () => CHARS.find(c => c.th === S.name);
  const answerText = () => { const c = info(); return c.th + ' (' + c.en + ')'; };
  /* ข้อความผลเฉลยบนหน้าเล่น: ใช้เฉพาะชื่ออังกฤษ (สั้น) · ถูก = เขียว + !!! · พลาด = แดง + ✖ */
  const setResult = (text, kind) => {
    el.resultText.textContent = text;
    el.resultText.classList.toggle('ok', kind === 'ok');
    el.resultText.classList.toggle('bad', kind === 'bad');
  };
  const winText = () => 'ถูกต้อง!!! คือ ' + info().en + ' · ' + S.final + ' คะแนน';

  $('#give-up').onclick = () => {
    if (S.done) return;
    ask('ยืนยันยอมแพ้และเฉลย', 'ข้อนี้จะได้ 0 คะแนน', () => finish());
  };

  function finish() {
    S.done = true;
    S.final = S.won ? S.score : 0;
    commit();
    el.guessRow.hidden = true; el.resultRow.hidden = false; say('');
    if (S.won) setResult(winText(), 'ok');
    else setResult(S.over ? 'คะแนนหมดแล้ว · กำลังเฉลย...' : 'กำลังเฉลย...');

    // 1) ไล่เปิดแผ่นที่เหลือทีละแผ่น ซ้าย→ขวา บน→ล่าง (ลำดับในกริดเรียงแบบนี้อยู่แล้ว)
    const left = [...el.grid.children].filter(t => !t.classList.contains('open'));
    const cols = CFG[mode].cols;
    el.board.classList.add('started', 'sweeping');
    // ระยะรอก่อนเปิดแต่ละแผ่น: เท่ากันทุกแผ่นภายในโหมดเดียวกัน (T.step)
    const gapBefore = () => T.step[mode];
    let at = T.startDelay;
    left.forEach((t, i) => {
      if (i) at += gapBefore(t);
      later(() => { t.classList.add('open'); SFX.play('tick'); }, at);
    });
    const sweepEnd = left.length ? at + T.fade : 0;

    if (mode === 'normal') { later(unframe, sweepEnd + 200); later(done, sweepEnd + T.holdNormal); return; }

    // 2) โหมดท้าทาย: เปิดครบแล้วค้างหน้าโจทย์ ~0.9 วิ แล้วค่อยๆ ซูมออกเป็นภาพเต็ม (ซูมใช้เวลาเท่าเดิม)
    //    ถอดรหัสภาพเต็มรอไว้ก่อนตั้งแต่ตอนนี้ เพื่อให้ตอนซูมไม่กระตุก
    const ready = S.pre && S.pre.decode ? S.pre.decode().catch(() => {}) : Promise.resolve();
    const cur = S;
    later(() => ready.then(() => { if (S === cur && !S.skipped) zoomOut(false); }), sweepEnd + T.holdChallenge);
  }

  function zoomOut(instant) {
    const cur = S, f = el.full;
    const [x, y, s] = REVEAL_CHALLENGE[S.name];
    f.style.transition = 'none';
    f.style.transform = 'scale(' + (100 / s) + ') translate(' + (-x) + '%,' + (-y) + '%)';
    f.hidden = false;
    if (instant) { f.style.transform = 'none'; return; }
    // รอให้เฟรมแรก (ตำแหน่งตรงกับภาพโจทย์) ถูกวาดก่อน แล้วค่อยเริ่มซูม
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (S !== cur || cur.skipped) return;
      f.style.transition = 'transform ' + T.zoom + 'ms ' + ZOOM_EASE;
      f.style.transform = 'scale(1) translate(0%, 0%)';
      later(done, T.zoom + 250);
    }));
  }

  const againPlay = $('#again-play');
  const tooSoon = () => performance.now() - (S.doneAt || 0) < 600;   // กันกดปุ่มเดิมรัวแล้วไปโดนปุ่มที่เพิ่งโผล่
  // เฉลย: ภาพค่อยๆ กลับเป็นต้นฉบับ (quick = ข้าม → กลับทันที)
  function unframe(quick) {
    if (mode !== 'normal') return;
    el.main.style.transition = quick === true ? 'none' : 'transform ' + T.reframe + 'ms ease';
    el.main.style.transform = 'none';
  }

  function done(quick) {
    if (quick === true) unframe(true);
    S.doneAt = performance.now();
    logHistory();
    el.skip.hidden = true;
    if (S.won) setResult(winText(), 'ok');
    else setResult('✖ เฉลย: ' + info().en, 'bad');
    if (S.over) {
      // คะแนนหมด: ค้างให้เห็นเฉลยครู่หนึ่ง แล้วขึ้นกล่อง "จบเกม" (ต้องเลือกกลับหน้าแรกหรือเริ่มใหม่)
      const cur = S;
      $('#go-answer').textContent = 'เฉลย: ' + answerText();
      // ไม่เหลือโจทย์ที่ยังไม่เคยออก = ไม่มีปุ่มเริ่มใหม่ ให้กลับหน้าแรกแล้วค่อยกลับมาล้างความคืบหน้า
      $('#go-restart').hidden = !hasLeft();
      $('#go-sub').textContent = 'คะแนนเหลือ 0/100' + (hasLeft() ? '' : ' · เล่นโจทย์ในโหมดนี้ครบทุกข้อแล้ว');
      later(() => { if (S === cur && S.over && !goDlg.open) goDlg.showModal(); }, quick ? T.overHoldSkip : T.overHold);
      return;
    }
    el.toSummary.hidden = false; againPlay.hidden = !hasLeft();
    if (!hasLeft()) say(ALL_DONE);
  }

  el.skip.onclick = () => {
    S.skipped = true;
    S.timers.forEach(clearTimeout); S.timers = [];
    el.board.classList.remove('sweeping');
    [...el.grid.children].forEach(t => t.classList.add('open'));
    if (mode === 'challenge') zoomOut(true);
    done(true);
  };

  /* ---------- หน้าสรุป ---------- */
  el.toSummary.onclick = () => {
    if (tooSoon()) return;
    el.endScore.textContent = 'คะแนน ' + S.final + '/100';
    el.endScore.dataset.level = level(S.final);
    $('#again').hidden = !hasLeft();
    el.endNote.textContent = ALL_DONE; el.endNote.hidden = hasLeft();
    show('end');
  };
  againPlay.onclick = () => {
    if (tooSoon()) return;
    if (!startPuzzle()) say(ALL_DONE, true);
  };
  $('#again').onclick = () => {
    if (startPuzzle()) return;
    el.endNote.textContent = ALL_DONE; el.endNote.hidden = false;
  };

  /* ---------- เลือกโหมด ---------- */
  // เลือกโหมด = เล่นต่อจากความคืบหน้าเดิม (ไม่ล้าง): มีข้อค้างไว้ → ข้อนั้น · ไม่มี → สุ่มข้อใหม่ที่ยังไม่เคยออก · ครบแล้ว → หน้าแจ้งเล่นครบ
  function showAllDone() {
    S = null;
    el.endScore.textContent = 'เล่นครบทุกโจทย์แล้ว';
    el.endScore.dataset.level = 'high';
    $('#again').hidden = true;
    el.endNote.textContent = ALL_DONE; el.endNote.hidden = false;
    show('end');
  }
  document.querySelectorAll('[data-mode]').forEach(b => {
    b.onclick = () => {
      mode = b.dataset.mode;
      renderHistory();
      const saved = savedPuzzle(mode);
      if (saved && startPuzzle(saved)) return;
      if (!startPuzzle()) showAllDone();
    };
  });

  /* ---------- ประวัติการเล่น ----------
     บันทึกตอนจบแต่ละข้อ (ถูก / ยอมแพ้ / คะแนนหมด / ข้าม) เรียงตามลำดับข้อ ข้อใหม่ต่อท้ายรายการ
     เก็บแยกตามโหมด เป็นส่วนหนึ่งของความคืบหน้า (save.hist) — ไม่หายเมื่อรีเฟรช ล้างได้ด้วยปุ่ม "ล้างความคืบหน้า"
     ข้อที่กำลังเล่นอยู่จะยังไม่ขึ้นในรายการ กันสปอยล์ */
  let histOpen = false;

  function setHist(open) {
    histOpen = !!open;
    if (histOpen) setInfo(false);
    document.body.classList.toggle('hist-open', histOpen);
    el.histBtn.setAttribute('aria-expanded', String(histOpen));
    el.histPanel.inert = !histOpen;
    if (histOpen) el.histList.scrollTop = el.histList.scrollHeight;   // เปิดมาที่ข้อล่าสุดก่อน
  }

  function histItem(e) {
    const li = document.createElement('li'); li.className = 'hist-item';
    const img = new Image();
    // ภาพย่อ (ไฟล์เล็ก) / ไม่มีไฟล์ย่อ → ใช้ภาพเต็มแทน
    const thumb = 'images/reveal/thumb/' + mode + '/' + enc(e.name) + '.webp';
    const fallback = assetBase(mode, e.name) + (mode === 'normal' ? '_normal.webp' : '_full.webp');
    img.className = 'hist-thumb'; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    img.onerror = () => { img.onerror = null; img.src = fallback; };
    img.src = thumb;
    const info = document.createElement('div'); info.className = 'hist-info';
    const q = document.createElement('span'); q.className = 'hist-q'; q.textContent = 'ข้อ ' + e.n;
    const nm = document.createElement('span'); nm.className = 'hist-name'; nm.textContent = e.name; nm.title = e.name;
    const sc = document.createElement('span'); sc.className = 'hist-score';
    sc.dataset.level = level(e.score); sc.textContent = e.score + '/100';
    info.append(q, nm, sc);
    li.append(img, info);
    return li;
  }

  // จำนวนที่แสดงนับจากรายการบนหน้าจอ (ข้อที่เพิ่งจบแต่ยังเฉลยไม่เสร็จจะยังไม่นับ)
  function updateHistMeta() {
    const n = el.histList.children.length;
    el.histCount.textContent = n; el.histCount.hidden = !n;
    el.histEmpty.hidden = !!n; el.histList.hidden = !n;
    if (mode) {
      const t = CFG[mode].pool.length, left = unused(mode).length;
      $('#info-count').textContent = CFG[mode].label + 'มีทั้งหมด ' + t + ' ข้อ · เล่นไปแล้ว ' + n + ' ข้อ · เหลือที่ยังไม่เคยออก ' + left + ' ข้อ';
      el.histSub.textContent = CFG[mode].label + ' · เล่นแล้ว ' + n + ' ข้อ · เหลือ ' + left + ' ข้อ';
    } else el.histSub.textContent = '';
  }

  function renderHistory() {
    el.histList.replaceChildren(...(mode ? save.hist[mode] : []).map(histItem));
    updateHistMeta();
  }

  function logHistory() {
    if (S.logged || !S.entry) return;
    S.logged = true;
    const l = el.histList;
    const atEnd = l.scrollHeight - l.scrollTop - l.clientHeight < 80;   // อยู่ท้ายรายการอยู่แล้วค่อยเลื่อนตาม ไม่แย่งคนที่กำลังไล่ดูข้างบน
    l.appendChild(histItem(S.entry));
    updateHistMeta();
    if (histOpen && atEnd) l.scrollTo({ top: l.scrollHeight, behavior: 'smooth' });
  }

  function setInfo(open) {
    if (open) setHist(false);
    document.body.classList.toggle('info-open', open);
    $('#info-toggle').setAttribute('aria-expanded', String(open));
    $('#info-panel').inert = !open;
  }
  $('#info-toggle').onclick = () => setInfo(!document.body.classList.contains('info-open'));
  $('#info-close').onclick = () => setInfo(false);
  el.histBtn.onclick = () => setHist(!histOpen);

  /* ---------- โหมดมืด / โหมดธรรมดา ----------
     สลับ html[data-scheme="dark"] (ตั้งตั้งแต่ <head> กันจอวาบสว่างตอนโหลด) · จำค่าที่เลือกไว้ใน localStorage
     ปุ่มเขียนชื่อโหมดที่จะ "สลับไป" ไม่ใช่โหมดปัจจุบัน */
  const THEME_KEY = 'characterRevealTheme';
  const themeBtn = $('#theme-toggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  function setScheme(dark, remember) {
    document.documentElement.dataset.scheme = dark ? 'dark' : 'light';
    themeBtn.textContent = dark ? 'โหมดธรรมดา' : 'โหมดมืด';
    themeBtn.setAttribute('aria-pressed', String(dark));
    if (themeMeta) themeMeta.content = dark ? '#0a1020' : '#e8effb';
    if (remember) { try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) { /* จำข้ามหน้าไม่ได้ ก็สลับได้ตามปกติ */ } }
  }
  setScheme(document.documentElement.dataset.scheme === 'dark', false);
  themeBtn.onclick = () => { SFX.play('select'); setScheme(document.documentElement.dataset.scheme !== 'dark', true); };

  /* ---------- ล้างความคืบหน้า (เฉพาะโหมดที่กำลังเล่น) ---------- */
  el.histReset.onclick = async () => {
    if (!mode) return;
    const m = mode;
    // กล่องเตือนแดง–ดำกลางจอ (danger-dialog.js) · ถ้าโหลดไม่ได้ค่อยถอยไปใช้ confirm()
    const ask = window.dangerConfirm || (o => Promise.resolve(confirm(o.lead + '\n' + o.warn)));
    const ok = await ask({
      title: 'คำเตือน !!',
      lead: 'ล้างความคืบหน้าของ' + CFG[m].label + '?',
      warn: 'การล้างจะทำให้โจทย์ที่เคยออกมาแล้ว กลับมาซ้ำได้อีก',
      note: 'ประวัติและข้อที่กำลังเล่นอยู่ของโหมดนี้จะหายไป และกู้คืนไม่ได้ (ความคืบหน้าของอีกโหมดไม่ถูกลบ)',
      okLabel: 'ล้างความคืบหน้า'
    });
    if (!ok || mode !== m) return;
    if (S) { S.timers.forEach(clearTimeout); S.timers = []; }       // หยุดเฉลยที่ค้างอยู่ของข้อเดิม
    save.used[m] = []; save.round[m] = 0; save.hist[m] = []; save.cur[m] = null;
    persist();
    renderHistory();
    startPuzzle();                                                  // เริ่มใหม่ที่ข้อ 1 ของโหมดนี้
  };
  $('#hist-close').onclick = () => { el.histBtn.focus(); setHist(false); };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !histOpen) return;
    if (el.histPanel.contains(document.activeElement) || document.activeElement === el.histBtn) { el.histBtn.focus(); setHist(false); }
  });
})();
