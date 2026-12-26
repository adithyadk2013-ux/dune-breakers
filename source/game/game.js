{
'use strict';
const $ = id => document.getElementById(id);
const fail = m => { $('fail').hidden = false; $('fail').textContent = m; $('start').textContent = 'Cannot start'; };
if (!window.THREE || !window.makeLook || !window.makeNet) fail('The 3D library did not load. Check your connection and reload.');
else try { boot(); } catch (e) { console.error(e); fail('This browser could not start 3D graphics. Turn on hardware acceleration or try another browser.'); }

function boot() {
const T = THREE, { sin, cos, abs, min, max, sqrt, floor, PI, exp, hypot, atan2 } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const wrapA = a => atan2(sin(a), cos(a));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Tuning ---------- */
const LAPS = 3, RW = 9.5 /* road half width */, HALF = 520, GRAV = 24;
const TOP = 54, ACCEL = 25, BOOST_TOP = 72;
const LEVELS = [['Easy', .82], ['Normal', .96], ['Hard', 1.1]];
const PAINTS = [['Vermilion', '#e8432c'], ['Turquoise', '#17a99b'], ['Bone', '#f3e6cd'], ['Marigold', '#f2a71b'], ['Violet', '#7a4bb0'], ['Cobalt', '#2a62c9']];
const NAMES = ['Sidewinder', 'Coyote', 'Mirage', 'Scorpion', 'Haboob'];
const STAGES = [
  { id: 'canyon', name: 'Red Canyon', seed: 7, mesas: 58, dune: 10, arch: .3, balloons: 0,
    crack: 1, top: '#a5835c', mid: '#cfa673', hor: '#edc48d', glow: '#ffd08a', sand: '#c97f4d', sand2: '#ab5a33', road: '#a04c2c', rock: '#96421f', rock2: '#d08a55', plant: '#5d6b40',
    skyI: 1.55, glowI: 1.7, gndI: .75, expo: 1.12, grade: '#fff6ea', rays: .26, haze: .5, cloud: .2, dustL: 1.15, sun: [-.75, .36, .5], sunI: 6.2, light: '#ffd0a2', fog: [180, 1350],
    pts: [[0,-330],[170,-345],[310,-280],[335,-130],[215,-45],[235,90],[365,190],[300,335],[130,350],[45,225],[-75,175],[-165,300],[-310,315],[-385,175],[-265,55],[-330,-90],[-385,-230],[-255,-340],[-120,-305]], jumps: [.13, .47, .72] },
  { id: 'salt', name: 'Salt Flats', seed: 21, mesas: 20, dune: 6, arch: .62, balloons: 3,
    crack: .6, top: '#1d58a6', mid: '#79a9d4', hor: '#d5dfe4', glow: '#fff0d6', sand: '#d2b98c', sand2: '#b3925f', road: '#957a55', rock: '#7f5a3e', rock2: '#c09a72', plant: '#66724a',
    skyI: 1.15, glowI: 1.5, gndI: .9, expo: 1.08, grade: '#fffaf2', rays: 0, haze: 1.6, cloud: .47, dustL: 1.25, sun: [.5, .62, -.4], sunI: 6.2, light: '#fff0da', fog: [220, 2300],
    pts: [[0,-360],[200,-360],[370,-300],[390,-120],[250,-70],[90,-150],[-20,-40],[80,80],[260,80],[370,190],[290,340],[90,340],[-90,250],[-230,340],[-375,260],[-350,80],[-210,0],[-240,-140],[-375,-210],[-310,-345],[-150,-370]], jumps: [.08, .36, .6, .86] },
  { id: 'night', name: 'Midnight Dunes', seed: 44, mesas: 16, dune: 15, arch: .5, balloons: 0, night: true,
    crack: .5, top: '#0e1a3a', mid: '#1c2c50', hor: '#3d4d70', glow: '#b9c8ec', sand: '#b99a78', sand2: '#96775a', road: '#7d6650', rock: '#6e4a3a', rock2: '#a5826a', plant: '#55644a',
    skyI: .55, glowI: .32, gndI: .05, expo: 3.1, grade: '#eef3ff', rays: .1, haze: 0, cloud: .36, dustL: .16, sun: [.6, .42, .6], sunI: 1.15, light: '#a9c0ff', fog: [140, 1500],
    pts: [[0,-300],[150,-370],[330,-330],[390,-180],[300,-50],[380,90],[330,270],[170,300],[110,160],[-10,60],[-120,150],[-90,310],[-250,370],[-385,270],[-370,100],[-230,20],[-250,-120],[-385,-220],[-290,-350],[-130,-280]], jumps: [.2, .42, .55, .9] }
];

/* ---------- Saved choices ---------- */
let save = { stage: 0, level: 1, paint: 1, model: 0, name: '', mute: false, best: {} };
try { save = Object.assign(save, JSON.parse(localStorage.getItem('dune-breakers') || '{}')); } catch (e) {}
const keep = () => { try { localStorage.setItem('dune-breakers', JSON.stringify(save)); } catch (e) {} };
save.stage = clamp(save.stage | 0, 0, 2); save.level = clamp(save.level | 0, 0, 2); save.paint = clamp(save.paint | 0, 0, 5); save.model = clamp(save.model | 0, 0, 3); save.name = String(save.name || '').slice(0, 16);
const esc = t => String(t).replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';'), acct = window.Account, myName = () => acct ? acct.user ? acct.user.name : 'Guest' : save.name.trim() || 'Racer';
// Each account keeps its own best laps on this device; guests share one set
const bests = () => acct && acct.user ? (save.acc = save.acc || {})[acct.user.uid] || (save.acc[acct.user.uid] = {}) : save.best;

/* ---------- Renderer ---------- */
const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
let pr = min(devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .3, 4000);
scene.fog = new T.Fog(0xffffff, 200, 1200);
const sun = new T.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; sun.shadow.radius = 2.2;
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 480 });
scene.add(sun, sun.target);
const L3 = makeLook(T, renderer), { merge, box, cyl, rod, std } = L3;
const resize = () => { const w = innerWidth || 1, h = innerHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

/* ---------- Noise and geometry helpers ---------- */
let S, seed = 1;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = floor(x), j = floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const C = c => new T.Color(c);
const dummy = new T.Object3D();
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

/* ---------- Track ---------- */
const N = 1200, CELL = 10, GN = 130, GO = -650;
const tx = new Float32Array(N), tz = new Float32Array(N), dx = new Float32Array(N), dz = new Float32Array(N), kur = new Float32Array(N), jmp = new Float32Array(N);
const grid = new Int16Array(GN * GN); let DS = 2, len = 0;
const mod = i => ((i % N) + N) % N;
function buildTrack() {
  const curve = new T.CatmullRomCurve3(S.pts.map(p => new T.Vector3(p[0], 0, p[1])), true, 'centripetal');
  curve.arcLengthDivisions = 3000; len = curve.getLength(); DS = len / N;
  const ps = curve.getSpacedPoints(N);
  for (let i = 0; i < N; i++) { tx[i] = ps[i].x; tz[i] = ps[i].z; }
  for (let i = 0; i < N; i++) { const a = mod(i - 1), b = mod(i + 1), x = tx[b] - tx[a], z = tz[b] - tz[a], l = hypot(x, z); dx[i] = x / l; dz[i] = z / l; }
  for (let i = 0; i < N; i++) { const a = mod(i - 4), b = mod(i + 4); kur[i] = (dz[a] * dx[b] - dx[a] * dz[b]) / (8 * DS); } // + is a left bend
  jmp.fill(0);
  for (const j of S.jumps) { // slide each jump to the straightest nearby spot
    let bi = 0, bv = 9; for (let o = -45; o <= 45; o++) { let k = 0; for (let q = -8; q < 24; q++) k = max(k, abs(kur[mod(floor(j * N) + o + q)])); if (k < bv) { bv = k; bi = floor(j * N) + o; } }
    for (let q = 0; q <= 13; q++) { const s = q * DS; jmp[mod(bi + q)] = s < 20 ? 2.7 * (s / 20) ** 1.5 : max(0, 2.7 * (1 - (s - 20) / 6)); }
  }
  for (let a = 0; a < GN; a++) for (let b = 0; b < GN; b++) {
    const x = GO + (a + .5) * CELL, z = GO + (b + .5) * CELL; let bd = 1e12, bi = 0;
    for (let i = 0; i < N; i += 2) { const d = (tx[i] - x) ** 2 + (tz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    grid[a * GN + b] = bi;
  }
}
const nr = { i: 0, f: 0, d: 0, lat: 0 };
function near(x, z, from, span) {
  if (from === undefined) { from = grid[clamp(floor((x - GO) / CELL), 0, GN - 1) * GN + clamp(floor((z - GO) / CELL), 0, GN - 1)]; span = 6; }
  let bd = 1e12, bi = 0;
  for (let o = -span; o <= span; o++) { const i = mod(from + o), d = (tx[i] - x) ** 2 + (tz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  const ex = x - tx[bi], ez = z - tz[bi];
  nr.i = bi; nr.f = clamp((ex * dx[bi] + ez * dz[bi]) / DS, -.6, .6); nr.lat = -ex * dz[bi] + ez * dx[bi]; nr.d = max(abs(nr.lat), sqrt(bd) - DS); // lat: + is right of centre
  return nr;
}
const base = (x, z) => (noise(x / 170 + 9, z / 170 + 4) - .5) * 26 + (noise(x / 60, z / 60) - .5) * 3;
function dune(x, z) {
  const w = noise(x / 90, z / 90) * 5, r = 1 - abs(sin(x * .021 + z * .012 + w)), q = 1 - abs(sin(x * .006 - z * .017 + w * .6 + 2));
  return S.dune * (r ** 1.7 + .55 * q ** 2) * (.35 + noise(x / 140 + 50, z / 140) * 1.1) + noise(x / 22, z / 22) * .8;
}
function ground(x, z, mesh) {
  const n = near(x, z), d = n.d, w = smooth(RW + 3, RW + 46, d);
  let h = base(x, z) + dune(x, z) * w + 1.1 * smooth(RW, RW + 5, d) * (1 - smooth(RW + 6, RW + 15, d));
  if (mesh) return h - 1.1 * (1 - smooth(RW, RW + 6, d));
  if (d < RW + 6) { const g = n.i, u = n.f < 0 ? mod(g - 1) : mod(g + 1); h += lerp(jmp[g], jmp[u], abs(n.f)) * (1 - smooth(RW, RW + 6, d)); }
  return h;
}

/* ---------- World ---------- */
let world, solids = [], cacti = [], cans = [], cactusMesh, canMesh, balloons = [];
const sky = new T.Mesh(new T.SphereGeometry(10, 48, 32), L3.skyMat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
const plain = std({ roughness: .6 });
const add = (g, m, cast = true, recv = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; world.add(o); return o; };
const inst = (g, m, n, cast = true) => { const o = new T.InstancedMesh(g, m, n); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; world.add(o); return o; };

function buildWorld() {
  S = STAGES[save.stage]; seed = S.seed; const R = rng(S.seed);
  if (world) { scene.remove(world); world.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.material.map && o.material.map.dispose(); o.material.dispose(); } }); }
  world = new T.Group(); scene.add(world); solids = []; cacti = []; cans = []; balloons = [];
  buildTrack();
  [scene.fog.near, scene.fog.far] = S.fog; L3.environment(scene, S);
  sun.color.set(S.light); sun.intensity = S.sunI;

  // Terrain: dense inside the circuit, stretched towards the horizon.
  const G = 300, pos = new Float32Array((G + 1) ** 2 * 3), col = new Float32Array((G + 1) ** 2 * 3), idx = [], c1 = C(S.sand), c2 = C(S.sand2), c = new T.Color();
  const map = i => { const v = i / G * 2 - 1; return v * HALF + Math.sign(v) * abs(v) ** 7 * 1700; };
  for (let a = 0, p = 0; a <= G; a++) for (let b = 0; b <= G; b++, p += 3) {
    const x = map(a), z = map(b), h = ground(x, z, true); pos[p] = x; pos[p + 1] = h; pos[p + 2] = z;
    c.copy(c2).lerp(c1, clamp((h - base(x, z)) / S.dune * .7 + noise(x / 35, z / 35) * .6, 0, 1)); c.toArray(col, p);
    if (a < G && b < G) { const q = a * (G + 1) + b; idx.push(q, q + 1, q + G + 1, q + 1, q + G + 2, q + G + 1); }
  }
  let g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  add(g, L3.terrainMat);

  // Road ribbon
  const L = [-RW - 6.5, -RW - 5, -RW - 3, -RW - 1, -RW + 1, -6, -4, -2, 0, 2, 4, 6, RW - 1, RW + 1, RW + 3, RW + 5, RW + 6.5], W = L.length, rp = [], rc = [], rl = [], ri = [];
  for (let i = 0; i <= N; i++) for (let l = 0; l < W; l++) {
    const k = mod(i), x = tx[k] - dz[k] * L[l], z = tz[k] + dx[k] * L[l], edge = l === 0 || l === W - 1, h = ground(x, z);
    rp.push(x, h + (edge ? -1 : .03), z); rl.push(L[l], i * DS);
    c.copy(c2).lerp(c1, clamp((h - jmp[k] - base(x, z)) / S.dune * .7 + noise(x / 35, z / 35) * .6, 0, 1)); rc.push(c.r, c.g, c.b);
    if (i < N && l < W - 1) { const q = i * W + l; ri.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); }
  }
  g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); g.setAttribute('color', new T.Float32BufferAttribute(rc, 3)); g.setAttribute('lane', new T.Float32BufferAttribute(rl, 2)); g.setIndex(ri); g.computeVertexNormals();
  if (g.attributes.normal.getY(5) < 0) { for (let i = 0; i < ri.length; i += 3) [ri[i], ri[i + 1]] = [ri[i + 1], ri[i]]; g.setIndex(ri); g.computeVertexNormals(); }
  add(g, L3.roadMat, false);

  // Mesas: some crowd the road, others stand on the horizon
  for (let k = 0, tries = 0; k < S.mesas && tries < 4000; tries++) {
    const far = k > S.mesas * .55, an = R() * PI * 2, ds = far ? 640 + R() * 520 : R() * 480, x = cos(an) * ds, z = sin(an) * ds, r = far ? 50 + R() * 90 : 12 + R() * 22, d = near(x, z).d;
    if (!far && d < r * 1.65 + RW + 9 || solids.some(s => hypot(s.x - x, s.z - z) < s.r + r * 1.3)) continue;
    const o = add(L3.mesaGeo(R, noise, r, far ? 60 + R() * 110 : r * (1 + R() * 1.1), far), L3.rockMat, !far); o.position.set(x, ground(x, z) - 5, z); if (far) { o.rotation.y = atan2(x, z); o.scale.x = 1.2 + R() * 1.5; }
    solids.push({ x, z, r: r * 1.3 }); k++;
  }
  // Rock arch over the road
  {
    let i = floor(S.arch * N), bk = 9; for (let o = -50; o < 50; o++) { const q = mod(floor(S.arch * N) + o); if (abs(kur[q]) + jmp[q] < bk) { bk = abs(kur[q]) + jmp[q]; i = q; } }
    const o = add(L3.archGeo(noise, RW + 9, 5.4), L3.rockMat); o.position.set(tx[i], base(tx[i], tz[i]) - 1, tz[i]); o.rotation.y = atan2(dx[i], dz[i]);
    for (const s of [-1, 1]) solids.push({ x: tx[i] - dz[i] * s * (RW + 9), z: tz[i] + dx[i] * s * (RW + 9), r: 5.5 });
  }
  const scatter = (n, lo, hi, fn) => { for (let k = 0, t = 0; k < n && t < n * 30; t++) {
    const i = floor(R() * N), s = R() < .5 ? -1 : 1, l = s * (RW + lo + R() ** 1.6 * hi), x = tx[i] - dz[i] * l, z = tz[i] + dx[i] * l;
    if (near(x, z).d < RW + lo * .8 || solids.some(q => hypot(q.x - x, q.z - z) < q.r + 2)) continue; fn(k++, x, z); } };
  const put = (m, k, x, y, z, sx, sy, sz, ry = R() * 7) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix); };
  // Boulders
  const rocks = [0, 1, 2, 3].map(() => { const m = inst(L3.boulderGeo(R), L3.rockMat, 50); m.count = 0; return m; });
  scatter(200, 6, 95, (k, x, z) => { const r = .5 + R() ** 3 * 3.6, m = rocks[k % 4]; put(m, m.count++, x, ground(x, z) + r * .12, z, r, r * (.6 + R() * .5), r); if (r > 1.1) solids.push({ x, z, r }); });
  const peb = [0, 1].map(() => { const m = inst(L3.boulderGeo(R, 8, 6), L3.rockMat, 1300, false); m.count = 0; return m; });
  scatter(2600, 0, 34, (k, x, z) => { const r = .05 + R() ** 4 * .32, m = peb[k % 2]; put(m, m.count++, x, ground(x, z) + r * .2, z, r, r * .75, r); });
  // Saguaros
  cactusMesh = inst(L3.cactusGeo(S.plant), L3.plantMat, 210);
  scatter(210, 4, 80, (k, x, z) => { const s = .6 + R() * .75, o = { k, x, z, y: ground(x, z) - .1, s, ry: R() * 7, fall: 0, dir: 0 }; cacti.push(o); put(cactusMesh, k, x, o.y, z, s, s * (.85 + R() * .3), s, o.ry); }); cactusMesh.count = cacti.length;
  // Dry scrub
  const scrub = [0, 1, 2].map(() => { const m = inst(L3.scrubGeo(R, S.plant, '#a08a5c'), L3.dryMat, 420, false); m.count = 0; return m; });
  scatter(1260, 1, 62, (k, x, z) => { const s = .5 + R() * 1.1, m = scrub[k % 3]; put(m, m.count++, x, ground(x, z) - .03, z, s, s * (.7 + R() * .5), s); });
  // Pennants along the edge
  const NF = 84, pole = inst(merge([[cyl(.045, .07, 5.2, 8), '#33241d', 0, 2.6], [cyl(.075, .075, .12, 8), '#6b4a38', 0, 2.2], [cyl(.075, .075, .12, 8), '#6b4a38', 0, 4.1]]), plain, NF), fl = new T.BufferGeometry();
  { const P = [], I = []; for (let a = 0; a <= 12; a++) for (let b = 0; b <= 6; b++) { const u = a / 12, v = b / 6, len = 2.5 + noise(v * 9, 3) * .7 - (b % 2) * .22; P.push(u * len, 5 - v * 1.65 - u * u * .35, sin(u * 6 + v * 1.4) * .2 * u); if (a < 12 && b < 6 && !(a > 9 && (b === 2 || b === 4) && a % 2)) { const q = a * 7 + b; I.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); } } fl.setAttribute('position', new T.Float32BufferAttribute(P, 3)); fl.setIndex(I); fl.computeVertexNormals(); }
  const flag = inst(fl, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .9 }), NF);
  for (let k = 0; k < NF; k++) { const i = floor(k / NF * N), s = k % 2 ? 1 : -1, l = s * (RW + 2.2), x = tx[i] - dz[i] * l, z = tz[i] + dx[i] * l, y = ground(x, z) - .1; put(pole, k, x, y, z, 1, 1, 1); put(flag, k, x, y, z, 1, 1, 1, atan2(dx[i], dz[i]) + 1.2); flag.setColorAt(k, C(k % 4 < 2 ? '#d8541c' : '#c9a24a')); }
  // Chevron boards on the outside of sharp bends
  const chev = canvasTex(256, 128, (q, w, h) => { q.fillStyle = '#fff2dc'; q.fillRect(0, 0, w, h); q.fillStyle = '#c92f1c'; for (let i = 0; i < 3; i++) { const x = 18 + i * 78; q.beginPath(); q.moveTo(x, 12); q.lineTo(x + 30, 12); q.lineTo(x + 66, 64); q.lineTo(x + 30, 116); q.lineTo(x, 116); q.lineTo(x + 36, 64); q.fill(); } });
  const bm = new T.MeshStandardMaterial({ map: chev, side: T.DoubleSide, emissive: 0xffffff, emissiveMap: chev, roughness: .55, emissiveIntensity: S.night ? .1 : 0 });
  for (let i = 0, last = -99; i < N; i++) if (abs(kur[i]) > .0125 && i - last > 9) {
    last = i; const s = kur[i] > 0 ? 1 : -1, l = s * (RW + 4.5), x = tx[i] - dz[i] * l, z = tz[i] + dx[i] * l; if (near(x, z).d < RW + 2) continue;
    const o = add(new T.PlaneGeometry(3.6, 1.8), bm); o.userData.own = true; o.position.set(x, ground(x, z) + 1.7, z); o.rotation.y = atan2(-dx[i], -dz[i]) - s * -.35; if (s > 0) o.scale.x = -1;
  }
  // Start gate and line
  {
    const y = ground(tx[0], tz[0]), ry = atan2(dx[0], dz[0]), gate = new T.Group(), w = RW + 2.5;
    const tr = []; for (const s of [-1, 1]) { for (const [a, b] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) tr.push([rod([s * w + a, 0, b], [s * w + a, 8.6, b], .06), '#b9bcc0']); for (let i = 0; i < 9; i++) { const y0 = i * .95, y1 = y0 + .95, d = i % 2 ? 1 : -1; for (const b of [-.5, .5]) tr.push([rod([s * w - .5 * d, y0, b], [s * w + .5 * d, y1, b], .032, 6), '#a5a8ac'], [rod([s * w + b, y0, -.5 * d], [s * w + b, y1, .5 * d], .032, 6), '#a5a8ac']); } }
    for (const y of [8.6, 7.9]) for (const b of [-.5, .5]) tr.push([rod([-w - .5, y, b], [w + .5, y, b], .06), '#b9bcc0']); for (let i = 0; i < 24; i++) { const a = -w + i * w / 12, d = i % 2; tr.push([rod([a, d ? 7.9 : 8.6, -.5], [a + w / 12, d ? 8.6 : 7.9, -.5], .032, 6), '#a5a8ac']); }
    const legs = new T.Mesh(merge(tr), std({ metalness: .8, roughness: .45 })), feet = new T.Mesh(merge([[box(2, .8, 2), '#8f8b84', -w, .2], [box(2, .8, 2), '#8f8b84', w, .2]]), std({})); feet.castShadow = true; gate.add(feet);
    const ban = canvasTex(1024, 128, (q, a, b) => { q.fillStyle = '#35121c'; q.fillRect(0, 0, a, b); q.fillStyle = '#fff2dc'; q.font = 'italic 800 104px "Barlow Condensed","Arial Narrow",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('DUNE BREAKERS', a / 2, b / 2 + 6); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { q.fillRect(i * 32, j * 32, 32, 32); q.fillRect(a - 32 - i * 32, j * 32, 32, 32); } });
    const bn = new T.Mesh(new T.BoxGeometry(w * 2 - 1, 2.6, .3), new T.MeshStandardMaterial({ map: ban, emissive: 0xffffff, emissiveMap: ban, roughness: .8, emissiveIntensity: S.night ? .22 : 0 })); bn.position.y = 6.55; bn.userData.own = true;
    legs.castShadow = bn.castShadow = true; gate.add(legs, bn); gate.position.set(tx[0], y - .3, tz[0]); gate.rotation.y = ry; world.add(gate);
    const chk = canvasTex(256, 32, (q, a, b) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { q.fillStyle = (i + j) % 2 ? '#fff2dc' : '#35121c'; q.fillRect(i * 16, j * 16, 16, 16); } });
    const lg = new T.PlaneGeometry(RW * 2, 2.4, 14, 2); lg.rotateX(-PI / 2); lg.rotateY(ry); const lp = lg.attributes.position; for (let v = 0; v < lp.count; v++) lp.setY(v, ground(lp.getX(v) + tx[0], lp.getZ(v) + tz[0]) + .09);
    const ln = add(lg, new T.MeshStandardMaterial({ map: chk, polygonOffset: true, polygonOffsetFactor: -3 }), false); ln.userData.own = true; ln.position.set(tx[0], 0, tz[0]);
    for (const s of [-1, 1]) solids.push({ x: tx[0] - dz[0] * s * w, z: tz[0] + dx[0] * s * w, r: 1.2 });
  }
  // Nitro canisters
  const CG = 8; canMesh = inst(merge([[cyl(.3, .3, 1.05, 24), '#1f9d92'], [new T.SphereGeometry(.3, 24, 12), '#1f9d92', 0, .52], [cyl(.09, .11, .3, 14), '#c9ccd0', 0, .9], [cyl(.305, .305, .16, 24), '#e8e4da', 0, .12], [cyl(.12, .12, .05, 14), '#b83222', 0, 1.06]]), std({ roughness: .28, metalness: .55, emissive: 0x0f7f74, emissiveIntensity: .35 }), CG * 3);
  for (let q = 0; q < CG; q++) { const i = floor((q + .6) / CG * N), s = (q % 3 - 1) * 4; for (let j = -1; j < 2; j++) { const l = s + j * 2.4, x = tx[i] - dz[i] * l, z = tz[i] + dx[i] * l; cans.push({ x, z, y: ground(x, z) + 1.2, off: 0 }); } }
  // Balloons
  for (let k = 0; k < S.balloons; k++) {
    const pf = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pf.push(new T.Vector2(max(.8, 9 * sin(PI * t ** 1.45)), t * 22)); }
    const lg = new T.LatheGeometry(pf, 48).toNonIndexed(), kk = [], ca = C(PAINTS[[0, 1, 3, 4, 5][k % 5]][1]), cb = C('#fff2dc'); for (let v = 0; v < lg.attributes.position.count; v++) { const t = floor(v / 144) % 6 < 3 ? ca : cb; kk.push(t.r, t.g, t.b); }
    lg.setAttribute('color', new T.Float32BufferAttribute(kk, 3));
    const o = add(lg, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }), false, false), bk = new T.Mesh(box(1.8, 1.4, 1.8), new T.MeshStandardMaterial({ color: '#6b4a30' })); bk.position.y = -4; o.add(bk);
    const a = k * 2.4 + 1, d = 200 + k * 60; o.position.set(cos(a) * d, 75 + k % 3 * 28, sin(a) * d); balloons.push(o);
  }
  skids.clear(); drawMap(); headlight.visible = !!S.night;
}

