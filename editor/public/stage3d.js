// three.js stage for road-rage-short, styled after the reference channel: dark navy night, black mountain ridges,
// white guardrails/lane lines, light only from cars, clean glossy low-poly cars, a real 3D cabin with live mirrors.
// Deterministic: everything is a function of shot time t, so preview == render.
// World: road along -Z. Our hatchback sits at x = LANE_L, z = 0 (front toward -Z). Scenery scrolls at `speed` m/s.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const W = 1080, H = 608;
const LANE_L = -1.8, LANE_R = 1.8, DRV = LANE_L - .37; // driver eye x (left-hand drive)
const rnd = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const sm = u => u * u * (3 - 2 * u);
export function kf(k, t, def = 0) {
  if (k == null) return def; if (!Array.isArray(k) || !Array.isArray(k[0])) return k;
  if (t <= k[0][0]) return k[0][1]; const L = k[k.length - 1]; if (t >= L[0]) return L[1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    const a = k[i - 1], b = k[i], u = sm((t - a[0]) / (b[0] - a[0] || 1));
    return Array.isArray(a[1]) ? a[1].map((x, j) => x + (b[1][j] - x) * u) : a[1] + (b[1] - a[1]) * u;
  }
  return L[1];
}
// vector: either keyframed as a whole [[t,[x,y,z]],...] or per component [x, [[t,z],...], y]
export function kv(k, t, def) {
  if (k == null) return def;
  if (Array.isArray(k) && Array.isArray(k[0]) && typeof k[0][0] === 'number' && Array.isArray(k[0][1])) return kf(k, t, def);
  return Array.isArray(k) ? k.map(e => Array.isArray(e) ? kf(e, t, 0) : e) : k;
}
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

// ---------- renderers ----------
function mkRenderer(alpha) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(W, H, false); r.toneMapping = THREE.ACESFilmicToneMapping; return r;
}
const renderer = mkRenderer(true); const bgCopy = document.createElement('canvas'); bgCopy.width = W; bgCopy.height = H; const bgCtx = bgCopy.getContext('2d');
const scene = new THREE.Scene();
const FOG = new THREE.Color('#0b1024'); scene.fog = new THREE.Fog(FOG, 30, 320);
const SKY = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#03050f'); gr.addColorStop(.4, '#0b1230'); gr.addColorStop(.6, '#1a2552'); gr.addColorStop(1, '#141c40'); g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; })();
scene.background = SKY;
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .22; }
const camera = new THREE.PerspectiveCamera(55, W / H, .03, 1200);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .9, .5, .9); composer.addPass(bloom); composer.addPass(new OutputPass());

const hemi = new THREE.HemisphereLight('#5866a8', '#141018', 1.1); scene.add(hemi);
const moon = new THREE.DirectionalLight('#8fa0ff', .55); moon.position.set(-30, 50, 20); scene.add(moon);

