// Castle sandbox: seven big castles for the Huge table, built only from the same cells and parts you place by hand:
// a walled town, a lake castle, a fortress with three rings, a city up a mountain side, a hold behind a chasm,
// an elven city on river islands and a great Celtic hill fort. `table` has the tools they share.
import { HX, HZ, fbm, rr, rnd, reseed } from './parts.js';
import { NX, NZ } from './land.js';
import { polyDist, roadNear, path } from './starter.js';

const TURN = Math.PI / 12, DEG = Math.PI / 180, r2 = v => +v.toFixed(2), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* How much room a part needs around its middle, and how deep a house is from its middle to its front. */
const ROOM = { hall: 3.8, cottage: 2.2, townhouse: 2.35, elfhall: 4.1, elfhouse: 2.3, pavilion: 2.1, roundhall: 2.9, roundhouse: 1.6, barracks: 3.1, infirmary: 2.7, belltower: 1.3, round: 2.1, square: 2.5, keep: 4.6, gate: 2.6, well: .9, cross: .8, menhir: .6, dolmen: 1.5, brazier: .6, campfire: .8, torch: .3, lantern: .3, stairs: 3, oldoak: 1.5, home: .6 };
const WIDE = { hall: 3.45, cottage: 1.85, townhouse: 1.95, elfhall: 3.65, barracks: 2.8, infirmary: 2.25 }, FRONT = { hall: 1.85, cottage: 1.35, townhouse: 1.45, elfhall: 2.05, elfhouse: 1.6, roundhouse: 1.35, roundhall: 2.65, barracks: 1.6, infirmary: 1.55 };
/* Corners and edge middles of a house turned to angle a, with a border of g round it. And how far a point is from it. */
const edge = (t, x, z, a, g = 0) => { const w = (WIDE[t] ?? ROOM[t] * .8) + g, d = (FRONT[t] ?? ROOM[t] * .8) + g, c = Math.cos(a), s = Math.sin(a), l = []; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) l.push([x + u * w * c + v * d * s, z - u * w * s + v * d * c]); return l; };
const gapTo = (t, x, z, a, px, pz) => { const c = Math.cos(a), s = Math.sin(a), X = px - x, Z = pz - z; return Math.hypot(Math.max(0, Math.abs(X * c - Z * s) - (WIDE[t] ?? ROOM[t] * .8)), Math.max(0, Math.abs(X * s + Z * c) - (FRONT[t] ?? ROOM[t] * .8))); };
const seg = (o, x, z) => { const X = o.x2 - o.x, Z = o.z2 - o.z, t = clamp(((x - o.x) * X + (z - o.z) * Z) / (X * X + Z * Z || 1), 0, 1); return Math.hypot(x - o.x - X * t, z - o.z - Z * t); };
/* A point at angle a (degrees, 0 = towards you, 90 = right) and distance r from C. Corners in rising angles have their battlements outside. */
const at = (C, a, r, q = r) => [C[0] + Math.sin(a * DEG) * r, C[1] + Math.cos(a * DEG) * q];
/* n corners round C, the middles of the sides at 0, 360 / n, ...; r and q: how wide and how deep (numbers or functions of the angle). */
const round = (C, n, r, q = r) => Array.from({ length: n }, (_, i) => { const a = (i - .5) * 360 / n, f = v => typeof v === 'function' ? v(a) : v; return at(C, a, f(r), f(q)); });
/* A piece of a circle from angle a to b, in n sides. */
const arc = (C, n, r, a, b) => Array.from({ length: n + 1 }, (_, i) => at(C, a + (b - a) * i / n, r));
/* Side i of a ring: its middle, the direction along it, the direction out of the castle and how far that is turned. */
const side = (P, i) => { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, L, dx, dz, nx: -dz, nz: dx, r: Math.atan2(-dz, dx) / TURN }; };
/* The way up to a gate: n steps down from hi to lo, straight out. w: half its width, run: how long each step is. */
const ramp = (s, hi, lo, w = 2.2, run = 1.5) => ({ ...s, hi, lo, w, run, end: 3.4 + (hi - lo) * run });
const onRamp = (R, x, z) => { const u = (x - R.x) * R.nx + (z - R.z) * R.nz, v = (x - R.x) * R.dx + (z - R.z) * R.dz; return Math.abs(v) < R.w && u > 1.5 && u < R.end ? clamp(Math.round(R.hi - (u - 3.2) / R.run), R.lo, R.hi) : 0; };

