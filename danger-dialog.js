'use strict';

/* กล่องคำเตือนแดงกุหลาบ–ดำ ใช้แทน confirm() ของเบราว์เซอร์
   ใช้: const ok = await dangerConfirm({ title, lead, warn, note, okLabel, cancelLabel });
   ได้ true = กดยืนยัน · false = กดยกเลิก / Esc / คลิกพื้นหลัง
   ปุ่มเริ่มต้นที่โฟกัสคือ "ยกเลิก" กันกดยืนยันพลาด */
(() => {
  let dlg = null, ui = null, settle = null;
  const play = (name) => { try { if (window.SFX) window.SFX.play(name); } catch (e) {} };

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'danger-dialog';
    dlg.setAttribute('aria-labelledby', 'dd-title');
    dlg.setAttribute('aria-describedby', 'dd-warn');
    dlg.innerHTML = `
      <div class="dd-tape" aria-hidden="true"></div>
      <div class="dd-inner">
        <svg class="dd-badge" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M32 6 61 57H3L32 6Z" fill="rgba(200,98,109,.16)" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
          <path d="M32 24v17" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/>
          <circle cx="32" cy="49.5" r="3.4" fill="currentColor"/>
        </svg>
        <h2 class="dd-title" id="dd-title"></h2>
        <p class="dd-lead" id="dd-lead"></p>
        <p class="dd-warn" id="dd-warn"></p>
        <p class="dd-note" id="dd-note"></p>
        <div class="dd-actions">
          <button class="dd-btn dd-cancel" type="button" id="dd-cancel"></button>
          <button class="dd-btn dd-ok" type="button" id="dd-ok"></button>
        </div>
      </div>`;
    document.body.appendChild(dlg);
    ui = {
      title: dlg.querySelector('#dd-title'), lead: dlg.querySelector('#dd-lead'),
      warn: dlg.querySelector('#dd-warn'), note: dlg.querySelector('#dd-note'),
      ok: dlg.querySelector('#dd-ok'), cancel: dlg.querySelector('#dd-cancel')
    };
    ui.ok.addEventListener('click', () => finish(true));
    ui.cancel.addEventListener('click', () => finish(false));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });          // Esc
    dlg.addEventListener('click', (e) => { if (e.target === dlg) finish(false); });          // คลิกพื้นหลังมืด
    dlg.addEventListener('close', () => finish(false));                                      // ปิดด้วยวิธีอื่น = ยกเลิก
  }

  function finish(result) {
    if (!settle) return;
    const resolve = settle;
    settle = null;
    if (dlg.open) dlg.close();
    play(result ? 'confirm' : 'cancel');
    resolve(result);
  }

  window.dangerConfirm = (opts = {}) => new Promise((resolve) => {
    if (!dlg) build();
    if (settle) finish(false);                                     // กันเปิดซ้อน: อันเก่านับเป็นยกเลิก
    ui.title.textContent = opts.title || 'คำเตือน !!';
    ui.lead.textContent = opts.lead || '';
    ui.lead.hidden = !opts.lead;
    ui.warn.textContent = opts.warn || '';
    ui.warn.hidden = !opts.warn;
    ui.note.textContent = opts.note || '';
    ui.ok.textContent = opts.okLabel || 'ยืนยัน';
    ui.cancel.textContent = opts.cancelLabel || 'ยกเลิก';
    settle = resolve;
    dlg.showModal();
    play('buzz');
    ui.cancel.focus();
  });
})();