const std = (c, r = .7, m = 0, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, o));
const paintMat = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .5, metalness: .15, specularIntensity: .25, clearcoat: 0 });
const basic = (c, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.2, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const glow = (color, size, k = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hdr(color, k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.set(size, size, 1); return s; };
const dummy = new THREE.Object3D();

// ---------- world ----------
const world = new THREE.Group(); scene.add(world);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), std('#0a0c14', 1)); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -.03, -400); world.add(ground);
const road = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1400), std('#262a36', .92)); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -400); world.add(road);
const shoulderR = new THREE.Mesh(new THREE.PlaneGeometry(9, 1400), std('#2c2620', 1)); shoulderR.rotation.x = -Math.PI / 2; shoulderR.position.set(9.3, -.01, -400); world.add(shoulderR);
const lineMat = std('#e4e6ee', .6, 0, { emissive: '#3a3c46' });
for (const x of [-3.7, 3.7]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(.16, 1400), lineMat); l.rotation.x = -Math.PI / 2; l.position.set(x, .012, -400); world.add(l); }
const scroll = [];
function scroller(geo, mat, spacing, positions, count) { const m = new THREE.InstancedMesh(geo, mat, positions.length * count); m.frustumCulled = false; world.add(m); scroll.push({ m, spacing, positions, count }); return m; }
scroller(new THREE.BoxGeometry(.15, .012, 4), lineMat, 13, [[0, .012, 0]], 60);
const railMat = std('#c3c7d2', .45, .5);
scroller(new THREE.BoxGeometry(.1, .75, .12), std('#8f939e', .6, .4), 4, [[-5.15, .37, 0], [5.15, .37, 0]], 160);
scroller(new THREE.BoxGeometry(.05, .12, .05), basic(hdr('#ffc928', 1.6)), 16, [[-5.02, .72, 0], [5.02, .72, 0]], 50);
for (const x of [-5.0, 5.0]) { const r = new THREE.Mesh(new THREE.BoxGeometry(.06, .34, 1400), railMat); r.position.set(x, .62, -400); world.add(r);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(.03, .06, 1400), std('#e8eaf2', .4, .4)); r2.position.set(x * .99, .8, -400); world.add(r2); }
// speed-limit signs (round, red ring, "100") on the right, every 260 m
const signTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
  g.lineWidth = 34; g.strokeStyle = '#d42a2a'; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke(); g.fillStyle = '#111'; g.font = 'bold 92px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('100', 128, 134);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const signs = []; for (let i = 0; i < 4; i++) { const g = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.4, 8), std('#9a9ea8', .5, .5)); pole.position.y = 1.2; g.add(pole);
  const face = new THREE.Mesh(new THREE.CircleGeometry(.45, 32), std('#ffffff', .5, 0, { map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: .18 })); face.position.set(0, 2.5, .03); g.add(face);
  g.position.x = 6.0; g.userData.i = i; world.add(g); signs.push(g); }
{ // mountain ridges: black jagged silhouettes both sides + far
  const ridge = (len, hMin, hMax, seed, step) => { const s = new THREE.Shape(), r = rnd(seed); s.moveTo(0, -5); let y = hMin;
    for (let x = 0; x <= len; x += step) { y = Math.max(hMin, Math.min(hMax, y + (r() - .5) * (hMax - hMin) * .55)); s.lineTo(x, y); } s.lineTo(len, -5); s.lineTo(0, -5); return new THREE.ShapeGeometry(s); };
  const mat = basic('#04050b', { fog: false, side: THREE.DoubleSide }), mat2 = basic('#080b1a', { fog: false, side: THREE.DoubleSide });
  for (const [side, dist, seed, m, h] of [[-1, 120, 3, mat, 55], [1, 130, 5, mat, 50], [-1, 260, 7, mat2, 90], [1, 280, 9, mat2, 85]]) {
    const g = new THREE.Mesh(ridge(1600, 8, h, seed, 22), m); g.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; g.position.set(side * dist, -2, side < 0 ? 400 : -1200); world.add(g); }
  const far = new THREE.Mesh(ridge(1600, 15, 60, 11, 30), mat2); far.position.set(-800, -2, -1100); world.add(far);
}
function scrollWorld(dist) {
  for (const s of scroll) { let k = 0; const off = ((dist % s.spacing) + s.spacing) % s.spacing;
    for (let i = 0; i < s.count; i++) for (const p of s.positions) { dummy.position.set(p[0], p[1], 40 - i * s.spacing + off); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); s.m.setMatrixAt(k++, dummy.matrix); }
    s.m.instanceMatrix.needsUpdate = true; }
  const SP = 260, off = ((dist % SP) + SP) % SP; for (const g of signs) g.position.z = 60 - g.userData.i * SP + off;
}

