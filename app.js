// Castle sandbox: camera, tools, undo and saved maps.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { door, ENGINE, M, rr, rnd, reseed, ss, hash, HX, HZ, SIZES, BIG, glowU, bakeGlow, bakeSoot, ruin, marker, enhance, mats, woodT, capture, buildWall, buildBridge, buildHigh, notch, buildLeaf, buildChain, floor, battlements, roof, roofH, BUILD, SIZE, FLOOR_H, WALL_H, wallOf, LIGHT } from './parts.js';
import { NX, NZ, MAXL, SURF, grid, cell, cellAt, inside, topAt, waterY, land, edge, water, reeds, updateLand, heightAt, rayLand } from './land.js';
import { cliffCastle, hillCastle, elvenValley, ringFort } from './starter.js';
import { walledTown, lakeCastle, threeRings, mountainCity, mountainHold, forestCity, hillFort } from './grand.js';
import { createDestroy } from './destroy.js';
import { createArmy, SIDES } from './army.js';
import { ENAMES } from './engines.js';
import { FIRST, compose, camps, muster, tell as roll, many } from './waves.js';
import { createView } from './eyes.js';
import { createReport } from './report.js';
import { MEN, HOST, ORCS, FAIR, WARBAND, PACK, SWARM, DWARVES, ELVES, ROYALS, POWERS, POSTERN } from './units.js';
import * as stats from './stats.js';
import { postsOf, HOUSES } from './posts.js';
import { roomIn } from './keep.js';
import { HANG, galleryOf, talusOf, TURRET, BELL, bell } from './works.js';

const $ = id => document.getElementById(id), TURN = Math.PI / 12;

// ---------- the map: cells (in land.js) plus a list of parts ----------
/* Part: {id, t: type, x, z, r: turns of 15 degrees, m: 1 for timber, 2 for elven, 3 for old stone, on: id of the part it sits on,
   dy: height above that part's foot (attached things), w: 1 if fixed to a wall face, x2, z2: far end, s: scale,
   d or h: damage so far, sc: craters, ch: how charred, e0, e1: broken wall ends, c: shape of a ruin, l: how long a gallery or sloped foot is} */
let objs = [], marks = [], nextId = 1, byId = new Map(), evening = false;
const FLOORS = { round: 1, square: 1, keep: 1, gate: 1 }, STACK = { ...FLOORS, battle: 1, roof: 1, ruin: 1 }, DRAG = { wall: 1, bridge: 1 }, TREE = { pine: 1, oak: 1, tall: 1, oldoak: 1, rock: 1 };
const FOOT = { roundhall: 2.7, roundhouse: 1.3, cross: .6, dolmen: 1, elfhall: 2.6, elfhouse: 1.6, pavilion: 1.7, hall: 2.4, cottage: 1.4, townhouse: 1.5, stairs: 1.2, well: .5, infirmary: 1.9, belltower: .9, barracks: 2.2 };
const BOX = { infirmary: [2.2, 3, 1.5], belltower: [.9, 7.4, .9], barracks: [2.75, 3.9, 1.55], pit: [.7, .1, .7], roundhall: [2.65, 5.4, 2.65], roundhouse: [1.35, 3.3, 1.35], cross: [.7, 3.4, .4], menhir: [.45, 2.3, .32], dolmen: [1.2, 1.75, .95], oldoak: [.9, 4.6, .9], elfhall: [3.6, 6, 2], elfhouse: [1.6, 4.4, 1.6], pavilion: [1.7, 4.6, 1.7], tall: [.9, 8, .9], hall: [3.4, 5, 1.8], cottage: [1.8, 3, 1.3], townhouse: [1.9, 4.4, 1.4], well: [.7, 2, .7], stairs: [2.8, WALL_H, .65], flag: [.25, 2.6, .25], home: [.45, 4, .45], brazier: [.4, 1.3, .4], campfire: [.6, .8, .6], pine: [.5, 3, .5], oak: [.6, 2.3, .6], rock: [.8, .7, .8], rubble: [1.3, .6, 1.3], snag: [.2, 1.6, .2], stakes: [.62, .95, .5] };
const boxOf = o => o.t === 'postern' ? [.72, 2.1, (o.on && byId.get(o.on) ? wallOf(byId.get(o.on)).half : .82) + .42] : o.g && o.t === 'stairs' ? [3.5, wallOf({ g: 1 }).top, .65] : BOX[o.t];
const find = (id, extra) => byId.get(id) || (extra && extra.find(o => o.id === id));
const cls = (o, ex) => FLOORS[o.t] ? o.t : o.t === 'ruin' ? o.c : o.on ? cls(find(o.on, ex), ex) : 'round';
const partH = (o, ex) => FLOORS[o.t] ? FLOOR_H[o.t] : o.t === 'battle' ? 1.1 : o.t === 'ruin' ? .9 : roofH(cls(o, ex), find(o.on, ex)?.t === 'battle');
/* A drawbridge (a bridge with lift: 1) hangs with its first end on the front of a gate, HINGE from the middle of it. up: is it up right now? */
const HINGE = 1.75, LEAF = [2.4, 6.5], gateOf = o => objs.find(g => g.t === 'gate' && Math.abs(Math.hypot(g.x - o.x, g.z - o.z) - HINGE) < .45), up = o => { if (!o.lift || !o.sh || o.br || o.op) return false; const g = gateOf(o); return !!g && !g.op; };
const footTop = (x, z, f) => { let y = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) y = Math.max(y, topAt(x + a * f * .8, z + b * f * .8)); return y; };
function footY(o, ex) {
  if (o._y !== undefined) return o._y;
  if (o.t === 'postern') return o._y = topAt(o.x, o.z);
  if (HANG[o.t]) { const k = find(o.on, ex), e = k && onWall(k, o.x, o.z), l = k && wallChunks(k); return o._y = k ? (l.find(c => e.u * e.L <= c.u1 + .01) || l.at(-1)).y : topAt(o.x, o.z); }   // the foot of the wall there
  const p = o.on && find(o.on, ex);
  if (p) return o._y = STACK[o.t] ? footY(p, ex) + partH(p, ex) : footY(p, ex) + (o.dy || 0);
  const g = o.lift && gateOf(o); if (g) return o._y = footY(g, ex);
  if (o.hi) { const s = hang(o); if (s) return o._y = Math.min(s.ya, s.yb); }
  if (DRAG[o.t]) return o._y = o.t === 'wall' ? wallChunks(o)[0].y : Math.max(topAt(o.x, o.z), topAt(o.x2, o.z2));
  const f = SIZE[o.t === 'ruin' ? o.c : o.t]?.[0] ?? FOOT[o.t];
  if (f) return o._y = footTop(o.x, o.z, f);
  const c = cellAt(o.x, o.z); return o._y = grid.wat[c] ? Math.max(heightAt(o.x, o.z), o.t === 'rock' ? 0 : waterY(grid.wat[c])) : heightAt(o.x, o.z);
}
function wallChunks(o) {
  const dx = o.x2 - o.x, dz = o.z2 - o.z, len = Math.hypot(dx, dz) || .01, n = Math.max(1, Math.round(len / 3)), e = o.g ? wallOf(o).half - .2 : .45, out = [];
  for (let i = 0; i < n; i++) {
    let y = 0; for (let k = 0; k <= 4; k++) for (const s of [-e, e]) { const u = (i + (k + .5) / 5) / n; y = Math.max(y, topAt(o.x + dx * u - dz / len * s, o.z + dz * u + dx / len * s)); }
    const last = out.at(-1); if (last && last.y === y) last.u1 = len * (i + 1) / n; else out.push({ u0: len * i / n, u1: len * (i + 1) / n, y });
  }
  return out;
}
/* A high bridge (hi: 1) goes from the middle of a tower, or of a wall, to another one: x z and x2 z2 are those middles. This is where it really starts and ends, how high, and what holds it;
   null if it has nothing to hang on. why: what is wrong, for the preview. */
const SPANS = { long: 12, steep: .42, door: [2.2, 2.2] };
function rests(o) {
  const L = dragLen(o), dx = (o.x2 - o.x) / L, dz = (o.z2 - o.z) / L; if (!(L > .5)) return { why: 'Drag to another tower or wall.' };
  const end = (x, z, dx, dz) => {
    const t = objs.find(q => !q.on && (q.t === 'round' || q.t === 'square' || q.t === 'keep') && Math.hypot(q.x - x, q.z - z) < .3);
    if (t) { const f = tops(t).floor, a = (t.r || 0) * TURN, c = Math.cos(a), s = Math.sin(a), h = SIZE[t.t]; return { id: t.id, tower: 1, lo: footY(t) + SPANS.door[0], hi: footY(f) + partH(f) - SPANS.door[1], trim: t.t === 'round' ? 2 : Math.min(h[0] / Math.abs(dx * c - dz * s), h[1] / Math.abs(dx * s + dz * c)) }; }
    for (const q of objs) if (q.t === 'wall') { const e = onWall(q, x, z); if (Math.hypot(e.x - x, e.z - z) > .3) continue; const S = wallOf(q), d = e.u * e.L, l = wallChunks(q), n = dx * e.nx + dz * e.nz, v = Math.abs(n), edge = n > 0 ? S.walk[1] : -S.walk[0]; return { id: q.id, n, u: d, along: dx * (q.x2 - q.x) / e.L + dz * (q.z2 - q.z) / e.L, y: (l.find(c => d <= c.u1 + .01) || l.at(-1)).y + S.top, trim: v > .01 ? edge / v : 99, face: v > .01 ? (S.half - edge) / v : 0 }; }
    return null;
  }, A = end(o.x, o.z, dx, dz), B = end(o.x2, o.z2, -dx, -dz); if (!A || !B || A.id === B.id) return { why: 'A high bridge goes from a tower to a wall, or to another tower.' };
  if (!A.tower && !B.tower) return { why: 'One end has to be a tower.' }; if ((A.tower && A.hi < A.lo) || (B.tower && B.hi < B.lo)) return { why: 'This tower is too low for a bridge. Put another floor on it.' };
  if ((A.n && Math.abs(A.n) < .55) || (B.n && Math.abs(B.n) < .55)) return { why: 'Too slanted. Point at the wall right across from the tower.' };
  const want = A.y ?? B.y ?? Math.min(A.hi, B.hi), y = e => e.y ?? Math.min(e.hi, Math.max(e.lo, want)), t0 = A.trim, t1 = L - B.trim, len = t1 - t0, ya = y(A), yb = y(B), P = t => [o.x + dx * t, o.z + dz * t], [x, z] = P(t0), [x2, z2] = P(t1);
  return { A, B, x, z, x2, z2, ya, yb, len, t0, t1, a: dragAng(o), why: len < 1.5 ? 'These two stand too close together for a bridge.' : len > SPANS.long ? `Too far. A high bridge is ${SPANS.long} squares long at most.` : Math.abs(yb - ya) > len * SPANS.steep ? 'One end is much higher than the other. Put another floor on the tower.' : '' };
}
function hang(o) { if (o._s === undefined) { const s = rests(o); o._s = s.A && s.len > .5 ? s : null; } return o._s; }
/* Where high bridges come over the parapet of this wall: [from, to] along it. */
const landings = o => objs.flatMap(q => { const s = q.hi && hang(q); return s ? [s.A, s.B].filter(e => e.id === o.id && e.n > 0).map(e => { const S = wallOf(o), u = e.u + e.along / e.n * S.half, w = .95 / e.n; return [u - w, u + w, e.y]; }) : []; });
const dragLen = o => Math.hypot(o.x2 - o.x, o.z2 - o.z), dragAng = o => Math.atan2(-(o.z2 - o.z), o.x2 - o.x);
/* The same for what takes the place of the parapet: galleries and corner turrets. */
function openings(o) {
  const S = wallOf(o), L = dragLen(o), c = wallChunks(o), top = d => (c.find(c => d <= c.u1 + .01) || c.at(-1)).y + S.top, l = [];
  for (const q of objs) {
    if (q.t === 'gallery' && q.on === o.id) { const d = onWall(o, q.x, q.z).u * L; l.push([d - q.l / 2 - .02, d + q.l / 2 + .02, top(d)]); }
    else if (q.t === 'turret') { const k = byId.get(q.on), e = onWall(o, q.x, q.z), X = q.x - e.x, Z = q.z - e.z, d = e.u * L, w = TURRET.r - .15; if (k && Math.hypot(X, Z) < S.half + .6 && X * e.nx + Z * e.nz > 0 && Math.abs(top(d) - footY(q) - wallOf(k).top) < .3) l.push([d - w, d + w, top(d)]); }
  }
  l.sort((a, b) => a[0] - b[0]); return l.reduce((r, q) => { const p = r.at(-1); if (p && p[2] === q[2] && q[0] < p[1] + .05) p[1] = Math.max(p[1], q[1]); else r.push([...q]); return r; }, []);
}
/* The room a part on a wall takes, for picking and for damage. */
function hungBox(o) {
  const k = byId.get(o.on); if (!k) return null; const S = wallOf(k), y = footY(o), a = o.r * TURN, at = v => ({ x: o.x + Math.sin(a) * v, z: o.z + Math.cos(a) * v, a }); if (o.t === 'turret') return { x: o.x, z: o.z, cyl: TURRET.r, y0: y + S.top - 1.6, y1: y + S.top + .05 };
  if (o.t === 'talus') { const { out, h } = talusOf(S); return { ...at(S.half + out / 2), h: [o.l / 2, out / 2], y0: y - 6, y1: y + h * .7 }; } const { lo, hi, head } = galleryOf(S); return { ...at((lo + hi) / 2), h: [o.l / 2, (hi - lo) / 2], y0: y + S.top - .35, y1: y + S.top + head - .1 };
}
/* Which of them are on the outer side of wall o, at d along it. */
function fit(o, d) {
  const r = {}, L = dragLen(o), x = o.x + (o.x2 - o.x) * d / L, z = o.z + (o.z2 - o.z) * d / L; for (const q of objs) if (HANG[q.t]) { if (q.t === 'turret' ? Math.hypot(q.x - x, q.z - z) < Math.hypot(1.5, wallOf(o).half + TURRET.off) : q.on === o.id && Math.abs(onWall(o, q.x, q.z).u * L - d) < q.l / 2 + .25) r[q.t] = q; } return r;
}
/* Which ends of a tall wall stop at a gate: it is lower than the wall, so no round end may stick out over it. */
const gated = o => o.g ? [[o.x, o.z], [o.x2, o.z2]].map(([x, z]) => objs.some(k => k.t === 'gate' && Math.hypot(k.x - x, k.z - z) < 2.1)) : [];
const dragM = o => M((o.x + o.x2) / 2, 0, (o.z + o.z2) / 2, dragAng(o));
function dragGeo(o) {
  reseed(o.id); const len = dragLen(o);
  return capture(() => {
    if (o.t === 'wall') return buildWall(len, wallChunks(o), o.m, [o.e0, o.e1], o.g, gated(o));
    if (o.hi) { const s = hang(o), q = e => e.tower ? 0 : .35; return s && buildHigh(s.t0 - q(s.A) - len / 2, s.t1 + q(s.B) - len / 2, s.ya, s.yb, [s.A, s.B].map(e => ({ tower: e.tower, face: e.tower ? 0 : e.face + .35 })), o.m); }
    let low = 99; for (let i = 0; i <= 10; i++) { const x = o.x + (o.x2 - o.x) * i / 10, z = o.z + (o.z2 - o.z) * i / 10; low = Math.min(low, grid.lev[cellAt(x, z)]); }
    buildBridge(len, topAt(o.x, o.z), topAt(o.x2, o.z2), low, o.m);
  });
}
/* One of a drawbridge's two chains (k: -1 or 1), seen from the hinge. th: how far the bridge is turned up. cut: it is broken and hangs down. */
function chainM(len, th, k, cut) { const a = [-.04, 4], b = cut ? [-.04, 3] : [Math.cos(th) * len * .8 - Math.sin(th) * .2, Math.sin(th) * len * .8 + Math.cos(th) * .2], x = b[0] - a[0], y = b[1] - a[1]; return M(a[0], a[1], k * 1.02, 0, 0, Math.atan2(y, x)).multiply(new THREE.Matrix4().makeScale(Math.max(.05, Math.hypot(x, y) / 4), 1, 1)); }
/* Puts a drawbridge where it is right now: d.u 0 is down, 1 is up. */
function pose(d, o) {
  const len = dragLen(o), g = gateOf(o), y0 = footY(o) + .02, base = M(o.x, y0, o.z, dragAng(o)), low = Math.atan2(topAt(o.x2, o.z2) + .08 - y0, len), th = low + (1.44 - low) * ss(0, 1, d.u), m = base.clone().multiply(M(0, 0, 0, 0, 0, th));
  d.list.forEach((q, i) => { const k = i - d.planks; q.matrixAutoUpdate = false; if (k >= 0) q.visible = !!g; q.matrix.copy(k < 0 ? m : base.clone().multiply(chainM(len, th, k ? 1 : -1, o.br))); q.matrixWorldNeedsUpdate = true; });
}
/* Drawbridges on their way up or down. One with broken chains falls. */
function liftBridges(dt) {
  for (const [id, d] of dragMeshes) if (d.planks) {
    const o = byId.get(id), to = o && up(o) ? 1 : 0; if (!o || d.u === to || !dt) continue; if (to) { d.v = 0; d.u = Math.min(1, d.u + dt / 1.8); } else { d.v += dt * (o.br ? 3.6 : 1.4); d.u = Math.max(0, d.u - d.v * dt); if (!d.u) { d.v = 0; if (o.br) { wreck.jolt(.05); wreck.fx.dust(o.x2, topAt(o.x2, o.z2), o.z2, 1.1, 8); } } }
    pose(d, o); dirty = shadowDirty = true;
  }
}
const cache = new Map();
const variant = (o, ex) => { const p = o.on && find(o.on, ex); if (o.t === 'postern') return `postern|${p?.m || 0}|${(o.br ? 2 : o.op ? 1 : (o.dr || 0) >= POSTERN.hp / 2 ? 3 : 0) + (p?.g ? 4 : 0)}`; if (HANG[o.t]) return `${o.t}|${p?.m || 0}|${o.t === 'turret' ? p?.g || 0 : Math.round((o.l || 2.4) * 20) * 5 + (p?.g ? 1000 : 0)}`; return [o.t, o.m || 0, FLOORS[o.t] ? (p ? 0 : 1) : o.t === 'ruin' ? o.c + (p ? '' : '+') : o.t === 'battle' ? cls(o, ex) : o.t === 'roof' ? cls(o, ex) + (p?.t === 'battle' ? '+' : '') : o.w || o.g || 0].join('|'); };
function variantGeo(key) {
  if (!cache.has(key)) { const [t, m, q] = key.split('|'); reseed(cache.size + 50); cache.set(key, capture(() => t === 'door' ? door(+m, +q) : FLOORS[t] ? floor(t, +m, +q) : t === 'ruin' ? ruin(q.replace('+', ''), +m, q.endsWith('+')) : t === 'battle' ? battlements(q, +m) : t === 'roof' ? roof(q.replace('+', ''), +m, q.endsWith('+')) : BUILD[t](+m, +q))); }
  return cache.get(key);
}
const partM = (o, ex) => { const m = M(o.x, footY(o, ex), o.z, o.r * TURN, 0, 0, o.s || 1); if (o.t !== 'pit') return m; const d = .6, X = inside(o.x - d, o.z) && inside(o.x + d, o.z) ? (topAt(o.x + d, o.z) - topAt(o.x - d, o.z)) / 2 / d : 0, Z = inside(o.x, o.z - d) && inside(o.x, o.z + d) ? (topAt(o.x, o.z + d) - topAt(o.x, o.z - d)) / 2 / d : 0; /* it lies along the slope */ const e = m.elements; for (const i of [0, 4, 8]) e[i + 1] += e[i] * X + e[i + 2] * Z; return m; };

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const canvas = renderer.domElement; canvas.className = 'view'; canvas.tabIndex = -1; document.body.prepend(canvas);
const scene = new THREE.Scene(); scene.add(land, edge, water, reeds);
const shadow = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
{
  const t = woodT.map.clone(), tb = woodT.bumpMap.clone(); t.repeat.set(5, 5); tb.repeat.set(5, 5); t.needsUpdate = tb.needsUpdate = true;
  const table = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, bumpMap: tb, bumpScale: 1.5, color: 0x8d7f70, roughness: .6 })); table.position.y = -3.4; table.receiveShadow = true; scene.add(table);
  const rim = new THREE.MeshStandardMaterial({ color: 0x33221a, roughness: .38 });
  for (const [w, d, x, z] of [[2 * HX + 2.4, 1.2, 0, HZ + .62], [2 * HX + 2.4, 1.2, 0, -HZ - .62], [1.2, 2 * HZ, HX + .62, 0], [1.2, 2 * HZ, -HX - .62, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.9, d), rim); m.position.set(x, -2.45, z); shadow(m); }
  const lathe = (pts, c, r, x, z, o = {}) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 36), new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o })); m.position.set(x, -3.4, z); return shadow(m); };
  [[0xa5342a, HX + 11, 24], [0x34588c, HX + 16, 17], [0xc9a24a, HX + 9.5, 13]].forEach(([c, x, z]) => { lathe([[0, 0], [2.3, 0], [2.4, .3], [2.4, 4], [0, 4]], c, .25, x, z); lathe([[2.55, 3.9], [2.55, 5.6], [2.3, 5.8], [0, 5.8]], 0xe9e4da, .5, x, z); });
  const br = new THREE.Group(), pc = (rt, rb, h, y, c, ro) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 16), new THREE.MeshStandardMaterial({ color: c, roughness: ro })); m.position.y = y; m.castShadow = true; br.add(m); };
  pc(.3, .5, 13, 0, 0x7d2a22, .3); pc(.5, .36, 3, 8, 0xc7c3ba, .3); pc(.08, .5, 2.2, 10.6, 0x4a3324, .9); br.position.set(18, -2.9, HZ + 10); br.rotation.set(0, .28, Math.PI / 2); scene.add(br);
}


const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 3; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05;
const FAR = HX / 36; Object.assign(sun.shadow.camera, { left: -58 * FAR, right: 58 * FAR, top: 52 * FAR, bottom: -52 * FAR, near: 10, far: 190 * FAR }); scene.add(sun, sun.target);
const sky = new THREE.HemisphereLight(0xffffff, 0x6b5138, .5); scene.add(sky);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
const camera = new THREE.PerspectiveCamera(28, 1, .5, 500), controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: .1, minDistance: 4, maxDistance: 135 * HX / 36, maxPolarAngle: 1.52 });
let dirty = true, shadowDirty = true, lastShadow = 0, tween = null;
controls.addEventListener('change', () => dirty = true); controls.addEventListener('start', () => { tween = null; });

// soft halo around each flame
const haloG = new THREE.BufferGeometry(), haloMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 }, px: { value: 1 }, glowT: glowU.glowT },
  vertexShader: 'attribute float size; uniform float px,glowT; varying float f; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); f=1.+.12*sin(glowT*9.+position.x*3.)+.08*sin(glowT*15.3+position.z*5.); gl_Position=projectionMatrix*m; gl_PointSize=size*f*px/-m.z; }',
  fragmentShader: 'uniform float k; varying float f; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-d),2.6); gl_FragColor=vec4(vec3(1.,.46,.13)*a*k*f,1.); }' });
const halo = new THREE.Points(haloG, haloMat); halo.frustumCulled = false; scene.add(halo);

function setLight(e) {
  evening = e; $('evening').setAttribute('aria-pressed', e);
  sun.color.set(e ? 0xff9e5e : 0xfff0d8); sun.intensity = e ? 1.35 : 3.1; sun.position.set(...(e ? [-78, 27, 30] : [-42, 66, 44])).multiplyScalar(FAR);
  sky.color.set(e ? 0x6a7fb0 : 0xdfe9f5); sky.intensity = e ? .5 : .7; scene.environmentIntensity = e ? .12 : .32;
  scene.background = new THREE.Color(e ? 0x17141c : 0x3b3028); mats.glow.emissiveIntensity = e ? 2.6 : 0; mats.flame.color.setScalar(e ? 2 : 1.5);
  glowU.glowK.value = e ? 2.9 : .35; haloMat.uniforms.k.value = e ? .62 : .12; renderer.toneMappingExposure = e ? 1.15 : 1; shadowDirty = dirty = true;
}

