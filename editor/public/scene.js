// Scene UI for the kit scenes (_kits/_scenes/<name>.html, one per video; ?s=<name>, default = newest): review and adjust every frame before any render.
// The scene runs in the iframe; this page drives it with window.setTime(t) and window.__scene.apply(data).
const $ = id => document.getElementById(id);
const FPS = 30; let CARS = ['hero', 'truck', 'red', 'tan'], CUE_TYPES = ['hb', 'brake', 'hide'], SN = new URLSearchParams(location.search).get('s') || '';
const q = () => '?s=' + encodeURIComponent(SN);
let SOUNDS = [], AC = null, MIXB = null, mixDirty = true, asrc = null, aT0 = 0, aC0 = 0, stopAt = null;
let REF_NOW = null, W = null, D = null, T = 0, sel = 0, playing = false, pps = 120, stripStale = true, shotThumbs = [], saveTimer = 0, thumbTimer = 0, busy = false;
const sf = $('sf');
$('refImg').onerror = () => { $('refLbl').textContent += ' (no reference frame)'; };
const status = (m, err) => { $('status').textContent = m; $('status').style.color = err ? '#ff8a7a' : '#9aa'; };
const r3 = v => Math.round(v * 1000) / 1000;
const loop = () => D.shots.reduce((s, x) => s + (+x.dur || 0), 0);
const starts = () => { let s = 0; return D.shots.map(x => { const a = s; s += +x.dur; return a; }); };
const shotAt = t => { const st = starts(); let k = 0; while (k < st.length - 1 && t >= st[k + 1] - 1e-9) k++; return k; };
const nFrames = () => Math.round(loop() * FPS);

// ---------- boot
(async function boot() {
  let list = null; try { const r = await fetch('/api/scenes'); if (r.ok) list = await r.json(); } catch { }
  if (!Array.isArray(list)) { list = []; if (!SN) return status('An old editor server is still running (it does not know the per-video scenes). Close its black window or run start-scene-ui.bat again, then reload this page.', 1); }
  if (!SN) { SN = (list[0] && list[0].name) || 'highway_gleam'; history.replaceState(null, '', '?s=' + SN); }
  $('scenePick').innerHTML = (list.length ? list : [{ name: SN }]).map(x => `<option${x.name === SN ? ' selected' : ''}>${x.name}</option>`).join('');
  $('scenePick').onchange = e => { location.search = '?s=' + encodeURIComponent(e.target.value); };
  document.title = 'Scene UI - ' + SN; document.querySelectorAll('.jsonName').forEach(el => el.textContent = 'road-rage-short\\scene\\' + SN + '.json');
  sf.src = '/kits/_scenes/' + SN + '.html?capture=1&ui=1&data=' + encodeURIComponent('/api/scene' + q()) + '&v=' + Date.now();
})();
status('loading scene (models + three.js)…');
const fit = () => { const w = $('frameWrap').clientWidth; sf.style.transform = `scale(${w / 960})`; layout(); };
addEventListener('resize', fit);
(async function wait() {
  const w = sf.contentWindow;
  if (w && w.__err) return status('scene error: ' + w.__err, 1);
  if (!w || !w.__ready || !w.__scene) return setTimeout(wait, 300);
  W = w; D = W.__scene.get(); if (W.__scene.cars) CARS = W.__scene.cars; if (W.__scene.cueTypes) CUE_TYPES = W.__scene.cueTypes; try { SOUNDS = await W.__scene.soundNames('/sfx/'); } catch { SOUNDS = W.__scene.synths.slice(); } fit(); buildStatic(); refreshAll(); let t0 = 0; try { t0 = +sessionStorage.getItem('sceneT') || 0; sessionStorage.removeItem('sceneT'); } catch { } seek(t0); status('ready');
  loadNotes(); pollRender(); setTimeout(makeShotThumbs, 300);
})();

