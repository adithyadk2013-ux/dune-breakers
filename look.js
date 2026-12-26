// Everything that makes the desert look real: baked surface textures, physically based
// materials, sky, detailed models and the camera effects. game.js holds the race itself.
window.makeLook = function (T, renderer) {
'use strict';
const { sin, cos, abs, min, max, sqrt, floor, PI, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

/* ---------- Baked, tileable surface textures: slope in RG, height in B ---------- */
const hs = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const tn = (x, y, p, s) => { const i = floor(x), j = floor(y), a = i % p, b = j % p, a1 = (a + 1) % p, b1 = (b + 1) % p; let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hs(a, b, s), hs(a1, b, s), u), lerp(hs(a, b1, s), hs(a1, b1, s), u), v); };
const fbm = (u, v, p, o, s) => { let a = .5, r = 0; for (let k = 0; k < o; k++) { r += a * tn(u * p, v * p, p, s + k); p *= 2; a *= .5; } return r; };
const ridge = (u, v, p, o, s) => { let a = .5, r = 0; for (let k = 0; k < o; k++) { r += a * (1 - abs(2 * tn(u * p, v * p, p, s + k) - 1)); p *= 2; a *= .5; } return r; };
function bake(fn, n = 512) {
  const h = new Float32Array(n * n), d = new Uint8Array(n * n * 4); let lo = 1e9, hi = -1e9, rms = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = h[y * n + x] = fn(x / n, y / n); lo = min(lo, v); hi = max(hi, v); }
  const at = (x, y) => h[(y + n) % n * n + (x + n) % n];
  for (let y = 0; y < n; y += 3) for (let x = 0; x < n; x += 3) rms += (at(x + 1, y) - at(x - 1, y)) ** 2 + (at(x, y + 1) - at(x, y - 1)) ** 2;
  const k = 40 / sqrt(rms / (n * n / 9) / 2);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { d[i] = clamp(127.5 + (at(x + 1, y) - at(x - 1, y)) * k, 0, 255); d[i + 1] = clamp(127.5 + (at(x, y + 1) - at(x, y - 1)) * k, 0, 255); d[i + 2] = (h[y * n + x] - lo) / (hi - lo) * 255; d[i + 3] = 255; }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
}
const sandT = bake((u, v) => { const w = fbm(u, v, 4, 4, 3) * 1.5, p = (15 * u + 4 * v + w * 2.2) % 1, r = p < .68 ? smooth(0, .68, p) : 1 - smooth(.68, 1, p); return r * (.45 + fbm(u, v, 3, 3, 11) * .8) + tn(u * 256, v * 256, 256, 5) * .16; });
const gravT = bake((() => { const G = 34; return (u, v) => { const x = u * G, y = v * G, i = floor(x), j = floor(y); let h = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const p = (i + a + G) % G, q = (j + b + G) % G, r = .16 + hs(p, q, 9) ** 3 * .55, dx = i + a + hs(p, q, 1) - x, dy = j + b + hs(p, q, 2) - y, d = 1 - (dx * dx + dy * dy) / (r * r); if (d > 0) h = max(h, sqrt(d) * r); } return h * 1.5 + fbm(u, v, 16, 5, 21) * .45; }; })());
const rockT = bake((u, v) => ridge(u, v, 5, 6, 31) * .8 + fbm(u, v, 3, 7, 41) * .7 - max(0, .08 - abs(tn(u * 9, v * 9, 9, 57) - .5)) * 2.4);

const crackT = bake((() => { const G = 9; return (u, v) => { const x = (u + (fbm(u, v, 5, 5, 61) - .5) * .17) * G + G, y = (v + (fbm(u, v, 5, 5, 71) - .5) * .17) * G + G, i = floor(x), j = floor(y); let f1 = 9, f2 = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const p = (i + a + G) % G, q = (j + b + G) % G, d = Math.hypot(i + a + .1 + hs(p, q, 1) * .8 - x, j + b + .1 + hs(p, q, 2) * .8 - y); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; } return smooth(0, .075, f2 - f1) * .8 + fbm(u, v, 14, 5, 81) * .22; }; })());

/* ---------- Shared uniforms and haze that glows towards the sun ---------- */
const U = { tS: { value: sandT }, tG: { value: gravT }, tR: { value: rockT }, tK: { value: crackT }, uCrack: { value: 1 }, uSun: { value: new T.Vector3(0, 1, 0) }, uGlow: { value: new T.Color() }, uR1: { value: new T.Color() }, uR2: { value: new T.Color() }, uSand: { value: new T.Color() }, uRoad: { value: new T.Color() } };
T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFW;\n#endif';
T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFW=mvPosition.xyz*mat3(viewMatrix);\n#endif';
T.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogNear;uniform float fogFar;uniform vec3 uSun;uniform vec3 uGlow;varying vec3 vFW;\n#endif';
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{float fd=length(vFW);vec3 fv=vFW/max(fd,.001);float ff=1.-exp(-pow(fd/fogFar*1.7,1.4));ff*=mix(1.,.72,smoothstep(0.,160.,vFW.y));
vec3 fc=mix(fogColor,uGlow,pow(max(dot(fv,uSun),0.),6.)*.75);gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,ff);}
#endif`;
T.Material.prototype.onBeforeCompile = function (s) { Object.assign(s.uniforms, U); };

function patch(m, key, f, extra) {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, extra || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vO,vON;varying vec2 vLane;\n#ifdef ROAD\nattribute vec2 lane;\n#endif')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vO=position;vON=normal;vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wq=instanceMatrix*wq;
      #endif
      vW=(modelMatrix*wq).xyz;vLane=vec2(0.);
      #ifdef ROAD
      vLane=lane;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW,vO,vON;varying vec2 vLane;uniform sampler2D tS,tG,tR,tK;uniform float uCrack;uniform vec3 uR1,uR2,uSand,uRoad;${f.head || ''}
      vec2 sl(vec4 t){return t.xy*2.-1.;}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (f.color || ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (f.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (f.normal || ''))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (f.phys || ''));
  };
  return m;
}
const std = o => new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: .9, metalness: 0 }, o));