// ---------- drawing the parts: copies of a few shapes, plus one merged mesh set for walls and bridges ----------
const inst = new Map(), dragMeshes = new Map(), tint = new THREE.Color();
let lights = 0;
function redraw(solid = true) {
  for (const o of objs) { delete o._y; delete o._s; } if (objs.some(o => o.hi && !hang(o))) { objs = objs.filter(o => !o.hi || hang(o)); index(); }
  const groups = new Map(), torches = wreck.lights();
  for (const o of objs) {
    if (DRAG[o.t]) continue;
    const k = variant(o); (groups.get(k) || groups.set(k, []).get(k)).push(o);
    const L = LIGHT[o.t]; if (L) { const y = footY(o) + (o.w ? L.wy : L.y), a = o.r * TURN, d = o.w ? L.wz : 0; torches.push({ x: o.x + Math.sin(a) * d, y, z: o.z + Math.cos(a) * d, r: L.r, p: L.p }); }
  }
  // craters are extra copies stuck on the parts they damaged
  for (const o of objs) if (o.sc) { const y = footY(o), l = groups.get('crater|0|0') || groups.set('crater|0|0', []).get('crater|0|0'); for (const [x, z, dy, a, k] of o.sc) l.push({ mx: M(x, y + dy, z, a, 0, 0, k), ch: o.ch }); }
  for (const o of objs) if (o.t === 'gate' && o.sh && !o.br && !o.op) { const k = `door|${o.m || 0}|${(o.dr || 0) >= 450 * (o.m === 1 ? .6 : 1) ? 1 : 0}`; (groups.get(k) || groups.set(k, []).get(k)).push({ mx: partM(o), ch: o.ch }); }
  for (const [k, m] of inst) if (!groups.has(k.split('/')[0])) m.count = 0;
  for (const [k, list] of groups) {
    const geos = variantGeo(k);
    for (const mat in geos) {
      const key = k + '/' + mat; let m = inst.get(key);
      if (!m || m.instanceMatrix.count < list.length) { if (m) { scene.remove(m); m.dispose(); } m = new THREE.InstancedMesh(geos[mat], mats[mat], Math.max(8, list.length * 2)); m.frustumCulled = false; shadow(m, mat !== 'flame'); inst.set(key, m); }
      m.count = list.length;
      list.forEach((o, i) => { m.setMatrixAt(i, o.mx || partM(o)); if (TREE[o.t]) tint.setHSL(o.t === 'pine' ? .25 : .15, o.t === 'tall' || o.t === 'oldoak' ? .06 : .12, .74 + .24 * hash(o.id, 5)); else tint.setRGB(1, 1, 1); m.setColorAt(i, tint.multiplyScalar(1 - .85 * (o.ch || 0))); });
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
  }
  const seen = new Set();
  for (const o of objs) if (DRAG[o.t]) {
    seen.add(o.id); if (o.lift) {
      let d = dragMeshes.get(o.id); const sig = 'lift|' + dragLen(o).toFixed(2); if (d?.sig !== sig) { if (d) dropDrag(d); reseed(o.id); const list = [], add = geo => { for (const k in geo) { const m = shadow(new THREE.Mesh(geo[k], mats[k])); list.push(m); } }; add(capture(() => buildLeaf(dragLen(o)))); const planks = list.length; add(capture(buildChain)); add(capture(buildChain)); d = { sig, list, planks, ch: 0, u: up(o) ? 1 : 0, v: 0 }; dragMeshes.set(o.id, d); }
      pose(d, o); char(d, o.ch || 0); continue;
    }
    const cuts = o.t === 'wall' ? [...landings(o), ...openings(o)] : [], sp = o.hi ? hang(o) : null, sig = [o.x, o.z, o.x2, o.z2, o.m || 0, o.g || 0, ...gated(o), o.e0 || 0, o.e1 || 0, ...cuts.flat().map(v => v.toFixed(2)), sp ? [sp.t0, sp.t1, sp.ya, sp.yb].map(v => v.toFixed(2)).join() : o.t === 'wall' ? wallChunks(o).map(c => c.y).join() : [topAt(o.x, o.z), topAt(o.x2, o.z2), grid.lev[cellAt((o.x + o.x2) / 2, (o.z + o.z2) / 2)]].join()].join('|'), old = dragMeshes.get(o.id);
    if (old?.sig === sig) { char(old, o.ch || 0); continue; } if (old) dropDrag(old);
    const g = dragGeo(o), mx = dragM(o), list = []; for (const [a, b, y] of cuts) for (const k in g) g[k] = notch(g[k], a - dragLen(o) / 2, b - dragLen(o) / 2, y + .03, wallOf(o).walk[1] - .05); for (const k in g) { const m = shadow(new THREE.Mesh(g[k], mats[k])); m.applyMatrix4(mx); list.push(m); } const fresh = { sig, list, ch: 0 }; dragMeshes.set(o.id, fresh); char(fresh, o.ch || 0);
  }
  for (const [id, d] of dragMeshes) if (!seen.has(id)) { dropDrag(d); dragMeshes.delete(id); }
  bakeGlow(torches); lights = torches.length;
  haloG.setAttribute('position', new THREE.Float32BufferAttribute(torches.flatMap(t => [t.x, t.y, t.z]), 3)); haloG.setAttribute('size', new THREE.Float32BufferAttribute(torches.map(t => t.r * .42), 1));
  proxies = null; if (solid) { shadowDirty = true; army.mapChanged(); } army.war.annex.hang(); dirty = true;
}
/* Darkens a burning timber wall or bridge. */
function char(d, ch) { if (d.ch === ch) return; d.ch = ch; for (const m of d.list) { const a = m.geometry.attributes.color; m.base ??= a.array.slice(); for (let i = 0; i < a.array.length; i++) a.array[i] = m.base[i] * (1 - .85 * ch); a.needsUpdate = true; } }
const dropDrag = d => d.list.forEach(m => { scene.remove(m); m.geometry.dispose(); });
const index = () => { byId = new Map(objs.map(o => [o.id, o])); proxies = null; };

// ---------- picking: simple boxes and cylinders stand in for the parts ----------
let proxies = null;
function shapes() {
  if (proxies) return proxies; proxies = []; seats.clear();
  for (const o of objs) {
    const y = footY(o), a = (o.r || 0) * TURN;
    if (o.t === 'wall') { const len = dragLen(o), an = dragAng(o), S = wallOf(o); for (const c of wallChunks(o)) { const u = (c.u0 + c.u1) / 2 / len; proxies.push({ o, x: o.x + (o.x2 - o.x) * u, z: o.z + (o.z2 - o.z) * u, a: an, h: [(c.u1 - c.u0) / 2, S.half], y0: c.y - 6, y1: c.y + S.crest }); } }
    else if (o.t === 'bridge' && up(o)) { const a = dragAng(o); proxies.push({ o, x: o.x + Math.cos(a) * .35, z: o.z - Math.sin(a) * .35, a, h: [.3, 1.2], y0: y, y1: y + dragLen(o) }); }
    else if (o.hi) { const s = hang(o), n = s ? Math.ceil(s.len / 1.5) : 0; for (let i = 0; i < n; i++) { const u = (i + .5) / n, h = s.ya + (s.yb - s.ya) * u; proxies.push({ o, x: s.x + (s.x2 - s.x) * u, z: s.z + (s.z2 - s.z) * u, a: s.a, h: [s.len / n / 2 + .01, .85], y0: h - .25, y1: h + .08 }); } }
    else if (o.t === 'bridge') proxies.push({ o, x: (o.x + o.x2) / 2, z: (o.z + o.z2) / 2, a: dragAng(o), h: [dragLen(o) / 2, 1.3], y0: y - 1, y1: y + .7 });
    else if (STACK[o.t]) { const c = cls(o), h = partH(o), k = o.t === 'roof' ? .6 : 1; c === 'round' ? proxies.push({ o, x: o.x, z: o.z, cyl: 2 * k, y0: y, y1: y + h }) : proxies.push({ o, x: o.x, z: o.z, a, h: SIZE[c].map(v => v * k), y0: y, y1: y + h }); }
    else if (HANG[o.t]) { const b = hungBox(o); if (b) proxies.push({ o, ...b }); }
    else { const b = boxOf(o) || (o.w ? [.3, .6, .3] : [.25, 2, .25]), s = o.s || 1; proxies.push({ o, x: o.x, z: o.z, a, h: [b[0] * s, b[2] * s], y0: y - (o.w ? .6 : 0) - (o.t === 'banner' ? .6 : 0), y1: y + b[1] * s }); }
  }
  return proxies;
}
/* The windows and doorways of one part, on the map: where a man stands (x y z, dy above the foot of the part), which way he looks (a),
   no: something is in front of it, mark: the building needs a window drawn there. */
const seats = new Map(), SOLID = o => o.t === 'wall' || STACK[o.t] || HOUSES[o.t] || o.t === 'stairs';
function posts(o) {
  const all = shapes(); let l = seats.get(o.id); if (l) return l; const raw = postsOf(o.t, o.m, !o.on); if (!raw.length) { seats.set(o.id, l = []); return l; }
  const y0 = footY(o), a = (o.r || 0) * TURN, c = Math.cos(a), s = Math.sin(a), r = rootOf(o), near = all.filter(p => SOLID(p.o) && Math.hypot(p.x - o.x, p.z - o.z) < 5 + Math.max(p.cyl || 0, p.h?.[0] || 0) && (p.o.t === 'wall' || rootOf(p.o) !== r));
  l = raw.map(([x, y, z, q, mark]) => {
    const X = o.x + x * c + z * s, Z = o.z - x * s + z * c, b = q + a, ox = X + Math.sin(b) * .5, oz = Z + Math.cos(b) * .5, Y = y0 + y;
    const hits = (px, pz) => near.some(p => { if (Y + .8 < p.y0 || Y + .5 > p.y1) return false; const dx = px - p.x, dz = pz - p.z; if (p.cyl) return Math.hypot(dx, dz) < p.cyl; const C = Math.cos(p.a), S = Math.sin(p.a); return Math.abs(dx * C - dz * S) < p.h[0] + .1 && Math.abs(dx * S + dz * C) < p.h[1] + .1; });
    const no = !inside(ox, oz) || topAt(ox, oz) > Y + .45 || hits(ox, oz) || [-.45, .45].some(k => hits(X + Math.cos(b) * k + Math.sin(b) * .1, Z - Math.sin(b) * k + Math.cos(b) * .1));
    return { x: X, y: Y, z: Z, a: b, dy: y, mark, no };
  }); seats.set(o.id, l); return l;
}
function hitShape(p, o, d) {
  const x = o.x - p.x, z = o.z - p.z; let t0 = 0, t1 = 1e9, n = null;
  const slab = (s, v, lo, hi, nn) => { if (Math.abs(v) < 1e-9) { if (s < lo || s > hi) t1 = -1; return; } let a = (lo - s) / v, b = (hi - s) / v, q = -1; if (a > b) { [a, b] = [b, a]; q = 1; } if (a > t0) { t0 = a; n = nn.map(k => k * q); } t1 = Math.min(t1, b); };
  slab(o.y, d.y, p.y0, p.y1, [0, 1, 0]);
  if (p.cyl) {
    const A = d.x * d.x + d.z * d.z, B = x * d.x + z * d.z, D = B * B - A * (x * x + z * z - p.cyl * p.cyl); if (D < 0) return null;
    const a = (-B - Math.sqrt(D)) / A; if (a > t0) { t0 = a; n = [(x + d.x * a) / p.cyl, 0, (z + d.z * a) / p.cyl]; } t1 = Math.min(t1, (-B + Math.sqrt(D)) / A);
  } else {
    const c = Math.cos(p.a), s = Math.sin(p.a);
    slab(x * c - z * s, d.x * c - d.z * s, -p.h[0], p.h[0], [c, 0, -s]); slab(x * s + z * c, d.x * s + d.z * c, -p.h[1], p.h[1], [s, 0, c]);
  }
  return t1 >= t0 && t0 > 0 && n ? { t: t0, n } : null;
}
const caster = new THREE.Raycaster(), ptr = new THREE.Vector2();
function pick(ev, only) { ptr.set(ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2); caster.setFromCamera(ptr, camera); return cast(caster.ray.origin, caster.ray.direction, only); }
/* soft: for the man you play, who shoots in under the roof of a gallery where it is open. */
const openAt = (p, h, o, d) => p.o.t === 'gallery' && !h.n[1] && h.n[0] * Math.sin(p.a) + h.n[2] * Math.cos(p.a) < .5 && o.y + d.y * h.t < p.y1 - .45;
function cast(o, d, only, soft) {
  const g = rayLand(o, d); let best = g ? { ...g, n: [0, 1, 0] } : null;
  for (const p of shapes()) { if (only && !only(p.o)) continue; const h = hitShape(p, o, d); if (h && (!best || h.t < best.t) && !(soft && openAt(p, h, o, d))) best = { t: h.t, n: h.n, o: p.o, p, x: o.x + d.x * h.t, y: o.y + d.y * h.t, z: o.z + d.z * h.t }; }
  return best;
}

/* What an arrow meets on its next bit of way, len long: { t how far, o the part }, or null. only: which parts count. It flies through a gateway that is open, and into a gallery from the back or the ends. */
function trace(o, d, len, only) {
  let best = null; for (const p of shapes()) { const r = (p.cyl || Math.hypot(p.h[0], p.h[1])) + len; if (Math.abs(p.x - o.x) > r || Math.abs(p.z - o.z) > r || o.y > p.y1 + len || o.y < p.y0 - len || (only && !only(p.o))) continue; const h = hitShape(p, o, d); if (!h || h.t > len || (best && h.t >= best.t) || openAt(p, h, o, d)) continue; if (p.o.t === 'gate' && !(p.o.sh && !p.o.br && !p.o.op)) { const x = o.x + d.x * h.t - p.x, z = o.z + d.z * h.t - p.z; if (Math.abs(x * Math.cos(p.a) - z * Math.sin(p.a)) < .95 && o.y + d.y * h.t < p.y0 + 2.6) continue; } best = { t: h.t, o: p.o }; } return best;
}

// ---------- undo and saving ----------
const undo = [], redo = [];
const snap = () => ({ g: Object.fromEntries(Object.entries(grid).map(([k, v]) => [k, v.slice()])), o: JSON.stringify(objs, clean), k: JSON.stringify(marks), n: nextId, w: whole, m: army.save(), f: fort });
/* Fortress mode: the enemy's style, how big the first wave is, which wave is next, the last one that was beaten, and who fell in it (as saved soldiers). */
const newFort = () => ({ style: 0, level: 0, n: 1, best: 0, seed: 1 + Math.floor(Math.random() * 1e6), gone: [] });
let fort = newFort(), wave = null;
const clean = (k, v) => k[0] === '_' ? undefined : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;
function restore(s) { wreck.stop(); for (const k in grid) grid[k].set(s.g[k]); objs = JSON.parse(s.o); marks = JSON.parse(s.k); bakeSoot(marks); nextId = s.n; index(); updateLand(); redraw(); army.load(s.m); setWhole(s.w || null); if (s.f) fort = { ...s.f, best: s.f.seed === fort.seed ? Math.max(s.f.best, fort.best) : s.f.best }; }
/* `whole` is the map as it was before the first damage, for the Rebuild button. Building anything keeps the ruins. */
let whole = null;
const setWhole = v => { whole = v; const b = $('rebuild'); if (b) b.disabled = !v; };
/* what: 'damage' starts or keeps the Rebuild copy, 'troops' leaves it alone, anything else drops it. */
function record(before, what) {
  if (what !== 'troops') setWhole(what === 'damage' ? whole || before : null); undo.push(before); if (undo.length > 120) undo.shift(); redo.length = 0; changed(); }
function step(from, to) { if (!from.length || stroke || fought) return; to.push(snap()); restore(from.pop()); clearGhost(); changed(); say(tipOf(tool)); countTroops(); }
let saveTimer = 0;
function changed() { if (fought) return; $('undo').disabled = !undo.length; $('redo').disabled = !redo.length; clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); if (tab === 'Fortress') scoutSoon(); }
const b64 = a => { let s = ''; for (const v of a) s += String.fromCharCode(v); return btoa(s); }, un64 = (s, a) => { const b = atob(s); if (b.length !== a.length) throw new Error('size'); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); };
const packGrid = g => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, b64(v)]));
/* `whole` goes along, so a wrecked castle can still be rebuilt after the page was closed. */
const pack = () => ({ v: 1, rows: 2 /* walls are wide enough for two rows */, name: cur.name, evening, fort, grid: packGrid(grid), marks, ...stats.saved(), ...(army.war.stay && { stay: 1 }), ...(army.war.length !== 1 && { length: army.war.length }), ...(army.war.plans.some(p => p !== 1) && { plans: [...army.war.plans] }), men: army.save(), objs: JSON.parse(JSON.stringify(objs, clean)), ...(whole && { whole: { grid: packGrid(whole.g), marks: JSON.parse(whole.k), objs: JSON.parse(whole.o) } }) });
const KNOWN = new Set([...Object.keys(STACK), ...Object.keys(DRAG), ...Object.keys(BUILD)].filter(t => !['crater', 'chunk', 'plank', 'puff', 'lick'].includes(t)));
/* Ordinary walls used to be narrower, with room for one row of men. In a map from then, torches and stairs move out with the face of the wall and men step up to its edge. */
function twoRows(list, men, only) {
  for (const k of Array.isArray(list) ? list : []) if (k.t === 'wall' && !k.g && Number.isFinite(k.x + k.z + k.x2 + k.z2)) {
    const B = wallOf(k), was = .62, lane = k.m === 1 ? -.3 : -.16, side = (x, z) => { const e = onWall(k, x, z); return { e, d: (x - e.x) * e.nx + (z - e.z) * e.nz, to: v => [e.x + e.nx * v, e.z + e.nz * v] }; };
    if (!only) for (const q of list) { if (q.t === 'postern' || !Number.isFinite(q.x + q.z)) continue; const s = side(q.x, q.z), v = Math.abs(s.d), off = Math.hypot(q.x - s.e.x, q.z - s.e.z); if (q.on === k.id ? v > .5 : q.t === 'stairs' && !q.on && !q.g && off < 1.5 && Math.abs(v - was - .65) < .1 && s.e.u > 0 && s.e.u < 1) [q.x, q.z] = s.to(Math.sign(s.d) * (v + B.half - was)); }
    for (const r of Array.isArray(men) ? men : []) { if (!Array.isArray(r) || (r[1] >= 10 && r[1] < 20) || r[6]) continue; const s = side(r[2], r[4]); if (s.e.u > 0 && s.e.u < 1 && Math.hypot(r[2] - s.e.x, r[4] - s.e.z) < 1 && Math.abs(s.d - lane) < .12) [r[2], r[4]] = s.to(B.lanes[0]); }
  }
}
/* Reads a saved map into the same shape as snap(). Throws on a bad file, before anything is changed. */
function read(d) {
  const g = {}; for (const k in grid) { const top = k === 'surf' ? SURF.length - 1 : k === 'ford' ? 1 : MAXL; g[k] = new Uint8Array(NX * NZ); un64(d.grid[k], g[k]); for (let i = 0; i < g[k].length; i++) g[k][i] = Math.min(g[k][i], top); }
  if (!d.rows) { twoRows(d.objs, d.men); twoRows(d.objs, d.fort?.gone, true); } const list = d.objs.filter(o => KNOWN.has(o.t) && (o.t !== 'ruin' || SIZE[o.c]) && Number.isFinite(o.x) && Number.isFinite(o.z) && (!DRAG[o.t] || (Number.isFinite(o.x2) && Number.isFinite(o.z2)))), ids = new Set(list.map(o => o.id)), walls = new Set(list.filter(o => o.t === 'wall').map(o => o.id)), ok = list.filter(o => HANG[o.t] ? walls.has(o.on) : !o.on || ids.has(o.on)); for (const o of ok) if (HANG[o.t] && o.t !== 'turret' && !(o.l > .5 && o.l < 6)) o.l = 2.4;
  const m = (Array.isArray(d.marks) ? d.marks : []).filter(m => Array.isArray(m) && m.length === 5 && m.every(Number.isFinite)).slice(-400);
  return { g, o: JSON.stringify(ok, clean), k: JSON.stringify(m), n: Math.max(0, ...ok.map(o => o.id)) + 1, w: null, m: army.clean(d.men), f: cleanFort(d.fort) };
}
function cleanFort(f) { const o = newFort(), q = (v, a, b, e) => Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : e; return !f || typeof f !== 'object' ? o : { style: q(f.style, 0, 2, 0), level: q(f.level, 0, 2, 0), n: q(f.n, 1, 999, 1), best: q(f.best, 0, 999, 0), seed: q(f.seed, 1, 1e9, o.seed), gone: army.clean(f.gone) }; }
function unpack(d) { const s = read(d); if (d.whole) s.w = read({ rows: d.rows, ...d.whole }); rules(d); restore(s); setLight(!!d.evening); }
/* The changed unit numbers of a map, and whether its defenders line up. */
/* What a plan means, for whoever attacks and for whoever holds the castle. */
const PLANS = ['Careful. Attacking: shoot first, storm later. Defending: as soon as they are outnumbered, into the keep (or to the heart of the castle if there is none).', 'Normal. Attacking: march up behind the ram. Defending: a half circle behind the broken gate, and into the keep when the yard is nearly lost.', 'All-out. Attacking: everyone at once. Defending: charge them in the gateway, no lookouts on quiet walls, and nobody hides in the keep.'];
const rules = d => { stats.load(d.tune); army.war.stay = !!d.stay; army.war.length = [0, 1, 2].includes(d.length) ? d.length : 1; for (const s of [0, 1]) army.war.plans[s] = [0, 1, 2].includes(d.plans?.[s]) ? d.plans[s] : 1; };
let maps = [], cur = null;
const KEY = 'castle.maps', mapKey = id => 'castle.map.' + id;
function save() {
  clearTimeout(saveTimer); saveTimer = 0; if (!cur || fought) return;
  try { cur.t = Date.now(); localStorage.setItem(mapKey(cur.id), JSON.stringify(pack())); localStorage.setItem(KEY, JSON.stringify({ cur: cur.id, list: maps })); }
  catch { say('This browser is out of space, so the last change is not saved. Use Map, then Save file.', true); }
}
addEventListener('pagehide', () => { if (saveTimer) save(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) save(); });
const WHOLE = [[46 * HX / 36, 47 * HX / 36, 92 * HX / 36], [0, 5, 1]];   // the camera for "Whole table"
/* A new line in the list of maps. s: the size of its table, as a number in SIZES (left out for the standard one). */
function entry(name, s) { const have = new Set(maps.map(m => m.name)); let n = name, i = 2; while (have.has(n)) n = name + ' ' + i++; const m = { id: Date.now().toString(36) + maps.length, name: n, t: Date.now(), ...(s && { s }) }; maps.unshift(m); return m; }
function addMap(name, fill) { if (saveTimer) save(); cur = entry(name, BIG); fill(); fresh(); save(); }
/* The page is laid out for one table size, so a map of another size opens by loading the page again. */
function reopen(id) { clearTimeout(saveTimer); saveTimer = 0; localStorage.setItem(KEY, JSON.stringify({ cur: id, list: maps })); location.reload(); }
const sizeOf = d => SIZES.findIndex(q => 4 * q[1] * q[2] === atob(d.grid.lev).length);
/* The same map on the next larger table: new land carries on from the old edges, everything else stays where it is. */
function widen(d, s) {
  const a = SIZES[s], b = SIZES[s + 1], W = 2 * a[1], D = 2 * a[2], di = b[1] - a[1], dj = b[2] - a[2]; for (const g of [d.grid, d.whole?.grid]) if (g) for (const k in g) {
    const old = new Uint8Array(W * D), out = new Uint8Array(4 * b[1] * b[2]); un64(g[k], old); for (let j = 0; j < 2 * b[2]; j++) for (let i = 0; i < 2 * b[1]; i++) out[j * 2 * b[1] + i] = old[Math.min(D - 1, Math.max(0, j - dj)) * W + Math.min(W - 1, Math.max(0, i - di))]; g[k] = b64(out); } return d;
}
/* Stores a map as text and opens it, whatever its size. */
function adopt(name, d, s) { if (saveTimer) save(); const m = entry(name, s); try { localStorage.setItem(mapKey(m.id), JSON.stringify(d)); } catch (e) { maps.shift(); throw e; } openMap(m); }
function fresh() { undo.length = redo.length = 0; $('undo').disabled = $('redo').disabled = true; $('mapname').textContent = cur.name; clearGhost(); }
function openMap(m) { if (saveTimer) save(); if ((m.s || 0) !== BIG) return reopen(m.id); const d = JSON.parse(localStorage.getItem(mapKey(m.id))); unpack(d); cur = m; fresh(); save(); }
const setMap = d => { wreck.stop(); rules({}); fort = newFort(); army.load([]); setWhole(null); marks = []; bakeSoot(marks); for (const k in grid) grid[k].set(d.grid[k]); objs = d.objs; nextId = Math.max(0, ...objs.map(o => o.id)) + 1; index(); updateLand(); redraw(); };
const newCliff = () => addMap('Cliff castle', () => { setMap(cliffCastle(PRESET)); setLight(false); });
const newHill = () => addMap('Hill castle', () => { setMap(hillCastle(PRESET)); setLight(false); });
const newElven = () => addMap('Elven valley', () => { setMap(elvenValley(PRESET)); setLight(false); });
const newCelt = () => addMap('Ring fort', () => { setMap(ringFort(PRESET)); setLight(false); });
const newFlat = () => addMap('New map', () => { const N = NX * NZ; setMap({ grid: { lev: new Uint8Array(N).fill(2), wat: new Uint8Array(N), ford: new Uint8Array(N), surf: new Uint8Array(N) }, objs: [] }); setLight(false); });
/* The big castles, all on the Huge table. */
const GRAND = { town: ['Walled town', walledTown], lake: ['Lake castle', lakeCastle], rings: ['Three rings', threeRings], city: ['Mountain city', mountainCity], hold: ['Mountain hold', mountainHold], forest: ['Forest city', forestCity], fort: ['Great hill fort', hillFort] };
/* What was asked for just before the page loaded for another table size. */
const NEW = { flat: newFlat, cliff: newCliff, hill: newHill, elven: newElven, celt: newCelt, ...Object.fromEntries(Object.entries(GRAND).map(([k, [n, f]]) => [k, () => addMap(n, () => { setMap(f()); setLight(false); })])) }, makeNew = (kind, s) => { if (s === BIG) return NEW[kind](); if (saveTimer) save(); sessionStorage.setItem('castle.new', JSON.stringify({ kind, s })); location.reload(); };

// ---------- ready-made pieces: lists of ordinary parts; `on` counts from 1 within the list ----------
const tower = (kind, n, caps) => (x, z, r, m) => { const l = []; for (let i = 0; i < n; i++) l.push({ t: kind, x, z, r, m, ...(i && { on: i }) }); for (const t of caps) l.push(t === 'flag' ? { t, x, z, r: 0, on: l.length, dy: l.at(-1).t === 'roof' ? roofH(kind, true) - (kind === 'keep' ? .95 : 0) : .1 } : { t, x, z, r, m, on: l.length }); return l; };
const PRESET = {
  /* nine standing stones round a stone table */
  circle(x, z, r) { const l = [{ t: 'dolmen', x, z, r, s: .8 }]; for (let i = 0; i < 9; i++) { const q = r + i * 24 / 9 + 1.3, a = q * TURN; l.push({ t: 'menhir', x: x + Math.sin(a) * 3.4, z: z + Math.cos(a) * 3.4, r: q, s: [1.05, .86, 1.16, .95, 1.1, .82, 1.2, .9, 1][i] }); } return l; },
  roundtower: tower('round', 2, ['battle', 'roof', 'flag']), watchtower: tower('round', 2, ['battle']), squaretower: tower('square', 3, ['battle', 'flag']), keep: tower('keep', 3, ['battle', 'roof', 'flag']),
  gatehouse(x, z, r, m) {
    const a = r * TURN, l = [{ t: 'gate', x, z, r, m }, { t: 'battle', x, z, r, m, on: 1 }];
    for (const k of [-3.2, 3.2]) { const X = x + Math.cos(a) * k, Z = z - Math.sin(a) * k, b = l.length; l.push({ t: 'round', x: X, z: Z, r, m }, { t: 'round', x: X, z: Z, r, m, on: b + 1 }, { t: 'battle', x: X, z: Z, r, m, on: b + 2 }, ...(m === 2 ? [{ t: 'roof', x: X, z: Z, r, m, on: b + 3 }] : []), { t: 'banner', x: X + Math.sin(a) * 2, z: Z + Math.cos(a) * 2, r, w: 1, on: b + 1, dy: 3.6 }, { t: 'torch', x: X + Math.sin(a + (k > 0 ? -.75 : .75)) * 2, z: Z + Math.cos(a + (k > 0 ? -.75 : .75)) * 2, r: r + (k > 0 ? -3 : 3), w: 1, on: b + 1, dy: 1.9 }); }
    return l;
  },
};