/* ---------- Trucks ---------- */
const RIDE = .55;
const flameGeo = new T.ConeGeometry(.09, 1.5, 12).rotateX(-PI / 2).translate(0, 0, -.72), flameMat = new T.MeshBasicMaterial({ color: new T.Color(9, 5.6, 2), transparent: true, opacity: .75, blending: T.AdditiveBlending, depthWrite: false });
const cars = [];
for (let n = 0; n < 6; n++) {
  const o = new T.Group(), body = new T.Group(), shell = new T.Mesh(L3.shellGeo), tail = new T.Mesh(L3.tailGeo, L3.tailMat), lamp = new T.Mesh(L3.lampGeo, L3.lampMat), parts = [];
  shell.castShadow = shell.receiveShadow = true; body.add(shell, lamp, tail); for (const [g, m] of [[L3.glassGeo, L3.glassMat], [L3.trimGeo, L3.trimMat], [L3.metalGeo, L3.metalMat]]) { const q = new T.Mesh(g, m); q.castShadow = q.receiveShadow = true; body.add(q); parts.push(q); }
  const fl = [0, 1, 2, 3].map(() => { const f = new T.Mesh(flameGeo, flameMat); body.add(f); return f; });
  const wheels = [[.98, 1.45], [-.98, 1.45], [.98, -1.45], [-.98, -1.45]].map(([x, z]) => { const h = new T.Group(), w = new T.Group(), ty = new T.Mesh(L3.tyreGeo, L3.rubberMat), rm = new T.Mesh(L3.rimGeo, L3.metalMat); ty.castShadow = ty.receiveShadow = true; w.add(ty, rm); h.position.set(x, RIDE, z); h.add(w); o.add(h); return { h, w, x, z, t: 0 }; });
  o.add(body); scene.add(o);
  cars.push({ n, o, body, shell, lamp, parts, own: true, ai: n - 1, peer: null, gone: false, tail, fl, wheels, name: n ? NAMES[n - 1] : 'You', up: new T.Vector3(0, 1, 0), sk: [null, null] });
}
const headlight = new T.SpotLight('#ffe9c4', 1300, 170, .52, .75, 1.55); headlight.position.set(0, 1.5, 2.9); headlight.target.position.set(0, -1.6, 26); cars[0].o.add(headlight, headlight.target);
let M = L3.models;
function dress(c, model, paint) { // put a car in its model and colour
  const m = M[model], hex = PAINTS[paint][1], key = model + '-' + paint; if (c.key === key) return; c.key = key; c.m = m; c.color = hex;
  c.shell.geometry = m.shell; c.shell.material.dispose(); c.shell.material = L3.paintMat(hex, paint === 2 ? '#b83222' : '#ece7dc', m.st, m.rust); c.lamp.geometry = m.lamp; c.tail.geometry = m.tail; [m.glass, m.trim, m.metal].forEach((g, i) => c.parts[i].geometry = g);
  c.wheels.forEach(w => { w.x = Math.sign(w.x) * m.wx; w.h.position.x = w.x; }); c.fl.forEach((f, i) => { f.userData.on = i < m.fx.length; if (m.fx[i]) f.position.set(...m.fx[i]); });
}
function paintCars() { cars.forEach((c, i) => i ? dress(c, (save.model + i) % 4, (save.paint + i) % 6) : dress(c, save.model, save.paint)); }

