const $ = s => document.querySelector(s);
let P, A = { images: [], sfx: [], voice: [] }, sel = 0, T = 0, playing = false, total = 0, PPS = 60;
let actx, mixF32 = null, srcNode = null, t0 = 0, files = {}, saveTm, mixTm;
const imgs = {};
const cv = $('#cv'), g = cv.getContext('2d');
const status = m => $('#status').textContent = m;

function getImg(p) { if (!p) return null; let e = imgs[p]; if (!e) { e = imgs[p] = new Image(); e.src = '/' + p + '?' + (imgs._v || 0); } return e.complete && e.naturalWidth ? e : null; }
function shotAt(t) { let s = P.shots[0]; for (const x of P.shots) if (x.start <= t + 1e-9) s = x; return s; }

// ---------- inkbeat frames: rendered by Remotion into <video>/inkframes (tools/frames.mjs). The editor shows the
// nearest rendered frame inside the same shot, so a storyboard pass (start/middle/end) already previews every shot.
let INKDIR = 'bframes'; try { INKDIR = localStorage.getItem('frameSrc') || 'bframes'; } catch { }
const INK = { frames: [], v: 0, imgs: new Map(), last: null };
async function inkIndex() {
  try { const r = await fetch('/' + INKDIR + '/index.json?' + Date.now()); if (!r.ok) { if (INK.frames.length) { INK.frames = []; INK.v = 0; INK.imgs.clear(); INK.last = null; window.dispatchEvent(new Event('ink-updated')); } return; } const j = await r.json();
    if (j.updated !== INK.v) { INK.v = j.updated; INK.frames = j.frames; INK.imgs.clear(); INK.last = null; window.SB_THUMBS && Object.keys(SB_THUMBS).forEach(k => delete SB_THUMBS[k]); window.dispatchEvent(new Event('ink-updated')); } } catch { }
}
function inkFrameFor(t, s) {
  const F = INK.frames; if (!F.length || !s) return -1; const f = Math.round(t * 30), a = Math.round(s.start * 30), b = Math.round((s.start + s.dur) * 30) - 1;
  let lo = 0, hi = F.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (F[m] < f) lo = m + 1; else hi = m; }
  let best = -1, bd = 1e9; for (const i of [lo - 1, lo]) if (i >= 0 && i < F.length && F[i] >= a && F[i] <= b && Math.abs(F[i] - f) < bd) { bd = Math.abs(F[i] - f); best = F[i]; }
  return best;
}
function inkEl(f) {
  let e = INK.imgs.get(f); if (!e) { e = new Image(); e.src = '/' + INKDIR + '/f' + String(f).padStart(5, '0') + '.jpg?' + INK.v; INK.imgs.set(f, e); if (INK.imgs.size > 260) INK.imgs.delete(INK.imgs.keys().next().value); }
  return e;
}
function inkImg(f) { const e = inkEl(f); return e.complete && e.naturalWidth ? e : null; }
window.inkReady = t => { const s = shotAt(t), f = inkFrameFor(t, s); if (f < 0) return Promise.resolve(); const e = inkEl(f); return e.complete ? Promise.resolve() : new Promise(r => { e.onload = e.onerror = r; }); };
setInterval(inkIndex, 4000);
window.setFrameSrc = d => { INKDIR = d; try { localStorage.setItem('frameSrc', d); } catch { } INK.v = -1; INK.frames = []; INK.imgs.clear(); INK.last = null; inkIndex(); };