// ---------- seek / play
function seek(t, follow = true) {
  if (!W) return;
  const L = loop(); t = Math.max(0, Math.min(L - 1 / FPS, t)); const f = Math.round(t * FPS); T = f / FPS;
  W.setTime(T); const k = shotAt(T); if (follow && k !== sel) { sel = k; inspector(); }
  const st = starts()[k], sh = D.shots[k], u = (T - st) / sh.dur, ref = sh.ref || [st, st + sh.dur];
  if (D.reference && D.reference.dir) {
    const rt = Math.max(0, ref[0] + u * (ref[1] - ref[0])), rn = (Math.floor(rt * 10 + 1e-6) / 10).toFixed(2);
    const url = '/ref/' + encodeURIComponent(D.reference.dir) + '/images/frame_' + rn + 's.jpg';
    if ($('refImg').dataset.u !== url) { $('refImg').src = url; $('refOnion').src = url; $('refImg').dataset.u = url; }
    $('refLbl').textContent = `Reference ${rn} s`; REF_NOW = { t: +rn, image: 'reference/' + D.reference.dir + '/images/frame_' + rn + 's.jpg' };
    $('refImg').style.display = ''; $('scriptPane').style.display = 'none';
  } else { // no reference video: show what the script says this shot must show
    $('refImg').style.display = 'none'; $('scriptPane').style.display = ''; $('refLbl').textContent = 'Script';
    $('scriptPane').innerHTML = `<div class="sp-cam">${sh.cam}${sh.subj ? ' · ' + sh.subj : ''}</div><div class="sp-note">${String(sh.note || '').replace(/</g, '&lt;')}</div>` +
      (D.shots[k + 1] ? `<div class="sp-next">next: ${D.shots[k + 1].cam} — ${String(D.shots[k + 1].note || '').replace(/</g, '&lt;')}</div>` : '');
    REF_NOW = null; }
  $('frameInfo').textContent = `frame ${String(f).padStart(3, '0')} / ${nFrames() - 1}   t ${T.toFixed(3)} s   shot ${k + 1}/${D.shots.length} ${sh.cam}  (${Math.round(u * 100)}%)`;
  $('ph').style.left = (10 + T * pps) + 'px';
  const tl = $('tl'), x = 10 + T * pps; if (x < tl.scrollLeft + 40 || x > tl.scrollLeft + tl.clientWidth - 40) tl.scrollLeft = Math.max(0, x - tl.clientWidth / 3);
  document.querySelectorAll('.blk').forEach((b, i) => b.classList.toggle('sel', i === sel));
}
// playback runs on the audio clock so picture and sound stay in sync
async function ensureMix() {
  if (MIXB && !mixDirty) return MIXB; status('mixing sound…');
  const b = await W.__scene.mixAudio('/sfx/'); AC = AC || new AudioContext();
  const nb = AC.createBuffer(b.numberOfChannels, b.length, b.sampleRate); for (let i = 0; i < b.numberOfChannels; i++) nb.copyToChannel(b.getChannelData(i), i);
  MIXB = nb; mixDirty = false; status(b.__warn && b.__warn.length ? 'sound: ' + b.__warn.join('; ') : 'ready', !!(b.__warn && b.__warn.length)); return MIXB;
}
function stopAudio() { if (asrc) { try { asrc.stop(); } catch { } asrc = null; } }
function startAudio() {
  stopAudio(); if (!$('snd').checked || !MIXB || !AC) return;
  asrc = AC.createBufferSource(); asrc.buffer = MIXB; const g = AC.createGain(); g.gain.value = +$('vol').value; asrc.connect(g).connect(AC.destination); asrc.start(0, Math.max(0, Math.min(T, MIXB.duration - .01)));
}
const now = () => AC ? AC.currentTime : performance.now() / 1000;
function tick() {
  if (!playing) return; let t = aT0 + (now() - aC0);
  if (stopAt != null && t >= stopAt) { setPlay(false); return; }
  if (t >= loop() - 1 / FPS) { seek(0); aT0 = 0; aC0 = now(); startAudio(); requestAnimationFrame(tick); return; }
  seek(t); requestAnimationFrame(tick);
}
async function setPlay(on, until = null) {
  playing = on; stopAt = until; $('play').textContent = on ? '❚❚ Pause' : '▶ Play';
  if (!on) { stopAudio(); return; }
  try { AC = AC || new AudioContext(); await AC.resume(); if ($('snd').checked) await ensureMix(); } catch (e) { status('sound off: ' + e.message, 1); }
  if (!playing) return; aT0 = T; aC0 = now(); startAudio(); requestAnimationFrame(tick);
}
$('snd').onchange = () => { if (playing) { aT0 = T; aC0 = now(); if ($('snd').checked) ensureMix().then(startAudio); else stopAudio(); } };
$('vol').oninput = () => { if (playing) startAudio(); };
$('play').onclick = () => setPlay(!playing);
const step = n => { setPlay(false); seek(T + n / FPS); };
const stepShot = n => { setPlay(false); const st = starts(); const k = Math.max(0, Math.min(st.length - 1, shotAt(T) + n)); sel = k; inspector(); seek(st[k]); };
$('bPrev').onclick = () => step(-1); $('bNext').onclick = () => step(1); $('bPrevS').onclick = () => stepShot(-1); $('bNextS').onclick = () => stepShot(1);
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.code === 'Space') { e.preventDefault(); setPlay(!playing); }
  else if (e.code === 'ArrowLeft') { e.preventDefault(); e.shiftKey ? stepShot(-1) : step(-1); }
  else if (e.code === 'ArrowRight') { e.preventDefault(); e.shiftKey ? stepShot(1) : step(1); }
  else if (e.code === 'Home') seek(0); else if (e.code === 'End') seek(loop());
});
$('onion').oninput = e => $('refOnion').style.opacity = e.target.value;