/* ---------- Dust and tyre tracks ---------- */
const dust = (() => {
  const M = 1500, P = new Float32Array(M * 3), A = new Float32Array(M * 2), K = new Float32Array(M * 3), V = new Float32Array(M * 3), L = new Float32Array(M * 3); let h = 0;
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('sa', new T.BufferAttribute(A, 2)); g.setAttribute('kol', new T.BufferAttribute(K, 3));
  const Q = new Float32Array(M); for (let i = 0; i < M; i++) Q[i] = i * 2.399 % 6.283; g.setAttribute('rt', new T.BufferAttribute(Q, 1));
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 600 }, map: { value: L3.smokeT }, uSun: L3.U.uSun, uGlow: L3.U.uGlow },
    vertexShader: 'attribute vec2 sa;attribute vec3 kol;attribute float rt;uniform float px;uniform vec3 uSun,uGlow;varying float a;varying vec3 k;varying vec2 r;void main(){vec4 v=modelViewMatrix*vec4(position,1.);a=sa.y*smoothstep(1.5,7.,-v.z);vec3 d=normalize(v.xyz)*mat3(viewMatrix);k=kol+uGlow*pow(max(dot(d,uSun),0.),5.)*.35;r=vec2(cos(rt+sa.x*.12),sin(rt+sa.x*.12));gl_PointSize=min(sa.x*px/max(.1,-v.z),px*.9);gl_Position=projectionMatrix*v;vec4 q=projectionMatrix*vec4(v.xy,min(v.z+sa.x*.6,-.4),1.);gl_Position.z=q.z/q.w*gl_Position.w;}',
    fragmentShader: 'uniform sampler2D map;varying float a;varying vec3 k;varying vec2 r;void main(){vec2 p=gl_PointCoord-.5;p=vec2(p.x*r.x-p.y*r.y,p.x*r.y+p.y*r.x)+.5;vec4 t=texture2D(map,p);float q=t.a*a;if(q<.004)discard;gl_FragColor=vec4(k*t.r*(1.15-gl_PointCoord.y*.35),q);}' });
  const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o);
  return {
    add(x, y, z, vx, vy, vz, size, life, col, al = .4) { const i = h; h = (h + 1) % M; P.set([x, y, z], i * 3); V.set([vx, vy, vz], i * 3); L.set([life, life, al], i * 3); K.set([col.r, col.g, col.b], i * 3); A[i * 2] = size; A[i * 2 + 1] = al; },
    step(dt) { for (let i = 0; i < M; i++) { if (L[i * 3] <= 0) continue; L[i * 3] -= dt; const t = max(0, L[i * 3] / L[i * 3 + 1]); for (let q = 0; q < 3; q++) { P[i * 3 + q] += V[i * 3 + q] * dt; V[i * 3 + q] *= 1 - 1.4 * dt; } A[i * 2] += dt * 3.4; A[i * 2 + 1] = L[i * 3 + 2] * t * t; }
      for (const k in g.attributes) g.attributes[k].needsUpdate = true; m.uniforms.px.value = renderer.domElement.height / (2 * Math.tan(cam.fov * PI / 360)); }
  };
})();
const skids = (() => {
  const M = 2600, P = new Float32Array(M * 12), I = []; let h = 0; for (let i = 0; i < M; i++) { const q = i * 4; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(I);
  const o = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#1a0a10', transparent: true, opacity: .3, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); o.frustumCulled = false; scene.add(o);
  return { quad(a, b) { P.set(a, h * 12); P.set(b, h * 12 + 6); h = (h + 1) % M; g.attributes.position.needsUpdate = true; }, clear() { P.fill(0); g.attributes.position.needsUpdate = true; for (const c of cars) c.sk = [null, null]; } };
})();
const dustC = new T.Color();

/* ---------- Sound ---------- */
let ac, au = {};
function initAudio() {
  if (ac) { ac.resume().catch(() => {}); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); const out = ac.createGain(); out.gain.value = save.mute ? 0 : .5; out.connect(ac.destination); au.out = out;
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; au.buf = buf;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; au.lp = lp; au.eg = ac.createGain(); au.eg.gain.value = 0; lp.connect(au.eg).connect(out);
    au.osc = [['sawtooth', 1], ['square', .5], ['sawtooth', 1.51]].map(([t, r]) => { const o = ac.createOscillator(); o.type = t; o.connect(lp); o.start(); return [o, r]; });
    const nz = (f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return g; };
    au.gravel = nz(900, .6); au.boost = nz(2400, .8);
  } catch (e) { ac = null; }
}
function beep(f, t = .15, v = .25, type = 'square') { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t); o.connect(g).connect(au.out); o.start(); o.stop(ac.currentTime + t); }
function thud(v) { if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = au.buf; f.type = 'lowpass'; f.frequency.value = 320; g.gain.setValueAtTime(min(1, v), ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .3); s.connect(f).connect(g).connect(au.out); s.start(0, Math.random()); s.stop(ac.currentTime + .3); }
function engineSound(on) {
  if (!ac) return; const c = cars[0], t = ac.currentTime, v = abs(c.v), gear = min(5, floor(v / 12.5)), rev = on ? .32 + (v - gear * 12.5) / 12.5 * .55 + gear * .05 + (c.air ? .2 : 0) : 0;
  for (const [o, r] of au.osc) o.frequency.setTargetAtTime((48 + 105 * rev) * r, t, .05);
  au.lp.frequency.setTargetAtTime(300 + rev * 900 * (c.inp.gas ? 1.3 : .7), t, .06); au.eg.gain.setTargetAtTime(on ? (c.inp.gas ? .2 : .11) : 0, t, .08);
  au.gravel.gain.setTargetAtTime(on && !c.air ? min(.3, v * .0022 + abs(c.lat) * .014) : 0, t, .08); au.boost.gain.setTargetAtTime(on && c.boost ? .22 : 0, t, .06);
}
const mute = () => { save.mute = !save.mute; keep(); if (ac) au.out.gain.value = save.mute ? 0 : .5; $('sound').textContent = save.mute ? 'Sound off' : 'Sound on'; };
$('sound').textContent = save.mute ? 'Sound off' : 'Sound on';

