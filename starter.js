// Castle sandbox: the ready-made starting maps (a cliff-top castle above a river, and on the Large table a hill castle
// with two rings of walls, an elven castle between two waterfalls, and an old-stone ring fort on a sea cliff), built only from the same cells and parts you place by hand.
import * as THREE from 'three';
import { HX, HZ, vn, fbm, rr, rnd, reseed } from './parts.js';
import { NX, NZ } from './land.js';

const POLY = [[-20, -3], [-10, 1.4], [3, 1], [9, -4.8], [9, -11.2], [4, -17], [-9, -18.5], [-20, -14]];
/* How far a point is outside a ring of walls (below 0: inside). */
export function polyDist(x, z, P = POLY) {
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
export function roadNear(x, z, pts = roadPts) {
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
  const wallTorch = (k, u, y) => { const w = objs[k], dx = w.x2 - w.x, dz = w.z2 - w.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L; put('torch', w.x + dx * u + nx * .84, w.z + dz * u + nz * .84, { on: w.id, dy: y, w: 1, r: Math.atan2(nx, nz) / (Math.PI / 12) }); };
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
export const path = (n, p) => new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)), false, 'centripetal').getSpacedPoints(n);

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
  for (const w of walls) { const dx = w.x2 - w.x, dz = w.z2 - w.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L; if (L > 6) put('torch', w.x + dx * .5 + nx * .84, w.z + dz * .5 + nz * .84, { on: w.id, dy: 2.6, w: 1, r: Math.atan2(nx, nz) / (Math.PI / 12) }); }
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

// ---------- the elven valley ----------
/* A river falls twice: from the cliffs behind onto a terrace, and from the terrace into the valley. The castle stands on the right
   bank, the halls among tall trees on the left one, with an arched bridge between them. */
const FAIR = [[25, -.8], [25, -7.2], [20.5, -13.6], [4.4, -13.8], [3.6, 3.2], [12.5, 5.6], [21.6, 4]], SIDE = [3.95, -5];

