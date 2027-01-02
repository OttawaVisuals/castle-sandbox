// Castle sandbox: where soldiers can walk, and the way there.
// The map as half-unit squares on two levels: 0 = the ground, 1 = what you walk on top of
// (bridge decks, gate passages, stairs, wall walks). Square k is on the ground, k + N is the one above it.
import { HX, HZ, ARCH, SIZE, WALL_H, wallOf } from './parts.js';
import { TURRET, galleryOf, talusOf } from './works.js';
import { NX, NZ, BOG, grid, heightAt, topAt } from './land.js';
import { PIT, POSTERN, STAKES, WOODS, MARSH } from './units.js';


export const W = NX * 2, D = NZ * 2, N = W * D;
const DX = [1, 0, -1, 0, 1, -1, -1, 1], DZ = [0, 1, 0, -1, 1, 1, -1, -1], DIR = [6, 3, 7, 2, -1, 0, 5, 1, 4], FLOORS = { round: 1, square: 1, keep: 1, gate: 1 };
const TREES = { pine: 1, oak: 1, tall: 1, oldoak: 1 };
const DOOR = 1.15;   // how far in front of a gate's middle its doors are
const HOUSE = { hall: 1, cottage: 1, townhouse: 1, elfhall: 1, elfhouse: 1, roundhall: 1, roundhouse: 1, belltower: 1, barracks: 1 };
export const BRIDGE = 1, GATE = 2, STAIRS = 3, WALK = 4, HUT = 5;   // HUT: the floor of an open pavilion
/* y: height, pace: speed there (0 = closed), cost: what a route pays, link: which neighbours you can step to
   (bits 0-7 on the ground, 8-15 above), comp: squares with the same number can reach each other.
   shut: 1 + number of the shut gate in the way (doors[]); a drawbridge that is up is one of those, with a number of its own, and key says which gate opens it. latch: the same for the ground (back doors; bar(k) asks the right one), small: the way through a back door, which only men on foot fit through. lifted: is this number a drawbridge, pass: the one gate that is open for whoever moves right now (ride-outs), tall: top of whatever stands on a square, for arrows,
   hops: ladders, from a square to [{to, from, s: side that uses it, back: what coming the other way costs, ...}]. */
export const nav = { pass: 0, spiked: false, doors: [], hops: new Map(), shut: new Uint8Array(N), latch: new Uint8Array(N), small: new Uint8Array(N), high: new Uint8Array(N) /* under a high bridge: k + N is on it */, cover: new Uint8Array(N) /* k + N is in a gallery (1), a corner turret (2) or an infirmary (3) */, key: new Uint8Array(256), lifted: new Uint8Array(256), spike: new Uint8Array(N) /* sharpened stakes and open pits */, boggy: false /* is there any marsh */, bog: new Uint8Array(N), woody: false /* are there any trees */, wood: new Uint8Array(N) /* how many trees stand near this square */, pits: new Map() /* square: the covered pit there */, tall: new Float32Array(N), room: new Float32Array(N), y: new Float32Array(2 * N), pace: new Float32Array(2 * N), cost: new Float32Array(2 * N), link: new Uint16Array(2 * N), comp: new Int32Array(2 * N), kind: new Uint8Array(N) };
const { y, pace, cost, link, comp, kind, shut, latch, small, key, lifted, tall, room } = nav, like = new Float32Array(2 * N), on = new Int16Array(N);
/* The number of the shut door on square k, 0 if there is none. */
export const bar = k => k < N ? latch[k] : shut[k - N];
let over = [];
export const cx = k => (k % N % W + .5) / 2 - HX, cz = k => ((k % N / W | 0) + .5) / 2 - HZ;

/* Exact height at a point of square k. */
export function yAt(k, x, z) { if (k < N) return heightAt(x, z); const s = over[on[k - N]], dx = x - s.x, dz = z - s.z; return s.f(dx * s.c - dz * s.s, dx * s.s + dz * s.c); }