// ---------- the tools ----------
const LINE = 'Click to place one, drag to place a line, Shift and drag to fill an area.', PLACE = `${LINE} Click a wall or tower to put him on top, or a window or small house to put him in it.`, WOOD = 'Trees stop arrows, and men who wait among three or more of them are not seen until the enemy is close.', FLAMES = 'Burning arrows. Enough of them set siege engines, galleries, thatch and timber on fire.', HEROES = 'A hero: men near him fight better, and lose heart when he falls.';
const TABS = {
  Look: [],
  Land: [
    { id: 'raise', n: 'Raise', land: 1, tip: 'Drag to raise the ground. Hold still to keep going up.' }, { id: 'lower', n: 'Lower', land: 1, tip: 'Drag to lower the ground. Hold still to keep going down.' }, { id: 'level', n: 'Flatten', land: 1, tip: 'Drag to spread the height you start on.' }, '|',
    { id: 'river', n: 'Water', land: 1, tip: 'Drag to dig a river, moat or lake. It falls where the ground drops. Raise fills it in.' }, { id: 'ford', n: 'Shallow crossing', land: 1, tip: 'Drag across water to make a crossing troops can walk through.' }, '|',
    ...[['grass', '#7d8a4a'], ['dirt', '#97805d'], ['sand', '#d0bd8f'], ['rock', '#8f877b'], ['cobble', '#a89c86'], ['marsh', '#5d6338']].map(([s, c], i) => ({ id: 'surf' + i, n: s === 'cobble' ? 'Cobbles' : s[0].toUpperCase() + s.slice(1), land: 1, dot: c, surf: i, tip: s === 'marsh' ? 'Drag to make a marsh. Men wade through it slowly, riders cannot charge, and rams, catapults and siege towers have to go round it.' : `Drag to cover the ground with ${s === 'cobble' ? 'cobbles' : s}.` }))],
  Castle: [
    { id: 'wall', n: 'Wall', drag: 1, mat: 1, tip: 'Two rows of soldiers fit on top. Drag from one end to the other. R swaps the outer side.' }, { id: 'great', t: 'wall', g: 1, n: 'Tall wall', drag: 1, mat: 1, tip: 'Half again as high and as wide, and twice as strong. Two rows of soldiers fit on top. Drag over a wall you have to change it.' }, { id: 'round', n: 'Round floor', stack: 1, mat: 1, tip: 'Click the ground, or a tower to make it taller.' }, { id: 'square', n: 'Square floor', stack: 1, mat: 1, tip: 'Click the ground, or a tower to make it taller.' }, { id: 'keepf', t: 'keep', n: 'Keep floor', stack: 1, mat: 1, tip: 'Click the ground, or a keep to make it taller.' }, { id: 'gate', n: 'Gate', stack: 1, mat: 1, tip: 'Click a wall to cut a gate into it, or the ground.' }, { id: 'battle', n: 'Battlements', cap: 1, mat: 1, tip: 'Click a tower, keep or gate.' }, { id: 'roof', n: 'Roof', cap: 1, mat: 1, tip: 'Click a tower, keep or gate.' }, { id: 'stairs', n: 'Stairs', free: 1, mat: 1, tip: 'Click the inside of a wall, or the ground.' }, '|',
    { id: 'gallery', n: 'Gallery', drag: 1, row: 1, mat: 1, tip: 'Drag along a wall to build a wooden gallery over it, or click for one piece. Most arrows miss both rows of men under its roof, and the front row drops stones on whoever is below. Click the front or the back of the roof to put men in that row. Fire burns it.' }, { id: 'turret', n: 'Corner turret', mat: 1, tip: 'Click a wall, or the corner where two walls meet. Four archers fit in it, and they shoot along the foot of the wall.' }, { id: 'talus', n: 'Sloped foot', drag: 1, row: 1, mat: 1, tip: 'Drag along the foot of a wall, or click for one piece. Ladders take longer there and fall over more easily, sappers and powder do half as much, and siege towers cannot get close.' }, '|',
    { id: 'roundtower', n: 'Round tower', preset: 1, mat: 1, tip: 'Click to place. Every floor can be changed after.' }, { id: 'squaretower', n: 'Square tower', preset: 1, mat: 1, tip: 'Click to place. Every floor can be changed after.' }, { id: 'gatehouse', n: 'Gatehouse', preset: 1, mat: 1, tip: 'Click a wall to cut it in, or the ground.' }, { id: 'keep', n: 'Whole keep', preset: 1, mat: 1, tip: 'The last place your men hold. Put a reserve inside it. Your men fall back into it when the yard is lost, and hit harder while it stands.' }, '|',
    { id: 'bridge', n: 'Bridge', drag: 1, mat: 1, tip: 'Drag from one bank to the other.' }, { id: 'high', t: 'bridge', hi: 1, drag: 1, n: 'High bridge', tip: 'Drag from a tower to a wall, or to another tower. Your men cross to a tower outside the walls. If it is lost, they cut the bridge.' }, { id: 'lift', t: 'bridge', lift: 1, n: 'Drawbridge', tip: 'Click a gate. The bridge reaches over the moat or ditch in front of it, and goes up when a battle starts.' }, { id: 'postern', n: 'Back door', tip: 'Click a wall. Your men slip out through it to burn catapults, and the gate stays shut. Attackers break it faster than a gate, but only men on foot fit through.' }, { id: 'pit', row: 1, n: 'Hidden pits', drag: 1, tip: 'Drag to dig a row of covered pits, or click for one. Attackers do not see them: riders, trolls and siege engines fall in. Your own men know where they are.' }, { id: 'stakes', row: 1, n: 'Stakes', drag: 1, tip: 'Drag to place a line of sharpened stakes, or click for one. Whoever rides or runs into them is hurt, and everybody else is slowed down. R swaps the side they point to.' }, { id: 'flag', n: 'Flag', free: 1, tip: 'Click any top or the ground.' }, { id: 'banner', n: 'Banner', face: 1, tip: 'Click the face of a wall or tower.' }],
  Scenery: [
    { id: 'infirmary', n: 'Infirmary', free: 1, kit: 1, tip: 'Click the ground inside your castle. In a battle your badly hurt men walk to it, get better there and go back to fight.' }, { id: 'belltower', n: 'Bell tower', free: 1, kit: 1, tip: 'Click the ground inside your castle. When the enemy breaks in, the bell calls every man from the quiet walls, and they all run faster for a while.' }, { id: 'barracks', n: 'Barracks', free: 1, kit: 1, tip: 'Click the ground inside your castle. Put men in it under Troops: they wait inside as a reserve and come out when a gate breaks.' }, '|',
    ...[['hall', 'Hall', 0], ['cottage', 'Cottage', 0], ['townhouse', 'Town house', 0], ['well', 'Well', 0], ['elfhall', 'Elven hall', 1], ['elfhouse', 'Elven house', 1], ['pavilion', 'Pavilion', 1], ['roundhall', 'Round hall', 2], ['roundhouse', 'Round house', 2], ['cross', 'Carved cross', 2], ['menhir', 'Standing stone', 2], ['dolmen', 'Stone table', 2]].map(([id, n, style]) => ({ id, n, style, free: 1, tip: 'Click the ground.' })),
    { id: 'circle', n: 'Stone circle', style: 2, preset: 1, tip: 'Click the ground. Every stone can be moved or removed after.' }, '|',
    { id: 'pine', n: 'Pines', tree: 1, tip: `Drag to plant pines. ${WOOD}` }, { id: 'oak', n: 'Leafy trees', tree: 1, tip: `Drag to plant trees. ${WOOD}` }, { id: 'tall', n: 'Tall trees', tree: 1, tip: `Drag to plant tall trees with silver trunks. ${WOOD}` }, { id: 'oldoak', n: 'Ancient oaks', tree: 1, tip: `Drag to plant wide, gnarled oaks. ${WOOD}` }, { id: 'rock', n: 'Boulders', tree: 1, tip: 'Drag to scatter boulders.' }],
  Light: [
    { id: 'torch', n: 'Torch', face: 1, any: 1, tip: 'Click a wall to hang it, or the ground to stand it.' }, { id: 'lantern', n: 'Lantern', face: 1, any: 1, tip: 'Click a wall to hang it, or the ground to stand it.' }, { id: 'brazier', n: 'Brazier', free: 1, tip: 'Click the ground or the top of a tower.' }, { id: 'campfire', n: 'Campfire', free: 1, tip: 'Click the ground.' }],
  Troops: [
    { id: 'spear', n: 'Spearman', men: 1, style: 0, type: 0, tip: PLACE }, { id: 'archer', n: 'Archer', men: 1, style: 0, type: 1, tip: PLACE }, { id: 'sword', n: 'Swordsman', men: 1, style: 0, type: 5, tip: `Quick blows and a big shield, but he has to get close. ${PLACE}` }, { id: 'knight', n: 'Knight', men: 1, style: 0, type: 3, tip: `Slow, hits hard, and arrows hardly hurt him. ${PLACE}` }, { id: 'xbow', n: 'Crossbow', men: 1, style: 0, type: 4, tip: `Slow to load, but his bolts go through armour. ${PLACE}` },
    { id: 'firebow', n: 'Fire archer', men: 1, style: 0, type: 50, tip: `${FLAMES} Against men they do about half as much as an archer's. ${PLACE}` }, { id: 'pike', n: 'Pikeman', men: 1, style: 0, type: 20, tip: `His long pike stops riders and keeps trolls away. No shield, so arrows hurt him. ${PLACE}` }, { id: 'horse', n: 'Horseman', men: 1, style: 0, type: 19, tip: `Rides through a crowd, turns and comes back. Pikes and spears stop him. In a castle, horsemen ride out to burn catapults. ${LINE}` }, { id: 'sapper', n: 'Sapper', men: 1, style: 0, type: 21, tip: `Digs at the foot of a wall until a piece of it falls down. Four or more work well together. ${PLACE}` }, { id: 'bearer', n: 'Banner bearer', men: 1, style: 0, type: 22, tip: `Men near his banner hit harder, and his side holds out much longer before it runs. ${PLACE}` }, { id: 'mason', n: 'Mason', men: 1, style: 0, type: 31, tip: `Put him inside a castle. In a battle he mends gates, cracked walls and towers from within. ${PLACE}` }, { id: 'pavise', n: 'Shield bearer', men: 1, style: 0, type: 32, tip: `His shield stops most arrows for two or three men close behind him. Attackers put it in front of their archers. ${PLACE}` },
    { id: 'blackknight', n: 'Black knight', men: 1, style: 0, type: 53, tip: `${HEROES} At his challenge every enemy near him has to fight him, and he hardly feels their blows. ${PLACE}` }, { id: 'captain', n: 'Archer captain', men: 1, style: 0, type: 54, tip: `${HEROES} When he gives the word, the archers around him shoot twice as fast and straighter. Put him among them. ${PLACE}` },
    { id: 'block', n: '100 at once', men: 1, style: 0, host: HOST, block: 100, tip: 'Click to place 100 mixed soldiers in ranks, knights in front. R turns them.' },
    { id: 'orc', n: 'Orc', men: 1, style: 1, folk: 0, type: 6, tip: `Weak on his own. Bring a crowd. ${PLACE}` }, { id: 'bigorc', n: 'Armoured orc', men: 1, style: 1, folk: 0, type: 7, tip: `Black iron and a tall shield. He holds a line and hits hard. ${PLACE}` }, { id: 'troll', n: 'Troll', men: 1, style: 1, folk: 0, type: 8, tip: `Smashes gates and throws men aside. Slow, easy to hit, and he cannot climb. ${LINE}` },
    { id: 'goblin', n: 'Goblin', men: 1, style: 1, folk: 0, type: 23, tip: `Small and weak, but he climbs walls without a ladder. ${PLACE}` }, { id: 'orcbow', n: 'Orc archer', men: 1, style: 1, folk: 0, type: 24, tip: `Shoots less far and less straight than an elf. Bring many. ${PLACE}` }, { id: 'orcfire', n: 'Orc fire archer', men: 1, style: 1, folk: 0, type: 51, tip: `${FLAMES} ${PLACE}` }, { id: 'rider', n: 'Wolf rider', men: 1, style: 1, folk: 0, type: 25, tip: `Very fast. Goes for archers and catapult crews first. Spears stop him, and so do walls. ${LINE}` }, { id: 'powder', n: 'Powder orc', men: 1, style: 1, folk: 0, type: 27, tip: `Runs at a wall or a gate with a barrel of powder and blows up with it. It takes three barrels to break one. Shoot him in time and it goes off among his friends. ${PLACE}` },
    { id: 'warlord', n: 'Warlord', men: 1, style: 1, folk: 0, type: 48, tip: `${HEROES} His rage makes the men around him fast and wild. ${PLACE}` }, { id: 'shaman', n: 'Shaman', men: 1, style: 1, folk: 0, type: 49, tip: `${HEROES} His curse makes a crowd of enemies slow and weak. Keep him behind others. ${PLACE}` },
    { id: 'orcs', n: '100 orcs', men: 1, style: 1, folk: 0, host: ORCS, block: 100, tip: 'Click to place 100 orcs in ranks, the armoured ones in front. R turns them.' }, { id: 'swarm', n: '40 goblins', men: 1, style: 1, folk: 0, host: SWARM, block: 40, tip: 'Click to place 40 goblins. R turns them.' },
    { id: 'dwarf', n: 'Dwarf', men: 1, style: 1, folk: 1, type: 11, tip: `Slow, heavily armoured, and very hard to push back. ${PLACE}` }, { id: 'dwarfpike', n: 'Dwarf pikeman', men: 1, style: 1, folk: 1, type: 33, tip: `A long pike and heavy armour. Stops riders and keeps trolls away. ${PLACE}` }, { id: 'dwarfbow', n: 'Dwarf crossbow', men: 1, style: 1, folk: 1, type: 34, tip: `Slow to load, but his bolts go through armour and arrows hardly hurt him. ${PLACE}` }, { id: 'boarrider', n: 'Boar rider', men: 1, style: 1, folk: 1, type: 35, tip: `Slower than a horse, but hard to stop and hard to kill. Pikes and spears hurt him. ${LINE}` },
    { id: 'dwarfking', n: 'Dwarf king', men: 1, style: 1, folk: 1, type: 42, tip: `${HEROES} His hammer blow throws everybody around him down and cracks gates. ${PLACE}` }, { id: 'engineer', n: 'Engineer', men: 1, style: 1, folk: 1, type: 43, tip: `${HEROES} Throws powder kegs at crowds and gates. Catapults and scorpions near him load faster, and he mends walls and gates. ${PLACE}` },
    { id: 'dwarves', n: '100 dwarves', men: 1, style: 1, folk: 1, host: DWARVES, block: 100, tip: 'Click to place 100 dwarves in ranks: pikes in front, crossbows behind. R turns them.' },
    { id: 'elf', n: 'Elf swordsman', men: 1, style: 1, folk: 2, type: 10, tip: `The quickest blade on the table. ${PLACE}` }, { id: 'elfspear', n: 'Elf spearman', men: 1, style: 1, folk: 2, type: 36, tip: `A long spear behind a tall shield. Stops riders. ${PLACE}` }, { id: 'elfbow', n: 'Elf archer', men: 1, style: 1, folk: 2, type: 9, tip: `Shoots farther and straighter than any man. ${PLACE}` }, { id: 'elk', n: 'Elk rider', men: 1, style: 1, folk: 2, type: 37, tip: `The fastest rider. Turns quickly and comes back. Pikes and spears stop him. ${LINE}` },
    { id: 'elfqueen', n: 'Elf queen', men: 1, style: 1, folk: 2, type: 44, tip: `${HEROES} Shoots farther than anybody, and calls a rain of arrows down on a crowd. ${PLACE}` }, { id: 'healer', n: 'Elf healer', men: 1, style: 1, folk: 2, type: 45, tip: `${HEROES} Slowly heals the men around her, and now and then all of them at once. ${PLACE}` },
    { id: 'elves', n: '100 elves', men: 1, style: 1, folk: 2, host: ELVES, block: 100, tip: 'Click to place 100 elves in ranks: spears in front, archers behind. R turns them.' }, { id: 'fair', n: '100 elves, dwarves', men: 1, style: 1, folk: 2, host: FAIR, block: 100, tip: 'Click to place 100 elves and dwarves in ranks: dwarves in front, archers behind. R turns them.' },
    { id: 'guard', n: 'Royal guard', men: 1, style: 1, folk: 3, type: 38, tip: `Sword, mail and a big shield. Better than a swordsman in every way. ${PLACE}` }, { id: 'royalspear', n: 'Royal spearman', men: 1, style: 1, folk: 3, type: 39, tip: `Holds the line behind his shield and stops riders. ${PLACE}` }, { id: 'royalbow', n: 'Royal archer', men: 1, style: 1, folk: 3, type: 40, tip: `Shoots farther than an ordinary archer, not as far as an elf. ${PLACE}` }, { id: 'royalhorse', n: 'Royal rider', men: 1, style: 1, folk: 3, type: 41, tip: `An armoured rider with a long lance. Pikes and spears stop him. ${LINE}` }, { id: 'wizard', n: 'Wizard', men: 1, style: 1, folk: 3, type: 26, tip: `Throws fireballs at crowds. They set timber, thatch and trees alight. Keep him behind others. ${PLACE}` },
    { id: 'king', n: 'King', men: 1, style: 1, folk: 3, type: 46, tip: `${HEROES} At his battle cry the men around him run faster and hit much harder. ${PLACE}` }, { id: 'marshal', n: 'Marshal', men: 1, style: 1, folk: 3, type: 47, tip: `${HEROES} His shield wall halves every blow and arrow for the men around him. ${PLACE}` },
    { id: 'royals', n: '100 king\'s men', men: 1, style: 1, folk: 3, host: ROYALS, block: 100, tip: 'Click to place 100 of the king\'s men in ranks: spears in front, archers behind. R turns them.' },
    { id: 'painted', n: 'Painted warrior', men: 1, style: 2, type: 12, tip: `No armour, a long sword and a fast charge. ${PLACE}` }, { id: 'longshield', n: 'Shield warrior', men: 1, style: 2, type: 13, tip: `Holds the line behind a long shield. His spear stops chariots. ${PLACE}` }, { id: 'javelin', n: 'Javelins', men: 1, style: 2, type: 14, tip: `Throws hard but not far, and can fight hand to hand. ${PLACE}` }, { id: 'druid', n: 'Druid', men: 1, style: 2, type: 15, tip: `Heals the men near him. When archers shoot at them he calls up mist, and most arrows miss. ${PLACE}` }, { id: 'sling', n: 'Slinger', men: 1, style: 2, type: 28, tip: `Throws stones far and fast. They do little to armour. ${PLACE}` }, { id: 'torches', n: 'Torch thrower', men: 1, style: 2, type: 52, tip: `Throws burning torches. He has to come close, but one torch does as much as two burning arrows, and he can fight hand to hand. ${PLACE}` }, { id: 'horn', n: 'Horn blower', men: 1, style: 2, type: 29, tip: `When the enemy is close he blows his horn: everybody near him runs faster and hits harder for a while. ${PLACE}` },
    { id: 'chariot', n: 'War chariot', men: 1, style: 2, type: 16, tip: `Drives through a crowd, turns and comes back. Spearmen stop it, and so do walls and gates. ${LINE}` }, { id: 'giant', n: 'Antlered giant', men: 1, style: 2, type: 17, tip: `Quicker than a troll and just as hard on gates. He cannot climb. ${LINE}` }, { id: 'wolf', n: 'Wolf', men: 1, style: 2, type: 18, tip: `Very fast, dies easily. Cannot climb or open gates. ${LINE}` }, { id: 'boar', n: 'War boar', men: 1, style: 2, type: 30, tip: `Runs straight through the front rank and knocks men over. Cannot climb or open gates. ${LINE}` },
    { id: 'warqueen', n: 'War queen', men: 1, style: 2, type: 55, tip: `${HEROES} She leaps into a crowd, or right up onto a wall, and knocks down whoever stands there. ${PLACE}` }, { id: 'highdruid', n: 'High druid', men: 1, style: 2, type: 56, tip: `${HEROES} He heals the men around him, and his roots hold a crowd of enemies in place, rams and siege towers too. ${PLACE}` },
    { id: 'warband', n: '100 warriors', men: 1, style: 2, host: WARBAND, block: 100, tip: 'Click to place 100 warriors in ranks: shields in front, javelins and druids behind. R turns them.' }, { id: 'pack', n: '20 wolves', men: 1, style: 2, host: PACK, block: 20, tip: 'Click to place a pack of 20 wolves. R turns them.' }, '|',
    { id: 'ladder', n: 'Ladder', engine: 0, tip: 'Click to place a ladder and 4 men. In a battle they put it against a wall, and everyone can climb it.' }, { id: 'ram', n: 'Ram', engine: 1, tip: 'Click to place a battering ram and 6 men. In a battle they break the gate.' }, { id: 'tow', n: 'Siege tower', engine: 7, tip: 'Click to place a siege tower and 6 men. They roll it to a wall and two men at a time walk across. Small steps in the ground they fill with logs, but a moat stops it.' }, { id: 'screen', n: 'Rolling shield', engine: 8, tip: 'Click to place a wall of planks on wheels and 3 men. In an attack they roll it in front of the archers, who shoot from behind it.' }, { id: 'cat', n: 'Catapult', engine: 2, tip: 'Click to place a catapult and 3 men. It has to come within reach of the walls, and the first stones miss. Put soldiers next to it: defenders run out to burn one that is badly guarded.' }, { id: 'hotcat', n: 'Fire catapult', engine: 3, tip: 'Click to place a catapult that throws burning boulders. Good against timber and crowds.' }, '|',
    { id: 'scorpion', n: 'Scorpion', engine: 4, fix: 1, tip: 'Click a tower, a wall or the ground. Its heavy bolts go through several men in a row. It turns, but it stays where you put it.' }, { id: 'oil', n: 'Hot oil', engine: 6, fix: 1, tip: 'Click the top of a gate, a wall or a tower. Once the oil is hot, its two men pour it over whoever is right below.' }, { id: 'smallcat', n: 'Small catapult', engine: 5, fix: 1, tip: 'Click a tower, a wall or the ground. It throws light stones at siege engines and crowds. It turns, but it stays where you put it.' }, '|',
    { id: 'march', n: 'March', march: 1, tip: 'Click where this side should go. They find their own way.' }],
  Fortress: [{ id: 'home', n: 'Your banner', free: 1, tip: 'Click where your banner stands: the ground, a wall or the top of an open tower. Put it where it is hard to reach.' }],
  Destroy: [
    { id: 'hammer', n: 'Hammer', wreck: 1, tip: 'Click a part to break it. Whatever it held up comes down.' }, { id: 'shot', n: 'Boulder', wreck: 1, tip: 'Click a target to throw a boulder at it. Strong stone needs a few hits.' }, { id: 'fireshot', n: 'Flaming boulder', wreck: 1, tip: 'Click a target. Timber, thatch and trees catch fire; stone only blackens.' }, { id: 'blast', n: 'Blast', wreck: 1, tip: 'Click to blow up everything inside the circle.' }],
  Remove: [],
};
const REMOVE = { id: 'remove', n: 'Remove', del: 1, tip: 'Click a part or a soldier to take it away. Drag to clear several.' };
let tab = 'Look', style = 0, folk = 0 /* whose fantasy cards: orcs, dwarves, elves, men */, tool = null, timber = 0, size = 1, stepBy = 1, turn = 0, flip = false, stroke = null, lastEv = null, side = 0, num = 1 /* how many soldiers one click places */;
const RAD = [.6, 1.9, 4.2];
function say(t, bad) { $('hint').textContent = t; $('hint').classList.toggle('bad', !!bad); $('hint').hidden = !t; }
const LOOK = 'Drag to turn, scroll to zoom, right-drag to move.', LOOK_TOUCH = 'One finger turns the view, two fingers move it. Pinch to zoom.';
/* touch: the last thing used was a finger, so the hints talk about tapping instead of clicking. A pen counts as a mouse. */
let touch = matchMedia('(hover: none) and (pointer: coarse)').matches, fill = false; document.body.classList.toggle('touch', touch);
const words = t => !touch ? t : t.replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap').replace('Shift and drag to fill an area', 'press Area to cover an area').replace(/\bR (turns|swaps)\b/g, 'The Turn button $1').replace('Right-drag turns the view', 'Two fingers move the view');
const single = t => !!t?.men && !t.block, turns = t => !!t && !HANG[t.id] && ((t.t || t.id) === 'wall' || t.id === 'stakes' || !!(t.stack || t.preset || t.free || t.men) || t.engine !== undefined);
const tipOf = t => t ? words(`${fill && single(t) ? 'Drag to fill an area with soldiers.' : single(t) && num > 1 ? MEN[t.type].big || MEN[t.type].low ? `Click open ground to place ${num} of them in ranks.` : `Click to place ${num} of them: in ranks on the ground, in a row on a wall, as many as fit on a tower.` : t.tip} ${(t.stack || t.preset || t.free) && !(touch && LIGHT[t.id]) ? 'R turns it. ' : ''}Right-drag turns the view.`) : tab === 'Look' ? touch ? LOOK_TOUCH : LOOK : 'Pick something below, then use it on the table.';
addEventListener('pointerdown', ev => { const v = ev.pointerType === 'touch'; if (v === touch) return; const old = tipOf(tool); touch = v; document.body.classList.toggle('touch', v); controls.screenSpacePanning = !v; if ($('hint').textContent === old) say(tipOf(tool)); }, true); controls.screenSpacePanning = !touch;
function setTool(t) {
  dropFinger(); tool = t; flip = false; clearGhost(); canvas.classList.toggle('tool', !!t); say(tipOf(t));
  controls.mouseButtons = t ? { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
  controls.touches.ONE = t ? null : THREE.TOUCH.ROTATE; if ($('turnit')) $('turnit').disabled = !turns(t); $('atonce')?.querySelectorAll('button').forEach(b => b.disabled = !!t && !single(t));
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t?.id)); dirty = true;
}
const pics = {}, KIT = [0, 2, 3]; /* what a building is made of, for each style */
function showTab(name) {
  tab = name; document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.textContent === name));
  const tray0 = $('tray'); tray0.textContent = ''; let tray; const brk = () => { tray = document.createElement('div'); tray.className = 'trow'; tray0.append(tray); }; if (name !== 'Remove') brk();
  const btn = (label, on, fn, extra = {}) => { const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-pressed', on); Object.assign(b, extra); b.onclick = () => { fn(b); b.blur(); }; return b; };
  const choice = (title, opts, get, set) => { const g = document.createElement('div'); g.className = 'group'; const s = document.createElement('span'); s.textContent = title; g.append(s); opts.forEach(([l, v]) => g.append(btn(l, get() === v, b => { set(v); g.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); refreshGhost(); }))); return g; };
  if (name === 'Look') tray.append(btn('Whole table', false, () => go(...WHOLE)), btn('Closer', false, () => go(...castleView([30, 20, 51], [1.5, -1, 5.5]))), btn('Low from the front', false, () => go(...castleView([-25, .3, 35], [-.5, .2, 10.5]))));
  if (name === 'Scenery' || name === 'Castle') tray.classList.add('tight'); if (name === 'Castle') tray.classList.add('castle'); if (name === 'Troops') { tray.classList.add('tight', 'many'); }
  for (const t of TABS[name]) {
    if ((t.style !== undefined && t.style !== style) || (t.folk !== undefined && t.folk !== folk)) continue;
    if (t === '|') { const s = document.createElement('i'); s.className = 'sep'; tray.append(s); continue; }
    const b = btn(t.n, tool === t, () => setTool(tool === t ? null : t)); b.dataset.tool = t.id;
    if (pics[t.id]) { b.className = MEN[t.type]?.hero ? 'card hero' : 'card'; const im = new Image(); im.dataset.p = t.id; im.src = t.mat && pics[t.id + '|' + timber] || t.kit && pics[t.id + '|' + KIT[style]] || (name === 'Troops' && side && pics[t.id + '/1']) || pics[t.id]; im.alt = ''; b.prepend(im); }
    if (t.dot) { const d = document.createElement('span'); d.className = 'dot'; d.style.background = t.dot; b.prepend(d); }
    tray.append(b);
  }
  const brush = () => choice(name === 'Land' ? 'Brush' : 'Brush for trees and boulders', [['Small', 0], ['Medium', 1], ['Large', 2]], () => size, v => size = v);
  /* Does what R does. Holding it down keeps turning. */
  const turner = () => { const b = document.createElement('button'); let t = 0; Object.assign(b, { id: 'turnit', textContent: 'Turn', title: 'Key R' }); const again = () => { if (b.isConnected && turnNow()) t = setTimeout(again, 140); };
    b.onpointerdown = ev => { if (!ev.button && turnNow()) t = setTimeout(again, 450); }; b.onpointerup = b.onpointercancel = b.onpointerleave = () => clearTimeout(t); b.onclick = ev => { if (!ev.detail) turnNow(); b.blur(); }; return b; };
  const styles = () => choice('Style', [['Medieval', 0], ['Elven', 1], ['Celtic', 2]], () => style, v => { if (v !== style) { style = v; showTab(name); } });
  campShow([]); if (name === 'Fortress') {
    tray.append(Object.assign(document.createElement('p'), { id: 'fortinfo' })); brk(); const plain = (l, f, x) => { const b = btn(l, false, f, x); b.removeAttribute('aria-pressed'); return b; }, set = k => v => { if (fort[k] === v) return; fort = { ...fort, [k]: v }; changed(); };
    tray.append(choice('Enemy', [['Medieval', 0], ['Fantasy', 1], ['Celtic', 2]], () => fort.style, set('style')), choice('First wave', FIRST.map((n, i) => [`${['Small', 'Medium', 'Large'][i]} (${n})`, i]), () => fort.level, set('level')), plain('Repair everything', repair, { id: 'repair', title: 'The castle as it was before the damage, and everybody who fell back at his post' }), plain('Back to wave 1', () => { const b = snap(); fort = { ...fort, n: 1 }; record(b, 'troops'); say('The next wave is the first one again.'); }, { id: 'again' }));
    const go = plain('Let them come', startWave, { id: 'come' }); go.className = 'go'; tray.append(go); scout();
  }
  if (name === 'Scenery') { brk(); tray.append(styles(), brush(), turner()); }
  if (name === 'Destroy') {
    brk(); const rb = btn('Rebuild everything', false, () => { if (!whole) return; undo.push(snap()); redo.length = 0; restore({ ...whole, m: army.save(), f: fort }); clearGhost(); changed(); say('Rebuilt. Undo brings the ruins back.'); }, { id: 'rebuild', disabled: !whole }); rb.removeAttribute('aria-pressed');
    const dz = btn('Put out fires', false, () => wreck.douse()); dz.removeAttribute('aria-pressed'); tray.append(choice('Blast size', [['Small', 0], ['Medium', 1], ['Large', 2]], () => size, v => size = v), dz, rb);
  }
  if (name === 'Troops') {
    brk(); const plain = (l, f) => { const b = btn(l, false, f); b.removeAttribute('aria-pressed'); return b; }, n = document.createElement('div'); n.className = 'group'; n.append(Object.assign(document.createElement('span'), { id: 'troopcount' }));
    const army0 = () => style === 1 ? 10 + folk : style;   // whose cards: 10 and up are the fantasy peoples
    tray.append(choice('Army', [['Medieval', 0], ['Orcs', 10], ['Dwarves', 11], ['Elves', 12], ['King\'s men', 13], ['Celtic', 2]], army0, v => { if (v === army0()) return; style = v > 9 ? 1 : v; if (v > 9) folk = v - 10; showTab(name); }), choice('Side', SIDES.map((l, i) => [l, i]), () => side, v => { side = v; sidePics(); tray0.querySelectorAll('img').forEach(im => { im.src = pics[im.dataset.p + (side ? '/1' : '')] || pics[im.dataset.p]; }); }), Object.assign(choice('At once', [['1', 1], ['5', 5], ['10', 10], ['50', 50], ['Area', 0]], () => fill ? 0 : num, v => { fill = !v; if (v) num = v; say(tipOf(tool)); }), { id: 'atonce' }), turner(), plain('Change unit', openStats), Object.assign(plain('Plans', () => { const t = tool; more = !more; showTab(name); setTool(t); }), { ariaExpanded: more }), n);
    const go = plain('Start the battle', startBattle); go.className = 'go'; tray.append(go);
    if (more) { brk(); for (const s of [0, 1]) tray.append(choice(`${SIDES[s]}'s plan`, [['Careful', 0], ['Normal', 1], ['All-out', 2]], () => army.war.plans[s], v => { army.war.plans[s] = v; changed(); say(PLANS[v]); })); tray.append(choice('Battles', [['Quick', 0], ['Normal', 1], ['Long', 2]], () => army.war.length, v => { army.war.length = v; changed(); say(['Quick: men and gates break soon. A siege takes a minute or a bit more.', 'Normal: a siege takes about half as long again as a quick one.', 'Long: about twice as long as a quick one. Gates hold out, and there is time for ladders and last stands.'][v]); }), choice('Defenders first', [['Line up', 0], ['Stay put', 1]], () => army.war.stay ? 1 : 0, v => { army.war.stay = !!v; changed(); say(v ? 'They wait where you put them.' : 'They line up behind the gates and archers fill the walls.'); }), plain('Stop marching', () => { army.halt(side); say(`${SIDES[side]} stays where it is.`); }), plain('Remove this side', () => { const l = [...army.men.filter(m => m.s === side && !m.e), ...army.engines.list.filter(e => e.s === side)]; if (!l.length) return say(`There are no ${SIDES[side].toLowerCase()} soldiers.`, true); const b = snap(); army.drop(l); record(b, 'troops'); countTroops(); say('Removed. Undo brings them back.'); })); }
  }
  if (name === 'Land') { brk(); tray.append(brush(), choice('Height per stroke', [['1 step (slope)', 1], ['3 steps (cliff)', 3]], () => stepBy, v => stepBy = v)); }
  if (name === 'Castle') { brk(); tray.append(choice('Built from', [['Stone', 0], ['Timber', 1], ['Elven', 2], ['Old stone', 3]], () => timber, v => { timber = v; tray0.querySelectorAll('img').forEach(im => { im.src = pics[im.dataset.p + '|' + v] || pics[im.dataset.p]; }); }), turner()); }
  setTool(name === 'Remove' ? REMOVE : null); countTroops();
}
/* The panel with the numbers of one kind of soldier. */
let more = false, kind = 0; const walk = by => { for (const m of army.men) m.sp *= by[m.t]; };
function openStats() { if (tool?.type !== undefined) kind = tool.type; drawStats(); $('numbers').showModal(); }
function drawStats() {
  const s = $('kind'); s.replaceChildren(); [['Medieval', 0], ['Orcs', 1, 0], ['Dwarves', 1, 1], ['Elves', 1, 2], ['The king\'s men', 1, 3], ['Celtic', 2]].forEach(([l, i, f]) => { const g = document.createElement('optgroup'); g.label = l; for (const t of TABS.Troops) if (t.men && t.type !== undefined && t.style === i && t.folk === f) g.append(new Option(MEN[t.type].n + (stats.tuned(t.type) ? ' (changed)' : ''), t.type)); s.append(g); }); s.value = kind;
  const l = $('stats'); l.replaceChildren(); for (const r of stats.rows(kind)) {
    const row = l.insertRow(), i = document.createElement('input'), a = row.insertCell(), b = row.insertCell(), c = row.insertCell(), was = stats.normal(kind, r), id = 'n-' + r[0], show = () => { i.value = stats.value(kind, r); row.className = stats.value(kind, r) === was ? '' : 'new'; };
    const name = document.createElement('label'); name.htmlFor = id; name.textContent = r[1]; a.append(name); Object.assign(i, { id, type: 'number', min: r[2], max: r[3], step: r[4], inputMode: 'decimal' }); i.step = 'any'; const by = n => { walk(stats.change(kind, r, +(stats.value(kind, r) + n * r[4]).toFixed(2))); show(); changed(); };
    const key = (t, n, l) => { const q = document.createElement('button'); q.textContent = t; q.setAttribute('aria-label', l + ': ' + r[1]); q.onclick = () => by(n); return q; }; b.append(key('−', -1, 'Less'), i, key('+', 1, 'More')); c.textContent = 'normal ' + was; i.onchange = () => { walk(stats.change(kind, r, i.value === '' ? was : +i.value)); show(); changed(); }; show();
  }
}
function countTroops() { const e = $('troopcount'); if (e) e.innerHTML = `<i>On the table: </i>${army.count(0)} red, ${army.count(1)} blue`; }
for (const n in TABS) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { showTab(n); b.blur(); }; $('tabs').append(b); }