/* ---------- Input ---------- */
const keys = {}, KM = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyX: 'nitro' };
let touch = false, state = 'menu', view = 0;
const racing = () => state === 'race' || state === 'count';
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
  if (KM[e.code] && racing()) { keys[KM[e.code]] = 1; e.preventDefault(); return; }
  if (e.repeat) return;
  if (e.code === 'Escape' && acct && (!$('acct').hidden || !$('board').hidden)) { $('acctX').click(); $('board').hidden = true; }
  else if (e.code === 'KeyP' || e.code === 'Escape') { if (racing()) pause(); else if (state === 'pause') resume(); }
  else if (e.code === 'KeyM') mute();
  else if (e.code === 'KeyC' && racing()) nextView();
  else if (e.code === 'KeyR' && state === 'race') respawn(cars[0]);
});
addEventListener('keyup', e => { if (KM[e.code]) keys[KM[e.code]] = 0; });
const letGo = () => { for (const k in keys) keys[k] = 0; stickOff(); };
/* Joystick: sideways steers by degrees, pulling back brakes. It centres itself when released */
const stick = { id: null, x: 0, y: 0 }, REACH = 44;
function stickOff() { stick.id = null; stick.x = stick.y = 0; $('stick').classList.remove('on'); $('stick').firstElementChild.style.transform = ''; }
function stickTo(e) { const r = $('stick').getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, k = 1 / max(REACH, Math.hypot(x, y)); stick.x = x * k; stick.y = y * k; $('stick').firstElementChild.style.transform = `translate(${stick.x * REACH}px,${stick.y * REACH}px)`; }
$('stick').addEventListener('pointerdown', e => { e.preventDefault(); if (stick.id !== null) return; stick.id = e.pointerId; $('stick').classList.add('on'); try { $('stick').setPointerCapture(e.pointerId); } catch (_) {} stickTo(e); });
$('stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) stickTo(e); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('stick').addEventListener(n, e => { if (e.pointerId === stick.id) stickOff(); });
const steerWith = () => { const a = !!save.arrows; stickOff(); $('stick').hidden = a; $('arrows').hidden = !a; $('steerB').textContent = a ? 'Use joystick' : 'Use arrow buttons'; };
$('steerB').onclick = () => { save.arrows = !save.arrows; keep(); steerWith(); }; steerWith();
addEventListener('blur', () => { letGo(); if (racing() && !online) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && racing() && !online) pause(); });
document.addEventListener('contextmenu', e => { if (touch) e.preventDefault(); });
for (const b of $('touch').querySelectorAll('button')) {
  const k = b.dataset.k, off = () => { keys[k] = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = 1; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (_) {} });
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
}
const setTouch = v => { touch = v; document.body.classList.toggle('t', v); $('touch').hidden = !(v && racing()); $('steerB').hidden = !v; };
addEventListener('pointerdown', e => setTouch(e.pointerType === 'touch'), true);
let padStart = false;
function playerInput(c, dt) {
  let st = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), gas = keys.up || (touch && !keys.down) ? 1 : 0, br = keys.down ? 1 : 0, dr = !!keys.drift, ni = !!keys.nitro, analog = false;
  if (stick.id !== null) { const a = abs(stick.x); st = a < .1 ? 0 : Math.sign(stick.x) * Math.pow((a - .1) / .9, 1.3); analog = true; if (stick.y > .6) { br = 1; gas = 0; } }
  const p = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected && g.mapping === 'standard') : null;
  if (p) { const b = i => p.buttons[i] ? p.buttons[i].value : 0; if (abs(p.axes[0]) > .12) { st = p.axes[0]; analog = true; } gas = max(gas, b(7)); br = max(br, b(6)); dr = dr || b(0) > .5; ni = ni || b(1) > .5 || b(5) > .5; if (b(9) > .5 && !padStart) pause(); padStart = b(9) > .5; }
  const i = c.inp; i.steer += clamp(st - i.steer, -(analog ? 12 : st ? 5.5 : 8) * dt, (analog ? 12 : st ? 5.5 : 8) * dt); i.gas = gas; i.brake = br; i.drift = dr; i.nitro = ni;
}

/* ---------- Rivals ---------- */
function aiInput(c, dt) {
  const i = c.inp, v = max(4, c.v);
  let off = c.lane; for (const o of cars) { if (o === c) continue; const ahead = (o.prog - c.prog) * DS; if (ahead > 0 && ahead < 8 + v * .45 && abs(o.off - c.off) < 3 && o.v < c.v + 2) off = o.off + (o.off > 0 ? -4.2 : 4.2); }
  c.want += clamp(clamp(off, -6.5, 6.5) - c.want, -6 * dt, 6 * dt);
  const la = 9 + v * .42, k = mod(c.i + Math.round(la / DS)), x = tx[k] - dz[k] * c.want, z = tz[k] + dx[k] * c.want;
  const da = wrapA(atan2(x - c.x, z - c.z) - c.yaw); i.steer = clamp(-da * 2.8, -1, 1);
  let lim = 99; for (let s = 0; s < 46; s += 2) { const kk = abs(kur[mod(c.i + s)]); lim = min(lim, sqrt(34 * c.skill * c.skill / max(kk, .001) + 2 * 17 * s * DS)); }
  let pace = c.skill; if (state === 'race' && c.n) { const gap = (cars[0].prog - c.prog) * DS; pace *= 1 + clamp(gap / 1600, -.09, .07); }
  i.gas = v < lim ? min(1, pace) : 0; c.pace = pace; i.brake = v > lim + 3 ? .8 : 0; i.drift = false;
  i.nitro = lim > 75 && abs(da) < .1 && (c.nitro > .55 || c.boost && c.nitro > .05);
  c.stuck = c.v < 3 && !lock ? c.stuck + dt : 0; if (c.stuck > 2) respawn(c);
}