function table(seed, base) {
  reseed(seed);
  const N = NX * NZ, g = { lev: new Uint8Array(N).fill(base), wat: new Uint8Array(N), ford: new Uint8Array(N), surf: new Uint8Array(N) }, objs = [], roads = [], ramps = []; let id = 1;
  const cell = (x, z) => clamp(Math.floor(z + HZ), 0, NZ - 1) * NX + clamp(Math.floor(x + HX), 0, NX - 1), lev = (x, z) => g.lev[cell(x, z)], wet = (x, z) => g.wat[cell(x, z)] > 0;
  /* fn(x, z, rough) for every cell returns its height, or { y, w: water level, ford, s: ground }. Ramps and roads go on top of that. */
  function land(fn, paving = 1) {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const c = j * NX + i, x = i - HX + .5, z = j - HZ + .5; let q = fn(x, z, (fbm(x * .3, z * .3) - .5) * 1.4); if (typeof q === 'number') q = { y: q }; let { y, w = 0, s = 0 } = q;
      for (const R of ramps) { const h = onRamp(R, x, z); if (h) { y = h; w = 0; if (Math.abs((x - R.x) * R.dx + (z - R.z) * R.dz) < 1.3) s = paving; } }
      if (w) { g.wat[c] = w; y = y < w ? y : w - 1; if (q.ford) g.ford[c] = 1; } else if (s === 0 || s === 4) for (const [p, h] of roads) if (roadNear(x, z, p)[0] < h) s = s === 4 ? 4 : 1;
      g.lev[c] = clamp(Math.round(y), 1, 20); g.surf[c] = w ? 0 : s;
    }
  }
  const put = (t, x, z, o = {}) => { const q = { t, x: r2(x), z: r2(z), r: 0, ...o }; for (const k of ['r', 'x2', 'z2', 's']) if (k in q) q[k] = r2(q[k]); q.id = id++; objs.push(q); return q; };
  const way = (pts, half = 1.15, n = 130) => { const p = path(n, pts.map(([x, z]) => [x, 0, z])); roads.push([p, half]); return p; }, offRoad = (x, z) => roads.reduce((d, [p, h]) => Math.min(d, roadNear(x, z, p)[0] - h), 99);
  const free = (x, z, r) => !objs.some(o => o.x2 !== undefined ? seg(o, x, z) < (o.t === 'wall' ? o.g ? 1.5 : 1.05 : 1.7) + r : !o.on && Math.hypot(o.x - x, o.z - z) < (ROOM[o.t] ?? .5) + r);
  const flat = (x, z, r) => { const h = lev(x, z); for (const a of [-r, 0, r]) for (const b of [-r, 0, r]) if (lev(x + a, z + b) !== h || wet(x + a, z + b)) return false; return Math.abs(x) < HX - r && Math.abs(z) < HZ - r; };
  /* A tower of n floors. top: 'r' roof and flag, 'f' open. */
  function tower(x, z, n, top, m, kind = 'round') { let on; for (let i = 0; i < n; i++) on = put(kind, x, z, { m, ...(on && { on }) }).id; on = put('battle', x, z, { m, on }).id; if (top === 'r') { on = put('roof', x, z, { m, on }).id; put('flag', x, z, { on, dy: kind === 'round' ? 4 : kind === 'keep' ? 1.75 : 3 }); } }
  function gatehouse(s, m, n = 2) {
    let on = put('gate', s.x, s.z, { r: s.r, m }).id; put('battle', s.x, s.z, { r: s.r, m, on });
    for (const k of [-3.2, 3.2]) { const x = s.x + s.dx * k, z = s.z + s.dz * k, a = Math.atan2(s.nx, s.nz); tower(x, z, n, m === 2 ? 'r' : 'f', m); const foot = objs.findLast(o => !o.on && o.t === 'round').id, b = a + (k > 0 ? -.75 : .75); put('banner', x + s.nx * 2, z + s.nz * 2, { r: s.r, w: 1, on: foot, dy: 3.6 }); put('torch', x + Math.sin(b) * 2, z + Math.cos(b) * 2, { r: s.r + (k > 0 ? -3 : 3), w: 1, on: foot, dy: 1.9 }); }
  }
  /* Stairs up the inside of a wall. */
  function stairs(w, u = .5) { const X = w.x2 - w.x, Z = w.z2 - w.z, L = Math.hypot(X, Z), d = (w.g ? 1.25 : .82) + .65, x = w.x + X * u + Z / L * d, z = w.z + Z * u - X / L * d; if (L < (w.g ? 12.2 : 10.8) || !flat(x, z, 1.1)) return; put('stairs', x, z, { r: Math.atan2(-Z, X) / TURN, m: w.m, ...(w.g && { g: 1 }) }); }
  /* Walls round the corners P. gates: side -> 'house' or 'gate'; tower(i): floors and top of the tower on corner i, '' for none. */
  function ring(P, { m = 0, g: tall = 0, open = 0, gates = {}, towers = () => 'f', up = () => 0, lit = () => 1, kind = 'round' }) {
    const out = [], n = P.length, wall = (x, z, x2, z2) => { const w = put('wall', x, z, { x2, z2, m, ...(tall && { g: 1 }) }); out.push(w); return w; };
    for (let i = 0; i < n - (open ? 1 : 0); i++) {
      const a = P[i], b = P[(i + 1) % n], s = side(P, i), k = gates[i]; if (!k) { const w = wall(...a, ...b); if (up(i)) stairs(w); if (lit(i) && s.L > 5.4) put('torch', s.x + s.nx * (tall ? 1.27 : .86), s.z + s.nz * (tall ? 1.27 : .86), { on: w.id, dy: tall ? 3.6 : 2.6, w: 1, r: s.r }); continue; }
      const gap = k === 'house' ? 3.2 : 1.9; if (s.L / 2 > gap + .4) { wall(...a, s.x - s.dx * gap, s.z - s.dz * gap); wall(s.x + s.dx * gap, s.z + s.dz * gap, ...b); }
      if (k === 'house') gatehouse(s, m, tall ? 3 : 2); else put('battle', s.x, s.z, { r: s.r, m, on: put('gate', s.x, s.z, { r: s.r, m }).id });
    }
    P.forEach((p, i) => { const t = towers(i); if (t) tower(...p, tall ? 3 : 2, t, m, kind); }); return out;
  }
  /* A drawbridge on the gate in the middle of side s. */
  const lift = (s, m = 1, L = 6.4) => put('bridge', s.x + s.nx * 1.75, s.z + s.nz * 1.75, { x2: s.x + s.nx * (1.75 + L), z2: s.z + s.nz * (1.75 + L), m, lift: 1 });
  /* A bridge from a to b: it starts and ends on the last dry ground on both sides. */
  function span(ax, az, bx, bz, m = 0) { const L = Math.hypot(bx - ax, bz - az), X = (bx - ax) / L, Z = (bz - az) / L, shore = (x, z, s, gap) => { let t = 0; while (t < L && !gap(x + X * s * t, z + Z * s * t)) t += .25; return [x + X * s * (t - 1), z + Z * s * (t - 1)]; }, low = (x, z) => wet(x, z) || lev(x, z) < Math.min(lev(ax, az), lev(bx, bz)) - 1, a = shore(ax, az, 1, low), b = shore(bx, bz, -1, low); return put('bridge', ...a, { x2: b[0], z2: b[1], m }); }
  /* One house, turned to angle a (where its door looks), if there is room. */
  function house(t, x, z, a, gap = .5) {
    const l = edge(t, x, z, a), h = lev(x, z); if (Math.abs(x) > HX - 4 || Math.abs(z) > HZ - 4 || l.some(([X, Z]) => lev(X, Z) !== h || wet(X, Z) || offRoad(X, Z) < .1)) return null;
    for (const o of objs) {
      if (o.x2 !== undefined) { const w = (o.t === 'wall' ? o.g ? 1.5 : 1.05 : 1.7) + Math.max(gap, .7); if (l.some(([X, Z]) => seg(o, X, Z) < w)) return null; continue; } if (o.on) continue;
      if (Math.hypot(o.x - x, o.z - z) > ROOM[t] + (ROOM[o.t] ?? .5) + gap + 1) continue; if (!FRONT[o.t]) { if (gapTo(t, x, z, a, o.x, o.z) < (ROOM[o.t] ?? .5) + gap) return null; continue; }
      const b = o.r * TURN; if (edge(o.t, o.x, o.z, b).some(([X, Z]) => gapTo(t, x, z, a, X, Z) < gap) || l.some(([X, Z]) => gapTo(o.t, o.x, o.z, b, X, Z) < gap)) return null;
    }
    return put(t, x, z, { r: (a / TURN % 24 + 24) % 24 });
  }
  /* Houses on both sides of a street, doors to the street. pick(i) names the next one. */
  function street(p, off, step, pick) { for (const s of [-1, 1]) { let d = step * .6, n = 0; for (let i = 1; i < p.length; i++) { const X = p[i].x - p[i - 1].x, Z = p[i].z - p[i - 1].z, L = Math.hypot(X, Z); if ((d += L) < step || !L) continue; const nx = -Z / L * s, nz = X / L * s, t = pick(n); if (!t) { d = 0; n++; } else if (house(t, p[i].x + nx * (off + (FRONT[t] || 1)), p[i].z + nz * (off + (FRONT[t] || 1)), Math.atan2(-nx, -nz), n % 4 === 3 ? 1.3 : .25)) { d = ROOM[t] > 3 ? -3 : 0; n++; } } } }
  /* Houses wherever there is room left, doors to the nearest street. */
  function fill(max, tries, ok, kinds, gap = .3) { let n = 0; for (let i = 0; i < tries && n < max; i++) { const x = rr(-HX, HX), z = rr(-HZ, HZ); if (!ok(x, z)) continue; let b = null, bd = 1e9; for (const [p] of roads) for (const q of p) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; b = q; } } if (bd < 196 && house(kinds[n % kinds.length], x, z, Math.atan2(b.x - x, b.z - z), gap)) n++; } }
  const set = (l, t) => l.forEach(([x, z, r]) => put(t, x, z, r === undefined ? {} : { r }));
  /* Trees: fn(x, z) returns [chance, kinds] or nothing. They keep off roads, walls, houses, water and slopes. */
  function woods(max, tries, fn) {
    const l = []; for (let i = 0; i < tries && l.length < max; i++) {
      const x = rr(-HX + 1.4, HX - 1.4), z = rr(-HZ + 1.4, HZ - 1.4), q = fn(x, z); if (!q || rnd() > q[0]) continue; const t = q[1][rnd() * q[1].length | 0], big = t === 'oldoak' ? 2.1 : t === 'tall' ? 1.15 : .62;
      if (l.some(p => Math.hypot(p[0] - x, p[1] - z) < big + p[2]) || offRoad(x, z) < 1.3 || !flat(x, z, .7) || !free(x, z, big + .9) || objs.some(o => o.t === 'wall' && seg(o, x, z) < 4.2)) continue;
      l.push([x, z, big]); } for (const [x, z, big] of l) { const t = big > 2 ? 'oldoak' : big > 1 ? 'tall' : rnd() < (z < 0 ? .62 : .35) ? 'pine' : 'oak'; put(t, x, z, { r: rnd() * 24, s: t === 'tall' ? rr(.7, 1.1) : t === 'oldoak' ? rr(.75, 1.1) : rr(.72, 1.15) }); }
  }
  /* Boulders, most of them at the foot of cliffs. */
  function rocks(max, tries) { let n = 0; for (let i = 0; i < tries && n < max; i++) { const x = rr(-HX + 1, HX - 1), z = rr(-HZ + 1, HZ - 1), h = lev(x, z), foot = [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([a, b]) => lev(x + a, z + b) > h + 2); if (rnd() > (foot ? .8 : .03) || offRoad(x, z) < 1 || !free(x, z, foot ? .5 : 1.2) || ramps.some(R => onRamp({ ...R, w: R.w + .8 }, x, z))) continue; n++; put('rock', x, z, { r: rnd() * 24, s: foot ? rr(.16, .55) : rr(.1, .3) }); } }
  return { g, objs, roads, ramps, land, put, way, offRoad, free, flat, lev, wet, tower, ring, lift, span, house, street, fill, set, woods, rocks, done: () => ({ grid: g, objs }) };
}
const roll = (x, z, much = 3.4) => Math.floor(much * Math.max(0, fbm(x * .07 + 9, z * .07 + 3) - .47) * 2.4);   // low hills