const groundF = {
  color: `
  vec2 gw=vW.xz;vec4 sA=texture2D(tS,gw/4.6),sB=texture2D(tS,vec2(gw.y*.8-gw.x*.6,gw.x*.8+gw.y*.6)/19.);
  float mac=texture2D(tR,gw/170.).b,mic=texture2D(tR,gw.yx/27.).b;vec4 gA=texture2D(tG,gw/2.7);
  float rip=smoothstep(.25,.65,texture2D(tR,gw/61.+.3).b),stone=smoothstep(.54,.68,mac+(mic-.5)*.35)*.85;
  vec2 slo=sl(sA)*(.1+.24*rip)+sl(sB)*.16;
  diffuseColor.rgb*=(.8+.36*mac)*(.9+.2*mic)*(.92+.16*mix(.5,sA.b,rip));
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(uSand,uR2,.45)*(.42+.85*gA.b),stone*(.35+.65*smoothstep(.2,.6,gA.b)));slo=mix(slo,sl(gA)*.42,stone);
  float gro=.95;vec4 kA=texture2D(tK,gw/15.);vec4 kB=texture2D(tK,vec2(gw.y,-gw.x)/4.9+.3);float kl=smoothstep(.06,.5,kA.b)*mix(1.,smoothstep(.02,.45,kB.b),.4),km=uCrack*smoothstep(.93,.985,vON.y)*smoothstep(.47,.6,mac*.6+(1.-rip)*.35+mic*.2);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(uSand,uRoad,.5)*(.72+.4*mic)*mix(.3,1.,kl),km);slo=mix(slo,sl(kA)*.55+sl(gA)*.12,km);
  #ifdef ROAD
  float la=abs(vLane.x),wob=(mic-.5)*4.+(gA.b-.5)*1.6;float rd=1.-smoothstep(7.6,11.2,la+wob);
  float wa=vLane.x+(mac-.5)*2.6,rut=max(exp(-pow((abs(wa)-2.6)/.8,2.)),.6*exp(-pow((abs(wa+1.4)-4.6)/.6,2.)));
  vec4 gB=texture2D(tG,gw.yx/6.3+.4);float loose=(1.-rut);
  vec3 rc=uRoad*(.5+.6*gA.b+.35*gB.b)*(.82+.4*mic);rc=mix(rc,uRoad*(.68+.34*mic),rut*.8);rc=mix(rc,uRoad*(.78+.45*mic)*mix(.22,1.12,kl),uCrack*.88);rc=mix(rc,uSand*.8,smoothstep(.55,.8,mac)*.35);
  diffuseColor.rgb=mix(diffuseColor.rgb,rc,rd);slo=mix(slo,(sl(gA)*.42+sl(gB)*.24)*(.3+.7*loose)*(1.-uCrack*.65)+(sl(kA)*.5+sl(kB)*.16)*uCrack,rd);gro=mix(gro,mix(.95,.8,rut),rd);
  #endif`,
  rough: 'roughnessFactor=gro;',
  normal: 'normal=normalize(normal-(viewMatrix*vec4(slo.x,0.,slo.y,0.)).xyz);'
};
const terrainMat = patch(std(), 'sand', groundF), roadMat = patch(std({ defines: { STANDARD: '', ROAD: '' } }), 'road', groundF);
const rockMat = patch(std({ vertexColors: false }), 'rock', {
  color: `
  vec3 wn=normalize(normalize(vNormal)*mat3(viewMatrix)),tw=pow(abs(wn),vec3(5.));tw/=tw.x+tw.y+tw.z;
  vec4 a1=texture2D(tR,vW.yz/9.),b1=texture2D(tR,vW.zx/9.),c1=texture2D(tR,vW.xy/9.),a2=texture2D(tR,vW.yz/2.1),b2=texture2D(tR,vW.zx/2.1),c2=texture2D(tR,vW.xy/2.1);
  vec4 ga=a1*tw.x+b1*tw.y+c1*tw.z;float gh=ga.b*.6+(a2.b*tw.x+b2.b*tw.y+c2.b*tw.z)*.4;
  vec3 bo=(vec3(0.,sl(a1))*tw.x+vec3(sl(b1).y,0.,sl(b1).x)*tw.y+vec3(sl(c1),0.)*tw.z)*.5+(vec3(0.,sl(a2))*tw.x+vec3(sl(b2).y,0.,sl(b2).x)*tw.y+vec3(sl(c2),0.)*tw.z)*.38;
  float wy=vW.y+(texture2D(tR,vW.xz/210.).b-.5)*9.;
  float bn=smoothstep(.3,.7,texture2D(tR,vec2(wy/83.,.37)).b)*.7+texture2D(tR,vec2(wy/19.,.71)).b*.5;
  float streak=texture2D(tR,vec2(vW.x+vW.z,vW.y*.12)/24.).b;
  diffuseColor.rgb=mix(uR1,uR2,clamp(bn-.1,0.,1.))*(.45+.95*gh)*(.72+.5*streak);
  diffuseColor.rgb=mix(diffuseColor.rgb,uSand*(.6+.5*gh),smoothstep(.62,.93,wn.y+(gh-.5)*.3)*.75);`,
  normal: 'normal=normalize(normal-(viewMatrix*vec4(bo,0.)).xyz);'
});
const plantMat = std({ roughness: .82 }), dryMat = std({ roughness: 1, side: T.DoubleSide });

/* ---------- Truck materials ---------- */
const trimMat = std({ roughness: .72 }), metalMat = std({ roughness: .32, metalness: .95 }), rubberMat = patch(std({ roughness: .94 }), 'rubber', { color: 'float rm=texture2D(tR,vO.yz*.9+vO.x).b;diffuseColor.rgb=mix(diffuseColor.rgb,uSand*.55,smoothstep(.42,.8,rm)*.6);' });
const glassMat = new T.MeshPhysicalMaterial({ color: '#0b0f12', roughness: .06, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .75 });
const lampMat = new T.MeshBasicMaterial({ color: new T.Color(9, 8, 6.2) }), tailMat = new T.MeshBasicMaterial({ color: new T.Color(3.2, .1, .05) });
function paintMat(hex, stripe, st = 1, rust = 0) {
  return patch(new T.MeshPhysicalMaterial({ color: hex, roughness: .38, metalness: .25, clearcoat: 1, clearcoatRoughness: .07 }), 'paint', {
    head: 'uniform vec3 uStripe;uniform float uSt,uRust;float ln(float a,float w){return 1.-smoothstep(w,w+.012,abs(a));}',
    color: `
    float up=smoothstep(.55,.8,vON.y),ax=abs(vO.x),n1=texture2D(tR,vO.zy*.42).b,n2=texture2D(tR,vO.xz*1.3+vO.y).b;
    float st=up*(ln(ax-.3,.13)+ln(ax,.035));st+=(1.-up)*ln(vO.y-.98-vO.z*.03,.045)*step(abs(vO.z),2.2);diffuseColor.rgb=mix(diffuseColor.rgb,uStripe,min(st,1.)*uSt);float n3=texture2D(tR,vO.zy*1.1+vO.x*.3).b;float ru=uRust*smoothstep(.5,.62,n1*.55+n3*.4+(1.-smoothstep(.6,1.05,vO.y))*.16+up*.05);diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.72+.5*n2,uRust),mix(vec3(.17,.055,.025),vec3(.36,.13,.05),n2),ru);
    float gap=0.,sd=(1.-up)*step(.6,ax);gap=max(gap,sd*step(.62,vO.y)*(ln(vO.z-.62,.004)+ln(vO.z+.5,.004)));gap=max(gap,sd*ln(vO.y-.64,.004)*step(-.5,vO.z)*step(vO.z,.62));
    gap=max(gap,up*step(1.05,vO.z)*ln(ax-.62,.005));gap=max(gap,up*ln(vO.z-1.08,.006)*step(vO.y,1.5));diffuseColor.rgb*=1.-.88*min(gap,1.);
    float dirt=clamp((1.12-vO.y)*1.25+(n1-.45)*1.5+(n2-.5)*.5-vO.z*.05,0.,1.);dirt=max(dirt*.82,.1+.2*n2);diffuseColor.rgb=mix(diffuseColor.rgb,uSand*.7,dirt);`,
    rough: 'roughnessFactor=mix(mix(roughnessFactor,.6,uRust*.5),.95,max(dirt,ru));',
    phys: 'material.clearcoat*=1.-min(1.,max(dirt*1.25,ru));'
  }, { uStripe: { value: new T.Color(stripe) }, uSt: { value: st }, uRust: { value: rust } });
}