function drawFrame(c, t, W) {
  const k = W / 1080, H = W * 16 / 9, m = P.meta, wh = m.windowH || 608, wy = (1920 - wh) / 2;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const s = shotAt(t), st = Math.max(0, t - s.start), u = Math.min(1, st / s.dur);
  c.save(); c.scale(k, k); c.beginPath(); c.rect(0, wy, 1080, wh); c.clip();
  const im = getImg(s.image), mo = s.motion || { type: 'none', amt: 0 }; let zoom = 1, dx = 0, dy = 0, amt = mo.amt || 0;
  if (mo.type === 'push') zoom = 1 + amt * u; else if (mo.type === 'pull') zoom = 1 + amt * (1 - u);
  else if (mo.type === 'panL') { zoom = 1 + amt; dx = amt * 540 * (1 - 2 * u); } else if (mo.type === 'panR') { zoom = 1 + amt; dx = -amt * 540 * (1 - 2 * u); }
  else if (mo.type === 'handheld') { zoom = 1 + amt; dx = Math.sin(t * 2.1) * 6 * amt * 10; dy = Math.cos(t * 1.7) * 5 * amt * 10; }
  if (s.shake) { const e = Math.exp(-st * (s.shake.decay || 6)) * s.shake.amp; dx += Math.sin(t * 100) * e; dy += Math.cos(t * 83) * e; }
  // Frames are built by three.js (stage3d.js) + flat 2D layers (flat2d.js). The Flow image is only a reference (overlay slider).
  const fi = inkFrameFor(t, s), ii = fi >= 0 ? (inkImg(fi) || INK.last) : null;
  if (ii) { if (fi >= 0 && inkImg(fi)) INK.last = ii; c.save(); c.translate(540 + dx, wy + wh / 2 + dy); c.scale(zoom, zoom); c.translate(-540, -wh / 2); c.drawImage(ii, 0, 0, 1080, wh); c.restore(); }
  else if (window.Flat) { c.save(); c.translate(540 + dx, wy + wh / 2 + dy); c.scale(zoom, zoom); c.translate(-540, -wh / 2); Flat.draw(c, s, st); c.restore(); }
  else { c.fillStyle = '#333'; c.fillRect(0, wy, 1080, wh); }
  const refA = c === g ? +($('#refA') ? $('#refA').value : 0) : 0;
  if (refA > 0 && im) { const sc = Math.max(1080 / im.naturalWidth, wh / im.naturalHeight), w = im.naturalWidth * sc, h = im.naturalHeight * sc; c.globalAlpha = refA; c.drawImage(im, 540 - w / 2, wy + wh / 2 - h / 2, w, h); c.globalAlpha = 1; }
  for (const f of s.flash || []) if (st >= f.at && st < f.at + f.len) { c.fillStyle = `rgba(255,255,255,${(f.amp ?? 1) * (1 - (st - f.at) / f.len)})`; c.fillRect(0, wy, 1080, wh); }
  c.restore(); c.save(); c.scale(k, k); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '800 74px Poppins, sans-serif'; (m.title || []).forEach((l, i) => c.fillText(l, 540, wy - 150 + i * 86));
  c.font = '700 56px Poppins, sans-serif'; c.fillText(m.caption || '', 540, wy + wh + 80); c.restore();
}

function render() {
  drawFrame(g, T, 540); $('#time').textContent = T.toFixed(2) + ' / ' + total.toFixed(2);
  $('#ph').style.left = (T * PPS) + 'px';
}
function loop() {
  if (playing) { T = actx.currentTime - t0; if (T >= total) { stop(); T = 0; } const s = shotAt(T); if (P.shots[sel] !== s) { sel = P.shots.indexOf(s); buildInsp(); markSel(); } }
  if (playing) for (let k = 1; k <= 12; k++) { const tt = T + k / 30, f = inkFrameFor(tt, shotAt(tt)); if (f >= 0) inkEl(f); }
  render(); requestAnimationFrame(loop);
}
async function ensureAudio() { if (!actx) actx = new AudioContext(); if (actx.state === 'suspended') await actx.resume(); }
async function play() {
  await ensureAudio(); if (!mixF32) await remix();
  const buf = actx.createBuffer(1, mixF32.length, SR); buf.copyToChannel(mixF32, 0);
  srcNode = actx.createBufferSource(); srcNode.buffer = buf; const gn = actx.createGain(); gn.gain.value = $('#mute').checked ? 0 : 1; srcNode.connect(gn); gn.connect(actx.destination);
  srcNode.start(0, T); t0 = actx.currentTime - T; playing = true; $('#play').textContent = '⏸ Pause';
}
function stop() { if (srcNode) { try { srcNode.stop(); } catch { } srcNode = null; } playing = false; $('#play').textContent = '▶ Play'; }
$('#play').onclick = () => playing ? stop() : play();
document.addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.code === 'Space') { e.preventDefault(); $('#play').click(); } if (e.code === 'ArrowRight') seek(T + 1 / 24); if (e.code === 'ArrowLeft') seek(T - 1 / 24); });
function seek(t) { const was = playing; if (was) stop(); T = Math.max(0, Math.min(total - 1e-3, t)); if (was) play(); }