// ---------- working out what a click would place ----------
const R2 = v => Math.round(v * 2) / 2;
function snapPoint(x, z, reach = 1.7) {
  let best = null, d = reach;
  for (const o of objs) { const c = o.t === 'wall' ? [[o.x, o.z], [o.x2, o.z2]] : FLOORS[o.t] && !o.on && o.t !== 'gate' ? [[o.x, o.z]] : []; for (const p of c) { const q = Math.hypot(p[0] - x, p[1] - z); if (q < d) { d = q; best = p; } } }
  return best || [R2(x), R2(z)];
}
const kids = o => objs.filter(k => k.on === o.id), stackKid = o => kids(o).find(k => STACK[k.t]);
const rootOf = o => { while (o.on && STACK[o.t]) o = byId.get(o.on); return o; };
function tops(o) { let f = rootOf(o), battle = null, rf = null; for (let k; (k = stackKid(f)) && FLOORS[k.t];) f = k; for (let k = f; (k = stackKid(k));) k.t === 'battle' ? battle = k : k.t === 'roof' ? rf = k : 0; return { floor: f, battle, roof: rf }; }
const onWall = (w, x, z) => { const dx = w.x2 - w.x, dz = w.z2 - w.z, L = Math.hypot(dx, dz), u = Math.min(1, Math.max(0, ((x - w.x) * dx + (z - w.z) * dz) / L / L)); return { u, L, x: w.x + dx * u, z: w.z + dz * u, nx: -dz / L, nz: dx / L, r: dragAng(w) / TURN }; };
const middle = () => { let x = 0, z = 0, n = 0; for (const o of objs) if (o.t === 'wall' || (FLOORS[o.t] && !o.on)) { x += o.t === 'wall' ? (o.x + o.x2) / 2 : o.x; z += o.t === 'wall' ? (o.z + o.z2) / 2 : o.z; n++; } return n ? [x / n, z / n] : null; };
/* Is something built here already? r: how much room a wall or a part has to leave. */
const built = (X, Z, r) => objs.some(o => o.t === 'wall' ? (w => Math.hypot(w.x - X, w.z - Z) < wallOf(o).half + r)(onWall(o, X, Z)) : !o.on && !TREE[o.t] && !LIGHT[o.t] && (SIZE[o.t] || FOOT[o.t]) && Math.hypot(o.x - X, o.z - Z) < (SIZE[o.t]?.[0] ?? FOOT[o.t]) + r);
/* Sharpened stakes from a to b, 1.2 apart, pointing away from the castle. A single one if the line is short. Or a row of pits, 1.6 apart. */
function stakeLine(a, b, t = 'stakes') {
  const pit = t === 'pit', flat = (x, z) => { let lo = 99, hi = -99; for (const i of [-.6, 0, .6]) for (const j of [-.6, 0, .6]) { if (!inside(x + i, z + j)) return false; const y = topAt(x + i, z + j); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo < .7; };
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = middle(), out = (x, z) => c ? Math.atan2(x - c[0], z - c[1]) : Math.PI; let r, n = 1; if (L < .9) r = out(...b) + (flip ? Math.PI : 0);
  else { n = Math.max(1, Math.round(L / (pit ? 1.6 : 1.2))); r = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); if (Math.cos(r - out((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) < -1e-6) r += Math.PI; if (flip) r += Math.PI; }
  return Array.from({ length: n }, (_, i) => { const u = (i + .5) / n; return { t, x: n > 1 || L >= .9 ? a[0] + (b[0] - a[0]) * u : b[0], z: n > 1 || L >= .9 ? a[1] + (b[1] - a[1]) * u : b[1], r: r / TURN }; }).filter(o => inside(o.x, o.z) && !grid.wat[cellAt(o.x, o.z)] && !built(o.x, o.z, pit ? .7 : .25) && !objs.some(k => (k.t === 'stakes' || k.t === 'pit') && Math.hypot(k.x - o.x, k.z - o.z) < (k.t !== t ? 1 : pit ? 1.3 : .5)) && (!pit || flat(o.x, o.z)));
}
/* The stretches of wall k where a gallery or a sloped foot fits, cut into slots of about 2.4: u is the middle of one along the wall, l how long it is. Towers, gates, corners and the like are left out. */
const covers = (q, x, z, r) => { const c = SIZE[q.t === 'ruin' ? q.c : q.t], b = c || [boxOf(q)[0], boxOf(q)[2]], X = x - q.x, Z = z - q.z; if (q.t === 'round' || q.c === 'round') return Math.hypot(X, Z) < b[0] + r; const a = q.r * TURN, C = Math.cos(a), s = Math.sin(a); return Math.abs(X * C - Z * s) < b[0] + r && Math.abs(X * s + Z * C) < b[1] + r; };
function slotsOf(k, t) {
  const S = wallOf(k), L = dragLen(k), X = (k.x2 - k.x) / L, Z = (k.z2 - k.z) / L, low = t === 'talus', out = S.half + (low ? talusOf(S).out * .7 : .55), land = low ? [] : landings(k), c = wallChunks(k), l = [], n = Math.ceil(L / .25), step = L / n;
  const near = objs.filter(q => q !== k && (q.t === 'wall' || (!low && q.t === 'turret') || (low && q.t === 'postern' && q.on === k.id) || (!q.on && (FLOORS[q.t] || q.t === 'ruin' || (low && FOOT[q.t])))));
  const shut = d => { const x = k.x + X * d - Z * out, z = k.z + Z * d + X * out; return !inside(x, z) || (low && topAt(x, z) > (c.find(c => d <= c.u1 + .01) || c.at(-1)).y + .6) || land.some(q => d > q[0] && d < q[1]) || near.some(q => q.t === 'wall' ? (e => Math.hypot(e.x - x, e.z - z) < wallOf(q).half + .05)(onWall(q, x, z)) : q.t === 'turret' ? Math.hypot(q.x - x, q.z - z) < TURRET.r + .2 : q.t === 'postern' ? Math.hypot(q.x - k.x - X * d, q.z - k.z - Z * d) < 1.05 : covers(q, x, z, .1)); };
  const cut = (a, b) => { if (b - a < 1.1) return; const m = Math.max(1, Math.round((b - a) / 2.4)), w = (b - a) / m; for (let i = 0; i < m; i++) l.push({ k, u: a + (i + .5) * w, l: w }); };
  for (const q of c) { let a = -1; for (let i = 0; i <= n; i++) { const d = i * step, open = d >= q.u0 - .01 && d <= q.u1 + .01 && !shut(d); if (open && a < 0) a = Math.max(d, q.u0); if (a >= 0 && (!open || i === n)) { cut(a, Math.min(q.u1, open ? d : d - step)); a = -1; } } } return l;
}
const WHAT = { gallery: 'A gallery', turret: 'A corner turret', talus: 'A sloped foot' };
/* The wall he points at. Just above its top counts too, unless `low`: that is where a gallery will be. */
function wallAt(ev, low) {
  const h = pick(ev, o => !TREE[o.t] && !LIGHT[o.t] && !['banner', 'flag', 'home', 'rubble', 'snag', 'stakes', 'pit'].includes(o.t)), { origin: o, direction: d } = caster.ray, at = h?.o && (h.o.t === 'wall' ? h.o : HANG[h.o.t] && byId.get(h.o.on)); let best = h ? (h.x - o.x) * d.x + (h.y - o.y) * d.y + (h.z - o.z) * d.z : 1e9, r = h; if (low) return h;
  for (const k of objs) if (k.t === 'wall') { const X = k.x2 - k.x, Z = k.z2 - k.z, q = d.x * Z - d.z * X; if (Math.abs(q) < 1e-6) continue; const t = ((k.x - o.x) * Z - (k.z - o.z) * X) / q; if (t <= 0 || t >= best) continue; const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, u = ((x - k.x) * X + (z - k.z) * Z) / (X * X + Z * Z), top = footY(k) + wallOf(k).top; if (u > 0 && u < 1 && y > top - .5 && y < top + (at && at !== k && stroke?.last?.k !== k ? 1.3 : 2.2)) { best = t; r = { o: k, x, y, z, n: [0, 1, 0] }; } }
  return r;
}
/* Galleries and sloped feet: click for one piece, or drag along the walls. Every slot the mouse passes is filled. */
function rowPlan(ev, t) {
  const h = wallAt(ev, t === 'talus'); if (!h) return null; const k = h.o && (HANG[h.o.t] ? byId.get(h.o.on) : h.o.t === 'wall' ? h.o : null), all = k ? slotsOf(k, t) : [], d = k ? onWall(k, h.x, h.z).u * dragLen(k) : 0, i = all.reduce((b, s, i) => b < 0 || Math.abs(s.u - d) < Math.abs(all[b].u - d) ? i : b, -1), s = all[i], on = s && Math.abs(s.u - d) < s.l / 2 + 1.2;
  const taken = q => objs.some(o => o.t === t && o.on === q.k.id && Math.abs(onWall(q.k, o.x, o.z).u * dragLen(q.k) - q.u) < (o.l + q.l) / 2 - .25), made = q => { const L = dragLen(q.k), m = q.k.m || 0; return { t, x: q.k.x + (q.k.x2 - q.k.x) * q.u / L, z: q.k.z + (q.k.z2 - q.k.z) * q.u / L, r: dragAng(q.k) / TURN, on: q.k.id, l: Math.round(q.l * 20) / 20, m }; };
  if (!stroke) return { list: on && !taken(s) ? [made(s)] : [], at: on ? [s] : [], ok: on && !taken(s), why: !k ? `${WHAT[t]} goes on a wall. Point at one.` : !on ? 'There is no room for it here. Keep away from towers, gates and doors.' : '' };
  const row = stroke.row ||= new Map((stroke.from || []).map(s => [s.k.id + ' ' + s.u.toFixed(1), s])); if (on) { const p = stroke.last ?? stroke.from?.[0]; let a = i; if (p?.k === k) { a = all.findIndex(q => Math.abs(q.u - p.u) < .1); if (a < 0) a = i; } for (let j = Math.min(a, i); j <= Math.max(a, i); j++) row.set(all[j].k.id + ' ' + all[j].u.toFixed(1), all[j]); stroke.last = s; }
  const list = [...row.values()].filter(q => !taken(q)).map(made); return { list, ok: list.length > 0, why: '' };
}
/* A corner turret: on the corner where two walls meet, or anywhere along one. */
function turretPlan(ev) {
  const h = wallAt(ev); if (!h) return null; const k = h.o && (HANG[h.o.t] ? byId.get(h.o.on) : h.o.t === 'wall' ? h.o : null), no = why => ({ list: [], ok: false, why }); if (!k) return no('A corner turret hangs on a wall. Point at one.');
  const e = onWall(k, h.x, h.z), L = e.L, S = wallOf(k); let d = e.u * L, x, z, r = e.r; const off = S.half + TURRET.off, end = d < L / 2 ? [k.x, k.z] : [k.x2, k.z2], tower = (x, z, r) => objs.some(q => !q.on && (FLOORS[q.t] || q.t === 'ruin') && covers(q, x, z, r));
  const q = Math.min(d, L - d) < 2.3 && !tower(...end, 0) && objs.find(q => q.t === 'wall' && q !== k && (Math.hypot(q.x - end[0], q.z - end[1]) < .3 || Math.hypot(q.x2 - end[0], q.z2 - end[1]) < .3) && Math.abs(footY(q) + wallOf(q).top - footY(k) - S.top) < .3);
  if (q) { const b = onWall(q, ...end); let X = e.nx + b.nx, Z = e.nz + b.nz; const l = Math.hypot(X, Z); if (l < .3) return no('This corner is too sharp.'); X /= l; Z /= l; const o = Math.max(S.half, wallOf(q).half) + TURRET.off; x = end[0] + X * o; z = end[1] + Z * o; r = Math.atan2(X, Z) / TURN; if ([[k, e], [q, b]].some(([w, n]) => (x - end[0]) * n.nx + (z - end[1]) * n.nz < wallOf(w).half * .5)) return no('This corner is too sharp.'); }
  else { if (L < 2.6) return no('This wall is too short.'); d = Math.min(L - 1.2, Math.max(1.2, Math.round(d * 4) / 4)); x = k.x + (k.x2 - k.x) * d / L + e.nx * off; z = k.z + (k.z2 - k.z) * d / L + e.nz * off; }
  const o = { t: 'turret', x, z, r, on: k.id, m: k.m || 0 }, near = objs.find(q => q.t === 'turret' ? Math.hypot(q.x - x, q.z - z) < 2.5 : q.t === 'gallery' && (w => { const e = onWall(w, x, z), v = onWall(w, q.x, q.z); return Math.hypot(e.x - x, e.z - z) < 2 && Math.abs(e.u - v.u) * e.L < q.l / 2 + .8; })(byId.get(q.on)));
  const why = !inside(x, z) || tower(x, z, .8) ? 'There is no room here. Keep away from towers and gates.' : near ? near.t === 'turret' ? 'There is a turret close by already.' : 'There is a gallery here. Remove that piece first.' : landings(k).some(q => d > q[0] - 1 && d < q[1] + 1) ? 'There is a bridge here.' : ''; return { list: [o], ok: !why, why };
}
/* A high bridge: from the tower or wall where the drag began to the one you point at. */
function highPlan(ev) {
  const h = pick(ev, o => o.t === 'wall' || !!STACK[o.t]), k = h?.o && (h.o.t === 'wall' ? h.o : rootOf(h.o)), from = stroke?.from; let p = null;
  if (k?.t === 'wall') { const e = onWall(k, h.x, h.z); p = { id: k.id, wall: k, d: e.u * e.L, L: e.L }; } else if (k && ['round', 'square', 'keep'].includes(k.t)) p = { id: k.id, x: k.x, z: k.z, y: footY(tops(k).floor) };
  const spot = (q, to) => { if (!q.wall) return q; const w = q.wall, e = to && onWall(w, to.x, to.z); let d = e && Math.abs(e.u * q.L - q.d) < 1.8 ? e.u * q.L : q.d; d = Math.min(q.L - 1, Math.max(1, d)); const x = w.x + (w.x2 - w.x) * d / q.L, z = w.z + (w.z2 - w.z) * d / q.L; return { ...q, x, z, y: footY(w) + wallOf(w).top }; };
  if (!stroke) { const s = p && spot(p); return { list: [], at: p, mark: s, ok: !!s, why: s ? '' : 'Start on a tower or a wall.' }; } if (!from) return { list: [], ok: false, why: 'Start on a tower or a wall.' };
  if (p?.id === from.id) return { list: [], ok: false, why: '' }; if (!p) return { list: [], ok: false, why: 'Drag to another tower or wall.' }; const b = spot(p, from.wall ? null : from), a = spot(from, b), m = [from.id, p.id].some(i => byId.get(i)?.m === 2) ? 2 : 0;
  const o = { t: 'bridge', hi: 1, x: a.x, z: a.z, x2: b.x, z2: b.z, m }, s = rests(o); let why = s.why; if (!s.A) return { list: [], ok: false, why };
  const same = q => q.hi && [[q.x, q.z, q.x2, q.z2], [q.x2, q.z2, q.x, q.z]].some(v => Math.hypot(v[0] - o.x, v[1] - o.z) < 1.9 && Math.hypot(v[2] - o.x2, v[3] - o.z2) < 1.9); if (!why && objs.some(same)) why = 'There is a bridge here already.';
  const own = q => q.id === s.A.id || q.id === s.B.id || (STACK[q.t] && [s.A.id, s.B.id].includes(rootOf(q).id)), near = shapes().filter(q => !own(q.o) && (q.o.t === 'wall' || q.o.hi || STACK[q.o.t] || HOUSES[q.o.t]));
  for (let i = 1, n = Math.ceil(s.len * 2); !why && i < n; i++) { const u = i / n, x = s.x + (s.x2 - s.x) * u, z = s.z + (s.z2 - s.z) * u, y = s.ya + (s.yb - s.ya) * u; if (topAt(x, z) > y - .5) why = 'The ground is in the way.'; else if (near.some(q => { if (q.y1 < y - .2 || q.y0 > y + 1.8) return false; const X = x - q.x, Z = z - q.z, r = .6; if (q.cyl) return Math.hypot(X, Z) < q.cyl + r; const c = Math.cos(q.a), v = Math.sin(q.a); return Math.abs(X * c - Z * v) < q.h[0] + r && Math.abs(X * v + Z * c) < q.h[1] + r; })) why = 'Something is in the way.'; }
  return { list: [o], at: p, ok: !why, why };
}
/* A drawbridge on gate g, on the side of the point x z: from the gate to the first dry ground behind the moat or ditch. */
function leafPlan(g, x, z) {
  const a = g.r * TURN, c = middle(), y0 = footY(g); let nx = Math.sin(a), nz = Math.cos(a); const s = (x - g.x) * nx + (z - g.z) * nz; if ((Math.abs(s) > .9 || !c ? s : (g.x - c[0]) * nx + (g.z - c[1]) * nz) < 0) { nx = -nx; nz = -nz; }
  const look = d => [-.7, 0, .7].map(v => { const X = g.x + nx * d + nz * v, Z = g.z + nz * d - nx * v; if (!inside(X, Z)) return 2; const c = cellAt(X, Z); return grid.wat[c] && !grid.ford[c] ? 1 : topAt(X, Z) < y0 - .9 ? 1 : topAt(X, Z) > y0 + 1.1 ? 2 : 0; }), dry = d => look(d).every(v => !v); let gap = false, len = 0;
  for (let d = 1.9; d < HINGE + LEAF[1] - .3 && !len; d += .25) { const l = look(d); if (l.includes(1)) gap = true; else if (gap && dry(d) && dry(d + .4)) len = Math.max(LEAF[0], d + .45 - HINGE); }
  const o = { t: 'bridge', lift: 1, x: g.x + nx * HINGE, z: g.z + nz * HINGE }, L = len || (gap ? LEAF[1] : 3.6); o.x2 = o.x + nx * L; o.z2 = o.z + nz * L; const mx = (o.x + o.x2) / 2, mz = (o.z + o.z2) / 2;
  return { list: [o], ok: !gap || len > 0, why: gap && !len ? 'There is no flat bank within reach. A drawbridge spans 6 squares at most.' : '', note: gap ? '' : 'Placed. Now draw a moat under it with River, or dig a ditch with Lower, both under Land.', gone: objs.filter(k => k.t === 'bridge' && !k.hi && (e => Math.hypot(e.x - mx, e.z - mz) < 1.4)(onWall(k, mx, mz))).map(k => k.id) /* another bridge in the same place */ };
}
function plan(ev) {
  const t = tool, type = t.t || t.id, m = t.kit ? KIT[style] : t.mat ? timber : 0;
  if (HANG[type]) return type === 'turret' ? turretPlan(ev) : rowPlan(ev, type);
  if (type === 'home') { // it has to stand where a soldier could
    const p = spot(ev, false, true); if (!p) return null; if (p.why) return { list: [], ok: false, why: 'Your banner has to stand where soldiers can walk.' }; /* never in a window: nobody could take it there */ const w = p.top && pick(ev, o => o.t === 'wall')?.o; return { list: [{ t: type, x: p.x, z: p.z, r: turn, ...(p.on ? { on: p.on, dy: p.dy } : w ? { on: w.id, dy: p.y - footY(w) } : {}) }], ok: !p.top || !!w };
  }
  if (type === 'postern') {
    const h = pick(ev, o => o.t === 'wall' || o.t === 'postern' || !!FLOORS[o.t]), k = h?.o?.t === 'postern' ? byId.get(h.o.on) : h?.o; if (!h) return null; if (k?.t !== 'wall') return { list: [], ok: false, why: 'A back door goes in a wall. Point at one.' };
    const e = onWall(k, h.x, h.z), S = wallOf(k), L = e.L, d = Math.min(L - 1.1, Math.max(1.1, Math.round(e.u * L * 4) / 4)), x = k.x + (k.x2 - k.x) * d / L, z = k.z + (k.z2 - k.z) * d / L, y = topAt(x, z), o = { t: type, x, z, r: e.r, on: k.id }, by = (v, q) => [x + e.nx * v + (k.x2 - k.x) / L * q, z + e.nz * v + (k.z2 - k.z) / L * q];
    const spots = [S.solid[1] + .4, S.solid[1] + 1.1, S.solid[0] - .4, S.solid[0] - 1.1, 0].flatMap(v => [-.45, .45].map(q => by(v, q))), flat = spots.every(([X, Z]) => inside(X, Z) && Math.abs(topAt(X, Z) - y) < .6 && (!grid.wat[cellAt(X, Z)] || grid.ford[cellAt(X, Z)])), full = L < 2.6 || objs.some(q => q.t === 'postern' ? Math.hypot(q.x - x, q.z - z) < 1.8 : q.t === 'talus' ? q.on === k.id && Math.hypot(q.x - x, q.z - z) < q.l / 2 + .9 : HANG[q.t] ? false : q.t === 'wall' ? q !== k && (c => Math.hypot(c.x - x, c.z - z) < 1.6)(onWall(q, x, z)) : !q.on && (STACK[q.t] || q.t === 'ruin' || FOOT[q.t]) && Math.hypot(q.x - x, q.z - z) < (SIZE[q.t === 'ruin' ? q.c : q.t]?.[0] ?? FOOT[q.t]) + (q.t === 'stairs' ? 1.9 : 1));
    return { list: [o], ok: flat && !full, why: full ? 'There is no room for a door here. Keep away from towers, stairs and corners.' : flat ? '' : 'A back door needs level, dry ground on both sides of the wall.' };
  }
  if (type === 'stakes' || type === 'pit') {
    const h = pick(ev, () => false); if (!h) return null; const p = [Math.round(h.x * 4) / 4, Math.round(h.z * 4) / 4], list = stakeLine(stroke?.from || p, p, type); return { list, at: p, ok: list.length > 0, why: list.length ? '' : type === 'pit' ? 'Pits need dry, fairly flat ground with nothing on it.' : 'Stakes need dry, open ground.' };
  }
  if (t.hi) return highPlan(ev);
  const hit = pick(ev, t.drag ? o => o.t === 'wall' || FLOORS[o.t] : o => !TREE[o.t] && o.t !== 'rubble' && o.t !== 'snag' && o.t !== 'stakes' && o.t !== 'pit' && !(LIGHT[o.t] || o.t === 'banner' || o.t === 'flag' || o.t === 'home')); if (!hit) return null;
  if (t.lift) { const r = hit.o && STACK[hit.o.t] ? rootOf(hit.o) : null, far = k => Math.hypot(k.x - hit.x, k.z - hit.z), g = r?.t === 'gate' ? r : objs.filter(k => k.t === 'gate' && far(k) < 6).sort((a, b) => far(a) - far(b))[0]; return g ? leafPlan(g, hit.x, hit.z) : { list: [], ok: false, why: 'A drawbridge hangs on a gate. Point at one.' }; }
  if (t.drag) {
    const p = snapPoint(hit.x, hit.z, type === 'wall' ? 2.1 : .01), a = stroke?.from || p; let o = { t: type, x: a[0], z: a[1], x2: p[0], z2: p[1], m };
    if (type === 'wall') { const c = middle(); let sw = flip; if (c) { const nx = -(o.z2 - o.z), nz = o.x2 - o.x; if (nx * ((o.x + o.x2) / 2 - c[0]) + nz * ((o.z + o.z2) / 2 - c[1]) < -1e-6) sw = !sw; } if (sw) o = { ...o, x: o.x2, z: o.z2, x2: o.x, z2: o.z }; if (t.g) o.g = 1; }
    const old = type === 'wall' && dragLen(o) >= 1.5 && objs.find(k => k.t === 'wall' && [[k.x, k.z, k.x2, k.z2], [k.x2, k.z2, k.x, k.z]].some(q => Math.hypot(q[0] - o.x, q[1] - o.z) + Math.hypot(q[2] - o.x2, q[3] - o.z2) < .1));
    if (old) o = { ...o, ...(flip ? { x: old.x2, z: old.z2, x2: old.x, z2: old.z } : { x: old.x, z: old.z, x2: old.x2, z2: old.z2 }) };   // from end to end of a wall that is there: this one takes its place
    return { list: [o], at: p, ok: dragLen(o) >= 1.5, why: '', swap: old ? old.id : 0 };
  }
  if (t.cap) {
    if (!hit.o || !STACK[hit.o.t]) return { list: [], ok: false, why: `${t.n} go${t.id === 'roof' ? 'es' : ''} on a tower, keep or gate.` };
    const q = tops(hit.o); if (q.floor.t === 'ruin') return { list: [], ok: false, why: 'Put a new floor on this ruin first.' }; if (t.id === 'battle' ? q.battle : q.roof) return { list: [], ok: false, why: `This one already has ${t.id === 'battle' ? 'battlements' : 'a roof'}.` };
    const p = t.id === 'roof' && q.battle ? q.battle : q.floor; return { list: [{ t: type, x: p.x, z: p.z, r: p.r, m, on: p.id }], under: p.id, ok: true };
  }
  if (t.stack || t.preset) {
    const stub = hit.o && STACK[hit.o.t] && tops(hit.o).floor.t === 'ruin' ? tops(hit.o).floor : null;
    if (stub) return { list: t.preset ? PRESET[t.id](stub.x, stub.z, stub.r, m) : [{ t: type, x: stub.x, z: stub.z, r: stub.r, m }], ok: true };
    // a ready-made tower on a broken one starts at the last floor still standing
    if (t.preset && type !== 'gatehouse' && hit.o && STACK[hit.o.t]) { const p = tops(hit.o).floor; if (stackKid(p)?.t === 'ruin') return { list: PRESET[t.id](p.x, p.z, p.r, m), under: p.id, onto: p.id, ok: true }; }
    if (hit.o && STACK[hit.o.t] && t.stack && type !== 'gate') { const p = tops(hit.o).floor; return { list: [{ t: type, x: p.x, z: p.z, r: p.r, m, on: p.id }], under: p.id, ok: true }; }
    let [x, z] = snapPoint(hit.x, hit.z), r = turn, cut = null;
    if (hit.o?.t === 'wall') {
      const w = onWall(hit.o, hit.x, hit.z), gap = type === 'gate' ? 1.9 : type === 'gatehouse' ? 3.2 : 0;
      if (gap) { if (w.L < gap * 2 + 1) return { list: [], ok: false, why: 'This wall is too short for a gate.' }; const u = Math.min(1 - (gap + .3) / w.L, Math.max((gap + .3) / w.L, w.u)), o = hit.o; x = o.x + (o.x2 - o.x) * u; z = o.z + (o.z2 - o.z) * u; r = w.r + (turn % 24 === 12 ? 12 : 0); cut = { id: o.id, a: u * w.L - gap, b: u * w.L + gap }; }
      else if (Math.min(w.u, 1 - w.u) * w.L > 1.7) { x = w.x; z = w.z; }
    }
    return { list: t.preset ? PRESET[t.id](x, z, r, m) : [{ t: type, x, z, r, m }], cut, ok: inside(x, z) };
  }
  const up = hit.n[1] > .5;
  if (t.face && !up) {
    if (!hit.o || FOOT[hit.o.t] === undefined && !FLOORS[hit.o.t] && hit.o.t !== 'wall') return { list: [], ok: false, why: `${t.n}s hang on a wall, tower or house.` };
    return { list: [{ t: type, x: hit.x, z: hit.z, r: Math.atan2(hit.n[0], hit.n[2]) / TURN, w: 1, on: hit.o.id, dy: hit.y - footY(hit.o) }], ok: true };
  }
  if (t.face && !t.any) return { list: [], ok: false, why: `${t.n}s hang on the face of a wall or tower.` };
  if (type === 'stairs' && hit.o?.t === 'wall') { const w = onWall(hit.o, hit.x, hit.z), S = wallOf(hit.o), d = -(S.half + .65); return { list: [{ t: type, x: w.x + w.nx * d, z: w.z + w.nz * d, r: w.r + (turn % 24 >= 12 ? 12 : 0), m, ...(S.top > WALL_H && { g: 1 }) }], ok: true }; }
  if (FOOT[type] !== undefined) return { list: [{ t: type, x: Math.round(hit.x * 4) / 4, z: Math.round(hit.z * 4) / 4, r: turn, m }], ok: true };
  const o = { t: type, x: hit.x, z: hit.z, r: turn, m };
  if (hit.o && hit.o.t !== 'bridge') { o.on = hit.o.id; o.dy = hit.y - footY(hit.o); if (hit.o.t === 'roof') { o.x = hit.o.x; o.z = hit.o.z; o.dy = partH(hit.o) - (cls(hit.o) === 'keep' ? .95 : 0); } else if (hit.o.t === 'battle') { const h = byId.get(hit.o.id); const dx = o.x - h.x, dz = o.z - h.z, q = Math.hypot(dx, dz), lim = SIZE[cls(h)][1] - .6; if (q > lim) { o.x = h.x + dx * lim / q; o.z = h.z + dz * lim / q; } o.dy = .12; } else if (up && FLOORS[hit.o.t]) { const b = tops(hit.o).battle; if (b) { o.on = b.id; o.dy = .12; } } }
  return { list: [o], ok: true };
}
/* Turns a plan's list (with `on` counted from 1 inside a ready-made piece) into real parts. */
function real(p) { const base = nextId, pre = tool.preset; return p.list.map((o, i) => { const q = { ...o, id: base + i }; if (!q.m) delete q.m; if (pre && q.on) q.on = base + q.on - 1; else if (p.onto) q.on = p.onto; return q; }); }
/* Another wall takes the place of an old one: what hangs on it, leans on it or stands on it moves along. */
function swapWall(k, n) {
  const A = wallOf(k), B = wallOf(n), y0 = footY(k), y1 = wallChunks(n)[0].y, ca = wallChunks(k), at = (l, d) => (l.find(c => d <= c.u1 + .01) || l.at(-1)).y, L = dragLen(k), a = dragAng(k);
  const side = q => { const e = onWall(k, q.x, q.z), d = (q.x - e.x) * e.nx + (q.z - e.z) * e.nz; return { e, d, go(v) { q.x = e.x + e.nx * v; q.z = e.z + e.nz * v; } }; }, top = d => Math.min(B.walk[1], Math.max(B.walk[0], d)), cb = wallChunks({ ...n, x: k.x, z: k.z, x2: k.x2, z2: k.z2 });
  for (const m of [...army.men, ...army.engines.list]) { if (m.on) continue; const s = side(m); if (Math.abs(s.d) > A.half + .1 || s.e.u <= 0 || s.e.u >= 1 || Math.abs(m.y - at(ca, s.e.u * L) - A.top) > .5) continue; m.y = at(cb, s.e.u * L) + B.top;
    const i = A.lanes.findIndex(v => Math.abs(v - s.d) < .2); if (m.crew || !m.e) s.go(!m.crew && i >= 0 ? B.lanes[i] : top(s.d)); }
  for (const q of objs) {
    if (q.t === 'postern' && q.on === k.id) { q.on = n.id; q.r = dragAng(n) / TURN; }
    else if (HANG[q.t] && q.on === k.id) { // to the outer side of the new one
      const e = onWall(k, q.x, q.z), s = Math.cos(dragAng(n) - a) < 0 ? -1 : 1, X = q.x - e.x, Z = q.z - e.z, l = Math.hypot(X, Z); q.on = n.id; if (n.m) q.m = n.m; else delete q.m; if (q.t === 'turret' && l > .1) { const v = s * (B.half + TURRET.off) / l; q.x = e.x + X * v; q.z = e.z + Z * v; } if (s < 0) q.r += 12; }
    else if (q.on === k.id) { const s = side(q), up = !q.w && q.dy > A.top - .4; q.on = n.id; up ? s.go(top(s.d)) : s.go(Math.sign(s.d || 1) * (B.half + Math.max(0, Math.abs(s.d) - A.half))); q.dy = up ? q.dy + B.top - A.top + y0 - y1 : Math.min(q.dy + y0 - y1, B.crest - .7); }
    else if (q.t === 'stairs' && !q.on) { const s = side(q); if (Math.abs(Math.sin(q.r * TURN - a)) > .05 || Math.abs(Math.abs(s.d) - A.half - .65) > .15 || s.e.u <= 0 || s.e.u >= 1) continue; s.go(Math.sign(s.d) * (B.half + .65)); if (B.top > WALL_H) q.g = 1; else delete q.g; delete q._y; }
  }
  objs = objs.filter(o => o !== k);
}
function place(p) {
  const list = real(p); if (!list.length) return; if (list[0].t === 'home') objs = objs.filter(o => o.t !== 'home');   // there is only one
  if (p.under) { const over = kids(byId.get(p.under)).filter(k => STACK[k.t]); for (const k of over) k.on = list[0].id; objs = objs.filter(k => !(k.t === 'ruin' && over.includes(k))); }
  if (p.gone?.length) objs = objs.filter(k => !p.gone.includes(k.id));
  if (p.swap) swapWall(byId.get(p.swap), list[0]);
  // new building clears the rubble and ruins it stands on
  const size2 = o => (SIZE[o.t]?.[0] ?? FOOT[o.t] ?? 0) + .5, roots = list.filter(o => !o.on && !TREE[o.t] && !LIGHT[o.t] && (DRAG[o.t] || SIZE[o.t] || FOOT[o.t]));
  objs = objs.filter(k => !((k.t === 'rubble' || k.t === 'snag' || k.t === 'stakes' || k.t === 'pit' || (k.t === 'ruin' && !k.on)) && roots.some(o => o.t === 'wall' ? k.t !== 'ruin' && (e => Math.hypot(e.x - k.x, e.z - k.z) < wallOf(o).half + .88)(onWall(o, k.x, k.z)) : o.t !== 'bridge' && Math.hypot(o.x - k.x, o.z - k.z) < (k.t === 'ruin' ? 1 : size2(o) + .6))));
  { const t = roots.filter(o => FLOORS[o.t] || o.t === 'wall'), hit = k => { const b = hungBox(k); return b && t.some(o => o.t === 'wall' ? o.id !== k.on && (e => Math.hypot(e.x - b.x, e.z - b.z) < wallOf(o).half - .1)(onWall(o, b.x, b.z)) : covers(o, b.x, b.z, k.t === 'turret' ? .6 : .2)); }; if (t.length) objs = objs.filter(k => !HANG[k.t] || !hit(k)); }   // nor do things on a wall stay where a tower comes
  objs.push(...list); nextId += list.length;
  if (p.cut) {
    const w = byId.get(p.cut.id), L = dragLen(w), P = d => [w.x + (w.x2 - w.x) * d / L, w.z + (w.z2 - w.z) * d / L], [ax, az] = P(p.cut.a), [bx, bz] = P(p.cut.b), second = { ...w, id: nextId++, x: bx, z: bz }; delete second._y;
    const y0 = footY(w), hung = kids(w).map(k => [k, onWall(w, k.x, k.z).u * L]); w.x2 = ax; w.z2 = az; delete w._y; objs.push(second); index();
    const gone = []; for (const [k, d] of hung) { if (k.l && d + k.l / 2 > p.cut.a + .4 && d - k.l / 2 < p.cut.b - .4) gone.push(k.id); else if (d > p.cut.b) { k.on = second.id; if (k.dy !== undefined) k.dy += y0 - footY(second); } else if (d > p.cut.a) gone.push(k.id); } objs = objs.filter(o => !gone.includes(o.id));
  }
  index(); redraw();
}
function remove(o) {
  const gone = new Set([o.id]), up = stackKid(o);
  if (up) { up.on = o.on; if (!up.on) { delete up.on; if (!FLOORS[up.t]) for (let k = up; k; k = stackKid(k)) gone.add(k.id); } }
  for (let n = -1; n !== gone.size;) { n = gone.size; for (const k of objs) if (gone.has(k.on) || (k.lift && gone.has(gateOf(k)?.id))) gone.add(k.id); }
  objs = objs.filter(k => !gone.has(k.id)); index(); redraw();
}

// ---------- the see-through preview ----------
const ghost = new THREE.Group(), gGood = new THREE.MeshBasicMaterial({ color: 0xf3dfa8, transparent: true, opacity: .5, depthWrite: false }), gBad = new THREE.MeshBasicMaterial({ color: 0xe0664a, transparent: true, opacity: .5, depthWrite: false }); scene.add(ghost);
const ringG = new THREE.BufferGeometry(); ringG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(65 * 3), 3));
const ring = new THREE.Line(ringG, new THREE.LineBasicMaterial({ color: 0xfff2cf, depthTest: false, transparent: true })); ring.frustumCulled = false; ring.renderOrder = 9; ring.visible = false; scene.add(ring);
const unit = new THREE.BoxGeometry(1, 1, 1);
let current = null;
function clearGhost() { ghost.clear(); ring.visible = false; current = null; dirty = true; army.preview(); }
function showGhost(p) {
  ghost.clear(); current = p; dirty = true; if (!p) return;
  if (p.why) say(p.why, true); else if (!stroke || tool.hi) say(tipOf(tool));
  if (tool.drag && !stroke && !tool.row) { const o = tool.hi ? p.mark : p.list[0]; if (!o) return; const b = new THREE.Mesh(unit, gGood); b.scale.set(.5, 6, .5); b.position.set(o.x, (tool.hi ? o.y + 1 : topAt(o.x, o.z)) + 3, o.z); ghost.add(b); return; }
  const list = real(p), mat = p.ok ? gGood : gBad;
  for (const o of list) {
    if (o.t === 'wall') { const len = dragLen(o), S = wallOf(o); for (const c of wallChunks(o)) for (const [h, d, y, z] of [[S.top, S.half * 2, S.top / 2, 0], [1, .3, S.top + .5, S.half - .07]]) { const b = new THREE.Mesh(unit, mat); b.matrixAutoUpdate = false; b.matrix.copy(dragM(o)).multiply(M((c.u0 + c.u1) / 2 - len / 2, c.y + y, z)).scale(new THREE.Vector3(c.u1 - c.u0, h, d)); ghost.add(b); } continue; }
    if (o.hi) { const g = dragGeo(o); for (const k in g) { const b = new THREE.Mesh(g[k], mat); b.matrixAutoUpdate = false; b.matrix.copy(dragM(o)); ghost.add(b); } continue; }
    if (o.t === 'bridge') { const b = new THREE.Mesh(unit, mat); b.matrixAutoUpdate = false; b.matrix.copy(dragM(o)).multiply(M(0, Math.max(topAt(o.x, o.z), topAt(o.x2, o.z2)) + .3, 0)).scale(new THREE.Vector3(dragLen(o), .5, 2.6)); ghost.add(b); continue; }
    const g = variantGeo(variant(o, list)), mx = partM(o, list); for (const k in g) { const b = new THREE.Mesh(g[k], mat); b.matrixAutoUpdate = false; b.matrix.copy(mx); ghost.add(b); }
  }
}
const BLAST = [2.5, 4.2, 6.5];
function showRing(x, z, r = RAD[size]) { const a = ringG.attributes.position; for (let i = 0; i <= 64; i++) { const q = i / 32 * Math.PI, X = Math.min(HX, Math.max(-HX, x + Math.cos(q) * r)), Z = Math.min(HZ, Math.max(-HZ, z + Math.sin(q) * r)); a.setXYZ(i, X, heightAt(X, Z) + .12, Z); } a.needsUpdate = true; ring.visible = true; dirty = true; }
function showDoomed(o) {
  ghost.clear(); current = o ? { o } : null; dirty = true; if (!o) return;
  if (DRAG[o.t]) { for (const m of dragMeshes.get(o.id)?.list || []) { const b = new THREE.Mesh(m.geometry, gBad); b.matrixAutoUpdate = false; b.matrix.copy(m.matrix); ghost.add(b); } return; }
  const g = variantGeo(variant(o)), mx = partM(o).scale(new THREE.Vector3(1.02, 1.02, 1.02)); for (const k in g) { const b = new THREE.Mesh(g[k], gBad); b.matrixAutoUpdate = false; b.matrix.copy(mx); ghost.add(b); }
}
/* A small ring lying on whatever the shot will hit. */
function showAim(h) { const n = new THREE.Vector3(...h.n), u = new THREE.Vector3(0, 1, 0).cross(n); if (u.lengthSq() < .01) u.set(1, 0, 0); u.normalize(); const v = n.clone().cross(u), a = ringG.attributes.position; for (let i = 0; i <= 64; i++) { const q = i / 32 * Math.PI, c = Math.cos(q) * .7, s = Math.sin(q) * .7; a.setXYZ(i, h.x + n.x * .1 + u.x * c + v.x * s, h.y + n.y * .1 + u.y * c + v.y * s, h.z + n.z * .1 + u.z * c + v.z * s); } a.needsUpdate = true; ring.visible = true; dirty = true; }
function aim(ev) {
  const h = pick(ev); ring.visible = false; dirty = true; if (tool.id !== 'hammer') { ghost.clear(); if (h) tool.id === 'blast' ? showRing(h.x, h.z, BLAST[size]) : showAim(h); return; }
  if (h?.o?.t !== 'wall') return showDoomed(h?.o);
  const w = onWall(h.o, h.x, h.z), a = Math.max(0, w.u * w.L - 1.9), b = Math.min(w.L, w.u * w.L + 1.9), m = new THREE.Mesh(unit, gBad); ghost.clear(); m.matrixAutoUpdate = false; m.matrix.copy(dragM(h.o)).multiply(M((a + b) / 2 - w.L / 2, footY(h.o) + (wallOf(h.o).top + .6) / 2, 0)).scale(new THREE.Vector3(b - a, wallOf(h.o).top + .8, wallOf(h.o).half * 2 + .45)); ghost.add(m);
}
function strike(ev) {
  const h = pick(ev); if (!h) return; if (tool.id === 'hammer' && !h.o) return say(words('Click a part of the castle, a house or a tree.'), true); say(tipOf(tool)); record(snap(), 'damage');
  if (tool.id === 'hammer') wreck.hammer(h); else if (tool.id === 'blast') wreck.blast(h.x, h.y, h.z, BLAST[size]); else wreck.shoot(h, tool.id === 'fireshot'); clearGhost();
}
function refreshGhost() { if (lastEv && tool && !stroke) hover(lastEv); }
function hover(ev) {
  if (tool.land || tool.tree) { const g = pick(ev, () => false); g ? showRing(g.x, g.z) : (ring.visible = false, dirty = true); return; }
  if (tool.wreck) return aim(ev);
  if (tool.order) { const t = overMan(ev), p = !t && army.war.orders.picked.size ? spot(ev) : null; if (t) showSpot(t.x, t.y, t.z, .45 + (t.big || 0) + (t.crew ? .9 : 0)); else if (p) showSpot(p.x, p.y, p.z, .6); else ring.visible = false; dirty = true; return; }
  if (tool.men || tool.march || tool.engine !== undefined) return troopHover(ev);
  if (tool.del) { const m = overMan(ev); if (!m) { ring.visible = false; return showDoomed(pick(ev)?.o); } showDoomed(null); return showSpot(m.x, m.y, m.z, .42); }
  showGhost(plan(ev));
}

