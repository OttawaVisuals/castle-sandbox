// Castle sandbox: the ready-made starting maps (a cliff-top castle above a river, and on the Large table a hill castle
// with two rings of walls), built only from the same cells and parts you place by hand.
import * as THREE from 'three';
import { HX, HZ, vn, fbm, rr, rnd, reseed } from './parts.js';
import { NX, NZ } from './land.js';

const POLY = [[-20, -3], [-10, 1.4], [3, 1], [9, -4.8], [9, -11.2], [4, -17], [-9, -18.5], [-20, -14]];
/* How far a point is outside a ring of walls (below 0: inside). */
function polyDist(x, z, P = POLY) {
  let d = 1e9, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, az] = P[i], [bx, bz] = P[j], ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az;
    const t = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez)));
    d = Math.min(d, Math.hypot(wx - ex * t, wz - ez * t));
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
const riverZ = x => 9.5 + 2.6 * Math.sin(x * .085 + .4) + .8 * Math.sin(x * .21);
const riverDist = (x, z) => Math.abs(z - riverZ(x)) / Math.hypot(1, .221 * Math.cos(x * .085 + .4) + .168 * Math.cos(x * .21));
const road = new THREE.CatmullRomCurve3([[4, 8, -8], [11.5, 8, -8], [17, 6.7, -9.3], [23, 5.2, -7], [26.3, 3.7, -1], [24, 2.5, 4], [20.3, 2.1, 7], [20, 2.1, 11], [20, 2.05, 15], [18, 2, 20.5], [14, 2, 29]].map(p => new THREE.Vector3(...p)), false, 'centripetal');
const roadPts = road.getSpacedPoints(150);
function roadNear(x, z, pts = roadPts) {
  let d = 1e9, y = 0;
  for (const p of pts) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d) { d = q; y = p.y; } }
  return [Math.sqrt(d), y];
}

