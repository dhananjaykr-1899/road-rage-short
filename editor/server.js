// road-rage-short editor server. Zero dependencies: node editor/server.js  (opens blank; choose a video in the browser)
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const PL = require('../tools/plan.cjs'), ROOT = PL.ROOT, VIDEOS = PL.VIDEOS;
const PORT = process.env.PORT || 5173;
let VROOT = null; // current video folder, chosen in the browser (or passed as argv[2])
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.ttf': 'font/ttf' };
const body = req => new Promise(r => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });
const send = (res, code, obj, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type }); res.end(type === 'application/json' ? JSON.stringify(obj) : obj); };
const safe = n => String(n).replace(/[^\w.\-]+/g, '_').slice(0, 80);
const list = d => { try { return fs.readdirSync(path.join(VROOT, d)).filter(f => !f.startsWith('.') && !/\.v\d+\.|\.txt$|^prompts$/.test(f)).map(f => d + '/' + f); } catch { return []; } };
const exists = p => { try { return fs.existsSync(p); } catch { return false; } };
let ff = null, gen = null;
// kit-scene UI (scene.html): _kits and reference folders sit next to road-rage-short
const KITS = fs.existsSync(path.join(ROOT, '_kits')) ? path.join(ROOT, '_kits') : path.resolve(ROOT, '..', '_kits'), REFS = [path.resolve(ROOT, '..', 'reference'), path.resolve(ROOT, '..', '..', 'reference')].find(d => fs.existsSync(d)) || path.resolve(ROOT, '..', 'reference'), SCENE_DIR = path.join(ROOT, 'scene');
// one scene per video: _kits\_scenes\<name>.html + road-rage-short\scene\<name>.json; the UI picks it with ?s=<name> (default: the newest)
const sname = u => (String(u.searchParams.get('s') || 'highway_gleam').replace(/[^\w\-]/g, '')) || 'highway_gleam';
const sjson = n => path.join(SCENE_DIR, n + '.json');
function scenes() { let fl = []; try { fl = fs.readdirSync(SCENE_DIR).filter(f => f.endsWith('.json')); } catch { }
  return fl.map(f => f.slice(0, -5)).filter(n => exists(path.join(KITS, '_scenes', n + '.html'))).map(n => ({ name: n, mtime: fs.statSync(sjson(n)).mtimeMs })).sort((a, b) => b.mtime - a.mtime); }