/* ---------- Driving ---------- */
let lock = false, time = 0, order = [], shake = 0;
function placeCar(c, prog, off) {
  const i = mod(Math.round(prog)); Object.assign(c, { i, prog, off, want: off, x: tx[i] - dz[i] * off, z: tz[i] + dx[i] * off, yaw: atan2(dx[i], dz[i]), vx: 0, vz: 0, vy: 0, v: 0, lat: 0, air: false, airT: 0, stuck: 0, lost: 0, boost: false, roll: 0, sq: 0, spin: 0, sk: [null, null] });
  c.y = c.gy = ground(c.x, c.z); c.inp = { steer: 0, gas: 0, brake: 0, drift: false, nitro: false }; tilt(c, 1);
}
function respawn(c) { const s = c.nitro; placeCar(c, c.prog, clamp(c.off || 0, -5, 5)); c.nitro = s; c.vx = sin(c.yaw) * 8; c.vz = cos(c.yaw) * 8; if (!c.n) camSnap = true; }
const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), mat = new T.Matrix4();
function tilt(c, k) {
  const s = sin(c.yaw), q = cos(c.yaw);
  if (c.air) { v3.set(-s * .012 * c.vy, 1, -q * .012 * c.vy); }
  else { const f = ground(c.x + s * 1.5, c.z + q * 1.5), b = ground(c.x - s * 1.5, c.z - q * 1.5), r = ground(c.x - q, c.z + s), l = ground(c.x + q, c.z - s); const pf = (f - b) / 3, pr = (r - l) / 2; v3.set(-pf * s + pr * q, 1, -pf * q - pr * s); }
  c.up.lerp(v3.normalize(), k).normalize();
}
function stepCar(c, dt) {
  const i = c.inp, s = sin(c.yaw), q = cos(c.yaw), offroad = abs(c.off) > RW + 1; let f = c.vx * s + c.vz * q, l = -c.vx * q + c.vz * s;
  c.boost = i.nitro && c.nitro > 0 && !lock && i.brake < .5; if (c.boost) { c.nitro = max(0, c.nitro - dt * .4); if (!c.nitro) i.nitro = false; }
  if (lock) { f = l = 0; }
  else if (!c.air) {
    const top = (c.boost ? BOOST_TOP : TOP) * (c.n || auto ? c.pace : 1) * c.m.top;
    let a = 0; if (i.gas || c.boost) a += (c.boost ? 42 : ACCEL * c.m.pull * i.gas) * (1 - (max(0, f) / top) ** 2); else a -= f * .28;
    if (i.brake) a -= f > .5 ? 38 * i.brake : f > -13 ? 14 * i.brake : 0;
    if (offroad) a -= f * (c.boost ? .3 : .5) * c.m.rough; a -= (c.up.x * s + c.up.z * q) * -9;
    if (i.drift) a -= f * .1;
    f += a * dt;
    const grip = (i.drift ? 1.5 : offroad ? 3.4 : abs(l) > 7 ? 3.6 : 5.6) * c.m.grip, loss = l * (1 - exp(-grip * dt)); l -= loss; f += abs(loss) * .32 * Math.sign(f);
    const rate = i.steer * clamp(f / 11, -1, 1) * (2.15 - clamp(abs(f) / 62, 0, 1) * 1.0) * (i.drift ? 1.25 : 1); c.yaw -= rate * dt; c.rate = rate;
    if (abs(l) > 6 && f > 12) c.nitro = min(1, c.nitro + dt * .017 * min(18, abs(l)));
  } else { c.yaw -= i.steer * .5 * dt; c.nitro = min(1, c.nitro + dt * .12); }
  // Velocity keeps its direction while the nose turns, so hard steering slides.
  c.v = f; c.lat = l; c.vx = s * f - q * l; c.vz = q * f + s * l; c.x += c.vx * dt; c.z += c.vz * dt;
  const g = ground(c.x, c.z), climb = (g - c.gy) / dt; c.gy = g; c.vy -= GRAV * dt; c.y += c.vy * dt;
  if (c.y <= g + (c.air ? 0 : .06) && (c.air || c.vy <= climb + 1.2)) {
    if (c.air && c.airT > .25) { const hit = clamp((climb - c.vy) / 16, 0, 1); c.sq = -.24 * hit; if (!c.n && state !== 'menu') { thud(hit); shake = max(shake, hit * .5); } for (let k = 0; k < 14; k++) puff(c, 1.3); }
    c.y = g; c.vy = clamp(climb, -30, 14); c.air = false; c.airT = 0;
  } else { c.airT += dt; c.air = c.airT > .06; }
  if (c.y < g) c.y = g;
  tilt(c, 1 - exp(-(c.air ? 2.5 : 13) * dt));
  // Progress round the circuit
  const n = near(c.x, c.z, c.i, 14), step = ((n.i - c.i + N * 1.5) % N) - N / 2; c.i = n.i; c.prog += step; c.off = n.lat;
  c.lost = n.d > 72 ? c.lost + dt : 0; if (c.lost > 1.4) respawn(c);
  if (!lock) hits(c);
  if (!c.air && abs(c.v) > 9 && Math.random() < dt * min(60, abs(c.v) * .7 + abs(c.lat) * 4)) puff(c, offroad || abs(c.lat) > 6 ? 1.25 : .8);
}
function puff(c, k) {
  const s = sin(c.yaw), q = cos(c.yaw), w = Math.random() < .5 ? 1 : -1, r = () => Math.random() - .5;
  dust.add(c.x - s * 1.9 + q * w, c.y + .3, c.z - q * 1.9 - s * w, c.vx * .25 + r() * 3, 1 + Math.random() * 2.2, c.vz * .25 + r() * 3, (1 + Math.random() * 1.3) * k, 1 + Math.random() * 1.1, dustC, .5);
  if (k > 1 && Math.random() < .5) dust.add(c.x - s * 1.7 + q * w, c.y + .2, c.z - q * 1.7 - s * w, c.vx * .5 + r() * 6, 3 + Math.random() * 4, c.vz * .5 + r() * 6, .14, .55, stoneC, 1);
}
function hits(c) {
  for (const o of solids) { const x = c.x - o.x, z = c.z - o.z, r = o.r + 1.4, d2 = x * x + z * z; if (d2 < r * r) { const d = sqrt(d2) || 1, nx = x / d, nz = z / d, vn = c.vx * nx + c.vz * nz; c.x = o.x + nx * r; c.z = o.z + nz * r; if (vn < 0) { c.vx -= vn * 1.4 * nx; c.vz -= vn * 1.4 * nz; c.vx *= .94; c.vz *= .94; if (!c.n && vn < -4 && state !== 'menu') { thud(-vn / 22); shake = max(shake, min(.8, -vn / 30)); } } } }
  for (const o of cacti) { if (o.fall) continue; const x = o.x - c.x, z = o.z - c.z; if (x * x + z * z < 4.4 && c.y - o.y < 3) { o.fall = .01; o.dir = atan2(c.vx, c.vz); c.vx *= .86; c.vz *= .86; if (!c.n && state !== 'menu') { thud(.5); shake = max(shake, .25); } dustC2.set(S.plant).multiplyScalar(S.dustL); for (let k = 0; k < 10; k++) dust.add(o.x, o.y + 1 + Math.random() * 3, o.z, c.vx * .4 + (Math.random() - .5) * 8, 3 + Math.random() * 4, c.vz * .4 + (Math.random() - .5) * 8, .3, .7, dustC2, .9); } }
  for (const o of cans) if (!o.off && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < 5.5 && c.y - o.y < 2) { o.off = 7; c.nitro = min(1, c.nitro + .3); if (!c.n && state !== 'menu') { beep(660, .1, .18, 'triangle'); setTimeout(() => beep(990, .18, .18, 'triangle'), 70); } }
}
const dustC2 = new T.Color(), stoneC = new T.Color();
function bump() {
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
    const p = cars[a], o = cars[b]; if (p.gone || o.gone) continue; const x = o.x - p.x, z = o.z - p.z, d = hypot(x, z); if (d > 2.9 || d < .01 || abs(p.y - o.y) > 1.8) continue;
    const nx = x / d, nz = z / d, pen = (2.9 - d) / 2; if (p.own) { p.x -= nx * pen; p.z -= nz * pen; } if (o.own) { o.x += nx * pen; o.z += nz * pen; }
    const rv = (o.vx - p.vx) * nx + (o.vz - p.vz) * nz; if (rv < 0) { const j = rv * .65; if (p.own) { p.vx += nx * j; p.vz += nz * j; } if (o.own) { o.vx -= nx * j; o.vz -= nz * j; } if (!a && rv < -3 && state !== 'menu') { thud(-rv / 18); shake = max(shake, min(.4, -rv / 40)); } }
  }
}
let auto = true; // player truck on autopilot (menu and after the flag)
function step(dt) {
  if (state === 'count') { const b = Math.ceil(count); count -= dt; const n = Math.ceil(count); if (n !== b) { if (n > 0 && n < 4) { say(n); beep(420, .18); } else if (n <= 0) { state = 'race'; lock = false; say('Go!', 1); beep(840, .45); } } }
  if (state === 'race' || state === 'done') time += dt;
  for (const c of cars) { if (c.gone) continue; if (!c.own) { remote(c, dt); continue; } if (!lock) c.n || auto ? aiInput(c, dt) : playerInput(c, dt); else if (!c.n) playerInput(c, dt); stepCar(c, dt); }
  if (!lock) bump();
  for (const o of cans) if (o.off) o.off = max(0, o.off - dt);
  if (state === 'race' || state === 'done') for (const c of cars) {
    if (!c.own || c.gone) continue; const lap = floor(c.prog / N); if (lap > c.lap) { c.lap = lap; if (lap > 0) { const t = time - c.t0; c.t0 = time; c.bestLap = min(c.bestLap, t); if (!c.n && !c.fin) lapDone(lap, t); } if (lap >= LAPS && !c.fin) { c.fin = time; if (!c.n) finish(); else if (state === 'done') results(); } }
  }
  if (online) share(dt);
  order = [...cars].sort((a, b) => a.gone - b.gone || a.fin || b.fin ? (a.fin || 1e9) - (b.fin || 1e9) : b.prog - a.prog);
}