export function cliffCastle(presets) {
  reseed(3);
  const N = NX * NZ, g = { lev: new Uint8Array(N).fill(2), wat: new Uint8Array(N), ford: new Uint8Array(N), surf: new Uint8Array(N) }, objs = [];
  let id = 1; const add = o => { o.id = id++; objs.push(o); return o; };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = j * NX + i, x = i - HX + .5, z = j - HZ + .5, pd = polyDist(x, z), t = pd - 3 - (fbm(x * .3, z * .3) - .5) * 1.6;
    let y = 2 + Math.floor(3.6 * Math.max(0, fbm(x * .08 + 9, z * .08 + 3) - .45) * 2.4 * (z < -6 && x < 22 ? 1 : 0));
    const cliff = z > -4.5 && x < 9.5;
    y = Math.max(y, t < 0 ? 8 : cliff ? (t < 1.1 ? 5 : 2) : 8 - Math.ceil(t / 1.7));
    const [rd, ry] = roadNear(x, z);
    if (rd < 1.7 && pd > 1.5) { y = Math.round(ry); } if (rd < 1.15) g.surf[c] = 1;
    if (pd < .3) g.surf[c] = 4; if (y < 2) y = 2;
    if (riverDist(x, z) < 2.75) { g.wat[c] = 2; y = 1; g.surf[c] = 0; }
    g.lev[c] = y;
  }
  const put = (t, x, z, o = {}) => add({ t, x, z, r: 0, ...o });
  for (let i = 0; i < POLY.length; i++) { if (i === 3) continue; const a = POLY[i], b = POLY[(i + 1) % POLY.length]; put('wall', a[0], a[1], { x2: b[0], z2: b[1] }); }
  const preset = (name, x, z, r = 0) => { const map = {}; presets[name](x, z, r, 0).forEach((o, i) => { const on = o.on; o = { ...o }; if (on) o.on = map[on]; map[i + 1] = add(o).id; }); };
  [[-20, -3], [3, 1], [-9, -18.5]].forEach(p => preset('roundtower', ...p));
  [[-10, 1.4], [4, -17], [-20, -14]].forEach(p => preset('watchtower', ...p));
  preset('gatehouse', 9, -8, 6); preset('keep', -11.5, -10);
  put('hall', -2, -13.4, { r: .5 }); put('townhouse', -2.6, -3, {}); put('cottage', -16.7, -5.8, { r: 4 }); put('well', 1.6, -7.2);
  put('bridge', 20, 6.5, { x2: 20, z2: 15.5 });
  [[25.5, 17.5, 1], [31, 16.8, -2], [33, 22.4, 6], [23.2, 24, -1.5], [30.2, 25.6, 0]].forEach(([x, z, r]) => put('cottage', x, z, { r })); put('townhouse', 28.3, 21.8, { r: .5 });
  [[12.6, -9.9], [12.6, -6.1], [21.8, 6.2], [18.2, 6.2], [18.2, 15.8], [21.8, 15.8]].forEach(([x, z]) => put('torch', x, z));
  [[4.5, -5.6], [4.5, -10.6], [-6.4, -7]].forEach(([x, z]) => put('brazier', x, z));
  put('campfire', 27.6, 18.2); put('campfire', -24, 19); [[24, 20.8], [30.6, 21.4], [-14.6, -3.6]].forEach(([x, z]) => put('lantern', x, z));
  const wallTorch = (k, u, y) => { const w = objs[k], dx = w.x2 - w.x, dz = w.z2 - w.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L; put('torch', w.x + dx * u + nx * .64, w.z + dz * u + nz * .64, { on: w.id, dy: y, w: 1, r: Math.atan2(nx, nz) / (Math.PI / 12) }); };
  [[0, .5], [1, .33], [1, .7], [2, .5], [4, .5], [5, .5]].forEach(([k, u]) => wallTorch(k, u, 2.6));
  const spots = [], clear = (x, z) => polyDist(x, z) > 5 && riverDist(x, z) > 3.6 && roadNear(x, z)[0] > 2.1 && !objs.some(o => o.t !== 'wall' && Math.hypot(o.x - x, o.z - z) < 2.8);
  const level = (x, z) => { const q = (a, b) => g.lev[Math.min(NZ - 1, Math.max(0, Math.floor(z + HZ + b))) * NX + Math.min(NX - 1, Math.max(0, Math.floor(x + HX + a)))], l = q(0, 0); return q(.6, 0) === l && q(-.6, 0) === l && q(0, .6) === l && q(0, -.6) === l; };
  for (let i = 0; i < 4200; i++) {
    const x = rr(-HX + 1, HX - 1), z = rr(-HZ + 1, HZ - 1), wood = fbm(x * .11 + 30, z * .11 + 11);
    if (rnd() > Math.max(.02, (wood - .43) * 5) || (x > -24 && x < 12 && z > 13) || !clear(x, z) || !level(x, z) || spots.some(p => Math.hypot(p[0] - x, p[1] - z) < .95)) continue;
    spots.push([x, z]); put(rnd() < (z < 2 ? .72 : .35) ? 'pine' : 'oak', +x.toFixed(2), +z.toFixed(2), { r: +(rnd() * 24).toFixed(1), s: +rr(.72, 1.15).toFixed(2) });
  }
  for (let i = 0; i < 700; i++) { const x = rr(-HX + 1, HX - 1), z = rr(-HZ + 1, HZ - 1), pd = polyDist(x, z), foot = pd > 4 && pd < 6.4 && z > -3 && x < 11; if (riverDist(x, z) < 2.6 || roadNear(x, z)[0] < 1.8 || rnd() > (foot ? .8 : .05)) continue; put('rock', +x.toFixed(2), +z.toFixed(2), { r: +(rnd() * 24).toFixed(1), s: +(foot ? rr(.15, .5) : rr(.1, .3)).toFixed(2) }); }
  return { grid: g, objs };
}

// ---------- the hill castle ----------
/* Corners of the two rings, anticlockwise seen from above, so every wall has its battlements outside. The first two corners of each
   ring are the towers of its gatehouse. */
const INNER = [[-9.2, 8], [-2.8, 8], [5, 7.5], [11, 2], [10.5, -6.5], [3, -12], [-8, -12.5], [-15, -6], [-14.4, 4]];
const OUTER = [[27, 4.2], [27, -2.2], [23, -14.4], [9, -22.5], [-7, -24.5], [-22, -20], [-31, -8], [-30, 6], [-23, 18], [-9, 23], [6, 22.5], [19, 17]];
const FIELD = 2, WARD = 7, TOP = 13, BACK = [16, -18.45];   // heights in steps, and where the back gate is
const path = (n, p) => new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)), false, 'centripetal').getSpacedPoints(n);