// ---------- data changes: apply to the scene at once, save to disk shortly after
function commit(o = {}) {
  if (playing) setPlay(false); mixDirty = true;
  W.__scene.apply(D); stripStale = true; $('strip').style.opacity = .45;
  layout(); if (!o.keepInspector) inspector(); tables(); seek(T, false);
  clearTimeout(saveTimer); status('unsaved…'); saveTimer = setTimeout(save, 500);
  clearTimeout(thumbTimer); thumbTimer = setTimeout(makeShotThumbs, 1500);
}
async function save() {
  try { const r = await fetch('/api/scene' + q(), { method: 'POST', body: JSON.stringify(D) }); const j = await r.json(); status(j.ok ? 'saved ' + new Date().toLocaleTimeString() : 'save failed', !j.ok); }
  catch (e) { status('save failed: ' + e.message, 1); }
}
$('bReset').onclick = () => { if (confirm('Replace all shots, tracks, faces and cues with the scene defaults?')) { D = W.__scene.defaults(); sel = 0; commit(); } };

// ---------- timeline
function layout() {
  if (!D) return; const tl = $('tl'), L = loop();
  pps = Math.max(pps, 20); const fitPps = Math.max(60, (tl.clientWidth - 30) / L); if (!layout.zoomed) pps = fitPps;
  const Wd = 20 + L * pps; for (const id of ['ruler', 'marks', 'track', 'strip']) $(id).style.width = Wd + 'px';
  const ru = $('ruler'); ru.innerHTML = '';
  const fw = pps / FPS;
  for (let s = 0; s <= L + 1e-6; s += (pps < 90 ? 1 : .5)) { const i = document.createElement('i'); i.style.left = (10 + s * pps) + 'px'; i.textContent = Number.isInteger(s) ? s + 's' : ''; ru.appendChild(i); }
  if (fw >= 4) for (let f = 0; f <= nFrames(); f++) { const d = document.createElement('div'); d.className = 'tick'; d.style.left = (10 + f * fw) + 'px'; d.style.height = f % 30 ? '4px' : '9px'; ru.appendChild(d); }
  const tr = $('track'); tr.innerHTML = ''; const st = starts();
  D.shots.forEach((sh, k) => {
    const b = document.createElement('div'); b.className = 'blk' + (k === sel ? ' sel' : ''); b.style.left = (10 + st[k] * pps) + 'px'; b.style.width = Math.max(4, sh.dur * pps - 2) + 'px';
    if (shotThumbs[k]) b.style.backgroundImage = `url(${shotThumbs[k]})`;
    b.innerHTML = `<span>${k + 1} ${sh.cam} ${(+sh.dur).toFixed(2)}s</span><div class="h"></div>`;
    b.onmousedown = e => { if (e.target.classList.contains('h')) return dragDur(e, k); setPlay(false); sel = k; inspector(); seek(st[k] + Math.max(0, (e.offsetX) / pps)); };
    tr.appendChild(b);
  });
  const mk = $('marks'); mk.innerHTML = '';
  for (const [t] of D.faces || []) { const i = document.createElement('i'); i.style.left = (10 + t * pps) + 'px'; i.style.background = '#ff5a8a'; i.title = 'face key'; mk.appendChild(i); }
  for (const c of D.cues || []) { const i = document.createElement('i'); i.style.left = (10 + Math.max(0, c.from) * pps) + 'px'; i.style.width = Math.max(2, (Math.min(L, c.to) - Math.max(0, c.from)) * pps) + 'px'; i.style.background = c.type === 'hb' ? '#fff6' : c.type === 'brake' ? '#ff3b3b88' : '#4aa3ff55'; i.style.top = '9px'; i.style.height = '3px'; i.title = `${c.car} ${c.type}`; mk.appendChild(i); }
  for (const c of (D.sound && D.sound.cues) || []) { const i = document.createElement('i'); i.className = 's'; i.style.left = (10 + Math.max(0, c.t) * pps) + 'px'; if (c.dur) { i.style.width = Math.max(3, Math.min(L - c.t, c.dur) * pps) + 'px'; i.style.opacity = .45; } i.title = `${c.sfx} @ ${c.t}s`; mk.appendChild(i); }
  layoutStrip(); $('ph').style.left = (10 + T * pps) + 'px';
}
$('tl').addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); layout.zoomed = true; pps = Math.min(3200, Math.max(40, pps * (e.deltaY < 0 ? 1.25 : .8))); layout(); }, { passive: false });
for (const id of ['ruler', 'marks', 'strip']) $(id).addEventListener('mousedown', e => { if (e.target.tagName === 'IMG') return; setPlay(false); const r = $(id).getBoundingClientRect(); seek((e.clientX - r.left - 10) / pps); });
function dragDur(e, k) {
  e.preventDefault(); setPlay(false); const x0 = e.clientX, d0 = +D.shots[k].dur;
  const mv = ev => { D.shots[k].dur = Math.max(1 / FPS, Math.round((d0 + (ev.clientX - x0) / pps) * FPS) / FPS); layout(); $('sDur').value = r3(D.shots[k].dur); };
  const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); D.shots[k].dur = r3(D.shots[k].dur); commit(); };
  addEventListener('mousemove', mv); addEventListener('mouseup', up);
}
// zoom buttons via the strip label (Ctrl+wheel also zooms)
$('zIn').onclick = () => { layout.zoomed = true; pps = Math.min(3200, pps * 1.6); layout(); scrollToPh(); };
$('zOut').onclick = () => { layout.zoomed = true; pps = Math.max(40, pps / 1.6); layout(); scrollToPh(); };
$('zFit').onclick = () => { layout.zoomed = false; layout(); };
const scrollToPh = () => { $('tl').scrollLeft = Math.max(0, 10 + T * pps - $('tl').clientWidth / 2); };