// ---------- the walled town ----------
/* Streets from four gates to a market place, and a citadel on a mound behind it. A river runs along the left side. */
export function walledTown() {
  const T = table(21, 2), C = [2, -9], K = [2, -17], LOW = 2, TOWN = 3, TOP = 6;
  const OUT = round(C, 16, a => 42 * (1 + .03 * Math.sin(a * .09)), a => 32 * (1 + .03 * Math.cos(a * .07))), IN = round(K, 8, 11.5), G = [0, 4, 8, 12].map(i => side(OUT, i)), door = side(IN, 0), M = [2, 7.4];
  const river = path(170, [[-44, 0, -64], [-53, 0, -44], [-51, 0, -24], [-54, 0, -4], [-51, 0, 16], [-58, 0, 34], [-80, 0, 44]]), wet = (x, z) => roadNear(x, z, river)[0], town = (x, z) => polyDist(x, z, OUT), cit = (x, z) => polyDist(x, z, IN);
  const S = T.way([[G[0].x, G[0].z + 34], [G[0].x - 1.5, G[0].z + 14], [G[0].x, G[0].z], [2, 14], M]), E = T.way([[74, -12], [58, -10], [G[1].x, G[1].z], [32, -7], [21, 1], M]), Nw = T.way([[10, -60], [6, -50], [G[2].x, G[2].z], [10, -35.4], [18.4, -29], [19.6, -15], [15, -1], [7, 5]]), W = T.way([[-76, -14], [-62, -10], [G[3].x, G[3].z], [-28, -7], [-16, 2], M]);
  const loop = T.way(Array.from({ length: 17 }, (_, i) => at(C, 180 + i * 22.5, 29.5, 21.5)), .95, 220), lanes = [[[-24, 15], [-13, 12], [-4, 8]], [[28, 15], [17, 12], [8, 8]], [[-31, -18], [-22, -14], [-15, -2]], [[34, -19], [26, -14], [20, -4]]].map(p => T.way(p, .9, 40));
  T.ramps.push(ramp(door, TOP, TOWN, 2.3, 1.6)); T.roads.push([[{ x: M[0], y: 0, z: M[1] }], 6.2]);   // the market place stays free
  const field = (x, z) => [[38, 24, 12, 7], [57, 20, 7, 9], [-30, 38, 9, 7], [54, -34, 9, 8], [-20, 46, 7, 5]].some(([a, b, w, h]) => Math.abs(x - a) < w && Math.abs(z - b) < h);
  T.land((x, z, rough) => {
    const t = town(x, z), c = cit(x, z), w = wet(x, z); if (w < 3) return { y: 1, w: LOW };
    if (c < 3.1 + rough * .3) return { y: TOP, s: c < .6 ? 4 : 0 }; if (t < 3.3 + rough * .5) return { y: TOWN, s: Math.hypot(x - M[0], z - M[1]) < 6.6 ? 4 : 0 };
    return { y: LOW + (t > 15 && w > 9 && !field(x, z) && !(Math.abs(x) < 40 && z > 0) ? roll(x, z) : 0), s: field(x, z) && Math.floor(z * .5 + .2) % 2 === 0 ? 1 : 0 };
  }, 4);
  T.ring(OUT, { gates: { 0: 'house', 4: 'house', 8: 'house', 12: 'house' }, towers: i => i % 3 === 2 ? 'r' : 'f', up: i => i % 2 === 1 }); T.ring(IN, { g: 1, gates: { 0: 'gate' }, towers: i => [3, 6].includes(i) ? 'r' : 'f' });
  T.tower(2, -20.5, 3, 'r', 0, 'keep'); T.put('barracks', -4.6, -13.6, { r: 6 }); T.put('hall', 8.4, -12.6, { r: 18 }); T.put('well', 2, -12.8); T.set([[-.6, -8.6], [4.6, -8.6]], 'brazier');
  T.span(-62, -10.4, -45, -9.4); T.put('well', ...M); T.house('belltower', M[0] - 6.8, M[1] + 5.4, 2.4); T.house('hall', M[0] + 10.4, M[1] + 4.6, -2.2, .2); T.house('infirmary', M[0] - 10.6, M[1] + 5.6, 2.2, .2); T.set([[M[0] - 4.4, M[1] - 3.6], [M[0] + 4.4, M[1] - 3.6], [M[0] - 4.6, M[1] + 3], [M[0] + 4.6, M[1] + 3]], 'lantern');
  const pick = i => i % 3 === 1 ? 'cottage' : 'townhouse'; for (const p of [S, E, W, Nw]) T.street(p.filter(q => town(q.x, q.z) < -4), 1.5, 3.9, pick); for (const p of [loop, ...lanes]) T.street(p, 1.3, 3.9, i => i % 2 ? 'cottage' : 'townhouse');
  T.fill(40, 7000, (x, z) => town(x, z) < -4.4 && cit(x, z) > 5.6 && Math.hypot(x - M[0], z - M[1]) > 8.4, ['cottage', 'townhouse', 'cottage']);
  for (const [p, n] of [[loop, 9], [S, 30], [E, 30], [W, 30], [Nw, 24]]) for (let i = n >> 1; i < p.length; i += n === 9 ? 24 : n) { const q = p[i], r = p[i - 1], L = Math.hypot(q.x - r.x, q.z - r.z), x = q.x - (q.z - r.z) / L * 1.5, z = q.z + (q.x - r.x) / L * 1.5; if (town(x, z) < -3 && T.free(x, z, .4)) T.put('lantern', x, z); }
  for (const [x, z, a] of [[46, 9, 1], [52, 5.6, -1], [47, 15.2, 2.4], [-33, 28, 0], [-26, 29.6, .6], [44, -27, -2], [51, -22.6, 1], [13, 33.4, -1.2], [-60, -3, 2], [-63.6, -19, 1]]) T.house('cottage', x, z, a); T.set([[50, 10.4], [-30, 32]], 'campfire');
  T.woods(260, 9000, (x, z) => { const t = town(x, z); if (field(x, z)) return 0; if (t < -5) return [.05, ['oak']]; const army = z > 24 && Math.abs(x - 4) < 34 || (x > 46 && Math.abs(z + 10) < 12); return t > 8 && [army ? .015 : Math.max(.03, (fbm(x * .11 + 30, z * .11 + 11) - .42) * 5), ['oak']]; }); T.rocks(60, 2600); return T.done();
}

