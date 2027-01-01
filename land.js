// Castle sandbox: the editable land. A grid of cells with whole-number heights,
// drawn as one smooth model with slopes (1 step) and cliffs (2 steps or more).
import * as THREE from 'three';
import { HX, HZ, lerp, ss, vn, enhance, put, capture, reseed, mats } from './parts.js';

export const NX = 2 * HX, NZ = 2 * HZ, MAXL = 20, SURF = ['grass', 'dirt', 'sand', 'rock', 'cobble', 'marsh'], BOG = 5;
const RES = 4, VX = NX * RES + 1, VZ = NZ * RES + 1, N = NX * NZ;

export const grid = { lev: new Uint8Array(N).fill(2), wat: new Uint8Array(N), ford: new Uint8Array(N), surf: new Uint8Array(N) };
export const cell = (i, j) => Math.min(NZ - 1, Math.max(0, j)) * NX + Math.min(NX - 1, Math.max(0, i));
export const cellAt = (x, z) => cell(Math.floor(x + HX), Math.floor(z + HZ));
export const inside = (x, z) => Math.abs(x) < HX && Math.abs(z) < HZ;
/* Solid top of a cell, or the water line where there is water. */
export const topAt = (x, z) => { const c = cellAt(x, z); return Math.max(grid.lev[c], grid.wat[c]); };
export const waterY = w => w - .35;

const hts = new Float32Array(VX * VZ), pos = new Float32Array(VX * VZ * 3), nor = new Float32Array(VX * VZ * 3), mask = new Float32Array(VX * VZ * 4), wet = new Float32Array(VX * VZ), bog = new Float32Array(VX * VZ);

function sample(x, z, out) {
  const { lev, wat, ford, surf } = grid;
  const fx = x + HX - .5 + (vn(x * .9 + 40, z * .9) - .5) * .5, fz = z + HZ - .5 + (vn(x * .9, z * .9 + 70) - .5) * .5;
  const i = Math.floor(fx), j = Math.floor(fz), u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fz - j));
  const c = [cell(i, j), cell(i + 1, j), cell(i, j + 1), cell(i + 1, j + 1)], w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
  const lo = Math.min(lev[c[0]], lev[c[1]], lev[c[2]], lev[c[3]]), hi = Math.max(lev[c[0]], lev[c[1]], lev[c[2]], lev[c[3]]);
  let y = lo;
  const n = hi - lo, k = n === 1 ? .36 : .2;
  for (let L = lo + 1; L <= hi; L++) {
    let f = 0; for (let q = 0; q < 4; q++) if (lev[c[q]] >= L) f += w[q];
    const thr = .5 + (n > 1 ? ((L - lo - .5) / n - .5) * .22 : 0); y += ss(thr - k, thr + k, f);
  }
  let wt = 0, fd = 0, bg = 0; out.m0 = out.m1 = out.m2 = out.m3 = 0;
  for (let q = 0; q < 4; q++) { if (wat[c[q]]) { wt += w[q]; if (ford[c[q]]) fd += w[q]; } const s = surf[c[q]]; if (s === BOG) bg += w[q]; else if (s) out['m' + (s - 1)] += w[q]; }
  if (fd) y += fd * (.42 + .38 * ss(.45, .75, vn(x * 1.7, z * 1.7)));
  if (bg) y -= bg * (.05 + .16 * ss(.42, .62, vn(x * 1.5 + 9, z * 1.5)));   // wet hollows between the tufts
  out.y = y + (vn(x * .6, z * .6) - .5) * .08; out.wet = wt; out.bog = bg;
}

