// Flat outlined 2D layers + shot compositor for road-rage-short. Draws into a 1080x608 "window" space.
// A shot's look comes from shot.stage = {kind, view (3D, see stage3d.js), ...params}. Params may be keyframed: [[t, v], ...] (t = seconds into the shot).
(() => {
  const WW = 1080, WH = 608, INK = '#101015', LW = 5;
  const K = (k, t, d) => (window.Stage3D ? Stage3D.kf(k, t, d) : (Array.isArray(k) && Array.isArray(k[0]) ? k[0][1] : (k ?? d)));
  const PAL = { skin: '#b67b52', skinSh: '#9a623e', hair: '#141218', jacket: '#2f6e6a', jacketSh: '#245955', tee: '#f2efe8', belt: '#22232c', dash: '#2a2d39', dashHi: '#363a48', pillar: '#30323f', roof: '#26283a', sleeve: '#2f6e6a', mud: '#6a4626', mudDk: '#4e331b', gold: '#e2b23c' };
  function sh(c, fill, lw = LW, stroke = INK) { if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); } }
  function poly(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); }
  function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, Math.PI * 2); }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  const hash = (i, s = 1) => { let x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  function glowDot(c, x, y, r, col, a = 1) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; }
  function bokehBg(c, t, o = {}) { // night window: dark gradient + drifting lamp bokeh
    const g = c.createLinearGradient(0, 0, 0, WH); g.addColorStop(0, o.top || '#1b1d38'); g.addColorStop(1, o.bot || '#3b3150'); c.fillStyle = g; c.fillRect(0, 0, WW, WH);
    for (let i = 0; i < 14; i++) { const x = ((hash(i) * WW + t * (o.speed || 260) * (0.6 + hash(i, 2))) % (WW + 200)) - 100, y = 120 + hash(i, 3) * 260; glowDot(c, x, y, 30 + hash(i, 4) * 40, 'rgba(255,190,110,.75)', .8); }
  }
  function draw3d(c, img, x = 0, y = 0, w = WW, h = WH, flip = false) { if (!img) return; c.save(); if (flip) { c.translate(x + w, y); c.scale(-1, 1); c.drawImage(img, 0, 0, w, h); } else c.drawImage(img, x, y, w, h); c.restore(); }

  // ---------- POV cockpit ----------
  function dash(c, t, o = {}) {
    const turn = K(o.wheel, t, 0), grip = o.hands !== false;
    // roof + pillars
    poly(c, [[0, 0], [WW, 0], [WW, 34], [0, 52]]); sh(c, PAL.roof);
    poly(c, [[250, -10], [345, -10], [150, 430], [55, 430]]); sh(c, PAL.pillar);
    poly(c, [[1010, -10], [1090, -10], [1090, 430], [1062, 430]]); sh(c, PAL.pillar);
    // left side mirror (blue tint), shows two lights if o.mirrorLights
    c.save(); ell(c, 120, 362, 98, 60, -.08); sh(c, '#3a5f9a'); c.clip(); const ml = K(o.mirrorLights, t, 0);
    if (ml > 0) { glowDot(c, 95, 360, 30 + ml * 50, 'rgba(240,245,255,1)', ml); glowDot(c, 150, 358, 30 + ml * 50, 'rgba(240,245,255,1)', ml); }
    c.fillStyle = 'rgba(255,255,255,.12)'; poly(c, [[40, 330], [120, 310], [70, 400]]); c.fill(); c.restore(); ell(c, 120, 362, 98, 60, -.08); sh(c, null, 7);
    // rear-view mirror
    rr(c, 760, 18, 250, 70, 22); sh(c, '#1e2029', 6); c.save(); rr(c, 772, 28, 226, 50, 16); c.clip(); c.fillStyle = '#2a2f4a'; c.fillRect(772, 28, 226, 50); const rl = K(o.rearLights, t, 0);
    if (rl > 0) { glowDot(c, 860, 52, 18 + rl * 50, 'rgba(255,255,255,1)', rl); glowDot(c, 915, 52, 18 + rl * 50, 'rgba(255,255,255,1)', rl); } c.restore();
    // dashboard
    c.beginPath(); c.moveTo(-10, 448); c.bezierCurveTo(250, 405, 830, 405, 1090, 440); c.lineTo(1090, 620); c.lineTo(-10, 620); c.closePath(); sh(c, PAL.dash);
    c.beginPath(); c.moveTo(-10, 448); c.bezierCurveTo(250, 405, 830, 405, 1090, 440); c.lineWidth = 10; c.strokeStyle = PAL.dashHi; c.stroke();
    for (const vx of [880, 960]) { rr(c, vx, 500, 62, 40, 8); sh(c, '#1d1f28', 4); for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(vx + 6, 500 + i * 10); c.lineTo(vx + 56, 500 + i * 10); c.lineWidth = 2; c.strokeStyle = '#3a3e4c'; c.stroke(); } }
    // cluster hood + gauges glow
    c.beginPath(); c.ellipse(540, 520, 190, 85, 0, Math.PI, 0); sh(c, '#22252f');
    for (const [gx, r] of [[460, 44], [540, 54], [620, 44]]) { c.beginPath(); c.arc(gx, 528, r, Math.PI * 1.05, Math.PI * 1.95); c.lineWidth = 5; c.strokeStyle = '#5fe0d8'; c.shadowColor = '#5fe0d8'; c.shadowBlur = 14; c.stroke(); c.shadowBlur = 0; }
    // steering wheel
    c.save(); c.translate(540, 760); c.rotate(turn);
    c.beginPath(); c.arc(0, 0, 330, 0, Math.PI * 2); c.arc(0, 0, 292, 0, Math.PI * 2, true); sh(c, '#1b1c23', 5);
    poly(c, [[-292, 10], [-120, -10], [120, -10], [292, 10], [120, 60], [-120, 60]]); sh(c, '#1b1c23', 5);
    c.beginPath(); c.arc(0, 30, 90, 0, Math.PI * 2); sh(c, '#24262f', 5);
    if (grip) for (const s of [-1, 1]) { // hands at ~10 and 2 o'clock
      const a = -Math.PI / 2 + s * .95, hx = Math.cos(a) * 311, hy = Math.sin(a) * 311;
      c.save(); c.translate(hx, hy); c.rotate(a + Math.PI / 2);
      poly(c, [[-40 * s, 30], [10 * s, 40], [60 * s, 230], [-70 * s, 260]]); sh(c, PAL.sleeve); // sleeve toward bottom
      c.beginPath(); c.ellipse(0, 0, 54, 44, 0, 0, Math.PI * 2); sh(c, PAL.skin);
      for (let f = 0; f < 4; f++) { c.beginPath(); c.moveTo(-34 + f * 22, -26); c.lineTo(-34 + f * 22, -8); c.lineWidth = 3; c.strokeStyle = '#7d4d2e'; c.stroke(); }
      c.restore();
    }
    c.restore();
  }
  function windshieldMud(c, t, o) { // blob flying in then splatting; wiper smear grin
    const w0 = o.wiper, wiped = w0 && (t - w0.at) / (w0.dur || 1.4) > .45;
    const b = o.blob; if (b && !wiped) { const u = (t - b.at) / (b.fly || .35);
      if (u > 0 && u < 1) { const s = 20 + u * u * 260, x = 620 - u * 120, y = 250 - u * 30; c.save(); c.translate(x, y); blobPath(c, s, 7); sh(c, PAL.mud, 6); c.restore(); }
      else if (u >= 1) { c.save(); c.translate(500, 220); splatPath(c, 210, 9); sh(c, PAL.mud, 6); c.globalAlpha = .35; splatPath(c, 120, 5); c.fillStyle = PAL.mudDk; c.fill(); c.restore();
        for (let i = 0; i < 6; i++) { const dx = 380 + hash(i, 9) * 260, len = Math.min(1, (t - b.at - (b.fly || .35)) * .5) * (60 + hash(i, 5) * 120); rr(c, dx, 300, 14, len, 7); sh(c, PAL.mud, 3); } } }
    const w = o.wiper; if (w) { const u = Math.max(0, Math.min(1, (t - w.at) / (w.dur || 1.4))), ang = -2.6 + Math.sin(u * Math.PI) * 2.2;
      if (u > .3) { c.save(); c.globalAlpha = Math.min(1, (u - .3) * 3); c.lineCap = 'round'; c.strokeStyle = PAL.mud; c.lineWidth = 42; c.beginPath(); c.arc(540, 150, 230, .35, Math.PI - .35); c.stroke();
        c.lineWidth = 6; c.strokeStyle = INK; c.beginPath(); c.arc(540, 150, 254, .4, Math.PI - .4); c.stroke(); c.beginPath(); c.arc(540, 150, 206, .45, Math.PI - .45); c.stroke();
        for (const ex of [420, 660]) { ell(c, ex, 170, 26, 40); sh(c, PAL.mud, 5); } c.restore(); }
      c.save(); c.translate(560, 470); c.rotate(ang); rr(c, -6, -420, 12, 420, 6); sh(c, '#15151a', 3); rr(c, -10, -430, 20, 200, 6); sh(c, '#22222a', 3); c.restore(); }
  }
  function blobPath(c, r, n) { c.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, rr2 = r * (0.8 + .25 * Math.sin(a * n)); i ? c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2) : c.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } c.closePath(); }
  function splatPath(c, r, n) { // soft lumpy splat: smooth outline with a few rounded lobes
    c.beginPath(); const N = 64; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; let k = .82 + .06 * Math.sin(a * 3 + n) + .05 * Math.sin(a * 5 + n * 2);
      for (let j = 0; j < 6; j++) { const la = j / 6 * Math.PI * 2 + hash(j, n) * .8, d = Math.atan2(Math.sin(a - la), Math.cos(a - la)); k += (.18 + hash(j, n + 3) * .22) * Math.exp(-d * d * 60); }
      const x = Math.cos(a) * r * k, y = Math.sin(a) * r * k * .82; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); }

  // ---------- mirrors ----------
  function mirrorRear(c, t, img, o) {
    c.fillStyle = PAL.roof; c.fillRect(0, 0, WW, WH); draw3d(c, img, 0, 260, WW, 348); c.fillStyle = 'rgba(10,10,25,.55)'; c.fillRect(0, 260, WW, 348); // windshield below
    poly(c, [[0, 0], [WW, 0], [WW, 270], [0, 290]]); sh(c, '#2c2e40', 0);
    rr(c, 505, -20, 70, 130, 14); sh(c, '#1d1f27');
    rr(c, 130, 95, 820, 380, 70); sh(c, '#1a1c24', 8); c.save(); rr(c, 158, 120, 764, 330, 52); c.clip(); draw3d(c, img, 158 - 40, 120 - 30, 844, 390, true);
    c.fillStyle = 'rgba(255,255,255,.06)'; poly(c, [[600, 120], [760, 120], [520, 450], [360, 450]]); c.fill(); c.restore(); rr(c, 158, 120, 764, 330, 52); sh(c, null, 5);
  }
  function mirrorSide(c, t, img, o) {
    draw3d(c, img, 0, 0, WW, WH); c.fillStyle = 'rgba(12,14,30,.45)'; c.fillRect(0, 0, WW, WH); // window glass
    poly(c, [[0, 470], [380, 440], [WW, 520], [WW, WH], [0, WH]]); sh(c, '#272a36'); // door top
    poly(c, [[0, 0], [170, 0], [60, WH], [0, WH]]); sh(c, PAL.pillar);
    for (const [x, y, h] of [[42, 210, 190], [96, 300, 150]]) { rr(c, x, y, 24, h, 12); c.shadowColor = '#ffd23a'; c.shadowBlur = 30; sh(c, '#ffd23a', 4); c.shadowBlur = 0; }
    c.save(); c.translate(K(o.mx, t, 0), 0);
    ell(c, 640, 300, 330, 225, -.05); sh(c, '#22252f', 8); poly(c, [[330, 380], [420, 470], [300, 520]]); sh(c, '#22252f', 5);
    c.save(); ell(c, 640, 300, 298, 196, -.05); c.clip(); draw3d(c, img, 330, 100, 620, 400, true); c.fillStyle = 'rgba(120,160,255,.08)'; c.fillRect(300, 80, 700, 460); c.restore(); ell(c, 640, 300, 298, 196, -.05); sh(c, null, 5);
    c.restore();
  }

  // ---------- character ----------
  const MOODS = { // brows: [inner y, outer y] offsets; eye: openness 0..1, pupil size; mouth key
    calm: { b: [0, 0], lid: .45, pup: 1, m: 'smile' }, worried: { b: [-14, 8], lid: 0, pup: .9, m: 'o', sweat: 1 }, angry: { b: [16, -10], lid: .25, pup: .9, m: 'frown' },
    smug: { b: [-4, 6], lid: .55, pup: 1, m: 'smirk' }, shock: { b: [-26, -22], lid: 0, pup: .45, m: 'line' }, open: { b: [-26, -20], lid: 0, pup: .55, m: 'shout' },
    laugh: { b: [-12, -6], lid: .2, pup: 1, m: 'laugh', squint: 1 }, squint: { b: [10, 0], lid: .7, pup: .9, m: 'grit' }, delight: { b: [-20, -14], lid: 0, pup: .7, m: 'shoutSmile' },
  };
  function character(c, t, o) {
    let mood = o.mood; if (o.moods) for (const [mt, mm] of o.moods) if (t >= mt) mood = mm;
    const md0 = MOODS[mood] || MOODS.calm, md = o.mouthKey ? Object.assign({}, md0, { m: o.mouthKey }) : md0, k = o.scale || 1, hx = 540 + K(o.x, t, 0), hy = (o.y ?? 330) + K(o.dy, t, 0), lean = K(o.lean, t, 0);
    const look = K(o.look, t, [0, 0]), mo = K(o.mouth, t, 1), shake = o.laughShake ? Math.sin(t * 38) * 4 : 0;
    c.save(); c.translate(hx, hy + shake); c.rotate(lean); c.scale(k, k);
    // torso
    c.beginPath(); c.moveTo(-330, 420); c.bezierCurveTo(-320, 230, -170, 175, 0, 175); c.bezierCurveTo(170, 175, 320, 230, 330, 420); c.closePath(); sh(c, PAL.jacket);
    poly(c, [[-70, 178], [70, 178], [0, 300]]); sh(c, PAL.tee, 4);
    poly(c, [[-115, 175], [-60, 168], [0, 300], [-30, 330]]); sh(c, PAL.jacketSh, 4); poly(c, [[115, 175], [60, 168], [0, 300], [30, 330]]); sh(c, PAL.jacketSh, 4);
    poly(c, [[120, 180], [175, 196], [-60, 430], [-120, 430]]); sh(c, PAL.belt, 4);
    c.beginPath(); c.moveTo(-48, 120); c.lineTo(-52, 185); c.quadraticCurveTo(0, 215, 52, 185); c.lineTo(48, 120); sh(c, PAL.skinSh, 4);
    // hair back (curly cloud)
    c.fillStyle = PAL.hair; c.strokeStyle = INK; c.lineWidth = 5;
    const curls = []; for (let i = 0; i < 22; i++) { const a = Math.PI * (0.92 + i / 21 * 1.16) + Math.PI * .04, r = 168 + (i % 2) * 14; curls.push([Math.cos(a) * r, -30 + Math.sin(a) * r * 1.02]); }
    for (let i = 0; i < 6; i++) curls.push([-170 + i * 4, 40 + i * 22], [170 - i * 4, 40 + i * 22]);
    c.beginPath(); for (const [x, y] of curls) { c.moveTo(x + 52, y); c.arc(x, y, 52, 0, Math.PI * 2); } c.stroke(); c.fill();
    // ears + studs
    for (const s of [-1, 1]) { ell(c, s * 128, 18, 26, 36); sh(c, PAL.skin, 4); ell(c, s * 130, 44, 7, 7); sh(c, PAL.gold, 2.5); }
    // face
    c.beginPath(); c.moveTo(-128, -40); c.bezierCurveTo(-134, 90, -70, 150, 0, 152); c.bezierCurveTo(70, 150, 134, 90, 128, -40); c.bezierCurveTo(118, -150, -118, -150, -128, -40); sh(c, PAL.skin);
    if (o.mudShadow) { c.save(); c.clip(); c.globalAlpha = .35 * K(o.mudShadow, t, 1); c.fillStyle = '#3a2412'; splatPath(c, 120, 4); c.translate(30, 10); c.fill(); c.restore(); }
    // fringe
    c.beginPath(); for (let i = 0; i < 7; i++) { const x = -120 + i * 40, y = -112 + Math.abs(i - 3) * 10; c.moveTo(x + 34, y); c.arc(x, y, 34, 0, Math.PI * 2); } c.fillStyle = PAL.hair; c.fill(); c.stroke();
    c.beginPath(); for (let i = 0; i < 7; i++) { const x = -120 + i * 40, y = -112 + Math.abs(i - 3) * 10; c.moveTo(x + 32, y); c.arc(x, y, 32, 0, Math.PI * 2); } c.fill();
    // eyes
    const blink = o.noBlink ? 0 : (((t + (o.blinkOff || 0)) % 3.1) < .09 ? 1 : 0);
    for (const s of [-1, 1]) {
      const ex = s * 52, ey = -8, rx = 30 * (md.pup < .6 ? 1.2 : 1), ry = 34 * (md.pup < .6 ? 1.2 : 1) * (md.squint ? .35 : 1);
      ell(c, ex, ey, rx, ry); sh(c, '#fff', 4); c.save(); ell(c, ex, ey, rx, ry); c.clip();
      const px = ex + look[0] * 12, py = ey + look[1] * 10; ell(c, px, py, 17 * md.pup, 19 * md.pup); c.fillStyle = '#5a3418'; c.fill(); ell(c, px, py, 9 * md.pup, 10 * md.pup); c.fillStyle = '#0d0a08'; c.fill(); ell(c, px + 5, py - 6, 4, 4); c.fillStyle = '#fff'; c.fill();
      const lid = Math.max(md.lid, blink); if (lid > 0) { c.fillStyle = PAL.skin; c.fillRect(ex - rx - 2, ey - ry - 2, rx * 2 + 4, ry * 2 * lid + 2); c.beginPath(); c.moveTo(ex - rx, ey - ry + ry * 2 * lid); c.lineTo(ex + rx, ey - ry + ry * 2 * lid); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); }
      c.restore(); ell(c, ex, ey, rx, ry); sh(c, null, 4);
      if (s === -1 || 1) { c.beginPath(); c.moveTo(ex + s * 22, ey - ry + 2); c.lineTo(ex + s * 34, ey - ry - 8); c.lineWidth = 4; c.stroke(); } // lash
      // brows
      const bi = md.b[0], bo = md.b[1]; c.beginPath(); c.moveTo(ex - s * 26, -56 + bi); c.quadraticCurveTo(ex, -66 + (bi + bo) / 2 - 6, ex + s * 30, -58 + bo); c.lineWidth = 9; c.strokeStyle = PAL.hair; c.stroke();
    }
    // nose
    c.beginPath(); c.moveTo(-14, 42); c.quadraticCurveTo(0, 56, 14, 42); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
    mouth(c, md.m, mo, t);
    if (md.sweat) { c.beginPath(); c.moveTo(118, -70); c.quadraticCurveTo(132, -40, 118, -30); c.quadraticCurveTo(104, -40, 118, -70); sh(c, '#9fd6ff', 3); }
    c.restore();
  }
  function mouth(c, m, open, t) {
    c.lineWidth = 5; c.strokeStyle = INK;
    if (m === 'smile') { c.beginPath(); c.moveTo(-32, 88); c.quadraticCurveTo(0, 104, 32, 88); c.stroke(); }
    else if (m === 'smirk') { c.beginPath(); c.moveTo(-26, 94); c.quadraticCurveTo(10, 100, 38, 80); c.stroke(); c.beginPath(); c.moveTo(34, 76); c.lineTo(42, 84); c.stroke(); }
    else if (m === 'frown') { c.beginPath(); c.moveTo(-34, 100); c.quadraticCurveTo(0, 82, 34, 100); c.stroke(); }
    else if (m === 'line') { c.beginPath(); c.moveTo(-22, 94); c.lineTo(22, 94); c.stroke(); }
    else if (m === 'grit') { rr(c, -36, 82, 72, 22, 8); sh(c, '#fff', 4); c.beginPath(); for (let i = 1; i < 4; i++) { c.moveTo(-36 + i * 18, 82); c.lineTo(-36 + i * 18, 104); } c.lineWidth = 3; c.stroke(); }
    else if (m === 'o') { ell(c, 0, 96, 14, 16 * (.6 + open * .4)); sh(c, '#4a1a1a', 4); }
    else { // shout / laugh / shoutSmile: big open mouth with teeth + tongue
      const h = (m === 'laugh' ? 46 : 54) * Math.max(.25, open), w = m === 'shout' ? 40 : 56;
      c.beginPath(); if (m === 'shout') c.ellipse(0, 98, w, h, 0, 0, Math.PI * 2); else { c.moveTo(-w, 82); c.quadraticCurveTo(0, 90, w, 82); c.quadraticCurveTo(w * .8, 82 + h * 1.6, 0, 82 + h * 1.7); c.quadraticCurveTo(-w * .8, 82 + h * 1.6, -w, 82); }
      sh(c, '#5a1c1c', 5); c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(-w, m === 'shout' ? 98 - h : 80, w * 2, 14); ell(c, 0, m === 'shout' ? 98 + h : 82 + h * 1.6, w * .6, h * .5); c.fillStyle = '#d0545a'; c.fill(); c.restore();
      c.beginPath(); if (m === 'shout') c.ellipse(0, 98, w, h, 0, 0, Math.PI * 2); else { c.moveTo(-w, 82); c.quadraticCurveTo(0, 90, w, 82); c.quadraticCurveTo(w * .8, 82 + h * 1.6, 0, 82 + h * 1.7); c.quadraticCurveTo(-w * .8, 82 + h * 1.6, -w, 82); } sh(c, null, 5);
    }
  }
  function faceShot(c, t, img, o, wide) {
    // interior behind the driver: rear window shows the road behind (3D), seats, side windows with lamp bokeh
    bokehBg(c, t, { speed: 300 }); draw3d(c, img, 250, 60, 580, 260); c.fillStyle = 'rgba(15,15,35,.35)'; c.fillRect(250, 60, 580, 260);
    c.beginPath(); c.rect(0, 0, WW, WH); c.moveTo(250, 80); c.lineTo(830, 80); c.lineTo(860, 330); c.lineTo(220, 330); c.closePath(); c.fillStyle = PAL.roof; c.fill('evenodd');
    poly(c, [[250, 80], [830, 80], [860, 330], [220, 330]]); sh(c, null, 6);
    c.save(); poly(c, [[0, 80], [170, 80], [120, 420], [0, 420]]); c.clip(); bokehBg(c, t + 3, { speed: 420 }); c.restore(); poly(c, [[0, 80], [170, 80], [120, 420], [0, 420]]); sh(c, null, 6);
    c.save(); poly(c, [[WW, 70], [900, 70], [960, 430], [WW, 430]]); c.clip(); bokehBg(c, t + 7, { speed: 420 }); c.restore(); poly(c, [[WW, 70], [900, 70], [960, 430], [WW, 430]]); sh(c, null, 6);
    for (const x of [300, 780]) { rr(c, x - 70, 250, 140, 110, 30); sh(c, '#3a3d4b'); rr(c, x - 110, 350, 220, 300, 40); sh(c, '#33364a'); }
    rr(c, 540 - 120, 160, 240, 190, 50); sh(c, '#3a3d4b'); // driver headrest
    character(c, t, Object.assign({ scale: wide ? .78 : 1.12, y: wide ? 300 : 320 }, o, o.big ? { scale: 1.4, y: 380 } : {}));
    if (wide) { c.save(); c.translate(540, 760 + K(o.wheelDy, t, 0)); c.beginPath(); c.arc(0, 0, 300, Math.PI * 1.12, Math.PI * 1.88); c.lineWidth = 40; c.strokeStyle = '#1b1c23'; c.stroke(); c.lineWidth = 5; c.strokeStyle = INK;
      c.beginPath(); c.arc(0, 0, 320, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); c.beginPath(); c.arc(0, 0, 280, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
      if (o.hands !== false) for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * .6; ell(c, Math.cos(a) * 300, Math.sin(a) * 300, 46, 38); sh(c, PAL.skin); } c.restore(); }
  }

  // ---------- inserts ----------
  function speedo(c, t, o) {
    const g = c.createRadialGradient(540, 300, 50, 540, 300, 700); g.addColorStop(0, '#3a3c4a'); g.addColorStop(1, '#22232d'); c.fillStyle = g; c.fillRect(0, 0, WW, WH);
    const cx = 470, cy = 330, R = 300, a0 = Math.PI * .75, span = Math.PI * 1.5, val = K(o.value, t, 100) + Math.sin(t * 9) * (o.wobble ?? .6);
    ell(c, cx, cy, R + 24, R + 24); sh(c, '#121218', 8); ell(c, cx, cy, R, R); c.fillStyle = '#17181f'; c.fill();
    c.beginPath(); c.arc(cx, cy, R - 18, a0 + span * 120 / 160, a0 + span); c.lineWidth = 22; c.strokeStyle = '#e0313a'; c.stroke();
    for (let v = 0; v <= 160; v += 10) { const a = a0 + span * v / 160, l = v % 20 ? 22 : 40; c.beginPath(); c.moveTo(cx + Math.cos(a) * (R - 10), cy + Math.sin(a) * (R - 10)); c.lineTo(cx + Math.cos(a) * (R - 10 - l), cy + Math.sin(a) * (R - 10 - l)); c.lineWidth = v % 20 ? 4 : 7; c.strokeStyle = '#f2f2f6'; c.stroke();
      if (v % 20 === 0) { c.fillStyle = '#f2f2f6'; c.font = '700 34px Poppins, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(v, cx + Math.cos(a) * (R - 82), cy + Math.sin(a) * (R - 82)); } }
    if (o.limit != null) { const a = a0 + span * o.limit / 160; c.beginPath(); c.moveTo(cx + Math.cos(a) * (R + 4), cy + Math.sin(a) * (R + 4)); c.lineTo(cx + Math.cos(a) * (R - 46), cy + Math.sin(a) * (R - 46)); c.lineWidth = 9; c.strokeStyle = '#ffa52a'; c.shadowColor = '#ffa52a'; c.shadowBlur = 16; c.stroke(); c.shadowBlur = 0; }
    const a = a0 + span * val / 160; c.save(); c.translate(cx, cy); c.rotate(a); c.shadowColor = '#ff6a50'; c.shadowBlur = 18; poly(c, [[-30, -9], [R - 30, -2], [R - 30, 2], [-30, 9]]); sh(c, '#ff5a3c', 3); c.shadowBlur = 0; c.restore();
    ell(c, cx, cy, 34, 34); sh(c, '#2a2b34', 5);
  }
  function signal(c, t, o) {
    c.fillStyle = '#3d3f4c'; c.fillRect(0, 0, WW, WH); c.beginPath(); c.arc(-60, 700, 520, -Math.PI / 2, 0); c.lineWidth = 14; c.strokeStyle = '#eceef4'; c.stroke();
    for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * .2; c.beginPath(); c.moveTo(-60 + Math.cos(a) * 500, 700 + Math.sin(a) * 500); c.lineTo(-60 + Math.cos(a) * 470, 700 + Math.sin(a) * 470); c.lineWidth = 6; c.strokeStyle = i > 5 ? '#e0313a' : '#eceef4'; c.stroke(); }
    const on = Math.floor(t * (o.rate || 1.6) * 2) % 2 === 0, x = 640, y = 300; if (!on) { c.globalAlpha = .18; }
    c.shadowColor = '#2aff8a'; c.shadowBlur = on ? 50 : 0; poly(c, [[x - 70, y - 34], [x + 10, y - 34], [x + 10, y - 80], [x + 90, y], [x + 10, y + 80], [x + 10, y + 34], [x - 70, y + 34]]); sh(c, '#2bea88', 0); c.shadowBlur = 0; c.globalAlpha = 1;
  }
  function pedal(c, t, o) {
    const g = c.createLinearGradient(0, 0, 0, WH); g.addColorStop(0, '#2a2c38'); g.addColorStop(1, '#14151c'); c.fillStyle = g; c.fillRect(0, 0, WW, WH);
    rr(c, 60, 360, 960, 260, 30); sh(c, '#1d1e26', 5); for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(120 + i * 100, 400); c.lineTo(160 + i * 100, 600); c.lineWidth = 4; c.strokeStyle = '#2a2b35'; c.stroke(); }
    const press = K(o.press, t, 1), which = o.on || 'gas';
    const brakeDy = which === 'brake' ? press * 30 : 0, gasDy = which === 'gas' ? press * 30 : 0;
    rr(c, 330, 200 + brakeDy, 230, 150, 22); sh(c, '#3b3d48'); for (let i = 1; i < 5; i++) { rr(c, 350, 200 + brakeDy + i * 26, 190, 8, 4); sh(c, '#2a2c35', 2); }
    rr(c, 660, 150 + gasDy, 130, 260, 20); sh(c, '#3b3d48'); for (let i = 1; i < 8; i++) { rr(c, 675, 150 + gasDy + i * 30, 100, 8, 4); sh(c, '#2a2c35', 2); }
    const tx = which === 'gas' ? 725 : 445, lift = 1 - press, fy = 250 + (which === 'gas' ? gasDy : brakeDy) - lift * 120;
    if (o.lines && press > .8) for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(tx - 120 + i * 120, fy - 190 - i % 2 * 20); c.lineTo(tx - 140 + i * 120, fy - 260); c.lineWidth = 6; c.strokeStyle = '#e8e8f0'; c.stroke(); }
    c.save(); c.translate(tx, fy); c.rotate(-.25 - lift * .15);
    poly(c, [[30, -150], [210, -420], [330, -360], [140, -60]]); sh(c, '#3b5a86'); // jeans
    c.beginPath(); c.moveTo(-90, 40); c.quadraticCurveTo(-100, -90, 10, -140); c.lineTo(150, -70); c.quadraticCurveTo(120, 60, 40, 90); c.quadraticCurveTo(-60, 100, -90, 40); sh(c, '#f2f0ea');
    c.beginPath(); c.moveTo(-96, 40); c.quadraticCurveTo(-60, 108, 40, 98); c.quadraticCurveTo(120, 70, 158, -66); c.lineWidth = 18; c.strokeStyle = '#ff8a2a'; c.stroke(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-20 + i * 26, -80 + i * 6); c.lineTo(20 + i * 26, -60 + i * 6); c.lineWidth = 4; c.stroke(); }
    c.restore();
  }
  function stalk(c, t, o) {
    c.fillStyle = '#3e3b55'; c.fillRect(0, 0, WW, WH); const flick = K(o.flick, t, 0), flashes = o.flashes || [];
    for (const f of flashes) if (t >= f && t < f + .18) { c.fillStyle = 'rgba(255,250,220,.16)'; c.fillRect(0, 0, WW, WH); }
    c.save(); c.translate(1150, 330); c.rotate(-.06 + flick * .12);
    rr(c, -760, -60, 800, 120, 60); sh(c, '#1b1b22'); ell(c, -690, 0, 18, 64); sh(c, '#2a2a34', 4); c.beginPath(); c.arc(-640, 0, 70, -1.1, 1.1); c.lineWidth = 6; c.strokeStyle = '#f2f2f6'; c.stroke();
    c.fillStyle = '#f2f2f6'; c.font = '700 26px Poppins, sans-serif'; c.textAlign = 'left'; c.fillText('AUTO', -600, 6); c.font = '700 20px Poppins, sans-serif'; c.fillText('OFF', -600, 40);
    c.restore();
    c.save(); c.translate(250 + flick * 10, 360 + flick * 14); c.beginPath(); c.moveTo(-320, 300); c.lineTo(-260, 60); c.lineTo(-40, 40); c.lineTo(-120, 320); c.closePath(); sh(c, PAL.sleeve);
    c.beginPath(); c.ellipse(80, -10, 210, 140, -.1, 0, Math.PI * 2); sh(c, PAL.skin); c.beginPath(); c.ellipse(260, -60, 70, 46, -.2, 0, Math.PI * 2); sh(c, PAL.skin); c.restore();
  }
  function exhaust(c, t, img, o) { // 3D close-up of the supercar rear; 2D cartoon flame / puff / mud drips on top at o.at (screen px)
    c.drawImage(img, 0, 0, WW, WH); let [fx, fy] = o.at || [560, 380];
    const sc = (o.view && o.view.cars || []).find(x => x.type === 'super'); if (sc && window.Stage3D) { const p = Stage3D.kv(sc.pos, t, [0, 0, 0]); [fx, fy] = Stage3D.project([p[0] + .15, .36, p[2] + 2.4]); }
    if (o.mud) for (let i = 0; i < 10; i++) { const x = fx - 160 + hash(i) * 320, y = fy - 60 + hash(i, 3) * 60, l = 20 + ((t * 30 + i * 13) % 50); rr(c, x, y, 12, l, 6); sh(c, PAL.mud, 3); }
    const pop = K(o.pop, t, 0); if (pop > .02) { c.save(); c.translate(fx + 80 * pop, fy); c.scale(pop, pop); c.shadowColor = '#ffb020'; c.shadowBlur = 40;
      starPath(c, 200, 90, 11, t); sh(c, '#ff7a1a', 5); starPath(c, 120, 55, 9, t + 1); sh(c, '#ffd93a', 0); c.shadowBlur = 0; c.restore(); }
    const puff = K(o.puff, t, 0); if (puff > .02) for (let i = 0; i < 3; i++) { ell(c, fx + 40 + puff * 160 + i * 50, fy - puff * 120 - i * 30, 40 + puff * 50, 34 + puff * 40); c.globalAlpha = Math.max(0, 1 - puff * .6); sh(c, '#8d8a86', 4); c.globalAlpha = 1; }
    if (o.hay) for (let i = 0; i < 14; i++) { const x = fx - 300 + hash(i, 4) * 600, y = fy - 200 + hash(i, 6) * 160; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40 * (hash(i, 8) - .5), y + 30); c.lineWidth = 5; c.strokeStyle = '#e2c060'; c.stroke(); }
  }
  function starPath(c, R, r, n, t) { c.beginPath(); for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + Math.sin(t * 20) * .05, rad = (i % 2 ? r : R) * (0.8 + .3 * hash(i, Math.floor(t * 15))); i ? c.lineTo(Math.cos(a) * rad * 1.4, Math.sin(a) * rad * .7) : c.moveTo(Math.cos(a) * rad * 1.4, Math.sin(a) * rad * .7); } c.closePath(); }

  // ---------- compositor ----------
  const DEF = { // default stage by script shot type
    POV_WIDE: { kind: 'pov' }, MIRROR_REAR: { kind: 'mirrorRear' }, MIRROR_SIDE: { kind: 'mirrorSide' }, FACE_CU: { kind: 'face' }, FACE_WIDE: { kind: 'faceWide' },
    EXT_CAR_PASS: { kind: 'ext' }, EXT_CAR_DETAIL: { kind: 'ext' }, ROAD_EMPTY: { kind: 'road' }, INSERT_SPEEDO: { kind: 'speedo' }, INSERT_PEDAL: { kind: 'pedal' },
    INSERT_SIGNAL: { kind: 'signal' }, INSERT_STALK: { kind: 'stalk' }, INSERT_EXHAUST: { kind: 'exhaust' },
  };
  const RIGS = { pov: 'pov', road: 'pov', mirrorRear: 'rearMirror', mirrorSide: 'sideMirror', face: 'face', faceWide: 'faceWide', exhaust: 'chase', ext: 'chase' };
  function draw(c, shot, t) { // c is translated so the window is (0,0)-(1080,608)
    const st = shot.stage || DEF[shot.shot] || { kind: 'pov' }, o = st, S = window.Stage3D;
    const need3d = /pov|mirror|face|ext|road|exhaust/i.test(st.kind);
    if (need3d && !S) { c.fillStyle = '#111'; c.fillRect(0, 0, WW, WH); return; }
    const view = Object.assign({ rig: st.rig || RIGS[st.kind] }, st.view || {}), isFace = /face/.test(st.kind); if (isFace && view.hands == null) view.hands = false;
    if (st.kind === 'road' || st.kind === 'ext' || st.kind === 'exhaust') if (view.cabin == null) view.cabin = false;
    const img = need3d ? S.render(view, t, { splitFg: isFace }) : null;
    switch (st.kind) {
      case 'pov': c.drawImage(img, 0, 0, WW, WH); windshieldMud(c, t, o); break;
      case 'road': case 'ext': case 'mirrorRear': case 'mirrorSide': c.drawImage(img, 0, 0, WW, WH); break;
      case 'face': case 'faceWide': { c.drawImage(img, 0, 0, WW, WH); const fo = o.face || {}, wide = st.kind === 'faceWide';
        character(c, t, Object.assign({ scale: wide ? .78 : 1.12, y: wide ? 300 : 330 }, fo, fo.big ? { scale: 1.42, y: 390 } : {}));
        if (!fo.big) c.drawImage(S.renderFg(), 0, 0, WW, WH); break; }
      case 'speedo': speedo(c, t, o); break; case 'signal': signal(c, t, o); break; case 'pedal': pedal(c, t, o); break; case 'stalk': stalk(c, t, o); break;
      case 'exhaust': exhaust(c, t, img, o); break;
    }
    const fx = o.flashRed; if (fx) { const a = K(fx, t, 0); if (a > 0) { c.fillStyle = `rgba(255,40,40,${a})`; c.fillRect(0, 0, WW, WH); } }
  }
  window.Flat = { draw, DEF, MOODS: Object.keys(MOODS) };
})();