// ---------- the lake castle ----------
/* A castle on an island. A causeway with a small fort on it leads to the drawbridge; on the right a shallow crossing comes ashore below the walls. */
export function lakeCastle() {
  const T = table(23, 3), W = 3, WARD = 6, TOP = 10, C = [0, -19], K = [-1.5, -21];
  const OUT = round(C, 12, a => 20 + 1.3 * Math.sin(a * .05 + 1), 18.4), IN = round(K, 8, 10.2), main = side(OUT, 0), inner = side(IN, 6), IS = [[-3.2, 25], [3.2, 25], [8.6, 18.5], [3.2, 12], [-3.2, 12], [-8.6, 18.5]], S = side(IS, 0);
  T.ramps.push(ramp(inner, TOP, WARD, 2.2, 1.25));
  T.way([[6, 60], [3, 48], [0, 38], [0, 25], [0, 12], [0, 4], [main.x, main.z], [0, -5], [-8, -6.4], [-15.4, -12], [-16, inner.z], [inner.x, inner.z]]); T.way([[3, 48], [-14, 45], [-32, 40], [-46, 41], [-76, 36]]); T.way([[3, 48], [24, 44], [46, 30], [56, 8], [56, -14], [50, -19]]);
  const lake = (x, z) => { const a = Math.atan2(x, z + 10); return Math.hypot(x / 49, (z + 10) / 41) - 1 - .05 * Math.sin(a * 3 + 1) - .035 * Math.sin(a * 7) + (fbm(x * .2, z * .2) - .5) * .05; }, isle = (x, z) => polyDist(x, z, OUT), fort = (x, z) => polyDist(x, z, IS);
  const beach = (x, z) => x > 12 && Math.abs(z + 18.5) < 7.5;
  T.land((x, z, rough) => {
    const d = isle(x, z), i = polyDist(x, z, IN), f = fort(x, z), l = lake(x, z), landing = main.z + 3.2;
    if (i < 3.4 + rough * .3) return { y: TOP, s: i < .4 ? 4 : 0 }; if (d < 3.1 + rough * .3 && !(Math.abs(x) < 4 && z > landing)) return { y: WARD };
    if (Math.abs(x) < 2.6 && z > landing + 4.4 && z < 12) return { y: WARD - clamp(Math.floor((z - landing - 4.4) / 2), 0, 1), s: 1 }; if (f < 2.9 + rough * .4) return { y: 5, s: f < 0 ? 4 : 0 };
    if (Math.abs(x) < 2.8 && z > 24 && z < 40 && l < .1) return { y: z < 29.5 ? 5 : z < 31.5 ? 4 : 3, s: 1 };
    if (beach(x, z) && d < 9.5) { const y = WARD - Math.ceil((d - 3.1) / 1.7); if (y >= 3) return { y, s: y < 5 ? 2 : 0 }; }
    if (l < 0) { const ford = Math.abs(z + 18.5 + 1.4 * Math.sin(x * .3)) < 2.7 && x > 20; return { y: 2, w: W, ford, s: 2 }; }
    return { y: W + (l > .17 && !(z > 26 && Math.abs(x) < 46) ? roll(x, z, 4) : 0), s: l < .045 ? 2 : 0 };
  });
  const walls = T.ring(OUT, { gates: { 0: 'house' }, towers: i => [2, 5, 7, 10].includes(i) ? 'r' : 'f', up: i => [2, 5, 9].includes(i) }); T.ring(IN, { g: 1, gates: { 6: 'gate' }, towers: i => [0, 3].includes(i) ? 'r' : 'f' }); T.lift(main, 1, 6.2);
  T.ring(IS, { gates: { 0: 'house', 3: 'house' }, towers: i => i === 2 || i === 5 ? 'f' : '' });
  T.tower(-1, -23.6, 4, 'r', 0, 'keep'); T.house('hall', 4, -17, 4.7, 0); T.put('well', -4.6, -16.6); T.set([[-8.8, -19.4], [-8.8, -23.4]], 'brazier'); T.put('brazier', 0, 18.5);
  T.house('barracks', 13.2, -24, -1.5, .2); for (const [t, x, z, a] of [['townhouse', 14, -14.2, -1.7], ['cottage', 9.6, -6.2, 3.1], ['cottage', -11, -33, .4], ['townhouse', 3.6, -35.4, 0], ['cottage', 10.4, -32.6, -.5], ['cottage', -13.6, -27.6, 1.4], ['infirmary', 14.6, -19, -1.57]]) T.house(t, x, z, a, .1); T.set([[6, -5.4], [-13, -8.6], [12, -28.6]], 'lantern');
  { const w = walls.find(w => w.x > 14 && w.x2 > 14 && Math.abs((w.z + w.z2) / 2 + 24) < 7); if (w) T.put('postern', (w.x + w.x2) / 2, (w.z + w.z2) / 2, { r: Math.atan2(-(w.z2 - w.z), w.x2 - w.x) / TURN, on: w.id }); }
  // fishing villages on the shore, with piers
  for (const [x, z, a] of [[-37, 35, 2.6], [-43.6, 34.6, 2.4], [-29, 36.4, 3], [-36, 44.6, 0], [-28, 45.2, .2], [-45, 46, .4], [-52, 41, 1], [52, 29, -2], [59.6, 21, -1.6], [61, 12, -1.5], [51.6, 36.4, .6], [60, 2, -1.4]]) T.house(rnd() < .3 ? 'townhouse' : 'cottage', x, z, a); T.set([[-37, 40], [55.6, 25]], 'campfire');
  T.put('bridge', -32, 31, { x2: -30, z2: 20, m: 1 }); T.put('bridge', -41.5, 26.4, { x2: -34, z2: 20, m: 1 }); T.put('bridge', 49.6, 13, { x2: 40, z2: 10, m: 1 });
  T.set([[-3.4, 31.6], [3.4, 31.6], [-3.4, 37.6], [3.4, 37.6], [-3.2, 8.6], [3.2, 8.6], [52, -21.8], [52, -15.4]], 'torch');
  T.woods(330, 9000, (x, z) => { const l = lake(x, z); if (l < .03) return isle(x, z) < -4 && polyDist(x, z, IN) > 5 && [.06, ['oak']]; const army = z > 33 && Math.abs(x - 4) < 24 || (x > 52 && Math.abs(z + 16) < 14); return [army ? .02 : Math.max(.04, (fbm(x * .11 + 30, z * .11 + 11) - .4) * 5), ['oak']]; }); T.rocks(110, 4200); return T.done();
}