// ---------- car builder ----------
// profile = side silhouette points [z, y] (z forward = negative), cabin = greenhouse points; widths in metres
function extrudeProfile(pts, width, bevel = .07) {
  const s = new THREE.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals(); return g; // shape x (our z) -> world z
}
function wheel(r, w) {
  const g = new THREE.Group(), tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 24), std('#121318', .85)); tire.rotation.z = Math.PI / 2; g.add(tire);
  for (const s of [-1, 1]) { const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * .62, r * .62, .02, 20), std('#9ca3b0', .3, .9)); rim.rotation.z = Math.PI / 2; rim.position.x = s * (w / 2 + .005); g.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .18, r * .18, .03, 10), std('#50545e', .4, .8)); hub.rotation.z = Math.PI / 2; hub.position.x = s * (w / 2 + .015); g.add(hub); }
  return g;
}
function lightBar(w, h, d, color, k) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic(hdr(color, k))); }
function buildCar(spec) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const u = g.userData;
  u.paint = paintMat(spec.color); u.paint.envMapIntensity = .5; u.glass = std('#0a0d16', .08, .6, { envMapIntensity: 1.2 });
  body.add(new THREE.Mesh(extrudeProfile(spec.profile, spec.width), u.paint));
  body.add(new THREE.Mesh(extrudeProfile(spec.cabin, spec.width - .22, .09), u.glass));
  const trim = std('#0d0e12', .6); // black lower trim + arches
  const sk = new THREE.Mesh(new THREE.BoxGeometry(spec.width + .02, .16, spec.len * .62), trim); sk.position.set(0, spec.wheelR * .62, 0); body.add(sk);
  for (const z of spec.axles) { const geo = new THREE.CylinderGeometry(spec.wheelR * 1.12, spec.wheelR * 1.12, spec.width + .03, 20, 1, true, -Math.PI / 2, Math.PI);
    const a = new THREE.Mesh(geo, std('#0d0e12', .6, 0, { side: THREE.DoubleSide })); a.rotation.z = Math.PI / 2; a.position.set(0, spec.wheelR, z); body.add(a); }
  for (const z of spec.axles) for (const s of [-1, 1]) { const w = wheel(spec.wheelR, .26); w.position.set(s * (spec.width / 2 - .1), spec.wheelR, z); g.add(w); }
  const rear = spec.len / 2, front = -spec.len / 2;
  if (spec.tailBar) { const t = lightBar(spec.width * .92, .05, .03, '#ff1e1e', 2.4); t.position.set(0, spec.tailY, rear + .03); body.add(t); u.tail = [t]; }
  else { u.tail = []; for (const s of [-1, 1]) { const t = lightBar(.42, .13, .03, '#ff1e1e', 2.4); t.position.set(s * (spec.width / 2 - .28), spec.tailY, rear + .03); body.add(t); u.tail.push(t); } }
  u.tailGlow = []; for (const s of [-1, 1]) { const gl = glow('#ff1a1a', 1.3, .7); gl.position.set(s * (spec.width / 2 - .3), spec.tailY, rear + .2); body.add(gl); u.tailGlow.push(gl); }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.48, .12, .02), std('#6a6d75', .7)); plate.position.set(0, spec.tailY - .22, rear + .03); body.add(plate);
  u.heads = []; for (const s of [-1, 1]) { const h = lightBar(.36, .08, .03, '#eef2ff', 2.6); h.position.set(s * (spec.width / 2 - .3), spec.headY, front - .03); body.add(h);
    const gl = glow('#eef2ff', 1.4, .9); gl.position.set(s * (spec.width / 2 - .3), spec.headY, front - .25); body.add(gl); u.heads.push(gl); }
  const hb = new THREE.SpotLight('#eef2ff', 0, 90, .42, .6, 1.6); hb.position.set(0, spec.headY, front); hb.target.position.set(0, 0, front - 30); body.add(hb, hb.target); u.beam = hb;
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.2, .12, .1), u.paint); m.position.set(s * (spec.width / 2 + .08), spec.mirrorY, spec.mirrorZ); body.add(m); }
  u.hazards = []; for (const s of [-1, 1]) for (const z of [front, rear]) { const h = glow('#ffa31a', .9, 1.3); h.position.set(s * (spec.width / 2 - .1), spec.tailY, z); h.visible = false; body.add(h); u.hazards.push(h); }
  u.body = body; return g;
}
function makeSupercar() {
  const g = buildCar({ color: '#14151b', width: 2.0, len: 4.6, wheelR: .35, axles: [-1.42, 1.38], tailBar: true, tailY: .72, headY: .55, mirrorY: .92, mirrorZ: -.55,
    profile: [[2.3, .28], [2.32, .78], [2.0, .86], [1.2, .9], [-1.0, .82], [-2.15, .62], [-2.32, .42], [-2.28, .26]],
    cabin: [[1.15, .88], [.45, 1.17], [-.35, 1.18], [-1.1, .86]] });
  const u = g.userData, spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, .05, .32), u.paint); spoiler.position.set(0, 1.08, 2.0); u.body.add(spoiler); u.spoiler = spoiler;
  for (const x of [-.75, .75]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.05, .22, .08), u.paint); p.position.set(x, .95, 2.0); u.body.add(p); }
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.75, .3, .05), std('#08080a', .9)); fascia.position.set(0, .5, 2.34); u.body.add(fascia);
  for (let i = 0; i < 6; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(.03, .16, .3), std('#101014', .7)); fin.position.set(-.6 + i * .24, .3, 2.25); u.body.add(fin); }
  const diff = new THREE.Mesh(new THREE.BoxGeometry(1.6, .04, .35), std('#0b0b0e', .5)); diff.position.set(0, .22, 2.22); u.body.add(diff);
  const louvre = new THREE.Mesh(new THREE.BoxGeometry(1.2, .02, .7), std('#08080a', .8)); louvre.position.set(0, .9, 1.55); louvre.rotation.x = .12; u.body.add(louvre);
  for (const x of [-.22, -.08, .08, .22]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .14, 14, 1, true), std('#c4c8d2', .25, 1, { side: THREE.DoubleSide })); p.rotation.x = Math.PI / 2; p.position.set(x, .36, 2.33); u.body.add(p); }
  const flame = glow('#ff8a20', .1, 3); flame.position.set(0, .36, 2.7); u.body.add(flame); u.flame = flame;
  for (const s of [-1, 1]) { const i2 = new THREE.Mesh(new THREE.BoxGeometry(.06, .2, .7), std('#0b0b0e', .6)); i2.position.set(s * 1.0, .62, .55); u.body.add(i2); }
  u.wipers = []; for (const x of [-.42, .3]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.65, .025, .025), std('#050507', .5)); w.geometry.translate(.32, 0, 0); w.position.set(x, .9, -1.05); u.body.add(w); u.wipers.push(w); }
  u.mud = new THREE.Mesh(new THREE.BoxGeometry(2.06, .62, 4.66), std('#5a3c22', 1, 0, { transparent: true, opacity: 0 })); u.mud.position.y = .62; u.body.add(u.mud);
  u.mudTop = new THREE.Mesh(extrudeProfile([[1.15, .88], [.45, 1.17], [-.35, 1.18], [-1.1, .86]], 1.82, .09), std('#5a3c22', 1, 0, { transparent: true, opacity: 0 })); u.mudTop.scale.set(1.02, 1.02, 1.02); u.body.add(u.mudTop);
  u.hay = new THREE.Group(); const hm = std('#c9a446', 1); for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(.25, 0), hm); const r = rnd(40 + i); b.position.set((r() - .5) * 1.2, 1.2 + r() * .15, (r() - .5) * 1.4); b.scale.set(1.4, .5, 1); u.hay.add(b); } u.hay.visible = false; u.body.add(u.hay);
  return g;
}
function makeHatch() {
  return buildCar({ color: '#8e96a6', width: 1.8, len: 4.0, wheelR: .32, axles: [-1.25, 1.3], tailY: .95, headY: .72, mirrorY: 1.02, mirrorZ: -.75,
    profile: [[2.0, .3], [2.0, 1.0], [1.85, 1.02], [-.9, .98], [-1.95, .8], [-2.02, .55], [-1.98, .3]],
    cabin: [[1.9, 1.0], [1.75, 1.48], [-.15, 1.52], [-.95, .99]] });
}
function makeTruck() {
  const g = new THREE.Group(), u = g.userData, trailerMat = std('#2f4fb8', .55, .2), cabMat = paintMat('#e6e8ee');
  const tr = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.9, 12.5), trailerMat); tr.position.set(0, 2.55, 1.6); g.add(tr);
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.52, .1, 12.5), std('#e8eaf0', .5)); band.position.set(0, 1.18, 1.6); g.add(band);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.46, 2.8, .04), std('#8d919c', .6, .2)); back.position.set(0, 2.55, 7.87); g.add(back);
  for (const x of [-.6, 0, .6]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.03, 2.7, .02), std('#8a8e98', .5)); l.position.set(x, 2.55, 7.9); g.add(l); }
  const under = new THREE.Mesh(new THREE.BoxGeometry(2.2, .3, 12), std('#15161b', .8)); under.position.set(0, .95, 1.6); g.add(under);
  const cab = new THREE.Mesh(extrudeProfile([[-4.6, .7], [-4.6, 3.3], [-5.0, 3.35], [-7.0, 3.2], [-7.25, 2.4], [-7.3, .7]], 2.45, .12), cabMat); g.add(cab);
  const ws = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, .05), std('#0a0d16', .08, .6)); ws.position.set(0, 2.55, -7.26); g.add(ws);
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.48, .75, .9), std('#0a0d16', .08, .6)); sideWin.position.set(0, 2.55, -6.6); g.add(sideWin);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.6, .8, .04), std('#2a2c33', .4, .6)); grille.position.set(0, 1.35, -7.34); g.add(grille);
  const bump = new THREE.Mesh(new THREE.BoxGeometry(2.5, .3, .25), std('#3a3c44', .4, .7)); bump.position.set(0, .75, -7.37); g.add(bump);
  u.tail = []; u.tailGlow = []; for (const s of [-1, 1]) { const t = lightBar(.3, .16, .03, '#ff1e1e', 2.4); t.position.set(s * 1.0, 1.1, 7.9); g.add(t); u.tail.push(t); const gl = glow('#ff1a1a', 1.2, .7); gl.position.set(s * 1.0, 1.1, 8.1); g.add(gl); u.tailGlow.push(gl); }
  for (let z = -3.5; z <= 7.5; z += 2.75) for (const x of [-1.27, 1.27]) { const m = glow('#ffa030', .35, 1.4); m.position.set(x, 1.15, z); g.add(m); }
  for (const x of [-.9, -.3, .3, .9]) { const m = glow('#ffa030', .3, 1.4); m.position.set(x, 4.02, 7.88); g.add(m); }
  u.heads = []; for (const x of [-.9, .9]) { const h = glow('#f6f3e6', 1.4, 1); h.position.set(x, 1.0, -7.5); g.add(h); u.heads.push(h); }
  for (const z of [-6.4, 4.4, 5.75, 7.0]) for (const s of [-1, 1]) { const w = wheel(.5, .42); w.position.set(s * 1.05, .5, z); g.add(w); }
  const arm = new THREE.Group(), skin = std('#c98b5e', .8), sleeve = std('#3d5a8a', .8);
  const up = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .55, 10), sleeve); up.rotation.z = Math.PI / 2; up.position.set(-.27, 0, 0); arm.add(up);
  const fa = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .45, 10), skin); fa.position.set(-.56, .22, 0); arm.add(fa);
  const fist = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 10), skin); fist.position.set(-.56, .5, 0); arm.add(fist);
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(.035, .12, 4, 8), skin); th.position.set(-.56, .66, 0); arm.add(th);
  arm.position.set(-1.24, 2.25, -6.3); arm.scale.setScalar(1.8); arm.visible = false; g.add(arm); u.arm = arm;
  return g;
}
const cars = { super: makeSupercar(), truck: makeTruck(), hatch: makeHatch() };
for (const k in cars) { cars[k].visible = false; scene.add(cars[k]); }