const geo = new THREE.BufferGeometry();
{
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('mask', new THREE.BufferAttribute(mask, 4)); geo.setAttribute('wet', new THREE.BufferAttribute(wet, 1)); geo.setAttribute('bog', new THREE.BufferAttribute(bog, 1));
  const idx = new Uint32Array((VX - 1) * (VZ - 1) * 6); let k = 0;
  for (let j = 0; j < VZ - 1; j++) for (let i = 0; i < VX - 1; i++) { const a = j * VX + i, b = a + 1, c = a + VX, d = c + 1; idx.set([a, c, b, b, c, d], k); k += 6; }
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), Math.hypot(HX, HZ) + 14);
}
const landMat = enhance(new THREE.MeshStandardMaterial({ roughness: .96 }), {
  vary: 'attribute vec4 mask; attribute float wet,bog; varying vec4 vMask; varying float vWet,vBog;', pass: 'vMask=mask; vWet=wet; vBog=bog;', fragVary: 'varying vec4 vMask; varying float vWet,vBog;', rough: 'roughnessFactor=mix(roughnessFactor,.3,pool);', bump: ['.22', '3.4'],
  colour: `float pool=0.; { float a=f3(vW*.45), b=f3(vW*2.6), c=n3(vW*13.);
    vec3 grass=mix(S(98.,108.,60.),S(130.,130.,76.),smoothstep(.25,.78,a)); grass=mix(grass,S(116.,100.,66.),smoothstep(.58,.78,b)*.55); grass*=.78+.44*c;
    float band=n3(vec3(vW.x*.25,vW.y*3.2+a*2.,vW.z*.25));
    vec3 rock=mix(S(104.,97.,88.),S(170.,160.,143.),band*.65+b*.45); rock*=.72+.5*c;
    vec3 dirt=mix(S(134.,110.,80.),S(166.,142.,106.),b)*(.8+.35*c);
    vec3 sand=mix(S(196.,176.,130.),S(218.,202.,160.),b)*(.86+.24*c);
    vec2 cp=vW.xz*2.6; float cj=n3(vec3(floor(cp+.25*vec2(b,a)),1.)); vec2 cf=abs(fract(cp+.25*vec2(b,a))-.5);
    vec3 cob=mix(S(132.,122.,106.),S(176.,164.,142.),cj)*(1.-.5*smoothstep(.36,.5,max(cf.x,cf.y)))*(.85+.25*c);
    float e=(b-.5)*.6; vec3 q=grass;
    q=mix(q,dirt,smoothstep(.35,.65,vMask.x+e)); q=mix(q,sand,smoothstep(.35,.65,vMask.y+e)); q=mix(q,rock,smoothstep(.35,.65,vMask.z+e)); q=mix(q,cob,smoothstep(.4,.6,vMask.w+e*.5));
    float ny=normalize(vWN).y;
    { float h=f3(vec3(vW.x*1.15+9.,2.,vW.z*1.15)), g=smoothstep(.35,.65,vBog+e*.7); vec3 mud=mix(S(58.,48.,33.),S(92.,78.,52.),b), moss=mix(S(72.,84.,40.),S(106.,112.,58.),smoothstep(.3,.7,b)); vec3 m=mix(mud,moss,smoothstep(.45,.58,h+(b-.5)*.25))*(.8+.35*c);
      pool=g*smoothstep(.43,.37,h)*smoothstep(.9,.97,ny); q=mix(q,m,g); q=mix(q,S(44.,56.,50.),pool); }
    q=mix(q,mix(S(96.,84.,62.),S(140.,128.,104.),smoothstep(.45,.6,n3(vW*3.)))*(.7+.5*c),smoothstep(.25,.6,vWet+(b-.5)*.3));
    q=mix(q,rock,smoothstep(.74,.56,ny+(b-.5)*.16));
    diffuseColor.rgb=q; }` });
export const land = new THREE.Mesh(geo, landMat); land.castShadow = land.receiveShadow = true;