// ---------- soldiers (army.js) ----------
function showSpot(x, y, z, r) { showAim({ x, y: y + .02, z, n: [0, 1, 0] }); const a = ringG.attributes.position, k = r / .7; for (let i = 0; i <= 64; i++) a.setXYZ(i, x + (a.getX(i) - x) * k, a.getY(i), z + (a.getZ(i) - z) * k); }
function overMan(ev) { const h = pick(ev), m = army.pick(caster.ray.origin, caster.ray.direction, h?.t); if (m || !h?.o || !STACK[h.o.t]) return m; const r = rootOf(h.o), q = army.pick(caster.ray.origin, caster.ray.direction, h.t + 7); return q?.on && byId.get(q.on) && rootOf(byId.get(q.on)) === r && stackKid(byId.get(q.on)) ? q : null; /* inside the tower he points at */ }
/* Where a click would put someone: the ground, a bridge, a wall walk or the top of a tower. */
/* The free window of a building (any floor of a tower) nearest to the point you click, if there is one within `far`. */
function windowAt(h, far) {
  let best = null, bd = far; for (let o = rootOf(h.o); o; o = STACK[o.t] ? stackKid(o) : null) for (const p of posts(o)) { if (p.no) continue; const d = Math.hypot(p.x - h.x, p.y + .5 - h.y, p.z - h.z); if (d < bd && !army.men.some(m => m.on === o.id && Math.hypot(m.x - p.x, m.z - p.z) < .3 && Math.abs(m.y - p.y) < .5)) { bd = d; best = { x: p.x, y: p.y, z: p.z, a: p.a, on: o.id, dy: p.dy, win: 1 }; } }
  return best;
}
/* Right in front of the wall he points at, if somebody can stand there. Whoever points at the foot of a wall or tower means that. Higher up he means the top of it; while that is far from the mouse, `face` is the spot he points at, and the marker stays there instead of jumping up. */
const NEAR = 1, face = (h, y) => y - h.y > NEAR && !tool?.order ? { face: { x: h.x, y: h.y, z: h.z, n: h.n } } : null;
function foot(h) { if (tool?.order) return null; const l = Math.hypot(h.n[0], h.n[2]) || 1, x = h.x + h.n[0] / l * .55, z = h.z + h.n[2] / l * .55; if (Math.abs(x) >= HX || Math.abs(z) >= HZ || grid.wat[cellAt(x, z)]) return null; const y = heightAt(x, z); return y > h.y + .3 || !army.stands(x, z, y) ? null : { x, y, z }; }
/* A free place inside a keep, on the floor he points at or the one closest to it. null: full, undefined: it has no inside. */
function inKeep(h) { const l = []; for (let o = rootOf(h.o); o; o = stackKid(o)) if (FLOORS[o.t] && stackKid(o) && stackKid(o).t !== 'ruin') l.push(o); if (!l.length || (!stackKid(h.o) && h.o.t !== 'roof')) return undefined; const at = l.indexOf(h.o) < 0 ? l.length - 1 : l.indexOf(h.o); for (const [, o] of l.map((o, i) => [Math.abs(i - at), o]).sort((a, b) => a[0] - b[0])) { const q = roomIn(armyMap, o, army.men)[0]; if (q) return { ...q, ins: 1 }; } return null; }
const footOf = (o, h) => { const w = onWall(o, h.x, h.z); return wallChunks(o).find(c => w.u * w.L <= c.u1 + .01).y; };
/* Where the line from the eye through the mouse crosses this height. */
function through(y) { const { origin: o, direction: d } = caster.ray, t = (y - o.y) / (d.y || -1e-6); return { x: o.x + d.x * t, z: o.z + d.z * t }; }
function spot(ev, ground, tops_) {
  const h = pick(ev, ground ? o => o.t === 'bridge' && !o.hi && !up(o) : o => !up(o) && !TREE[o.t] && !LIGHT[o.t] && !['banner', 'flag', 'home', 'rubble', 'snag', 'stakes', 'pit'].includes(o.t)); if (!h) return null; const o = h.o, at = { x: h.x, y: h.y, z: h.z };
  if (!o || o.t === 'bridge' || o.t === 'stairs') return at;
  if (o.t === 'wall') { const S = wallOf(o), high = footOf(o, h) + S.top, g = Math.abs(h.n[1]) < .5 && !tops_ && foot(h); if (g && h.y - g.y < NEAR) return g; const e = h.y > high + .05 ? through(high) : h, w = onWall(o, e.x, e.z), q = (e.x - w.x) * w.nx + (e.z - w.z) * w.nz, d = S.lanes.reduce((a, b) => Math.abs(b - q) < Math.abs(a - q) ? b : a), c = wallChunks(o).find(c => w.u * w.L <= c.u1 + .01); return { x: w.x + w.nx * d, z: w.z + w.nz * d, y: c.y + S.top, top: 1, out: Math.atan2(w.nx, w.nz), ...face(h, high) }; }
  if (o.on ? STACK[o.t] : SIZE[o.t]?.[0] || FOOT[o.t]) { const r = rootOf(o); at.cx = r.x; at.cz = r.z; }
  if (HANG[o.t]) { // in one of the two rows of a gallery, or at one of the four places in a turret
    const k = byId.get(o.on), S = wallOf(k), y = footY(o) + S.top, a = o.r * TURN, c = Math.cos(a), s = Math.sin(a), at2 = (x, z) => ({ x: o.x + x * c + z * s, z: o.z - x * s + z * c, y, top: 1, out: a }); if (o.t === 'talus') return (!tops_ && foot(h)) || { ...at, why: 'Nobody can stand there.' }; if (o.t === 'gallery') { const { ridge, head } = galleryOf(S), q = h.n[1] > .5 ? through(y + head - .35) : h, X = (q.x - o.x) * c - (q.z - o.z) * s, Z = (q.x - o.x) * s + (q.z - o.z) * c, l = o.l / 2 - .3; return at2(Math.max(-l, Math.min(l, X)), Z > ridge ? S.half + .4 : S.lanes[1]); } // the front of the roof: the front row, the back: the inner row
    const l = TURRET.places.map(([x, z]) => at2(x, z)), by = p => Math.hypot(p.x - h.x, p.z - h.z) + (army.men.some(m => Math.abs(m.y - y) < 1 && Math.hypot(m.x - p.x, m.z - p.z) < .5) ? 9 : 0); return l.reduce((a, b) => by(b) < by(a) ? b : a);
  }
  if (o.t === 'barracks' && !tops_ && !flat()) { const g = h.n[1] < .5 && foot(h); if (g && h.y - g.y < .4) return { ...g, cx: at.cx, cz: at.cz }; const p = windowAt(h, MEN[tool?.type]?.shot && tool.men ? 99 : touch ? .9 : .6), q = p || roomIn(armyMap, o, army.men)[0]; return q ? { ...q, ...(!p && { ins: 1, face: { x: h.x, y: h.y, z: h.z, n: h.n } }), cx: at.cx, cz: at.cz } : { ...at, why: 'The barracks is full.' }; }
  if (o.t === 'pavilion') { let dx = h.x - o.x, dz = h.z - o.z; const l = Math.hypot(dx, dz) || 1, r = Math.min(1.35, Math.max(.85, l)); dx *= r / l; dz *= r / l; return { x: o.x + dx, y: footY(o) + .3, z: o.z + dz, top: 1, hut: 1, cx: o.x, cz: o.z }; }
  if (HOUSES[o.t]) { const all = !tops_ && windowAt(h, 99), p = all && (touch || tool?.order ? all : windowAt(h, 1)), g = !p && Math.abs(h.n[1]) < .5 && !tops_ && foot(h); if (g && h.y - g.y < NEAR) return { ...g, cx: at.cx, cz: at.cz }; return p ? { ...p, cx: at.cx, cz: at.cz } : { ...at, why: all ? 'Point at one of its windows.' : tops_ ? 'Nobody can stand there.' : 'Every window of this house is taken.' }; }
  if (STACK[o.t] && !tops_ && !flat() && rootOf(o).t === 'keep' && (h.n[1] < .5 || tops(o).roof)) { // into the keep: archers to a window, the others inside, as a reserve
    const g = h.n[1] < .5 && foot(h); if (g && h.y - g.y < NEAR) return { ...g, cx: at.cx, cz: at.cz }; const p = windowAt(h, tool?.men && MEN[tool.type]?.shot ? 99 : touch ? .9 : .7), q = p || inKeep(h); if (q) return { ...q, cx: at.cx, cz: at.cz, ...(!p && { face: { x: h.x, y: h.y, z: h.z, n: h.n } }) }; if (q === null) return { ...at, why: 'The keep is full.' };
  }
  if (STACK[o.t]) {
    const q = tops(o); if (!tops_ && (q.roof || h.n[1] < .5)) { const p = windowAt(h, touch ? q.roof ? 99 : 1.2 : tool?.order ? .7 : q.roof ? 1 : .7); if (p) return { ...p, cx: at.cx, cz: at.cz }; }
    const ground = h.n[1] < .5 && foot(h); if (q.roof && ground && h.y - ground.y < NEAR * 1.5) return { ...ground, cx: at.cx, cz: at.cz }; if (q.roof && !tops_ && windowAt(h, 99)) return { ...at, why: 'Point at one of its windows.' };
    if (q.roof) return { ...at, why: tops_ ? 'There is a roof in the way. Pick a tower without one.' : 'There is no free window here, and a roof on top.' }; if (q.floor.t === 'ruin' || stackKid(q.floor)?.t === 'ruin') return { ...at, why: 'Nobody can stand on a broken tower.' };
    const p = q.battle || q.floor, c = SIZE[cls(p)], lim = Math.min(...c) - .6, dy = q.battle ? .12 : partH(p), Y = footY(p) + dy; if (ground && !tops_ && h.y - ground.y < NEAR) return { ...ground, cx: at.cx, cz: at.cz };
    const e = h.y > Y ? through(Y) : h; let dx = e.x - p.x, dz = e.z - p.z; const l = Math.hypot(dx, dz); if (l > lim) { dx *= lim / l; dz *= lim / l; }
    return { x: p.x + dx, z: p.z + dz, y: Y, on: p.id, dy, cx: at.cx, cz: at.cz, ...face(h, Y) };
  }
  return { ...at, why: 'Nobody can stand there.' };
}
/* Red looks at the castle, blue looks away from it. With no castle, away from you. R adds to that. */
function facing(x, z) { const c = middle(), t = turn * TURN; if (!c) return Math.atan2(controls.target.x - camera.position.x, controls.target.z - camera.position.z) + t; return Math.atan2(c[0] - x, c[1] - z) + (side ? Math.PI : 0) + t; }
const mix = (i, n) => { if (!tool.block) return tool.type; let q = (i + .5) / n * 100; for (const [t, c] of tool.host) if ((q -= c) < 0) return t; return tool.host[0][0]; };
const wide = () => MEN[tool?.type]?.big || 0, flat = () => wide() || MEN[tool?.type]?.low, NOROOM = 'Nobody can stand there.', TROLL = () => wide() ? `A ${tool.n.toLowerCase()} needs open ground with room around it.` : `A ${(tool.n === '20 wolves' ? 'wolf' : tool.n).toLowerCase()} stays on the ground.`;
/* Where a fixed engine goes: the middle of a small tower, or looking straight out from a wall. */
function seatOf(p) {
  if (p.on) { const o = byId.get(p.on), lim = Math.max(0, Math.min(...SIZE[cls(o)]) - (tool.engine === 6 ? .75 : 1.95)), dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1, k = Math.min(1, lim / l), x = o.x + dx * k, z = o.z + dz * k; return { x, y: p.y, z, on: p.on, dy: p.dy, a: facing(x, z) }; }
  const a = facing(p.x, p.z); return { x: p.x, y: p.y, z: p.z, a: p.out === undefined ? a : Math.cos(a - p.out) >= 0 ? p.out : p.out + Math.PI };
}
const FLAT = 'Siege engines need open ground.', HIGH = 'Hot oil has to be up high: click the top of a gate, a wall or a tower.', low = p => tool.engine === 6 && !p.on && !(p.top && !p.hut);
function troopHover(ev) {
  const p = spot(ev, tool.block, !tool.men); ring.visible = false; dirty = true; if (!p) return army.preview();
  if (tool.fix) { if (p.why || low(p)) return say(p.why || HIGH, true); say(tipOf(tool)); if (p.face) return showAim(p.face); const q = seatOf(p); return showSpot(q.x, q.y, q.z, .95); }
  if (tool.engine !== undefined) { if (p.why || p.on || p.top) return say(FLAT, true); say(tipOf(tool)); return showSpot(p.x, p.y, p.z, tool.engine ? 1.5 : 2.2); }
  if (tool.march) return showSpot(p.x, p.y, p.z, .7);
  if (p.why) { say(p.why, true); return army.preview(); } if (p.face && !(p.on && flat())) { { const n = single(tool) && num > 1; say(words(p.ins ? `Click and ${n ? 'they wait' : 'he waits'} inside. The reserve comes out when a gate breaks.` : `Click and ${n ? 'they go' : 'he goes'} up there, to the top.`)); } army.preview(); return showAim(p.face); } say(tipOf(tool));
  if (tool.block) { const now = performance.now(); if (now - (troopHover.t || 0) < 60) return; troopHover.t = now; army.preview(army.block(p, tool.block, facing(p.x, p.z)), side); } else if ((p.on || p.top) && flat()) { army.preview(); say(TROLL(), true); } else if (num > 1 && !fill) { const now = performance.now(); if (now - (troopHover.t || 0) < 60) return; troopHover.t = now; const a = facing(p.x, p.z), l = army.group(p, num, tool.type, a); army.preview(l, side, tool.type, a); if (l.length < num) say(l.length ? `Only ${l.length} fit here.` : 'There is no room here.', true); } else { army.preview([p], side, tool.type, facing(p.x, p.z)); showSpot(p.x, p.y, p.z, .32 + wide()); }
}
function troopDown(ev) {
  const p = spot(ev, tool.block, !tool.men); if (!p) return;
  if (tool.fix) { if (p.why || low(p)) return say(p.why || HIGH, true); const b = snap(); if (!army.engine({ s: side, kind: tool.engine, ...seatOf(p) })) return say(p.on ? 'There is no room for another one up here.' : 'It does not fit here. Pick an open, dry spot.', true); army.placed(); record(b, 'troops'); countTroops(); return; }
  if (tool.engine !== undefined) { if (p.why || p.on || p.top) return say(FLAT, true); const b = snap(); if (!army.engine({ s: side, kind: tool.engine, x: p.x, y: p.y, z: p.z, a: facing(p.x, p.z) })) return say('It does not fit here. Pick an open, dry spot.', true); army.placed(); record(b, 'troops'); countTroops(); return; }
  if (tool.march) {
    const b = snap(), r = army.march(side, p.why || p.on ? { x: p.cx ?? p.x, z: p.cz ?? p.z } : p); if (!r) return say(army.count(side) ? 'Those on towers stay where they are.' : `There are no ${SIDES[side].toLowerCase()} soldiers. ${army.count(1 - side) ? `Switch the side to ${SIDES[1 - side]}, or place some` : 'Place some'} first.`, true); record(b, 'troops'); return;
  }
  if (p.why) return say(p.why, true);
  if (tool.block) { const b = snap(), a = facing(p.x, p.z), l = army.block(p, tool.block, a); let n = 0; l.forEach((q, i) => { if (army.add({ s: side, t: mix(i, l.length), x: q.x, y: q.y, z: q.z, a })) n++; }); if (!n) return say('There is no room here.', true); army.placed(); army.preview(); record(b, 'troops'); countTroops(); return; }
  if (num > 1 && !fill && !ev.shiftKey) { const b = snap(), a = facing(p.x, p.z), l = army.group(p, num, tool.type, a); let n = 0; for (const q of l) if (army.add({ s: side, t: tool.type, a, ...q })) n++; if (!n) return say(flat() ? TROLL() : 'There is no room here.', true); army.placed(); army.preview(); record(b, 'troops'); countTroops(); return n < num && say(`Only ${n} fit here.`); }
  stroke = { before: snap(), men: (ev.shiftKey || fill) && !p.on && !p.top ? 'area' : 'line', win: p.win, ins: p.ins, from: p, at: [p.x, p.z], ground: !p.on && !p.top, list: [] };
  if (stroke.men === 'line') { const ok = army.add({ s: side, t: tool.type, a: facing(p.x, p.z), ...p }); if (ok) { stroke.did = true; army.placed(); countTroops(); } else say(flat() ? TROLL() : NOROOM, true); }
}
function troopDrag(ev) {
  const s = stroke, p = spot(ev, s.ground, !s.win && !s.ins); if (s.ins) { const f = p?.ins && p.face; if (f && Math.hypot(f.x - (s.to || s.from.face).x, f.y - (s.to || s.from.face).y, f.z - (s.to || s.from.face).z) > .7 && army.add({ s: side, t: tool.type, ...p })) { s.to = f; s.did = true; army.placed(); countTroops(); } return; } if (!p || p.why || (!s.ground && !s.win && !p.on && !p.top)) return; /* a line along a wall stays up there */
  if (s.win) { if (p.win && army.add({ s: side, t: tool.type, ...p })) { s.did = true; army.placed(); countTroops(); } return; }   // from window to window
  if (s.men === 'area') {
    const v = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize(), dx = p.x - s.from.x, dz = p.z - s.from.z; s.list = army.area(s.from, -v.z, v.x, dx * -v.z + dz * v.x, v.x, v.z, dx * v.x + dz * v.z, tool.type); army.preview(s.list, side, tool.type, facing(s.from.x, s.from.z)); say(`${s.list.length} ${wide() ? tool.n.toLowerCase() + 's' : 'soldiers'}. Let go to place them.`); return;
  }
  const [x, z] = s.at, d = Math.hypot(p.x - x, p.z - z), S = .66 + wide() * 2, n = Math.floor(d / S); if (!n) return; let y = s.from.y;
  for (let i = 1; i <= n; i++) { const X = x + (p.x - x) * i * S / d, Z = z + (p.z - z) * i * S / d; if (s.ground) y = i === n ? p.y : heightAt(X, Z); else y = p.y; if (army.add({ s: side, t: tool.type, a: facing(X, Z), x: X, y, z: Z, ...(p.on && { on: p.on, dy: p.dy }) })) s.did = true; s.at = [X, Z]; }
  army.placed(); countTroops();
}
const armyMap = {
  scene, sun, cast, trace, STACK, BOX, boxOf, TURN, get objs() { return objs; }, get: id => byId.get(id), shapes, footY, onWall, wallChunks, dragLen, dragAng, hang, smash: o => wreck.smash(o), aflame: id => wreck.lit(id), flammable: o => wreck.burns(o), body: o => wreck.body(o), kindle: (...a) => wreck.kindle(...a), partH, posts, gateOf, hungBox, fit, covered: o => !STACK[o.t] || !!stackKid(o) /* nobody can stand on top */, redraw, say, changed, fx: () => wreck.fx, jolt: k => wreck.jolt(k), throw: (...a) => wreck.throw(...a), burn: (...a) => wreck.burn(...a), bang: (...a) => wreck.bang(...a), chip: (...a) => wreck.chip(...a), crush: (...a) => wreck.crush(...a), over: battleOver, raise(x, z) { const o = { id: nextId++, t: 'home', x, z, r: 0 }; objs.push(o); index(); redraw(); return o; }, lost: () => { fought ? tally() : countTroops(); }, wake() { dirty = true; }, shadows() { shadowDirty = true; lastShadow = 0; },
  calm: () => calm.matches, busy: () => !!stroke && !stroke.men && !stroke.order, watching: () => tab === 'Troops' && !stroke && !fought,
}, army = createArmy(armyMap);