// ---------- the fortress with three rings ----------
/* Square and planned: each ring stands higher than the one outside it, and the gates are never in one line. Drawbridges front and back, shallow crossings left and right. */
export function threeRings() {
  const T = table(25, 3), LOW = 3, L1 = 4, L2 = 7, L3 = 11, C = [0, -7];
  const box = (w, h, c) => [[-w + c, h], [-w / 3, h], [w / 3, h], [w - c, h], [w, h - c], [w, h / 3 - c / 3], [w, -h / 3 + c / 3], [w, -h + c], [w - c, -h], [w / 3, -h], [-w / 3, -h], [-w + c, -h], [-w, -h + c], [-w, -h / 3 + c / 3], [-w, h / 3 - c / 3], [-w, h - c]].map(([x, z]) => [C[0] + x, C[1] + z]);
  const OUT = box(38, 28.5, 7), MID = box(25, 18.2, 5), KEEP = [[-12, 8.4], [12, 8.4], [12, -8.4], [-12, -8.4]].map(([x, z]) => [C[0] + x, C[1] + z]);
  const o = i => side(OUT, i), [S, E, Nn, Wt] = [o(1), o(5), o(9), o(13)], me = side(MID, 5), mw = side(MID, 13), is = side(KEEP, 0);
  T.ramps.push(ramp(me, L2, L1, 2.2, 1.45), ramp(mw, L2, L1, 2.2, 1.45), ramp(is, L3, L2, 2.2, 1.15));
  T.way([[6, 60], [3, 44], [S.x, 32], [S.x, S.z], [0, 17.4], [20, 16], [31.4, 8], [31.8, -7], [me.x, me.z], [20, -4], [14, 7], [3, 7.6], [is.x, is.z]], 1.15, 200); T.way([[S.x, 17.4], [-20, 16], [-31.4, 8], [-31.8, -7], [mw.x, mw.z], [-20, -4], [-14, 7], [-3, 7.6]], 1.1, 150); T.way([[76, 2], [60, -4], [48, -7], [E.x, E.z], [31.8, -7]]); T.way([[-76, -12], [-60, -8], [-48, -7], [Wt.x, Wt.z], [-31.8, -7]]); T.way([[-8, -60], [-3, -50], [Nn.x, Nn.z], [0, -31.4], [-20, -30], [-31.4, -22], [-31.8, -7]], 1.1, 150);
  const d = (x, z, P) => polyDist(x, z, P);
  T.land((x, z, rough) => {
    const a = d(x, z, OUT), b = d(x, z, MID), c = d(x, z, KEEP); if (c < 2.9) return { y: L3, s: c < .3 ? 4 : 0 }; if (b < 3) return { y: L2, s: 0 }; if (a < 3.6) return { y: L1, s: 0 };
    if (a < 8.3) { const ford = Math.abs(z - C[1]) < 3.2; return { y: 2, w: LOW, ford }; }
    return { y: LOW + (a > 20 && !(z > 18 && Math.abs(x) < 44) ? roll(x, z) : 0), s: a > 9 && a < 9.7 && rough > .2 ? 1 : 0 };
  }, 4);
  T.ring(OUT, { gates: { 1: 'house', 5: 'house', 9: 'house', 13: 'house' }, up: i => i === 3 || i === 11 }); T.ring(MID, { gates: { 5: 'gate', 13: 'gate' }, towers: i => i % 4 === 0 || i % 4 === 3 ? 'r' : 'f' }); T.ring(KEEP, { g: 1, gates: { 0: 'house' }, towers: i => 'r', up: i => i === 1 || i === 2 });
  T.lift(S); T.lift(Nn); T.tower(0, -10.4, 4, 'r', 0, 'keep'); T.put('barracks', -7.4, -5.6, { r: 6 }); T.put('well', 6.6, -4.4); T.set([[-3.4, -2.6], [3.4, -2.6]], 'brazier');
  // the two wards
  for (const [t, x, z, a] of [['hall', 0, -20.6, 3.14], ['townhouse', -14, -20.4, 3.14], ['townhouse', 13, -20.4, 3.14], ['infirmary', 18.6, -14, -1.57], ['belltower', -18.4, 2.6, 1.57], ['cottage', -19, -13.6, 1.57], ['townhouse', 9.6, 7.6, 3.14], ['townhouse', -9.8, 7.6, 3.14], ['barracks', 31.2, -24, -2.4], ['cottage', -31, 12, 2.2], ['cottage', 16, 17.4, 3.14], ['cottage', -12, 17.6, 3.14], ['cottage', 23, 16.4, 3.4], ['cottage', -8, -31.6, 0], ['cottage', 14, -31.6, 0], ['cottage', 22, -30.8, -.3]]) T.house(t, x, z, a, .1);
  T.set([[-16.6, 9.4], [16.6, 9.4], [-28.6, 1], [28.6, -15], [6, -31], [-22, 15]], 'lantern'); T.set([[9.4, 25], [-22, 25], [S.x - 3.4, 32], [S.x + 3.4, 32], [Nn.x - 3.4, -46], [Nn.x + 3.4, -46], [48, -11.4], [48, -2.6], [-48, -11.4], [-48, -2.6]], 'torch');
  for (const [x, z, a] of [[50, 20, -2], [57, 17, -1], [55, 25, 2.6], [61, 24, -1.6], [-52, 16, 2], [-58, 21, 1], [-51, 24, 2.8]]) T.house(rnd() < .3 ? 'townhouse' : 'cottage', x, z, a); T.set([[54, 20.6], [-54.6, 20]], 'campfire');
  T.woods(300, 9000, (x, z) => { const a = d(x, z, OUT); if (a < 0) return a > -8 ? 0 : d(x, z, MID) < -4 && d(x, z, KEEP) > 5 && [.1, ['oak']]; const army = z > 30 && Math.abs(x - 3) < 36 || Math.abs(z + 7) < 11; return a > 12 && [army ? .015 : Math.max(.03, (fbm(x * .11 + 30, z * .11 + 11) - .42) * 5), ['oak']]; }); T.rocks(70, 2600); return T.done();
}

// ---------- the mountain city ----------
/* Four steps up a mountain side, each with its own wall. The gates lie left and right in turn, so whoever comes up has to cross the whole step below the next wall. */
export function mountainCity() {
  const T = table(27, 3), LOW = 3, C = [0, -42], R = [55, 41.5, 28.5, 15.5], H = [4, 8, 12, 16], EDGE = -37, M = [0, 0, 2, 2];
  const ends = [], rings = R.map((r, k) => { const a = Math.acos((EDGE + 2.9 - C[1]) / r) / DEG, n = [13, 9, 7, 3][k], P = arc(C, n, r, -a, a); ends.push(P[0][0], P[n][0]); return P; }), closed = rings.map(P => [...P, [P.at(-1)[0], -90], [P[0][0], -90]]);
  const gate = [6, 7, 1, 1], GATES = rings.map((P, k) => side(P, gate[k])); for (let k = 1; k < 4; k++) T.ramps.push(ramp(GATES[k], H[k], H[k - 1], 2.2, 1.35));
  const rock = (x, z) => z - EDGE - Math.max(0, Math.abs(x) - 61) * 1.5 + (fbm(x * .2 + 8, z * .1) - .5) * 3.4 * clamp((Math.min(...ends.map(e => Math.abs(e - x)), Math.abs(x) - 1) - 3) / 3, 0, 1);   // below 0: the mountain; straight behind the keep and where a wall ends
  const fall = path(120, [[65.4, 0, -64], [64.6, 0, -44], [64, 0, -30], [63, 0, -8], [66, 0, 12], [62, 0, 30], [70, 0, 48], [78, 0, 60]]), wet = (x, z) => roadNear(x, z, fall)[0], on = (k, a, off) => at(C, a, R[k] - off), ang = s => Math.atan2(s.x - C[0], s.z - C[1]) / DEG;
  const bow = (k, a, b, off) => Array.from({ length: 8 }, (_, i) => on(k, a + (b - a) * i / 7, off)), g1 = ang(GATES[1]), g2 = ang(GATES[2]), g3 = ang(GATES[3]);
  T.way([[-10, 62], [-4, 40], [0, 24], [GATES[0].x, GATES[0].z]]); const st = [T.way([[GATES[0].x, GATES[0].z], ...bow(0, 3, g1, 3.9), [GATES[1].x, GATES[1].z]], 1.1, 160), T.way([[GATES[1].x, GATES[1].z], ...bow(1, g1 - 5, g2, 3.7), [GATES[2].x, GATES[2].z]], 1.1, 160), T.way([[GATES[2].x, GATES[2].z], ...bow(2, g2 + 7, g3, 3.7), [GATES[3].x, GATES[3].z]], 1.1, 100)], west = T.way(bow(0, -8, -70, 3.9), 1.1, 120), low = T.way(bow(1, g1 + 6, 70, 3.7), 1, 30);
  T.land((x, z, rough) => {
    const b = rock(x, z), w = wet(x, z); if (w < 2.3) { const high = b < 0; return { y: high ? 19 : 2, w: high ? 20 : LOW }; } if (b < 0) return { y: 20, s: b > -1.2 ? 3 : 0 };
    for (let k = 3; k >= 0; k--) { const d = polyDist(x, z, closed[k]); if (d < 3 + rough * .25) return { y: H[k], s: k === 3 && d < -1 ? 4 : 0 }; }
    return LOW + (Math.hypot(x - C[0], z - C[1]) > 72 && !(Math.abs(x) < 42) && w > 6 ? roll(x, z) : 0);
  }, 4);
  rings.forEach((P, k) => T.ring(P, { m: M[k], g: k === 0 || k === 3 ? 1 : 0, open: 1, gates: { [gate[k]]: k === 3 ? 'gate' : 'house' }, towers: i => i === gate[k] || i === gate[k] + 1 ? (k === 3 ? 'f' : '') : (i + k) % 3 === 0 ? 'r' : 'f', up: i => i % 2 === 0 && k < 2 }));
  // the top: the great hall between two towers and the keep
  T.tower(-.4, -33.4, 3, 'r', 2, 'keep'); T.put('elfhall', 9.4, -32.6, { r: 18 }); T.put('pavilion', -8.6, -34); T.set([[3.6, -28.6], [-4, -28.8]], 'brazier');
  // houses in rows against the foot of the next wall, and along the streets
  const rows = [['cottage', 'townhouse', 'cottage'], ['townhouse', 'townhouse', 'cottage'], ['elfhouse', 'townhouse', 'elfhouse']];
  T.house('hall', ...on(0, -20, 7.6), -20 * DEG, .1); T.house('barracks', ...on(0, 14, 7.6), 14 * DEG, .1); T.house('infirmary', ...on(1, -12, 7), -12 * DEG, .1); T.house('belltower', ...on(1, 8, 6.6), 8 * DEG, .1); T.house('elfhall', ...on(2, 22, 7), 22 * DEG, 0);
  for (let k = 0; k < 3; k++) { const step = 5 / (R[k] - 8) / DEG; for (let a = -72, i = 0; a < 73; a += step, i++) T.house(rows[k][i % 3], ...on(k, a, k ? 7 : 7.4), a * DEG, .05); } for (const p of [st[0], west]) T.street(p, 1.3, 9.6, i => i % 2 ? 'cottage' : '');
  for (let k = 0; k < 3; k++) for (let a = -60; a < 61; a += 20 + 8 * k) { const [x, z] = on(k, a + 5, 5.6); if (T.free(x, z, .4) && T.flat(x, z, .5)) T.put('lantern', x, z); } T.house('well', ...on(0, -32, 5.8), 0, 0); T.house('well', ...on(1, 30, 5.6), 0, 0); T.house('pavilion', ...on(2, 2, 6.6), 0, 0);
  for (const [x, z, a] of [[-24, 30, 2], [-30.6, 27, 1], [-27, 36, 3], [-35, 33.4, 1.6], [22, 33, -1], [27, 27.6, -2]]) T.house(rnd() < .3 ? 'townhouse' : 'cottage', x, z, a); T.set([[-28.6, 31.4], [24.6, 31]], 'campfire'); T.set([[-3, 17.6], [3, 17.6]], 'torch');
  T.woods(340, 10000, (x, z) => { const b = rock(x, z), d = polyDist(x, z, closed[0]); if (b < 0) return b < -1.6 && [.55, ['pine']]; if (d < 0) return 0; const army = z > 18 && Math.abs(x) < 40; return d > 8 && wet(x, z) > 3.4 && [army ? .012 : Math.max(.05, (fbm(x * .11 + 30, z * .11 + 11) - .4) * 5), ['oak']]; }); T.rocks(190, 6000); return T.done();
}