/* ---------- Online racing ---------- */
let online = null, seen = 0, sendT = 0, loaded = -1, wantNet = false;
const net = makeNet(() => netChanged());
const r2 = v => Math.round(v * 100) / 100, num = (v, lo, hi) => Number.isFinite(v) ? clamp(v, lo, hi) : 0;
const pack = c => [online.id, r2(c.x), r2(c.y - ground(c.x, c.z)), r2(c.z), r2(wrapA(c.yaw)), r2(c.vx), r2(c.vz), r2(c.inp.steer), (c.boost ? 1 : 0) + (c.inp.gas ? 2 : 0) + (c.inp.brake ? 4 : 0), Math.round(c.prog), r2(c.fin), c.bestLap < 1e8 ? r2(c.bestLap) : 0];
const leader = () => online.grid.find(p => net.get(p)) === online.me; // drives the computer rivals; passes on if the host leaves
function share(dt) {
  const lead = leader(); for (const c of cars) if (c.ai >= 0) c.own = lead;
  if ((sendT -= dt) > 0) return; sendT = 1 / 16; const o = { s: pack(cars[0]) }; if (lead) o.ai = cars.filter(c => c.ai >= 0).sort((a, b) => a.ai - b.ai).map(pack); net.send(o);
}
function remote(c, dt) { // glide a car that someone else is driving towards where they say it is
  const src = c.peer ? net.get(c.peer) : net.get(online.grid.find(p => net.get(p))), a = src && (c.peer ? src.s : src.ai && src.ai[c.ai]);
  if (c.peer && (!src || c.heard && !a)) { c.gone = true; c.o.visible = false; if (state === 'done') results(); return; }
  if (Array.isArray(a) && a[0] === online.id && a !== c.heard) {
    c.heard = a; c.age = 0; c.T = { x: num(a[1], -900, 900), h: num(a[2], 0, 40), z: num(a[3], -900, 900), yaw: num(a[4], -4, 4), vx: num(a[5], -90, 90), vz: num(a[6], -90, 90) };
    const f = a[8] | 0; c.boost = !!(f & 1); c.inp.gas = f & 2 ? 1 : 0; c.inp.brake = f & 4 ? 1 : 0; c.inp.steer = num(a[7], -1, 1); c.prog = num(a[9], -200, N * (LAPS + 9)); c.lap = floor(c.prog / N); if (a[11] > 5) c.bestLap = num(a[11], 5, 9e3);
    if (a[10] > 5 && !c.fin) { c.fin = num(a[10], 5, 9e3); if (state === 'done') results(); }
  }
  if (!c.T) { tilt(c, 1); return; }
  c.age += dt; const t = min(c.age, .4), k = 1 - exp(-9 * dt), live = c.age < 1.2 ? 1 : 0; c.vx = c.T.vx * live; c.vz = c.T.vz * live; const gx = c.T.x + c.T.vx * t, gz = c.T.z + c.T.vz * t;
  if (hypot(gx - c.x, gz - c.z) > 25) { c.x = gx; c.z = gz; c.yaw = c.T.yaw; c.sk = [null, null]; }
  c.x += c.vx * dt; c.z += c.vz * dt; c.x += (gx - c.x) * k; c.z += (gz - c.z) * k; const turn = wrapA(c.T.yaw - c.yaw) * k; c.yaw += turn; c.rate = -turn / dt * .5;
  const g = ground(c.x, c.z), s = sin(c.yaw), q = cos(c.yaw); c.air = c.T.h > .3; c.y = c.air ? lerp(c.y, g + c.T.h, k) : g; c.gy = g; c.vy = 0; c.v = c.vx * s + c.vz * q; c.lat = -c.vx * q + c.vz * s; const n = near(c.x, c.z); c.i = n.i; c.off = n.lat; tilt(c, 1 - exp(-12 * dt));
  if (!c.air && abs(c.v) > 9 && Math.random() < dt * min(50, abs(c.v) * .7 + abs(c.lat) * 3)) puff(c, abs(c.off) > RW + 1 || abs(c.lat) > 6 ? 1.25 : .8);
}
function solo() { online = null; for (const c of cars) Object.assign(c, { own: true, peer: null, ai: c.n - 1, gone: false, heard: null, T: null, slot: c.n ? c.n - 1 : 5, name: c.n ? NAMES[c.n - 1] : myName() }), c.o.visible = true; paintCars(); }
function startOnline(go) {
  const ms = net.members(), mine = ms.find(m => m.me); if (!mine) return; seen = go.id;
  if (!go.grid.includes(mine.peer)) { netChanged(); return; }
  online = { ...go, me: mine.peer }; save.stage = go.stage; if (loaded !== go.stage) load(); const A = 6 - go.grid.length, rest = [];
  go.grid.forEach((p, h) => { if (p !== mine.peer) rest.push({ peer: p, ai: -1, slot: A + h, who: ms.find(m => m.peer === p) }); }); for (let a = 0; a < A; a++) rest.push({ peer: null, ai: a, slot: a });
  Object.assign(cars[0], { peer: null, ai: -1, own: true, slot: A + go.grid.indexOf(mine.peer), name: myName() }); dress(cars[0], save.model, save.paint);
  rest.forEach((q, i) => { const c = cars[i + 1]; Object.assign(c, { peer: q.peer, ai: q.ai, slot: q.slot, own: !q.peer, name: q.peer ? q.who ? q.who.name : 'Racer' : NAMES[q.ai] }); q.peer ? dress(c, q.who ? q.who.model : 0, q.who ? q.who.paint : 0) : dress(c, (q.ai + 1) % 4, (q.ai * 2 + 1) % 6); });
  for (const c of cars) { c.gone = false; c.heard = c.T = null; c.o.visible = true; } sendT = 0; race(true, go.level);
}
function netChanged() {
  if (net.status === 'room') {
    const go = net.called(); if (go && go.id !== seen) startOnline(go);
    const h = net.members()[0]; if (h && !h.me && state === 'menu' && h.raw.pick) { const st = clamp(h.raw.pick[0] | 0, 0, 2), lv = clamp(h.raw.pick[1] | 0, 0, 2); if (st !== save.stage || lv !== save.level) { save.stage = st; save.level = lv; if (loaded !== st) { load(); lineUp(true); camSnap = true; } stageButtons(); } }
  } else if (online && racing()) { for (const c of cars) if (c.peer) { c.gone = true; c.o.visible = false; } else c.own = true; note('Connection lost. Racing on alone.', 4); online = null; }
  drawNet(); if (state === 'done') resultButtons();
}
function drawNet() {
  $('solo').hidden = wantNet; $('net').hidden = !wantNet; if (!wantNet) return; const st = net.status, inRoom = st === 'room', ms = net.members(), racingNow = inRoom && ms.some(m => !m.me && m.raw.s) && !online;
  $('netT').textContent = st === 'connecting' ? 'Connecting…' : st === 'none' ? window.DUNE_DB ? 'Could not reach the online server. Check your internet connection, then go back and try again.' : 'Online play is not available in this view. Open the game on claude.ai while signed in, from an invitation to this page.' : net.busy ? 'Joining…' : inRoom ? (net.host ? ms.length > 1 ? 'You are the host. Start when everyone is in.' : 'Your race is open. Friends who tap Race friends will see it.' : racingNow ? 'A race is under way. You join the next one.' : 'Waiting for ' + (ms[0] ? ms[0].name : 'the host') + ' to start.') : net.error || (net.races().length ? 'Join a race, or host your own.' : net.here() > 1 ? 'No open races yet. Host one and the others will see it.' : 'Nobody else is here yet. Host a race and invite friends.');
  $('netL').innerHTML = inRoom ? ms.map((m, i) => `<li><i style="background:${PAINTS[m.paint][1]}"></i><span>${esc(m.name)}${m.me ? ' (you)' : ''}</span><small>${i ? '' : 'Host, '}${M[m.model].name}</small></li>`).join('') : st === 'lobby' && !net.busy ? net.races().map(q => `<li><span>${esc(q.host)}'s race</span><small>${q.count} in</small><button data-c="${q.code}" ${q.count > 5 ? 'disabled' : ''}>${q.count > 5 ? 'Full' : 'Join'}</button></li>`).join('') : '';
  $('hostB').hidden = st !== 'lobby' || net.busy; $('goB').hidden = !(inRoom && net.host); $('leaveB').textContent = inRoom ? 'Leave race' : 'Back';
  for (const b of document.querySelectorAll('#stages button,#levels button')) b.disabled = inRoom && !net.host;
}
function resultButtons() { const g = !online || net.host; $('again').disabled = !g; $('again').textContent = !online ? 'Race again' : g ? 'Start next race' : 'Waiting for host'; $('back').textContent = online ? 'Lobby' : 'Menu'; }
const tellPick = () => { if (net.status === 'room' && net.host) net.send({ pick: [save.stage, save.level] }); };

/* ---------- Race flow ---------- */
const fmt = t => { const d = Math.round(t * 10); return floor(d / 600) + ':' + String(floor(d % 600 / 10)).padStart(2, '0') + '.' + d % 10; };
let count = 0, msgT = 0, noteT = 0, camSnap = true;
const nextView = () => { view = (view + 1) % 3; camSnap = true; note(['Chase camera', 'Far camera', 'Driver camera'][view], 1.2); };
const say = (m, t = .9) => { $('msg').textContent = m; msgT = t; }, note = (m, t = 2) => { $('note').textContent = m; noteT = t; };
let lvl = save.level;
function lineUp(menu) {
  cars.forEach((c, k) => { if (menu) { c.gone = k > 0; c.o.visible = !k; } const slot = menu ? k : c.slot; placeCar(c, -5 - slot * 3.4, slot % 2 ? 4 : -4);
    c.nitro = .35; c.lap = -1; c.t0 = 0; c.bestLap = 1e9; c.fin = 0; c.pace = 1; c.skill = LEVELS[lvl][1] * (c.ai >= 0 ? 1.035 - c.ai * .024 : 1); c.lane = [0, -4, 3.5, -1.5, 5, 1.5][k]; });
  for (const c of cars) c.lap = 0; // first crossing of the line starts lap one
  for (const o of cans) o.off = 0;
  for (const o of cacti) if (o.fall) { o.fall = 0; cactus(o); }
  skids.clear(); order = [...cars];
}
function show(s) { state = s; $('menu').hidden = s !== 'menu'; $('hud').hidden = s === 'menu' || s === 'done'; $('paused').hidden = s !== 'pause'; $('results').hidden = s !== 'done'; $('touch').hidden = !(touch && racing()); }
function toMenu() { if (online) net.send({ s: null, ai: null }); solo(); lvl = save.level; auto = true; lock = false; lineUp(true); camSnap = true; show('menu'); stageButtons(); drawNet(); }
function race(on, lv) { if (on !== true) solo(); lvl = on === true ? lv : save.level; initAudio(); letGo(); if (document.activeElement) document.activeElement.blur(); auto = false; lock = true; time = 0; count = 3.99; lineUp(false); camSnap = true; $('msg').textContent = $('note').textContent = ''; msgT = noteT = 0; say(''); note(S.name, 2.5); show('count'); hudBest(); }
let held;
function pause() { if (online) { letGo(); $('paused').hidden = !$('paused').hidden; $('restart').hidden = true; $('pt').textContent = 'The race goes on while this is open.'; return; } $('restart').hidden = false; $('pt').textContent = 'Take a breather. The dunes will wait.'; held = state; letGo(); show('pause'); engineSound(false); $('resume').focus(); }
function resume() { if (online) { $('paused').hidden = true; document.activeElement.blur(); return; } document.activeElement.blur(); show(held); }
function hudBest() { const b = bests()[S.id]; $('best').textContent = b ? 'Best lap ' + fmt(b) : ''; }
function lapDone(lap, t) {
  const rec = !bests()[S.id] || t < bests()[S.id]; if (rec) { bests()[S.id] = t; keep(); if (acct && acct.user) acct.lap(S.id, t, save.model).catch(() => {}); }
  if (lap < LAPS) { note((rec ? 'New best lap ' : 'Lap time ') + fmt(t), 3); if (lap === LAPS - 1) say('Final lap', 1.4); beep(rec ? 880 : 620, .25, .2, 'triangle'); } hudBest();
}
function finish() { auto = true; cars[0].want = cars[0].off; const p = order.length ? cars.filter(c => c.fin && c.fin < cars[0].fin).length + 1 : 1; show('done');  $('rs').textContent = S.name + ', best lap ' + fmt(cars[0].bestLap); [523, 659, 784].slice(0, p < 4 ? 3 : 1).forEach((f, i) => setTimeout(() => beep(f, .4, .2, 'triangle'), i * 140)); results(); $('again').focus(); }
function results() {
  const o = [...cars].sort((a, b) => (a.gone && !a.fin) - (b.gone && !b.fin) || (a.fin || 1e9 - a.prog) - (b.fin || 1e9 - b.prog));
  $('rt').textContent = ['You won the race', 'Second place', 'Third place', 'Fourth place', 'Fifth place', 'Sixth place'][o.indexOf(cars[0])]; resultButtons();
  $('rows').innerHTML = o.map((c, i) => `<tr class="${c.n ? '' : 'me'}"><td>${i + 1}</td><td><i style="background:${c.color}"></i>${esc(c.name)}${online && c.peer === null && !c.n ? ' (you)' : ''}</td><td>${!c.fin ? c.gone ? 'Left' : 'Still racing' : i ? '+' + (c.fin - o[0].fin).toFixed(1) + ' s' : fmt(c.fin)}</td></tr>`).join('');
}