let srender = null, sfix = null;
// "Fix with Claude": runs the Claude Code CLI headless over the pending scene notes (cwd = D:\youtube_shorts)
const YT = (() => { try { const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'config.json'), 'utf8')).videosDir; if (v) return path.resolve(v, '..'); } catch { } return path.resolve(ROOT, '..'); })(); // D:\\youtube_shorts: parent of road-rage-video, cwd for the Claude fix run
function fixPrompt(notes) {
  const rel = f => path.relative(YT, f).split(path.sep).join('/');
  const names = [...new Set(notes.map(n => String(n.scene || 'highway_gleam.html').replace(/\.html$/, '')))];
  const scripts = [...new Set(notes.map(n => n.script).filter(Boolean))];
  const list = notes.map(n => `- ${n.id}: frame ${n.frame} (t=${(+n.t).toFixed(3)} s), shot ${n.shot && n.shot.index} camera "${n.shot && n.shot.cam}"
  note: ${JSON.stringify(n.text)}
  scene: ${rel(path.join(KITS, '_scenes', n.scene || 'highway_gleam.html'))}
  our frame: ${rel(path.join(ROOT, 'requests', n.id + '.jpg'))}${n.ref_image ? `\n  reference frame (what it must look like): ${n.ref_image}` : `\n  no reference video: the shot must match its script line (shot note in the json${n.script ? ', and ' + n.script : ''})`}
  note file: ${rel(path.join(ROOT, 'requests', n.id + '.json'))}`).join('\n');
  return `You fix a wordless animated road-rage short built as one deterministic three.js page. The user reviewed it frame by frame in the Scene UI and left notes.

Files you may edit (nothing else; no new files, no .bak copies, never render a video):
${names.map(n => `- ${rel(path.join(KITS, '_scenes', n + '.html'))} and ${rel(sjson(n))}`).join('\n')}${scripts.length ? '\nScript (read only): ' + scripts.join(', ') : ''}
- The scene html: 3D road/cars + a 2D canvas overlay drawn in 1920x1080 frame coordinates (povOv, faceBG/drawFace/faceWheel/faceShot, stalkTop, stalkSide, gaugeOv, drawVeil). Cameras in camShot (car-local metres, +x = driver/left side, +z = forward). Keep window.setTime, window.__scene (defaults/get/apply/snap) and determinism (everything a pure function of t).
- The scene json: the timeline data the UI edits (shots [{dur, cam, ref?:[a,b], note, subj?, rig?:{p,look,push,fov}, adj?:{fov,x,y,z,yaw,pitch,roll}}], speed [[t,m/s]], tracks {car:[[t,dz,laneX]]}, faces [[t,mood]], cues [{car,type,from,to}], sound {master,cues}). Fix timing/position/camera problems here; fix drawing problems in the HTML (and in its DEFAULT_DATA only if the json lacks the field). Keep the JSON valid.

Pending notes:
${list}

For each note: open our frame image and the reference frame image with the Read tool and compare them carefully (or, without a reference, compare our frame with the shot's script line); read the relevant code; make the smallest change that fixes the note so our frame matches the reference style (flat 2D, thick dark outlines, muted dusk colours). Then edit that note's JSON file: set "status" to "done" and add "response": one short sentence saying what you changed. If a note is unclear, set "status" to "question" and put the question in "response". Finish with one line per note.`;
}
const name = () => VROOT && path.basename(VROOT);
function openVideo(n) { const v = PL.resolveVideo(n); const r = PL.ensureVideo(v); VROOT = v; gen = null; return r; }
if (process.env.VIDEO || process.argv[2]) { try { openVideo(process.env.VIDEO || process.argv[2]); } catch (e) { console.log('Could not open video:', e.message); } }