// ---------- our cabin (POV / face / mirror shots) ----------
const cabin = new THREE.Group(); cabin.position.set(LANE_L, 0, 0); scene.add(cabin);
const fgParts = []; // drawn on top of the 2D character in face shots
{
  const dashM = std('#25272e', .85), trimM = std('#1c1d23', .8), pillarM = std('#2c2e36', .85), seatM = std('#3c3f48', .95), roofM = std('#34363f', .95);
  cabin.add(new THREE.Mesh(extrudeProfile([[-.55, .62], [-.6, .93], [-.85, 1.0], [-1.3, .98], [-1.35, .62]], 1.62, .05), dashM));
  const hood = new THREE.Mesh(new THREE.BoxGeometry(.42, .08, .26), trimM); hood.position.set(-.37, 1.03, -.82); cabin.add(hood);
  const gauges = new THREE.Mesh(new THREE.PlaneGeometry(.34, .07), basic(hdr('#55d8ff', .45))); gauges.position.set(-.37, .99, -.69); gauges.rotation.x = -.35; cabin.add(gauges);
  for (const s of [-1, 1]) { // A-pillars along the windshield edges, doors, B/C pillars
    const a = new THREE.Vector3(s * .78, .98, -1.22), b = new THREE.Vector3(s * .7, 1.5, -.42), len = a.distanceTo(b);
    const p = new THREE.Mesh(new THREE.BoxGeometry(.09, .11, len), pillarM); p.position.copy(a).add(b).multiplyScalar(.5); p.lookAt(b); cabin.add(p); // lookAt before parenting: both points in cabin space
    const door = new THREE.Mesh(new THREE.BoxGeometry(.08, .45, 2.4), trimM); door.position.set(s * .86, .78, .4); cabin.add(door);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(.1, .06, 2.4), pillarM); sill.position.set(s * .84, 1.0, .4); cabin.add(sill);
    const bp = new THREE.Mesh(new THREE.BoxGeometry(.1, .5, .14), pillarM); bp.position.set(s * .8, 1.24, .55); cabin.add(bp);
    const cp = new THREE.Mesh(new THREE.BoxGeometry(.1, .52, .5), pillarM); cp.position.set(s * .74, 1.24, 1.65); cp.rotation.x = .5; cabin.add(cp);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, .05, 2.3), roofM); roof.position.set(0, 1.5, .75); cabin.add(roof);
  const header = new THREE.Mesh(new THREE.BoxGeometry(1.45, .1, .1), pillarM); header.position.set(0, 1.49, -.42); header.scale.y = .6; cabin.add(header);
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(1.6, .05, .4), trimM); cowl.position.set(0, .985, -1.18); cabin.add(cowl);
  for (const x of [-.37, .37]) { const back = new THREE.Mesh(new THREE.BoxGeometry(.5, .62, .16), seatM); back.position.set(x, .92, .55); back.rotation.x = -.18; cabin.add(back);
    const hr = new THREE.Mesh(new THREE.BoxGeometry(.3, .2, .12), seatM); hr.position.set(x, 1.33, .62); cabin.add(hr); }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.4, .58, .2), seatM); bench.position.set(0, .88, 1.35); bench.rotation.x = -.15; cabin.add(bench);
  for (const x of [-.45, .45]) { const hr = new THREE.Mesh(new THREE.BoxGeometry(.28, .18, .12), seatM); hr.position.set(x, 1.27, 1.42); cabin.add(hr); }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, .04, .45), trimM); shelf.position.set(0, 1.08, 1.75); cabin.add(shelf);
  // steering wheel + hands
  const wheelG = new THREE.Group(); wheelG.position.set(-.37, .9, -.36); wheelG.rotation.x = -1.2; cabin.add(wheelG); cabin.userData.wheel = wheelG;
  const wheelInner = new THREE.Group(); wheelG.add(wheelInner); cabin.userData.wheelInner = wheelInner;
  wheelInner.add(new THREE.Mesh(new THREE.TorusGeometry(.19, .022, 10, 40), std('#141418', .6)));
  for (const a of [0, Math.PI, -Math.PI / 2]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.17, .03, .02), std('#141418', .6)); sp.position.set(Math.cos(a) * .09, Math.sin(a) * .09, 0); sp.rotation.z = a; wheelInner.add(sp); }
  const hubW = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .04, 16), std('#1d1e23', .95, 0, { envMapIntensity: 0 })); hubW.rotation.x = Math.PI / 2; wheelInner.add(hubW);
  const skin = std('#9c6c4c', .85), sleeve = std('#2a5e5a', .9);
  cabin.userData.hands = [];
  for (const s of [-1, 1]) { const h = new THREE.Group(), a = Math.PI / 2 + s * .95;
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(.032, .07, 6, 12), skin); grip.rotation.z = a + Math.PI / 2; h.add(grip); // fingers wrapped along the rim
    const back = new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 10), skin); back.scale.set(1.3, 1, .8); back.position.z = .025; h.add(back);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(.014, .035, 4, 8), skin); thumb.position.set(-s * .025, -.01, .04); thumb.rotation.z = a; h.add(thumb);
    h.position.set(Math.cos(a) * .19, Math.sin(a) * .19, .025); wheelInner.add(h); cabin.userData.hands.push(h); }
  const limb = (a, b, r0, r1, m) => { const d = b.clone().sub(a), mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 12), m); mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return mesh; };
  cabin.updateMatrixWorld(true); wheelG.updateMatrixWorld(true); cabin.userData.arms = [];
  for (const h of cabin.userData.hands) { const wp = h.getWorldPosition(new THREE.Vector3()).sub(cabin.position), side = wp.x < -.37 ? -1 : 1;
    const elbow = new THREE.Vector3(-.37 + side * .3, .66, .2); const fa = limb(elbow, wp, .055, .045, sleeve); cabin.add(fa); cabin.userData.arms.push(fa); fgParts.push(fa); }
  fgParts.push(wheelG);
  // rear-view mirror + side mirrors with live reflections
  const mkMirror = (w, h, oval, fov) => { const rt = new THREE.WebGLRenderTarget(512, Math.round(512 * h / w)); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const geo = oval ? new THREE.CircleGeometry(.5, 40) : new THREE.PlaneGeometry(1, 1); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: rt.texture, fog: false, toneMapped: false })); m.scale.set(w, h, 1); return { m, rt, cam: new THREE.PerspectiveCamera(fov, w / h, .1, 800) }; };
  const rv = mkMirror(.26, .075, false, 22); const rvHouse = new THREE.Mesh(new THREE.BoxGeometry(.29, .095, .03), std('#17181d', .5)); rvHouse.position.set(0, 1.32, -.62);
  rv.m.position.set(0, 1.32, -.603); rv.m.rotation.y = 0; cabin.add(rvHouse, rv.m); const stem = new THREE.Mesh(new THREE.BoxGeometry(.02, .1, .02), std('#17181d')); stem.position.set(0, 1.4, -.62); cabin.add(stem);
  cabin.userData.rv = rv;
  cabin.userData.side = [];
  for (const s of [-1, 1]) { const sm2 = mkMirror(.24, .15, true, 30), house = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(.5, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), std('#3f8c95', .45, .1)); shell.rotation.x = -Math.PI / 2; shell.scale.set(.27, .17, .14); house.add(shell);
    const rimM = new THREE.Mesh(new THREE.TorusGeometry(.5, .06, 10, 48), std('#3f8c95', .45)); rimM.scale.set(.255, .16, .15); house.add(rimM);
    sm2.m.position.z = .006; house.add(sm2.m); const arm = new THREE.Mesh(new THREE.BoxGeometry(.12, .05, .05), std('#2f6c74', .5)); arm.position.set(-s * .14, -.04, -.05); house.add(arm);
    house.position.set(s * 1.0, 1.1, -.9); house.rotation.y = s * -.18; cabin.add(house);
    const refl = new THREE.Mesh(new THREE.BoxGeometry(.03, .5, .03), basic(hdr('#ffcc1a', 1.4))); refl.scale.set(.8, .3, .8); refl.position.set(s * .145, -.03, -.02); house.add(refl);
    cabin.userData.side.push(sm2); }
}
// our own headlights (lighting the road ahead)
const ourBeams = []; for (const s of [-1, 1]) { const sp = new THREE.SpotLight('#fff3dc', 30, 120, .36, .6, 1.0); sp.position.set(LANE_L + s * .6, .7, -2.1); sp.target.position.set(LANE_L + s * .4, 0, -40); scene.add(sp, sp.target); ourBeams.push(sp); }