async function loadFile(path) {
  if (files[path]) return; // decode offline: needs no user gesture (works headless)
  const url = path.includes('/') ? path : 'assets/sfx/' + path; const ab = await (await fetch('/' + url)).arrayBuffer(); const d = await new OfflineAudioContext(1, 1, SR).decodeAudioData(ab); const ch = d.getChannelData(0);
  const r = SR / d.sampleRate, n = Math.floor(d.length * r), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = ch[Math.min(d.length - 1, Math.floor(i / r))]; files[path] = o;
}
async function remix() {
  total = starts(P); const need = new Set(); P.shots.forEach(s => { (s.sfx || []).forEach(e => e.name.startsWith('file:') && need.add(e.name.slice(5))); s.voice && s.voice.file && need.add(s.voice.file); });
  for (const f of need) { try { await loadFile(f); } catch (e) { console.warn('audio load fail', f, e); } }
  mixF32 = mixProject(P, files);
}
function changed(audio = true, structure = false) {
  clearTimeout(saveTm); saveTm = setTimeout(save, 700); total = starts(P);
  if (audio) { clearTimeout(mixTm); mixTm = setTimeout(async () => { const was = playing; if (was) stop(); await remix(); if (was) play(); }, 500); }
  buildTrack(); if (structure) buildInsp();
}
async function save() { await fetch('/api/project', { method: 'POST', body: JSON.stringify(P, null, 1) }); status('saved'); }

// ---------- timeline ----------
function buildTrack() {
  const tr = $('#track'); tr.innerHTML = ''; tr.style.width = (total * PPS + 60) + 'px'; $('#ruler').style.width = tr.style.width;
  $('#ruler').innerHTML = Array.from({ length: Math.ceil(total / 5) + 1 }, (_, i) => `<i style="left:${i * 5 * PPS}px">${i * 5}s</i>`).join('');
  P.shots.forEach((s, i) => {
    const b = document.createElement('div'); b.className = 'blk' + (i === sel ? ' sel' : ''); b.style.left = s.start * PPS + 'px'; b.style.width = s.dur * PPS - 2 + 'px';
    const th = (window.SB_THUMBS || {})[s.id]; if (th) b.style.backgroundImage = `url(${th})`; b.innerHTML = `<span>${s.id} ${s.shot}</span><div class="h"></div>`;
    b.onmousedown = e => { if (e.target.className === 'h') return; selectShot(i); seek(s.start + (e.offsetX / PPS)); }; tr.appendChild(b);
    const h = b.querySelector('.h'); h.onmousedown = e => { e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, d0 = s.dur; const mv = ev => { s.dur = Math.max(.2, Math.round((d0 + (ev.clientX - x0) / PPS) * 20) / 20); changed(false); }; const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); changed(true, true); }; document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); };
    (s.sfx || []).forEach(e => { const m = document.createElement('div'); m.className = 'mk'; m.style.left = Math.max(0, s.start + e.at) * PPS + 'px'; m.title = e.name; tr.appendChild(m); });
    (s.flash || []).forEach(e => { const m = document.createElement('div'); m.className = 'mk f'; m.style.left = (s.start + e.at) * PPS + 'px'; tr.appendChild(m); });
    if (s.voice) { const m = document.createElement('div'); m.className = 'mk v'; m.style.left = (s.start + s.voice.at) * PPS + 'px'; m.title = 'voice: ' + s.voice.text; tr.appendChild(m); }
  });
}
function markSel() { document.querySelectorAll('.blk').forEach((b, i) => b.classList.toggle('sel', i === sel)); }
function selectShot(i) { sel = i; buildInsp(); markSel(); }
$('#ruler').onmousedown = e => seek(e.offsetX / PPS);