/* Reeds and tufts that come with the marsh. Always the same for a cell, so nothing jumps when the land is redrawn. */
export const reeds = new THREE.Group(); let clumps = null; const LOT = 2600;
function growReeds() {
  const list = []; for (let c = 0; c < N && list.length < LOT * 2; c++) if (grid.surf[c] === BOG && !grid.wat[c]) for (let i = 0; i < 2; i++) { const a = Math.abs(Math.sin(c * 12.9898 + i * 78.233) * 43758.5453) % 1, b = a * 97 % 1, d = a * 53 % 1; if (b < .3) continue; const x = c % NX - HX + .15 + a * .7, z = (c / NX | 0) - HZ + .15 + d * .7; list.push([x, heightAt(x, z), z, a * 6.28, .7 + b * .6, b > .72 ? 1 : 0]); }
  if (!list.length && !clumps) return; clumps ||= [0, 1].map(k => { reseed(91 + k); const g = capture(() => { for (let i = 0; i < (k ? 7 : 9); i++) { const a = i * 2.4, r = .05 + (i % 3) * .07, h = k ? .55 + (i * 7 % 5) * .1 : .22 + (i * 5 % 4) * .06, t = .12 + (i % 4) * .07; put('paint', new THREE.ConeGeometry(k ? .024 : .034, h, 3).translate(0, h / 2, 0), Math.sin(a) * r, -.05, Math.cos(a) * r, { c: i % 3 ? 0x7d8c44 : 0xa89c58, ry: a, rx: t }); if (k && i % 3 === 1) put('paint', new THREE.CylinderGeometry(.04, .04, .17, 5).translate(0, h, 0), Math.sin(a) * r, -.05, Math.cos(a) * r, { c: 0x6b4526, ry: a, rx: t }); } }).paint, m = new THREE.InstancedMesh(g, mats.paint, LOT); m.frustumCulled = false; m.receiveShadow = true; reeds.add(m); return m; });
  const at = [0, 0]; for (const [x, y, z, a, s, k] of list) if (at[k] < LOT) clumps[k].setMatrixAt(at[k]++, spot.makeRotationY(a).scale(one.set(s, s, s)).setPosition(x, y, z)); clumps.forEach((m, k) => { m.count = at[k]; m.instanceMatrix.needsUpdate = true; });
}

// cut edge of the model base
const edgeGeo = new THREE.BufferGeometry(), edgeN = 2 * (VX + VZ), eg = [[], []];
{
  const push = (a, b) => { for (let k = a; k !== b.end + b.step; k += b.step) eg[0].push(k); eg[1].push(eg[0].length); };
  push((VZ - 1) * VX, { end: VZ * VX - 1, step: 1 }); push(VX - 1, { end: 0, step: -1 }); push(0, { end: (VZ - 1) * VX, step: VX }); push(VZ * VX - 1, { end: VX - 1, step: -VX });
  const col = new Float32Array(edgeN * 6), a = new THREE.Color(0x6e5338), b = new THREE.Color(0x3a2a1c), ix = [];
  for (let k = 0; k < edgeN; k++) { col.set([a.r, a.g, a.b, b.r, b.g, b.b], k * 6); if (k && !eg[1].includes(k)) ix.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1); }
  edgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgeN * 6), 3)); edgeGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); edgeGeo.setIndex(ix);
  const n = new Float32Array(edgeN * 6); let s = 0; [[0, 0, 1], [0, 0, -1], [-1, 0, 0], [1, 0, 0]].forEach((v, q) => { for (; s < eg[1][q]; s++) n.set([...v, ...v], s * 6); });
  edgeGeo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}
export const edge = new THREE.Mesh(edgeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide })); edge.castShadow = edge.receiveShadow = true; edge.frustumCulled = false;