async function askClaude(shot, text, png) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key) return null;
  const system = `You help edit a wordless animated road-rage YouTube Short. You see ONE frame and its shot JSON. The user asks for a change. Reply with JSON only: {"message": "short answer", "patch": {...}, "flow_prompt": "optional prompt to regenerate the image in Google Flow"}.
patch may contain only: dur (seconds), motion {type: none|push|pull|panL|panR|handheld, amt 0-.2}, shake {amp px, decay} or null, flash [{at,len,amp}], sfx [{name,at,gain,dur}] (full replacement list; names: whoosh thump squeal horn airhorn zap pop siren beep click impact riser brake), voice {at,text} or null, note. You cannot draw or edit images; for image problems give flow_prompt (flat 2D, thick outlines, hazy shaded road, same style as before).`;
  const content = [];
  if (png) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: png.replace(/^data:image\/png;base64,/, '') } });
  content.push({ type: 'text', text: `Shot JSON:\n${JSON.stringify(shot)}\n\nRequest: ${text}` });
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5', max_tokens: 1200, system, messages: [{ role: 'user', content }] }) });
  const j = await r.json(); const out = (j.content && j.content[0] && j.content[0].text) || JSON.stringify(j);
  try { return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); } catch { return { message: out }; }
}
function videos() {
  let ds = []; try { ds = fs.readdirSync(VIDEOS, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name); } catch { }
  return ds.sort().reverse().map(n => { const v = path.join(VIDEOS, n); let refs = 0; try { refs = fs.readdirSync(path.join(v, 'references')).filter(f => /^ref_.*\.(png|jpe?g|webp)$/.test(f) && !/\.v\d+\./.test(f)).length; } catch { }
    return { name: n, hasScript: exists(path.join(v, 'script', 'shots.json')) || exists(path.join(v, 'shots.json')), hasProject: exists(path.join(v, 'project', 'project.json')), refs }; });
}
function startGen(args) {
  if (gen && gen.running) return { error: 'generation already running' };
  const p = spawn(process.execPath, ['gen.mjs', '--video', VROOT, ...args], { cwd: path.join(ROOT, 'flow'), stdio: ['pipe', 'pipe', 'pipe'] });
  gen = { running: true, waiting: false, log: [], args, p, code: null };
  const add = d => { for (const l of String(d).split(/\r?\n/)) if (l.trim()) { gen.log.push(l); if (/>> Attach/.test(l)) gen.waiting = true; } if (gen.log.length > 400) gen.log.splice(0, gen.log.length - 400); };
  p.stdout.on('data', add); p.stderr.on('data', add); p.stdin.on('error', () => { });
  p.on('error', e => { add('spawn error: ' + e.message); gen.running = false; });
  p.on('close', c => { gen.running = false; gen.waiting = false; gen.code = c; });
  return { ok: 1 };
}
const chrome = () => fetch('http://127.0.0.1:9222/json/version', { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);

let ink = null;
http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'); const p = decodeURIComponent(u.pathname);
    if (p === '/api/videos') return send(res, 200, { dir: VIDEOS, exists: exists(VIDEOS), videos: videos() });
    if (p === '/api/current') return send(res, 200, { name: name(), dir: VIDEOS });
    if (p === '/api/open' && req.method === 'POST') { try { const r = openVideo(JSON.parse((await body(req)).toString()).name); return send(res, 200, Object.assign({ name: name() }, r)); } catch (e) { return send(res, 400, { error: e.message }); } }
    if (p === '/api/chrome') return send(res, 200, { up: await chrome() });
    // ---- kit-scene UI: data file, per-frame notes for Claude, user-started render
    if (p === '/api/scenes') return send(res, 200, scenes());
    if (p === '/api/scene' && req.method === 'GET') { const SCENE = sjson(sname(u)); return exists(SCENE) ? send(res, 200, JSON.parse(fs.readFileSync(SCENE, 'utf8'))) : send(res, 404, { none: true }); }
    if (p === '/api/scene' && req.method === 'POST') { const SCENE = sjson(sname(u)), b = JSON.parse((await body(req)).toString()); fs.mkdirSync(path.dirname(SCENE), { recursive: true }); fs.writeFileSync(SCENE, JSON.stringify(b, null, 1)); return send(res, 200, { ok: 1, file: SCENE }); }
    if (p === '/api/scene/note' && req.method === 'POST') {
      const b = JSON.parse((await body(req)).toString()), dir = path.join(ROOT, 'requests'); fs.mkdirSync(dir, { recursive: true });
      const n = fs.readdirSync(dir).filter(f => /^scene_\d+\.json$/.test(f)).length + 1, id = 'scene_' + String(n).padStart(3, '0');
      if (b.img) fs.writeFileSync(path.join(dir, id + '.jpg'), Buffer.from(b.img.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
      const rec = { id, scene: sname(u) + '.html', data: sname(u) + '.json', script: b.script || undefined, t: b.t, frame: b.frame, shot: b.shot, text: b.text, ref_time: b.refTime, ref_image: b.refImage, status: 'pending', time: new Date().toISOString() };
      fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(rec, null, 1)); return send(res, 200, rec);
    }
    if (p === '/api/scene/notes') { const dir = path.join(ROOT, 'requests'); let fl = []; try { fl = fs.readdirSync(dir).filter(f => /^scene_\d+\.json$/.test(f)).sort(); } catch { } return send(res, 200, fl.map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))); }
    if (p === '/api/scene/fix' && req.method === 'POST') { // user clicked "Fix with Claude"
      if (sfix && sfix.running) return send(res, 409, { error: 'Claude is already working' });
      const dir = path.join(ROOT, 'requests'); let fl = []; try { fl = fs.readdirSync(dir).filter(f => /^scene_\d+\.json$/.test(f)).sort(); } catch { }
      const b = JSON.parse((await body(req)).toString() || '{}');
      const notes = fl.map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter(n => b.ids ? b.ids.includes(n.id) : n.status === 'pending');
      if (!notes.length) return send(res, 400, { error: 'no pending notes' });
      const bin = process.env.CLAUDE_BIN || 'claude';
      const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Edit,Write,Glob,Grep'];
      if (process.env.CLAUDE_FIX_MODEL) args.push('--model', process.env.CLAUDE_FIX_MODEL);
      const pr = spawn(bin, args, { cwd: YT, shell: process.platform === 'win32', env: process.env });
      sfix = { running: true, log: ['Claude is fixing ' + notes.map(n => n.id).join(', ') + ' …'], code: null, p: pr, ids: notes.map(n => n.id), result: null };
      const add = l => { sfix.log.push(String(l).slice(0, 400)); sfix.log = sfix.log.slice(-80); };
      let buf = '';
      pr.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
        try { const j = JSON.parse(line);
          if (j.type === 'assistant' && j.message) for (const c of j.message.content || []) {
            if (c.type === 'text' && c.text.trim()) add(c.text.trim());
            else if (c.type === 'tool_use') add('→ ' + c.name + ' ' + path.basename(String((c.input && (c.input.file_path || c.input.path || c.input.pattern)) || '')));
          }
          else if (j.type === 'result') { sfix.result = j.result || j.subtype; add('✔ finished' + (j.total_cost_usd ? ` ($${j.total_cost_usd.toFixed(2)})` : '') + (j.is_error ? ' with an error' : '')); }
        } catch { add(line); } } });
      pr.stderr.on('data', d => add(String(d).trim()));
      pr.on('error', e => add('Could not start the Claude CLI (' + bin + '): ' + e.message + '. Install it: npm i -g @anthropic-ai/claude-code, then run "claude" once to sign in.'));
      pr.on('close', c => { sfix.running = false; sfix.code = c; if (c && !sfix.result) add('Claude CLI exited with code ' + c + (process.platform === 'win32' ? ' (if "claude is not recognized": npm i -g @anthropic-ai/claude-code, or set CLAUDE_BIN)' : '')); });
      pr.stdin.on('error', () => { }); pr.stdin.end(fixPrompt(notes));
      return send(res, 200, { ok: 1, ids: sfix.ids });
    }
    if (p === '/api/scene/fix') return send(res, 200, sfix ? { running: sfix.running, code: sfix.code, ids: sfix.ids, log: sfix.log } : { running: false, log: [] });
    if (p === '/api/scene/fix/stop' && req.method === 'POST') { if (sfix && sfix.running) sfix.p.kill(); return send(res, 200, { ok: 1 }); }
    if (p === '/api/scene/render' && req.method === 'POST') { // only on the user's click in the UI
      if (srender && srender.running) return send(res, 409, { error: 'already rendering' });
      const pr = spawn(process.execPath, ['render_gleam.mjs'], { cwd: path.join(ROOT, 'scene-render'), env: Object.assign({}, process.env, { DATA: sjson(sname(u)), SCENE: sname(u), KITS }) });
      srender = { running: true, log: [], code: null, p: pr }; const add = d => { for (const l of String(d).split(/\r?\n/)) if (l.trim() && !/lampScan/.test(l)) srender.log.push(l.slice(0, 200)); srender.log = srender.log.slice(-30); };
      pr.stdout.on('data', add); pr.stderr.on('data', add); pr.on('error', e => add('error: ' + e.message)); pr.on('close', c => { srender.running = false; srender.code = c; }); return send(res, 200, { ok: 1 });
    }
    if (p === '/api/scene/render') return send(res, 200, srender ? { running: srender.running, code: srender.code, log: srender.log } : { running: false, log: [] });
    if (p === '/api/scene/render/stop' && req.method === 'POST') { if (srender && srender.running) srender.p.kill(); return send(res, 200, { ok: 1 }); }
    if (p.startsWith('/api/') && !VROOT) return send(res, 409, { none: true, error: 'no video open' });
    if (p === '/api/project' && req.method === 'GET') return send(res, 200, JSON.parse(fs.readFileSync(path.join(VROOT, 'project', 'project.json'), 'utf8')));
    if (p === '/api/project' && req.method === 'POST') { fs.writeFileSync(path.join(VROOT, 'project', 'project.json'), (await body(req)).toString()); return send(res, 200, { ok: 1 }); }
    if (p === '/api/assets') return send(res, 200, { images: list('references'), sfx: list('assets/sfx'), voice: list('assets/voice') });
    if (p === '/api/upload' && req.method === 'POST') {
      const kind = { image: 'references', sfx: 'assets/sfx', voice: 'assets/voice' }[u.searchParams.get('kind')]; if (!kind) return send(res, 400, { error: 'kind' });
      const rel = kind + '/' + safe(u.searchParams.get('name') || 'file'); fs.writeFileSync(path.join(VROOT, rel), await body(req)); return send(res, 200, { path: rel });
    }
    if (p === '/api/audio' && req.method === 'POST') { fs.writeFileSync(path.join(VROOT, 'project', 'mix.wav'), await body(req)); return send(res, 200, { ok: 1 }); }
    if (p === '/api/ask' && req.method === 'POST') {
      const b = JSON.parse((await body(req)).toString()); const n = fs.readdirSync(path.join(VROOT, 'requests')).filter(f => f.endsWith('.json')).length + 1;
      const id = 'req_' + String(n).padStart(3, '0'); const rec = { id, shotId: b.shot.id, t: b.t, text: b.text, shot: b.shot, status: 'pending', response: null, time: new Date().toISOString() };
      if (b.png) fs.writeFileSync(path.join(VROOT, 'requests', id + '.png'), Buffer.from(b.png.replace(/^data:image\/png;base64,/, ''), 'base64'));
      try { const r = await askClaude(b.shot, b.text, b.png); if (r) { rec.response = r; rec.status = 'answered'; } } catch (e) { rec.error = String(e); }
      fs.writeFileSync(path.join(VROOT, 'requests', id + '.json'), JSON.stringify(rec, null, 1)); return send(res, 200, rec);
    }
    if (p === '/api/requests') return send(res, 200, list('requests').filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(VROOT, f), 'utf8'))));
    // Flow image generation (uses the Chrome started by flow\start-chrome.bat)
    if (p === '/api/gen/start' && req.method === 'POST') { const b = JSON.parse((await body(req)).toString()); const a = (b.args || []).map(String); return send(res, 200, startGen(a)); }
    if (p === '/api/gen/status') return send(res, 200, gen ? { running: gen.running, waiting: gen.waiting, code: gen.code, args: gen.args, log: gen.log.slice(-40) } : { running: false, log: [] });
    if (p === '/api/gen/continue' && req.method === 'POST') { if (gen && gen.running) { gen.waiting = false; gen.p.stdin.write('\n'); } return send(res, 200, { ok: 1 }); }
    if (p === '/api/gen/stop' && req.method === 'POST') { if (gen && gen.running) gen.p.kill(); return send(res, 200, { ok: 1 }); }
    // inkbeat 3D frames (Remotion project in <video>/inkbeat): board = start/middle/end per shot, all = every frame
    if (p === '/api/ink/start' && req.method === 'POST') {
      if (ink && ink.running) return send(res, 409, { error: 'already rendering' });
      const b = JSON.parse((await body(req)).toString()), args = (b.args || ['board']).map(String); let pr;
      if (b.engine === 'blender') { // Blender EEVEE on the NVIDIA GPU: <video>/blender/rr.py -> <video>/bframes
        const exe = process.env.BLENDER || 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';
        if (!exists(path.join(VROOT, 'blender', 'rr.py'))) return send(res, 404, { error: 'no blender/rr.py in this video' });
        pr = spawn(exe, ['-b', '--factory-startup', '-P', path.join(VROOT, 'blender', 'rr.py'), '--', ...args], { cwd: VROOT });
      } else {
        const dir = path.join(VROOT, 'inkbeat'); if (!exists(path.join(dir, 'tools', 'frames.mjs'))) return send(res, 404, { error: 'no inkbeat project in this video' });
        pr = spawn(process.execPath, ['tools/frames.mjs', ...args], { cwd: dir });
      }
      ink = { running: true, args, log: [], code: null }; const add = d => { for (const l of String(d).split(/\r?\n/)) if (l.trim() && !/THREE\.|Tab \d/.test(l) && (!/^(Fra:|\d\d:\d\d\.\d+ )/.test(l))) ink.log.push(l.slice(0, 200)); ink.log = ink.log.slice(-60); };
      pr.stdout.on('data', add); pr.stderr.on('data', add); pr.on('close', c => { ink.running = false; ink.code = c; }); ink.p = pr; return send(res, 200, { ok: 1 });
    }
    if (p === '/api/ink/status') return send(res, 200, ink ? { running: ink.running, args: ink.args, code: ink.code, log: ink.log.slice(-20) } : { running: false, log: [] });
    if (p === '/api/ink/stop' && req.method === 'POST') { if (ink && ink.running) ink.p.kill(); return send(res, 200, { ok: 1 }); }
    if (p === '/api/render/start' && req.method === 'POST') {
      const b = JSON.parse((await body(req)).toString()); const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const out = path.join('renders', `${name()}_${stamp}.mp4`);
      ff = spawn(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(b.fps), '-vcodec', 'png', '-i', '-', '-i', path.join(VROOT, 'project', 'mix.wav'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-af', 'loudnorm=I=-14:TP=-1.5', '-c:a', 'aac', '-b:a', '192k', '-shortest', path.join(VROOT, out)], { stdio: ['pipe', 'inherit', 'pipe'] });
      ff.err = ''; ff.stderr.on('data', d => ff.err += d); ff.out = out; ff.failed = null;
      ff.on('error', e => { ff.failed = 'ffmpeg not found. Install it (winget install ffmpeg) or set FFMPEG=path. ' + e.message; });
      ff.stdin.on('error', () => { });
      return send(res, 200, { out });
    }
    if (p === '/api/render/frame' && req.method === 'POST') {
      const buf = await body(req); if (!ff || ff.failed) return send(res, 500, { error: (ff && ff.failed) || 'no render' });
      return ff.stdin.write(buf, () => send(res, 200, { ok: 1 }));
    }
    if (p === '/api/render/finish' && req.method === 'POST') {
      if (!ff || ff.failed) return send(res, 500, { error: (ff && ff.failed) || 'no render' });
      ff.on('close', code => { const o = ff.out, e = ff.err; ff = null; send(res, code ? 500 : 200, { file: o, code, error: e }); }); return ff.stdin.end();
    }
    // static: video files from the open video folder (shared fonts from ROOT), UI from editor/public
    let file;
    if (p.startsWith('/kits/') || p.startsWith('/ref/') || p.startsWith('/scene-requests/') || p.startsWith('/sfx/') || p.startsWith('/voice/')) { // scene page + GLBs, reference frames, note images, sound + voice files
      const RQ = path.join(ROOT, 'requests'), SF = path.join(ROOT, 'assets', 'sfx'), VO = path.join(ROOT, 'assets', 'voice');
      const f = path.normalize(p.startsWith('/kits/') ? path.join(KITS, p.slice(6)) : p.startsWith('/ref/') ? path.join(REFS, p.slice(5)) : p.startsWith('/sfx/') ? path.join(SF, p.slice(5)) : p.startsWith('/voice/') ? path.join(VO, p.slice(7)) : path.join(RQ, p.slice(16)));
      if (!(f.startsWith(KITS) || f.startsWith(REFS) || f.startsWith(RQ) || f.startsWith(SF) || f.startsWith(VO)) || !exists(f) || fs.statSync(f).isDirectory()) return send(res, 404, 'not found', 'text/plain');
      const ext = path.extname(f).toLowerCase(); res.writeHead(200, { 'Content-Type': MIME[ext] || (ext === '.glb' ? 'model/gltf-binary' : 'application/octet-stream'), 'Cache-Control': 'no-cache' }); return fs.createReadStream(f).pipe(res);
    }
    if (/^\/(assets|references|renders|requests|inkframes|bframes)\//.test(p)) { file = VROOT ? path.join(VROOT, p) : ''; if (/^\/assets\//.test(p) && !exists(file)) file = path.join(ROOT, p); }
    else file = path.join(__dirname, 'public', p === '/' ? 'index.html' : p);
    if (file && !exists(file) && /\.png$/i.test(file)) { const alt = ['.webp', '.jpg', '.jpeg'].map(e => file.replace(/\.png$/i, e)).find(exists); if (alt) file = alt; } // Flow saves webp/jpg
    if (!file || !(file.startsWith(ROOT) || (VROOT && file.startsWith(VROOT)))) return send(res, 403, 'no', 'text/plain');
    if (!exists(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(file).pipe(res);
  } catch (e) { send(res, 500, { error: String(e) }); }
}).listen(PORT, () => { console.log(`Videos folder: ${VIDEOS}`); console.log(`Editor: http://localhost:${PORT}   (Claude live chat: ${process.env.ANTHROPIC_API_KEY ? 'ON' : 'off - requests are queued for chat'})`); });
