'use strict';

(() => {
  const SFX = window.SFX || { play() {} };   // ไม่มี sfx.js ก็เล่นได้ปกติ แค่ไม่มีเสียง
  const DATABASE_URL = './blue_archive_database/characters.json';
  const DATABASE_FOLDER = './blue_archive_database/';
  const ROUND_SIZE = 5;       // จำนวนตัวละครต่อรอบ (= คะแนนเต็มต่อรอบ)
  // โจทย์ล็อกตายตัว เล่นทุกครั้งเหมือนเดิม ไม่สุ่ม: รอบ 1 = เรียงอายุ, รอบ 2 = เรียงส่วนสูง
  const ROUND_CATEGORIES = ['age', 'height'];
  const TOTAL_ROUNDS = ROUND_CATEGORIES.length;  // 2 รอบต่อเกม
  const MAX_SCORE = ROUND_SIZE * TOTAL_ROUNDS;   // 10

  const EXCLUDED_IDS = ['STU_084'];   // โกเรียว นางุสะ: ภาพไม่สมบูรณ์
  const KEY = 'orderUpProgress';
  const blank = () => ({ used: { age: [], height: [] }, hist: [], cur: null });
  let save = blank();
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.used) save = d; } catch (e) {}
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };
  const $ = (id) => document.getElementById(id);

  const CATEGORIES = {
    age: {
      title: 'เรียงอายุจากน้อยไปมาก',
      description: 'ลากไอคอนตัวละครมาเรียงจากคนอายุน้อยที่สุดไปหามากที่สุด',
      value: (student) => Number.isFinite(student?.age?.years) ? student.age.years : null,
      format: (student) => `อายุ ${student.age.years} ปี`
    },
    height: {
      title: 'เรียงส่วนสูงจากน้อยไปมาก',
      description: 'ลากไอคอนตัวละครมาเรียงจากคนที่เตี้ยที่สุดไปหาสูงที่สุด',
      value: (student) => Number.isFinite(student?.height?.cm) ? student.height.cm : null,
      format: (student) => `ส่วนสูง ${student.height.cm} ซม.`
    }
  };

  const state = {
    students: [],
    eligible: [],
    category: null,
    round: 0,
    score: 0,
    selected: [],
    slots: Array(ROUND_SIZE).fill(null),
    selectedCardId: null,
    submitted: false,
    finished: false,
    dragId: null
  };

  const els = {
    title: document.getElementById('question-title'),
    description: document.getElementById('question-description'),
    slots: document.getElementById('slots-grid'),
    traySection: document.getElementById('tray-section'),
    tray: document.getElementById('character-tray'),
    button: document.getElementById('game-button'),
    error: document.getElementById('error-message'),
    scoreboard: document.getElementById('scoreboard'),
    scoreCurrent: document.getElementById('score-current'),
    roundCurrent: document.getElementById('round-current'),
    playArea: document.getElementById('play-area'),
    summary: document.getElementById('summary'),
    summaryScore: document.getElementById('summary-score'),
    summaryMessage: document.getElementById('summary-message'),
    restart: document.getElementById('restart-button')
  };

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  // เกมนี้ใช้ "ไอคอน" เท่านั้นในการแสดงตัวเลือก (ไม่ใช้ portrait)
  function getIcon(student) {
    const path = student?.images?.icon;
    if (typeof path !== 'string' || !path.trim()) return '';
    return DATABASE_FOLDER + path.replace(/^\/+/, '');
  }

  function getName(student) {
    return student?.name?.th || student?.name?.en || 'ไม่ทราบชื่อ';
  }

  function shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function getEligibleStudents(categoryKey) {
    const category = CATEGORIES[categoryKey];
    return state.students.filter((student) => !EXCLUDED_IDS.includes(student.id) && getIcon(student) && category.value(student) !== null);
  }

  // หมวดโจทย์ของรอบนั้นๆ (ล็อกตามลำดับ ROUND_CATEGORIES) — roundNumber เริ่มที่ 1
  function getCategoryForRound(roundNumber) {
    const key = ROUND_CATEGORIES[roundNumber - 1];
    if (!key || getEligibleStudents(key).length < ROUND_SIZE) {
      throw new Error('มีตัวละครที่มีข้อมูลครบไม่พอสำหรับโจทย์รอบที่ ' + roundNumber);
    }
    return key;
  }

  const unused = (key) => getEligibleStudents(key).filter((s) => !save.used[key].includes(s.id));
  const canPlay = () => ROUND_CATEGORIES.every((key) => unused(key).length >= ROUND_SIZE);

  function renderScore() {
    els.scoreCurrent.textContent = state.score;
    els.roundCurrent.textContent = Math.min(state.round, TOTAL_ROUNDS);
  }

  function updateButton() {
    const allFilled = state.slots.every(Boolean);
    els.button.disabled = !state.submitted && !allFilled;
    if (!state.submitted) els.button.textContent = 'ตรวจคำตอบ';
    else els.button.textContent = state.round >= TOTAL_ROUNDS ? 'ดูสรุปคะแนน' : 'โจทย์ถัดไป';
  }

  function renderSlots(results = null) {
    const category = CATEGORIES[state.category];
    els.slots.innerHTML = state.slots.map((studentId, index) => {
      const student = state.selected.find((item) => item.id === studentId);
      const result = results ? results[index] : null;
      const classes = [
        'slot',
        student ? 'is-filled' : '',
        student && state.selectedCardId === student.id ? 'is-selected' : '',
        result ? (result.correct ? 'is-correct' : 'is-incorrect') : ''
      ].filter(Boolean).join(' ');
      const name = student ? getName(student) : '';
      const image = student ? getIcon(student) : '';
      const imageMarkup = student
        ? `<div class="slot-image-wrap"><img class="slot-image" src="${escapeHtml(image)}" alt="${escapeHtml(name)}" draggable="false"></div>`
        : '<div class="slot-empty" aria-hidden="true"><span>+</span></div>';
      const mark = result
        ? `<span class="result-mark" aria-label="${result.correct ? 'ถูกต้อง' : 'ไม่ถูกต้อง'}">${result.correct ? '✓' : '×'}</span>`
        : '';
      // ไอคอนล้วนระหว่างเล่น — แสดงชื่อและค่าจริงหลังตรวจคำตอบเท่านั้น
      const reveal = student && state.submitted
        ? `<div class="slot-name">${escapeHtml(name)}</div><div class="slot-value">${escapeHtml(category.format(student))}</div>`
        : '';
      const draggable = student && !state.submitted ? 'draggable="true"' : '';
      const dataStudent = student && !state.submitted ? `data-placed-student="${escapeHtml(student.id)}"` : '';

      return `<div class="${classes}" data-slot="${index}" ${dataStudent} ${draggable} role="button" tabindex="${state.submitted ? '-1' : '0'}" aria-label="ช่องที่ ${index + 1}${student ? ` ${escapeHtml(name)}` : ' ว่าง'}">
        <span class="slot-number">${index + 1}</span>
        ${mark}
        ${imageMarkup}
        ${reveal}
      </div>`;
    }).join('');
  }

  function renderTray() {
    const placed = new Set(state.slots.filter(Boolean));
    const remaining = state.selected.filter((student) => !placed.has(student.id));
    els.traySection.hidden = remaining.length === 0;

    els.tray.innerHTML = remaining.map((student) => {
      const selectedClass = state.selectedCardId === student.id ? ' is-selected' : '';
      const name = getName(student);
      const icon = getIcon(student);
      return `<button class="character-card${selectedClass}" type="button" draggable="true" data-student-id="${escapeHtml(student.id)}" aria-label="${escapeHtml(name)}" aria-pressed="${state.selectedCardId === student.id}">
        <span class="character-image-wrap"><img class="character-image" src="${escapeHtml(icon)}" alt="${escapeHtml(name)}" draggable="false"></span>
      </button>`;
    }).join('');
  }

  function renderQuestion() {
    const category = CATEGORIES[state.category];
    els.title.textContent = category.title;
    els.description.textContent = category.description;
  }

  function renderGame() {
    renderSlots();
    renderTray();
    updateButton();
    persist();
  }

  function startNewRound() {
    state.round += 1;
    state.category = getCategoryForRound(state.round);
    state.eligible = getEligibleStudents(state.category);
    state.submitted = false;
    state.selectedCardId = null;
    state.slots = Array(ROUND_SIZE).fill(null);
    state.dragId = null;
    if (save.cur?.ids) {
      state.selected = save.cur.ids.map((id) => state.eligible.find((s) => s.id === id));
      state.slots = save.cur.slots;
    } else {
      state.selected = shuffle(unused(state.category)).slice(0, ROUND_SIZE);
      const ids = state.selected.map((s) => s.id);
      save.used[state.category].push(...ids);
      save.cur = { sub: state.round, score: state.score, ids, slots: state.slots };
    }
    renderHistory();
    renderScore();
    renderQuestion();
    renderGame();
  }

  function startGame() {
    const cur = save.cur;
    els.restart.hidden = false;
    if (!cur && !canPlay()) { showSummary(); return; }
    state.round = cur ? cur.sub - 1 : 0;
    state.score = cur ? cur.score : 0;
    state.finished = false;
    els.summary.hidden = true;
    els.playArea.hidden = false;
    els.scoreboard.hidden = false;
    startNewRound();
  }

  function getSummaryMessage(score) {
    const ratio = score / MAX_SCORE;
    if (ratio === 1) return 'สมบูรณ์แบบ! อาจารย์รู้จักนักเรียนทุกคนดีเยี่ยมเลย';
    if (ratio >= 0.8) return 'ยอดเยี่ยมมาก! อาจารย์เป็นผู้เชี่ยวชาญนักเรียนคิโวทอสแล้ว';
    if (ratio >= 0.6) return 'ทำได้ดีมาก! ลองอีกครั้งเพื่อทำคะแนนให้สูงขึ้นนะ';
    if (ratio >= 0.4) return 'ใช้ได้เลย! ศึกษาข้อมูลนักเรียนเพิ่มอีกนิดจะแม่นขึ้นแน่นอน';
    return 'ไม่เป็นไร ลองเล่นอีกครั้ง แล้วจะจำนักเรียนได้มากขึ้นเอง!';
  }

  function showSummary() {
    state.finished = true;
    SFX.play((save.hist[save.hist.length - 1] ?? 0) / MAX_SCORE >= .6 ? 'win' : 'gameover');
    els.playArea.hidden = true;
    els.scoreboard.hidden = true;
    const last = save.hist[save.hist.length - 1] ?? 0;
    els.summaryScore.textContent = last;
    els.summaryMessage.textContent = getSummaryMessage(last);
    document.querySelector('.summary-title').textContent = `สรุปคะแนนรอบที่ ${save.hist.length}`;
    if (!canPlay()) {
      els.summaryMessage.textContent = 'เล่นครบทุกโจทย์แล้ว เปิดประวัติเพื่อล้างความคืบหน้าและเริ่มใหม่';
      els.restart.hidden = true;
    }
    els.summary.hidden = false;
    els.restart.focus();
  }

  function placeStudent(studentId, targetIndex) {
    if (state.submitted || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= ROUND_SIZE) return;
    if (!state.selected.some((student) => student.id === studentId)) return;

    const sourceIndex = state.slots.indexOf(studentId);
    if (sourceIndex === targetIndex) {
      state.selectedCardId = null;
      renderGame();
      return;
    }

    if (sourceIndex >= 0) {
      [state.slots[sourceIndex], state.slots[targetIndex]] = [state.slots[targetIndex], state.slots[sourceIndex]];
    } else {
      // ถ้าช่องปลายทางมีตัวละครอยู่ ตัวนั้นจะกลับไปที่ถาดอัตโนมัติ
      state.slots[targetIndex] = studentId;
    }

    state.selectedCardId = null;
    SFX.play('place');
    renderGame();
  }

  function checkAnswer() {
    if (state.submitted || state.slots.some((id) => !id)) return;
    const category = CATEGORIES[state.category];
    const placed = state.slots.map((id) => state.selected.find((student) => student.id === id));
    const values = placed.map((student) => category.value(student));

    // กติกานับคะแนน: เทียบกับ "ช่องที่ถูกล่าสุด" ทีละช่อง ซ้าย → ขวา (ค่าเท่ากันถือว่าถูก ไม่มีการนับน้อยกว่า)
    //  - ช่อง 1 ถูกเมื่อค่าไม่มากกว่าช่อง 2
    //  - ช่องถัดไปถูกเมื่อค่า >= ค่าของช่องที่ถูกล่าสุด · ช่องที่ผิดถูกข้าม ไม่ถูกนำมาเป็นตัวเทียบต่อ
    //    เช่น 15, 15, 13, 14, 14 → ช่อง 3 ผิด ช่อง 4 และ 5 ยังเทียบกับช่อง 2 (15) จึงผิดด้วย
    //  - ถ้าช่อง 1 ผิด ช่อง 2 เป็นจุดอ้างอิงเริ่มต้น (ถูกโดยปริยาย) แล้วตรวจช่อง 3 เป็นต้นไปตามปกติ
    //    เช่น 17, 15, 16, 16, 17 → ช่อง 1 ผิดช่องเดียว (ได้ 4/5)
    const flags = values.map(() => false);
    let anchor, next;
    if (values[0] <= values[1]) { flags[0] = true; anchor = values[0]; next = 1; }
    else { flags[1] = true; anchor = values[1]; next = 2; }
    for (let i = next; i < values.length; i += 1) {
      if (values[i] >= anchor) { flags[i] = true; anchor = values[i]; }
    }
    const results = flags.map((correct) => ({ correct }));
    const roundScore = results.filter((result) => result.correct).length;

    state.score += roundScore;
    state.submitted = true;
    if (state.round < TOTAL_ROUNDS) save.cur = { sub: state.round + 1, score: state.score };
    else { save.hist.push(state.score); save.cur = null; }
    persist();
    renderHistory();
    state.selectedCardId = null;
    els.description.textContent = `ข้อนี้ตอบถูก ${roundScore}/${ROUND_SIZE} ข้อ`;
    renderScore();
    renderSlots(results);
    renderTray();
    updateButton();
    // เสียงผลรายช่อง ไล่จากช่อง 1 → 5 แล้วปิดท้ายด้วยเสียงสรุปรอบ
    results.forEach((r, i) => setTimeout(() => SFX.play(r.correct ? 'ding' : 'buzz', i), i * 170));
    setTimeout(() => SFX.play(roundScore === ROUND_SIZE ? 'win' : roundScore === 0 ? 'wrong' : 'select'), results.length * 170 + 100);
  }

  function handleTrayClick(event) {
    const card = event.target.closest('[data-student-id]');
    if (!card || state.submitted) return;
    const id = card.dataset.studentId;
    state.selectedCardId = state.selectedCardId === id ? null : id;
    SFX.play('select');
    renderSlots();
    renderTray();
  }

  function handleSlotClick(event) {
    const slot = event.target.closest('[data-slot]');
    if (!slot || state.submitted) return;
    const index = Number(slot.dataset.slot);
    const currentId = state.slots[index];

    if (state.selectedCardId) {
      placeStudent(state.selectedCardId, index);
      return;
    }

    if (currentId) {
      state.selectedCardId = currentId;
      SFX.play('select');
      renderSlots();
      renderTray();
    }
  }

  function handleDragStart(event) {
    const draggable = event.target.closest('[data-student-id], [data-placed-student]');
    if (!draggable || state.submitted) {
      event.preventDefault();
      return;
    }
    state.dragId = draggable.dataset.studentId || draggable.dataset.placedStudent;
    draggable.classList.add('is-dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', state.dragId);
    }
  }

  function handleDragEnd(event) {
    const draggable = event.target.closest('[data-student-id], [data-placed-student]');
    if (draggable) draggable.classList.remove('is-dragging');
    state.dragId = null;
    els.slots.querySelectorAll('.is-over').forEach((slot) => slot.classList.remove('is-over'));
  }

  function handleDragOver(event) {
    const slot = event.target.closest('[data-slot]');
    if (!slot || state.submitted) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    slot.classList.add('is-over');
  }

  function handleDragLeave(event) {
    const slot = event.target.closest('[data-slot]');
    if (slot && !slot.contains(event.relatedTarget)) slot.classList.remove('is-over');
  }

  function handleDrop(event) {
    const slot = event.target.closest('[data-slot]');
    if (!slot || state.submitted) return;
    event.preventDefault();
    slot.classList.remove('is-over');
    const id = event.dataTransfer?.getData('text/plain') || state.dragId;
    if (id) placeStudent(id, Number(slot.dataset.slot));
  }

  function showError(message) {
    els.error.hidden = false;
    els.error.textContent = message;
    els.title.textContent = 'เปิดเกมไม่สำเร็จ';
    els.description.textContent = 'ตรวจสอบไฟล์ฐานข้อมูลและลองเปิดผ่าน Go Live อีกครั้ง';
    els.slots.innerHTML = '';
    els.tray.innerHTML = '';
    els.traySection.hidden = true;
    els.button.disabled = true;
  }

  function renderHistory() {
    const h = save.hist;
    $('hist-total').textContent = `${h.reduce((a, b) => a + b, 0)}/${h.length * MAX_SCORE}`;
    $('hist-list').innerHTML = h.map((s, i) => `<li class="hist-item"><span>รอบที่ ${i + 1}</span><b class="hist-score">${s}/${MAX_SCORE}</b></li>`).join('');
    $('hist-list').hidden = !h.length;
    $('hist-empty').hidden = h.length > 0;
    $('hist-count').textContent = h.length;
    $('hist-count').hidden = !h.length;
    $('hist-sub').textContent = `ใช้แล้ว: อายุ ${save.used.age.length}/${getEligibleStudents('age').length} · ส่วนสูง ${save.used.height.length}/${getEligibleStudents('height').length}`;
  }

  function setHist(open) {
    if (open) setInfo(false);                       // แผงรายละเอียด (ซ้าย) กับประวัติ (ขวา) เปิดพร้อมกันไม่ได้
    document.body.classList.toggle('hist-open', open);
    $('hist-toggle').setAttribute('aria-expanded', String(open));
    $('hist-panel').inert = !open;
  }
  $('hist-toggle').onclick = () => setHist(!document.body.classList.contains('hist-open'));
  $('hist-close').onclick = () => setHist(false);

  // แผงรายละเอียด: ปุ่ม "รายละเอียด" มุมซ้ายบน กดแล้วแผงเลื่อนเข้าจากขอบซ้าย (รูปแบบเดียวกับ Character Reveal)
  function setInfo(open) {
    if (open) setHist(false);
    document.body.classList.toggle('info-open', open);
    $('info-toggle').setAttribute('aria-expanded', String(open));
    $('info-panel').inert = !open;
  }
  $('info-toggle').onclick = () => setInfo(!document.body.classList.contains('info-open'));
  $('info-close').onclick = () => setInfo(false);
  $('hist-reset').onclick = async () => {
    // กล่องเตือนแดง–ดำกลางจอ (danger-dialog.js) แทน confirm() เดิม · ถ้าโหลดไม่ได้ค่อยถอยไปใช้ confirm()
    const ask = window.dangerConfirm || ((o) => Promise.resolve(confirm(`${o.lead}\n${o.warn}`)));
    const ok = await ask({
      title: 'คำเตือน !!',
      lead: 'ล้างความคืบหน้าและประวัติทั้งหมดของเกมนี้?',
      warn: 'การล้างจะทำให้นักเรียนที่เคยออกมาแล้ว กลับมาซ้ำได้อีก',
      note: 'ประวัติคะแนนและความคืบหน้าทั้งหมดจะหายไป และกู้คืนไม่ได้',
      okLabel: 'ล้างความคืบหน้า'
    });
    if (!ok) return;
    save = blank();
    persist();
    renderHistory();
    startGame();
  };

  async function init() {
    try {
      const response = await fetch(DATABASE_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data?.characters)) throw new Error('ไม่พบรายการ characters ในไฟล์ JSON');
      state.students = data.characters;
      renderHistory();
      startGame();
    } catch (error) {
      console.error('Order Up! database error:', error);
      showError('โหลดฐานข้อมูลไม่สำเร็จ กรุณาตรวจสอบว่าโฟลเดอร์ blue_archive_database อยู่ระดับเดียวกับ order-up.html และมีไฟล์ characters.json');
    }
  }

  els.tray.addEventListener('click', handleTrayClick);
  els.tray.addEventListener('dragstart', handleDragStart);
  els.tray.addEventListener('dragend', handleDragEnd);
  els.slots.addEventListener('click', handleSlotClick);
  els.slots.addEventListener('dragstart', handleDragStart);
  els.slots.addEventListener('dragend', handleDragEnd);
  els.slots.addEventListener('dragover', handleDragOver);
  els.slots.addEventListener('dragleave', handleDragLeave);
  els.slots.addEventListener('drop', handleDrop);
  els.button.addEventListener('click', () => {
    SFX.play('confirm');
    if (!state.submitted) checkAnswer();
    else if (state.round >= TOTAL_ROUNDS) showSummary();
    else startNewRound();
  });
  els.restart.addEventListener('click', startGame);

  init();
})();
