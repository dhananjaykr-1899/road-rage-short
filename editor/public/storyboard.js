// Storyboard review: every shot's three.js frames (start / middle / end) next to its Flow reference.
// Approve or leave a fix note per shot. Notes are saved to project.json as shot.review = {ok, note}.
// Render MP4 asks for confirmation while any shot is not approved.
window.SB_THUMBS = {};
(() => {
  const css = document.createElement('style');
  css.textContent = `#sb{position:fixed;inset:0;background:#111216;z-index:50;overflow:auto;padding:0 18px 40px}
  #sb .hd{position:sticky;top:0;background:#16171c;display:flex;gap:12px;align-items:center;padding:10px 0;z-index:2;border-bottom:1px solid #2c2e37}
  #sb .row{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid #2a2c34}
  #sb .row.ok{background:#16261b}#sb .row.fix{background:#2a1a1a}
  #sb .meta{width:190px;font-size:12px;line-height:1.35}#sb .meta b{font-size:14px}
  #sb figure{margin:0;text-align:center;font-size:11px;color:#9aa}#sb canvas,#sb .ref{width:320px;height:180px;border-radius:5px;background:#000;display:block;cursor:pointer}
  #sb .ref{object-fit:cover}#sb .rv{display:flex;flex-direction:column;gap:6px;width:260px}#sb textarea{height:90px}
  #sb .rv .b{display:flex;gap:6px}#sb button.on{outline:2px solid #ffcf4a}`;
  document.head.appendChild(css);
  const top = document.querySelector('#top'), btn = document.createElement('button');
  btn.textContent = '▦ Storyboard (review every frame)'; top.insertBefore(btn, document.querySelector('#status'));
  const ov = document.createElement('div'); ov.id = 'sb'; ov.hidden = true; document.body.appendChild(ov);
  const FR = [['start', .08], ['middle', .5], ['end', .92]];
  let job = 0;

  function summary() {
    const n = P.shots.length, ok = P.shots.filter(s => s.review && s.review.ok === true).length, fx = P.shots.filter(s => s.review && s.review.ok === false).length;
    return `${ok} approved · ${fx} need fixes · ${n - ok - fx} not reviewed (of ${n})`;
  }
  // draw one frame of the full 9:16 composition, crop the video window (the 16:9 picture) into a thumb canvas
  const big = document.createElement('canvas'); big.width = 540; big.height = 960; const bg = big.getContext('2d');
  async function frame(tc, t) {
    await inkReady(t); drawFrame(bg, t, 540); const k = 540 / 1080, wh = (P.meta.windowH || 608) * k, wy = (960 - wh) / 2;
    const x = tc.getContext('2d'); x.drawImage(big, 0, wy, 540, wh, 0, 0, tc.width, tc.height);
  }
  async function open() {
    if (!window.Stage3D) return status('3D engine still loading, try again in a second');
    stop(); ov.hidden = false; const my = ++job;
    ov.innerHTML = `<div class="hd"><b>Storyboard</b><span id="sbSum" class="hint">${summary()}</span><span class="sp"></span>
      <span class="hint">Click a frame to open it in the editor at that moment.</span><button id="sbNew" class="pri" hidden>New frames rendered: refresh</button><button id="sbClose">Close</button></div>` +
      P.shots.map((s, i) => { const r = s.review || {}; return `<div class="row ${r.ok === true ? 'ok' : r.ok === false ? 'fix' : ''}" data-i="${i}">
      <div class="meta"><b>Shot ${s.id}</b> · ${s.shot}<br>${(s.start).toFixed(2)}s – ${(s.start + s.dur).toFixed(2)}s (${s.dur}s)<br><span class="hint">${s.action || ''}</span><br><span class="hint">${s.mood || ''}</span></div>
      <figure>${s.image ? `<img class="ref" src="/${s.image}">` : '<div class="ref"></div>'}reference (Flow, not used in video)</figure>
      ${FR.map(([n, u]) => `<figure><canvas width="320" height="180" data-u="${u}"></canvas>${n} · ${(s.start + s.dur * u).toFixed(2)}s</figure>`).join('')}
      <div class="rv"><div class="b"><button data-ok="1" class="${r.ok === true ? 'on' : ''}">✓ Looks right</button><button data-ok="0" class="${r.ok === false ? 'on' : ''}">✗ Needs fix</button></div>
      <textarea placeholder="What is wrong? e.g. car should be closer, face too small, wrong camera angle">${r.note || ''}</textarea></div></div>`; }).join('');
    ov.querySelector('#sbClose').onclick = close; ov.querySelector('#sbNew').onclick = () => { const y = ov.scrollTop; open().then(() => {}); setTimeout(() => ov.scrollTop = y, 50); };
    ov.querySelectorAll('.row').forEach(row => {
      const s = P.shots[+row.dataset.i];
      const set = ok => { s.review = Object.assign(s.review || {}, { ok }); row.className = 'row ' + (ok === true ? 'ok' : ok === false ? 'fix' : '');
        row.querySelectorAll('[data-ok]').forEach(b => b.classList.toggle('on', s.review.ok === (b.dataset.ok === '1'))); changed(false); ov.querySelector('#sbSum').textContent = summary(); };
      row.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => set(s.review && s.review.ok === (b.dataset.ok === '1') ? null : b.dataset.ok === '1'));
      const ta = row.querySelector('textarea'); ta.oninput = () => { s.review = Object.assign(s.review || {}, { note: ta.value }); if (ta.value.trim() && s.review.ok !== false) set(false); else changed(false); };
      row.querySelectorAll('canvas').forEach(c => c.onclick = () => { close(); selectShot(+row.dataset.i); seek(s.start + s.dur * +c.dataset.u); });
    });
    // fill frames progressively so the page stays responsive
    const cvs = [...ov.querySelectorAll('canvas')];
    for (const c of cvs) {
      if (my !== job || ov.hidden) return;
      const s = P.shots[+c.closest('.row').dataset.i]; await frame(c, s.start + s.dur * +c.dataset.u);
      if (c.dataset.u === '0.5') { SB_THUMBS[s.id] = c.toDataURL('image/jpeg', .7); }
      await new Promise(r => setTimeout(r, 0));
    }
    buildTrack();
  }
  function close() { ov.hidden = true; job++; }
  btn.onclick = open;
  document.addEventListener('keydown', e => { if (e.code === 'Escape' && !ov.hidden) close(); });

  // timeline: show the actual three.js frame for each shot instead of the Flow reference
  async function thumbs() {
    while (!window.Stage3D || typeof P === 'undefined' || !P || !P.shots) await new Promise(r => setTimeout(r, 300));
    const c = document.createElement('canvas'); c.width = 160; c.height = 90;
    for (const s of P.shots) { await frame(c, s.start + s.dur * .5); SB_THUMBS[s.id] = c.toDataURL('image/jpeg', .7); await new Promise(r => setTimeout(r, 0)); }
    buildTrack();
  }
  setTimeout(thumbs, 1500);
  window.addEventListener('ink-updated', () => { if (ov.hidden) return thumbs(); const h = ov.querySelector('#sbNew'); if (h) h.hidden = false; });

  // render gate
  const rb = document.querySelector('#btnRender'), orig = rb.onclick;
  rb.onclick = async e => {
    const left = P.shots.filter(s => !(s.review && s.review.ok === true));
    if (left.length && !confirm(`${left.length} shot(s) are not approved in the Storyboard yet (${left.map(s => s.id).join(', ')}). Render anyway?`)) return open();
    return orig.call(rb, e);
  };
})();