/* Runs fn(square, local x, local z) for the squares inside a turned rectangle. */
function stamp(x, z, a, hx, hz, fn) {
  const c = Math.cos(a), s = Math.sin(a), r = Math.hypot(hx, hz) + .4, i0 = Math.max(0, Math.floor((x - r + HX) * 2)), i1 = Math.min(W - 1, Math.floor((x + r + HX) * 2)), j0 = Math.max(0, Math.floor((z - r + HZ) * 2)), j1 = Math.min(D - 1, Math.floor((z + r + HZ) * 2));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * W + i, dx = cx(k) - x, dz = cz(k) - z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) <= hx && Math.abs(lz) <= hz) fn(k, lx, lz); }
}
const disc = (x, z, r, fn) => stamp(x, z, 0, r, r, (k, lx, lz) => { const d = Math.hypot(lx, lz); if (d <= r) fn(k, d); });

export function buildNav(w) {
  const { lev, wat, ford, surf } = grid; nav.boggy = nav.woody = false; nav.bog.fill(0); nav.wood.fill(0); nav.doors = []; shut.fill(0); latch.fill(0); small.fill(0); nav.high.fill(0); nav.cover.fill(0); lifted.fill(0); const firm = new Uint8Array(N) /* closed by more than a wall */; for (let i = 0; i < 256; i++) key[i] = i; const leaves = []; nav.spike.fill(0); nav.pits = new Map(); nav.spiked = w.objs.some(o => o.t === 'stakes' || (o.t === 'pit' && o.g)); pace.fill(0); like.fill(1); kind.fill(0); on.fill(-1); link.fill(0); comp.fill(0); over = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = cx(k), z = cz(k), c = (j >> 1) * NX + (i >> 1); y[k] = heightAt(x, z); firm[k] = 1; if (!i || !j || i > W - 2 || j > D - 2 || (wat[c] && !ford[c])) continue;
    const s = Math.max(Math.abs(heightAt(x + .25, z) - heightAt(x - .25, z)), Math.abs(heightAt(x, z + .25) - heightAt(x, z - .25))); if (s > 1.15) continue; firm[k] = 0;
    pace[k] = wat[c] ? .42 : 1 / (1 + s * .6); if (surf[c] === 1 || surf[c] === 4) like[k] = .78; else if (surf[c] === BOG && !wat[c]) { nav.boggy = true; nav.bog[k] = 1; pace[k] *= MARSH.pace; }
  }
  const close = k => { pace[k] = 0; firm[k] = 1; };
  /* Adds a surface to walk on top of. Where two overlap the higher one wins. */
  const deck = (x, z, a, hx, hz, kd, speed, f, test) => { const q = over.push({ x, z, c: Math.cos(a), s: Math.sin(a), f }) - 1; stamp(x, z, a, hx, hz, (k, lx, lz) => { if (test && !test(lx, lz)) return; const h = f(lx, lz); if (pace[k + N] && y[k + N] >= h) return; on[k] = q; y[k + N] = h; pace[k + N] = speed; kind[k] = kd; }); };

  for (const o of w.objs) {
    if (o.t === 'wall') {
      const len = w.dragLen(o), a = w.dragAng(o), x = (o.x + o.x2) / 2, z = (o.z + o.z2) / 2, S = wallOf(o), e0 = o.e0 ? .8 : S.end, e1 = o.e1 ? .8 : S.end, [lo, hi] = S.solid;
      stamp(x, z, a, len / 2 + 1.4, 1.7, (k, lx, lz) => { if (lx > -len / 2 - e0 && lx < len / 2 + e1 && lz > lo && lz < hi) pace[k] = 0; });
      for (const c of w.wallChunks(o)) { const top = c.y + S.top, [p, q] = S.walk; deck(x, z, a, len / 2, 1.3, WALK, .9, () => top, (lx, lz) => lx >= c.u0 - len / 2 && lx <= c.u1 - len / 2 && lz >= p && lz <= q); }
    } else if (o.hi) { // high up between two towers, or a tower and a wall: like a wall walk
      const s = w.hang(o); if (!s) continue; const x = (s.x + s.x2) / 2, z = (s.z + s.z2) / 2, l = s.len / 2, f = lx => s.ya + (s.yb - s.ya) * Math.min(1, Math.max(0, lx / s.len + .5)) + .06;
      deck(x, z, s.a, l + .4, .8, WALK, .9, f); stamp(x, z, s.a, l + .4, .8, (k, lx) => { if (lx > (s.A.tower ? -9 : .4) - l && lx < l - (s.B.tower ? -9 : .4)) nav.high[k] = 1; });
    } else if (o.t === 'bridge' && o.lift) { // flat, from the gate to the far bank; nothing stands under it
      const len = w.dragLen(o), a = w.dragAng(o), x = (o.x + o.x2) / 2, z = (o.z + o.z2) / 2, g = w.gateOf(o), ya = g ? w.footY(g) : topAt(o.x, o.z), yb = topAt(o.x2, o.z2), f = lx => ya + (yb - ya) * Math.min(1, Math.max(0, lx / len + .5)) + .1;
      deck(x, z, a, len / 2 + .3, .8, BRIDGE, .95, f); if (g && o.sh && !o.br) leaves.push({ o, g, len, a, x, z, ya });
    } else if (o.t === 'bridge') {
      const len = w.dragLen(o), a = w.dragAng(o), x = (o.x + o.x2) / 2, z = (o.z + o.z2) / 2, ya = topAt(o.x, o.z), yb = topAt(o.x2, o.z2), rise = Math.min(.8, len * .07), f = lx => { const u = Math.min(1, Math.max(0, lx / len + .5)); return ya + (yb - ya) * u + 4 * rise * u * (1 - u) + .12; };
      let n = Math.max(1, Math.round((len - 1.2) / 3)), span = (len - 1.2) / n, r = Math.min(span / 2 - .22, 1.6); if (o.m === 2) [n, span, r] = ARCH(len); const pier = span / 2 - r + .15;
      stamp(x, z, a, len / 2, 1.5, (k, lx) => { const u = ((lx + len / 2 - .6) % span + span) % span; if (f(lx) - y[k] < 1.6 || (o.m !== 1 && Math.min(u, span - u) < pier)) close(k); });
      deck(x, z, a, len / 2 + .3, .8, BRIDGE, .95, f);
    } else if (o.t === 'gallery' || o.t === 'turret') { // more room to stand on next to a wall walk
      const p = w.get(o.on), a = o.r * w.TURN; if (p?.t !== 'wall') continue; const S = wallOf(p), h = w.footY(o) + S.top; if (o.t === 'turret') { deck(o.x, o.z, 0, TURRET.r, TURRET.r, WALK, .9, () => h, (lx, lz) => Math.hypot(lx, lz) < TURRET.r - .08); disc(o.x, o.z, TURRET.r - .08, k => { nav.cover[k] = 2; }); continue; }
      const q = S.walk[1] - .3, e = galleryOf(S).hi - .12; deck(o.x, o.z, a, o.l / 2 + .05, e, WALK, .9, () => h, (lx, lz) => lz > q); stamp(o.x, o.z, a, o.l / 2, e, (k, lx, lz) => { if (lz > S.lanes[0] - .2) nav.cover[k] = 1; });
    } else if (o.t === 'talus') { const p = w.get(o.on); if (p?.t !== 'wall') continue; const S = wallOf(p), e = S.half + talusOf(S).out + .1; stamp(o.x, o.z, o.r * w.TURN, o.l / 2 + .05, e, (k, lx, lz) => { if (lz > 0) close(k); }); }
    else if (o.on) continue;
    else if (FLOORS[o.t] || o.t === 'ruin') {
      const c = o.t === 'ruin' ? o.c : o.t, a = o.r * w.TURN, h = w.footY(o);
      if (c === 'round') disc(o.x, o.z, 2.55, close); else stamp(o.x, o.z, a, SIZE[c][0] + .3, SIZE[c][1] + .3, close);
      if (c === 'gate') deck(o.x, o.z, a, .65, SIZE.gate[1] + .45, GATE, o.t === 'ruin' ? .6 : 1, () => h);
      if (o.t === 'gate' && o.sh && !o.br) { const s = Math.sin(a), e = Math.cos(a), n = nav.doors.push({ id: o.id, x: o.x + s * DOOR, z: o.z + e * DOOR, y: h, nx: s, nz: e, ox: o.x + s * DOOR, oz: o.z + e * DOOR, long: 0, q: 0, bridge: 0 }); stamp(o.x + s * DOOR, o.z + e * DOOR, a, .75, .45, k => { shut[k] = n; }); }
    } else if (o.t === 'stairs') { const h = w.footY(o), a = o.r * w.TURN, l = o.g ? 3.5 : 2.8, H = o.g ? wallOf({ g: 1 }).top : WALL_H; stamp(o.x, o.z, a, l + .1, .85, close); deck(o.x, o.z, a, l + .2, .75, STAIRS, .6, lx => h + Math.min(1, Math.max(0, (lx + l) / (2 * l))) * H); }
    else if (o.t === 'home') continue;
    else if (o.t === 'pavilion') { const h = w.footY(o) + .3; disc(o.x, o.z, 2.05, close); deck(o.x, o.z, 0, 1.95, 1.95, HUT, .9, () => h, (lx, lz) => { const d = Math.hypot(lx, lz); return d < 1.95 && d > .55; }); }
    else if (o.t === 'infirmary') { const h = w.footY(o) + .15, a = o.r * w.TURN; stamp(o.x, o.z, a, 2.4, 1.75, (k, lx, lz) => { if (lz < 1.45) close(k); }); deck(o.x, o.z, a, 1.95, 1.8, HUT, .9, () => h, (lx, lz) => lz > -.15); stamp(o.x, o.z, a, 1.95, 1.8, (k, lx, lz) => { if (lz > -.15) nav.cover[k] = 3; }); }
    else if (HOUSE[o.t]) { const b = w.BOX[o.t]; stamp(o.x, o.z, o.r * w.TURN, b[0] + .15, b[2] + .15, close); }
    else if (o.t === 'rubble') disc(o.x, o.z, 1.1 * (o.s || 1), k => { if (pace[k]) { pace[k] = Math.min(pace[k], .5); like[k] = 1.2; } });
    else if (o.t === 'stakes') stamp(o.x, o.z, o.r * w.TURN, .68, .42, k => { nav.spike[k] = 1; if (pace[k]) { pace[k] = Math.min(pace[k], STAKES.pace); like[k] = Math.max(like[k], 2); } });
    else if (o.t === 'pit') stamp(o.x, o.z, o.r * w.TURN, .68, .68, k => { if (!pace[k]) return; if (o.g) { nav.spike[k] = 1; pace[k] = Math.min(pace[k], PIT.pace); like[k] = Math.max(like[k], 2); } else nav.pits.set(k, o.id); });
    else if (o.t === 'rock') { if (o.s > .3) disc(o.x, o.z, o.s * .85 + .15, close); }
    else { if (TREES[o.t]) { nav.woody = true; disc(o.x, o.z, WOODS.near, k => { if (nav.wood[k] < 9) nav.wood[k]++; }); } const r = { pine: .36, oak: .36, tall: .5, oldoak: .8, menhir: .5, cross: .7, dolmen: 1.15, well: .9, brazier: .5, campfire: .7 }[o.t] || .26; disc(o.x, o.z, r + .55, (k, d) => { if (d < r) close(k); else like[k] = Math.max(like[k], 1.3); }); }
  }
  // back doors: a narrow way through the foot of a wall, shut near its outer side
  for (const o of w.objs) if (o.t === 'postern') {
    const p = w.get(o.on); if (p?.t !== 'wall') continue; const a = w.dragAng(p), s = Math.sin(a), e = Math.cos(a), [lo, hi] = wallOf(p).solid, r = hi - .5;
    stamp(o.x, o.z, a, POSTERN.wide, 2, (k, lx, lz) => { if (lz <= lo || lz >= hi || firm[k] || pace[k]) return; pace[k] = .7; like[k] = POSTERN.toll; small[k] = 1; });
    if (o.sh && !o.br) { const n = nav.doors.push({ id: o.id, x: o.x + s * r, z: o.z + e * r, y: heightAt(o.x, o.z), nx: s, nz: e, ox: o.x + s * (hi + .6), oz: o.z + e * (hi + .6), long: 0, q: 0, bridge: 0, small: hi - lo + .3 }); stamp(o.x + s * r, o.z + e * r, a, .9, .55, k => { if (small[k]) latch[k] = n; }); }
  }
  // drawbridges that are up: shut like a gate, and opened together with the gate they hang on
  for (const { o, g, len, a, x, z, ya } of leaves) {
    const c = Math.cos(a), s = -Math.sin(a), n = nav.doors.push({ id: o.id, x: o.x + c * .4, z: o.z + s * .4, y: ya, nx: c, nz: s, ox: o.x2, oz: o.z2, long: len, q: 1, lift: 1, tall: len, joins: [] }), d = nav.doors.find(d => d.id === g.id); lifted[n] = 1;
    if (d && !d.bridge) { d.bridge = n; key[n] = nav.doors.indexOf(d) + 1; d.q = c * d.nx + s * d.nz > 0 ? 1 : -1; d.ox = o.x2; d.oz = o.z2; d.long = Math.hypot(o.x2 - d.x, o.z2 - d.z); }
    stamp(x, z, a, len / 2 + .3, .8, (k, lx) => { if (lx > .25 - len / 2 && !shut[k] && pace[k + N] && kind[k] === BRIDGE) shut[k] = n; });
  }
  // towers standing in the way of a wall walk, and ground without headroom under a deck
  for (const p of w.shapes()) if (w.STACK[p.o.t]) { const f = k => { if (kind[k] > GATE && y[k + N] > p.y0 - .4 && y[k + N] < p.y1 - .2) pace[k + N] = 0; }; p.cyl ? disc(p.x, p.z, p.cyl + .1, f) : stamp(p.x, p.z, p.a, p.h[0] + .1, p.h[1] + .1, f); }
  for (let k = 0; k < N; k++) if (pace[k + N] && y[k + N] - y[k] < 1.6) pace[k] = 0;

  // which steps are possible
  const can = (a, b) => pace[b] > 0 && (a < N && b < N ? Math.abs(y[a] - y[b]) <= 1.05 && Math.abs(lev[(a / W >> 1) * NX + (a % W >> 1)] - lev[(b / W >> 1) * NX + (b % W >> 1)]) <= 1 : Math.abs(y[a] - y[b]) <= .6);
  const used = []; for (let k = 0; k < 2 * N; k++) if (pace[k]) used.push(k);
  for (const k of used) { const g = k % N, i = g % W, j = g / W | 0; let m = 0; for (let q = 0; q < 4; q++) { const I = i + DX[q], J = j + DZ[q]; if (I < 0 || J < 0 || I >= W || J >= D) continue; const t = J * W + I; if (can(k, t)) m |= 1 << q; if (can(k, t + N)) m |= 256 << q; } link[k] = m; }
  const via = (k, q1, q2, b) => { const g = k % N, t = g + DX[q1] + DZ[q1] * W, bit = b < N ? 1 << q2 : 256 << q2; return (link[k] >> q1 & 1 && link[t] & bit) || (link[k] >> q1 + 8 & 1 && link[t + N] & bit); };
  const diag = new Uint16Array(2 * N);
  for (const k of used) { const g = k % N; let m = 0; for (let q = 4; q < 8; q++) { const a = q - 4, b = (q - 3) % 4, t = g + DX[q] + DZ[q] * W; if (t < 0 || t >= N) continue; if (via(k, a, b, t) && via(k, b, a, t)) m |= 1 << q; if (via(k, a, b, t + N) && via(k, b, a, t + N)) m |= 256 << q; } diag[k] = m; }
  for (const k of used) { link[k] |= diag[k]; let n = 0; for (let q = 0; q < 8; q++) if (link[k] >> q & 1 || link[k] >> q + 8 & 1) n++; cost[k] = like[k] / pace[k] * (n < 8 ? 1.3 : 1); }
  eased = used.filter(k => k < N && small[k]).map(k => [k, cost[k]]);
  let id = 0; const todo = []; for (const s of used) if (bar(s)) comp[s] = ++id; for (const s of used) if (!comp[s]) { comp[s] = ++id; todo.push(s); while (todo.length) { const k = todo.pop(); each(k, t => { if (!comp[t]) { comp[t] = id; todo.push(t); } }); } }
  for (const d of nav.doors) if (d.lift) { const n = nav.doors.indexOf(d) + 1, l = new Set(); for (let k = 0; k < N; k++) if (shut[k] === n) each(k + N, t => { if (t < N || !shut[t - N]) l.add(comp[t]); }); d.joins = [...l]; }
  for (const d of nav.doors) d.sides = new Set(); for (const s of used) { const n = bar(s); if (n) each(s, t => { if (!bar(t)) nav.doors[n - 1].sides.add(comp[t]); }); }   // what a door leads to
}
/* Runs fn with back doors as quick to go through as anything else: for men who know them, on an errand of their own. */
let eased = []; export function freely(fn) { for (const [k] of eased) cost[k] = 3; const r = fn(); for (const [k, c] of eased) cost[k] = c; return r; }
/* Is a drawbridge that is up all that keeps these two places apart? a, b: numbers from comp. */
export const parted = (a, b) => a !== b && nav.doors.some(d => d.lift && d.joins.includes(a) && d.joins.includes(b));
/* Is this point in the gateway of door d, or on the bridge in front of it? */
export function inGate(d, x, z) { const a = x - d.x, b = z - d.z; if (d.small) { const l = a * d.nx + b * d.nz; return Math.abs(a * d.nz - b * d.nx) < .8 && l > -d.small && l < 1; } const l = (a * d.nx + b * d.nz) * (d.q || 1); return Math.abs(a * d.nz - b * d.nx) < 1.2 && l > -1.4 && l < 1.4 + d.long; }
/* The same, but for a door that is opened together with another one. */
export const follows = n => key[n + 1] !== n + 1;
function each(k, fn) { const m = link[k], g = k % N; for (let q = 0; q < 8; q++) { if (!(m >> q & 257)) continue; const t = g + DX[q] + DZ[q] * W; if (m >> q & 1) fn(t, q); if (m >> q + 8 & 1) fn(t + N, q); } }