export function elvenValley(presets) {
  reseed(9);
  const ROCK = 14, STEP = 7, LOW = 2, E = 2;
  const river = path(140, [[-9, 0, -30], [-6, 0, -23], [-4.4, 0, -17], [-4.2, 0, -9], [-4, 0, 0], [-4.4, 0, 9], [-7, 0, 14.5], [-16, 0, 19], [-27, 0, 18], [-40, 0, 20]]), wet = (x, z) => roadNear(x, z, river)[0];
  const road = path(120, [[17, 7, -4], [26, 7, -4], [29.4, 6.7, -2.6], [31.4, 5.6, 2], [30, 4, 8], [25, 2.6, 12.4], [17, 2, 15.6], [9, 2, 19], [5, 2, 24], [4, 2, 30]]), lane = path(60, [[-11, 7, -5], [-14, 7, -2.4], [-19, 7, -1], [-25, 7, -3.4], [-29, 7, -7]]);
  const N = NX * NZ, g = { lev: new Uint8Array(N).fill(LOW), wat: new Uint8Array(N), ford: new Uint8Array(N), surf: new Uint8Array(N) }, objs = [];
  let id = 1; const add = o => { o.id = id++; objs.push(o); return o; }, ring = (x, z) => polyDist(x, z, FAIR);
  const back = (x, z) => -17.6 + (fbm(x * .16 + 4, 2) - .5) * 5 * Math.min(1, Math.abs(x + 4.4) / 8) - z;                       // above 0: up on the cliffs
  const front = x => 8 + (fbm(x * .15, 7) - .5) * 4 * Math.min(1, Math.abs(x + 4.4) / 7) - Math.max(0, -x - 24) * .3;            // where the terrace on the left ends
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = j * NX + i, x = i - HX + .5, z = j - HZ + .5, rough = (fbm(x * .3, z * .3) - .5) * 1.4, t = ring(x, z) - 3 - rough, b = back(x, z), [rd, ry] = roadNear(x, z, road), wd = wet(x, z), left = x < 1 && z < front(x);
    let y = b > 0 ? ROCK : b > -1 && x > 7 ? 11 : left || t < 0 ? STEP : x < 11 ? (t < 1.2 ? 4 : LOW) : Math.max(LOW, STEP - Math.ceil(t / 1.6));   // sheer near the falls, steps on the right where an army can climb
    if (y === LOW && z > 9) y += Math.floor(2.6 * Math.max(0, fbm(x * .09 + 9, z * .09 + 3) - .5) * 2.4);
    if (b < 0 && rd < 1.8 && ring(x, z) > 1.2) y = Math.round(ry); if (rd < 1.15 || (roadNear(x, z, lane)[0] < .9 && left)) g.surf[c] = 1; if (ring(x, z) < .3) g.surf[c] = 4;
    if (wd < 2.4 || Math.hypot(x + 4.3, z + 14.8) < 3.3 || Math.hypot(x + 4.8, z - 11.4) < 4.3) { const W = b > 0 ? ROCK : z < front(x) && z < 9 ? STEP : LOW; g.wat[c] = W; y = W - 1; g.surf[c] = 0; }
    g.lev[c] = y;
  }
  const put = (t, x, z, o = {}) => add({ t, x, z, r: 0, ...o }), walls = [];
  const preset = (name, x, z, r = 0) => { const map = {}; presets[name](x, z, r, E).forEach((o, i) => { const on = o.on; o = { ...o }; if (on) o.on = map[on]; map[i + 1] = add(o).id; }); };
  for (let i = 1; i < FAIR.length; i++) {
    const a = FAIR[i], b = FAIR[(i + 1) % FAIR.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, wall = (p, q) => walls.push(put('wall', +p[0].toFixed(2), +p[1].toFixed(2), { x2: +q[0].toFixed(2), z2: +q[1].toFixed(2), m: E }));
    if (i === 3) { wall(a, [SIDE[0] - dx * 1.9, SIDE[1] - dz * 1.9]); wall([SIDE[0] + dx * 1.9, SIDE[1] + dz * 1.9], b); } else wall(a, b);
  }
  preset('gatehouse', 25, -4, 6); { const q = put('gate', ...SIDE, { r: 18, m: E }); put('battle', ...SIDE, { r: 18, m: E, on: q.id }); }
  FAIR.forEach((p, i) => i > 1 && preset(i === 5 || i === 6 ? 'watchtower' : 'roundtower', ...p)); preset('keep', 12.6, -7.6);
  put('bridge', -9.2, -5, { x2: 1.6, z2: -5, m: E }); put('bridge', -9.6, -22, { x2: -1.6, z2: -22, m: E });
  put('elfhouse', 8, .4, { r: 12 }); put('pavilion', 18.4, -.2); put('well', 19, -9.6);
  // the left bank, the cliffs above and the valley below
  put('elfhall', -20, -7.6, { r: .6 }); [[-13, -10.6, 3], [-27.4, -11, 1], [-29.6, -2.4, 6], [-14.6, 2.4, 11], [-23, 3, 13]].forEach(([x, z, r]) => put('elfhouse', x, z, { r })); put('pavilion', -9.6, 4.6);
  put('pavilion', -13.4, -22); put('elfhouse', 13, 20.6, { r: 11 }); put('elfhouse', 1.4, 20.4, { r: 15 }); preset('roundtower', 5.4, -22.4);
  [[28, -6.7], [28, -1.3], [-9.8, -6.9], [-9.8, -3.1], [22.6, 15.4], [12, 15.8]].forEach(([x, z]) => put('torch', x, z)); [[-16, -4.6], [-24.4, -4.6], [-11.6, 3.4], [15.4, 1.6], [7.4, -5], [3.4, 22.4], [-11.4, -21]].forEach(([x, z]) => put('lantern', x, z)); [[17.8, -4.6], [7.2, -10.4]].forEach(([x, z]) => put('brazier', x, z));
  for (const w of walls) { const dx = w.x2 - w.x, dz = w.z2 - w.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L; if (L > 6) put('torch', w.x + dx * .5 + nx * .84, w.z + dz * .5 + nz * .84, { on: w.id, dy: 2.6, w: 1, r: Math.atan2(nx, nz) / (Math.PI / 12) }); }
  const level = (x, z) => { const q = (a, b) => g.lev[Math.min(NZ - 1, Math.max(0, Math.floor(z + HZ + b))) * NX + Math.min(NX - 1, Math.max(0, Math.floor(x + HX + a)))], l = q(0, 0); return q(.7, 0) === l && q(-.7, 0) === l && q(0, .7) === l && q(0, -.7) === l; };
  const far = { elfhall: 4.6, bridge: 0 }, clear = (x, z) => ring(x, z) > 4.6 && wet(x, z) > 3.6 && Math.hypot(x + 4.8, z - 11.4) > 5.2 && !(x > -25.5 && x < -13.5 && z > -5 && z < 5.4) && roadNear(x, z, road)[0] > 2.6 && roadNear(x, z, lane)[0] > 1.8 && !objs.some(o => o.t === 'bridge' ? Math.abs(o.z - z) < 2.4 && x > o.x - 2.5 && x < o.x2 + 2.5 : o.t !== 'wall' && Math.hypot(o.x - x, o.z - z) < (far[o.t] || 2.9)), spots = [];
  for (let i = 0; i < 5200 && spots.length < 190; i++) {
    const x = rr(-HX + 1.4, HX - 1.4), z = rr(-HZ + 1.4, HZ - 1.4), army = x > -2 && z > 8, grove = x < -7 && z < front(x) - 1, high = back(x, z) > .8, tall = rnd() < (grove ? .8 : high ? .4 : .2);
    if (rnd() > (army ? .05 : grove ? .8 : high ? .6 : .4) || spots.some(p => Math.hypot(p[0] - x, p[1] - z) < (tall && p[2] ? 2.3 : 1.25)) || !clear(x, z) || !level(x, z)) continue;
    spots.push([x, z, tall]); put(tall ? 'tall' : high && rnd() < .7 ? 'pine' : 'oak', +x.toFixed(2), +z.toFixed(2), { r: +(rnd() * 24).toFixed(1), s: +(tall ? rr(.7, 1.12) : rr(.72, 1.1)).toFixed(2) });
  }
  for (let i = 0; i < 900; i++) { const x = rr(-HX + 1, HX - 1), z = rr(-HZ + 1, HZ - 1), foot = z > front(x) + .8 && z < front(x) + 3 && x < 9; if (ring(x, z) < 3.4 || wet(x, z) < 2.7 || Math.hypot(x + 4.8, z - 11.4) < 4.6 || roadNear(x, z, road)[0] < 1.9 || rnd() > (foot ? .8 : .05)) continue; put('rock', +x.toFixed(2), +z.toFixed(2), { r: +(rnd() * 24).toFixed(1), s: +(foot ? rr(.15, .5) : rr(.1, .3)).toFixed(2) }); }
  return { grid: g, objs };
}