// water: poured resin, with painted white falls where it drops
const waterMat = enhance(new THREE.MeshPhysicalMaterial({ roughness: .12, clearcoat: 1, clearcoatRoughness: .08, transparent: true, opacity: .9, side: THREE.DoubleSide }), {
  clean: 1, vary: 'attribute float edge; varying float vE;', pass: 'vE=edge;', fragVary: 'varying float vE;', bump: ['.1', '1.6'],
  colour: `{ float n=f3(vec3(vW.x*1.1,vW.y*.6,vW.z*1.7)); vec3 w=mix(S(84.,124.,112.),S(38.,78.,80.),smoothstep(.45,1.,vE+(n-.5)*.4)); w=mix(w,S(120.,160.,156.),step(vE,-.5));
    float foam=smoothstep(.62,.8,n+smoothstep(.85,.35,vE)*.3+smoothstep(.2,0.,vE)*.22); float fall=step(vE,-.5); float veil=f3(vec3(vW.x*5.5,vW.y*.3,vW.z*5.5))*.6+f3(vec3(vW.x*13.+3.,vW.y*.55,vW.z*13.))*.5; foam=mix(foam,smoothstep(.36,.66,veil+smoothstep(-1.6,-2.,vE)*.3-smoothstep(-1.15,-1.,vE)*.35),fall);
    diffuseColor.rgb=mix(w,S(214.,222.,212.),foam*mix(.65,.92,fall)); }` });
export const water = new THREE.Mesh(new THREE.BufferGeometry(), waterMat); water.receiveShadow = true; water.frustumCulled = false;
// foam and spray where a fall lands: white cotton-wool balls
const spray = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), enhance(new THREE.MeshStandardMaterial({ color: 0xeef3f0, roughness: 1, emissive: 0x2c3433 }), { clean: 1 }), 1500); spray.frustumCulled = false; spray.receiveShadow = true; spray.count = 0; water.add(spray);
/* Falls: one curved sheet per run of falling edges. Each corner has one profile, shared by the edges that meet there, that
   follows the rock on its way down, so there are no gaps and no stone pokes through. */
const DROPS = 9, spot = new THREE.Matrix4(), one = new THREE.Vector3();
function falls(list, sheet, foot) {
  const ends = new Map(), key = (x, z, y) => x + ',' + z + ',' + y; let n = 0;
  for (const f of list) for (const [x, z] of [f.a, f.b]) { const k = key(x, z, f.y), e = ends.get(k) || { x, z, dx: 0, dz: 0, n: 0 }; e.dx += f.dx; e.dz += f.dz; e.n++; ends.set(k, e); }
  const line = (x, z, dx, dz, y, low, out) => {
    const l = Math.hypot(dx, dz) || 1, p = []; dx /= l; dz /= l; let s = 0; const drop = y - low; p.push([x - dx * .12, y + .012, z - dz * .12, -1]);   // tucked over the edge of the water above
    for (let k = 0; k < DROPS; k++) { const t = k / (DROPS - 1), Y = y - drop * t * (.35 + .65 * t); while (s < 1.3 && heightAt(x + dx * s, z + dz * s) > Y - .02) s += .08; const d = s >= 1.3 ? -.15 /* solid rock this way: stay hidden in it */ : Math.max(s + out, (.05 + .34 * Math.sqrt(t) * Math.min(1, drop / 3)) * (out > 0 ? 1 : .3)); p.push([x + dx * d, Y, z + dz * d, -1 - t]); } return p;
  };
  for (const f of list) {
    const E = [f.a, f.b].map(([x, z]) => ends.get(key(x, z, f.y))), ux = f.b[0] - f.a[0], uz = f.b[1] - f.a[1], L = [], S = 4;
    for (let i = 0; i <= S; i++) {
      const u = i / S, e = i === 0 ? E[0] : i === S ? E[1] : null, lone = e && e.n < 2, v = lone ? u + (i ? .16 : -.16) : u, wa = 1 - u;
      L.push(line(f.a[0] + ux * v, f.a[1] + uz * v, e ? e.dx : E[0].dx * wa / E[0].n + E[1].dx * u / E[1].n, e ? e.dz : E[0].dz * wa / E[0].n + E[1].dz * u / E[1].n, f.y, f.low, lone ? -.1 : .1 + .05 * Math.sin((f.a[0] + ux * u) * 5 + (f.a[1] + uz * u) * 7)));
    }
    for (let i = 0; i < S; i++) for (let k = 0; k < DROPS; k++) sheet(L[i][k], L[i][k + 1], L[i + 1][k + 1], L[i + 1][k]);
    const drop = f.y - f.low; if (drop < 1.2 || !f.wet) continue;
    for (const q of [L[1][DROPS], L[3][DROPS]]) for (const a of [0, 1]) for (const b of [0, 1]) foot.add((Math.floor(q[0]) + a) + ',' + (Math.floor(q[2]) + b));
    for (let i = 0; i < 6 + Math.min(8, drop); i++) { // the same balls every time, so nothing jumps when the land is redrawn
      if (n >= 1500) break; const q = Math.abs(Math.sin(f.a[0] * 12.9 + f.a[1] * 78.2 + i * 37.7) * 43758.5) % 1, r = q * 17 % 1, b = L[i % 5][DROPS], s = (.07 + .13 * r * r) * Math.min(1.5, .8 + drop / 14), o = q * q * .9;
      spot.makeScale(s * 1.2, s * .7, s * 1.2).setPosition(b[0] + f.dx * o + (r - .5) * .5 * (uz ? 0 : 1), f.low + s * .1 + (o < .2 ? r * .35 * Math.min(1, drop / 5) : 0), b[2] + f.dz * o + (r - .5) * .5 * (uz ? 1 : 0)); spray.setMatrixAt(n++, spot);
    }
  }
  spray.count = n; spray.instanceMatrix.needsUpdate = true;
}