// ---------- thumbnails: one per shot (timeline blocks) and one per frame (strip)
const nextPaint = () => new Promise(r => requestAnimationFrame(() => r()));
async function makeShotThumbs() {
  if (!W || busy || playing) return; busy = true; const keep = T, st = starts();
  for (let k = 0; k < D.shots.length; k++) { W.setTime(st[k] + D.shots[k].dur * .5); shotThumbs[k] = W.__scene.snap(192); }
  shotThumbs.length = D.shots.length; W.setTime(keep); busy = false; layout();
}
let stripImgs = [];
function layoutStrip() {
  const fw = pps / FPS; stripImgs.forEach((im, f) => { if (!im) return; im.style.left = (10 + f * fw) + 'px'; im.style.width = Math.max(1, fw) + 'px'; im.style.objectFit = 'cover'; });
}
$('bStrip').onclick = async () => {
  if (!W || busy) return; setPlay(false); busy = true; const keep = T, N = nFrames(), s = $('strip');
  s.innerHTML = ''; stripImgs = []; s.style.opacity = 1;
  for (let f = 0; f < N; f++) {
    W.setTime(f / FPS); const im = document.createElement('img'); im.src = W.__scene.snap(96); im.title = `frame ${f}  ${(f / FPS).toFixed(2)} s`;
    im.onclick = () => { setPlay(false); seek(f / FPS); }; s.appendChild(im); stripImgs[f] = im;
    if (f % 10 === 0) { status(`frame strip ${f}/${N}`); layoutStrip(); await nextPaint(); }
  }
  layoutStrip(); W.setTime(keep); stripStale = false; busy = false; status(`frame strip: ${N} frames (zoom in to see each one)`);
  if (!layout.zoomed) { layout.zoomed = true; pps = 64 * FPS; layout(); scrollToPh(); } // ~64 px per frame
};