// ---------- inspector ----------
function buildInsp() {
  const s = P.shots[sel], el = $('#insp'), mo = s.motion || { type: 'none', amt: 0 };
  const opt = (arr, v) => arr.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
  el.innerHTML = `<h3>Shot ${s.id} · ${s.shot} <span class="hint">${s.action || ''} · ${s.mood || ''}</span></h3>
  <h4>Image</h4><div class="row"><div class="thumb" style="background-image:url(/${s.image}?${imgs._v || 0})"></div>
   <div><button id="upImg">Upload image…</button><div class="hint">Replaces this shot only. Or pick below.</div></div></div>
  <div class="imgs">${A.images.map(p => `<img src="/${p}" data-p="${p}" class="${p === s.image ? 'on' : ''}" title="${p}">`).join('')}</div>
  <div class="row"><label>Flow prompt <input id="fp" size="40" value="${(s.flow_prompt || '').replace(/"/g, '&quot;')}"></label></div>
  <h4>Timing & motion</h4><div class="row"><label>Duration <input type="number" step=".05" id="dur" value="${s.dur}"></label>
   <label>Motion <select id="mt">${opt(['none', 'push', 'pull', 'panL', 'panR', 'handheld'], mo.type)}</select></label>
   <label>Amount <input type="number" step=".01" id="ma" value="${mo.amt || 0}"></label></div>
  <div class="row"><label>Shake px <input type="number" id="sa" value="${s.shake ? s.shake.amp : 0}"></label><label>decay <input type="number" id="sd" value="${s.shake ? s.shake.decay : 6}"></label></div>
  <h4>Flash <button id="addFl">+</button></h4>${(s.flash || []).map((f, i) => `<div class="row">at <input type="number" step=".05" data-f="${i}" data-k="at" value="${f.at}"> len <input type="number" step=".05" data-f="${i}" data-k="len" value="${f.len}"> amp <input type="number" step=".05" data-f="${i}" data-k="amp" value="${f.amp}"><button data-fd="${i}">✕</button></div>`).join('')}
  <h4>Sound effects <button id="addSfx">+ add</button> <button id="upSfx">upload sfx…</button></h4>
  ${(s.sfx || []).map((e, i) => `<div class="row"><select data-s="${i}" data-k="name">${opt([...SFX_NAMES, ...A.sfx.map(x => 'file:' + x.split('/').pop())], e.name)}</select>
    at <input type="number" step=".05" data-s="${i}" data-k="at" value="${e.at}"> gain <input type="number" step=".1" data-s="${i}" data-k="gain" value="${e.gain ?? 1}"> dur <input type="number" step=".05" data-s="${i}" data-k="dur" value="${e.dur ?? ''}">
    <button data-sp="${i}">▶</button><button data-sd="${i}">✕</button></div>`).join('')}
  <h4>Reaction voice (your own)</h4>${s.voice ? `<div class="row">text <input id="vt" value="${s.voice.text}"> at <input type="number" step=".05" id="va" value="${s.voice.at}">
    <button id="rec">● Record</button><button id="vp">▶</button><button id="vx">remove</button><span class="hint">${s.voice.file || 'not recorded'}</span></div>` : '<button id="addV">+ add voice cue</button>'}
  <h4>Note</h4><div class="row"><input id="note" size="50" value="${(s.note || '').replace(/"/g, '&quot;')}"></div>
  <div class="row"><button id="dup">Duplicate shot</button><button id="del">Delete shot</button></div>`;
  const q = x => el.querySelector(x);
  el.querySelectorAll('.imgs img').forEach(i => i.onclick = () => { s.image = i.dataset.p; changed(false, true); });
  q('#upImg').onclick = () => $('#fileImg').click(); q('#fp').oninput = e => { s.flow_prompt = e.target.value; changed(false); };
  q('#dur').oninput = e => { s.dur = +e.target.value || .2; changed(true); };
  const mm = () => { s.motion = { type: q('#mt').value, amt: +q('#ma').value }; changed(false); }; q('#mt').onchange = mm; q('#ma').oninput = mm;
  const sk = () => { s.shake = +q('#sa').value ? { amp: +q('#sa').value, decay: +q('#sd').value } : null; changed(false); }; q('#sa').oninput = sk; q('#sd').oninput = sk;
  q('#addFl').onclick = () => { (s.flash = s.flash || []).push({ at: 0, len: .3, amp: 1 }); changed(false, true); };
  el.querySelectorAll('[data-f]').forEach(i => i.oninput = () => { s.flash[+i.dataset.f][i.dataset.k] = +i.value; changed(false); });
  el.querySelectorAll('[data-fd]').forEach(i => i.onclick = () => { s.flash.splice(+i.dataset.fd, 1); changed(false, true); });
  q('#addSfx').onclick = () => { (s.sfx = s.sfx || []).push({ name: 'whoosh', at: 0, gain: 1 }); changed(true, true); };
  q('#upSfx').onclick = () => $('#fileSfx').click();
  el.querySelectorAll('[data-s]').forEach(i => i.oninput = () => { const e = s.sfx[+i.dataset.s], k = i.dataset.k; e[k] = k === 'name' ? i.value : (i.value === '' ? undefined : +i.value); changed(true); });
  el.querySelectorAll('[data-sd]').forEach(i => i.onclick = () => { s.sfx.splice(+i.dataset.sd, 1); changed(true, true); });
  el.querySelectorAll('[data-sp]').forEach(i => i.onclick = async () => { const e = s.sfx[+i.dataset.sp]; await ensureAudio(); let x = e.name.startsWith('file:') ? (await loadFile(e.name.slice(5)), files[e.name.slice(5)]) : synth(e.name, e.dur); const b = actx.createBuffer(1, x.length, SR); b.copyToChannel(x, 0); const n = actx.createBufferSource(); n.buffer = b; const gn = actx.createGain(); gn.gain.value = e.gain ?? 1; n.connect(gn); gn.connect(actx.destination); n.start(); });
  if (s.voice) {
    q('#vt').oninput = e => { s.voice.text = e.target.value; changed(false); }; q('#va').oninput = e => { s.voice.at = +e.target.value; changed(true); }; q('#vx').onclick = () => { s.voice = null; changed(true, true); };
    q('#rec').onclick = () => recordVoice(s); q('#vp').onclick = async () => { if (!s.voice.file) return; await loadFile(s.voice.file); const x = files[s.voice.file], b = actx.createBuffer(1, x.length, SR); b.copyToChannel(x, 0); const n = actx.createBufferSource(); n.buffer = b; n.connect(actx.destination); n.start(); };
  } else q('#addV').onclick = () => { s.voice = { at: .4, text: 'Whoa!', file: null }; changed(true, true); };
  q('#note').oninput = e => { s.note = e.target.value; changed(false); };
  q('#dup').onclick = () => { P.shots.splice(sel + 1, 0, JSON.parse(JSON.stringify(s))); P.shots.forEach((x, i) => x.id = i + 1); changed(true); selectShot(sel + 1); };
  q('#del').onclick = () => { if (P.shots.length > 1 && confirm('Delete shot ' + s.id + '?')) { P.shots.splice(sel, 1); P.shots.forEach((x, i) => x.id = i + 1); sel = Math.min(sel, P.shots.length - 1); changed(true); buildInsp(); } };
  $('#askHint').textContent = `Shot ${s.id} (${s.shot}) at ${(T - s.start).toFixed(2)}s. The current frame is sent along.`;
}
async function upload(kind, file, name) { const r = await fetch(`/api/upload?kind=${kind}&name=${encodeURIComponent(name || file.name)}`, { method: 'POST', body: file }); return (await r.json()).path; }
$('#fileImg').onchange = async e => { const f = e.target.files[0]; if (!f) return; const s = P.shots[sel]; const p = await upload('image', f, `shot${String(s.id).padStart(2, '0')}_${Date.now()}_${f.name}`); imgs._v = Date.now(); A = await (await fetch('/api/assets')).json(); s.image = p; changed(false, true); e.target.value = ''; };
$('#fileSfx').onchange = async e => { const f = e.target.files[0]; if (!f) return; const p = await upload('sfx', f); A = await (await fetch('/api/assets')).json(); (P.shots[sel].sfx = P.shots[sel].sfx || []).push({ name: 'file:' + p.split('/').pop(), at: 0, gain: 1 }); changed(true, true); e.target.value = ''; };
async function recordVoice(s) {
  const btn = $('#rec'); const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const mr = new MediaRecorder(st), ch = [];
  mr.ondataavailable = e => ch.push(e.data);
  mr.onstop = async () => { st.getTracks().forEach(t => t.stop()); const blob = new Blob(ch, { type: mr.mimeType }); const p = await upload('voice', blob, `shot${String(s.id).padStart(2, '0')}_${Date.now()}.webm`); delete files[p.split('/').pop()]; s.voice.file = p.split('/').pop(); changed(true, true); };
  btn.textContent = '■ Stop'; btn.onclick = () => mr.stop(); mr.start();
}