// ---------- 3D frame rendering (inkbeat / Remotion) from the editor
(() => {
  const top = document.querySelector('#top'), st = document.querySelector('#status');
  const mk = (txt, title, args) => { const b = document.createElement('button'); b.textContent = txt; b.title = title; b.onclick = () => go(args()); top.insertBefore(b, st); return b; };
  const src = document.createElement('select'); src.innerHTML = '<option value="bframes">Frames: Blender</option><option value="inkframes">Frames: inkbeat</option>'; src.value = (() => { try { return localStorage.getItem('frameSrc') || 'bframes'; } catch { return 'bframes'; } })(); src.onchange = () => setFrameSrc(src.value); top.insertBefore(src, st);
  const info = document.createElement('span'); info.className = 'hint'; info.style.maxWidth = '260px'; info.style.overflow = 'hidden'; info.style.whiteSpace = 'nowrap'; top.insertBefore(info, st);
  mk('3D: storyboard frames', 'Render start/middle/end of every shot with inkbeat (about 4 min)', () => ['board']);
  mk('3D: this shot, all frames', 'Render every frame of the selected shot', () => ['all', String(P.shots[sel].id)]);
  mk('3D: all frames', 'Render every frame of the whole video (needed before Render MP4)', () => ['all']);
  let tm = null;
  async function go(args) { const engine = src.value === 'bframes' ? 'blender' : 'inkbeat'; const r = await fetch('/api/ink/start', { method: 'POST', body: JSON.stringify({ args, engine }) }); const j = await r.json(); if (j.error) info.textContent = j.error; poll(); }
  async function poll() {
    clearTimeout(tm); const s = await (await fetch('/api/ink/status')).json();
    info.textContent = s.running ? '3D rendering: ' + (s.log.slice(-1)[0] || 'starting…') : s.code === 0 ? '3D frames done' : s.code ? '3D render failed: ' + (s.log.slice(-1)[0] || '') : '';
    info.title = (s.log || []).join('\n');
    if (s.running) tm = setTimeout(poll, 2000);
  }
  poll();
})();