// ---------- the ring fort ----------
/* An old-stone fort on a sea cliff: two horseshoes of wall, one inside the other, both ending at the edge. Whoever comes from the
   land has to take the outer gate, walk along the ward and climb to the inner one. A stream and a stone circle on the left. */
export function ringFort(presets) {
  reseed(11);
  const C = [-6, -12], LOW = 3, SEA = 2, S = 3, RI = 8.4, RO = 18, deg = Math.PI / 180, on = (a, r) => [C[0] + Math.sin(a * deg) * r, C[1] + Math.cos(a * deg) * r];
  const INNER = Array.from({ length: 8 }, (_, i) => on(-146 + i * 292 / 7, RI)), OUTER = Array.from({ length: 9 }, (_, i) => on(-112 + i * 28, RO)), ends = [INNER[0], INNER[7], OUTER[0], OUTER[8]];
  const stream = path(120, [[-40, 0, 7], [-28, 0, 10.4], [-20, 0, 13], [-14.6, 0, 17.4], [-10.6, 0, 22.6], [-9, 0, 32]]), wet = (x, z) => roadNear(x, z, stream)[0], KNOLL = [-25, 20];
  const road = path(130, [[-6, 11, -9], [-6, 11, -4], [-6, 11, -1.6], [-6, 9.6, .3], [-5, 8, 2.4], [-1, 8, 1.6], [3, 8, -1.6], [5.8, 8, 1.2], [9.6, 8, 5.4], [13, 6.6, 9], [13.6, 4.6, 13.4], [11, 3.2, 18], [8, 3, 23], [7, 3, 32]]), lane = path(50, [[9, 3, 21], [0, 3, 18], [-8, 3, 14.4], [-13.4, 3, 14.8], [-16.8, 3, 19], [-21, 4, 20]]);
  const N = NX * NZ, g = { lev: new Uint8Array(N).fill(LOW), wat: new Uint8Array(N), ford: new Uint8Array(N), surf: new Uint8Array(N) }, objs = [];
  let id = 1; const add = o => { o.id = id++; objs.push(o); return o; }, far = (x, z) => Math.hypot(x - C[0], z - C[1]);
  const sea = (x, z) => -20.4 + (fbm(x * .2 + 8, 3) - .5) * 3.4 * Math.min(1, Math.max(0, Math.min(...ends.map(p => Math.abs(p[0] - x))) - 2.4) / 3) - z;     // above 0: out at sea
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = j * NX + i, x = i - HX + .5, z = j - HZ + .5, rough = (fbm(x * .3, z * .3) - .5) * 1.2, d = far(x, z) - rough, [rd, ry] = roadNear(x, z, road), b = sea(x, z), kn = Math.hypot(x - KNOLL[0], z - KNOLL[1]);
    let y = d < RI + 3 ? 11 : d < RO + 3 ? 8 : Math.max(LOW, 8 - Math.ceil((d - RO - 3) / (x < -9 ? 1.2 : 1.7)));
    if (y === LOW) { y += Math.floor(2.4 * Math.max(0, fbm(x * .1 + 2, z * .1 + 6) - .54) * 3); if (kn < 7.5) y = kn < 5.6 ? LOW + 2 : LOW + 1; }
    if (rd < 1.8 && !(far(x, z) < RI - 1)) y = Math.round(ry); if (rd < 1.1 || (roadNear(x, z, lane)[0] < .85 && wet(x, z) > 1.7)) g.surf[c] = 1; if (far(x, z) < RI - 1.4) g.surf[c] = 4;
    if (b > -2.2 && y <= LOW) g.surf[c] = 2; if (b > -.9 && y > LOW) g.surf[c] = 3;
    if (b > 0) { g.wat[c] = SEA; y = SEA - 1; g.surf[c] = 0; } else if (wet(x, z) < 1.75) { g.wat[c] = LOW; y = LOW - 1; g.surf[c] = 0; }
    g.lev[c] = y;
  }
  const put = (t, x, z, o = {}) => add({ t, x: +x.toFixed(2), z: +z.toFixed(2), r: 0, ...o }), walls = [];
  const preset = (name, x, z, r = 0) => { const map = {}; presets[name](x, z, r, S).forEach((o, i) => { const on = o.on; o = { ...o }; if (on) o.on = map[on]; map[i + 1] = add(o).id; }); };
  const spot = (t, a, r, o) => { const [x, z] = on(a, r); return put(t, x, z, { r: a / 15, ...o }); };
  for (const [P, gate, gap] of [[INNER, 3, 1.9], [OUTER, 5, 3.2]]) for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, wall = (p, q) => walls.push(put('wall', p[0], p[1], { x2: +q[0].toFixed(2), z2: +q[1].toFixed(2), m: S }));
    if (i !== gate) { wall(a, b); continue; } const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r = Math.atan2(-dz, dx) / (15 * deg); wall(a, [m[0] - dx * gap, m[1] - dz * gap]); wall([m[0] + dx * gap, m[1] + dz * gap], b);
    if (P === OUTER) preset('gatehouse', ...m, r); else { const q = put('gate', ...m, { r, m: S }); put('battle', ...m, { r, m: S, on: q.id }); }
  }
  [0, 8].forEach(i => preset('roundtower', ...OUTER[i])); [2, 4, 7].forEach(i => preset('watchtower', ...OUTER[i])); [0, 7].forEach(i => preset('roundtower', ...INNER[i])); [2, 5].forEach(i => preset('watchtower', ...INNER[i]));
  // inside: a tall lookout tower, the round hall and the cross in front of it
  { let on; for (const t of ['round', 'round', 'round', 'round', 'battle', 'roof']) on = put(t, -10, -14.2, { m: S, ...(on && { on }) }).id; put('flag', -10, -14.2, { on, dy: 4 }); }
  put('roundhall', -3.6, -14.6); put('cross', -6.4, -10.6); put('roundhouse', -1.4, -8.6, { r: -2 }); put('brazier', -8.4, -5.8); put('brazier', -3.6, -5.8);
  // the ward between the walls
  for (const a of [-92, -64, -40, 84, 101]) spot('roundhouse', a, 14.1, { r: a / 15 + 12 }); spot('well', 66, 13.8); spot('campfire', -52, 14.4); spot('cross', 27, 14.6); spot('menhir', -14, 12.9); spot('menhir', 14, 12.9); spot('lantern', -78, 14); spot('lantern', 92, 12.8);
  // the stone circle, the bridge to it, and a few houses under the hill
  preset('circle', ...KNOLL, 2); put('bridge', -13.3, 14.7, { x2: -16.9, z2: 19.1, m: S }); [[19.6, 19.4, -5], [24.6, 22.6, -8], [18.4, 24.4, -2]].forEach(([x, z, r]) => put('roundhouse', x, z, { r })); put('campfire', 21.4, 22); put('cross', 11, 24.4, { r: 1 });
  [[9.9, 3.2], [7.2, 5.7], [-11.6, 14.8], [-18.4, 18.6], [10, 20.4]].forEach(([x, z]) => put('torch', x, z)); [[17, 21.6], [-21.4, 17]].forEach(([x, z]) => put('lantern', x, z));
  for (const w of walls) { const dx = w.x2 - w.x, dz = w.z2 - w.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L; if (L > 5.4) put('torch', w.x + dx * .5 + nx * .9, w.z + dz * .5 + nz * .9, { on: w.id, dy: 2.6, w: 1, r: Math.atan2(nx, nz) / (15 * deg) }); }
  const level = (x, z) => { const q = (a, b) => g.lev[Math.min(NZ - 1, Math.max(0, Math.floor(z + HZ + b))) * NX + Math.min(NX - 1, Math.max(0, Math.floor(x + HX + a)))], l = q(0, 0); return q(.7, 0) === l && q(-.7, 0) === l && q(0, .7) === l && q(0, -.7) === l; };
  const clear = (x, z) => far(x, z) > RO + 4.4 && sea(x, z) < -1.4 && wet(x, z) > 3 && Math.hypot(x - KNOLL[0], z - KNOLL[1]) > 5.6 && roadNear(x, z, road)[0] > 2.6 && roadNear(x, z, lane)[0] > 2 && !objs.some(o => o.t !== 'wall' && Math.hypot(o.x - x, o.z - z) < (o.t === 'oldoak' ? 3.4 : 2.6)), spots = [];
  for (let i = 0; i < 5200 && spots.length < 150; i++) {
    const x = rr(-HX + 1.8, HX - 1.8), z = rr(-HZ + 1.8, HZ - 1.8), army = x > 8 && z > -8 && z < 24, grove = x < -14 && z > 4, big = rnd() < (grove ? .28 : army ? .2 : .14) && !spots.some(p => Math.hypot(p[0] - x, p[1] - z) < 3.6);
    if (rnd() > (army ? .05 : grove ? .7 : x > 24 || z > 22 ? .55 : .3) || spots.some(p => Math.hypot(p[0] - x, p[1] - z) < (p[2] ? 3.4 : 1.25)) || !clear(x, z) || !level(x, z)) continue;
    spots.push([x, z, big]); put(big ? 'oldoak' : rnd() < .4 ? 'pine' : 'oak', x, z, { r: +(rnd() * 24).toFixed(1), s: +(big ? rr(.75, 1.1) : rr(.7, 1.1)).toFixed(2) });
  }
  for (let i = 0; i < 1300; i++) { const x = rr(-HX + 1, HX - 1), z = rr(-HZ + 1, HZ - 1), d = far(x, z), foot = (d > RI + 3.1 && d < RI + 4.6) || (sea(x, z) > .3 && sea(x, z) < 1.8), low = d < RO + 3; if (d < RI + 1.5 || (d > RO - 1.6 && d < RO + 2.6) || (wet(x, z) < 2.1 && wet(x, z) > 1.2) || roadNear(x, z, road)[0] < 1.9 || roadNear(x, z, lane)[0] < 1.4 || (sea(x, z) > 1.8 && rnd() > .04) || rnd() > (foot ? .75 : low ? .02 : .06) || objs.some(o => (o.t === 'roundhouse' || o.t === 'cross') && Math.hypot(o.x - x, o.z - z) < 1.9)) continue; put('rock', x, z, { r: +(rnd() * 24).toFixed(1), s: +(foot ? rr(.16, .5) : rr(.1, .34)).toFixed(2) }); }
  return { grid: g, objs };
}