// ---------- the mountain hold ----------
/* Old stone between a mountain and a chasm. Two bridges cross over; towers on pillars of rock in the chasm hang on the wall by high bridges. */
export function mountainHold() {
  const T = table(29, 8), PLAIN = 8, UP = 12, TOP = 20, m = 3;
  const mid = x => 9.6 + 1.6 * Math.sin(x * .07 + .6) + 1.1 * Math.sin(x * .17), chasm = (x, z) => Math.abs(z - mid(x)) - 4.9 + (fbm(x * .25, z * .25 + 5) - .5) * 1.6, PIL = [[-17.5, 9.4], [17, 9.6]];
  const FRONTW = [[-37.6, -7], [-28, -5.2], [-17.5, -4.2], [-6.4, -4.2], [6.4, -4.2], [17, -4.2], [28, -5.2], [37.6, -7]], BACK = [[-24.6, -20.6], [-15, -18.4], [-5, -18.4], [5, -18.4], [15, -18.4], [24.6, -20.6]], main = side(FRONTW, 3), low = side(FRONTW, 5), inner = side(BACK, 1);
  T.ramps.push(ramp(inner, UP, PLAIN, 2.3, 1.35));
  const bay = (x, z) => { const e = z > -14 ? 40.2 : 27.1 /* the end towers touch the rock */, soft = (fbm(x * .2 + 3, z * .2) - .5) * 3 * clamp(Math.min(Math.abs(z + 7), Math.abs(z + 20.6), 9) / 3 - 1, 0, 1); return Math.min(e - Math.abs(x) + soft, z + 35.5 + soft); };   // below 0: inside the mountain
  T.way([[6, 62], [4, 46], [0, 32], [0, 20], [0, 0], [main.x, main.z], [-2, -9], [inner.x, -11], [inner.x, inner.z], [-8, -24], [2, -25]], 1.2, 170); T.way([[0, 30], [14, 25], [low.x, 20], [low.x, 0], [low.x, low.z], [20, -10], [0, -11], [-20, -10.4], [-32, -11]], 1.1, 150);
  const fall = (x, z) => Math.abs(x - 54 - 1.6 * Math.sin(z * .12)) < 2.3;
  T.land((x, z, rough) => {
    const c = chasm(x, z), b = bay(x, z), pillar = Math.min(...PIL.map(p => Math.hypot(x - p[0], z - p[1]))) - 3.1 - rough * .2; if (pillar < 0) return { y: PLAIN, s: 3 };
    if (c < 0) return Math.abs(z - mid(x)) < 2.5 ? { y: 1, w: 2 } : { y: c > -1 ? 4 : 2, s: 3 };
    if (z > mid(x)) { const far = z - mid(x); return { y: PLAIN - clamp(Math.floor((x - 46 + (fbm(x * .12 + 2, z * .12 + 9) - .5) * 26) / 5), 0, 4) * (far > 8 ? 1 : 0) + (far > 20 && Math.abs(x) > 34 && x < 40 ? roll(x, z, 2.6) : 0), s: far < 6.4 && rough > .1 ? 3 : 0 }; }
    if (b < 0) return fall(x, z) ? { y: TOP - 1, w: TOP } : Math.abs(x - 54) < 5 || (z > -24 && Math.abs(x) < 46) ? { y: TOP, s: b > -1.3 ? 3 : 0 } : (c => c < 2 ? { y: 12, s: 3 } : c < 4.5 ? { y: 15, s: rough > 0 ? 3 : 0 } : c < 8 ? { y: 18, s: rough > .2 ? 3 : 0 } : TOP)(z < -24 && Math.abs(x) < 42 ? 9 : mid(x) - 4.9 - z + (fbm(x * .13, z * .13 + 7) - .5) * 15);
    const t = polyDist(x, z, [...BACK, [24.6, -90], [-24.6, -90]]); return t < 3 + rough * .2 ? { y: UP, s: t < -.5 ? 4 : 0 } : { y: PLAIN, s: z < -7 && rough > -.1 ? 3 : 0 };
  }, 4);
  T.ring(FRONTW, { m, g: 1, open: 1, gates: { 3: 'house', 5: 'gate' }, towers: i => i === 3 || i === 4 ? '' : i === 0 || i === 7 ? 'r' : 'f', up: i => i === 1 }); T.ring(BACK, { m, open: 1, gates: { 1: 'gate' }, towers: i => i === 0 || i === 5 ? 'r' : 'f', up: i => i === 3 });
  T.span(0, 20, 0, -.6, m); T.span(low.x, 21, low.x, -1, 1); for (const p of PIL) T.tower(...p, 3, 'f', m);
  for (const [p, i] of [[PIL[0], 2], [PIL[1], 4]]) { const a = FRONTW[i], b = FRONTW[i + 1], x = p[0] + (i === 2 ? 4.2 : -4.2), t = (x - a[0]) / (b[0] - a[0]); T.put('bridge', ...p, { x2: x, z2: a[1] + (b[1] - a[1]) * t, hi: 1, m }); }
  // the upper court: the great round hall, the keep and the forges
  T.tower(10.6, -27.4, 4, 'r', m, 'keep'); T.put('roundhall', -1.4, -29.4); T.put('roundhall', -15.4, -28.6, { r: 2 }); T.put('cross', -6, -24); T.set([[-11.8, -22], [-8, -21.6], [3.6, -23.4], [18.6, -24]], 'brazier'); T.put('well', 19.4, -28.6);
  // the lower court: smaller houses against the rock, standing stones along the way in
  T.house('barracks', 26, -12.4, 0, 0); T.house('infirmary', 32.6, -12.6, -.6, 0); for (const [x, z] of [[-35.4, -11.4], [-31, -11.8], [13.4, -12.6], [36, -11], [-22, -13.4]]) T.house('roundhouse', x, z, 0, .1); T.set([[-5, -8.4], [5, -8.4], [-26, -9.4], [31, -9]], 'brazier');
  T.set([[-3.4, 19, .3], [3.4, 19, -.3], [-3.6, 24.4, .2], [3.6, 24.4, -.2], [-3.2, 29.8, .1], [3.8, 29.8, 0]], 'menhir'); T.set([[-2.6, 16.8], [2.6, 16.8], [-2.6, .8], [2.6, .8], [low.x - 2.6, 17.6], [low.x + 2.6, 17.6]], 'torch');
  for (const [x, z] of [[-34, 27], [-39, 24], [-41, 30], [-36, 33], [34, 30], [38.6, 33.6]]) T.house('roundhouse', x, z, 0); T.set([[-37, 28.6], [35.6, 34.4]], 'campfire');
  T.woods(330, 10000, (x, z) => { const c = chasm(x, z); if (c < 1) return 0; if (z < mid(x)) return bay(x, z) < -1.8 && !fall(x - 3, z) && !fall(x + 3, z) && [.6, ['pine']]; const army = z > 18 && Math.abs(x) < 34; return [army ? .014 : Math.max(.05, (fbm(x * .11 + 30, z * .11 + 11) - .4) * 5), ['pine']]; }); T.rocks(230, 6000); return T.done();
}

