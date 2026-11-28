// Flow image generator for road-rage-short. Reuses the inkflow approach: signed-in Chrome on port 9222 + injected flow-helper.js.
//   gen.bat                   -> all missing assets from prompts.json
//   gen.bat char_calm road_*  -> redo these (old file kept as name.v1.png ...)
//   gen.bat --shot 12         -> make an image for shot 12 from its flow_prompt in project/project.json and set it as the shot image
//   add --note "text"         -> appended to the prompt
import fs from 'fs'; import path from 'path'; import readline from 'readline';
import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const PLAN_ = createRequire(import.meta.url)('../tools/plan.cjs');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8'));
const PR = JSON.parse(fs.readFileSync(path.join(HERE, 'prompts.json'), 'utf8'));
let OUT = path.resolve(HERE, cfg.outDir), PROJ = path.resolve(HERE, '../project/project.json');
const sleep = ms => new Promise(r => setTimeout(r, ms)); const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);
const ask = q => new Promise(r => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, a => { rl.close(); r(a); }); });
const extOf = t => ({ 'image/jpeg': 'jpg', 'image/webp': 'webp' })[t] || 'png';

async function pw() {
  try { return (await import('playwright-core')).chromium; } catch { }
  const fb = process.env.PLAYWRIGHT_FALLBACK || 'D:/youtube/Ink_curious/inkflow/inkflow/node_modules/playwright-core/index.mjs';
  try { return (await import(pathToFileURL(fb).href)).chromium; } catch { throw new Error('playwright-core missing: run install.bat in this folder.'); }
}
async function connect() {
  const chromium = await pw(); let browser;
  try { browser = await chromium.connectOverCDP(cfg.cdpUrl); } catch (e) { throw new Error(`Can't reach Chrome at ${cfg.cdpUrl}. Run start-chrome.bat, sign in, open your Flow project (image mode, 16:9, 1 output). ${e.message}`); }
  const page = browser.contexts().flatMap(c => c.pages()).find(p => /flow\.google\.com|labs\.google\/.*flow/i.test(p.url()));
  if (!page) throw new Error('No Google Flow tab found. Open your Flow project in that Chrome first.');
  try { const s = await page.context().newCDPSession(page); await s.send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch { }
  const helper = fs.readFileSync(path.join(HERE, 'flow-helper.js'), 'utf8');
  return { browser, page, inject: () => page.evaluate(helper) };
}
async function front(page) { let h = false; try { h = await page.evaluate(() => document.visibilityState !== 'visible'); } catch { } if (h) await page.bringToFront(); }
async function submitAndWait(flow, prompt) {
  const page = flow.page, sel = cfg.selectors; await front(page);
  await page.evaluate(s => window.__inkflow.snapshot(s), sel);
  const box = page.locator(sel.promptInput).first();
  try { await box.waitFor({ state: 'visible', timeout: 15000 }); } catch { return { ok: false, error: 'Prompt box not visible (is the Flow project open?)' }; }
  await box.click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await page.keyboard.insertText(prompt); await sleep(800);
  const btn = page.locator(sel.submitButton).first();
  try { await btn.waitFor({ state: 'visible', timeout: 10000 }); } catch { return { ok: false, error: 'Generate button not visible.' }; }
  for (let i = 0; i < 50 && !(await btn.isEnabled().catch(() => false)); i++) await sleep(200);
  if (!(await btn.isEnabled().catch(() => false))) return { ok: false, error: 'Generate button stayed disabled.' };
  await btn.click();
  return await page.evaluate(a => window.__inkflow.wait(a), { timeoutMs: cfg.timeoutSec * 1000, selectors: sel, expectCount: 1 });
}
async function download(flow, src) {
  if (src.startsWith('data:')) { const m = src.match(/^data:([^;,]+)[^,]*,(.*)$/); return { type: m[1], b64: m[2] }; }
  try { return await flow.page.evaluate(s => window.__inkflow.fetchB64(s), src); }
  catch (e) { if (src.startsWith('blob:')) throw e; const r = await flow.page.context().request.get(src, { headers: { referer: flow.page.url() } }); return { type: (r.headers()['content-type'] || 'image/png').split(';')[0], b64: (await r.body()).toString('base64') }; }
}
async function make(flow, prompt, base) {
  for (let a = 0; a <= cfg.retries; a++) {
    log(`generating ${base}${a ? ' (retry)' : ''}`); await flow.inject();
    const res = await submitAndWait(flow, prompt);
    if (res.ok) {
      await flow.page.evaluate(x => window.__inkflow.markSeen && window.__inkflow.markSeen(x), res.srcs).catch(() => { });
      const img = await download(flow, res.srcs[0]); const f = path.join(OUT, `${base}.${extOf(img.type)}`);
      const buf = Buffer.from(img.b64, 'base64'), dup = fs.readdirSync(OUT).find(x => /\.(png|jpe?g|webp)$/.test(x) && fs.statSync(path.join(OUT, x)).size === buf.length && fs.readFileSync(path.join(OUT, x)).equals(buf));
      if (dup) { log(`${base}: Flow returned an old image (same as ${dup}); retrying`); await sleep(3000); continue; }
      if (fs.existsSync(f)) { let v = 1; while (fs.existsSync(path.join(OUT, `${base}.v${v}.${extOf(img.type)}`))) v++; fs.renameSync(f, path.join(OUT, `${base}.v${v}.${extOf(img.type)}`)); }
      fs.writeFileSync(f, buf); fs.writeFileSync(path.join(OUT, 'prompts', base + '.txt'), prompt + '\n'); log('saved', path.basename(f));
      try { await flow.page.evaluate(a => window.__inkflow.settle(a), { selectors: cfg.selectors, quietMs: cfg.settleSec * 1000, maxMs: cfg.settleMaxSec * 1000 }); } catch { }
      return path.basename(f);
    }
    log(base + ': ' + res.error); await sleep(3000);
  }
  return null;
}

const args = process.argv.slice(2); let note = ''; const names = []; let shot = null, video = null, nopause = false;
for (let i = 0; i < args.length; i++) { if (args[i] === '--note') note = ' ' + args[++i]; else if (args[i] === '--shot') shot = +args[++i]; else if (args[i] === '--video') video = args[++i]; else if (args[i] === '--no-pause') nopause = true; else names.push(args[i]); }
let VD = null, SHOTS = null, PLAN = null; // video mode
if (video) { VD = PLAN_.resolveVideo(video); OUT = path.join(VD, 'references'); PROJ = path.join(VD, 'project', 'project.json'); SHOTS = PLAN_.loadShots(VD); PLAN = PLAN_.plan(PR, VD, SHOTS); }
fs.mkdirSync(path.join(OUT, 'prompts'), { recursive: true });
const flow = await connect();
if (shot) {
  const P = JSON.parse(fs.readFileSync(PROJ, 'utf8')), s = P.shots.find(x => x.id === shot); if (!s) throw new Error('no shot ' + shot);
  let pr;
  if (s.flow_prompt) pr = `${PR.style} ${s.flow_prompt}`;
  else if (VD) pr = PLAN_.promptFor(PR, VD, SHOTS.find(x => x.id === shot), 1, 1);
  else throw new Error(`Shot ${shot} has no flow_prompt (set it in the editor or via Ask Claude).`);
  const f = await make(flow, pr + note, `shot${String(shot).padStart(2, '0')}_${Date.now()}`);
  if (f) { s.image = (VD ? 'references/' : 'assets/images/') + f; fs.writeFileSync(PROJ, JSON.stringify(P, null, 1)); log('shot image set. Reload the editor page.'); }
} else if (VD) {
  const charFile = fs.readdirSync(OUT).find(f => f.startsWith('_character.') && !/\.v\d+\./.test(f));
  if (!charFile && !nopause) {
    const f = await make(flow, `${PR.style} ${PLAN_.promptFor(PR, VD, { shot: 'FACE_CU', action: 'neutral portrait', mood: 'calm' }, 1, 1)}`.replace(' Same character as the attached reference.', ''), '_character');
    if (!f) throw new Error('character reference failed');
    await ask(`\n>> Attach references/${f} as the character reference in Flow, then press Enter to continue... `);
  }
  // names = reference numbers (seconds) or names to redo, e.g. gen.bat --video X 5 6 ref_shot12
  const want = names.map(n => /^\d+$/.test(n) ? 'ref_' + String(n).padStart(3, '0') : n);
  let done = 0;
  for (const j of PLAN.jobs) {
    const has = fs.readdirSync(OUT).some(f => f.startsWith(j.name + '.') && !/\.v\d+\./.test(f));
    if (want.length ? !want.includes(j.name) : has) continue;
    if (!(await make(flow, j.prompt + note, j.name))) { log('stopped on failure; re-run to resume'); break; } done++;
  }
  log(`${done} reference image(s) generated into ${OUT}`);
} else {
  const re = names.map(n => new RegExp('^' + n.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'));
  for (const a of PR.assets) {
    const has = fs.readdirSync(OUT).some(f => f.startsWith(a.name + '.') && !/\.v\d+\./.test(f));
    const wanted = names.length ? re.some(r => r.test(a.name)) : !has; if (!wanted) continue;
    const f = await make(flow, `${PR.style} ${a.prompt}${note}`, a.name); if (!f) { log('stopped on failure'); break; }
    if (a.pauseAfter && !names.length) await ask(`\n>> Attach ${f} as the reference image in Flow (character reference), then press Enter to continue... `);
  }
}
log('done'); process.exit(0);