// ---------- props ----------
const props = new THREE.Group(); scene.add(props);
const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 32), std('#6b4a2c', .2, .1, { emissive: '#3a2614', emissiveIntensity: .6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); puddle.rotation.x = -Math.PI / 2; props.add(puddle);
const tri = new THREE.Group(); { const s = new THREE.Shape(); s.moveTo(-.35, 0); s.lineTo(.35, 0); s.lineTo(0, .6); s.lineTo(-.35, 0); const h = new THREE.Path(); h.moveTo(-.2, .08); h.lineTo(.2, .08); h.lineTo(0, .43); h.lineTo(-.2, .08); s.holes.push(h);
  tri.add(new THREE.Mesh(new THREE.ShapeGeometry(s), basic(hdr('#ff3a2a', 1.4), { side: THREE.DoubleSide }))); tri.scale.setScalar(1.6); } props.add(tri);
const bales = new THREE.Group(); { const m = std('#c9a446', 1); [[0, .45, 0], [1.25, .45, 0], [-1.25, .45, 0], [.6, 1.35, 0], [-.6, 1.35, 0], [0, .45, 1.1], [1.25, .45, 1.1], [-1.25, .45, 1.1]].forEach(p => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, .9, 1), m); b.position.set(...p); bales.add(b); }); } props.add(bales);
function burst(n, color, size, seed) { const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(size, 0), std(color, .9), n); m.frustumCulled = false; const r = rnd(seed);
  m.userData.p = Array.from({ length: n }, () => ({ v: [(r() - .5) * 2, r(), (r() - .5) * 2], s: .5 + r() })); props.add(m); return m; }