// ---------- the forest city ----------
/* A river widens into a lake full of islands, with a white castle on the largest. Every way in leads over arched bridges. */
export function forestCity() {
  const T = table(31, 3), W = 3, TOP = 6, C = [0, -4], m = 2, IS = [[-36, -18, 10], [-35, 12, 11], [36, -19, 10.4], [35, 13, 10.6], [1, 34, 9.6], [-2, -40, 8.6]];
  const P = round(C, 10, 13.6), gw = side(P, 7), ge = side(P, 2), HILL = 47, wide = z => 10 + 41 * Math.exp(-(((z + 4) / 33) ** 2) * .9) + 2.4 * Math.sin(z * .16), bend = z => 3 * Math.sin(z * .05 + 1);
  const isle = (x, z) => Math.min(Math.hypot(x - C[0], z - C[1]) - 20.4, ...IS.map(([a, b, r]) => Math.hypot(x - a, z - b) - r)) + (fbm(x * .22, z * .22) - .5) * 2.6, bank = (x, z) => Math.abs(x - bend(z)) - wide(z) + (fbm(x * .16 + 5, z * .16) - .5) * 3, north = (x, z) => -HILL - z + (fbm(x * .15, 4) - .5) * 5 * clamp((Math.abs(x - bend(z)) - 9) / 4, 0, 1);
  T.ramps.push(ramp(gw, TOP, 3, 2.2, 1.7), ramp(ge, TOP, 3, 2.2, 1.7));
  T.way([[78, -2], [64, 0], [54, 6], [35, 13], [20, 4], [ge.x, ge.z], [4, -4], [gw.x, gw.z], [-20, 4], [-35, 12], [-54, 8], [-76, 4]], 1.1, 260); T.way([[60, 2], [56, -14], [36, -19], [20, -9]], 1, 110); T.way([[-58, 7], [-56, -12], [-36, -18], [-20, -8]], 1, 110); T.way([[35, 13], [18, 26], [1, 34], [-17, 24], [-35, 12]], 1, 150); T.way([[1, 34], [0, 20], [-9, 12], [-18, 3]], .9, 70); T.way([[-2, -40], [-2, -24], [10, -20], [17, -10]], .9, 70);
  T.land((x, z, rough) => {
    const i = isle(x, z), b = bank(x, z), d = polyDist(x, z, P), h = north(x, z); if (h > 0) return b < -wide(z) + 4.4 ? { y: 9, w: 10 } : { y: 10, s: h < 1 ? 3 : 0 };
    if (b < 0 && i > 0) return { y: 2, w: W, ford: 0 }; if (d < 15) { const y = d < 3.1 + rough * .2 ? TOP : Math.max(3, TOP - Math.ceil((d - 3.1) / 1.3)); return { y, s: d < -1 && Math.hypot(x - C[0], z - C[1]) < 5.4 ? 4 : i > -1 ? 2 : 0 }; }
    return { y: W + (b > 12 && Math.abs(z) > 22 ? roll(x, z, 3) : 0), s: i > -.9 && b < 0 ? 2 : 0 };
  }, 4);
  T.ring(P, { m, gates: { 7: 'house', 2: 'house' }, towers: i => [7, 8, 2, 3].includes(i) ? 'f' : 'r', up: () => 0 }); T.tower(0, -9.4, 4, 'r', m, 'keep'); T.put('elfhall', -1, 2.6, { r: 12 }); T.put('elfhouse', 7.6, -10, { r: 20 }); T.put('elfhouse', -7.6, -9.8, { r: 4 }); T.put('well', 6, 1); T.set([[-5.6, -4.6], [5.6, -4.6]], 'brazier');
  const links = [[35, 13, 16, 2.6], [-35, 12, -16, 2.4], [36, -19, 15, -10], [-36, -18, -15, -9], [1, 34, 0, 13], [-2, -40, -1, -20], [58, 7, 35, 13], [-58, 8, -35, 12], [58, -20, 36, -19], [-58, -17, -36, -18], [35, 13, 1, 34], [-35, 12, 1, 34]]; for (const l of links) T.span(...l, m);
  // the islands: halls, houses among the trees and pavilions at the water
  for (const [t, x, z, a] of [['elfhall', -37, -21, .6], ['elfhall', 37, -22.6, -.5], ['elfhall', 2, 37.4, 3.14], ['pavilion', -36, 17, 0], ['pavilion', 39.6, 9, 0], ['pavilion', -5, -42, 0], ['pavilion', -29.6, -14, 0]]) T.house(t, x, z, a, 0);
  for (const [a, b, r] of IS) for (let i = 0, n = 0; i < 90 && n < (r > 10 ? 4 : 3); i++) { const q = rnd() * 6.28, s = rr(2, r - 2.4), x = a + Math.sin(q) * s, z = b + Math.cos(q) * s; if (T.house('elfhouse', x, z, rnd() * 6.28, .2)) n++; }
  for (const [x, z, a] of [[62, -12, -1], [64, 12, -1.4], [57, 20, -2.4], [-62, -4, 1.6], [-63, 16, 1.2], [-58, 24, 2.4], [-61, -27, 1]]) T.house('elfhouse', x, z, a); for (const [x, z] of [[57.4, 1], [-57.6, 13.4], [59, -25], [-60, -12]]) if (T.free(x, z, 2.6) && T.flat(x, z, 1.8)) T.tower(x, z, 2, 'r', m);
  for (const o of T.objs.filter(o => o.t === 'bridge')) for (const [x, z, s] of [[o.x, o.z, -1], [o.x2, o.z2, 1]]) { const X = o.x2 - o.x, Z = o.z2 - o.z, L = Math.hypot(X, Z), a = x + s * X / L * .6 + Z / L * 1.7, b = z + s * Z / L * .6 - X / L * 1.7; if (T.flat(a, b, .3) && T.offRoad(a, b) > .1) T.put('lantern', a, b); }
  T.woods(430, 14000, (x, z) => { const d = polyDist(x, z, P), b = bank(x, z), i = isle(x, z); if (d < 5) return 0; if (b < 0) return i < -1.2 && [.5, ['tall', 'tall', 'oak']]; const army = Math.abs(z - 4) < 17; return b > 2.4 && [army ? .03 : .5, ['tall', 'oak', 'oak']]; }); T.rocks(90, 3600); return T.done();
}