// ---------- inspector (selected shot)
const ADJ = [['fov', 'fov', 0, 20, 90, 1], ['x', 'x m', 0, -1.5, 1.5, .01], ['y', 'y m', 0, -1, 1, .01], ['z', 'z m', 0, -2, 2, .01], ['yaw', 'yaw °', 0, -40, 40, .5], ['pitch', 'pitch °', 0, -25, 25, .5], ['roll', 'roll °', 0, -15, 15, .5]];
function buildStatic() {
  $('sCam').innerHTML = W.__scene.cams.map(c => `<option>${c}</option>`).join('');
  $('carSel').innerHTML = CARS.map(c => `<option>${c}</option>`).join('');
  $('adj').innerHTML = ADJ.map(([k, l, , mn, mx, st]) => `<span>${l}</span><input type="range" id="a_${k}" min="${mn}" max="${mx}" step="${st}"><input type="number" id="n_${k}" step="${st}">`).join('');
  for (const [k] of ADJ) {
    const set = v => { const sh = D.shots[sel]; sh.adj = sh.adj || {}; v = +v; if (!v) delete sh.adj[k]; else sh.adj[k] = v; if (!Object.keys(sh.adj).length) delete sh.adj; $('a_' + k).value = v; $('n_' + k).value = v; commit({ keepInspector: true }); };
    $('a_' + k).oninput = e => set(e.target.value); $('n_' + k).onchange = e => set(e.target.value);
  }
  $('adjReset').onclick = () => { delete D.shots[sel].adj; commit(); };
  $('sCam').onchange = e => { D.shots[sel].cam = e.target.value; commit(); };
  $('sDur').onchange = e => { D.shots[sel].dur = Math.max(1 / FPS, Math.round(+e.target.value * FPS) / FPS); commit(); };
  const refSet = () => { D.shots[sel].ref = [+$('sRef0').value, +$('sRef1').value]; commit({ keepInspector: true }); };
  $('sRef0').onchange = refSet; $('sRef1').onchange = refSet;
  $('sTwist').onchange = e => { if (e.target.checked) D.shots[sel].twist = true; else delete D.shots[sel].twist; commit({ keepInspector: true }); };
  $('sNote').onchange = e => { D.shots[sel].note = e.target.value; commit({ keepInspector: true }); };
  $('sAdd').onclick = () => { const p = D.shots[sel], r = p.ref || [0, .6]; D.shots.splice(sel + 1, 0, { dur: .6, cam: W.__scene.cams[0], ref: [r[1], r3(r[1] + .6)], note: '' }); sel++; commit(); seek(starts()[sel]); };
  $('sDup').onclick = () => { D.shots.splice(sel + 1, 0, JSON.parse(JSON.stringify(D.shots[sel]))); sel++; commit(); seek(starts()[sel]); };
  $('sDel').onclick = () => { if (D.shots.length < 2 || !confirm(`Delete shot ${sel + 1}?`)) return; D.shots.splice(sel, 1); sel = Math.min(sel, D.shots.length - 1); commit(); seek(starts()[sel]); };
  $('sUp').onclick = () => { if (sel < 1) return; const s = D.shots.splice(sel, 1)[0]; D.shots.splice(--sel, 0, s); commit(); seek(starts()[sel]); };
  $('sDown').onclick = () => { if (sel >= D.shots.length - 1) return; const s = D.shots.splice(sel, 1)[0]; D.shots.splice(++sel, 0, s); commit(); seek(starts()[sel]); };
  $('carSel').onchange = tables;
}
function inspector() {
  const sh = D.shots[sel]; if (!sh) return; const st = starts()[sel];
  $('sIdx').textContent = `${sel + 1} / ${D.shots.length}  (${st.toFixed(2)}–${(st + +sh.dur).toFixed(2)} s, frames ${Math.round(st * FPS)}–${Math.round((st + +sh.dur) * FPS) - 1})`;
  $('sCam').value = sh.cam; $('sDur').value = r3(sh.dur); const r = sh.ref || [st, st + sh.dur]; $('sRef0').value = r[0]; $('sRef1').value = r[1];
  $('sTwist').checked = !!sh.twist; $('sTwist').parentElement.style.display = sh.cam === 'stalkSide' ? '' : 'none';
  $('sNote').value = sh.note || '';
  $('adjBox').style.display = ((W && W.__scene.cams3d) || ['pov', 'sideMirror']).includes(sh.cam) ? '' : 'none';
  for (const [k] of ADJ) { const v = (sh.adj && sh.adj[k]) || 0; $('a_' + k).value = v; $('n_' + k).value = v; }
}

