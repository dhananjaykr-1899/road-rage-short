// Shared planning logic: video folder resolution, 1-reference-per-second plan, prompts, project.json builder.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const pad = (n, w = 3) => String(n).padStart(w, '0');

const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')); } catch { return {}; } })();
const VIDEOS = process.env.VIDEOS_DIR || cfg.videosDir || path.join(ROOT, 'videos');
function resolveVideo(a) {
  if (!a) throw new Error('video folder required, e.g. 18112026_tailgater');
  for (const c of [path.join(VIDEOS, a), path.resolve(a), path.join(ROOT, a)]) if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c;
  throw new Error('video folder not found: ' + a + ' (looked in ' + VIDEOS + ')');
}
function loadShots(v) {
  for (const f of ['script/shots.json', 'shots.json']) {
    const p = path.join(v, f); if (!fs.existsSync(p)) continue;
    let d = JSON.parse(fs.readFileSync(p, 'utf8')); if (!Array.isArray(d)) d = d.shots;
    let t = 0; d.forEach((s, i) => { if (s.id == null) s.id = i + 1; if (s.start == null) s.start = t; t = s.start + s.dur; }); return d;
  }
  throw new Error('no script/shots.json (or shots.json) in ' + v);
}
const readJson = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const isFace = (PR, s) => /^FACE/i.test(s.shot) || /\{expr\}/.test(typeTemplate(PR, s));
function typeTemplate(PR, s) {
  const T = PR.shot_types, k = String(s.shot || '').toUpperCase();
  return T[k] || T[Object.keys(T).find(x => x.endsWith('*') && k.startsWith(x.slice(0, -1)))] || T['*'];
}
function character(v, PR) {
  const f = path.join(v, 'character.txt'); if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  return PR.assets.find(a => a.name === 'char_calm').prompt;
}
function promptFor(PR, v, s, moment, count) {
  const face = isFace(PR, s), mood = (s.voice && face) ? 'open_mouth' : (s.mood || 'calm');
  const expr = PR.moods[mood] || PR.moods.calm;
  let p = typeTemplate(PR, s).replace('{expr}', expr).replace('{action}', s.action || '');
  const chr = face ? ' Character: ' + character(v, PR).replace(/ calm[^.]*expression[^.]*\./i, '.') + ' Same character as the attached reference.' : '';
  const mom = count > 1 ? ` This is moment ${moment} of ${count} of the same shot: show a slightly different instant of the action.` : '';
  return `${PR.style} ${p} Scene: ${s.action}.${chr}${mom}`.replace(/\s+/g, ' ').trim();
}
// 1 reference per second of video. Second k (t=k..k+1) shows the shot active at k+0.5. Shots shorter than 1s with no owned second get an extra reference.
function plan(PR, v, shots) {
  const end = shots[shots.length - 1].start + shots[shots.length - 1].dur, N = Math.max(1, Math.round(end));
  const owner = [], owned = {};
  for (let k = 0; k < N; k++) { const t = k + 0.5; let s = shots[shots.length - 1]; for (const x of shots) if (x.start <= t && t < x.start + x.dur) { s = x; break; } owner[k] = s; (owned[s.id] = owned[s.id] || []).push(k); }
  const jobs = [], shotRef = {}, shotRefs = {};
  for (let k = 0; k < N; k++) { const s = owner[k], list = owned[s.id]; jobs.push({ name: 'ref_' + pad(k + 1), second: k + 1, shotId: s.id, prompt: promptFor(PR, v, s, list.indexOf(k) + 1, list.length) }); }
  for (const s of shots) {
    const c = s.start + s.dur / 2, list = owned[s.id] || [];
    if (list.length) { const k = list.reduce((a, b) => Math.abs(b + .5 - c) < Math.abs(a + .5 - c) ? b : a); shotRef[s.id] = 'ref_' + pad(k + 1); shotRefs[s.id] = list.map(x => 'ref_' + pad(x + 1)); }
    else { const n = 'ref_shot' + pad(s.id, 2); jobs.push({ name: n, second: null, shotId: s.id, prompt: promptFor(PR, v, s, 1, 1) }); shotRef[s.id] = n; shotRefs[s.id] = [n]; }
  }
  return { total: N, end, jobs, shotRef, shotRefs };
}
const SFX = { // script sfx name -> editor sfx list (engine/road live in the bed curve)
  'horn tap': [['horn', 0, .5, .25]], 'horn': [['horn', 0, .5, .6]], 'horn blast': [['horn', 0, .6, .9]], 'air horn': [['airhorn', 0, .6, .8]],
  'tire squeal': [['squeal', 0, .5, .6]], 'squeal': [['squeal', 0, .5, .6]], 'whoosh': [['whoosh', -.1, .5, .35]], 'click': [['click', 0, .6]],
  'tick': [['click', 0, .5]], 'tick-tock': [['click', 0, .5], ['click', .5, .4]], 'flash zap': [['zap', 0, .6]], 'zap': [['zap', 0, .6]],
  'thud': [['thump', 0, .7]], 'impact thud': [['impact', 0, .8]], 'hit': [['impact', 0, .8]], 'stinger': [['impact', 0, .8]],
  'brake hit': [['brake', 0, .6, .5], ['thump', 0, .6]], 'riser': [['riser', 0, .6, 1.2]], 'low riser': [['riser', 0, .6, 1.5]],
  'pop': [['pop', .1, .6]], 'pop pop': [['pop', .1, .6], ['pop', .5, .6]], 'siren swell': [['siren', 0, .5, 1.6]], 'siren': [['siren', 0, .5, 1.6]], 'beep': [['beep', 0, .5]],
};
const SHAKE = /thud|hit|impact|stinger|brake|squeal|splat|splash|crunch|seatbelt/i;
// Underscore-style names from wordless-road-shorts-script (e.g. horn_short_x2, mud_splat_big). Bed sounds (engine_*, music_*, truck_rumble) return [].
const RULES = [
  [/^(engine|music|truck_rumble|road)/, []],
  [/^horn_long/, [['horn', 0, .55, 1.1]]], [/^horn_short/, [['horn', 0, .5, .22]]], [/^horn/, [['horn', 0, .5, .6]]],
  [/^air_horn/, [['airhorn', 0, .7, .4]]], [/^air_brake/, [['brake', .1, .5, 1]]],
  [/^riser_hit/, [['riser', 0, .5, .5], ['impact', .5, .7]]], [/^riser_peak/, [['riser', 0, .6, 1.4], ['impact', 1.4, .5]]],
  [/^riser_slow/, [['riser', 0, .45, 2]]], [/^riser/, [['riser', 0, .55, .9]]],
  [/^exhaust_cough/, [['pop', .2, .35, .3]]], [/^exhaust/, [['pop', .1, .7]]],
  [/^tire_squeal_long/, [['squeal', 0, .6, 1.8]]], [/^tire_squeal_short/, [['squeal', 0, .5, .45]]], [/^tire_squeal_hard/, [['squeal', 0, .7, .7], ['brake', 0, .5, .7]]], [/squeal/, [['squeal', 0, .55, 1]]],
  [/^brake/, [['brake', 0, .6, .6], ['squeal', 0, .4, .5]]],
  [/^whoosh_big/, [['whoosh', -.1, .75, .8]]], [/^whoosh_tail/, [['whoosh', -.05, .35, .5]]], [/^whoosh/, [['whoosh', -.1, .45, .4]]],
  [/tick/, [['click', 0, .5], ['click', .4, .5], ['click', .8, .5], ['click', 1.2, .5]]],
  [/^stalk_click|^click|seatbelt/, [['click', 0, .7]]],
  [/^impact|thud/, [['thump', 0, .8]]], [/^gravel/, [['brake', .6, .6, 1], ['thump', 1.6, .6]]], [/^hay/, [['pop', .05, .6, .35]]],
  [/^splash/, [['impact', 0, .8], ['brake', .05, .7, 1.4], ['whoosh', 0, .6, 1]]],
  [/^mud_splat_big/, [['impact', 0, .9], ['pop', .02, .8, .3]]], [/^mud_splat/, [['pop', 0, .7, .3], ['thump', 0, .5]]],
  [/^wiper_squeak_fast/, [['squeal', .1, .2, .15], ['squeal', .4, .2, .15], ['squeal', .7, .2, .15]]], [/^wiper/, [['squeal', .3, .2, .5], ['squeal', 1.2, .2, .5]]],
  [/sting/, [['impact', 0, .6], ['riser', .2, .3, .8]]],
];
function sfxFor(n) {
  const raw = String(n).toLowerCase(); if (SFX[raw]) return SFX[raw];
  const m = raw.match(/_x(\d)$/), times = m ? +m[1] : 1, k = raw.replace(/_x\d$/, '');
  const r = RULES.find(([re]) => re.test(k)); if (!r) return SFX[k.replace(/_/g, ' ')] || [];
  const out = []; for (let i = 0; i < times; i++) for (const e of r[1]) out.push([e[0], e[1] + i * .32, e[2], e[3]]); return out;
}
function buildProject(v, shots, pl, base) {
  const meta = readJson(path.join(v, 'script', 'meta.json'), {});
  const out = {
    meta: Object.assign({ title: ['TITLE LINE 1', 'TITLE LINE 2'], caption: 'Caption', fps: 30, w: 1080, h: 1920, windowH: 608 }, meta),
    bed: base.bed, shots: shots.map(s => {
      const sfx = [], names = s.sfx || [];
      for (const n of names) for (const [name, at, gain, dur] of sfxFor(n)) sfx.push(Object.assign({ name, at, gain }, dur ? { dur } : {}));
      if (!sfx.some(e => e.name === 'whoosh') && s.id !== 1) sfx.unshift({ name: 'whoosh', at: -.1, gain: .5, dur: .35 });
      const ins = /^INSERT/i.test(s.shot), flash = names.some(n => /flash/i.test(n)) ? [{ at: 0, len: .35, amp: .9 }] : [];
      return {
        id: s.id, shot: s.shot, dur: s.dur, action: s.action, mood: s.mood || 'calm', image: 'references/' + pl.shotRef[s.id] + '.png', refs: pl.shotRefs[s.id].map(r => 'references/' + r + '.png'),
        motion: /PASS/i.test(s.shot) ? { type: 'none', amt: 0 } : { type: 'push', amt: ins ? .03 : .05 },
        shake: names.some(n => SHAKE.test(n)) ? { amp: 10, decay: 6 } : null, flash, sfx,
        voice: s.voice ? { at: +((s.voice.at ?? s.voice.t) - s.start).toFixed(2), text: s.voice.text ?? s.voice.line, file: null } : null, note: '', flow_prompt: '',
      };
    })
  };
  return out;
}
// Create the folder structure and project.json (from script/shots.json) for a video. Existing edits are kept unless force.
function ensureVideo(v, force) {
  for (const d of ['references', 'project', 'renders', 'requests', 'assets/sfx', 'assets/voice']) fs.mkdirSync(path.join(v, d), { recursive: true });
  const PR = readJson(path.join(ROOT, 'flow', 'prompts.json')), shots = loadShots(v), pl = plan(PR, v, shots), out = path.join(v, 'project', 'project.json');
  let created = false;
  if (force || !fs.existsSync(out)) {
    const base = readJson(path.join(ROOT, 'tools', 'default-bed.json'), { bed: { engine: { gain: .18, curve: [[0, 48], [60, 50]] }, road: { gain: .12 } } });
    fs.writeFileSync(out, JSON.stringify(buildProject(v, shots, pl, base), null, 1)); created = true;
  }
  return { shots: shots.length, seconds: pl.total, jobs: pl.jobs.length, created, out };
}
module.exports = { VIDEOS, ensureVideo, ROOT, resolveVideo, loadShots, plan, promptFor, buildProject, readJson };