function buildWater() {
  const { lev, wat } = grid, p = [], n = [], e = [];
  const quad = (a, b, c, d, nn, ee) => { for (const [q, k] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) { p.push(...q); n.push(...nn); e.push(ee[k]); } };
  const isW = (i, j) => i < 0 || j < 0 || i >= NX || j >= NZ ? wat[cell(i, j)] : wat[j * NX + i];
  const corner = (i, j) => ((isW(i - 1, j - 1) ? 1 : 0) + (isW(i, j - 1) ? 1 : 0) + (isW(i - 1, j) ? 1 : 0) + (isW(i, j) ? 1 : 0)) / 4, drops = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = j * NX + i, x = i - HX, z = j - HZ; let W = wat[c];
    if (!W) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (i + a < 0 || j + b < 0 || i + a >= NX || j + b >= NZ) continue; const q = wat[(j + b) * NX + i + a]; if (q && q <= lev[c] && q > W) W = q; }
    if (!W) continue;
    // the strip under a dry bank stops short of a cliff, so it never sticks out into the air
    const dry = !wat[c], cut = (a, b) => dry && i + a >= 0 && j + b >= 0 && i + a < NX && j + b < NZ && lev[(j + b) * NX + i + a] < W - 1.5 ? .7 : 0;
    const y = waterY(W), x0 = (i ? x : x + .03) + cut(-1, 0), x1 = (i < NX - 1 ? x + 1 : x + .97) - cut(1, 0), z0 = (j ? z : z + .03) + cut(0, -1), z1 = (j < NZ - 1 ? z + 1 : z + .97) - cut(0, 1);
    quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [0, 1, 0], [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)]);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const out = i + a < 0 || j + b < 0 || i + a >= NX || j + b >= NZ; let low;
      if (out) low = lev[c] - .3; else { if (!wat[c]) continue; const q = (j + b) * NX + i + a; low = wat[q] ? waterY(wat[q]) : lev[q] < W ? lev[q] : y; }
      if (low >= y) continue;
      if (!out) { drops.push({ a: a ? [x + (a > 0), z] : [x, z + (b > 0)], b: a ? [x + (a > 0), z + 1] : [x + 1, z + (b > 0)], dx: a, dz: b, y, low, wet: wat[(j + b) * NX + i + a] }); continue; }
      const X = a > 0 ? x1 : x0, Z = b > 0 ? z1 : z0, A = a ? [X, z0] : [x0, Z], B = a ? [X, z1] : [x1, Z], k = [1, 1, 1, 1];
      quad([A[0], y, A[1]], [A[0], low, A[1]], [B[0], low, B[1]], [B[0], y, B[1]], [a, 0, b], k);
    }
  }
  const foot = new Set(), v = new THREE.Vector3(), w = new THREE.Vector3(), tops = p.length / 3;
  falls(drops, (a, b, c, d) => { v.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(w.set(d[0] - b[0], d[1] - b[1], d[2] - b[2])).normalize(); quad(a.slice(0, 3), b.slice(0, 3), c.slice(0, 3), d.slice(0, 3), [v.x, v.y, v.z], [a[3], b[3], c[3], d[3]]); }, foot);
  if (foot.size) for (let k = 0; k < tops; k++) if (n[k * 3 + 1] && foot.has(Math.round(p[k * 3]) + ',' + Math.round(p[k * 3 + 2]))) e[k] = 0;   // white water at the foot
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(e, 1));
  water.geometry.dispose(); water.geometry = g; water.visible = p.length > 0;
}

