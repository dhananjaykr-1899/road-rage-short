// Renders the night-highway road-rage scene to an MP4, frame by frame.
// Output: 9:16 canvas with the scene as a centered 16:9 window and black bars.
// Needs: Node 18+, Google Chrome, ffmpeg in PATH, and `npm install` (playwright-core) in this folder.
//
// Usage:  node render.mjs            (80 s, 1080x1920, 30 fps)
// Env:    SECS=16  FPS=30  OUT_W=1080 (use 1440 for 1440x2560)  CAM=auto|chase|driver|side|front|top
//         KITS=D:/youtube_shorts/_kits   OUT=<file.mp4>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const KITS = path.resolve(process.env.KITS || 'D:/youtube_shorts/_kits');
const FPS = +(process.env.FPS || 30);
const STRETCH = +(process.env.STRETCH || 1);
const SECS = 2 * STRETCH;  // 20 reference frames x 0.1 s x STRETCH
const CAM = process.env.CAM || 'auto';
const OUT_W = +(process.env.OUT_W || 1080);
const even = n => Math.round(n / 2) * 2;
const OUT_H = even(OUT_W * 16 / 9), WIN_H = even(OUT_W * 9 / 16), PAD_Y = (OUT_H - WIN_H) / 2;
const VW = OUT_W > 1080 ? 2560 : 1920, VH = VW * 9 / 16; // browser viewport (scene is drawn at this size, then scaled)
const outDir = path.resolve(here, '..', 'renders');
fs.mkdirSync(outDir, {recursive: true});
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const OUT = path.resolve(process.env.OUT || path.join(outDir, `highway_first20_${stamp}.mp4`));
const TMP = OUT.replace(/\.mp4$/, '.part.mp4');

if (!fs.existsSync(path.join(KITS, '_scenes', 'highway_first20.html'))) { console.error('Not found: ' + path.join(KITS, '_scenes', 'highway_first20.html')); process.exit(1); }
if (spawnSync('ffmpeg', ['-version']).error) { console.error('ffmpeg not found in PATH. Install it: winget install ffmpeg'); process.exit(1); }

// tiny static server for the kits folder (the page loads .glb files over http)
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json'};
const server = http.createServer((req, res) => {
  const p = path.normalize(path.join(KITS, decodeURIComponent(req.url.split('?')[0])));
  if (!p.startsWith(KITS) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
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
await page.goto(`http://127.0.0.1:${port}/_scenes/highway_first20.html?capture=1&stretch=${STRETCH}`);
console.log('Loading models (first load takes a minute)...');
await page.waitForFunction(() => window.__ready === true, null, {timeout: 300000});

const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-vf', `scale=${OUT_W}:${WIN_H}:flags=lanczos,pad=${OUT_W}:${OUT_H}:0:${PAD_Y}:black,format=yuv420p`,
  '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', TMP], {stdio: ['pipe', 'inherit', 'inherit']});
const done = new Promise(r => ff.on('close', r));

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
if (code !== 0) { console.error('ffmpeg failed, code ' + code); process.exit(1); }
fs.renameSync(TMP, OUT);
console.log('Done: ' + OUT);
