// Synthesized SFX library + project mixer. Used for preview AND export, so what you hear is what renders.
const SR = 44100;
function noise(n, seed = 1) { const a = new Float32Array(n); let s = (seed * 2654435761) >>> 0; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 2147483648 - 1; } return a; }
function lp(x, c) { const a = Math.exp(-2 * Math.PI * c / SR), y = new Float32Array(x.length); let s = 0; for (let i = 0; i < x.length; i++) { s = (1 - a) * x[i] + a * s; y[i] = s; } return y; }
const N = d => Math.max(1, Math.floor(d * SR));
const env = (i, n, a, r) => Math.min(1, i / (a * SR + 1), (n - i) / (r * SR + 1));
const sq = x => Math.sin(x) >= 0 ? 1 : -1;
const GEN = {
  whoosh: d => { const n = N(d), x = noise(n, 3), a = lp(x, 1800), b = lp(x, 200), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (a[i] - b[i]) * Math.pow(Math.sin(Math.PI * i / n), 2) * 2.2; return y; },
  thump: d => { const n = N(d), y = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (70 + 80 * Math.exp(-t * 30)) / SR; y[i] = Math.sin(ph) * Math.exp(-t * 10); } return y; },
  squealOld: d => { const n = N(d), y = new Float32Array(n), r = noise(n, 5); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (1700 + 400 * Math.sin(t * 9)) / SR; y[i] = (sq(ph) * .25 + r[i] * .1) * env(i, n, .05, .2); } return lp(y, 5000); },
  hornOld: (d, f = 420) => { const n = N(d), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; y[i] = (sq(2 * Math.PI * f * t) + sq(2 * Math.PI * f * 1.26 * t)) * .14 * env(i, n, .02, .1); } return y; },
  airhornOld: d => GEN.hornOld(d, 170),
  // real-ish car horn: two detuned saws a major third apart, band-limited, slight wobble
  horn: (d, f = 410) => { const n = N(d), y = new Float32Array(n); let p1 = 0, p2 = 0; for (let i = 0; i < n; i++) { const t = i / SR, w = 1 + .004 * Math.sin(t * 31);
    p1 = (p1 + f * w / SR) % 1; p2 = (p2 + f * 1.25 * w / SR) % 1; y[i] = ((p1 * 2 - 1) + (p2 * 2 - 1)) * .22 * env(i, n, .015, .05); } const a = lp(y, 2600), b = lp(y, 300); for (let i = 0; i < n; i++) a[i] -= b[i] * .7; return a; },
  airhorn: d => { const n = N(d), y = new Float32Array(n); let p1 = 0, p2 = 0, p3 = 0; for (let i = 0; i < n; i++) { p1 = (p1 + 196 / SR) % 1; p2 = (p2 + 247 / SR) % 1; p3 = (p3 + 294 / SR) % 1;
    y[i] = ((p1 * 2 - 1) + (p2 * 2 - 1) + (p3 * 2 - 1) * .7) * .2 * env(i, n, .04, .12); } return lp(y, 1800); },
  // tire squeal: resonant narrow-band noise with a wobbling centre around 1.3-1.9 kHz
  squeal: d => { const n = N(d), x = noise(n, 5), y = new Float32Array(n); let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const t = i / SR, f = 1450 + 300 * Math.sin(t * 7.3) + 120 * Math.sin(t * 23), w = 2 * Math.PI * f / SR, q = .995, a1 = 2 * q * Math.cos(w), a2 = -q * q;
    const v = x[i] * .05 + a1 * y1 + a2 * y2; y2 = y1; y1 = v; y[i] = v * env(i, n, .04, .25); } let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) y[i] = y[i] / (pk || 1) * .55; return y; },
  // exhaust backfire crack
  crack: d => { const n = N(d), x = noise(n, 31), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; y[i] = x[i] * Math.exp(-t * 60) * 1.4 + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 18) * .9; } return lp(y, 3500); },
  // mud: wet splash (noise bursts + low gurgle) and splat (slap)
  splash: d => { const n = N(d), x = noise(n, 41), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, e = Math.exp(-t * 3.2) * Math.min(1, t * 40); y[i] = x[i] * e * (.6 + .4 * Math.sin(t * 90)) + Math.sin(2 * Math.PI * (90 + 40 * Math.sin(t * 25)) * t) * e * .5; } const a = lp(y, 3000), b = lp(y, 120); for (let i = 0; i < n; i++) a[i] = (a[i] - b[i] * .5) * 1.4; return a; },
  splat: d => { const n = N(d), x = noise(n, 43), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; y[i] = x[i] * Math.exp(-t * 28) * 1.3 + Math.sin(2 * Math.PI * 140 * t * (1 - t)) * Math.exp(-t * 14) * .8; } return lp(y, 2400); },
  // indicator relay tick-tock, wiper rubber squeak, gravel crunch
  tick: d => { const n = N(d), y = new Float32Array(n), x = noise(n, 47); for (let i = 0; i < n; i++) { const t = i / SR, ph = t % .4, k = ph < .2 ? ph : ph - .2, f = ph < .2 ? 2200 : 1700; y[i] = (Math.sin(2 * Math.PI * f * k) * .5 + x[i] * .4) * Math.exp(-k * 160); } return y; },
  wiper: d => { const n = N(d), y = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR, u = (t % .55) / .55, f = 700 + 500 * Math.sin(u * Math.PI); ph += 2 * Math.PI * f / SR; y[i] = Math.sin(ph) * Math.sin(Math.sin(ph * .5)) * .18 * Math.pow(Math.sin(u * Math.PI), 2); } return lp(y, 3000); },
  gravel: d => { const n = N(d), x = noise(n, 53), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, g = (Math.sin(t * 173) * Math.sin(t * 61)) > .2 ? 1 : .25; y[i] = x[i] * g * env(i, n, .05, .4) * .8; } const a = lp(y, 2500), b = lp(y, 300); for (let i = 0; i < n; i++) a[i] -= b[i] * .6; return a; },
  // supercar rev burst (V10-ish): fast pitch rise and fall
  rev: d => { const n = N(d), y = engineSig(n, i => { const u = i / n; return 2500 + 5500 * Math.sin(Math.min(1, u * 1.4) * Math.PI * .5) * (u < .75 ? 1 : 1 - (u - .75) * 3); }, 5, 61); for (let i = 0; i < n; i++) y[i] *= env(i, n, .05, .2) * .9; return y; },
  sting: d => { const n = N(d), y = new Float32Array(n); [[0, 523.3], [.11, 659.3], [.22, 784], [.33, 1046.5]].forEach(([at, f], k) => { const i0 = Math.floor(at * SR); for (let i = i0; i < n; i++) { const t = (i - i0) / SR; y[i] += (Math.sin(2 * Math.PI * f * t) + .4 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * (k === 3 ? 2.2 : 7)) * .28; } }); return y; },
  zap: d => { const n = N(d), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; y[i] = Math.sin(2 * Math.PI * (2500 - 6000 * t) * t) * Math.exp(-t * 14) * .5; } return y; },
  pop: d => { const n = N(d), x = lp(noise(n, 7), 900); for (let i = 0; i < n; i++) x[i] *= Math.exp(-i / SR * 25) * 1.6; return x; },
  siren: d => { const n = N(d), y = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (900 + 350 * Math.sin(t * 7)) / SR; y[i] = Math.sin(ph) * .22 * Math.sin(Math.PI * i / n); } return y; },
  beep: d => { const n = N(d), y = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; y[i] = Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 25) * .3; } return y; },
  click: d => { const n = N(d), x = lp(noise(n, 9), 3500); for (let i = 0; i < n; i++) x[i] *= Math.exp(-i / SR * 120) * 2; return x; },
  impact: d => { const n = N(d), t = GEN.thump(d), r = lp(noise(n, 11), 600); for (let i = 0; i < n; i++) t[i] = t[i] * 1.2 + r[i] * Math.exp(-i / SR * 8) * 1.5; return t; },
  riser: d => { const n = N(d), y = new Float32Array(n), r = lp(noise(n, 13), 2500); let ph = 0; for (let i = 0; i < n; i++) { const u = i / n; ph += 2 * Math.PI * (200 + 1600 * u * u) / SR; y[i] = (Math.sin(ph) * .25 + r[i] * .6) * u * u; } return y; },
  brake: d => { const n = N(d), x = noise(n, 15), a = lp(x, 4000), b = lp(x, 800), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (a[i] - b[i]) * 1.5 * env(i, n, .03, .3); return y; },
};
const SFX_DEFAULT_DUR = { crack: .3, splash: 1.6, splat: .45, tick: 1.6, wiper: 1.1, gravel: 1.4, rev: 1.4, sting: 1.8, whoosh: .45, thump: .35, squeal: 1, horn: .7, airhorn: 1.2, zap: .25, pop: .2, siren: 2, beep: .12, click: .06, impact: .7, riser: 1.5, brake: .8 };
const SFX_NAMES = Object.keys(GEN);
const _gc = {};
function synth(name, dur) { dur = dur || SFX_DEFAULT_DUR[name] || .5; const k = name + '|' + dur; return _gc[k] || (_gc[k] = GEN[name](dur)); }