// ---------- the great hill fort ----------
/* Three winding rings of old stone on a broad hill, with a village between them. The way in turns left and right from gate to gate. */
export function hillFort() {
  const T = table(33, 3), LOW = 3, C = [-4, -12], R = [33.5, 23, 12.6], H = [6, 9, 12], m = 3;
  const wave = (r, p) => a => r * (1 + .055 * Math.sin(3 * a * DEG + p) + .03 * Math.sin(5 * a * DEG)), rings = [round(C, 17, wave(R[0], .6)), round(C, 13, wave(R[1], 2.2)), round(C, 8, wave(R[2], 4))], gate = [2, 10, 1], G = rings.map((P, k) => side(P, gate[k]));
  T.ramps.push(ramp(G[0], H[0], LOW, 2.3, 1.7), ramp(G[1], H[1], H[0], 2.2, 1.35), ramp(G[2], H[2], H[1], 2.1, 1.35));
  const ang = s => Math.atan2(s.x - C[0], s.z - C[1]) / DEG, on = (k, a, off) => at(C, a, wave(R[k], [.6, 2.2, 4][k])(a) - off), bow = (k, a, b, off) => Array.from({ length: 9 }, (_, i) => on(k, a + (b - a) * i / 8, off)), KNOLL = [47, 22], a0 = ang(G[0]), a1 = ang(G[1]), a2 = ang(G[2]);
  const stream = path(150, [[-76, 0, 6], [-58, 0, 12], [-46, 0, 20], [-34, 0, 32], [-26, 0, 44], [-24, 0, 62]]), wet = (x, z) => roadNear(x, z, stream)[0];
  T.way([[22, 62], [24, 48], [28, 34], [G[0].x + G[0].nx * 9, G[0].z + G[0].nz * 9], [G[0].x, G[0].z]], 1.2); T.way([[G[0].x, G[0].z], ...bow(0, a0 - 4, a1, 3.1), [G[1].x, G[1].z]], 1.1, 150); T.way([[G[1].x, G[1].z], ...bow(1, a1 + 8, a2, 3), [G[2].x, G[2].z], [C[0], C[1]]], 1.1, 150);
  T.way([[28, 36], [38, 30], [KNOLL[0] - 4, KNOLL[1] + 2]], 1, 50); T.way([[24, 48], [0, 44], [-20, 40], [-40, 40], [-60, 46], [-76, 44]], 1.1); T.way(bow(0, a0 + 8, a0 + 130, 3.1), 1, 110); T.way(bow(0, a1 - 8, a1 - 110, 3.1), 1, 110);
  T.land((x, z, rough) => {
    const d = rings.map(P => polyDist(x, z, P)), w = wet(x, z), kn = Math.hypot(x - KNOLL[0], z - KNOLL[1]); if (w < 2) return { y: 2, w: LOW };
    for (let k = 2; k >= 0; k--) if (d[k] < 3 + rough * .3) return { y: H[k], s: k === 2 && d[2] < -2 ? 4 : 0 }; if (d[0] < 9) return Math.max(LOW, H[0] - Math.ceil((d[0] - 3) / 1.5)); if (d[0] < 11.4) return { y: 2, s: 1 };
    return LOW + (kn < 6.4 ? 2 : kn < 8.2 ? 1 : d[0] > 17 && w > 6 && !(Math.abs(x - 18) < 30 && z > 16) ? roll(x, z) : 0);
  });
  rings.forEach((P, k) => T.ring(P, { m, g: k === 2 ? 1 : 0, gates: { [gate[k]]: k === 0 ? 'house' : 'gate' }, towers: i => k === 0 && (i === gate[0] || i === gate[0] + 1) ? '' : (i + k) % (k === 1 ? 4 : 3) === 0 ? 'r' : k === 1 && i % 2 ? '' : 'f', up: i => k === 0 && i % 3 === 0 }));
  T.put('roundhall', C[0] - 1, C[1] - 2); T.tower(C[0] - 6.4, C[1] - 4.6, 4, 'r', m); T.put('cross', C[0] + 3.6, C[1] - 4.4); T.house('roundhouse', C[0] + 5, C[1] + 2.4, 3, 0); T.set([[C[0] - 4.4, C[1] + 3.4], [C[0] + 2.2, C[1] + 5]], 'brazier');
  T.house('barracks', ...on(1, 150, 6.6), 150 * DEG, 0); T.house('roundhall', ...on(0, -30, 6.3), 0, 0); T.house('infirmary', ...on(0, 150, 6.2), 150 * DEG, 0); T.house('belltower', ...on(1, 40, 6), 0, 0);
  for (const [k, n] of [[0, 38], [1, 20]]) for (let i = 0; i < n; i++) if (i % 5 !== 4) for (const off of [5.9, 6.2, 5.6, 5.3]) if (T.house('roundhouse', ...on(k, i * 360 / n + rr(-1.5, 1.5), off), i * 360 / n * DEG, .3)) break; for (const [k, a] of [[0, 10], [0, -75], [0, 120], [1, -50], [1, 60]]) { const [x, z] = on(k, a, 6); if (T.free(x, z, 1.1)) T.put(k ? 'cross' : 'well', x, z); }
  for (const s of G) for (const k of [-3.4, 3.4]) { const x = s.x + s.nx * 8 + s.dx * k, z = s.z + s.nz * 8 + s.dz * k; if (T.flat(x, z, .4) && T.free(x, z, .7)) T.put('menhir', x, z, { r: s.r }); }
  // the stone circle on its own small hill, the village by the stream and the ancient oaks
  T.put('dolmen', ...KNOLL, { s: .8 }); for (let i = 0; i < 11; i++) { const [x, z] = at(KNOLL, i * 360 / 11 + 16, 4.3); T.put('menhir', x, z, { r: (i * 24 / 11 + 1) % 24, s: [1.05, .86, 1.16, .95, 1.1, .82, 1.2, .9, 1, 1.12, .88][i] }); }
  T.span(-40, 40, -18, 40.4, m); for (const [x, z] of [[-44, 33], [-50, 36], [-46, 45.4], [-52, 30], [-57, 39.6], [-12, 47], [-7, 50], [-14, 36.4], [4, 49]]) T.house('roundhouse', x, z, 0); T.set([[-48.6, 40], [-9, 46]], 'campfire'); T.set([[21, 48.6], [26.6, 42]], 'torch');
  T.woods(300, 12000, (x, z) => { const d = polyDist(x, z, rings[0]), kn = Math.hypot(x - KNOLL[0], z - KNOLL[1]); if (d < 12.4 || kn < 6.6 || wet(x, z) < 3) return 0; const army = Math.abs(x - 18) < 24 && z > 26, grove = x < -38 || kn < 18 || z < -46; return [army ? .02 : grove ? .5 : Math.max(.05, (fbm(x * .11 + 30, z * .11 + 11) - .4) * 4), grove ? ['oldoak', 'oak', 'oak'] : ['oak', 'oak', 'oak', 'oak', 'oldoak']]; }); T.rocks(150, 5000); return T.done();
}