/* ---------- Models ---------- */
const C = c => new T.Color(c);
function merge(parts) { // [geometry, colour, x, y, z, rx, ry, rz]
  const P = [], N = [], K = [], m = new T.Matrix4(), e = new T.Euler();
  for (const [g0, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(), c = C(col), own = g.attributes.color; m.makeRotationFromEuler(e.set(rx, ry, rz)).setPosition(x, y, z); g.applyMatrix4(m);
    for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) { const k = own ? own.getX(i) : 1; K.push(c.r * k, c.g * k, c.b * k); }
  }
  const o = new T.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['color', K]]) o.setAttribute(n, new T.Float32BufferAttribute(a, 3)); return o;
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n);
const Y = new T.Vector3(0, 1, 0);
const rod = (a, b, r, n = 8) => { const p = new T.Vector3(...a), q = new T.Vector3(...b), d = q.clone().sub(p), g = cyl(r, r, d.length(), n); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, d.normalize())); const c = p.add(q).multiplyScalar(.5); g.translate(c.x, c.y, c.z); return g; };
const both = (a, b, r, col) => [[rod(a, b, r), col], [rod([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r), col]];
const gridGeo = (W, H, f, close) => { const P = [], I = []; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) P.push(...f(i / W, j / H)); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = j * (W + 1) + i; I.push(q, q + 1, q + W + 1, q + 1, q + W + 2, q + W + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); if (close) { const n = g.attributes.normal; for (let j = 0; j <= H; j++) { const a = j * (W + 1), b = a + W, v = new T.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } } return g; };
const curve = (pts, z) => { if (z <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (z <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], smooth(pts[i - 1][0], pts[i][0], z)); return pts[pts.length - 1][1]; };
// Sweeps a rounded cross-section along the truck. f(z) gives half width, bottom, top, corner radius, side lean, fender height.
function loft(z0, z1, H, f, W = 44) {
  return gridGeo(W, H + 2, (u, v) => {
    const row = Math.round(v * (H + 2)), cap = row === 0 || row === H + 2, z = lerp(z0, z1, clamp((row - 1) / H, 0, 1)), s = f(z), t = 1 - u * 2, a = abs(t), sg = t < 0 ? -1 : 1; let x, y; const r = min(s.r, (s.yt - s.yb) * .48);
    if (a > .6) { y = lerp(s.yt - r, s.yb, (a - .6) / .4); x = s.hw; } else if (a > .34) { const q = (a - .34) / .26 * PI / 2; x = s.hw - r + sin(q) * r; y = s.yt - r + cos(q) * r; } else { x = (s.hw - r) * a / .34; y = s.yt; }
    const k = x / s.hw; y += (1 - k * k) * (s.crown || 0) + (s.fen || 0) * smooth(.45, .85, k) * smooth(s.yb, s.yt, y); x -= (s.lean || 0) * smooth(s.yb, s.yt, y);
    if (cap) { x = 0; y = (s.yb + s.yt) / 2; } return [x * sg, y, z];
  });
}
const WH = 1.45, ga = (z, w) => exp(-(z * z) / (w * w));
const shellGeo = merge([
  [loft(-2.42, 2.42, 74, z => { let yb = curve([[-2.42, .74], [-2, .56], [1.9, .54], [2.42, .66]], z), w = ga(z - WH, .62) + ga(z + WH, .62); for (const c of [WH, -WH]) { const d = abs(z - c); if (d < .74) yb = max(yb, .52 + sqrt(.74 * .74 - d * d) * .95); } const e = smooth(2.0, 2.42, abs(z)); return { hw: .9 + .26 * min(1, w) - e * .2, yb, yt: max(yb + .06, curve([[-2.42, 1.16], [-2.1, 1.3], [-1, 1.34], [1, 1.32], [1.7, 1.24], [2.2, 1.12], [2.42, .92]], z)), r: .11 + e * .08, crown: z > .9 ? .07 : .02, fen: .17 * min(1, w), lean: .04 }; }), '#fff'],
  [loft(-.62, .46, 14, z => ({ hw: .7, yb: 1.95, yt: 2.03 - .05 * smooth(.25, .46, z) - .04 * smooth(-.4, -.62, z), r: .05, crown: .035 }), 24), '#fff'],
  ...both([.73, 1.33, 1.02], [.63, 1.97, .4], .035, '#fff'), ...both([.76, 1.32, .02], [.65, 1.97, -.04], .035, '#fff'), ...both([.73, 1.32, -.98], [.63, 1.96, -.56], .045, '#fff')]);
const glassGeo = loft(-1.02, 1.08, 26, z => ({ hw: .77, yb: 1.22, yt: min(1.97, lerp(1.24, 1.97, clamp((1.08 - z) / .66, 0, 1)), lerp(1.24, 1.97, clamp((z + 1.02) / .44, 0, 1))), r: .06, crown: .02, lean: .13 }), 28);
const K = '#0d0d0e', G = '#1b1b1d';
const ringT = new T.TorusGeometry(.46, .13, 10, 26);
const trimGeo = merge([
  [box(1.46, .62, 4.2), '#050505', 0, .86, 0], [box(1.5, .06, 1.35), G, 0, 1.33, -1.65], [loft(2.2, 2.52, 6, z => ({ hw: .84, yb: .5, yt: .74, r: .07 }), 20), G],
  [box(.96, .26, .06), K, 0, .92, 2.4], ...[0, 1, 2, 3].map(i => [box(.96, .018, .09), '#3a3a3c', 0, .83 + i * .06, 2.41]),
  ...both([.55, .5, 2.5], [.5, 1.06, 2.56], .032, G), [rod([-.5, 1.06, 2.56], [.5, 1.06, 2.56], .032), G], [rod([-.7, .62, 2.55], [.7, .62, 2.55], .035), G],
  ...both([.6, 1.32, -1.1], [.56, 1.93, -1.02], .034, G), ...both([.56, 1.93, -1.02], [.62, 1.34, -2.2], .034, G), [rod([-.56, 1.93, -1.02], [.56, 1.93, -1.02], .034), G], [rod([-.56, 1.93, -1.02], [.6, 1.34, -1.6], .026), G], [rod([-.62, 1.5, -1.9], [.62, 1.5, -1.9], .026), G],
  [ringT, '#121213', -.2, 1.62, -1.56, 1.15], [ringT, '#121213', .22, 1.7, -1.86, 1.15],
  [box(1.24, .1, .1), K, 0, 2.13, .34], ...both([.55, 2.02, .34], [.55, 2.1, .34], .02, K),
  ...[1, -1].flatMap(s => [[box(.2, .13, .1), K, s * .93, 1.48, .84], [rod([s * .72, 1.4, .82], [s * .9, 1.46, .84], .015), K], [box(.05, .32, .46), '#080808', s * 1.0, .7, -2.08, .12], [box(.05, .3, .42), '#080808', s * 1.0, .68, .72, .1]]),
  [rod([.6, 2.0, -.5], [.62, 2.95, -.85], .008, 5), K]]);
