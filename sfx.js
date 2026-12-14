/* =====================================================================
   เสียงประกอบเกม (สังเคราะห์ด้วย Web Audio — ไม่ต้องมีไฟล์เสียง ไม่ต้องใช้เน็ต)
   ใช้: SFX.play('ชื่อเสียง', ตัวเลขเสริม?)
     click   กดปุ่ม/ลิงก์ทั่วไป          select  เลือกการ์ด/ชื่อ        place   วางการ์ดลงช่อง
     confirm กดยืนยัน                    cancel  กดยกเลิก              error   ทำผิดขั้นตอนเล็กน้อย
     flip    แผ่นป้ายเปิด (arg 0–1 = เปิดไปแล้วกี่ส่วน เสียงจะสูงขึ้น)   tick  แผ่นเปิดตอนเฉลย (เบามาก)
     correct ตอบถูก    wrong ตอบผิด    ding(arg=ลำดับช่อง) / buzz  ผลรายช่องของ Order Up
     win / gameover  จบเกม             sparkle สุ่มนักเรียน
   ปุ่มเปิด/ปิดเสียงอยู่มุมขวาบน (จำค่าไว้ในเครื่อง)
   ===================================================================== */
(() => {
  const KEY = 'kivotos-sfx-muted';
  let ctx = null, master = null, muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { /* ใช้ค่าเริ่มต้น */ }

  function boot() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = .55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  // โน้ตเดียว: type = รูปคลื่น, slide = ความถี่ปลายทาง, delay = หน่วงเริ่ม (วินาที)
  function tone(freq, dur, o = {}) {
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t0 + dur);
    const v = o.vol == null ? .3 : o.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + .008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); node = f; }
    node.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + .02);
  }

  // เสียงฟู่ (noise) ผ่านฟิลเตอร์ที่กวาดความถี่ — ใช้ทำเสียงแผ่นป้ายพลิก
  function swish(dur, f0, f1, vol, delay = 0) {
    const t0 = ctx.currentTime + delay, n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + dur * .25);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  const S = {
    click:   () => tone(720, .06, { slide: 520, vol: .22 }),
    select:  () => { tone(880, .07, { vol: .22 }); tone(1320, .07, { vol: .12, delay: .045 }); },
    confirm: () => { tone(660, .09, { type: 'triangle', vol: .26 }); tone(990, .16, { type: 'triangle', vol: .26, delay: .08 }); },
    cancel:  () => { tone(520, .08, { type: 'triangle', vol: .2 }); tone(390, .12, { type: 'triangle', vol: .2, delay: .07 }); },
    error:   () => tone(230, .13, { type: 'square', vol: .1, lp: 900 }),
    place:   () => { tone(320, .13, { type: 'triangle', slide: 180, vol: .34 }); swish(.06, 900, 300, .12); },
    flip: (p = 0) => {                       // แผ่นป้ายเปิด: ฟู่พลิก + ประกายสูงขึ้นตามจำนวนแผ่นที่เปิดแล้ว
      swish(.2, 500, 2600, .2);
      tone(660 * Math.pow(2, Math.min(1, p) * .9), .16, { vol: .16, delay: .05 });
      tone(1760, .1, { vol: .06, delay: .09 });
    },
    tick:    () => tone(1250, .03, { vol: .05 }),
    correct: () => {                         // อาร์เปจโจขึ้น C–E–G–C
      [523, 659, 784, 1047].forEach((f, i) => {
        tone(f, i === 3 ? .5 : .14, { type: 'triangle', vol: .26, delay: i * .1 });
        tone(f * 2, i === 3 ? .4 : .1, { vol: .07, delay: i * .1 });
      });
    },
    wrong:   () => { tone(190, .17, { type: 'sawtooth', slide: 130, vol: .2, lp: 700 }); tone(160, .24, { type: 'sawtooth', slide: 100, vol: .2, lp: 600, delay: .18 }); },
    ding:    (i = 0) => { const f = 784 * Math.pow(2, i / 12 * 2); tone(f, .22, { type: 'triangle', vol: .24 }); tone(f * 2, .16, { vol: .08 }); },
    buzz:    () => tone(150, .16, { type: 'sawtooth', slide: 110, vol: .17, lp: 600 }),
    win:     () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i === 6 ? .6 : .13, { type: 'triangle', vol: .25, delay: i * .11 })); },
    gameover: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, i === 3 ? .6 : .2, { type: 'triangle', slide: f * .96, vol: .26, delay: i * .2 })); },
    sparkle: () => { [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, .14, { vol: .13, delay: i * .06 })); tone(784, .4, { type: 'triangle', vol: .12 }); }
  };

  function play(name, arg) {
    if (muted || !S[name] || !boot()) return;
    try { S[name](arg); } catch (e) { /* เสียงพังต้องไม่กระทบเกม */ }
  }

  /* ---------- ปุ่มเปิด/ปิดเสียง ---------- */
  const ICON_ON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/></svg>';
  let btn = null;
  function paint() {
    if (!btn) return;
    btn.innerHTML = muted ? ICON_OFF : ICON_ON;
    btn.setAttribute('aria-pressed', String(!muted));
    btn.setAttribute('aria-label', muted ? 'เปิดเสียง' : 'ปิดเสียง');
    btn.title = muted ? 'เปิดเสียง' : 'ปิดเสียง';
    btn.classList.toggle('is-off', muted);
  }
  function toggle() {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* ไม่เป็นไร */ }
    paint();
    if (!muted) play('confirm');
  }
  function mount() {
    const bar = document.querySelector('.topbar');
    if (!bar) return;
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'sfx-toggle'; btn.dataset.sfx = 'off';
    btn.addEventListener('click', toggle);
    const nav = bar.querySelector('.nav');
    const wrap = document.createElement('div'); wrap.className = 'topbar-right';
    if (nav) { nav.replaceWith(wrap); wrap.append(nav, btn); } else bar.append(btn);
    paint();
  }

  /* ---------- เสียงคลิกพื้นฐานให้ปุ่ม/ลิงก์ทั่วไป (ตัวที่มีเสียงเฉพาะของมันเองจะข้าม) ---------- */
  const SKIP = '.tile, [data-sfx], #dlg-ok, #dlg-no, #guess-btn, #game-button, #random-character-button';
  document.addEventListener('pointerdown', boot, { capture: true });
  document.addEventListener('keydown', boot, { capture: true, once: true });
  document.addEventListener('click', e => {
    const el = e.target.closest('button, a[href]');
    if (el && !el.matches(SKIP) && !el.disabled) play('click');
  }, true);

  window.SFX = { play, toggle, get muted() { return muted; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