// ---------- brushes ----------
function brushCells(x, z, fn) { const r = RAD[size]; for (let j = Math.floor(z - r + HZ); j <= Math.floor(z + r + HZ); j++) for (let i = Math.floor(x - r + HX); i <= Math.floor(x + r + HX); i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; if (size ? Math.hypot(i + .5 - HX - x, j + .5 - HZ - z) <= r : i === Math.floor(x + HX) && j === Math.floor(z + HZ)) fn(j * NX + i, i, j); } }
function dab(x, z) {
  const { lev, wat, ford, surf } = grid, s = stroke, id = tool.id; let box = null;
  if (id === 'river' && inside(x, z)) { s.w = Math.max(2, Math.min(s.w ?? 99, s.was[cellAt(x, z)])); }
  brushCells(x, z, (c, i, j) => {
    if (s.seen.has(c)) return; s.seen.add(c);
    if (id === 'raise') { if (wat[c]) { lev[c] = wat[c]; wat[c] = ford[c] = 0; } else lev[c] = Math.min(MAXL, lev[c] + stepBy); }
    else if (id === 'lower') { if (wat[c]) { if (wat[c] > 2) { wat[c]--; lev[c]--; } } else lev[c] = Math.max(2, lev[c] - stepBy); }
    else if (id === 'level') { lev[c] = s.level; wat[c] = ford[c] = 0; }
    else if (id === 'river') { wat[c] = Math.max(2, Math.min(s.w, s.was[c])); lev[c] = wat[c] - 1; ford[c] = 0; }   // never above the ground that was there, so it falls at a cliff
    else if (id === 'ford') { if (wat[c]) ford[c] = 1; }
    else { surf[c] = tool.surf; const n = marks.length; marks = marks.filter(m => m[1] > 5.5 + lev[c] || Math.hypot(m[0] - i - .5 + HX, m[2] - j - .5 + HZ) > 1); if (marks.length !== n) bakeSoot(marks); }
    box = box ? [Math.min(box[0], i), Math.min(box[1], j), Math.max(box[2], i), Math.max(box[3], j)] : [i, j, i, j];
  });
  if (!box) return; s.did = true;
  if (id === 'river') { const n = objs.length; objs = objs.filter(o => !(TREE[o.t] && o.t !== 'rock' && wat[cellAt(o.x, o.z)])); if (objs.length !== n) index(); }
  s.box = s.box ? [Math.min(s.box[0], box[0]), Math.min(s.box[1], box[1]), Math.max(s.box[2], box[2]), Math.max(s.box[3], box[3])] : box;
}
function plant(x, z) {
  const r = RAD[size], n = [1, 3, 9][size], gap = { rock: .8, tall: 2.2, oldoak: 3.4 }[tool.id] || 1;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, q = size ? Math.sqrt(Math.random()) * r : 0, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (!inside(X, Z) || (tool.id !== 'rock' && grid.wat[cellAt(X, Z)])) continue;
    if (objs.some(o => o.t === 'wall' ? (w => Math.hypot(w.x - X, w.z - Z) < wallOf(o).half + .78)(onWall(o, X, Z)) : !o.on && Math.hypot(o.x - X, o.z - Z) < (TREE[o.t] ? gap : (SIZE[o.t]?.[0] ?? FOOT[o.t] ?? .3) + .9))) continue;
    const o = { id: nextId++, t: tool.id, x: X, z: Z, r: Math.random() * 24, s: tool.id === 'rock' ? .15 + Math.random() * .5 : .75 + Math.random() * .4 }; objs.push(o); byId.set(o.id, o); stroke.did = stroke.parts = true;
  }
}
let lastFlush = 0;
function flush(now, force) { if (!stroke || (!force && now - lastFlush < 70)) return; if (stroke.box) { updateLand(...stroke.box); stroke.box = null; stroke.parts = true; } if (stroke.parts && (force || now - (stroke.pt || 0) > 160)) { stroke.pt = now; stroke.parts = false; redraw(); } lastFlush = now; }
function brushTo(ev) {
  // stay on the height where the stroke began, so ground rising under the mouse doesn't pull the brush away
  ptr.set(ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2); caster.setFromCamera(ptr, camera); const { origin: o, direction: q } = caster.ray, k = (stroke.y - o.y) / q.y; if (!(k > 0) || k > 400) return;
  const g = { x: o.x + q.x * k, z: o.z + q.z * k }, s = stroke, [px, pz] = s.at || [g.x, g.z], d = Math.hypot(g.x - px, g.z - pz), n = Math.max(1, Math.ceil(d / .5));
  if (tool.tree) { if (s.at && d < [1.1, 1.4, 2.5][size]) return showRing(g.x, g.z); plant(g.x, g.z); } else for (let i = 1; i <= n; i++) dab(px + (g.x - px) * i / n, pz + (g.z - pz) * i / n);
  if (d > .3 || !s.at) s.still = performance.now(); s.at = [g.x, g.z]; showRing(g.x, g.z);
}

// ---------- damage and fire (destroy.js) ----------
const wreck = createDestroy({
  scene, camera, mats, TURN, BOX, boxOf, get objs() { return objs; }, get marks() { return marks; }, evening: () => evening, get: id => byId.get(id), shapes, posts, up, fell: o => army.war.fell(o), cast, hungBox, fit, footY, partM, partH, cls, variant, variantGeo, kids, onWall, dragLen, dragAng, hang, redraw, changed,
  add(o) { o.id = nextId++; delete o._y; objs.push(o); byId.set(o.id, o); proxies = null; return o; },
  drop(list) { const ids = new Set(list.map(o => o.id)); objs = objs.filter(o => !ids.has(o.id)); index(); },
  soot: () => bakeSoot(marks), hit: (...a) => army.war.hit(...a), struck: (...a) => army.engines.struck(...a), stir: () => army.war.stir(), siege: () => army.war.on,
});