const S1 = '#c9ccd0', S2 = '#8d8f92', RD = '#a8231a';
const coil = (x, z) => { const p = []; for (let i = 0; i <= 60; i++) { const t = i / 60; p.push(new T.Vector3(x + cos(t * PI * 14) * .075 - x * .16 * t, .62 + t * .72, z + sin(t * PI * 14) * .075)); } return new T.TubeGeometry(new T.CatmullRomCurve3(p), 90, .014, 5); };
const metalGeo = merge([
  [box(1.3, .05, .7), S2, 0, .45, 2.05, -.35], [cyl(.055, .055, .5), S1, .5, .52, -2.4, PI / 2], [cyl(.055, .055, .5), S1, -.5, .52, -2.4, PI / 2], [rod([-.7, .55, -WH], [.7, .55, -WH], .07), S2], [new T.SphereGeometry(.17, 14, 10), S2, 0, .55, -WH],
  ...[1, -1].flatMap(s => [[rod([s * .3, .5, WH + .3], [s * .86, .55, WH], .035), S2], [rod([s * .3, .5, WH - .3], [s * .86, .55, WH], .035), S2], [rod([s * .35, .6, -.35], [s * .78, .5, -WH], .045), S2], [coil(s * .72, WH + .02), RD], [coil(s * .72, -WH + .02), RD], [rod([s * .72, .6, -WH + .02], [s * .6, 1.4, -WH + .02], .04), S1], [cyl(.27, .27, .36, 18), S1, s * -.2 + .01, 1.62 + (s < 0 ? .08 : 0), -1.56 - (s < 0 ? .3 : 0), 1.15]])]);