/* Redraw the land between two cells (all of it by default). */
export function updateLand(i0 = 0, j0 = 0, i1 = NX - 1, j1 = NZ - 1) {
  const a0 = Math.max(0, (i0 - 2) * RES), a1 = Math.min(VX - 1, (i1 + 3) * RES), b0 = Math.max(0, (j0 - 2) * RES), b1 = Math.min(VZ - 1, (j1 + 3) * RES), o = {};
  for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
    const k = j * VX + i, x = i / RES - HX, z = j / RES - HZ; sample(x, z, o); hts[k] = o.y; pos[k * 3] = x; pos[k * 3 + 1] = o.y; pos[k * 3 + 2] = z; wet[k] = o.wet; bog[k] = o.bog;
    mask[k * 4] = o.m0; mask[k * 4 + 1] = o.m1; mask[k * 4 + 2] = o.m2; mask[k * 4 + 3] = o.m3;
  }
  for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
    const k = j * VX + i, l = hts[i ? k - 1 : k], r = hts[i < VX - 1 ? k + 1 : k], u = hts[j ? k - VX : k], d = hts[j < VZ - 1 ? k + VX : k];
    const nx = (l - r) * RES / 2, nz = (u - d) * RES / 2, s = 1 / Math.hypot(nx, 1, nz); nor[k * 3] = nx * s; nor[k * 3 + 1] = s; nor[k * 3 + 2] = nz * s;
  }
  for (const k in geo.attributes) geo.attributes[k].needsUpdate = true; growReeds();
  const ep = edgeGeo.attributes.position; eg[0].forEach((v, k) => { ep.setXYZ(k * 2, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); ep.setXYZ(k * 2 + 1, pos[v * 3], -2.6, pos[v * 3 + 2]); }); ep.needsUpdate = true;
  buildWater();
}
export function heightAt(x, z) {
  const fx = Math.min(VX - 1.001, Math.max(0, (x + HX) * RES)), fz = Math.min(VZ - 1.001, Math.max(0, (z + HZ) * RES)), i = Math.floor(fx), j = Math.floor(fz), k = j * VX + i;
  return lerp(lerp(hts[k], hts[k + 1], fx - i), lerp(hts[k + VX], hts[k + VX + 1], fx - i), fz - j);
}
/* Where a ray first meets the land; null if it misses the model. */
export function rayLand(o, d) {
  let t = o.y > MAXL + 1.5 ? (o.y - MAXL - 1.5) / -d.y : 0; if (!(t >= 0)) return null;
  for (let k = 0, prev = t; k < 1600; k++, prev = t, t += .2) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < -1) return null;
    if (inside(x, z) && y <= heightAt(x, z)) {
      let a = prev, b = t; for (let q = 0; q < 8; q++) { const m = (a + b) / 2, X = o.x + d.x * m, Z = o.z + d.z * m; inside(X, Z) && o.y + d.y * m <= heightAt(X, Z) ? b = m : a = m; }
      return { t: b, x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b };
    }
  }
  return null;
}