// ---------- tables: face keys, cues, car tracks
const num = (v, st = .05) => `<input type="number" step="${st}" value="${v}">`;
const opts = (list, v) => `<select>${list.map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
function table(id, head, rows, onRow) {
  const t = $(id); t.innerHTML = `<tr>${head.map(h => `<td class="hint">${h}</td>`).join('')}<td></td><td></td></tr>` + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}<td><button class="go" title="jump">↦</button></td><td><button class="del">✕</button></td></tr>`).join('');
  [...t.querySelectorAll('tr')].slice(1).forEach((tr, i) => onRow(tr, i));
}
function tables() {
  if (!D) return;
  table('faceT', ['time s', 'mood'], (D.faces || []).map(([t, m]) => [num(t), opts(W.__scene.moods, m)]), (tr, i) => {
    const [ti, mo] = tr.querySelectorAll('input,select');
    ti.onchange = () => { D.faces[i][0] = +ti.value; D.faces.sort((a, b) => a[0] - b[0]); commit({ keepInspector: true }); };
    mo.onchange = () => { D.faces[i][1] = mo.value; commit({ keepInspector: true }); };
    tr.querySelector('.go').onclick = () => seek(D.faces[i][0]); tr.querySelector('.del').onclick = () => { D.faces.splice(i, 1); commit({ keepInspector: true }); };
  });
  table('cueT', ['car', 'type', 'from', 'to'], (D.cues || []).map(c => [opts(CARS, c.car), opts(CUE_TYPES, c.type), num(c.from), num(c.to)]), (tr, i) => {
    const [ca, ty, fr, to] = tr.querySelectorAll('input,select');
    const up = () => { Object.assign(D.cues[i], { car: ca.value, type: ty.value, from: +fr.value, to: +to.value }); commit({ keepInspector: true }); };
    [ca, ty, fr, to].forEach(el => el.onchange = up);
    tr.querySelector('.go').onclick = () => seek(D.cues[i].from); tr.querySelector('.del').onclick = () => { D.cues.splice(i, 1); commit({ keepInspector: true }); };
  });
  const car = $('carSel').value || 'hero'; D.tracks[car] = D.tracks[car] || [];
  table('trkT', ['time s', 'dz m', 'lane x'], D.tracks[car].map(([t, dz, x]) => [num(t), num(dz, .5), num(x, .1)]), (tr, i) => {
    const [ti, dz, x] = tr.querySelectorAll('input');
    const up = () => { D.tracks[car][i] = [+ti.value, +dz.value, +x.value]; D.tracks[car].sort((a, b) => a[0] - b[0]); commit({ keepInspector: true }); };
    [ti, dz, x].forEach(el => el.onchange = up);
    tr.querySelector('.go').onclick = () => seek(D.tracks[car][i][0]); tr.querySelector('.del').onclick = () => { if (D.tracks[car].length > 1) { D.tracks[car].splice(i, 1); commit({ keepInspector: true }); } };
  });
}
function soundTable() {
  if (!D.sound) D.sound = { master: 0, cues: [] }; const cues = D.sound.cues = D.sound.cues || []; $('sMaster').value = D.sound.master || 0;
  const names = [...new Set([...SOUNDS, ...cues.map(c => c.sfx)])];
  table('sndT', ['time s', 'sound', 'gain dB', 'dur s', 'period s', 'low-pass Hz', 'mute'], cues.map(c => [num(c.t), opts(names, c.sfx), num(c.gain || 0, 1), num(c.dur == null ? '' : c.dur, .1), num(c.period || '', .01), num(c.lp || '', 50), `<input type="checkbox"${c.mute ? ' checked' : ''} style="width:auto">`]), (tr, i) => {
    const [ti, sn, ga, du, pe, lp, mu] = tr.querySelectorAll('input,select');
    const up = () => { const c = cues[i]; c.t = +ti.value; c.sfx = sn.value; c.gain = +ga.value; if (du.value === '') delete c.dur; else c.dur = +du.value; if (+pe.value > 0) c.period = +pe.value; else delete c.period; if (+lp.value > 0) c.lp = +lp.value; else delete c.lp; if (mu.checked) c.mute = true; else delete c.mute; cues.sort((a, b) => a.t - b.t); commit({ keepInspector: true }); };
    [ti, sn, ga, du, pe, lp, mu].forEach(el => el.onchange = up);
    const go = tr.querySelector('.go'); go.textContent = '▶'; go.title = 'listen around this cue';
    go.onclick = async () => { await setPlay(false); const c = cues[i]; seek(Math.max(0, c.t - .4)); setPlay(true, Math.min(loop(), c.t + Math.max(1.4, (c.dur || 0) + .4))); };
    tr.querySelector('.del').onclick = () => { cues.splice(i, 1); commit({ keepInspector: true }); };
  });
}
$('sMaster').onchange = e => { D.sound.master = +e.target.value; commit({ keepInspector: true }); };
$('sndAdd').onclick = () => { D.sound.cues.push({ t: r3(T), sfx: 'stalk_click', gain: 0 }); D.sound.cues.sort((a, b) => a.t - b.t); commit({ keepInspector: true }); };
$('faceAdd').onclick = () => { const k = shotAt(T); D.faces = D.faces || []; D.faces.push([r3(T), (D.faces.filter(f => f[0] <= T).pop() || [0, 'calm'])[1]]); D.faces.sort((a, b) => a[0] - b[0]); commit({ keepInspector: true }); };
$('cueAdd').onclick = () => { D.cues = D.cues || []; D.cues.push({ car: CARS[1] || CARS[0], type: CUE_TYPES[0], from: r3(T), to: r3(Math.min(loop(), T + 1)) }); commit({ keepInspector: true }); };
$('trkAdd').onclick = () => { const car = $('carSel').value, v = W.__scene.tracksAt(T)[car] || [0, 0]; D.tracks[car].push([r3(T), v[0], v[1]]); D.tracks[car].sort((a, b) => a[0] - b[0]); commit({ keepInspector: true }); };
function refreshAll() { layout(); inspector(); tables(); }
const _tables = tables; tables = function () { _tables(); if (D) soundTable(); };