// engine: firing pulses at rpm/60 * fires-per-rev through a body resonance, plus intake noise. rpmAt(i) -> rpm
function engineSig(n, rpmAt, firesPerRev, seed) {
  const y = new Float32Array(n), x = noise(n, seed); let ph = 0, lpS = 0, hpS = 0;
  for (let i = 0; i < n; i++) { const f = rpmAt(i) / 60 * firesPerRev; ph += f / SR; const fr = ph % 1, pulse = Math.exp(-fr * 9) - .25 + x[i] * .08;
    lpS += (pulse - lpS) * Math.min(1, 2 * Math.PI * (f * 3.2) / SR); hpS += (lpS - hpS) * .02; y[i] = (lpS - hpS) * .8; }
  return y;
}
const kfa = (k, t, d = 0) => { if (k == null) return d; if (!Array.isArray(k)) return k; if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const a = k[i - 1], b = k[i], u = (t - a[0]) / (b[0] - a[0] || 1); return a[1] + (b[1] - a[1]) * u; } return k[k.length - 1][1]; };
function bedEngine(out, spec, fires, seed) { const n = out.length, sig = engineSig(n, i => kfa(spec.rpm, i / SR, 2200), fires, seed); for (let i = 0; i < n; i++) out[i] += sig[i] * kfa(spec.gain, i / SR, 0); }
function bedRoad(out, spec) { const n = out.length, x = noise(n, 21), a = lp(x, 260), h = lp(x, 5000), h2 = lp(x, 1200); for (let i = 0; i < n; i++) { const g = kfa(spec.gain, i / SR, 0); out[i] += (a[i] * 1.6 + (h[i] - h2[i]) * .35) * g; } }
// music: 140 BPM D-minor drive. sections [[t0, t1, level, mode]] mode: 'full' | 'pulse'; hits [t]
function bedMusic(out, spec) {
  const n = out.length, bpm = spec.bpm || 140, s16 = 60 / bpm / 4, buf = new Float32Array(n);
  const secAt = t => (spec.sections || []).find(([a, b]) => t >= a && t < b);
  const notes = [73.42, 73.42, 87.31, 73.42, 65.41, 65.41, 55, 61.74];
  const addAt = (i0, len, fn) => { for (let k = 0; k < len; k++) { const j = i0 + k; if (j >= 0 && j < n) buf[j] += fn(k / SR, k); } };
  const hatN = noise(Math.floor(.05 * SR), 71), snN = noise(Math.floor(.25 * SR), 73);
  for (let st = 0; st * s16 < n / SR; st++) { const t = st * s16, sec = secAt(t); if (!sec) continue; const lv = sec[2], mode = sec[3] || 'full', i0 = Math.floor(t * SR), b16 = st % 16;
    if (mode === 'full' && (b16 === 0 || b16 === 8 || b16 === 10)) addAt(i0, Math.floor(.3 * SR), u => Math.sin(2 * Math.PI * (45 + 90 * Math.exp(-u * 30)) * u) * Math.exp(-u * 9) * .95 * lv);
    if (mode === 'full' && (b16 === 4 || b16 === 12)) addAt(i0, snN.length, (u, k) => (snN[k] * .55 + Math.sin(2 * Math.PI * 190 * u) * .3) * Math.exp(-u * 18) * lv);
    if (mode === 'full' && st % 2 === 0) addAt(i0, hatN.length - 1, (u, k) => (hatN[k + 1] - hatN[k]) * Math.exp(-u * 90) * .22 * lv);
    if (st % 2 === 0) { const f = notes[Math.floor(st / 8) % notes.length]; addAt(i0, Math.floor(s16 * 2 * SR * .9), u => { const p = (f * u) % 1; return ((p * 2 - 1) * .35 + Math.sin(2 * Math.PI * f * u) * .8) * Math.exp(-u * 6) * .55 * lv * (mode === 'pulse' ? .55 : 1); }); }
    if (mode === 'full' && (b16 === 6 || b16 === 14)) { const ch = [293.7, 349.2, 440]; addAt(i0, Math.floor(.12 * SR), u => ch.reduce((a, f) => a + Math.sign(Math.sin(2 * Math.PI * f * u)), 0) * .045 * Math.exp(-u * 20) * lv); }
  }
  const f = lp(buf, 6000);
  for (const h of spec.hits || []) { const i0 = Math.floor(h * SR); for (let k = 0; k < .9 * SR; k++) { const j = i0 + k; if (j < n) { const u = k / SR; f[j] += Math.sin(2 * Math.PI * (40 + 60 * Math.exp(-u * 20)) * u) * 1.1 * Math.exp(-u * 4); } } }
  for (let i = 0; i < n; i++) out[i] += f[i] * (spec.gain ?? .5);
}