// ---------- the battle (battle.js) ----------
/* While `fought` holds the copy from before the battle, nothing is saved and nothing can be edited. */
let fought = null;
const lock = v => { $('dock').hidden = v; $('war').hidden = !v; $('maps').disabled = v; for (const [b, l] of [['undo', undo], ['redo', redo]]) $(b).disabled = v || !l.length; };
function startBattle() {
  if (stroke || fought) return; if (saveTimer) save(); fight(snap());
}
/* b: the table as it was. banner: the one they fight for, in fortress mode. */
function fight(b, banner) {
  fought = b; const no = army.war.begin(banner); if (no) { fought = null; return say(no, true); } report.badge(); $('all0').hidden = !!wave; $('holding').hidden = true; heldShown = -1; $('all1').textContent = wave ? 'Everyone' : 'All blue'; $('wavenow').hidden = !wave; $('wavenow').textContent = wave ? `Wave ${wave.n}` : '';
  const news = $('hint').textContent; showTab('Look'); setTool(ORDER); say(news); lock(true); $('ended').hidden = true; $('running').hidden = false; speed(1); showScore(true); tally();
}
const RATES = [1, 2, 4];
function speed(v) { const w = army.war; if (!w.on) return; if (v) { w.speed = v; w.paused = false; } else w.paused = !w.paused; $('pause').textContent = w.paused ? 'Go on' : 'Pause'; RATES.forEach(r => $('x' + r).setAttribute('aria-pressed', !w.paused && w.speed === r)); }
/* Who is left: every kind of soldier and engine on both sides, now and at the start. */
const score = { start: null, seen: '', open: true }, census = () => { const n = new Map(), add = (k, s) => { const r = n.get(k) || n.set(k, [0, 0]).get(k); r[s]++; }; for (const m of army.men) if (!m.dead && !(m.e && !m.e.dead)) add(m.t, m.s); for (const e of army.engines.list) if (!e.dead && !e.fire) add(100 + e.kind, e.s); return n; };
function showScore(begin) {
  const chief = k => k < 100 && !!MEN[k].hero, health = (k, s) => { const m = army.men.find(m => m.t === k && m.s === s && !m.dead); return m ? Math.max(1, Math.round(100 * (m.hp ?? MEN[k].hp) / MEN[k].hp)) : 0; };
  if (begin) { const n = census(); score.start = [...n].sort((a, b) => chief(b[0]) - chief(a[0]) || (a[0] > 99) - (b[0] > 99) || b[1][0] + b[1][1] - a[1][0] - a[1][1]); score.seen = ''; } $('score').hidden = !fought || !score.start; if (!fought || !score.start) return; const now = census(), rows = score.start.map(([k, l]) => [k, l, now.get(k) || [0, 0], chief(k) ? l.map((n, s) => n === 1 ? health(k, s) : -1) : 0]), key = JSON.stringify(rows); if (key === score.seen) return; score.seen = key;
  const cell = (tr, cls, n, of, hp) => { const td = document.createElement('td'); td.className = cls + (n ? '' : ' gone'); if (of && hp >= 0) { const b = document.createElement('b'); b.textContent = n ? `${hp}%` : 'fallen'; td.append(b); } else if (of) { const b = document.createElement('b'), i = document.createElement('small'); b.textContent = n; i.textContent = ` / ${of}`; td.append(b, i); } tr.append(td); };
  $('scores').tBodies[0].replaceChildren(...rows.map(([k, l, q, hp], i) => { const tr = document.createElement('tr'), th = document.createElement('th'), n = k > 99 ? ENAMES[k - 100] : MEN[k].n; if (i && ((k > 99 && rows[i - 1][0] < 100) || (!hp && rows[i - 1][3]))) tr.className = 'line'; if (hp) { tr.classList.add('hero'); tr.dataset.hero = k; tr.title = 'Click to pick this hero and look there'; } th.scope = 'row'; th.textContent = n[0].toUpperCase() + n.slice(1); tr.append(th); cell(tr, 'red', q[0], l[0], hp ? hp[0] : -1); cell(tr, 'blue', q[1], l[1], hp ? hp[1] : -1); return tr; }));
}
/* A click on a hero in that list picks him, if he is yours, and brings him into view. (Pressed, not clicked: the rows are made anew all the time.) */
$('scores').onpointerdown = ev => {
  const tr = ev.target.closest('tr[data-hero]'); if (!tr || !army.war.on || eyes.on) return; const cell = ev.target.closest('td'), t = +tr.dataset.hero, l = army.men.filter(m => m.t === t && !m.dead), s = cell?.className.startsWith('red') ? 0 : cell?.className.startsWith('blue') ? 1 : l.some(m => m.s === 1) ? 1 : 0, own = l.filter(m => m.s === s); if (!own.length) return say(l.length ? 'That side has no such hero.' : `The ${MEN[t].n.toLowerCase()} has fallen.`, true);
  const m = own.find(m => !army.war.orders.picked.has(m)) || own[0], at = new THREE.Vector3(m.x, m.y + .5, m.z), off = camera.position.clone().sub(controls.target); off.setLength(Math.min(off.length(), 30)); if (!theirSide(s)) setPicked([m]); go(at.clone().add(off).toArray(), at.toArray());
};
$('scorekey').onclick = () => { score.open = !score.open; $('scores').hidden = !score.open; $('scorekey').setAttribute('aria-expanded', score.open); $('scorekey').lastElementChild.textContent = score.open ? 'Hide' : 'Show'; };
function tally() { showScore(); [0, 1].forEach(s => { $('left' + s).textContent = army.men.reduce((n, m) => n + (m.s === s && !m.dead), 0); }); showPicked(); }
function battleOver(r) {
  eyes.leave(); if (wave) return waveOver(r); $('resetwar').textContent = 'Reset the table'; $('keepwar').textContent = 'Keep the ruins'; if (stroke) endStroke(true); setTool(null); tally(); const [a, b] = r.start, line = `Red has ${r.left[0]} of ${a} left, Blue has ${r.left[1]} of ${b}.`; $('running').hidden = true; $('ended').hidden = false;
  $('result').textContent = r.winner >= 0 ? (r.winner === r.holder ? `${SIDES[r.winner]} holds the castle.` : r.keep ? `The keep is lost. ${SIDES[r.winner]} takes the castle!` : r.holder >= 0 ? `${SIDES[r.winner]} takes the castle!` : `${SIDES[r.winner]} wins.`) : r.winner === -1 ? 'Nobody is left.' : r.winner === -2 ? (r.holder >= 0 ? `${SIDES[r.holder]} holds the castle. Nobody can reach the other side any more.` : 'Nobody can reach the other side any more.') : 'Stopped.'; say(line); report.show(r, army.war.book.data, $('result').textContent, false);
}
function endBattle(keep) {
  const b = fought; if (!b || army.war.on) return; fought = null; lock(false); report.hide(); $('score').hidden = true; if (wave) return endWave(b, keep);
  if (keep) { army.war.close(); record(b, JSON.stringify(objs, clean) === b.o && JSON.stringify(marks) === b.k ? 'troops' : 'damage'); say('The ruins stay. Undo brings back the table from before the battle.'); } else { restore(b); clearGhost(); changed(); say('Back to how it was before the battle.'); }
}

// ---------- fortress mode (waves.js) ----------
const home = () => objs.find(o => o.t === 'home'), campFlags = []; let scouting = 0;
function campShow(l) { for (const c of l) if (!campFlags[l.indexOf(c)]) { const g = new THREE.Group(); for (const [k, q] of Object.entries(capture(() => marker(0)))) { const m = new THREE.Mesh(q, mats[k]); m.castShadow = true; g.add(m); } g.scale.setScalar(2); scene.add(g); campFlags.push(g); } campFlags.forEach((g, i) => { g.visible = i < l.length; if (g.visible) g.position.set(l[i].x, heightAt(l[i].x, l[i].z), l[i].z); }); shadowDirty = dirty = true; }
const scoutSoon = () => { clearTimeout(scouting); scouting = setTimeout(scout, 120); };
/* Works out the next wave, shows where it gathers and says what is coming. */
function scout() {
  clearTimeout(scouting); const e = $('fortinfo'); if (!e || fought || tab !== 'Fortress') return null; const h = home(), own = army.count(1), gone = fort.gone.length, v = compose(fort.n, fort.style, fort.level, { walls: objs.some(o => o.t === 'wall'), gates: objs.some(o => o.t === 'gate'), tall: objs.some(o => o.t === 'wall' && o.g), burns: objs.some(o => o.m === 1 || o.t === 'cottage' || o.t === 'townhouse' || o.t === 'roundhall' || o.t === 'roundhouse' || o.t === 'gallery' || o.t === 'infirmary' || o.t === 'barracks') });
  $('come').textContent = fort.n > 1 ? `Let wave ${fort.n} come` : 'Let them come'; $('again').hidden = fort.n < 2; $('repair').disabled = !whole && !gone; const size = v.men.reduce((n, q) => n + q[1], 0), spots = h ? camps(army, armyMap, h, fort.n, fort.seed, size) : []; if (v.engines.includes(7)) { for (const c of spots) c.tow = army.engines.room4(c.k); if (spots.length && !spots.some(c => c.tow)) v.engines = v.engines.map(k => k === 7 ? 0 : k); }   // no place for a siege tower: one more ladder instead
  campShow(spots);
  const red = army.count(0), best = fort.best ? ` Waves beaten so far: ${fort.best}.` : ''; e.textContent = words(!h ? 'You defend with Blue, the computer attacks with Red. Start with your banner: if they hold it for 20 seconds, the castle is lost.' : !own ? gone ? 'All your men fell. Repair everything brings them back, or place new ones under Troops.' : 'Now place your own men: Troops, side Blue. There is no limit.' : `Wave ${fort.n}, ${v.who}, gathers at the red flag${spots.length > 1 ? 's' : ''}: ${roll(v)}.${spots.cut ? ' No road leads to your banner, so they need a ladder or a hole in a wall.' : ''}${red ? ` The ${red} red soldiers on the table join them.` : ''}${best}${gone ? ` ${gone} of your men fell in the last wave.` : ''}`); return { h, v, spots };
}
function startWave() {
  if (stroke || fought) return; const s = scout(); if (!s) return; if (!s.h) return say('Place your banner first: click Your banner, then a spot on the table.', true); if (!army.count(1)) return say('You have no soldiers yet. Place some under Troops, with the side set to Blue.', true);
  if (saveTimer) save(); army.halt(0); army.halt(1); const b = snap(); let i = 0; for (const m of army.men) m.no = m.e ? -1 : i++; for (const e of army.engines.list) e.no = e.foot ? -1 : i++;
  campShow([]); if (!s.spots.length || !muster(army, s.v, s.spots)) { restore(b); return say('There is no room for an army near the edge of the table. Leave some open ground there.', true); }
  army.placed(); wave = { n: fort.n }; fight(b, s.h); if (!fought) { wave = null; restore(b); return; } say(`Wave ${fort.n} is coming: ${roll(s.v)}. Keep them away from your banner.`);
}
/* How long they have held the banner, next to the other numbers. */
let heldShown = -1;
function showHold() { const f = army.war.on && army.war.fort, v = f && f.hold > 0 ? Math.ceil(army.war.HOLD - f.hold) : -1; if (v === heldShown) return; heldShown = v; $('holding').hidden = v < 0; $('holding').textContent = `They hold your banner. ${v} s left`; }
function waveOver(r) {
  if (stroke) endStroke(true); setTool(null); tally(); showHold(); const n = wave.n, won = wave.won = r.winner === 1, t = Math.round(r.t), time = t < 60 ? `${t} seconds` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} minutes`; if (won) fort = { ...fort, best: Math.max(fort.best, n) };
  $('running').hidden = true; $('ended').hidden = false; $('result').textContent = won ? `Wave ${n} is beaten.` : r.winner === -3 ? 'Stopped.' : `Your castle fell to wave ${n}.`; $('resetwar').textContent = `Try wave ${n} again`; $('keepwar').textContent = won ? `On to wave ${n + 1}` : 'Keep the ruins';
  say(won ? `${r.left[1]} of your ${r.start[1]} men are still standing after ${time}.` : r.winner === -3 ? 'Try again, or keep everything as it is now.' : r.taken ? `They held your banner for ${army.war.HOLD} seconds. You lasted ${time}.` : `None of your men are left. You lasted ${time}.`); report.show(r, army.war.book.data, $('result').textContent, true);
}
/* keep: whoever lived goes back to his post, and the attackers are gone. */
function endWave(b, keep) {
  const won = wave.won, n = wave.n; wave = null; if (!keep) { const best = fort.best; restore(b); fort = { ...fort, best: Math.max(best, fort.best) }; clearGhost(); changed(); showTab('Fortress'); return say(`Back to how it was before wave ${n}.`); }
  const up = new Set([...army.men.filter(m => !m.dead).map(m => m.no), ...army.engines.list.filter(e => !e.dead && !e.fire).map(e => e.no)]), mine = b.m.map((r, i) => [r, up.has(i)]).filter(([r]) => r[0] === 1); army.war.close(); army.station(mine.filter(q => q[1]).map(q => q[0]));
  fort = { ...fort, n: won ? n + 1 : n, gone: [...fort.gone, ...mine.filter(q => !q[1]).map(q => q[0])].slice(-1500) }; record(b, JSON.stringify(objs, clean) === b.o && JSON.stringify(marks) === b.k ? 'troops' : 'damage'); showTab('Fortress'); say(`${won ? `Your men are back at their posts.` : 'The ruins stay.'} Repair everything, or change what you like, then let wave ${fort.n} come.`);
}
/* The castle from before the damage, and the fallen back at their posts. Men and parts that came later stay. */
function repair() { if (!whole && !fort.gone.length) return; const b = snap(); restore({ ...(whole || b), m: [...b.m, ...fort.gone], f: { ...fort, gone: [] } }); army.station(army.save()); undo.push(b); redo.length = 0; clearGhost(); changed(); scout(); say('Everything is repaired, and the fallen are back. Undo takes it back.'); }

$('pause').onclick = () => speed(0); RATES.forEach(r => { $('x' + r).onclick = () => speed(r); }); $('stopwar').onclick = () => army.war.stop(); $('resetwar').onclick = () => endBattle(false); $('keepwar').onclick = () => endBattle(true);

// ---------- orders in a battle (orders.js) ----------
/* Works like any other tool: one finger or the left button picks and points, the right button or two fingers move the view. */
const ORDER = { id: 'order', n: 'Orders', order: 1, tip: 'Drag a box round your men, or double-click one to take all of his kind nearby. Then click where they should go or what they should attack.' };
const spotV = new THREE.Vector3(), picked = () => [...army.war.orders.picked].filter(m => !m.dead), theirSide = s => !!wave && s === 0;
/* A crew is always picked as a whole. */
function setPicked(l) { const all = new Set(l); for (const m of l) m.e?.crew.forEach(q => all.add(q)); army.war.orders.pick(all); showPicked(); army.draw(); }
function showPicked() {
  const l = picked(), n = new Map(), add = (k, v = 1) => n.set(k, (n.get(k) || 0) + v); $('orders').hidden = !army.war.on; { const own = army.war.eyes.own, a = army.war.on && own.man(false), f = army.war.on && own.man(true), c = army.war.on && !a && captain(), t = a ? `Be ${own.who(a).name}` : c ? `Be the ${MEN[c.t].n.toLowerCase()}` : 'Be an archer', u = f ? `Be ${own.who(f).name}` : 'Be a fighter'; if ($('beone').textContent !== t) $('beone').textContent = t; if ($('befight').textContent !== u) $('befight').textContent = u; } for (const m of l) if (!m.e) add(MEN[m.t].n); for (const e of new Set(l.map(m => m.e).filter(Boolean))) add(ENAMES[e.kind]);
  const names = [...n].sort((a, b) => b[1] - a[1]), text = names.slice(0, 3).map(([k, v]) => `${v} ${v > 1 ? many(k) : k.toLowerCase()}`).join(', ') + (names.length > 3 ? ` and ${names.slice(3).reduce((a, [, v]) => a + v, 0)} more` : '');
  $('picked').textContent = l.length ? text : words('Nobody picked. Drag a box round your men, or double-click one.'); for (const b of ['fallback', 'ownway', 'letgo']) $(b).disabled = !l.length; showPowers(l);
}
/* A button for the power of every kind of hero among them. They stay the same buttons as long as the same kinds are picked. */
function showPowers(l) {
  const kinds = [...new Set(l.filter(m => MEN[m.t].hero).map(m => m.t))].slice(0, 4), box = $('powers'), key = kinds.join(); box.hidden = !kinds.length; if (box.dataset.for !== key) { box.dataset.for = key; box.replaceChildren(...kinds.map((t, i) => { const b = document.createElement('button'); b.className = 'power'; b.dataset.t = t; b.title = `${MEN[t].n}${i ? '' : ', key G'}`; b.onclick = () => { usePower(t); b.blur(); }; return b; })); }
  for (const b of box.children) { const t = +b.dataset.t, n = Math.ceil(Math.min(...l.filter(m => m.t === t).map(m => army.war.heroes.left(m))) - .05), text = POWERS[MEN[t].hero].n + (n > 0 ? ` ${n} s` : ''); if (b.textContent !== text) b.textContent = text; b.disabled = n > 0; }
}
function usePower(t) { const W = army.war, l = picked().filter(m => m.t === t).sort((a, b) => W.heroes.left(a) - W.heroes.left(b)); if (!W.on || !l.length) return; const no = W.heroes.use(l[0]); if (no) say(no, true); army.draw(); showPicked(); }
function orderDown(ev) { if (army.war.on) stroke = { order: 1, x: ev.clientX, y: ev.clientY, X: ev.clientX, Y: ev.clientY, ev, more: ev.shiftKey }; }
function orderDrag(ev) {
  const s = stroke; s.X = ev.clientX; s.Y = ev.clientY; if (!s.box && Math.hypot(s.X - s.x, s.Y - s.y) < 7) return; s.box = true; ring.visible = false; dirty = true;
  Object.assign($('pickbox').style, { left: Math.min(s.x, s.X) + 'px', top: Math.min(s.y, s.Y) + 'px', width: Math.abs(s.X - s.x) + 'px', height: Math.abs(s.Y - s.y) + 'px' }); $('pickbox').hidden = false;
}
let lastTap = null;
function orderUp(s) {
  const W = army.war, sel = picked(), side0 = sel[0]?.s, more = l => s.more ? [...sel.filter(m => m.s === l[0].s), ...l] : l; if (!W.on) return;
  if (s.box) {
    const a = [Math.min(s.x, s.X), Math.min(s.y, s.Y), Math.max(s.x, s.X), Math.max(s.y, s.Y)], by = [[], []];
    for (const m of army.men) { if (m.dead || theirSide(m.s)) continue; spotV.set(m.x, m.y + (m.big ? 1.1 : .45), m.z).project(camera); const x = (spotV.x + 1) / 2 * innerWidth, y = (1 - spotV.y) / 2 * innerHeight; if (spotV.z < 1 && x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3]) by[m.s].push(m); }
    const l = side0 !== undefined && by[side0].length ? by[side0] : by[by[0].length > by[1].length ? 0 : 1]; if (!l.length) return setPicked([]); setPicked(more(l)); return;
  }
  const t = overMan(s.ev); if (t) {
    const crew = t.crew ? t.crew : [t];
    if (!sel.length || t.s === side0) {
      if (theirSide(t.s)) return say('Those are the enemy. Pick some of your own men first.', true); const now = performance.now(), again = lastTap && now - lastTap.at < 420 && lastTap.s === t.s && Math.hypot(lastTap.x - t.x, lastTap.z - t.z) < 1.5; lastTap = { at: now, s: t.s, x: t.x, z: t.z };
      if (again) { const near = q => q.s === t.s && Math.hypot(q.x - t.x, q.z - t.z) < 15; setPicked(more(t.crew ? army.engines.list.filter(e => e.kind === t.kind && near(e)).flatMap(e => e.crew) : army.men.filter(m => !m.dead && !m.e && m.t === t.t && near(m)))); } else if (crew.length) setPicked(more(crew)); return;
    }
    // a ladder that stands against a wall: hold the top of it
    if (t.crew && t.st === 'up') return command(sel, { kind: 'go', x: t.site.tx, z: t.site.tz, y: t.site.top });
    return command(sel, { kind: 'hit', x: t.x, y: t.y, z: t.z, e: t.crew ? t : null, prey: t.crew ? [...t.crew] : army.men.filter(m => m.s === t.s && !m.dead && m.on === t.on && Math.hypot(m.x - t.x, m.z - t.z) < 3 && Math.abs(m.y - t.y) < 1.6) });
  }
  if (!sel.length) return; const p = spot(s.ev), h = pick(s.ev, o => !TREE[o.t] && !LIGHT[o.t] && !['banner', 'flag', 'home', 'rubble', 'snag', 'stakes', 'pit'].includes(o.t)); if (!p) return;
  const o = h?.o && up(h.o) ? gateOf(h.o) : h?.o, r = o && STACK[o.t] ? rootOf(o) : null, site = o && o.t !== 'bridge' && o.t !== 'stairs' ? { o, x: h.x, y: h.y, z: h.z } : null;
  const b = h?.o?.t === 'postern' ? h.o : null; if (b?.sh && !b.br && W.theirs(b, side0)) return command(sel, { kind: 'gate', id: b.id, gate: b.id, x: p.x, z: p.z, site: null });
  if (r?.t === 'gate' && r.sh && !r.br && W.theirs(r, side0)) return command(sel, { kind: 'gate', id: r.id, gate: r.id, x: p.x, z: p.z, site });
  command(sel, p.why ? { kind: 'go', x: p.cx ?? p.x, z: p.cz ?? p.z, site } : { kind: 'go', x: p.x, y: p.y, z: p.z, ...(p.on && { on: p.on }), ...(p.win && { win: 1 }), ...(p.top && { out: p.out }), site });
}
const WHYNOT = { marsh: 'The marsh is in the way. It cannot go through there.', cover: 'A rolling shield only keeps arrows off. Click the ground where it should stand.', fixed: 'It stays where it stands. Click an enemy and it shoots there, if it can.', ground: 'Siege engines need open ground they can roll to.', men: 'A ram breaks gates, and a ladder or a siege tower goes against a wall. Click one of those.', busy: 'That one cannot be moved any more.' };
function command(l, c) {
  const r = army.war.orders.give(l, c); army.draw(); showPicked(); if (!r) return; const paused = army.war.paused ? ' Press Go on when you are ready.' : ''; if (r.dig && r.dig === r.men) return say((c.gate ? 'They go and blow up that gate.' : 'They go for that piece of the wall.') + paused);
  if (!r.men && !r.works) return say(words(WHYNOT[r.no[0]] || ''), true); const all = r.short === r.men;
  if (r.short && c.kind !== 'hit') say(`${all ? 'There is no way there yet' : `${r.short} of them have no way there yet`}, so they go as close as they can.${paused}`); else if (r.short && all) say(`They cannot reach that yet. Archers shoot if they can, the others go as soon as there is a way.${paused}`);
  else say(({ go: 'They go there and hold that place.', back: 'They fall back and hold.', hit: 'They go for that.', gate: 'They go for the gate.', free: 'They decide for themselves again.' })[c.kind] + paused);
}
$('fallback').onclick = () => { const l = picked(); if (l.length) command(l, { kind: 'back', ...army.war.refuge(l[0].s) }); }; $('ownway').onclick = () => { const l = picked(); if (l.length) command(l, { kind: 'free' }); }; $('letgo').onclick = () => setPicked([]);
[0, 1].forEach(s => { $('all' + s).onclick = () => setPicked(army.men.filter(m => m.s === s && !m.dead)); });

// ---------- playing one man yourself (eyes.js, blade.js) ----------
const eyes = createView(army.war.eyes, { camera, controls, scene, army, cast, lens, say, calm: () => calm.matches, touch: () => touch, start() { tween = null; keys.clear(); dropFinger(); setPicked([]); if (army.war.speed > 1) speed(1); camera.near = .03; ring.visible = false; }, end(b) { camera.near = .5; lens(); camera.up.set(0, 1, 0); const from = camera.position.clone(), d = new THREE.Vector3().subVectors(b.t, b.p); go(b.p.toArray(), b.t.toArray()); if (tween) { tween.p0 = from; tween.t0 = from.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()), d.length() * .3); } army.draw(); dirty = true; } });
/* What the castle has, for the advice in the report. */
const report = createReport({ own: army.war.eyes.own, SIDES, say, busy: () => army.war.on, things() { const t = k => objs.some(o => o.t === k), s = army.war.over?.holder; return { oil: army.engines.list.some(e => e.kind === 6), mason: army.men.some(m => m.s === s && MEN[m.t].aid === 'mason'), lift: objs.some(o => o.lift), tall: objs.some(o => o.t === 'wall' && o.g), gallery: t('gallery') }; } });
/* fight: a fighter, not an archer. Somebody you picked goes first, whatever he is. */
const yours = () => picked()[0]?.s ?? (wave ? 1 : Math.max(0, army.war.holder));
/* The hero with a bow you could be: among the men you picked, else on your side, else (not in a wave) on the other. */
function captain() { const l = picked(), s = yours(), ok = m => !m.dead && MEN[m.t].hero && MEN[m.t].shot && !MEN[m.t].shot.fire, c = l.filter(ok); if (c.length || l.length) return c[0] || null; const a = army.men.filter(m => ok(m) && (m.s === s || !wave)); return a.find(m => m.s === s && army.war.eyes.can(m)) || a.find(m => army.war.eyes.can(m)) || a.find(m => m.s === s) || a[0] || null; }
let soon = null; /* the captain you asked for, who is on the stairs of a tower */
function await1() { const { c, t } = soon; if (!army.war.on || eyes.on) soon = null; else if (army.war.eyes.can(c)) { soon = null; eyes.enter(c.s, c); } else if (c.dead || army.war.t > t) { soon = null; playOne(false, true); } }
function playOne(fight, now) { if (!army.war.on || eyes.on) return; const l = picked(), old = l.length ? null : army.war.eyes.own.man(!!fight); if (old && army.war.eyes.can(old)) return void eyes.enter(old.s, old, fight); const c = fight ? null : captain(); soon = null; if (c && !now && !army.war.paused && !army.war.eyes.can(c)) { soon = { c, t: army.war.t + 4 }; return say(`Your ${MEN[c.t].n.toLowerCase()} is on the stairs. One moment.`); } const one = c && army.war.eyes.can(c) ? c : l.find(m => army.war.eyes.can(m)), s = one ? one.s : yours(); let no = eyes.enter(s, one, fight); if (no && !l.length && !wave) no = eyes.enter(1 - s, null, fight); if (no) say(no, true); }
$('beone').onclick = () => { $('beone').blur(); playOne(false); }; $('befight').onclick = () => { $('befight').blur(); playOne(true); };

// ---------- mouse and keys ----------
function press(ev) {
  if (ev.button !== 0 || !tool || stroke) return; lastEv = lastAt = ev; if (tool.order) { orderDown(ev); if (stroke) try { canvas.setPointerCapture(ev.pointerId); } catch {} return; } if (tool.wreck) return strike(ev);
  if (tool.men || tool.march || tool.engine !== undefined) { troopDown(ev); if (stroke) try { canvas.setPointerCapture(ev.pointerId); } catch {} return; }
  if (tool.land || tool.tree) { const g = pick(ev, () => false); if (!g) return; const c = cellAt(g.x, g.z); stroke = { before: snap(), y: g.y, seen: new Set(), level: grid.wat[c] || grid.lev[c], was: grid.lev.map((l, i) => grid.wat[i] || l) }; brushTo(ev); flush(performance.now(), true); }
  else if (tool.del) { const m = overMan(ev), o = m ? null : pick(ev)?.o; stroke = { before: snap(), man: !!m }; if (m) { army.drop([m]); stroke.did = true; } else if (o) { remove(o); stroke.did = true; } showDoomed(null); ring.visible = false; }
  else if (tool.drag) { const p = plan(ev); if (p) stroke = { before: snap(), from: p.at }; }
  else { const p = plan(ev); if (p?.ok) { const b = snap(); place(p); record(b); clearGhost(); if (p.note) say(p.note); else if (LIGHT[tool.id] && !evening) say('Placed. Press Evening at the top to see it glow.'); } else showGhost(p); return; }
  if (stroke) try { canvas.setPointerCapture(ev.pointerId); } catch {}
}
function drag(ev) {
  lastEv = ev; if (!tool || (ev.buttons & 6)) return;
  if (!stroke) return hover(ev);
  if (stroke.order) return orderDrag(ev);
  if (stroke.men) return troopDrag(ev);
  if (tool.del && (stroke.man || !stroke.did)) { const m = overMan(ev); if (m) { army.drop([m]); stroke.man = stroke.did = true; } if (stroke.man) return; }
  if (tool.land || tool.tree) brushTo(ev); else if (tool.del) { const o = pick(ev)?.o; if (o && (TREE[o.t] || o.t === 'stakes' || o.t === 'pit')) { remove(o); stroke.did = true; } else showDoomed(o); } else showGhost(plan(ev));
}
function endStroke(cancel) {
  const s = stroke; if (!s) return;
  if (s.order) { stroke = null; $('pickbox').hidden = true; if (!cancel) orderUp(s); return; }
  if (s.men) { if (s.men === 'area' && !cancel && s.list.length) { for (const q of s.list) army.add({ s: side, t: tool.type, a: facing(q.x, q.z), ...q }); army.placed(); s.did = true; countTroops(); say(tipOf(tool)); } army.preview(); stroke = null; if (s.did) record(s.before, 'troops'); return; }
  if (s.man) { stroke = null; record(s.before, 'troops'); return; }
  if (tool.land || tool.tree) flush(performance.now(), true);
  else if (tool.drag && !cancel && current?.ok) { const p = current; place(p); s.did = true; }
  stroke = null; if (s.did) record(s.before); if (tool.drag) { flip = false; clearGhost(); }
}

/* Fingers. One uses the tool, two only move the view. So a finger that draws waits until it has moved a little or rested a moment, in case a second
   one follows; single things are placed when the finger lifts, so you can aim first. A second finger that comes too late takes back what was begun. */
const SLIP = 9, REST = 150, LATE = 350, down = new Map(), draws = t => !!(t.order || t.land || t.tree || t.drag || t.del || (single(t) && (num === 1 || fill)));
let finger = null, lastAt = null, bent = 0;
function begin(f) { if (f.begun || finger !== f) return; clearTimeout(f.timer); f.begun = true; press(f.ev); if (stroke) stroke.t0 = performance.now(); if (stroke && tool.drag) showGhost(plan(f.ev)); }
function dropFinger() {
  const f = finger; if (!f) return; finger = null; clearTimeout(f.timer); const s = stroke, later = redo.slice(); endStroke(true); lastEv = null; clearGhost();
  if (s?.did && performance.now() - s.t0 < LATE) { restore(undo.pop()); redo.push(...later); changed(); countTroops(); } if (tool && !tool.order) say(tipOf(tool));
}
/* Two fingers slide and pinch through OrbitControls; turning them turns the table along. */
const between = () => { const [a, b] = [...down.values()]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
function twist(d) { d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(bent) < .14) { bent += d; return; } camera.position.sub(controls.target).applyAxisAngle(camera.up, d).add(controls.target); dirty = true; }
canvas.addEventListener('pointerdown', ev => {
  if (ev.pointerType !== 'touch') return press(ev);
  if (ev.isPrimary) down.clear(); down.set(ev.pointerId, [ev.clientX, ev.clientY]); bent = 0; if (down.size > 1) return dropFinger(); if (!tool || stroke) return;
  const f = finger = { id: ev.pointerId, ev, begun: false }; if (draws(tool)) f.timer = setTimeout(begin, REST, f); else { lastEv = ev; hover(ev); }
});
canvas.addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'touch') return drag(ev); if (!down.has(ev.pointerId)) return;
  const two = down.size === 2, was = two && between(); down.set(ev.pointerId, [ev.clientX, ev.clientY]); if (two) return twist(between() - was);
  const f = finger; if (f?.id !== ev.pointerId) return; if (!draws(tool)) { lastEv = ev; return hover(ev); }
  if (!f.begun) { if (Math.hypot(ev.clientX - f.ev.clientX, ev.clientY - f.ev.clientY) < SLIP) return; begin(f); } drag(ev);
});
canvas.addEventListener('pointerup', ev => {
  if (ev.pointerType !== 'touch') { if (ev.button === 0) endStroke(); return; }
  down.delete(ev.pointerId); bent = 0; const f = finger; if (f?.id !== ev.pointerId) return; if (draws(tool)) { begin(f); endStroke(); } else press(ev); finger = null;
});
canvas.addEventListener('pointercancel', ev => { if (ev.pointerType !== 'touch') return endStroke(true); down.delete(ev.pointerId); if (finger?.id === ev.pointerId) dropFinger(); });
canvas.addEventListener('pointerleave', () => { if (!stroke) { lastEv = null; clearGhost(); } }); canvas.addEventListener('contextmenu', ev => ev.preventDefault());
const keys = new Set();
addEventListener('keydown', ev => {
  if (document.querySelector('dialog[open]') || ev.target.matches?.('input')) return; const k = ev.key.toLowerCase();
  if ((ev.ctrlKey || ev.metaKey) && (k === 'z' || k === 'y')) { ev.preventDefault(); k === 'y' || ev.shiftKey ? step(redo, undo) : step(undo, redo); return; }
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (fought && (k === ' ' || '124'.includes(k))) { if (ev.target.tagName !== 'BUTTON' || k !== ' ') { ev.preventDefault(); speed(k === ' ' ? 0 : +k); } return; }
  if (fought) { if (k === 'escape') setPicked([]); else if (k === 'f') $('fallback').click(); else if (k === 'g') $('powers').firstElementChild?.click(); else if (k === 'e' || k === 'r') playOne(k === 'r'); }
  if (k === 'escape') { if (stroke && tool.drag) { stroke = null; clearGhost(); } else if (!stroke && !fought) tab === 'Remove' ? showTab('Look') : setTool(null); }
  else if (k === 'r' && tool && !tool.order) { turnTool(ev.shiftKey, lastEv); if (lastEv) stroke?.from && tool.drag ? showGhost(plan(lastEv)) : refreshGhost(); }
  else if ('wasd'.includes(k) || k.startsWith('arrow')) keys.add(k);
});
/* Turns what the tool places. at: where it would go, because on a wall a gate or stairs can only face one way or the other. Says whether it went all the way round. */
function turnTool(back, at) {
  if (tool.men || tool.engine !== undefined) { turn = (turn + (back ? 21 : 3)) % 24; troopHover.t = 0; return false; } if (tool.drag) { flip = !flip; return true; }
  const round = ['stairs', 'gate', 'gatehouse'].includes(tool.id) && !!at && !!pick(at, o => o.t === 'wall')?.o; turn = (turn + (round ? 12 : 1) * (back ? 23 : 1)) % 24; return round;
}
/* The Turn button. Shows the result where you last used the tool, or in the middle of the view. True: holding the button may go on. */
function turnNow() {
  if (!turns(tool)) return false; const at = lastEv || lastAt || { clientX: innerWidth / 2, clientY: innerHeight * .42 }, round = turnTool(false, at);
  if (tool.drag) { if (stroke) showGhost(plan(at)); say(tool.id === 'stakes' ? flip ? 'Swapped: the stakes point towards the castle.' : 'The stakes point away from the castle again.' : flip ? 'Swapped: the next wall has its outer side the other way.' : 'The next wall has its usual outer side again.'); return false; }
  if (tool.men || tool.engine !== undefined) { if (!stroke) hover(at); } else { const p = plan(at); p?.ok ? showGhost(p) : clearGhost(); }
  say(round ? 'Turned round.' : `Turned to ${turn * 15}°.`); return !round;
}
addEventListener('keyup', ev => keys.delete(ev.key.toLowerCase())); addEventListener('blur', () => keys.clear());
$('undo').onclick = () => step(undo, redo); $('redo').onclick = () => step(redo, undo); $('evening').onclick = () => { setLight(!evening); changed(); };

// ---------- maps window ----------
function listMaps() {
  const t = $('maplist'); t.textContent = '';
  for (const m of maps) {
    const row = t.insertRow(), name = document.createElement('input'), b = (l, f) => { const q = document.createElement('button'); q.textContent = l; q.onclick = f; cells.append(q); return q; };
    name.type = 'text'; name.value = m.name; name.maxLength = 60; name.setAttribute('aria-label', 'Map name'); name.onchange = () => { m.name = name.value.trim() || m.name; name.value = m.name; if (m === cur) $('mapname').textContent = m.name; save(); }; row.insertCell().append(name);
    const when = row.insertCell(); when.textContent = m === cur ? 'Open now' : new Date(m.t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); const cells = row.insertCell();
    if (m !== cur) b('Open', () => { try { openMap(m); $('dlg').close(); } catch { when.textContent = 'Could not be read'; } });
    const text = () => m === cur ? pack() : JSON.parse(localStorage.getItem(mapKey(m.id))), copy = f => () => { try { f(); listMaps(); } catch { when.textContent = 'Could not be copied'; } };
    b('Copy', copy(() => adopt(m.name + ' copy', text(), m.s || 0))); if ((m.s || 0) < SIZES.length - 1) b('Copy to a bigger table', copy(() => adopt(m.name + ' ' + SIZES[(m.s || 0) + 1][0].toLowerCase(), widen(text(), m.s || 0), (m.s || 0) + 1)));
    b('Save file', () => { const d = m === cur ? pack() : JSON.parse(localStorage.getItem(mapKey(m.id))); d.name = m.name; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' })); a.download = m.name.replace(/[^\w -]+/g, '') + '.castle.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
    if (m !== cur) { const q = b('Delete', () => { if (q.textContent === 'Delete') { q.textContent = 'Really delete?'; return; } maps = maps.filter(x => x !== m); localStorage.removeItem(mapKey(m.id)); save(); listMaps(); }); }
  }
}
$('kind').onchange = () => { kind = +$('kind').value; drawStats(); }; $('onenormal').onclick = () => { walk(stats.reset(kind)); drawStats(); changed(); }; $('allnormal').onclick = () => { walk(stats.reset()); drawStats(); changed(); }; $('closenumbers').onclick = () => $('numbers').close();
$('maps').onclick = () => { if (saveTimer) save(); listMaps(); $('dlg').showModal(); }; $('close').onclick = () => $('dlg').close();
$('newcliff').onclick = () => { $('dlg').close(); makeNew('cliff', 0); }; $('newhill').onclick = () => { $('dlg').close(); makeNew('hill', 1); }; $('newelven').onclick = () => { $('dlg').close(); makeNew('elven', 0); }; $('newcelt').onclick = () => { $('dlg').close(); makeNew('celt', 0); }; for (const k in GRAND) { const b = document.createElement('button'); b.id = 'new' + k; b.textContent = GRAND[k][0]; b.onclick = () => { $('dlg').close(); makeNew(k, 2); }; $('grand').append(b); }
SIZES.forEach(([n, a, b], s) => { $('new' + s).textContent = `${n} (${4 * a} x ${4 * b} m)`; $('new' + s).onclick = () => { $('dlg').close(); makeNew('flat', s); }; }); $('import').onclick = () => $('file').click();
$('file').onchange = async () => { const f = $('file').files[0]; $('file').value = ''; if (!f) return; const back = pack(); try { const d = JSON.parse(await f.text()), s = sizeOf(d); if (s >= 0 && s !== BIG) { adopt(String(d.name || 'Opened map').slice(0, 60), d, s); return; } unpack(d); const good = pack(); unpack(back); addMap(String(d.name || 'Opened map').slice(0, 60), () => unpack(good)); $('dlg').close(); } catch { unpack(back); $('dlgh').textContent = 'That file is not a castle map'; setTimeout(() => $('dlgh').textContent = 'Your maps', 4000); } };

// ---------- picture ----------
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const gtao = new GTAOPass(scene, camera, 4, 4); gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
// see-through things (painted shadows, rings, smoke) have no corners to darken; without this they turn into black squares
{ const hide = gtao.overrideVisibility; gtao.overrideVisibility = function () { hide.call(this); scene.traverse(o => { if (o.isMesh && o.material.transparent && !o.material.depthWrite) o.visible = false; }); }; }
const dof = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, px: { value: new THREE.Vector2() }, near: { value: camera.near }, far: { value: camera.far }, focus: { value: 80 }, amount: { value: 34 }, maxR: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse,tDepth; uniform vec2 px; uniform float near,far,focus,amount,maxR;
    float dist(vec2 p){ float z=texture2D(tDepth,p).x*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
    float blur(float d){ return clamp((abs(1.-focus/d)-.16)*amount,0.,maxR); }
    void main(){ float tot=1., r=.9; vec3 c=texture2D(tDiffuse,u).rgb;
      if(maxR>0.){ float cd=dist(u), cs=blur(cd);
        for(int i=0;i<90;i++){ if(r>=maxR) break; float a=float(i)*2.39996; vec2 p=u+vec2(cos(a),sin(a))*px*r; float d=dist(p), s=blur(d);
          if(d>cd) s=clamp(s,0.,cs*2.); float m=smoothstep(r-.5,r+.5,s); c+=mix(c/tot,texture2D(tDiffuse,p).rgb,m); tot+=1.; r+=.9/r; } }
      c/=tot; c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.8); vec2 q=u-.5; c*=1.-dot(q,q)*.5; gl_FragColor=vec4(c,1.); }`
});
composer.addPass(new RenderPass(scene, camera)); composer.addPass(gtao); composer.addPass(dof); composer.addPass(new OutputPass());
let maxBlur = 9;
function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(w, h); const k = renderer.getPixelRatio(); composer.setPixelRatio(k); composer.setSize(w, h); { const d = gtao.depthTexture, t = gtao.normalRenderTarget; d.dispose(); d.image = { width: t.width, height: t.height }; d.needsUpdate = true; } /* three.js keeps the old depth size otherwise */
  camera.aspect = w / h; lens(); dof.uniforms.px.value.set(1 / (w * k), 1 / (h * k)); maxBlur = 9 * k; dof.uniforms.amount.value = 24 * k; dirty = true;
}
/* How wide the camera looks: a for an archer's eyes, nothing for the usual view of the table. */
function lens(a = eyes.on ? eyes.fov : innerWidth / innerHeight < 1.3 ? 40 : 28) { camera.fov = a; camera.updateProjectionMatrix(); haloMat.uniforms.px.value = innerHeight * renderer.getPixelRatio() / (2 * Math.tan(a * Math.PI / 360)) * 2; }
addEventListener('resize', resize);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/* A camera for the castle on the table, whatever its size: from = where it hangs, seen from the point it looks at, and at = that point,
   seen from the middle of the walls. Written for the Cliff castle, stretched for bigger ones. */