// ---------- ask Claude ----------
async function reqs() {
  const r = await (await fetch('/api/requests')).json(); $('#reqs').innerHTML = r.slice().reverse().map(q => `<div class="req"><b>${q.id}</b> · shot ${q.shotId} · ${q.status}<div>${q.text}</div>${q.response ? `<div class="a">${q.response.message || ''}${q.response.flow_prompt ? '\nFlow prompt: ' + q.response.flow_prompt : ''}</div>` : '<div class="hint">Queued. Tell Claude in chat: "process requests".</div>'}${q.response && q.response.patch ? `<button data-ap="${q.id}">Apply patch</button>` : ''}</div>`).join('');
  document.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => { const q = r.find(x => x.id === b.dataset.ap), s = P.shots.find(x => x.id === q.shotId); Object.assign(s, q.response.patch); if (q.response.flow_prompt) s.flow_prompt = q.response.flow_prompt; changed(true, true); b.disabled = true; });
}
$('#askBtn').onclick = async () => {
  const text = $('#askText').value.trim(); if (!text) return; const s = P.shots[sel]; $('#askBtn').disabled = true; status('sending…');
  const c = document.createElement('canvas'); c.width = 540; c.height = 960; drawFrame(c.getContext('2d'), T, 540);
  await fetch('/api/ask', { method: 'POST', body: JSON.stringify({ shot: s, t: T, text, png: c.toDataURL('image/png') }) });
  $('#askText').value = ''; $('#askBtn').disabled = false; status(''); reqs();
};