/* Cheapest way to `goal` (one square or a list) from everywhere: dist, and next = the square to step to. Stops looking past `limit`.
   jam: extra cost per square, so routes bend around a crowd that is stuck. o.door: what a shut gate costs (nothing = no way
   through), o.side: whose ladders count, o.first: a head start in cost for each goal,
   o.lifts: drawbridges are no obstacle, o.foot: no ladders, o.claws: up bare walls as well (goblins), o.pass: the number of a gate that is open for them, o.low: no stairs and wall walks (trolls), o.need: squares that matter; it stops a little after the last of them is reached. */
/* The squares to look at next wait in BINS bins by cost, each STEP wide and reused in a circle; what lies farther ahead (behind a shut gate)
   waits in the heap until its turn. A step between two squares costs more than STEP, so nothing in a bin can still become cheaper. */
const OFF = Int32Array.from(DX, (x, q) => x + DZ[q] * W), BINS = 512, STEP = .2, wanted = new Uint8Array(2 * N), heapK = new Float32Array(2 * N * 6), heapV = new Int32Array(2 * N * 6), head = new Int32Array(BINS), after = new Int32Array(2 * N * 4), binK = new Float32Array(2 * N * 4), binV = new Int32Array(2 * N * 4);
export function field(goal, limit = 1e9, jam, o) {
  const dist = new Float32Array(2 * N).fill(Infinity), next = new Int32Array(2 * N).fill(-1), need = o?.need; let n = 0, left = 0, m = 0, used = 0, inBins = 0, now = 0; if (need) { wanted.fill(0); for (const k of need) if (k >= 0 && !wanted[k]) { wanted[k] = 1; left++; } } head.fill(-1);
  const far = (d, v) => { let i = n++; while (i) { const p = i - 1 >> 1; if (heapK[p] <= d) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; } heapK[i] = d; heapV[i] = v; };
  let spare = -1; const push = (d, v) => { const b = Math.floor(d / STEP); if (b >= now + BINS || (spare < 0 && used === after.length)) return far(d, v); let i = spare; if (i < 0) i = used++; else spare = after[i]; const c = (b > now ? b : now) % BINS; binK[i] = d; binV[i] = v; after[i] = head[c]; head[c] = i; inBins++; };
  const list = typeof goal === 'number' ? [goal] : goal, door = o?.door || 0, over = !!o?.lifts, pass = o?.pass || 0, low = !!o?.low, sink = nav.boggy && !!jam?.sink /* for those who cannot go into a marsh, only out of one */, hops = o && o.side !== undefined && nav.hops.size ? nav.hops : null; if (o?.first && list.length) now = Math.max(0, Math.floor(Math.min(...list.map((g, i) => o.first[i])) / STEP)); list.forEach((g, i) => { const d = o?.first ? o.first[i] : 0; if (d < dist[g]) { dist[g] = d; push(d, g); } });
  for (;;) {
    if (!inBins) { if (!n) break; now = Math.max(now, Math.floor(heapK[0] / STEP)); }
    while (n && (spare >= 0 || used < after.length) && heapK[0] < (now + 1) * STEP) { const d = heapK[0], k = heapV[0], ld = heapK[--n], lv = heapV[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heapK[c + 1] < heapK[c]) c++; if (heapK[c] >= ld) break; heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c; } heapK[i] = ld; heapV[i] = lv; push(d, k); }
    const I = head[now % BINS]; if (I < 0) { now++; continue; } head[now % BINS] = after[I]; after[I] = spare; spare = I; inBins--; const d = binK[I], k = binV[I];
    if (d > dist[k]) continue; if (d > limit) break; if (need && wanted[k] && !--left) limit = Math.min(limit, d + 12);
    m = link[k]; const g = k < N ? k : k - N, ck = cost[k]; for (let a = m; a; a &= a - 1) { const b = 31 - Math.clz32(a & -a), q = b & 7, u = b >> 3, G = g + OFF[q], t = u ? G + N : G; if (dist[t] <= d) continue; const S = u ? shut[G] : latch[G], held = S && key[S] !== pass, lift = held && lifted[S]; if (held && !door && !(over && lift)) continue; if (low && u && kind[G] > GATE) continue; if (sink && k < N && nav.bog[g] && !(!u && nav.bog[G])) continue; const e = Math.fround(d + (ck + cost[t] + (jam ? jam[t] : 0)) * (q < 4 ? .25 : .3536) + (held && !(lift && (over || (k >= N && shut[g] === S))) /* a drawbridge counts once, not for every square */ ? door : 0)) /* as dist keeps it: otherwise a square that is no nearer looks nearer, and the same ones come up again and again */; if (e < dist[t]) { dist[t] = e; next[t] = k; push(e, t); } }
    const h = hops && hops.get(k); if (h) for (const p of h) if (p.s === o.side && !p.shut && !(o.foot && p.e) && (!p.claw || o.claws)) { const e = Math.fround(d + p.back + (jam ? jam[p.to] : 0)); if (e < dist[p.to]) { dist[p.to] = e; next[p.to] = k; push(e, p.to); } }
  }
  return { dist, next };
}
/* The square you are in after moving from square k to a point next to it, or -1 if something is in the way. */
export function step(k, x, z, dist) {
  const g = k % N, i = Math.floor((x + HX) * 2), j = Math.floor((z + HZ) * 2), di = i - g % W, dj = j - (g / W | 0); if (!di && !dj) return k; if (di * di > 1 || dj * dj > 1 || i < 0 || j < 0 || i >= W || j >= D) return -1;
  const q = DIR[di + 1 + (dj + 1) * 3], t = j * W + i, m = link[k], a = m >> q & 1 && !(latch[t] && key[latch[t]] !== nav.pass && !(k < N && latch[g])), b = m >> q + 8 & 1 && !(shut[t] && key[shut[t]] !== nav.pass && !(k >= N && shut[g])); if (a && b) return (dist ? dist[t] <= dist[t + N] : Math.abs(y[t] - y[k]) <= Math.abs(y[t + N] - y[k])) ? t : t + N; return a ? t : b ? t + N : -1;
}
/* Can you walk there in a straight line? dry: without going into a marsh on the way. */
export function sees(k, x, z, X, Z, dry) { const n = Math.ceil(Math.hypot(X - x, Z - z) / .22); for (let i = 1; i <= n; i++) if ((k = step(k, x + (X - x) * i / n, z + (Z - z) * i / n)) < 0 || (dry && k < N && nav.bog[k])) return false; return true; }
/* Nearest open square to a point. up: how much height counts. */
export function nearest(x, z, h, up = 1, ok) { let best = -1, d = 1e9; for (let k = 0; k < 2 * N; k++) { if (!pace[k] || (ok && !ok(k))) continue; const a = cx(k) - x, b = cz(k) - z, c = (y[k] - h) * up, e = a * a + b * b + c * c; if (e < d) { d = e; best = k; } } return best; }
/* The open square under a point: the level closest to height h. */
export function under(x, z, h) { const i = Math.floor((x + HX) * 2), j = Math.floor((z + HZ) * 2); if (i < 0 || j < 0 || i >= W || j >= D) return -1; const t = j * W + i, a = pace[t] > 0, b = pace[t + N] > 0 && y[t + N] <= h + .9; return b && (!a || Math.abs(y[t + N] - h) <= Math.abs(y[t] - h)) ? t + N : a ? t : -1; }
/* How far every square is from the nearest of a list of points, as the crow flies: two sweeps over the map. */
export function spread(list, out = new Float32Array(N)) {
  out.fill(1e9); for (const k of list) out[k % N] = 0; const H = .5, S = .7071;
  for (let j = 0, k = 0; j < D; j++) for (let i = 0; i < W; i++, k++) { let v = out[k]; if (i) v = Math.min(v, out[k - 1] + H); if (j) { v = Math.min(v, out[k - W] + H); if (i) v = Math.min(v, out[k - W - 1] + S); if (i < W - 1) v = Math.min(v, out[k - W + 1] + S); } out[k] = v; }
  for (let j = D - 1, k = N - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--, k--) { let v = out[k]; if (i < W - 1) v = Math.min(v, out[k + 1] + H); if (j < D - 1) { v = Math.min(v, out[k + W] + H); if (i < W - 1) v = Math.min(v, out[k + W + 1] + S); if (i) v = Math.min(v, out[k + W - 1] + S); } out[k] = v; }
  return out;
}
/* For battles: what arrows can hit, and how much room there is around each square on the ground. */
export function buildTall(w) {
  for (let k = 0; k < N; k++) tall[k] = heightAt(cx(k), cz(k));
  for (const p of w.shapes()) { const t = p.o.t; if (!w.STACK[t] && t !== 'wall' && !HOUSE[t]) continue; const S = t === 'wall' ? wallOf(p.o) : null, top = p.y1, f = k => { if (top > tall[k]) tall[k] = top; }; p.cyl ? disc(p.x, p.z, p.cyl, f) : stamp(p.x, p.z, p.a, p.h[0] + .1, p.h[1] + .05, f);
    if (S?.rail) stamp(p.x, p.z, p.a, p.h[0] + .1, p.h[1] + .2, (k, lx, lz) => { if (lz > S.half - .3 && p.y1 + S.rail > tall[k]) tall[k] = p.y1 + S.rail; }); } // only the outer edge of a wall has a parapet
  const shutIn = []; for (let k = 0; k < N; k++) if (!pace[k] && !pace[k + N]) shutIn.push(k); spread(shutIn, room); for (let k = 0; k < N; k++) if (small[k]) room[k] = .35;
}
