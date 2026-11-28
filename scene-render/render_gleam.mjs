// Renders a kit road scene (_kits/_scenes/<SCENE>.html + road-rage-short/scene/<SCENE>.json) to an MP4, frame by frame.
// Output: 9:16 canvas with the scene as a centered 16:9 window and black bars.
// Needs: Node 18+, Google Chrome, ffmpeg in PATH, and `npm install` (playwright-core) in this folder.
//
// Usage:  node render_gleam.mjs              (SCENE=highway_gleam)
//         render_gleam.bat high_beam_patrol_karma   (any scene name; the Scene UI's Render button passes it)
// Env:    SECS=<override, default = scene LOOP (10)>  FPS=30  OUT_W=1080 (use 1440 for 1440x2560)
//         KITS=D:/youtube_shorts/_kits   OUT=<file.mp4>   NO_AUDIO=1 (silent)   LUFS=-12
// Sound: the scene mixes D.sound (sfx from road-rage-short/assets/sfx) offline; ffmpeg muxes it, loudnorm to LUFS / TP -1.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const KITS = path.resolve(process.env.KITS || (fs.existsSync(path.join(here, '..', '_kits')) ? path.join(here, '..', '_kits') : 'D:/youtube_shorts/_kits')); // repo copy first
const FPS = +(process.env.FPS || 30);
const OUT_W = +(process.env.OUT_W || 1080);
const even = n => Math.round(n / 2) * 2;
const OUT_H = even(OUT_W * 16 / 9), WIN_H = even(OUT_W * 9 / 16), PAD_Y = (OUT_H - WIN_H) / 2;
const VW = OUT_W > 1080 ? 2560 : 1920, VH = VW * 9 / 16; // browser viewport (scene is drawn at this size, then scaled)
const outDir = path.resolve(here, '..', 'renders');
const SCENE = String(process.env.SCENE || 'highway_gleam').replace(/[^\w\-]/g, '');
const DATA = path.resolve(process.env.DATA || path.join(here, '..', 'scene', SCENE + '.json')); // edited in the scene UI (start-scene-ui.bat)
fs.mkdirSync(outDir, {recursive: true});
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
let vidDir = null; try { const v = JSON.parse(fs.readFileSync(DATA, 'utf8')).video; let vids = path.resolve(here, '..', '..', 'road-rage-video'); try { vids = path.resolve(JSON.parse(fs.readFileSync(path.join(here, '..', 'tools', 'config.json'), 'utf8')).videosDir || vids); } catch { } const d = v && path.join(vids, v, 'renders'); if (d && fs.existsSync(d)) vidDir = d; } catch { } // the video's own renders folder when the data names it
const OUT = path.resolve(process.env.OUT || path.join(vidDir || outDir, `${SCENE}_${stamp}.mp4`));
const TMP = OUT.replace(/\.mp4$/, '.part.mp4'), WAV = OUT.replace(/\.mp4$/, '.part.wav');
const SFX = path.resolve(process.env.SFX || path.join(here, '..', 'assets', 'sfx')), VOICE = path.resolve(path.join(SFX, '..', 'voice')), LUFS = +(process.env.LUFS || -12);

if (!fs.existsSync(path.join(KITS, '_scenes', SCENE + '.html'))) { console.error('Not found: ' + path.join(KITS, '_scenes', SCENE + '.html')); process.exit(1); }
if (spawnSync('ffmpeg', ['-version']).error) { console.error('ffmpeg not found in PATH. Install it: winget install ffmpeg'); process.exit(1); }

// tiny static server for the kits folder (the page loads .glb files over http)
const MIME = {'.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json'};
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]), isSfx = u.startsWith('/__sfx/'), isVo = u.startsWith('/__voice/');
  const p = path.normalize(isSfx ? path.join(SFX, u.slice(7)) : isVo ? path.join(VOICE, u.slice(9)) : path.join(KITS, u));
  if (!(p.startsWith(KITS) || (isSfx && p.startsWith(SFX)) || (isVo && p.startsWith(VOICE))) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream'});
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-unsafe-swiftshader']
});
const page = await browser.newPage({viewport: {width: VW, height: VH}, deviceScaleFactor: 1});
page.on('pageerror', e => console.error('PAGE ERROR:', e.message));
page.on('console', m => { if (m.type() === 'error') console.error('console:', m.text()); });
await page.goto(`http://127.0.0.1:${port}/_scenes/${SCENE}.html?capture=1`);
console.log('Loading models (first load takes a minute)...');
await page.waitForFunction(() => window.__ready === true, null, {timeout: 300000});
if (fs.existsSync(DATA)) { const loop = await page.evaluate(d => window.__scene.apply(d), JSON.parse(fs.readFileSync(DATA, 'utf8'))); console.log('Scene data: ' + DATA + '  (' + loop + ' s)'); }
else console.log('No scene data file, using the scene defaults: ' + DATA);

let audio = false;
if (!process.env.NO_AUDIO) {
  try { const m = await page.evaluate(() => window.__scene.mixWav('/__sfx/')); fs.writeFileSync(WAV, Buffer.from(m.wav, 'base64')); audio = true;
    console.log('Sound mixed' + (m.warn && m.warn.length ? ' (skipped: ' + m.warn.join('; ') + ')' : '')); }
  catch (e) { console.error('Sound mix failed, rendering silent: ' + e.message); }
}
// two-pass loudnorm: measure the mix, then apply a linear gain to hit LUFS exactly (single pass drifts on short clips)
let LN = `loudnorm=I=${LUFS}:TP=-1:LRA=11`;
if (audio) { const r = spawnSync('ffmpeg', ['-hide_banner', '-i', WAV, '-af', LN + ':print_format=json', '-f', 'null', '-'], {encoding: 'utf8'});
  const j = (r.stderr || '').match(/\{[\s\S]*?\}/g); try { const m = JSON.parse(j[j.length - 1]);
    LN += `:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`; console.log('Loudness: ' + m.input_i + ' LUFS -> ' + LUFS); } catch { } }
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  ...(audio ? ['-i', WAV] : []),
  '-vf', `scale=${OUT_W}:${WIN_H}:flags=lanczos,pad=${OUT_W}:${OUT_H}:0:${PAD_Y}:black,format=yuv420p`,
  '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
  ...(audio ? ['-af', LN, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest'] : []),
  '-movflags', '+faststart', TMP], {stdio: ['pipe', 'inherit', 'inherit']});
const done = new Promise(r => ff.on('close', r));

const SECS = +(process.env.SECS || await page.evaluate(() => window.__LOOP || 10));
const N = Math.round(SECS * FPS);
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  await page.evaluate(t => window.setTime(t), i / FPS);
  const jpg = await page.screenshot({type: 'jpeg', quality: 92});
  if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % 30 === 0) console.log(`frame ${i}/${N}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
ff.stdin.end();
const code = await done;
await browser.close(); server.close();
try { if (audio) fs.unlinkSync(WAV); } catch { }
if (code !== 0) { console.error('ffmpeg failed, code ' + code); process.exit(1); }
fs.renameSync(TMP, OUT);
console.log('Done: ' + OUT);