// ---------- export / render ----------
async function exportAudio() { await remix(); const r = await fetch('/api/audio', { method: 'POST', body: wavBlob(mixF32) }); status(r.ok ? 'audio saved: project/mix.wav' : 'audio export failed'); return r.ok; }
$('#btnAudio').onclick = exportAudio;
$('#btnRender').onclick = async () => {
  stop(); await document.fonts.load('800 74px Poppins'); await document.fonts.load('700 56px Poppins'); if (!await exportAudio()) return;
  const fps = P.meta.fps, n = Math.round(total * fps), c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const cc = c.getContext('2d');
  let r = await fetch('/api/render/start', { method: 'POST', body: JSON.stringify({ fps }) }); if (!r.ok) return status('render start failed');
  for (let i = 0; i < n; i++) {
    await inkReady(i / fps); drawFrame(cc, i / fps, 1080); const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    r = await fetch('/api/render/frame', { method: 'POST', body: blob }); if (!r.ok) return status('render error: ' + (await r.json()).error);
    if (i % 12 === 0) status(`rendering ${i}/${n}`);
  }
  r = await fetch('/api/render/finish', { method: 'POST' }); const j = await r.json(); status(r.ok ? 'done: ' + j.file : 'ffmpeg error: ' + j.error);
};
window.__test = { drawFrame, get P() { return P; } };