const lampGeo = merge([[box(.3, .1, .06), '#fff', .62, 1.0, 2.36, 0, .3], [box(.3, .1, .06), '#fff', -.62, 1.0, 2.36, 0, -.3], [box(1.16, .055, .03), '#fff', 0, 2.13, .4], [cyl(.075, .075, .05), '#fff', .26, .62, 2.6, PI / 2], [cyl(.075, .075, .05), '#fff', -.26, .62, 2.6, PI / 2]]);
const tailGeo = merge([[box(.09, .26, .05), '#fff', .74, 1.04, -2.4], [box(.09, .26, .05), '#fff', -.74, 1.04, -2.4]]);
const arch = (z, y0) => { let y = y0; for (const c of [WH, -WH]) { const d = abs(z - c); if (d < .74) y = max(y, .52 + sqrt(.74 * .74 - d * d) * .95); } return y; };
const hull = (z0, z1, o) => loft(z0, z1, 74, z => { const w = min(1, ga(z - WH, .62) + ga(z + WH, .62)), e = smooth(max(abs(z0), abs(z1)) - (o.nose || .4), max(abs(z0), abs(z1)), abs(z)), yb = arch(z, o.yb); return { hw: o.hw + o.flare * w - e * (o.taper || .1), yb, yt: max(yb + .06, curve(o.top, z)), r: o.r + e * .05, crown: o.crown || .02, fen: o.fen * w, lean: .03 }; });
const glassCab = (z0, zf, zr, z1, yb, yt, hw, lean, r) => loft(z0, z1, 26, z => ({ hw, yb, yt: min(yt, lerp(yb + .02, yt, clamp((z1 - z) / (z1 - zf), 0, 1)), lerp(yb + .02, yt, clamp((z - z0) / (zr - z0), 0, 1))), r, crown: .02, lean }), 28);
const lug = (x, y, z, r, d, c) => [cyl(r, r, d, 20), c, x, y, z, PI / 2];
const spare = (x, y, z, rx) => [[ringT, '#121213', x, y, z, rx]];
const four = [-.54, -.2, .2, .54], CH = '#d6d3cc';
// Rattler: a rusty fastback on big tyres, with louvres over the back window
const sl0 = -.327, onSlope = (d, h) => [1.76 - .325 * d + h, -.56 - .95 * d];
const rattler = {
  shell: merge([[hull(-2.4, 2.4, { hw: .88, flare: .27, yb: .56, r: .1, fen: .16, crown: .05, taper: .08, top: [[-2.4, 1.1], [-2.1, 1.2], [-1, 1.22], [.9, 1.2], [1.8, 1.12], [2.4, .9]] }), '#fff'],
    [loft(-2.22, -.5, 20, z => ({ hw: .8, yb: 1.1, yt: lerp(1.16, 1.77, smooth(-2.3, -.45, z) * .35 + clamp((z + 2.22) / 1.72, 0, 1) * .65), r: .09, crown: .02, lean: .16 * smooth(-2.2, -.5, z) }), 26), '#fff'], [loft(-.6, .3, 10, z => ({ hw: .66, yb: 1.7, yt: 1.8 - .04 * smooth(.1, .3, z), r: .05, crown: .03 }), 24), '#fff'],
    ...both([.76, 1.2, .98], [.62, 1.74, .26], .035, '#fff'), [loft(1.05, 1.95, 8, z => ({ hw: .26, yb: 1.1, yt: 1.29 - .1 * smooth(1.5, 1.95, z), r: .05, crown: .02 }), 20), '#fff']]),
  glass: glassCab(-.9, .3, -.5, 1.04, 1.1, 1.74, .79, .13, .06),
  trim: merge([[box(1.46, .56, 4.2), '#050505', 0, .84, 0], [box(1.12, .02, 1.36), K, 0, ...onSlope(.72, .035), sl0], ...Array.from({ length: 8 }, (_, i) => [box(1.14, .035, .04), '#b5ad9b', 0, ...onSlope(.1 + i * .177, .07), sl0]), ...[-.57, -.19, .19, .57].map(x => [box(.03, .06, 1.4), '#a59f92', x, ...onSlope(.72, .075), sl0]),
    [box(1.36, .24, .05), '#0b0b0b', 0, .95, -2.4], [box(.7, .2, .07), '#2b5a50', 0, .95, -2.4], [box(1.3, .2, .06), K, 0, .84, 2.36], [box(.36, .1, .05), K, 0, 1.2, 1.94], [cyl(.05, .05, .1), K, 0, 1.93, -.2], [rod([-.5, 1.82, -.42], [-.5, 1.82, .1], .02), K], [rod([.5, 1.82, -.42], [.5, 1.82, .1], .02), K], ...[1, -1].map(q => [box(.16, .1, .1), K, q * .9, 1.33, .74]), [rod([-.62, 1.8, -.4], [-.72, 2.9, -.85], .008, 5), K]]),
  metal: merge([[box(1.98, .15, .12), CH, 0, .72, -2.48], [box(1.98, .15, .12), CH, 0, .66, 2.46], ...both([.98, .72, -2.46], [1.06, .72, -2.12], .06, CH), ...both([.98, .66, 2.44], [1.06, .66, 2.1], .06, CH), ...both([.55, .5, -2.44], [.55, .78, -2.44], .03, CH), ...four.flatMap(x => [lug(x, .5, -2.4, .065, .4, S1), lug(x, .5, -2.61, .05, .02, '#0a0a0a')]), [rod([-.7, .55, -WH], [.7, .55, -WH], .07), S2], [new T.SphereGeometry(.17, 14, 10), S2, 0, .55, -WH],
    [new T.CapsuleGeometry(.12, .46, 6, 16), CH, 0, 1.99, -.2, 0, 0, PI / 2], [rod([.1, 1.98, -.2], [.62, 1.95, -.2], .02), S2], ...[1, -1].flatMap(q => [[coil(q * .74, WH), RD], [coil(q * .74, -WH), RD], [rod([q * .3, .5, WH + .3], [q * .86, .55, WH], .035), S2], [rod([q * .35, .6, -.35], [q * .78, .5, -WH], .045), S2]])]),
  lamp: merge([lug(.6, .86, 2.4, .12, .06, '#fff'), lug(-.6, .86, 2.4, .12, .06, '#fff')]), tail: merge([lug(.58, .95, -2.43, .1, .04, '#fff'), lug(-.58, .95, -2.43, .1, .04, '#fff')])
};
// Jackal: an open tube-frame buggy
const tube = (a, b, q = .038) => both(a, b, q, '#fff'), bar = (x, y, z) => [rod([-x, y, z], [x, y, z], .038), '#fff'];
const jackal = {
  shell: merge([[loft(-1.05, 2.15, 30, z => ({ hw: lerp(.52, .3, smooth(.8, 2.15, z)), yb: lerp(.46, .6, smooth(1.2, 2.15, z)), yt: curve([[-1.05, .86], [.6, .92], [1.3, 1.0], [2.15, .74]], z), r: .08, crown: .05, lean: .05 }), 30), '#fff'], ...tube([.58, .5, .95], [.6, .5, -1]), ...tube([.58, .5, .95], [.5, 1.2, .82]), ...tube([.5, 1.2, .82], [.46, 1.86, .1]), ...tube([.46, 1.86, .1], [.46, 1.88, -.72]), ...tube([.46, 1.88, -.72], [.5, .95, -2.05]), ...tube([.46, 1.88, -.72], [.6, .5, -1]), ...tube([.6, .5, -1], [.5, .95, -2.05]), ...tube([.6, 1.1, -.86], [.52, 1.12, .84], .03), ...tube([.6, .95, -.9], [.58, .5, .4], .026), bar(.46, 1.86, .1), bar(.46, 1.88, -.72), bar(.5, .95, -2.05), bar(.5, 1.2, .82), [rod([-.46, 1.88, -.72], [.46, 1.86, .1], .026), '#fff'], [box(.94, .02, .78), '#fff', 0, 1.9, -.31], ...[1, -1].map(q => [loft(-.42, .42, 10, z => ({ hw: .2, yb: 1.17 - z * z * .7, yt: 1.2 - z * z * .7, r: .01 }), 12).translate(q * 1.02, 0, WH), '#fff'])]),
  glass: merge([[box(.9, .02, .34), '#fff', 0, 1.33, .73, 1.1]]),
  trim: merge([[box(1.0, .06, 1.9), K, 0, .5, 0], ...[1, -1].flatMap(q => [[loft(-.62, -.42, 4, () => ({ hw: .2, yb: .7, yt: 1.5, r: .08 }), 16).translate(q * .26, 0, 0), '#17171a'], [box(.4, .12, .46), '#17171a', q * .26, .72, -.25], [new T.SphereGeometry(.13, 18, 14), '#e9e4d8', q * .26, 1.6, -.4], [box(.2, .07, .06), '#050505', q * .26, 1.6, -.28], [box(.34, .4, .26), '#3a3f45', q * .26, 1.24, -.4]]), [new T.TorusGeometry(.15, .018, 8, 20), K, .26, 1.16, .32, -.4], [box(1.02, .1, .08), K, 0, 1.99, .1], ...spare(0, 1.35, -1.55, 1.0), [box(.62, .4, .7), '#141416', 0, .78, -1.45]]),
  metal: merge([[cyl(.2, .2, .5, 20), S1, 0, .98, -1.5, 0, 0, PI / 2], ...[-.2, 0, .2].flatMap(z => [[cyl(.05, .05, .24), S1, .22, 1.0, -1.45 + z, 0, 0, -.7], [cyl(.05, .05, .24), S1, -.22, 1.0, -1.45 + z, 0, 0, .7]]), ...[.2, -.2].map(x => lug(x, .62, -2.05, .06, .7, S1)), [rod([-.8, .55, -WH], [.8, .55, -WH], .06), S2], [box(.7, .04, .5), S2, 0, .5, 1.95, -.4], ...both([.3, .6, 2.1], [.34, .92, 2.3], .03, S1), [rod([-.34, .92, 2.3], [.34, .92, 2.3], .03), S1], ...[1, -1].flatMap(q => [[rod([q * .4, .5, WH + .28], [q * .92, .55, WH], .03), S1], [rod([q * .4, .5, WH - .28], [q * .92, .55, WH], .03), S1], [rod([q * .5, .5, -.8], [q * .9, .55, -WH], .04), S1], [coil(q * .72, WH), RD], [coil(q * .74, -WH), RD]])]),
  lamp: merge([lug(.22, .86, 2.2, .1, .08, '#fff'), lug(-.22, .86, 2.2, .1, .08, '#fff'), ...[-.36, -.12, .12, .36].map(x => lug(x, 1.99, .15, .07, .05, '#fff'))]), tail: merge([[box(.12, .07, .04), '#fff', .5, .97, -2.1], [box(.12, .07, .04), '#fff', -.5, .97, -2.1]])
};
// Mesa: a boxy expedition 4x4
const mesa4 = {
  shell: merge([[hull(-2.3, 2.3, { hw: .88, flare: .2, yb: .58, r: .05, fen: .05, nose: .12, taper: .03, top: [[-2.3, 1.3], [.8, 1.32], [1.0, 1.32], [2.2, 1.26], [2.3, 1.22]] }), '#fff'], [loft(-2.2, .62, 10, () => ({ hw: .8, yb: 2.03, yt: 2.13, r: .05, crown: .02 }), 24), '#fff'], ...both([.86, 1.3, .96], [.77, 2.06, .58], .045, '#fff'), ...both([.87, 1.3, -.1], [.8, 2.06, -.1], .05, '#fff'), ...both([.87, 1.3, -1.12], [.8, 2.06, -1.12], .05, '#fff'), ...both([.86, 1.3, -2.22], [.78, 2.06, -2.14], .06, '#fff')]),
  glass: glassCab(-2.26, .58, -2.12, 1.0, 1.24, 2.07, .86, .09, .05),
  trim: merge([[box(1.46, .62, 4.1), '#050505', 0, .88, 0], [box(1.3, .3, .06), K, 0, 1.0, 2.29], ...[-.3, -.18, -.06, .06, .18, .3].map(x => [box(.05, .26, .08), '#45474a', x, 1.0, 2.29]), [box(2, .2, .24), G, 0, .66, 2.4], [box(1.9, .18, .2), G, 0, .66, -2.36], ...[1, -1].flatMap(q => [[box(.16, .05, 1.5), G, q * 1.02, .52, 0], [box(.2, .14, .1), K, q * 1.0, 1.42, .82], [rod([q * .72, 2.27, -2.1], [q * .72, 2.27, .45], .025), K], ...[-2.1, -1.25, -.4, .45].map(z => [rod([q * .72, 2.14, z], [q * .72, 2.27, z], .02), K])]), ...[-2.1, -1.68, -1.25, -.82, -.4, .02, .45].map(z => [rod([-.72, 2.22, z], [.72, 2.22, z], .018), K]), [rod([.93, 1.25, 1.2], [.9, 2.2, .66], .045), K], [box(.12, .1, .14), K, .9, 2.24, .68], [box(.8, .26, .6), '#5b5a3a', -.2, 2.38, -1.5], ...spare(0, 1.35, -2.44, 0), [box(1.2, .09, .08), K, 0, 2.32, .5]]),
  metal: merge([[cyl(.27, .27, .2, 20), S1, 0, 1.35, -2.42, PI / 2], ...both([.42, .6, 2.5], [.42, 1.22, 2.46], .035, S2), [rod([-.42, 1.22, 2.46], [.42, 1.22, 2.46], .035), S2], [rod([-.42, .95, 2.49], [.42, .95, 2.49], .03), S2], lug(.7, .5, -2.4, .055, .4, S1), [box(.3, .34, .16), '#8a2f22', .42, 2.42, -.75], [box(.3, .34, .16), '#8a2f22', .42, 2.42, -.98], [rod([-.7, .55, -WH], [.7, .55, -WH], .07), S2], [rod([-.7, .55, WH], [.7, .55, WH], .07), S2], ...[1, -1].flatMap(q => [[coil(q * .74, WH), S2], [coil(q * .74, -WH), S2]])]),
  lamp: merge([lug(.6, 1.02, 2.32, .13, .06, '#fff'), lug(-.6, 1.02, 2.32, .13, .06, '#fff'), [box(1.1, .05, .03), '#fff', 0, 2.32, .55]]), tail: merge([[box(.1, .24, .04), '#fff', .78, 1.05, -2.33], [box(.1, .24, .04), '#fff', -.78, 1.05, -2.33]])
};
const lathe = (pts, n = 36) => { const g = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n); g.rotateZ(-PI / 2); return g; };
const tyreGeo = merge([[lathe([[.3, -.17], [.36, -.205], [.46, -.215], [.515, -.19], [.53, -.12], [.535, 0], [.53, .12], [.515, .19], [.46, .215], [.36, .205], [.3, .17]]), '#17171a'],
  ...Array.from({ length: 26 }, (_, i) => { const a = i / 26 * PI * 2; return [-1, 0, 1].map(s => [box(s ? .13 : .12, .045, s ? .075 : .085), '#1c1c1f', s * .145, cos(a + s * s * .12) * .54, sin(a + s * s * .12) * .54, a + s * s * .12, 0, s * -.12]); }).flat()]);