// ---------- notes for Claude (frame image + text -> road-rage-short\requests\scene_NNN.*)
$('nSend').onclick = async () => {
  const text = $('nText').value.trim(); if (!text) return $('nText').focus();
  const k = shotAt(T), img = W.__scene.snap(960);
  const r = await fetch('/api/scene/note' + q(), { method: 'POST', body: JSON.stringify({ script: D.script, t: T, frame: Math.round(T * FPS), shot: Object.assign({ index: k + 1 }, D.shots[k]), text, img, refTime: REF_NOW && REF_NOW.t, refImage: REF_NOW && REF_NOW.image }) });
  if (r.ok) { $('nText').value = ''; status('note saved'); loadNotes(); } else status('note failed', 1);
};
async function loadNotes() {
  try {
    const l = await (await fetch('/api/scene/notes')).json();
    $('notes').innerHTML = l.slice().reverse().map(n => `<div class="note"><img src="/scene-requests/${n.id}.jpg" data-t="${n.t}"><div><b>${n.id}</b> · frame ${n.frame} · shot ${n.shot && n.shot.index}<br>${(n.text || '').replace(/</g, '&lt;')}<br><span class="st">${n.status}</span>${n.response ? '<br><span class="hint">' + String(n.response).replace(/</g, '&lt;') + '</span>' : ''}</div></div>`).join('');
    $('notes').querySelectorAll('img').forEach(im => im.onclick = () => seek(+im.dataset.t));
  } catch { }
}