export function hillCastle(presets) {
  reseed(5);
  // [x, height, z]: from the inner gate down along the rock to the main gate, and out to the village
  const ramp = path(160, [[-6, 13, -2], [-6, 13, 8], [-6, 13, 10.4], [-3.6, 12.6, 12.4], [2.6, 11.4, 12.6], [8.4, 10.2, 11], [12.8, 9, 6.8], [16.2, 8, 3], [20.6, 7, 1.2], [27, 7, 1], [31, 7, 1.2], [35, 6, 3], [38.6, 4.8, 7.4], [39.5, 3.6, 13], [37.6, 2.4, 18], [36.5, 2.1, 21.5], [36.5, 2.05, 27], [36, 2, 34], [31, 2, 38], [24, 2, 44]]);
  const lane = path(90, [[20, 7, 0], [20.4, 7, -7], [14.2, 7, -15.2], [16, 7, -18.45], [18, 7, -22], [21.5, 5.6, -26], [27, 4, -27.6], [33, 2.6, -25.4], [39, 2, -19]]);
  const river = path(150, [[-28, 0, -47], [-42, 0, -32], [-47, 0, -12], [-45, 0, 9], [-36, 0, 25], [-20, 0, 33.4], [0, 0, 35], [20, 0, 31.5], [36, 0, 26], [60, 0, 23.5]]), wet = (x, z) => roadNear(x, z, river)[0];
  const N = NX * NZ, g = { lev: new Uint8Array(N).fill(FIELD), wat: new Uint8Array(N), ford: new Uint8Array(N), surf: new Uint8Array(N) }, objs = [];
  let id = 1; const add = o => { o.id = id++; objs.push(o); return o; }, inner = (x, z) => polyDist(x, z, INNER), outer = (x, z) => polyDist(x, z, OUTER);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = j * NX + i, x = i - HX + .5, z = j - HZ + .5, a = inner(x, z), b = outer(x, z), rough = (fbm(x * .3, z * .3) - .5) * 1.5, t = b - 2.7 - rough, [rd, ry] = roadNear(x, z, ramp), [ld, ly] = roadNear(x, z, lane), wd = wet(x, z);
    // steep above the river (west and south), terraces where an army can come up (north and east)
    const steep = x < -14 || (z > 12 && x < 24);
    let y = FIELD + (wd > 9 && x < 30 ? Math.floor(3.4 * Math.max(0, fbm(x * .07 + 9, z * .07 + 3) - .47) * 2.4) : 0);
    y = Math.max(y, t < 0 ? WARD : steep ? (t < 1.2 ? 5 : t < 2.3 ? 3 : 0) : WARD - Math.ceil(t / 1.45));
    if (a - rough * .4 < 2.6) y = TOP; else if (a < 4 && rd > 3.4 && a - rough < 3.5) y = Math.max(y, 9 + Math.round(rough));
    if (a > .8 && (rd < 1.9 || (rd < 4 && a < 5.4 && a > 2 && ry > WARD + .6 && y < TOP))) y = Math.round(ry);
    if (b > .5 && ld < 1.7) y = Math.round(ly);
    if (rd < 1.15 || (ld < 1 && a > 3)) g.surf[c] = 1; if (a < .3) g.surf[c] = 4;
    if (wd < 2.75) { g.wat[c] = 2; y = 1; g.surf[c] = 0; }
    g.lev[c] = Math.max(1, y);
  }
  const put = (t, x, z, o = {}) => add({ t, x, z, r: 0, ...o });
  const preset = (name, x, z, r = 0) => { const map = {}; presets[name](x, z, r, 0).forEach((o, i) => { const on = o.on; o = { ...o }; if (on) o.on = map[on]; map[i + 1] = add(o).id; }); };
  const walls = [];
  for (const P of [INNER, OUTER]) for (let i = 1; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, wall = (p, q) => walls.push(put('wall', +p[0].toFixed(2), +p[1].toFixed(2), { x2: +q[0].toFixed(2), z2: +q[1].toFixed(2), m: 0 }));
    if (P === OUTER && i === 2) { wall(a, [BACK[0] - dx * 1.9, BACK[1] - dz * 1.9]); wall([BACK[0] + dx * 1.9, BACK[1] + dz * 1.9], b); } else wall(a, b);
  }
  preset('gatehouse', -6, 8, 0); preset('gatehouse', 27, 1, 6);
  { const q = put('gate', ...BACK, { r: 10, m: 0 }); put('battle', ...BACK, { r: 10, m: 0, on: q.id }); }
  // flat tops for engines where attackers come from, roofs elsewhere
  INNER.forEach((p, i) => i > 1 && preset(i === 3 || i === 5 || i === 8 ? 'roundtower' : 'watchtower', ...p)); OUTER.forEach((p, i) => i > 1 && preset(i === 4 || i === 6 || i === 9 ? 'roundtower' : 'watchtower', ...p));
  preset('keep', -1.6, -5.2);
  // inside the inner ring
  put('hall', 6.4, -.6, { r: 6 }); put('townhouse', -10.2, -4.4, { r: 5 }); put('well', -9.6, .6); [[-8.6, 4.4], [-3.2, 4], [4, 4.6]].forEach(([x, z]) => put('brazier', x, z)); put('lantern', 3.9, 1.8);
  // the ward between the rings
  [[15.6, 12.4, 3], [-17.6, 14.4, 21], [-23.6, 4.4, 6], [-22.6, -9, 9], [-1.6, -19, 0], [18.6, -9.4, 4.4]].forEach(([x, z, r]) => put('cottage', x, z, { r })); put('townhouse', -12.6, -18, { r: -1.4 }); put('townhouse', -22, 10, { r: 4 }); put('well', -21, -2.4); put('campfire', 22, 8.4); put('campfire', 11.6, -17.2); put('campfire', -18.4, 8.6);
  // the bridge and the village across the river
  put('bridge', 36.5, 21.2, { x2: 36.5, z2: 30.4 });
  [[41.8, 32.4, 1], [47.4, 31.4, -2], [42.6, 38.2, 5], [49.4, 37.6, 3.4], [30.4, 34, -1], [27, 39.4, 2]].forEach(([x, z, r]) => put('cottage', x, z, { r })); put('townhouse', 45.8, 34.8, { r: .5 }); put('campfire', 39.4, 35.4);
  [[29.8, -1.7], [29.8, 3.7], [-8.4, 10.9], [-3.6, 10.9], [34.8, 20.8], [38.2, 20.8], [34.8, 30.8], [38.2, 30.8], [15.6, -21.2], [19, -19.2], [6, 14.2], [14.4, 8.4]].forEach(([x, z]) => put('torch', x, z)); [[39.2, 31.8], [33, 33.8], [18.2, 12.6], [-19.8, 11.8]].forEach(([x, z]) => put('lantern', x, z));
  for (const w of walls) { const dx = w.x2 - w.x, dz = w.z2 - w.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L; if (L > 6) put('torch', w.x + dx * .5 + nx * .64, w.z + dz * .5 + nz * .64, { on: w.id, dy: 2.6, w: 1, r: Math.atan2(nx, nz) / (Math.PI / 12) }); }
  // woods, thinner where an army has to stand
  const level = (x, z) => { const q = (a, b) => g.lev[Math.min(NZ - 1, Math.max(0, Math.floor(z + HZ + b))) * NX + Math.min(NX - 1, Math.max(0, Math.floor(x + HX + a)))], l = q(0, 0); return q(.6, 0) === l && q(-.6, 0) === l && q(0, .6) === l && q(0, -.6) === l; };
  const clear = (x, z) => { const b = outer(x, z); return (b > 6 || (b < -2.4 && inner(x, z) > 5)) && wet(x, z) > 3.6 && roadNear(x, z, ramp)[0] > 2.6 && roadNear(x, z, lane)[0] > 2.4 && !objs.some(o => o.t !== 'wall' && Math.hypot(o.x - x, o.z - z) < 2.8); }, spots = [];
  for (let i = 0; i < 5200 && spots.length < 260; i++) {
    const x = rr(-HX + 1, HX - 1), z = rr(-HZ + 1, HZ - 1), wood = fbm(x * .11 + 30, z * .11 + 11), army = x > 30 && z > -34 && z < 20, ward = outer(x, z) < 0;
    if (rnd() > (army ? .015 : ward ? .1 : Math.max(.02, (wood - .43) * 5)) || spots.some(p => Math.hypot(p[0] - x, p[1] - z) < .95) || !clear(x, z) || !level(x, z)) continue;
    spots.push([x, z]); put(rnd() < (z < 4 ? .72 : .35) ? 'pine' : 'oak', +x.toFixed(2), +z.toFixed(2), { r: +(rnd() * 24).toFixed(1), s: +rr(.72, 1.15).toFixed(2) });
  }
  for (let i = 0; i < 1100; i++) { const x = rr(-HX + 1, HX - 1), z = rr(-HZ + 1, HZ - 1), b = outer(x, z), foot = b > 4.6 && b < 7 && (x < -14 || (z > 12 && x < 22)); if (b < 3 || wet(x, z) < 2.6 || roadNear(x, z, ramp)[0] < 2 || roadNear(x, z, lane)[0] < 2 || rnd() > (foot ? .8 : .05)) continue; put('rock', +x.toFixed(2), +z.toFixed(2), { r: +(rnd() * 24).toFixed(1), s: +(foot ? rr(.15, .5) : rr(.1, .3)).toFixed(2) }); }
  return { grid: g, objs };
}