const rimGeo = merge([[lathe([[.3, -.18], [.325, -.195], [.325, -.15], [.27, -.1], [.27, .1], [.325, .15], [.325, .195], [.3, .18]]), S2], [cyl(.08, .08, .3, 16), S1, 0, 0, 0, 0, 0, PI / 2], [cyl(.2, .2, .05, 24), '#55565a', 0, 0, 0, 0, 0, PI / 2],
  ...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * PI * 2; return [-1, 1].flatMap(s => [[rod([s * .13, cos(a) * .05, sin(a) * .05], [s * .1, cos(a + .13) * .29, sin(a + .13) * .29], .024, 6), S1], [rod([s * .13, cos(a) * .05, sin(a) * .05], [s * .1, cos(a - .13) * .29, sin(a - .13) * .29], .024, 6), S1], [cyl(.013, .013, .04, 6), S2, s * .15, cos(a + .5) * .055, sin(a + .5) * .055, 0, 0, PI / 2]]); }).flat()]);

const fx2 = [[-.5, .52, -2.6], [.5, .52, -2.6]];
// top speed, pull, grip, off-road drag
const models = [
  { name: 'Rattler', about: 'Fastest flat out', ...rattler, st: 0, rust: 1, wx: .99, fx: four.map(x => [x, .5, -2.6]), top: 1.045, pull: .95, grip: .93, rough: 1 },
  { name: 'Ridgeback', about: 'Steady all-rounder', shell: shellGeo, glass: glassGeo, trim: trimGeo, metal: metalGeo, lamp: lampGeo, tail: tailGeo, st: 1, rust: 0, wx: .98, fx: fx2, top: 1.015, pull: 1, grip: 1, rough: .9 },
  { name: 'Jackal', about: 'Quick away, nimble', ...jackal, st: 0, rust: .15, wx: 1.03, fx: [[-.2, .62, -2.4], [.2, .62, -2.4]], top: .99, pull: 1.2, grip: 1.12, rough: .95 },
  { name: 'Mesa', about: 'Strong off the road', ...mesa4, st: 0, rust: .45, wx: .99, fx: [[.7, .5, -2.6]], top: 1, pull: 1.06, grip: 1.05, rough: .5 }
];

function sweep(pts, r, along, around, ribs) { // ribbed, round-tipped cactus limb
  const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), nX = new T.Vector3(0, 0, 1), a = new T.Vector3(), t = new T.Vector3(), p = new T.Vector3(), col = [];
  const g = gridGeo(around, along, (u, v) => { c.getPointAt(min(1, v), p); c.getTangentAt(min(1, v), t); a.crossVectors(nX, t).normalize(); const th = u * PI * 2, rib = abs(cos(th * ribs / 2)), end = sqrt(max(0, 1 - max(0, (v - .8) / .2) ** 2)), q = r * (.86 + .16 * rib) * max(.02, end) * (.9 + .1 * smooth(0, .15, v)); col.push(...Array(3).fill(.5 + .6 * rib)); return [p.x + a.x * cos(th) * q, p.y + a.y * cos(th) * q, p.z + sin(th) * q]; }, true);
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return g;
}
const cactusGeo = c => merge([[sweep([[0, -.3, 0], [.04, 2.4, 0], [0, 5.4, 0]], .4, 12, 30, 10), c], [sweep([[.2, 2.0, 0], [.95, 2.1, 0], [1.3, 2.6, 0], [1.34, 4.2, 0]], .25, 12, 24, 8), c], [sweep([[-.2, 2.7, 0], [-.8, 2.8, 0], [-1.08, 3.2, 0], [-1.1, 4.3, 0]], .22, 12, 24, 8), c]]);
function scrubGeo(R, a, b) { const p = []; for (let i = 0; i < 34; i++) { const an = R() * 7, l = .4 + R() * .65, t = .15 + R() * .85, g = new T.ConeGeometry(.011 + R() * .008, l, 3, 1, true); g.translate(0, l / 2, 0); p.push([g, i % 3 ? b : a, cos(an) * .07, 0, sin(an) * .07, sin(an) * t, 0, -cos(an) * t]); } return merge(p); }
function boulderGeo(R, w = 26, h = 18) { // a sphere cut by random planes, which gives natural flat faces and worn edges
  const pl = []; for (let i = 0; i < 15; i++) pl.push([new T.Vector3(R() - .5, R() - .5, R() - .5).normalize(), .62 + R() * .36]);
  const g = new T.SphereGeometry(1, w, h), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1.05; for (const [n, d] of pl) { const q = v.dot(n); if (q > .05) { const k = d / q, m = .06, hh = clamp(.5 + .5 * (r - k) / m, 0, 1); r = lerp(r, k, hh) - m * hh * (1 - hh); } } v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g;
}
function mesaGeo(R, noise, r, ht, far) { // eroded cliffs above a skirt of fallen rock
  const o = R() * 900, W = far ? 110 : 96, H = far ? 34 : 30, cl = .3 + R() * .12;
  return gridGeo(W, H, (u, v) => {
    const a = u * PI * 2, cx = cos(a), sx = sin(a), lob = .74 + noise(cx * 1.3 + o, sx * 1.3 + o) * .55, fl = noise(cx * 7 + o, sx * 7 + o) * .13 + noise(cx * 19 + o, sx * 19 + o) * .06, t = v / .93; let rr, y;
    if (v < .93) { y = t; const talus = smooth(cl, 0, t), led = (floor(t * 5.2 + noise(cx * 2 + o, sx * 2) * .7) / 5.2) * .12; rr = (.93 + talus * .5 - led - max(0, t - cl) * .05) * lob - fl * smooth(cl * .7, cl * 1.2, t) + (noise(cx * 9 + o, t * 11 + sx * 9) - .5) * .05; } else { const q = (v - .93) / .07; y = 1 + q * .015; rr = (.8 * lob - fl) * (1 - q); }
    return [sx * rr * r, y * ht * (1 + (v > .8 ? (noise(cx * 3 + o, sx * 3 + o) - .5) * .12 * (v < 1 ? 1 : 0) : 0)), cx * rr * r];
  }, true);
}
function archGeo(noise, R0, r) { return gridGeo(40, 60, (u, v) => { const a = v * PI, th = u * PI * 2, th2 = u === 1 ? 0 : th, k = noise(cos(a) * 3 + 40, sin(a) * 3 + cos(th2) * 1.4 + 40), k2 = noise(a * 9 + cos(th2) * 2.5 + 20, sin(th2) * 2.5 + 20), q = r * (.62 + k * .7 + (k2 - .5) * .35) * (1 + .35 * cos(a) ** 4), d = R0 + cos(th) * q + 1.2; return [cos(a) * d, sin(a) * d * .95, -sin(th) * q * 1.1]; }, true); }