// ---------- Fix with Claude (Claude Code CLI on this PC works through the pending notes)
$('fixBtn').onclick = async () => {
  const r = await fetch('/api/scene/fix', { method: 'POST', body: '{}' }); const j = await r.json();
  if (j.error) { $('fixLog').textContent = j.error; return; } pollFix();
};
$('fixStop').onclick = () => fetch('/api/scene/fix/stop', { method: 'POST' });
$('fixReload').onclick = () => { try { sessionStorage.setItem('sceneT', String(T)); } catch { } location.reload(); };
let fixWas = false;
async function pollFix() {
  try {
    const j = await (await fetch('/api/scene/fix')).json(); const lg = $('fixLog');
    lg.textContent = (j.log || []).join('\n'); lg.scrollTop = lg.scrollHeight; $('fixStop').hidden = !j.running; $('fixBtn').disabled = !!j.running;
    if (j.running) { fixWas = true; loadNotes(); setTimeout(pollFix, 1500); }
    else if (fixWas) { fixWas = false; loadNotes(); $('fixReload').hidden = false; status('Claude finished - click "Reload scene" to see the fixes'); }
  } catch { }
}
setTimeout(pollFix, 500);

// ---------- render (only when the user clicks)
$('bRender').onclick = async () => {
  if (!confirm('Render the MP4 on this PC now from the saved scene data?')) return;
  await save(); const r = await fetch('/api/scene/render' + q(), { method: 'POST' }); const j = await r.json(); if (j.error) return status(j.error, 1); pollRender();
};
$('bStop').onclick = () => fetch('/api/scene/render/stop', { method: 'POST' });
async function pollRender() {
  try {
    const j = await (await fetch('/api/scene/render')).json(); $('renderLog').textContent = (j.log || []).join('\n'); $('bStop').hidden = !j.running;
    $('bRender').disabled = !!j.running; if (j.running) setTimeout(pollRender, 2000);
  } catch { }
}