function starts(P) { let t = 0; P.shots.forEach(s => { s.start = t; t += s.dur; }); return t; }

// files: {path: Float32Array mono 44.1k} for uploaded sfx / recorded voice
function mixProject(P, files) {
  const total = starts(P), n = Math.ceil(total * SR), out = new Float32Array(n);
  const add = (x, at, g) => { const i0 = Math.round(at * SR); for (let i = 0; i < x.length; i++) { const j = i0 + i; if (j >= 0 && j < n) out[j] += x[i] * g; } };
  const b = P.bed || {};
  if (b.engine) {
    const c = b.engine.curve, g = b.engine.gain, f0 = t => { for (let i = 1; i < c.length; i++) if (t <= c[i][0]) { const u = (t - c[i - 1][0]) / (c[i][0] - c[i - 1][0] || 1); return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * u; } return c[c.length - 1][1]; };
    let ph = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * f0(i / SR) / SR; let s = 0; for (const k of [1, 2, 3, 4, 6]) s += Math.sin(ph * k) / k; out[i] += s * g; }
  }
  if (b.road && !Array.isArray(b.road.gain)) { const r = lp(noise(n, 21), 400); for (let i = 0; i < n; i++) out[i] += r[i] * .5 * b.road.gain * 2; } else if (b.road) bedRoad(out, b.road);
  if (b.car) bedEngine(out, b.car, 2, 81); if (b.villain) bedEngine(out, b.villain, 5, 83); if (b.truck) bedEngine(out, b.truck, 3, 85); if (b.music) bedMusic(out, b.music);
  for (const s of P.shots) {
    for (const e of s.sfx || []) {
      const x = e.name.startsWith('file:') ? files[e.name.slice(5)] : synth(e.name, e.dur); if (!x) continue;
      add(e.dur && e.name.startsWith('file:') ? x.subarray(0, Math.floor(e.dur * SR)) : x, s.start + e.at, e.gain ?? 1);
    }
    if (s.voice && s.voice.file && files[s.voice.file]) add(files[s.voice.file], s.start + (s.voice.at || 0), 1.2);
  }
  let pk = 0; for (let i = 0; i < n; i++) { out[i] = Math.tanh(out[i] * 1.1); pk = Math.max(pk, Math.abs(out[i])); }
  if (pk > 0) for (let i = 0; i < n; i++) out[i] = out[i] / pk * .93;
  return out;
}
function wavBlob(f32) {
  const n = f32.length, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, SR, true); b.setUint32(28, SR * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f32[i])) * 32767, true);
  return new Blob([b], { type: 'audio/wav' });
}