/* ---------- Sky, clouds and image-based light ---------- */
const skyMat = new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
  uniforms: { top: { value: C(0) }, mid: { value: C(0) }, hor: { value: C(0) }, glow: { value: C(0) }, gnd: { value: C(0) }, sd: U.uSun, night: { value: 0 }, disc: { value: 1 }, cov: { value: .5 }, time: { value: 0 } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}',
  fragmentShader: `uniform vec3 top,mid,hor,glow,gnd,sd;uniform float night,disc,cov,time;varying vec3 d;
  float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float a=.5,r=0.;for(int i=0;i<6;i++){r+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return r;}
  float h3(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.7)))*43758.5);}
  void main(){vec3 n=normalize(d);float y=max(n.y,0.),s=max(dot(n,sd),0.);
  vec3 c=mix(hor,mid,1.-exp(-y*7.));c=mix(c,top,1.-exp(-y*2.1));c=mix(c,glow,pow(s,5.)*.42*exp(-y*2.4));c+=glow*(pow(s,40.)*.5+pow(s,400.)*2.2)*disc*(1.-night*.8);
  if(n.y>.01){vec2 p=n.xz/(n.y+.12);vec2 w=vec2(time*.004,0.);float ci=fb(p*vec2(.55,1.7)+w+fb(p*.8)*1.2),cu=fb(p*1.05+w*2.+9.);
    float a=smoothstep(.5,.85,ci)*.45+smoothstep(1.-cov,1.32-cov,cu);a=clamp(a,0.,1.)*smoothstep(.015,.17,n.y);
    float sh=clamp((fb(p*1.05+w*2.+9.+normalize(sd.xz+.001)*.14)-cu)*3.4+.45,0.,1.);
    vec3 cc=mix(mix(hor,glow,.35)*1.25,mix(mid,top,.35)*.8+hor*.12,sh);cc+=glow*pow(s,9.)*(1.-sh)*1.1;c=mix(c,cc,a*.88);
    if(night>.5){vec3 q=n*210.;float r=h3(floor(q));c+=(1.-a)*step(.9935,r)*smoothstep(.3,.0,length(fract(q)-.5))*smoothstep(.03,.25,y)*(.25+pow(h3(floor(q)+3.),6.)*3.);
      float mw=exp(-pow(dot(n,normalize(vec3(.5,.45,-.7)))/.2,2.));c+=(1.-a)*mw*vec3(.05,.055,.08)*(.3+fb(n.xz*5.+n.y*4.)*1.4);}
    float ds=smoothstep(.99955,.99968,dot(n,sd));c=mix(c,glow*mix(26.,5.,night),ds*disc*(1.-a*.8));}
  c=mix(c,gnd,smoothstep(.0,-.06,n.y)*(1.-disc));
  gl_FragColor=vec4(c,1.);}`
});
const envScene = new T.Scene(), envBall = new T.Mesh(new T.SphereGeometry(10, 32, 20), skyMat); envBall.frustumCulled = false; envScene.add(envBall);
const pm = new T.PMREMGenerator(renderer); let envRT;
function environment(scene, S) {
  const u = skyMat.uniforms, k = S.skyI; u.top.value.set(S.top).multiplyScalar(k); u.mid.value.set(S.mid).multiplyScalar(k); u.hor.value.set(S.hor).multiplyScalar(k); u.glow.value.set(S.glow).multiplyScalar(S.glowI); u.gnd.value.set(S.sand).multiplyScalar(S.gndI); u.night.value = S.night ? 1 : 0; u.cov.value = S.cloud;
  U.uSun.value.set(...S.sun).normalize(); U.uGlow.value.set(S.glow).multiplyScalar(S.glowI * .85); U.uR1.value.set(S.rock); U.uR2.value.set(S.rock2); U.uSand.value.set(S.sand); U.uRoad.value.set(S.road); U.uCrack.value = S.crack; scene.fog.color.copy(u.hor.value);
  u.disc.value = 0; const rt = pm.fromScene(envScene, .02, .1, 100); u.disc.value = 1; if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; P.expo.value = S.expo; P.warm.value.set(S.grade); P.ray.value = S.rays; P.haze.value = S.haze;
}