async function showPicker() {
  const r = await (await fetch('/api/videos')).json(); $('#pdir').textContent = r.dir + (r.exists ? '' : '  (folder not found)');
  $('#plist').innerHTML = r.videos.length ? r.videos.map(v => `<div class="it" data-n="${v.name}"><b>${v.name}</b><span class="hint">${v.hasScript ? 'script ✓' : 'no script/shots.json'} · ${v.refs} refs</span></div>`).join('') : '<div class="hint">No videos yet. Create one with the script skill (folder <DDMMYYYY>_<name> with script/shots.json).</div>';
  $('#picker').hidden = false;
  $('#plist').querySelectorAll('.it').forEach(e => e.onclick = async () => { const x = await fetch('/api/open', { method: 'POST', body: JSON.stringify({ name: e.dataset.n }) }); if (x.ok) location.reload(); else status((await x.json()).error); });
}
$('#btnProj').onclick = showPicker; $('#pref').onclick = showPicker;
// --- Flow image generation (server runs flow/gen.mjs against the Chrome started by flow\start-chrome.bat)
let genTm = null;
async function genPoll() {
  const s = await (await fetch('/api/gen/status')).json(), up = (await (await fetch('/api/chrome')).json()).up;
  $('#chromeHint').textContent = up ? 'Chrome (port 9222): connected' : 'Chrome not running. Run flow\\start-chrome.bat, sign in, open your Flow project (image mode, 16:9, 1 output).';
  $('#genLog').textContent = (s.log || []).join('\n'); $('#genLog').scrollTop = 1e9;
  $('#genGo').hidden = !s.waiting; $('#genStop').hidden = !s.running; $('#genAll').disabled = $('#genShot').disabled = !!s.running;
  if (s.waiting) status('Attach references/_character.png in Flow as the character reference, then click Continue');
  if (s.running) { genTm = setTimeout(genPoll, 1500); return; }
  genTm = null;
  if (s.args) { imgs._v = Date.now(); A = await (await fetch('/api/assets')).json(); if (s.args.includes('--shot') && s.code === 0) { P = await (await fetch('/api/project')).json(); total = starts(P); buildTrack(); buildInsp(); } else buildTrack(); status('image generation finished'); }
}
async function genStart(args) { const r = await (await fetch('/api/gen/start', { method: 'POST', body: JSON.stringify({ args }) })).json(); if (r.error) return status(r.error); clearTimeout(genTm); genPoll(); }
$('#genAll').onclick = () => genStart([]);
$('#genShot').onclick = async () => { await save(); const s = P.shots[sel], n = $('#genNote').value.trim(); genStart(['--shot', String(s.id), ...(n ? ['--note', n] : [])]); };
$('#genGo').onclick = () => fetch('/api/gen/continue', { method: 'POST' }); $('#genStop').onclick = () => fetch('/api/gen/stop', { method: 'POST' });

(async () => {
  const cur = await (await fetch('/api/current')).json();
  if (!cur.name) { $('#vname').textContent = 'no video open'; status('choose a video'); genPoll(); return showPicker(); }
  $('#vname').textContent = cur.name; document.title = cur.name + ' - editor';
  P = await (await fetch('/api/project')).json(); A = await (await fetch('/api/assets')).json(); total = starts(P);
  await document.fonts.load('800 74px Poppins'); await inkIndex(); buildTrack(); buildInsp(); await remix(); reqs(); loop(); genPoll(); status('ready');
})();