/* ---------- Per-frame visuals ---------- */
function cactus(o) {
  dummy.position.set(o.x, o.y, o.z); dummy.scale.setScalar(o.s); const a = min(o.fall, 1) ** 2 * 1.5;
  dummy.quaternion.setFromAxisAngle(v1.set(cos(o.dir), 0, -sin(o.dir)), a).multiply(q2.setFromAxisAngle(v2.set(0, 1, 0), o.ry)); dummy.updateMatrix(); cactusMesh.setMatrixAt(o.k, dummy.matrix); cactusMesh.instanceMatrix.needsUpdate = true;
}
const q2 = new T.Quaternion();
let clock = 0;
function drawCars(dt) {
  for (const c of cars) {
    v1.set(sin(c.yaw), 0, cos(c.yaw)); v2.crossVectors(c.up, v1).normalize(); v1.crossVectors(v2, c.up); mat.makeBasis(v2, c.up, v1); c.o.quaternion.setFromRotationMatrix(mat); c.o.position.set(c.x, c.y, c.z);
    const slide = clamp(c.lat * .012 + (c.air ? 0 : (c.rate || 0) * c.v * .0019), -.17, .17); c.roll += (slide - c.roll) * min(1, dt * 8); c.sq += (0 - c.sq) * min(1, dt * 6);
    const jig = c.air ? 0 : sin(clock * 31 + c.n * 2) * min(.022, abs(c.v) * .0006);
    c.body.rotation.set(c.inp.brake && c.v > 3 ? .05 : c.inp.gas ? -.03 : 0, 0, c.roll); c.body.position.y = c.sq + jig + (c.air ? .12 : 0);
    c.spin += c.v / RIDE * dt; c.wheels.forEach((w, k) => { w.w.rotation.x = c.spin; if (k < 2) w.h.rotation.y = -c.inp.steer * .42; const sn = sin(c.yaw), cs = cos(c.yaw), ox = cs * w.x + sn * w.z, oz = -sn * w.x + cs * w.z; // each wheel follows the ground under it
      const tv = c.air ? -.17 : clamp(ground(c.x + ox, c.z + oz) - c.y + (c.up.x * ox + c.up.z * oz) / c.up.y, -.15, .13); w.t += (tv - w.t) * min(1, dt * 18); w.h.position.y = RIDE + w.t; });
    c.tail.scale.setScalar(c.inp.brake ? 1.12 : 1); c.fl.forEach(f => { f.visible = c.boost && f.userData.on; f.scale.set(1, 1, .8 + Math.random() * .5); });
    const s = sin(c.yaw), q = cos(c.yaw); // tyre tracks
    for (let w = 0; w < 2; w++) { const e = w ? 1 : -1, x = c.x - s * 1.45 + q * e, z = c.z - q * 1.45 - s * e, L = c.sk[w]; if (c.air || lock) { c.sk[w] = null; continue; } if (L && (L.x - x) ** 2 + (L.z - z) ** 2 < 1.3) continue; const y = c.y + (ground(x, z) - c.y) + .07, h = .16, edge = [x + q * h, y, z - s * h, x - q * h, y, z + s * h]; if (L && (L.x - x) ** 2 + (L.z - z) ** 2 < 30) skids.quad(L.edge, edge); c.sk[w] = { x, z, edge }; }
  }
}
const camP = new T.Vector3(), camL = new T.Vector3(); let camA = 0, shot = 0, shotT = 0, fov = 62, orb = 0, camY = 0;
function camera(dt) {
  const c = cars[0], menu = state === 'menu' || state === 'done';
  let want = 62;
  if (state === 'menu') { // slow orbit round your own car
    orb = camSnap ? 2.5 : orb + dt * (calm ? .04 : .16); const a = c.yaw + orb, y = lerp(camSnap ? c.y : camY, c.y, camSnap ? 1 : 1 - exp(-7 * dt)); camY = y; const nar = cam.aspect < 1 ? 1.45 : 1, D = 6.6 * nar; cam.position.set(c.x + sin(a) * D, y + 1.7, c.z + cos(a) * D); cam.position.y = max(cam.position.y, ground(cam.position.x, cam.position.z) + .5); want = 42; cam.up.set(0, 1, 0);
    if (innerWidth > 640) cam.setViewOffset(innerWidth, innerHeight, -min(215, innerWidth * .2), 0, innerWidth, innerHeight); else cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .34, innerWidth, innerHeight); cam.lookAt(c.x, y + .95, c.z);
  } else if (menu) { // trackside shots
    shotT -= dt; const far = hypot(cam.position.x - c.x, cam.position.z - c.z);
    if (camSnap || shotT < 0 && far > 65) { shot++; shotT = 5; const i = mod(c.i + 34), l = (shot % 2 ? 1 : -1) * (RW + 3.5); camP.set(tx[i] - dz[i] * l, 0, tz[i] + dx[i] * l); camP.y = ground(camP.x, camP.z) + (shot % 3 ? 1.5 : 6); camL.set(c.x, c.y + 1, c.z); }
    cam.position.copy(camP); camL.lerp(v1.set(c.x, c.y + 1.2, c.z), camSnap ? 1 : 1 - exp(-9 * dt)); want = clamp(1500 / max(20, far), 24, 58);
    // keep the subject clear of the menu panel
    if (innerWidth > 640 && state === 'menu') cam.setViewOffset(innerWidth, innerHeight, -min(215, innerWidth * .2), 0, innerWidth, innerHeight); else if (state === 'menu') cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .3, innerWidth, innerHeight); else cam.clearViewOffset();
    cam.lookAt(camL);
  } else {
    cam.clearViewOffset(); const mv = hypot(c.vx, c.vz) > 8 && c.v > 0 ? wrapA(atan2(c.vx, c.vz) - c.yaw) * .45 : 0, a = c.yaw + mv;
    camA = camSnap ? a : camA + wrapA(a - camA) * (1 - exp(-7 * dt)); const s = sin(camA), q = cos(camA), D = [8.6, 13, 0][view], H = [3.3, 5.4, 0][view];
    if (view === 2) { v1.set(0, 1.75, 1.3).applyQuaternion(c.o.quaternion).add(c.o.position); cam.position.copy(v1); v2.set(0, 1.5, 20).applyQuaternion(c.o.quaternion).add(c.o.position); cam.up.set(0, 1, 0).lerp(c.up, .5); cam.lookAt(v2); }
    else { v1.set(c.x - s * D, 0, c.z - q * D); const y = max(c.y + H, ground(v1.x, v1.z) + 1.6); v1.y = camSnap ? y : lerp(camP.y, y, 1 - exp(-8 * dt)); camP.copy(v1); cam.position.copy(v1); cam.up.set(0, 1, 0); cam.lookAt(c.x + s * 7, lerp(c.y, camP.y - H, .4) + 1.5, c.z + q * 7); }
    if (!calm) { want = 60 + clamp(c.v, 0, 75) * .24 + (c.boost ? 9 : 0); shake = max(0, shake - dt * 1.5); const k = shake * .55 + (c.boost ? .035 : 0); cam.position.x += (Math.random() - .5) * k; cam.position.y += (Math.random() - .5) * k; }
    if (cam.aspect < 1) want += 10;
  }
  fov = camSnap ? want : fov + (want - fov) * min(1, dt * 4); cam.fov = fov; cam.updateProjectionMatrix(); camSnap = false;
  v1.set(...S.sun).normalize(); const ahead = menu ? 0 : 28; sun.target.position.set(c.x + sin(c.yaw) * ahead, c.y, c.z + cos(c.yaw) * ahead); sun.position.copy(sun.target.position).addScaledVector(v1, 200);
}
let mapDots = []; const tags = cars.map(() => { const d = document.createElement('div'); d.className = 'tag'; d.hidden = true; $('hud').append(d); return d; });
function drawMap() {
  let p = ''; for (let i = 0; i < N; i += 8) p += (i ? 'L' : 'M') + (-tx[i]).toFixed(0) + ' ' + (-tz[i]).toFixed(0);
  $('map').setAttribute('viewBox', '-430 -400 860 800');
  $('map').innerHTML = `<path d="${p}Z" fill="none" stroke="#35121c" stroke-width="46" stroke-linejoin="round"/><path d="${p}Z" fill="none" stroke="#fff2dc" stroke-width="18" stroke-linejoin="round"/>` + [5, 4, 3, 2, 1, 0].map(n => `<circle r="${n ? 24 : 36}" stroke="${n ? '#35121c' : '#fff'}" stroke-width="${n ? 7 : 12}"/>`).join('');
  mapDots = [...$('map').querySelectorAll('circle')].reverse();
}
function hud(dt) {
  const c = cars[0], p = order.indexOf(c) + 1; const ps = p + ['st', 'nd', 'rd'][p - 1 > 2 ? 9 : p - 1]; const pt = p < 4 ? ps : p + 'th'; if ($('pos').textContent !== pt) $('pos').textContent = pt;
  $('lap').textContent = `Lap ${clamp(c.lap + 1, 1, LAPS)} of ${LAPS}`; $('clock').textContent = fmt(time); $('spd').textContent = Math.round(abs(c.v) * 3.6);
  $('nitro').firstChild.style.transform = `scaleX(${c.nitro})`; $('nitro').classList.toggle('on', c.boost);
  cars.forEach((o, i) => { mapDots[i].style.display = o.gone ? 'none' : ''; const g = tags[i]; if (online && o.peer && !o.gone) { v1.set(o.x, o.y + 2.7, o.z).project(cam); const far = hypot(o.x - c.x, o.z - c.z), on = v1.z < 1 && abs(v1.x) < 1.1 && far < 220; g.hidden = !on; if (on) { if (g.textContent !== o.name) g.textContent = o.name; g.style.transform = `translate(${(v1.x * .5 + .5) * innerWidth}px,${(.5 - v1.y * .5) * innerHeight}px) translate(-50%,-100%)`; } } else g.hidden = true; mapDots[i].setAttribute('cx', -o.x); mapDots[i].setAttribute('cy', -o.z); mapDots[i].setAttribute('fill', o.color); });
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').textContent = ''; if (noteT > 0 && (noteT -= dt) <= 0) $('note').textContent = '';
  const facing = sin(c.yaw) * dx[c.i] + cos(c.yaw) * dz[c.i]; wrong = facing < -.4 && c.v > 4 ? wrong + dt : 0;
  if (wrong > 1) note('Wrong way', .3); else if (c.lost > .1) note('Too far off course', .3); else if (state === 'race' && noteT <= 0 && c.stuck2 > 2.5) note(touch ? 'Hold Brake to back out' : 'Press R to reset', .3);
  c.stuck2 = state === 'race' && c.v < 2 && c.inp.gas ? (c.stuck2 || 0) + dt : 0;
}
let wrong = 0, last = 0, acc = 0, slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = min(.25, (now - last) / 1000 || 0), dt = min(raw, .1); last = now;
  if (state === 'pause') { L3.post.render(scene, cam, 0, false, true); return; }
  // Lower the resolution if the device cannot keep up
  frames++; slow += raw; if (frames === 90) { if (slow / 90 > .024) { if (pr > 1) pr = max(1, pr * .8); else if (L3.post.quality) L3.post.quality = 0; else pr = max(.6, pr * .85); renderer.setPixelRatio(pr); resize(); } frames = 0; slow = 0; }
  clock += dt; acc += dt; while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
  render(dt);
}
function render(dt) {
  const cut = camSnap || state === 'done' && shotT < 0; drawCars(dt); camera(dt);
  for (const o of cacti) if (o.fall && o.fall < 1) { o.fall = min(1, o.fall + dt * 2.2); cactus(o); }
  cans.forEach((o, k) => { dummy.position.set(o.x, o.y + sin(clock * 3 + k) * .15, o.z); dummy.rotation.set(.25, clock * 2, 0); dummy.scale.setScalar(o.off ? .0001 : 1.15); dummy.updateMatrix(); canMesh.setMatrixAt(k, dummy.matrix); }); canMesh.instanceMatrix.needsUpdate = true;
  balloons.forEach((b, k) => { b.position.y += sin(clock * .4 + k) * dt * .8; b.rotation.y += dt * .05; });
  if (Math.random() < dt * 14) { const a = Math.random() * 7, d = 15 + Math.random() * 40, x = cam.position.x + cos(a) * d, z = cam.position.z + sin(a) * d; dust.add(x, ground(x, z) + .4, z, 9, .5, 4, 2.2, 1.8, dustC, .1); } // blowing sand
  dust.step(dt); engineSound(racing()); if (state !== 'menu') hud(dt); L3.post.render(scene, cam, dt, !calm, cut);
}