/* ---------- Smoke sprite for dust ---------- */
const smokeT = (() => { const n = 128, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, r = Math.hypot(u - .5, v - .5) * 2, f = fbm(u, v, 4, 6, 77), a = clamp((1 - r) * 1.5, 0, 1) * smooth(.22 + r * .25, .8, f + .16), i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 150 + f * 110; d[i + 3] = a * 255; } const t = new T.DataTexture(d, n, n); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();

/* ---------- Camera effects ---------- */
const P = { tC: { value: null }, tD: { value: null }, tA: { value: null }, tB: { value: null }, tY: { value: null }, tN: U.tR, res: { value: new T.Vector2() }, pI: { value: new T.Matrix4() }, vpI: { value: new T.Matrix4() }, vpO: { value: new T.Matrix4() }, expo: { value: 1 }, warm: { value: new T.Color(1, 1, 1) }, ray: { value: 0 }, haze: { value: 0 }, sun2: { value: new T.Vector3() }, mb: { value: 0 }, t: { value: 0 }, dir: { value: new T.Vector2() }, far: { value: 4000 }, src: { value: null }, up: { value: 0 }, fx: { value: 1 } };
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', pass = f => new T.ShaderMaterial({ uniforms: P, vertexShader: VS, fragmentShader: 'varying vec2 u;uniform vec2 res;uniform float t;\n' + f, depthTest: false, depthWrite: false });
const aoM = pass(`uniform sampler2D tD;uniform mat4 pI;
  vec3 vp(vec2 q){vec4 p=pI*vec4(q*2.-1.,texture2D(tD,q).x*2.-1.,1.);return p.xyz/p.w;}
  void main(){vec3 p=vp(u);float o=0.;if(-p.z<130.){vec2 e=1./res;vec3 l=vp(u-vec2(e.x,0)),r=vp(u+vec2(e.x,0)),b=vp(u-vec2(0,e.y)),a=vp(u+vec2(0,e.y));
  vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p,dy=abs(b.z-p.z)<abs(a.z-p.z)?p-b:a-p;vec3 n=normalize(cross(dx,dy));
  float R=1.1,ph=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283,sr=min(R*res.y*.8/-p.z,res.y*.13);
  for(int i=0;i<11;i++){float k=(float(i)+.5)/11.,a2=ph+k*18.;vec3 v=vp(u+vec2(cos(a2),sin(a2))*k*sr*e)-p;float d=dot(v,v);o+=max(0.,dot(v,n)-.02+p.z*.0009)/(d+.05)*max(0.,1.-d/(R*R*2.));}o=o/11.*2.*(1.-smoothstep(70.,130.,-p.z));}
  gl_FragColor=vec4(clamp(1.-o,0.,1.));}`);
const rayM = pass(`uniform sampler2D tC,tD;uniform vec3 sun2;void main(){vec3 c=vec3(0.);vec2 d=(sun2.xy-u)/26.,q=u+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float w=1.;for(int i=0;i<26;i++){if(texture2D(tD,q).x>.99999)c+=min(texture2D(tC,q).rgb,vec3(5.))*w;q+=d;w*=.955;}gl_FragColor=vec4(c/26.*sun2.z,1.);}`);
const dnM = pass(`uniform sampler2D src;uniform vec2 dir;uniform float up;void main(){vec3 c=vec3(0.);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec3 q=min(texture2D(src,u+vec2(x,y)*dir).rgb,vec3(40.));float l=max(q.r,max(q.g,q.b));if(up<.5)q*=smoothstep(.9,2.2,l);c+=q*(x==0?2.:1.)*(y==0?2.:1.);}gl_FragColor=vec4(c/16.,1.);}`);
const addM = dnM.clone(); addM.uniforms = P; addM.blending = T.AdditiveBlending; addM.transparent = true;
const endM = pass(`uniform sampler2D tC,tD,tA,tB,tY,tN;uniform mat4 vpI,vpO;uniform float expo,ray,haze,mb,fx;uniform vec3 warm;uniform vec2 dir;
  vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
  void main(){float z=texture2D(tD,u).x;vec4 w=vpI*vec4(u*2.-1.,z*2.-1.,1.);w/=w.w;vec4 o=vpO*w;vec2 q=u;
  vec4 cn=vpI*vec4(u*2.-1.,-1.,1.);float ds=distance(w.xyz,cn.xyz/cn.w);
  q+=(texture2D(tN,vec2(u.x*3.,u.y*9.-t*.22)).xy-.5)*.0035*haze*smoothstep(90.,420.,ds)*step(z,.99999)*fx;
  vec2 vel=(u-(o.xy/o.w*.5+.5))*mb*smoothstep(9.,24.,ds);float L=length(vel);vel*=min(1.,.035/max(L,1e-5));
  vec3 c=vec3(0.);float ji=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;for(int i=0;i<8;i++)c+=min(texture2D(tC,q+vel*((float(i)+ji)/8.-.5)).rgb,vec3(60.));c/=8.;
  vec2 e=1.1/res;float ao=0.;for(int x=-1;x<3;x++)for(int y=-1;y<3;y++)ao+=texture2D(tA,q+e*(vec2(x,y)-.5)).x;ao/=16.;
  c*=mix(vec3(1.),mix(vec3(ao),vec3(1.),smoothstep(1.,5.,max(c.r,c.g))),fx);
  c+=texture2D(tB,u).rgb*.05+texture2D(tY,u).rgb*ray*fx;
  c=aces(c*expo*warm);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.05);
  vec2 v=u-.5;c*=1.-dot(v,v)*.62;c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
  float g=fract(sin(dot(gl_FragCoord.xy+fract(t)*91.,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*.026*(1.-l*.6);gl_FragColor=vec4(c,1.);}`);
const fsS = new T.Scene(), fsC = new T.Camera(), tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); const fsQ = new T.Mesh(tri, endM); fsQ.frustumCulled = false; fsS.add(fsQ);
const hdr = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
let main, ao, ray, bl = [], W = 0, Hh = 0; const rtO = { type: T.HalfFloatType, depthBuffer: false }, sz = new T.Vector2(), VP = new T.Matrix4(), s3 = new T.Vector3();
const white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); white.needsUpdate = black.needsUpdate = true;
function targets(w, h) {
  for (const r of [main, ao, ray, ...bl]) if (r) { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); } W = w; Hh = h; const q = k => [max(1, w >> k), max(1, h >> k)];
  main = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 }); main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
  ao = new T.WebGLRenderTarget(...q(1), { depthBuffer: false }); ray = new T.WebGLRenderTarget(...q(2), rtO); bl = [1, 2, 3, 4, 5, 6].map(k => new T.WebGLRenderTarget(...q(k), rtO));
}
const run = (m, rt) => { fsQ.material = m; renderer.setRenderTarget(rt); renderer.render(fsS, fsC); };
const post = { quality: 2, render(scene, cam, dt, blur, cut) {
  skyMat.uniforms.time.value += dt;
  if (!hdr) { renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = P.expo.value; renderer.render(scene, cam); return; }
  renderer.getDrawingBufferSize(sz); if (sz.x !== W || sz.y !== Hh) targets(sz.x, sz.y);
  renderer.setRenderTarget(main); renderer.render(scene, cam);
  const hi = this.quality > 0; P.fx.value = hi ? 1 : 0; P.tC.value = main.texture; P.tD.value = main.depthTexture; P.t.value = (P.t.value + dt) % 100; P.pI.value.copy(cam.projectionMatrixInverse);
  VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (cut) P.vpO.value.copy(VP); P.vpI.value.copy(VP).invert(); P.mb.value = blur && dt ? min(1.2, .6 * (1 / 60) / dt) : 0;
  renderer.autoClear = false; P.res.value.set(W >> 1, Hh >> 1);
  if (hi) { run(aoM, ao); P.tA.value = ao.texture; } else P.tA.value = white;
  s3.copy(U.uSun.value).multiplyScalar(1000).add(cam.position).project(cam); const d = U.uSun.value.dot(cam.getWorldDirection(new T.Vector3())); P.sun2.value.set(s3.x * .5 + .5, s3.y * .5 + .5, d > 0 ? smooth(.2, .75, d) : 0);
  if (hi && P.ray.value && P.sun2.value.z > 0) { run(rayM, ray); P.tY.value = ray.texture; } else P.tY.value = black;
  for (let i = 0; i < bl.length; i++) { const s = i ? bl[i - 1] : main; P.src.value = s.texture; P.dir.value.set(1 / s.width, 1 / s.height); P.up.value = i ? 1 : 0; run(dnM, bl[i]); }
  P.up.value = 1; for (let i = bl.length - 1; i > 0; i--) { P.src.value = bl[i].texture; P.dir.value.set(1 / bl[i].width, 1 / bl[i].height); run(addM, bl[i - 1]); }
  P.tB.value = bl[0].texture; P.res.value.set(W >> 1, Hh >> 1); run(endM, null); renderer.autoClear = true; P.vpO.value.copy(VP);
} };
return { U, models, merge, box, cyl, rod, std, terrainMat, roadMat, rockMat, plantMat, dryMat, trimMat, metalMat, rubberMat, glassMat, lampMat, tailMat, paintMat, shellGeo, glassGeo, trimGeo, metalGeo, lampGeo, tailGeo, tyreGeo, rimGeo, cactusGeo, scrubGeo, boulderGeo, mesaGeo, archGeo, skyMat, environment, smokeT, post };
};