const mudB = burst(260, '#5a3b20', .2, 11), hayB = burst(110, '#d8b650', .15, 12), gravB = burst(80, '#7c6c58', .09, 13);
function runBurst(m, b, t) { const on = b && t >= b.t0 && t < b.t0 + (b.life || 1.6); m.visible = !!on; if (!on) return; const u = t - b.t0, sp = b.spread || [4, 6, 4], v0 = b.vel || [0, 0, 0];
  m.userData.p.forEach((p, i) => { dummy.position.set(b.at[0] + (v0[0] + p.v[0] * sp[0]) * u, Math.max(0, b.at[1] + (v0[1] + p.v[1] * sp[1]) * u - 4.9 * u * u), b.at[2] + (v0[2] + p.v[2] * sp[2]) * u);
    dummy.scale.setScalar(p.s * (b.scale || 1)); dummy.rotation.set(u * 3 + i, u * 2, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }); m.instanceMatrix.needsUpdate = true; }

// ---------- per-frame ----------
let glowK = 1;
function placeCar(g, c, t) {
  g.visible = true; const p = kv(c.pos, t, [0, 0, 0]); g.position.set(p[0], p[1] || 0, p[2]); g.rotation.set(kf(c.pitch, t, 0), kf(c.yaw, t, 0), kf(c.roll, t, 0)); const u = g.userData;
  const br = kf(c.brake, t, 0); for (const tl of u.tail || []) tl.material.color.copy(hdr('#ff0a0a', (u.tail.length === 1 ? .9 : 1.4) + br * 1.6)); for (const gl of u.tailGlow || []) gl.scale.setScalar((1.3 + br * 1.6) * glowK);
  const hb = kf(c.high, t, 0), blink = c.flash ? (Math.floor(t * c.flash) % 2 ? 1 : .1) : 1, hk = hb * blink;
  for (const h of u.heads || []) { h.scale.setScalar((1.4 + hk * 2.6) * glowK); h.material.color.copy(hdr('#eef2ff', .9 + hk * 2.2)); }
  if (u.beam) u.beam.intensity = hk * 60;
  if (u.hazards) { const on = c.hazards && Math.floor(t * 2.6) % 2 === 0; u.hazards.forEach(h => h.visible = !!on); }
  if (u.mud) { const m = kf(c.mud, t, 0); u.mud.material.opacity = m * .85; u.mudTop.material.opacity = m * .95; }
  if (u.hay) u.hay.visible = !!c.hay; if (u.spoiler) u.spoiler.rotation.x = c.droop ? -.45 : 0;
  if (u.wipers) u.wipers.forEach((w, i) => w.rotation.y = c.wipers ? Math.sin(t * 16 + i) * .9 : 0);
  if (u.arm) { u.arm.visible = !!c.arm; u.arm.rotation.z = c.arm ? Math.sin(t * 6) * .07 : 0; }
  if (u.flame) { const f = kf(c.flame, t, 0); u.flame.visible = f > .02; u.flame.scale.setScalar(.2 + f * 1.6); }
}
// light glows only show on the side they face (headlights forward, tail lights backward)
const _f = new THREE.Vector3(), _d = new THREE.Vector3();
function faceGlows(eye) { for (const k in cars) { const g = cars[k]; if (!g.visible) continue; const u = g.userData; _f.set(0, 0, -1).applyQuaternion(g.quaternion); _d.copy(eye).sub(g.position);
  const front = _f.dot(_d) > 0; for (const h of u.heads || []) h.visible = front; for (const tg of u.tailGlow || []) tg.visible = !front; } }
function renderMirror(mr, pos, look) { faceGlows(pos); mr.cam.position.copy(pos); mr.cam.lookAt(look); cabin.visible = false; renderer.setRenderTarget(mr.rt); renderer.render(scene, mr.cam); renderer.setRenderTarget(null); cabin.visible = true; }
const v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
// view: {rig, cam:{pos,look,fov,roll}, speed, cars:[...], wheel, hands, beams, puddle, tri, bales, mudBurst, hayBurst, gravelBurst, bloom, exposure}
export function render(view, t, opts = {}) {
  const v = view || {}, dist = (v.speed ?? 26) * t; scrollWorld(dist);
  glowK = v.glow ?? 1; for (const k in cars) cars[k].visible = false; for (const c of v.cars || []) placeCar(cars[c.type], c, t);
  puddle.visible = !!v.puddle; if (v.puddle) { const p = kv(v.puddle.pos, t); puddle.position.set(p[0], .04, p[2]); const s = v.puddle.scale || [2.4, 7]; puddle.scale.set(s[0], s[1], 1); }
  tri.visible = !!v.tri; if (v.tri) { const p = kv(v.tri, t); tri.position.set(p[0], 0, p[1]); }
  bales.visible = !!v.bales; if (v.bales) { const p = kv(v.bales, t); bales.position.set(p[0], 0, p[1]); }
  runBurst(mudB, v.mudBurst, t); runBurst(hayB, v.hayBurst, t); runBurst(gravB, v.gravelBurst, t);
  const rigName = v.rig || 'pov', inCab = v.cabin ?? /pov|face|Mirror/.test(rigName); cabin.visible = inCab;
  cabin.userData.wheelInner.rotation.z = kf(v.wheel, t, 0); for (const h of cabin.userData.hands) h.visible = v.hands !== false;
  ourBeams.forEach(b => b.intensity = v.beams === false ? 0 : (v.beamK ?? 1) * 30); glowK = v.glow ?? 1;
  const cam = Object.assign({}, RIG[rigName] || RIG.pov, v.cam || {}); camera.fov = cam.fov || 55; camera.updateProjectionMatrix();
  const cp = kv(cam.pos, t), cl = kv(cam.look, t); camera.position.set(...cp); camera.up.set(0, 1, 0); camera.lookAt(...cl); if (cam.roll) camera.rotateZ(kf(cam.roll, t));
  faceGlows(camera.position);
  if (inCab) { renderMirror(cabin.userData.rv, v3.set(LANE_L, 1.32, -.6), v4.set(LANE_L, 1.05, 60));
    [-1, 1].forEach((s, i) => { const lk = (s < 0 ? v.mirrorLookL : v.mirrorLookR) || [LANE_L + s * 2.4, .8, 40]; renderMirror(cabin.userData.side[i], v3.set(LANE_L + s * 1.0, 1.1, -.9), v4.set(...kv(lk, t))); }); }
  renderer.toneMappingExposure = v.exposure ?? 1; bloom.strength = v.bloom ?? .9;
  if (opts.splitFg) fgParts.forEach(p => p.visible = false);
  composer.render(); if (!opts.splitFg) return renderer.domElement;
  fgParts.forEach(p => p.visible = true); bgCtx.clearRect(0, 0, W, H); bgCtx.drawImage(renderer.domElement, 0, 0); return bgCopy;
}
// foreground pass (wheel + hands only, transparent), same camera as the last render(): drawn over the 2D character in face shots
export function renderFg() {
  const bg = scene.background, fog = scene.fog, keep = new Set(), saved = [];
  fgParts.forEach(p => p.traverse(o => keep.add(o)));
  scene.traverse(o => { if ((o.isMesh || o.isSprite || o.isPoints) && !keep.has(o)) { saved.push([o, o.visible]); o.visible = false; } });
  scene.background = null; renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
  for (const [o, was] of saved) o.visible = was; scene.background = bg; scene.fog = fog; return renderer.domElement;
}
// camera rigs in world space (our car at x = LANE_L, driver at DRV)
export const RIG = {
  pov: { pos: [DRV, 1.2, .06], look: [DRV + .25, 1.02, -40], fov: 62 },
  face: { pos: [DRV, 1.12, -.5], look: [DRV, 1.04, 2], fov: 58 },
  faceWide: { pos: [DRV, 1.16, -.8], look: [DRV, 1.0, 2], fov: 64 },
  rearMirror: { pos: [LANE_L - .12, 1.26, -.3], look: [LANE_L, 1.32, -.62], fov: 32 },
  sideMirror: { pos: [LANE_L - .72, 1.16, -.42], look: [LANE_L - 1.0, 1.1, -.9], fov: 30 },
  sideMirrorR: { pos: [LANE_L + .62, 1.16, -.4], look: [LANE_L + 1.0, 1.1, -.9], fov: 26 },
  chase: { pos: [LANE_L - .5, 4.2, 9], look: [LANE_L + 1, .8, -12], fov: 50 },
};
export const LANES = { L: LANE_L, R: LANE_R, DRV };
// world point -> window pixel, using the camera of the last render()
export function project(p) { const v = new THREE.Vector3(...p).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
window.Stage3D = { render, renderFg, project, kf, kv, RIG, LANES, W, H, _scene: scene, _cars: cars, _cabin: cabin, THREE };
window.dispatchEvent(new Event('stage3d-ready'));