/* ---------- Menu ---------- */
const load = () => { buildWorld(); loaded = save.stage; stoneC.set(S.rock).multiplyScalar(S.dustL * .5); dustC.set(S.sand).lerp(C(S.hor), .3).multiplyScalar(S.dustL); };
function stageButtons() {
  $('stages').innerHTML = STAGES.map((s, i) => `<button aria-pressed="${i === save.stage}" data-i="${i}"><i style="background:linear-gradient(${s.top},${s.hor} 58%,${s.sand} 58%,${s.sand2})"></i><span>${s.name}</span><small>${bests()[s.id] ? 'Best ' + fmt(+bests()[s.id]) : ''}</small></button>`).join('');
  $('levels').innerHTML = LEVELS.map((s, i) => `<button aria-pressed="${i === save.level}" data-i="${i}">${s[0]}</button>`).join('');
  $('models').innerHTML = M.map((m, i) => `<button aria-pressed="${i === save.model}" data-i="${i}"><b>${m.name}</b><small>${m.about}</small></button>`).join('');
  $('paints').innerHTML = PAINTS.map((s, i) => `<button aria-pressed="${i === save.paint}" data-i="${i}" aria-label="${s[0]}" style="background:${s[1]}"></button>`).join('');
}
const pick = (id, key, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b || +b.dataset.i === save[key]) return; save[key] = +b.dataset.i; keep(); fn(); stageButtons(); drawNet(); $(id).children[save[key]].focus(); });
pick('stages', 'stage', () => { load(); lineUp(true); camSnap = true; tellPick(); }); pick('levels', 'level', tellPick); const look = () => { paintCars(); net.set({ model: save.model, paint: save.paint }); }; pick('paints', 'paint', look); pick('models', 'model', look);
$('name').value = save.name; $('name').addEventListener('input', () => { save.name = $('name').value.slice(0, 16); keep(); cars[0].name = myName(); net.set({ name: myName() }); });
net.set({ name: myName(), model: save.model, paint: save.paint });

/* ---------- Accounts and leaderboard ---------- */
let after = null, making = false, who = '';
function login(then) { after = then || null; mode(false); $('acctE').textContent = then ? 'Log in or create an account to race friends.' : ''; $('acct').hidden = false; $('user').focus(); }
function mode(m) { making = m; $('acctT').textContent = m ? 'Create account' : 'Log in'; $('acctGo').textContent = m ? 'Create account' : 'Log in'; $('acctSwap').textContent = m ? 'I have an account' : 'Create account'; $('pass').autocomplete = m ? 'new-password' : 'current-password'; $('acctH').hidden = !m; }
let boardAt = 0;
async function board(i) {
  const at = ++boardAt, st = STAGES[i], pickTab = [...$('boardS').children]; pickTab.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('boardR').innerHTML = ''; $('boardM').textContent = 'Loading…';
  try { const l = await acct.top(st.id); if (at !== boardAt) return; $('boardM').textContent = l.length ? '' : 'No laps yet. Set the first one.'; $('boardR').innerHTML = l.map((q, k) => `<tr class="${acct.user && q.uid === acct.user.uid ? 'me' : ''}"><td>${k + 1}</td><td>${esc(q.name)}<small>${M[clamp(q.car, 0, 3)].name}</small></td><td>${fmtMs(q.sec)}</td></tr>`).join(''); }
  catch (e) { if (at === boardAt) $('boardM').textContent = 'Could not load the leaderboard. Check your internet connection.'; }
}
const fmtMs = t => { const d = Math.round(t * 100); return floor(d / 6000) + ':' + String(floor(d % 6000 / 100)).padStart(2, '0') + '.' + String(d % 100).padStart(2, '0'); };
if (acct) {
  $('nameL').hidden = true; $('acctRow').hidden = false;
  acct.onChange(u => {
    $('acctN').textContent = u ? u.name : 'Playing as guest'; $('acctB').textContent = u ? 'Log out' : 'Log in'; const now = u ? u.uid : ''; if (who !== now) { who = now; if (net.status !== 'off') net.close(); wantNet = false; }
    cars[0].name = myName(); net.set({ name: myName() }); if (loaded >= 0) { stageButtons(); drawNet(); }
    if (u) for (const st of STAGES) { const b = bests(), mine = b[st.id] || 0; acct.lap(st.id, mine, save.model).then(v => { if (v && (!b[st.id] || v < b[st.id])) { b[st.id] = v; keep(); if (loaded >= 0 && who === u.uid) stageButtons(); } }, () => {}); }
  });
  $('acctB').onclick = () => acct.user ? acct.logout() : login(); $('acctX').onclick = () => { $('acct').hidden = true; $('pass').value = ''; after = null; }; $('acctSwap').onclick = () => { mode(!making); $('acctE').textContent = ''; };
  $('acctF').addEventListener('submit', async e => { e.preventDefault(); const b = $('acctGo'); b.disabled = true; $('acctE').textContent = making ? 'Creating your account…' : 'Logging in…'; try { await (making ? acct.create : acct.login)($('user').value.trim(), $('pass').value); $('acct').hidden = true; $('pass').value = ''; $('acctE').textContent = ''; const f = after; after = null; if (f) f(); } catch (x) { $('acctE').textContent = acct.words(x); } finally { b.disabled = false; } });
  $('boardS').innerHTML = STAGES.map(q => `<button>${q.name}</button>`).join(''); [...$('boardS').children].forEach((b, i) => b.onclick = () => board(i));
  $('boardB').onclick = $('boardB2').onclick = () => { $('board').hidden = false; board(clamp(save.stage, 0, 2)); $('boardX').focus(); }; $('boardX').onclick = () => { $('board').hidden = true; }; $('boardB2').hidden = false;
}
$('friends').onclick = () => { if (acct && !acct.user) { login(() => $('friends').click()); return; } wantNet = true; net.open(); drawNet(); $('net').scrollIntoView({ block: 'nearest' }); }; $('hostB').onclick = async () => { await net.enter(); tellPick(); }; $('leaveB').onclick = () => { if (net.status === 'room') net.leave(); else { wantNet = false; drawNet(); } };
$('netL').addEventListener('click', e => { const b = e.target.closest('button'); if (b) net.enter(b.dataset.c); }); const goNow = () => { initAudio(); net.start(save.stage, save.level); }; $('goB').onclick = goNow;
$('start').onclick = $('restart').onclick = race; $('again').onclick = () => online ? goNow() : race(); $('resume').onclick = resume; $('quit').onclick = $('back').onclick = toMenu; $('pauseB').onclick = pause; $('camB').onclick = () => { nextView(); $('camB').blur(); };

stageButtons(); paintCars();
setTimeout(() => {
  try { load(); toMenu(); $('start').disabled = false; $('start').textContent = 'Start race'; requestAnimationFrame(frame); } catch (e) { console.error(e); fail('The desert failed to load. Reload the page to try again.'); }
}, 30);
// Handy in the console: duneBreakers.cars
window.duneBreakers = { net, get online() { return online; }, photo(x, y, z, a, b, c) { cam.clearViewOffset(); cam.up.set(0, 1, 0); cam.position.set(x, y, z); cam.fov = 48; cam.updateProjectionMatrix(); cam.lookAt(a, b, c); cam.updateMatrixWorld(); L3.post.render(scene, cam, 0, false, true); }, cars, step, render, race, near, ground, get state() { return state; }, get time() { return time; }, get order() { return order; }, set auto(v) { auto = v; }, stage(i) { save.stage = i; load(); toMenu(); }, track: { tx, tz, kur, N, get len() { return len; } } };
}
}