function castleView(from, at) {
  const l = objs.filter(o => o.t === 'wall'), X = l.flatMap(o => [o.x, o.x2]), Z = l.flatMap(o => [o.z, o.z2]), some = l.length > 2, a = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)], mid = some ? [(a[0] + a[1]) / 2, l.reduce((n, o) => n + footY(o), 0) / l.length, (a[2] + a[3]) / 2] : [-5.5, 8, -8.5];
  const k = some ? Math.min(1.8, Math.max(.7, (Math.hypot(a[1] - a[0], a[3] - a[2]) / 35.2) ** .6)) : 1, t = mid.map((v, i) => v + at[i] * k); return [t.map((v, i) => v + from[i] * k), t];
}
function go(p, t, now) { p = new THREE.Vector3(...p); t = new THREE.Vector3(...t); if (now || calm.matches) { camera.position.copy(p); controls.target.copy(t); controls.update(); dirty = true; } else tween = { p0: camera.position.clone(), t0: controls.target.clone(), p, t, s: performance.now() }; }

/* Little pictures for the buttons, drawn once with the real parts. */
/* who: 1 for the soldiers' cards in blue, drawn when they are first needed. */
const sidePics = () => { if (side && !pics.blue) { pics.blue = 1; drawPics(1); resize(); dirty = true; } };
const POLES = { 20: 1.75, 22: 1.75, 29: 1.75, 33: 1.5, 36: 1.75, 39: 1.75, 41: 2, 42: 1.75, 43: 1.65, 45: 1.75, 46: 1.9, 48: 2.1, 49: 1.75, 52: 1.65, 53: 1.95, 54: 1.6, 55: 1.9, 56: 1.9 };
function drawPics(who = 0) {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 82 / 62, .1, 200), l = new THREE.DirectionalLight(0xfff0d8, 3); s.background = new THREE.Color(0x4b3f34); l.position.set(-3, 5, 4); s.add(l, new THREE.HemisphereLight(0xffffff, 0x8a7058, 1.4));
  renderer.setPixelRatio(1); renderer.setSize(164, 124); const oldT = tool, sh = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
  for (const [t, m] of (who ? TABS.Troops : [...TABS.Castle, ...TABS.Scenery, ...TABS.Light, ...TABS.Troops, ...TABS.Fortress]).flatMap(t => t.mat || t.kit ? [[t, 0], [t, 2], [t, 3]] : [[t, 0]])) { // m: 2 for the elven version, 3 for old stone
    if (t === '|') continue; const g = new THREE.Group(), add = (geo, mx) => { for (const k in geo) { const m = new THREE.Mesh(geo[k], mats[k]); m.applyMatrix4(mx); g.add(m); } };
    let clip = 0;
    if (t.march) add(capture(() => marker(who)), new THREE.Matrix4());
    else if (t.block) for (let i = 0; i < 15; i++) add(army.geo(who, i < 5 ? t.host.at(-1)[0] : t.host === HOST ? 0 : t.host[0][0]), M(i % 5 * .66, 0, Math.floor(i / 5) * .74, .5));
    else if (t.men) add(army.geo(who, t.type), M(0, 0, 0, .5));
    else if (t.engine !== undefined) { const at = M(0, 0, 0, -.95), E = (n, mx = at) => add(capture(() => ENGINE[n](who)), mx); if (!t.engine) { E('ladder', M(0, 0, 0, -.95, .55)); add(army.geo(who, 2), M(.75, 0, .5, .5)); } else if (t.engine === 1) { E('ram'); E('ramlog'); } else if (t.engine === 8) E('screen', M(0, 0, 0, .5)); else if (t.engine === 7) { const H = 4; E('towbase'); E('tow', at.clone().multiply(M(0, .5, 0)).multiply(new THREE.Matrix4().makeScale(1, H - .5, 1))); E('towtop', at.clone().multiply(M(0, H, 0))); E('towflap', at.clone().multiply(M(0, H, 1.1, 0, -.35))); } else if (t.engine === 4) { const p = at.clone().multiply(M(0, 1.03, 0, 0, -.12)); E('scorp'); E('scorpbow', p); E('scorpbolt', p); } else if (t.engine === 5) { const p = at.clone().multiply(M(0, .28, .04, 0, -.9)); E('mangbase'); E('mang'); E('mangarm', p); E('mangball', p); } else if (t.engine === 6) { const p = at.clone().multiply(M(0, .98, 0, 0, .35)); E('oilpot'); E('oilcup', p); E('oilfill', p); } else for (const [n, mx] of [['cat'], ['catarm', at.clone().multiply(M(0, .5, .05, 0, -.9))], [t.engine === 3 ? 'hotball' : 'catball', at.clone().multiply(M(0, .5, .05, 0, -.9))]]) E(n, mx); }
    else if (t.id === 'pit') add(variantGeo('pit|0|1'), M(0, 0, 0));
    else if (HANG[t.id]) { // on a short piece of wall
      const S = wallOf({ m }), L = t.id === 'turret' ? 4.2 : 4.8, geo = capture(() => buildWall(L, [{ u0: 0, u1: L, y: 0 }], m)), cut = t.id === 'gallery' ? L / 2 : t.id === 'turret' ? TURRET.r - .15 : 0; if (cut) for (const k in geo) geo[k] = notch(geo[k], -cut, cut, S.top + .03, S.walk[1] - .05);
      add(geo, new THREE.Matrix4()); if (t.id === 'turret') add(variantGeo(`turret|${m}|0`), M(0, 0, S.half + TURRET.off)); else for (const i of [-1, 1]) add(variantGeo(`${t.id}|${m}|240`), M(i * 1.2, 0, 0)); clip = t.id === 'gallery' ? 2 : t.id === 'turret' ? 1.4 : -.1; }
    else if (t.id === 'stakes') for (const i of [-1, 0, 1]) add(variantGeo('stakes|0|0'), M(i * 1.2, 0, 0));
    else if (t.lift) { const b = M(0, 0, HINGE, -Math.PI / 2); reseed(9); add(variantGeo('gate|0|1'), new THREE.Matrix4()); add(capture(() => buildLeaf(4.6)), b.clone().multiply(M(0, 0, 0, 0, 0, .42))); for (const k of [-1, 1]) add(capture(buildChain), b.clone().multiply(chainM(4.6, .42, k))); }
    else if (t.hi) { reseed(9); add(capture(() => buildHigh(-2.6, 2.6, 0, 0, [{ tower: 1 }, { tower: 1 }], 0)), M(0, 0, 0, .25)); clip = -2; }
    else if (t.drag) { reseed(9); add(capture(() => t.id !== 'bridge' ? buildWall(6, [{ u0: 0, u1: 6, y: 0 }], m, [], t.g) : buildBridge(8, 0, 0, -1.4, m)), new THREE.Matrix4()); clip = t.id !== 'bridge' ? 0 : -2; }
    else if (t.cap) add(variantGeo(`${t.id}|${m}|round`), new THREE.Matrix4());
    else { tool = t; const list = t.preset ? real({ list: PRESET[t.id](0, 0, 0, m) }) : [{ id: 1e9, t: t.t || t.id, x: 0, z: 0, r: 0, m, w: t.id === 'banner' ? 1 : 0, ...(t.id === 'rock' && { s: .8 }) }]; const y0 = 2; for (const o of list) add(variantGeo(variant(o, list)), partM(o, list).premultiply(M(0, t.preset || FLOORS[o.t] || FOOT[o.t] ? -y0 : 0, 0))); if (t.id === 'belltower') add(capture(bell), partM(list[0], list).premultiply(M(0, -y0, 0)).multiply(M(0, BELL.y, 0))); }
    s.add(g); g.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g); if (!t.free && !t.face) bb.min.y = Math.max(bb.min.y, t.cap ? -.5 : clip); else if (FOOT[t.id] !== undefined) bb.min.y = Math.max(bb.min.y, -.1); if (POLES[t.type]) bb.max.y = POLES[t.type];   // long poles go out of the picture, so the man stays big enough
    const c = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).length() / 2; const q = (t.men && !t.block) || t.engine !== undefined ? .74 : 1; cam.position.set(c.x + r * 2.2 * q, c.y + r * 1.7 * q, c.z + r * 3.9 * q); cam.lookAt(c); renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -bb.min.y + .02)]; renderer.render(s, cam); pics[t.id + (m ? '|' + m : '') + (who ? '/1' : '')] = canvas.toDataURL('image/jpeg', .85); s.remove(g);
  }
  tool = oldT; renderer.clippingPlanes = []; renderer.shadowMap.enabled = sh;
}

// ---------- start ----------
updateLand(); setLight(false); drawPics();
for (const k in mats) mats[k].needsUpdate = true;
const asked = sessionStorage.getItem('castle.new'); sessionStorage.removeItem('castle.new');
try { const d = JSON.parse(localStorage.getItem(KEY)); maps = d.list; if (asked) { (NEW[JSON.parse(asked).kind] || newCliff)(); throw 0; } const m = maps.find(x => x.id === d.cur) || maps[0]; unpack(JSON.parse(localStorage.getItem(mapKey(m.id)))); cur = m; fresh(); } catch { if (!Array.isArray(maps)) maps = []; if (!cur) newCliff(); }
resize(); go(...WHOLE, true); showTab('Look');
$('msg').remove(); for (const i of ['top', 'dock']) $(i).hidden = false;

/* Only draw when something changes: a light version while moving, the full picture once still.
   In the evening the flames flicker about 8 times a second. */
const jolt = new THREE.Vector3();
let moved = 0, full = false, lastFlick = 0, lastT = 0;
renderer.setAnimationLoop(now => {
  const dt = Math.min(.1, (now - lastT) / 1000); lastT = now;
  if (tween) { const k = ss(0, 1, (now - tween.s) / 1200); camera.position.lerpVectors(tween.p0, tween.p, k); controls.target.lerpVectors(tween.t0, tween.t, k); if (k >= 1) tween = null; dirty = true; }
  if (keys.size) { const f = new THREE.Vector3().subVectors(controls.target, camera.position); f.y = 0; f.normalize(); const v = new THREE.Vector3(), has = (a, b) => keys.has(a) || keys.has(b), sp = camera.position.distanceTo(controls.target) * .6 * dt; if (has('w', 'arrowup')) v.add(f); if (has('s', 'arrowdown')) v.sub(f); if (has('d', 'arrowright')) v.add(new THREE.Vector3(-f.z, 0, f.x)); if (has('a', 'arrowleft')) v.add(new THREE.Vector3(f.z, 0, -f.x)); v.multiplyScalar(sp); camera.position.add(v); controls.target.add(v); tween = null; dirty = true; }
  if (stroke && (tool.land || tool.tree)) { if ((tool.id === 'raise' || tool.id === 'lower') && now - stroke.still > 420) { stroke.seen.clear(); dab(...stroke.at); stroke.still = now - 180; } flush(now); }
  if (!eyes.on) controls.update(); const rate = army.war.on ? army.war.paused ? 0 : army.war.speed : 1, steps = Math.ceil(Math.min(.15, dt * rate) / .05); let hot = false; for (let i = 0; i < steps; i++) hot = wreck.update(Math.min(.15, dt * rate) / steps, now) || hot; if (hot) { dirty = true; glowU.glowT.value = now / 1000 % 1000; }
  liftBridges(Math.min(.15, dt * rate)); if (army.update(dt, now)) dirty = true; if (wave) showHold(); if (soon) await1(); if (eyes.on) { eyes.frame(dt, now); dirty = true; }
  if (shadowDirty && now - lastShadow > 200) { shadowDirty = false; lastShadow = now; renderer.shadowMap.needsUpdate = true; dirty = true; }
  const flick = evening && lights && !calm.matches && now - lastFlick > 125;
  if (dirty) { dirty = false; full = false; moved = now; } else if (!full && now - moved > (tool ? 600 : 160)) full = true; else if (!flick) return;
  if (flick) { lastFlick = now; glowU.glowT.value = now / 1000 % 1000; }
  gtao.enabled = full && !eyes.on; dof.uniforms.maxR.value = full && !tool && !eyes.on ? maxBlur : 0; dof.uniforms.tDepth.value = gtao.depthTexture; dof.uniforms.focus.value = camera.position.distanceTo(controls.target);
  const k = calm.matches ? 0 : wreck.shake; if (k) { jolt.set(Math.sin(now * .09) * k, Math.sin(now * .13 + 1) * k, Math.sin(now * .11 + 2) * k); camera.position.add(jolt); camera.updateMatrixWorld(); }
  composer.render(); if (k) { camera.position.sub(jolt); camera.updateMatrixWorld(); }
});
window.castle = { eyes, spot, scout, posts, footY, get fort() { return fort; }, set fort(v) { fort = v; }, wreck, army, get marks() { return marks; }, get objs() { return objs; }, grid, undo, camera, controls, get maps() { return maps; }, refresh() { index(); redraw(); } };
