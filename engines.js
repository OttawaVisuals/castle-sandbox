// Castle sandbox: ladders, rams and catapults, and the crews that work them.
// `A` is what army.js shares: the soldiers, how they walk, and the map `A.w`.
import * as THREE from 'three';
import { mats, capture, ENGINE, LADDER, M, reseed, wallOf, HX, HZ } from './parts.js';
import { HANG } from './works.js';
import { GALLERY, FOOTING, MEN, CATAPULT, SMALLCAT, SCORPION, RIDE, MAKE, RAMS, STAKES, TOWER, ARMS, OIL as HOTOIL } from './units.js';
import { inside, heightAt, grid, cellAt } from './land.js';
import { N, W, nav, WALK, GATE, BRIDGE, cx, cz, yAt, field, step, under, nearest, parted } from './paths.js';

export const LAD = 0, RAM = 1, CAT = 2, HOT = 3, SCO = 4, MAN = 5, OIL = 6, TOW = 7, SCR = 8, ENAMES = ['ladder', 'ram', 'catapult', 'fire catapult', 'scorpion', 'small catapult', 'cauldron of oil', 'siege tower', 'rolling shield'];
const NEED = [4, 6, 3, 3, 2, 2, 2, 6, 3], PACE = [1.45, 1.3, .8, .8, 0, 0, 0, .66, 1.5], SPIN = [2, 1.1, 1, 1, 0, 0, 0, .7, 1.1], HALF = [[.45, 2.5], [.75, 1.65], [.8, 1.3], [.8, 1.3], [.5, .5], [.5, .5], [.5, .5], [1.05, 1.2], [1.5, .5]];
/* Scorpions and small catapults stay where they were put: on the ground, a wall walk or the top of a tower. So does the oil, but never on the ground. */
const fixed = e => e.kind >= SCO && e.kind < TOW, opener = e => e.kind < CAT || e.kind === TOW /* opens a way in */, parks = e => opener(e) || e.kind === SCR /* waits where it was sent */, rolls = e => e.kind === CAT || e.kind === HOT;
const SEATS = [[[-.36, 1.6], [.36, .6], [-.36, -.6], [.36, -1.6]], [[-.3, 1], [.3, 1], [-.3, 0], [.3, 0], [-.3, -1], [.3, -1]], [[-.95, -.7], [.95, -.7], [0, -1.55]], [[-.72, 0], [.72, 0]], [[-.62, -1.5], [.62, -1.5], [0, -1.62], [-.5, -.1], [.5, -.1], [0, .5]], [[-.72, -.62], [.72, -.62], [0, -.66]]];
const LOADED = 1.32, FIRED = .06, HMAX = 5.2;
const R = (a, b) => a + (b - a) * Math.random(), diff = (a, b) => { const d = (b - a) % 6.28319; return d > 3.14159 ? d - 6.28319 : d < -3.14159 ? d + 6.28319 : d; };
const sq = (x, z) => Math.floor((z + HZ) * 2) * W + Math.floor((x + HX) * 2), mix = (a, b, u) => a + (b - a) * u;

export function createEngines(A) {
  const { w } = A; let list = [], places = null, nextId = 1, lastJoin = 0;
  /* Engine: kind, s side, x y z a, k square, crew [soldiers], st: what it is doing, t: timer, f: route, goal: square,
     ord: an order from the player ({ go } a place to stand, { hit } a target, { gate } or { wall } for rams and ladders),
     arm: angle of a catapult's arm, on + dy: the tower part it stands on, b + up: where a fixed one points, log: how far the ram's log is out, high: how high a siege tower is now, tall: how high it has to be, flap: its gangway (1 up, 0 on the wall), dock: where it goes at the wall,
     ups: the ways up a ladder or a tower that stands at a wall, hops: these and all the others it has, ball: is it loaded, ang: how far a ladder leans over */

  // ---------- drawing ----------
  const meshes = new Map(), shapes = {}, geo = (n, s) => shapes[n + s] ??= (reseed(80), capture(() => ENGINE[n](s)));
  function put(n, s, mats4, solid) {
    const g = geo(n, s); for (const k in g) {
      const key = n + s + k; let m = meshes.get(key); if (!m && !mats4.length) continue;
      if (!m || m.instanceMatrix.count < mats4.length) { if (m) { w.scene.remove(m); m.dispose(); } m = A.mesh(g[k], mats[k], Math.max(6, mats4.length * 2)); m.receiveShadow = true; meshes.set(key, m); }
      m.count = mats4.length; m.castShadow = solid && k !== 'flame'; mats4.forEach((q, i) => m.setMatrixAt(i, q)); m.instanceMatrix.needsUpdate = true;
    }
  }
  const rod = (x, y, z, a, tip, l = 1) => l > 1 ? M(x, y, z, a, tip).multiply(new THREE.Matrix4().makeScale(1, l, 1)) : M(x, y, z, a, tip), long = (run, up) => Math.max(1, (Math.hypot(run, up) + .3) / LADDER) /* a high wall takes a longer ladder */;
  const inside2 = e => rod(e.inner.x, e.inner.y, e.inner.z, e.inner.a, e.inner.lean, e.inner.long);
  function ladderAt(e) {
    if (e.foot && e.st !== 'go' && e.st !== 'hook') { const u = e.st === 'raise' ? Math.min(1, e.t / 1.7) : 1, f = e.foot, q = u * u * (3 - 2 * u), s = e.from; return s && u < 1 ? rod(mix(s.x - Math.sin(s.a) * 2.6, f.x, q), mix(s.y + .8, f.y, q), mix(s.z - Math.cos(s.a) * 2.6, f.z, q), s.a + diff(s.a, f.a) * q, mix(Math.PI / 2, f.lean, q), mix(1, f.long, q)) : rod(f.x, f.y + (e.st === 'left' ? .1 : 0), f.z, f.a, e.ang ?? f.lean, f.long); }
    const h = e.crew.length && e.st !== 'make' ? .8 : .08; return rod(e.x - Math.sin(e.a) * 2.7 * Math.cos(e.rx), e.y + h + Math.sin(e.rx) * 2.7, e.z - Math.cos(e.a) * 2.7 * Math.cos(e.rx), e.a, Math.PI / 2 + e.rx);
  }
  function draw(solid) {
    const shown = list.filter(e => !e.unseen); // unseen: it stands between your own man and the camera (eyes.js)
    for (let s = 0; s < 2; s++) {
      const by = k => shown.filter(e => e.s === s && e.kind === k), body = e => M(e.x, e.y, e.z, e.a, e.rx), lad = [], cats = shown.filter(e => e.s === s && rolls(e)), arm = e => body(e).multiply(M(0, .5, .05, 0, -e.arm));
      for (const e of by(LAD)) { lad.push(ladderAt(e)); if (e.inner && e.st === 'up') lad.push(inside2(e)); }
      const tow = by(TOW), on = e => body(e).multiply(M(0, e.high, 0)); for (const e of tow) if (e.inner && e.st === 'up') lad.push(inside2(e)); put('towbase', s, tow.map(body), solid); put('towbed', s, tow.filter(e => e.bed?.h > .15 && e.bed.n > .05).map(({ bed: b }) => M(b.x, b.low, b.z, b.a).multiply(new THREE.Matrix4().makeScale(1, (b.h + .04) * b.n, 1))), solid); put('tow', s, tow.map(e => body(e).multiply(M(0, .5, 0)).multiply(new THREE.Matrix4().makeScale(1, e.high - .5, 1))), solid); put('towtop', s, tow.map(on), solid); put('towflap', s, tow.map(e => on(e).multiply(M(0, .02, 1.1, 0, -1.5 * e.flap))), solid);
      put('ladder', s, lad, solid); put('ram', s, by(RAM).map(body), solid); put('ramlog', s, by(RAM).map(e => body(e).multiply(M(0, 0, e.log))), solid);
      put('screen', s, by(SCR).map(body), solid); put('cat', s, cats.map(body), solid); put('catarm', s, cats.map(arm), solid); put('catball', s, cats.filter(e => e.ball && e.kind === CAT).map(arm), solid); put('hotball', s, cats.filter(e => e.ball && e.kind === HOT).map(arm), solid);
      const sco = by(SCO), man = by(MAN), bow = e => M(e.x, e.y + 1.03, e.z, e.b, -e.up), top = e => M(e.x, e.y, e.z, e.b), sling = e => top(e).multiply(M(0, .28, .04, 0, -e.arm));
      put('scorp', s, sco.map(body), solid); put('scorpbow', s, sco.map(bow), solid); put('scorpbolt', s, sco.filter(e => e.ball).map(bow), solid); put('mangbase', s, man.map(body), solid); put('mang', s, man.map(top), solid); put('mangarm', s, man.map(sling), solid); put('mangball', s, man.filter(e => e.ball).map(sling), solid);
      const pot = by(OIL), cup = e => top(e).multiply(M(0, .98, 0, 0, e.arm)); put('oilpot', s, pot.map(top), solid); put('oilcup', s, pot.map(cup), solid); put('oilfill', s, pot.filter(e => e.ball).map(cup), false);
    }
  }

  // ---------- making and moving ----------
  function spot(x, z, y, kind) { let k = under(x, z, y); if (k < 0 || Math.hypot(cx(k) - x, cz(k) - z) > 1) return -1; if (k < N && (grid.wat[cellAt(x, z)] || (nav.bog[k] && kind !== LAD))) return -1; const r = HALF[kind]; for (const e of list) if (Math.hypot(e.x - x, e.z - z) < Math.max(r[0], HALF[e.kind][0]) + .7) return -1; return k; }
  /* A saved engine that stood on the very edge of a closed square moves to the open one next to it. */
  function footing(p) { if (p.on || under(p.x, p.z, p.y) >= 0) return p; const k = nearest(p.x, p.z, p.y, 1); return k >= 0 && Math.hypot(cx(k) - p.x, cz(k) - p.z) < 1.5 ? { ...p, x: cx(k), z: cz(k) } : p; }
  function add(p) {
    if (fixed(p)) return fix(p.force ? footing(p) : p); if (p.force) p = footing(p); const kind = p.kind, k = p.force ? under(p.x, p.z, p.y) : spot(p.x, p.z, p.y, kind); if (k < 0) return null; A.rooms();
    const e = { id: nextId++, kind, s: p.s, x: p.x, y: yAt(k, p.x, p.z), z: p.z, a: p.a || 0, rx: 0, k, crew: [], st: 'idle', t: 0, f: null, goal: -1, v: 0, arm: LOADED, ball: 1, log: 0, ax: p.x, az: p.z, side: 0, wait: 0, hot: 0, flap: 1, high: 4.6 }; if (kind === TOW) e.high = e.tall = guess(e);
    list.push(e); for (let i = 0; i < Math.min(NEED[kind], p.crew ?? NEED[kind]); i++) e.crew.push(A.make({ s: p.s, t: 2, x: p.x, y: e.y, z: p.z, a: e.a, e })); lie(e, 1); seat(e, 0); if (!p.force) for (let i = 0; i < 30; i++) shove(e, .05); return e;
  }
  /* A scorpion or small catapult: on a tower (p.on), a wall walk or the ground. On a wall the two men stand beside it, along the walk. */
  function fix(p) {
    const s = Math.sin(p.a || 0), c = Math.cos(p.a || 0), near = (x, z, y) => list.some(e => Math.abs(e.y - y) < 1.6 && Math.hypot(e.x - x, e.z - z) < (fixed(e) ? 1.95 : 1.9)); let { x, y, z } = p, k = -1; A.rooms();
    if (p.on) { const o = w.get(p.on); if (!o || !w.STACK[o.t]) return null; if (!p.force) { if (near(x, z, y)) return null; const lim = A.war.room(o) - .6; for (const m of A.men) if (m.on === p.on && !m.e && !m.post) { let dx = m.x - x, dz = m.z - z; const d = Math.hypot(dx, dz); if (d > .95) continue; if (d < .05) { dx = s; dz = c; } const l = Math.hypot(dx, dz); dx = x + dx / l - o.x; dz = z + dz / l - o.z; const q = Math.min(1, lim / Math.hypot(dx, dz)); m.x = m.hx = o.x + dx * q; m.z = m.hz = o.z + dz * q; } } }
    else {
      const firm = (x, z) => { const q = under(x, z, p.y); return q >= 0 && Math.abs(nav.y[q] - p.y) < .7 && (q < N ? !grid.wat[cellAt(x, z)] && !nav.bog[q] : nav.kind[q - N] === WALK); }, high = under(x, z, y) >= N; let ok = p.force;
      for (const u of p.force ? [0] : high ? [0, .4, -.4, .8, -.8, 1.2, -1.2] : [0]) { const X = p.x + c * u, Z = p.z - s * u; if (p.force || (firm(X, Z) && firm(X + c * .72, Z - s * .72) && firm(X - c * .72, Z + s * .72) && !near(X, Z, p.y))) { x = X; z = Z; ok = true; break; } } if (!ok) return null; k = under(x, z, y); if (k < 0 || (p.kind === OIL && !p.force && (k < N || nav.kind[k - N] !== WALK))) return null; y = yAt(k, x, z);
    }
    const e = { id: nextId++, kind: p.kind, s: p.s, x, y, z, a: p.a || 0, b: p.a || 0, up: 0, rx: 0, k, on: p.on || 0, dy: p.dy || 0, crew: [], st: 'idle', t: 0, f: null, goal: -1, v: 0, arm: p.kind === OIL ? 0 : LOADED, ball: 1, log: 0, ax: x, az: z, side: 0, wait: 0, hurt: 0 };
    list.push(e); for (let i = 0; i < Math.min(2, p.crew ?? 2); i++) e.crew.push(A.make({ s: p.s, t: 2, x, y, z, a: e.a, e, on: e.on, dy: e.dy })); seat(e, 0); if (!p.force && !e.on) for (let i = 0; i < 30; i++) shove(e, .05); return e;
  }
  /* Tilts an engine with the ground under it. */
  function lie(e, k) { if (e.bed) return; const h = HALF[e.kind][1] * .7, s = Math.sin(e.a), c = Math.cos(e.a), at = q => { const x = e.x + s * q, z = e.z + c * q, n = under(x, z, e.y); return n >= 0 && Math.abs(nav.y[n] - e.y) < 1.6 ? yAt(n, x, z) : e.y; }, f = at(h), b = at(-h), m = e.k >= 0 ? yAt(e.k, e.x, e.z) : e.y; e.y += (Math.max(m, (f + b) / 2) - e.y) * k; e.rx += (-Math.atan2(f - b, 2 * h) - e.rx) * k; }
  function seat(e, dt) {
    if (fixed(e)) { const s = Math.sin(e.a), c = Math.cos(e.a), u = dt ? Math.min(1, dt * 6) : 1; e.crew.forEach((m, i) => { const [x] = SEATS[3][i], X = e.x + c * x, Z = e.z - s * x, k = e.on ? -1 : under(X, Z, e.y), good = k >= 0 && Math.abs(nav.y[k] - e.y) < 1; m.x += (X - m.x) * u; m.z += (Z - m.z) * u; m.y += ((good ? yAt(k, X, Z) : e.y) - m.y) * u; m.k = e.on ? -1 : good ? k : e.k; m.on = e.on; m.dy = e.dy; m.a = e.st === 'load' ? Math.atan2(e.x - m.x, e.z - m.z) : e.b; m.ph += e.st === 'load' ? dt * 5 : 0; m.amp += ((e.work ? .5 : 0) - m.amp) * Math.min(1, dt * 8); m.hx = m.x; m.hz = m.z; m.v = 0; m.go = false; }); return; }
    const s = Math.sin(e.a), c = Math.cos(e.a), seats = SEATS[e.kind === TOW ? 4 : e.kind === SCR ? 5 : Math.min(2, e.kind)]; e.crew.forEach((m, i) => {
      const [x, z] = seats[i % seats.length], X = e.x + c * x + s * z, Z = e.z - s * x + c * z, k = under(X, Z, e.y), good = k >= 0 && Math.abs(nav.y[k] - e.y) < 1.4;
      const u = dt ? Math.min(1, dt * 7) : 1; m.x += (X - m.x) * u; m.z += (Z - m.z) * u; m.k = good ? k : e.k; m.y += ((good ? yAt(k, X, Z) : e.y) - m.y) * u; m.a = rolls(e) && e.v < .1 ? Math.atan2(e.x - m.x, e.z - m.z) : e.a; m.ph += e.v * dt * 7.5 + (e.st === 'load' ? dt * 5 : 0); m.amp += (Math.min(1, e.v / .5 + (e.work ? .5 : 0)) - m.amp) * Math.min(1, dt * 8); m.hx = m.x; m.hz = m.z; m.v = e.v; m.go = e.v > .05;
    });
  }
  function free(e) { for (const m of e.crew) { m.e = null; m.hx = m.x; m.hz = m.z; m.go = false; m.k = m.on ? -1 : under(m.x, m.z, m.y); if (m.k < 0) A.settle(m); } e.crew = []; for (const m of A.men) if (m.join === e) m.join = null; }
  /* Rolls towards a point; returns how far it still is. */
  function roll(e, dt, x, z, k = 1) {
    if (e.held > A.war.t) { e.v = 0; return Math.hypot(x - e.x, z - e.z); } /* in a pit */ const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < .02) { e.v = 0; return d; } const off = Math.abs(diff(e.a, Math.atan2(dx, dz))); if (d > .3) e.a += Math.sign(diff(e.a, Math.atan2(dx, dz))) * Math.min(off, SPIN[e.kind] * dt);
    const want = PACE[e.kind] * k * Math.min(1, .25 + e.crew.length / NEED[e.kind]) * Math.max(.45, nav.pace[e.k] || 1) * (d < .3 || off < .5 ? 1 : off < 1.3 ? .3 : .04) * (e.crew.length ? 1 : 0); e.v += (want - e.v) * Math.min(1, dt * 3); const s = Math.min(d, e.v * dt), X = e.x + dx / d * s, Z = e.z + dz / d * s, D = e.f?.dist;
    let q = roll1(e, X, Z, D); if (q >= 0) { e.k = q; e.x = X; e.z = Z; } else if ((q = roll1(e, X, e.z, D)) >= 0 && Math.abs(dx) > .05) { e.k = q; e.x = X; } else if ((q = roll1(e, e.x, Z, D)) >= 0 && Math.abs(dz) > .05) { e.k = q; e.z = Z; } else e.v *= .5;
    return d;
  }
  const roomy = new Float32Array(2 * N), plain = new Float32Array(2 * N), hand = new Float32Array(roomy.buffer) /* the same for what is carried, and for riders: they get through a marsh */; roomy.sink = 1; let roomyFor = null;
  /* Extra cost close to walls and edges, because engines are wide. over: for a troll, who walks over sharpened stakes. */
  function wide(over) { if (roomyFor !== nav.doors) { roomyFor = nav.doors; for (let k = 0; k < N; k++) { const r = nav.room[k], v = r < .8 ? 5 : r < 1.3 ? 1 : 0; plain[k] = v; roomy[k] = v + nav.spike[k] * STAKES.detour; roomy[k + N] = plain[k + N] = 0; if (nav.small[k]) plain[k] = roomy[k] = Infinity; /* nobody that big fits through a back door */ } } return over ? plain : roomy; }
  const byHand = () => { wide(); return hand; };
  /* The next square of an engine on its way; what rolls does not go into a marsh. */
  const roll1 = (e, x, z, D) => { const q = step(e.k, x, z, D); return nav.boggy && q >= 0 && q < N && nav.bog[q] && e.kind !== LAD && !(e.k < N && nav.bog[e.k]) ? -1 : q; };
  function along(e, dt, k = 1) { if ((e.tick = (e.tick || 0) + 1) % 5 === 0 || Math.hypot(e.ax - e.x, e.az - e.z) < .4) A.ahead(e, e.f, 0); return roll(e, dt, e.ax, e.az, k); }
  /* Soldiers step aside for an engine, and slide along it when it stands in their way. */
  function shove(e, dt) {
    if ((e.st === 'up' && e.kind === LAD) || e.st === 'left' || e.on) return; const high = e.k >= N, [hw, hl] = HALF[e.kind], s = Math.sin(e.a), c = Math.cos(e.a), r = Math.hypot(hw, hl) + .4;
    for (const m of A.men) { if (m.e || m.hop || m.up || m.k < 0 || m.esc || (high && m.go) || Math.abs(m.x - e.x) > r || Math.abs(m.z - e.z) > r || Math.abs(m.y - e.y) > 1.5) continue; const dx = m.x - e.x, dz = m.z - e.z, x = dx * c - dz * s, z = dx * s + dz * c, px = hw + .28 - Math.abs(x), pz = hl + .28 - Math.abs(z); if (px <= 0 || pz <= 0) continue; const q = Math.min(px < pz ? px : pz, dt * (e.v > .05 ? 2.6 : 1.2)), sx = Math.sign(x) || 1, sz = Math.sign(z) || 1; px < pz ? A.shift(m, c * sx * q, -s * sx * q) || A.shift(m, s * sz * q, c * sz * q) : A.shift(m, s * sz * q, c * sz * q) || A.shift(m, c * sx * q, -s * sx * q); if (m.go) { const wx = m.ax - m.x, wz = m.az - m.z, t = (px < pz ? wx * s + wz * c : wx * c - wz * s), face = px < pz, old = m.slip && m.slip.e === e && m.slip.face === face && A.ticks - m.slip.t < 30 ? m.slip : m.slip = { e, face, way: Math.abs(t) > .5 ? Math.sign(t) : face ? sz : sx } /* one way round, until he is past it */, g = old.way * 1.5 * dt; old.t = A.ticks; px < pz ? A.shift(m, s * g, c * g) : A.shift(m, c * g, -s * g); } else if (!A.war.on) { m.hx = m.x; m.hz = m.z; } }
  }

  // ---------- where a wall can be climbed or broken ----------
  /* Every place along the walls with open ground at its foot. in: the square on the far side, or -1. */
  function sites() {
    if (places) return places; places = []; const some = w.objs.some(o => HANG[o.t]);
    for (const o of w.objs) if (o.t === 'wall') {
      const S = wallOf(o), half = S.half, high = Math.max(HMAX, S.top + 1), L = w.dragLen(o), dx = (o.x2 - o.x) / L, dz = (o.z2 - o.z) / L, nx = -dz, nz = dx; for (const c of w.wallChunks(o)) for (let u = Math.max(1, c.u0 + .4); u <= Math.min(L - 1, c.u1 - .4); u += 1) {
        const px = o.x + dx * u, pz = o.z + dz * u, top = c.y + S.top, i = S.mid, tx = px + nx * i, tz = pz + nz * i, kt = under(tx, tz, top); if (kt < N || nav.kind[kt - N] !== WALK || Math.abs(nav.y[kt] - top) > .3) continue;
        for (const g of [1, -1]) { const at = d => { const x = px + nx * g * d, z = pz + nz * g * d; if (!inside(x, z)) return null; const k = sq(x, z); return nav.pace[k] > 0 && !grid.wat[cellAt(x, z)] ? { x, z, k, y: nav.y[k] } : null; }, foot = at(half + 1.33) || at(half + .98), far = at(-half - .98) || at(-half - 1.38); if (!foot || top - foot.y > high || top - foot.y < 1.5) continue; const has = some && g > 0 ? w.fit(o, u) : {}; /* what hangs on the wall there */ places.push({ o, has, half, px, pz, nx: nx * g, nz: nz * g, top, tx, tz, kt, foot, far: far && top - far.y < high && top - far.y > 1 ? far : null }); }
      }
    }
    return places;
  }
  const stands = p => { if (p.gate) { const o = w.get(p.gate); return !!o && !o.br; } const k = under(p.tx, p.tz, p.top); return k >= N && Math.abs(nav.y[k] - p.top) < .3; };

  // ---------- ladders ----------
  const occupied = e => list.filter(q => q !== e && (q.kind === LAD || q.kind === TOW) && q.site && q.st !== 'left' && q.st !== 'done').map(q => q.kind === TOW ? { px: q.site.px, pz: q.site.pz, wide: 1 } : q.site);
  function pickWall(e) {
    const taken = occupied(e), d = field(e.k, 1e9, byHand()).dist, foes = A.war.foes(e.s), F = A.war.routes[e.s]?.dist; let best = null, bs = 1e9;
    const at = e.ord?.wall; for (const p of sites()) {
      if (at && Math.hypot(p.px - at.x, p.pz - at.z) > 4.5) continue; if (!A.war.theirs(p.o, e.s) || !(d[p.foot.k] < Infinity) || p.has.turret || taken.some(q => Math.hypot(q.px - p.px, q.pz - p.pz) < (q.wide ? 2.7 : 1.9))) continue;
      let v = (p.has.gallery ? GALLERY.shy : 0) + (p.has.talus ? FOOTING.shy : 0) + d[p.foot.k] + (p.far ? nav.comp[p.far.k] === nav.comp[p.foot.k] ? 40 : 0 : 60) + R(0, 1.5) + (at ? Math.hypot(p.px - at.x, p.pz - at.z) * 20 : 0); if (F && F[p.kt] === Infinity && !(p.far && F[p.far.k] < Infinity)) v += 200;   // from up there you cannot get at anybody
      for (const q of foes) if (Math.abs(q.x - p.px) < 3 && Math.abs(q.z - p.pz) < 3 && q.y > p.top - .5) v += .8; for (const q of taken) v += Math.max(0, 5 - Math.hypot(q.px - p.px, q.pz - p.pz)) * .4; if (v < bs) { bs = v; best = p; }
    }
    return best || (sites().some(p => A.war.theirs(p.o, e.s) && parted(nav.comp[p.foot.k], nav.comp[e.k])) ? 'dry' : null);
  }
  const hopOf = (e, from, to, pts, back, face) => { let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); return { e, s: e.s, from, to, pts, back, len, face, on: [] }; };
  const tie = e => { for (const h of e.hops) (nav.hops.get(h.from) || nav.hops.set(h.from, []).get(h.from)).push(h); };
  function stand(e) {
    const p = e.site, f = e.foot, a = Math.atan2(-p.nx, -p.nz), walk = [p.tx, p.top, p.tz], r = p.half + .1, over = [p.px + p.nx * r, p.top + .15, p.pz + p.nz * r], foot = [p.foot.x, p.foot.y, p.foot.z]; e.st = 'up'; e.push = 0; e.hops = [hopOf(e, p.foot.k, p.kt, [foot, over, walk], 9, a), hopOf(e, p.kt, p.foot.k, [walk, over, foot], 5, a)];
    e.ups = [e.hops[0]]; inward(e, walk);
    tie(e); free(e); A.war.changed(e.s); A.war.tell(`${A.SIDES[e.s]}'s ladder is up.`);
  }
  /* From the top of the wall they let a second ladder down on the inside. */
  function inward(e, walk) {
    const p = e.site, r = p.half + .1, a = Math.atan2(-p.nx, -p.nz); if (p.far) { const q = p.far, edge = [p.px - p.nx * (r - .02), p.top + .1, p.pz - p.nz * (r - .02)], b = [q.x, q.y, q.z]; e.inner = { x: q.x, y: q.y, z: q.z, a: a + Math.PI, lean: Math.atan2(Math.hypot(edge[0] - b[0], edge[2] - b[2]), p.top - q.y), long: long(Math.hypot(edge[0] - b[0], edge[2] - b[2]), p.top - q.y) }; e.hops.push(hopOf(e, p.kt, q.k, [walk, edge, b], 9, a + Math.PI), hopOf(e, q.k, p.kt, [b, edge, walk], 4, a + Math.PI)); }
  }
  /* Nobody can use it any more. Who was on it falls. */
  function unhook(e) { for (const h of e.hops || []) { for (const m of [...h.on]) { m.hop = null; m.k = under(m.x, m.z, m.y); m.top = m.y; m.fall = .01; if (m.k < 0) A.settle(m); } h.on = []; } nav.hops.forEach((l, k) => { const q = l.filter(h => h.e !== e); q.length ? nav.hops.set(k, q) : nav.hops.delete(k); }); e.hops = null; e.inner = null; A.war.changed(e.s); }
  function dropLadder(e, why) { unhook(e); e.st = 'tip'; e.t = 0; e.ang = e.foot.lean; if (why) A.war.tell(why); }
  function ladder(e, dt) {
    if (e.st === 'go') { const d = along(e, dt), g = e.foot; if (Math.hypot(g.x - e.x, g.z - e.z) < .9) { e.st = A.war.rampart.above(e.site).length ? 'hook' : 'raise'; e.t = 0; e.v = 0; e.from = { x: e.x, y: e.y, z: e.z, a: e.a }; } else if (!e.crew.length) { e.st = 'idle'; e.site = e.foot = null; } }
    else if (e.st === 'hook') { // a gallery is in the way: they pull it down first
      if (!e.crew.length) { e.st = 'idle'; e.site = e.foot = null; e.work = 0; return; } e.a += diff(e.a, e.foot.a) * Math.min(1, dt * 4); e.v *= .8; e.work = 1; const l = A.war.rampart.above(e.site), g = l[0]; if (!g) { e.st = 'raise'; e.t = e.work = 0; e.from = { x: e.x, y: e.y, z: e.z, a: e.a }; return; }
      e.t += dt * (.4 + .6 * e.crew.length / 4); const X = e.site.px + e.site.nx * (e.site.half + .8), Z = e.site.pz + e.site.nz * (e.site.half + .8); e.crew.forEach((m, i) => { if (i < 2) { m.haul = A.war.t; m.hook = { x: X, y: g.top + .2, z: Z }; } }); A.war.stir(); if (e.t >= GALLERY.hook) { A.war.rampart.rip(e.site, .6, e.s); e.t = 0; }
    }
    else if (e.st === 'raise') { if (!e.crew.length) { e.st = 'tip'; e.t = 0; e.ang = .9; return; } e.a += diff(e.a, e.foot.a) * Math.min(1, dt * 4); e.v *= .8; e.t += dt * (.4 + .6 * e.crew.length / 4) / (e.site.has.talus ? FOOTING.raise : 1); e.work = 1; if (e.t >= 1.7) { e.work = 0; stands(e.site) ? stand(e) : dropLadder(e); } }
    else if (e.st === 'up') {
      // defenders at the top heave it off if nobody holds it
      e.wait += dt; if (e.wait < .4) return; const s = e.wait; e.wait = 0; const p = e.site; let foe = 0, own = 0; for (const m of A.men) if (!m.dead && Math.abs(m.x - p.tx) < 1.3 && Math.abs(m.z - p.tz) < 1.3 && m.y > p.top - 1.4) m.s === e.s ? own++ : !m.hop && foe++; e.push = foe && !own ? e.push + s * Math.min(2, foe) : Math.max(0, e.push - s); if (e.push > (p.has.talus ? 10 / FOOTING.push : 10)) { dropLadder(e, `${A.SIDES[1 - e.s]} pushed a ladder over.`); }
    } else if (e.st === 'tip') { e.t += dt; e.ang -= dt * (.6 + e.t * 4); if (e.ang < -1.5) { e.ang = -1.5; e.st = 'left'; e.t = 0; w.fx().dust(e.foot.x + Math.sin(e.foot.a) * -2.5, e.foot.y, e.foot.z - Math.cos(e.foot.a) * 2.5, 1, 5); } }
    else if (e.st === 'left' && e.foot) { e.t += dt; if (e.t > 2) { const f = e.foot; e.a = f.a + Math.PI; e.x = f.x + Math.sin(e.a) * 2.7; e.z = f.z + Math.cos(e.a) * 2.7; const k = under(e.x, e.z, f.y); if (k < 0) { e.dead = 1; return; } e.k = k; e.y = yAt(k, e.x, e.z); e.rx = 0; e.foot = e.site = null; e.st = 'idle'; } }
  }
  /* One soldier on a ladder. */
  function climb(m, dt) {
    const h = m.hop, i = h.on.indexOf(m), front = i > 0 ? h.on[i - 1].hd - .66 : 1e9; m.hd = Math.min(front, m.hd + (h.pts[0][1] < h.pts.at(-1)[1] ? 1.45 : 2) * (h.claw ? h.slow || .85 : h.cover ? TOWER.out : 1) * dt); m.ph += dt * 9; m.amp = .5; m.v = 0;
    let d = m.hd, j = 1; for (; j < h.pts.length - 1; j++) { const l = Math.hypot(h.pts[j][0] - h.pts[j - 1][0], h.pts[j][1] - h.pts[j - 1][1], h.pts[j][2] - h.pts[j - 1][2]); if (d <= l) break; d -= l; } const p = h.pts[j - 1], q = h.pts[j], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1, u = Math.min(1, Math.max(0, d / l));
    m.x = mix(p[0], q[0], u); m.y = mix(p[1], q[1], u); m.z = mix(p[2], q[2], u); m.a = h.face; if (m.hd >= h.len) { if (h.cover && h.to >= N) m.rush = A.war.t + TOWER.rush[0]; h.on.splice(i, 1); m.hop = null; m.k = h.to; m.x = cx(h.to) * .5 + q[0] * .5; m.z = cz(h.to) * .5 + q[2] * .5; if (under(m.x, m.z, m.y) !== h.to) { m.x = cx(h.to); m.z = cz(h.to); } m.y = yAt(h.to, m.x, m.z); }
  }
  const open = h => !h.on.length || h.on.at(-1).hd > .66;
  function mount(m, h) { m.hop = h; m.hd = 0; m.foe = m.shot = null; h.on.push(m); }

  // ---------- siege towers ----------
  /* Where a siege tower stands against the wall at p: on flat, dry, open ground, with room on top for its men. Null if it cannot. A moat keeps it away. */
  function berth(p) {
    if (p.berth !== undefined) return p.berth; p.berth = null; if (p.has.talus || p.has.turret) return null; const S = wallOf(p.o), r = p.half + TOWER.off, x = p.px + p.nx * r, z = p.pz + p.nz * r, k = under(x, z, p.foot.y), ux = -p.nz, uz = p.nx; if (k < 0 || k >= N || nav.doors.some(d => Math.hypot(d.x - x, d.z - z) < 3.4)) return null; const y = nav.y[k];
    const firm = (a, b) => { const X = x + ux * a + p.nx * b, Z = z + uz * a + p.nz * b, q = inside(X, Z) ? under(X, Z, y) : -1; return q >= 0 && q < N && nav.pace[q] > 0 && !nav.bog[q] && !grid.wat[cellAt(X, Z)] && Math.abs(nav.y[q] - y) <= TOWER.most ? q : -1; };
    for (const a of [-1.05, -.5, 0, .5, 1.05]) for (const b of [-.95, -.3, .4, 1.1]) if (firm(a, b) < 0) return null;
    let up = y, low = y; for (const a of [-1.05, 0, 1.05]) for (const b of [-.95, 0, .95]) { const v = nav.y[under(x + ux * a + p.nx * b, z + uz * a + p.nz * b, y)]; up = Math.max(up, v); low = Math.min(low, v); } if (p.top - up < 1.2) return null;   // it stands on logs, level with the highest ground under it
    const ways = [], from = new Set(), to = new Set(); for (const u of [-.42, .42]) { const f = firm(u, 1.8), t = under(p.tx + ux * u, p.tz + uz * u, p.top); if (f < 0 || t < N || nav.kind[t - N] !== WALK || Math.abs(nav.y[t] - p.top) > .3 || from.has(f) || to.has(t)) continue; from.add(f); to.add(t); ways.push({ u, from: f, to: t }); } if (!ways.length) return null;
    let sx = x + p.nx * 2.6, sz = z + p.nz * 2.6, sk = inside(sx, sz) ? under(sx, sz, y) : -1; if (sk < 0 || sk >= N || !(nav.pace[sk] > 0) || grid.wat[cellAt(sx, sz)] || nav.comp[sk] !== nav.comp[k]) { sx = x; sz = z; sk = k; }
    return p.berth = { x, y: up, low, z, k, a: Math.atan2(-p.nx, -p.nz), ways, rail: Math.max(S.rail, S.crest - S.top) + .06, high: p.top + Math.max(S.rail, S.crest - S.top) + .06 - up, sx, sz, sk };
  }
  /* Before it has picked a wall it is as high as the nearest one asks. */
  function guess(e) { let best = null, bs = 1e9; for (const p of sites()) { const d = Math.hypot(p.px - e.x, p.pz - e.z); if (d < bs) { bs = d; best = p; } } const S = best && wallOf(best.o); return best ? Math.max(2.6, best.top - best.foot.y + Math.max(S.rail, S.crest - S.top)) : 5; }
  const bulk = new Float32Array(2 * N); bulk.sink = 1; let bulkFor = null; function bulky() { const v = wide(); if (bulkFor !== nav.doors) { bulkFor = nav.doors; for (let k = 0; k < N; k++) { bulk[k] = v[k] + (nav.room[k] < 1.15 ? 30 : 0); bulk[k + N] = nav.kind[k] === GATE ? 1e5 : 0; } } return bulk; }   // it does not fit through a gate
  const ways = e => e.kind === TOW ? bulky() : e.kind === LAD ? byHand() : wide();
  /* Is there a wall that a siege tower from here could use? */
  const room4 = k => { const d = field(k, 1e9, bulky()).dist; return sites().some(p => { const b = berth(p); return b && d[b.k] < TOWER.far; }); };
  function pickTower(e) {
    const taken = occupied(e), d = field(e.k, 1e9, bulky()).dist, foes = A.war.foes(e.s), F = A.war.routes[e.s]?.dist, at = e.ord?.wall; let best = null, bs = 1e9;
    for (const p of sites()) {
      if ((at && Math.hypot(p.px - at.x, p.pz - at.z) > 5) || !A.war.theirs(p.o, e.s)) continue; const b = berth(p); if (!b || !(d[b.k] < 1e4) || taken.some(q => Math.hypot(q.px - p.px, q.pz - p.pz) < (q.wide ? 3.6 : 2.7))) continue;
      let v = d[b.k] + (p.has.gallery ? GALLERY.shy * .6 : 0) + (b.ways.length < 2 ? 8 : 0) + (p.far ? nav.comp[p.far.k] === nav.comp[b.k] ? 40 : 0 : 60) + R(0, 1.5) + (at ? Math.hypot(p.px - at.x, p.pz - at.z) * 20 : 0); if (F && F[p.kt] === Infinity && !(p.far && F[p.far.k] < Infinity)) v += 200; for (const q of foes) if (Math.abs(q.x - p.px) < 3 && Math.abs(q.z - p.pz) < 3 && q.y > p.top - .5) v += .4; if (v < bs) { bs = v; best = p; }
    }
    return best || (sites().some(p => A.war.theirs(p.o, e.s) && berth(p) && parted(nav.comp[p.foot.k], nav.comp[e.k])) ? 'dry' : null);
  }
  /* It is at the wall and the gangway lies on it: two ways up, side by side, hidden from arrows until they step out. */
  function moor(e) {
    const p = e.site, g = e.dock, s = Math.sin(g.a), c = Math.cos(g.a), top = g.y + e.high, at = (u, f, y) => [g.x + c * u + s * f, y, g.z - s * u + c * f]; e.st = 'up'; e.x = g.x; e.z = g.z; e.a = g.a; e.rx = 0; e.push = e.wait = 0; e.ups = []; const down = [];
    for (const { u, from, to } of g.ways) { const l = [at(u, -1.8, nav.y[from]), at(u, -.85, g.y + .55), at(u, -.72, top), at(u * .9, 1.1, top + .03), at(u * .85, TOWER.off - p.half + .2, top + .03), [p.tx + c * u, p.top, p.tz - s * u]], h = hopOf(e, from, to, l, 4, g.a), b = hopOf(e, to, from, [...l].reverse(), 6, g.a), L = (i, j) => Math.hypot(l[j][0] - l[i][0], l[j][1] - l[i][1], l[j][2] - l[i][2]); h.cover = [L(0, 1), h.len]; b.cover = [b.len - h.cover[1], b.len - h.cover[0]]; e.ups.push(h); down.push(b); }
    e.hops = [...e.ups, ...down]; inward(e, [p.tx, p.top, p.tz]); tie(e); free(e); A.war.changed(e.s); A.war.tell(`${A.SIDES[e.s]}'s siege tower is at the wall!`);
  }
  function tower(e, dt) {
    const g = e.dock, far = () => { e.st = 'idle'; e.site = e.dock = e.bed = null; e.v = 0; e.flap = 1; }; if (e.tall && e.high !== e.tall) e.high += Math.max(-dt * .6, Math.min(dt * .6, e.tall - e.high));
    if (e.st === 'go') { along(e, dt); if (Math.hypot(g.sx - e.x, g.sz - e.z) < .9) { e.st = 'line'; e.t = e.late = 0; } }
    else if (e.st === 'line') {
      e.f = null; const l = roll(e, dt, g.x, g.z, .8); if (!e.crew.length) return; if ((e.late += dt) > 25) return far();
      if (l < .5) { e.a += diff(e.a, g.a) * Math.min(1, dt * 2.5); if ((l < .12 || (e.t += dt) > 2.5) && Math.abs(diff(e.a, g.a)) < .05) { if (!stands(e.site)) return far(); e.st = 'dock'; e.v = 0; e.bed = { x: g.x, z: g.z, a: g.a, low: g.low - .04, h: g.y - g.low, n: 0 }; e.t = e.bed.h > .15 ? -TOWER.logs * e.bed.h : 0; } }
    } else if (e.st === 'up') { // defenders who hold the wall there put torches to it
      if ((e.wait += dt) < .4) return; const t = e.wait, p = e.site; e.wait = 0; let foe = 0, own = 0; for (const m of A.men) if (!m.dead && Math.abs(m.x - p.tx) < 1.6 && Math.abs(m.z - p.tz) < 1.6 && m.y > p.top - 1.4) m.s === e.s ? own++ : !m.hop && foe++; e.push = foe && !own ? (e.push || 0) + t * Math.min(2, foe) : Math.max(0, (e.push || 0) - t); if (own && !e.used) { e.used = 1; e.push = 0; } if (e.push > TOWER.torch[e.used ? 1 : 0] * 2) light(e);
    } else if (e.st === 'dock') { // the last bit, and down comes the gangway
      if (!stands(e.site)) return far(); const u = Math.min(1, dt * 4); e.v = 0; e.x += (g.x - e.x) * u; e.z += (g.z - e.z) * u; e.a += diff(e.a, g.a) * u; e.rx *= 1 - u; if (e.bed.h > .15 && e.bed.n < 1) { e.bed.n = Math.min(1, e.bed.n + dt / (TOWER.logs * e.bed.h)); e.work = e.bed.n < 1 ? 1 : 0; } e.y += (g.y - e.y) * u; if (!e.crew.length || Math.abs(e.tall - e.high) > .05) return; e.t += dt; if (e.t > .4) A.war.rampart.rip(e.site, 1.2); /* the gangway goes right through a gallery */ e.flap = 1 - Math.min(1, Math.max(0, e.t - .4) / .7) ** 2; if (e.flap <= 0) { const f = TOWER.off - e.site.half; w.fx().dust(g.x + Math.sin(g.a) * f, g.y + e.high, g.z + Math.cos(g.a) * f, .8, 5); w.jolt(.04); moor(e); A.war.slam(e.s, e.site.tx, e.site.top, e.site.tz); }
    }
  }

  // ---------- rams ----------
  function pickDoor(e) {
    let best = null, bs = 1e9, wait = null; const go = nav.boggy && field(e.k, 1e9, wide()).dist; e.mud = 0; nav.doors.forEach((d, i) => { const o = w.get(d.id); if (!o || o.br || d.lift || d.small || !A.war.theirs(o, e.s) || (e.ord?.gate && e.ord.gate !== d.id)) return; if (list.some(q => q !== e && q.door?.id === d.id && q.crew.length)) { wait = 'wait'; return; } for (const g of [1, -1]) { const r = 2.05 * g, x = d.x + d.nx * r, z = d.z + d.nz * r, k = under(x, z, d.y + .3), q = under(d.x - d.nx * 3.2 * g, d.z - d.nz * 3.2 * g, d.y + .3); if (k < 0 || (q >= 0 && A.war.outside(q))) continue; /* what is behind it is ours already */ if (nav.comp[k] !== nav.comp[e.k]) { const b = k >= N && nav.doors[nav.shut[k - N] - 1]; if (b?.lift ? b.joins.includes(nav.comp[e.k]) : parted(nav.comp[k], nav.comp[e.k])) wait = 'dry'; continue; } if (go && !(go[k] < Infinity)) { e.mud = 1; continue; } const v = Math.hypot(x - e.x, z - e.z); if (v < bs) { bs = v; best = { id: d.id, n: i + 1, x, z, k, a: Math.atan2(-d.nx * g, -d.nz * g) }; } } }); return best || wait; // one ram per gate; the next one waits its turn. 'dry': once the drawbridge is down
  }
  function ram(e, dt) {
    const d = e.door, o = d && w.get(d.id); if (e.st === 'go') { along(e, dt, A.war.siege.escort(e.s)); if (Math.hypot(d.x - e.x, d.z - e.z) < 1.2) e.st = 'line'; }
    else if (e.st === 'line') { e.f = null; const l = roll(e, dt, d.x, d.z, .7); if (l < .4) { e.a += diff(e.a, d.a) * Math.min(1, dt * 3); if (l < .12 || (e.t += dt) > 3) if (Math.abs(diff(e.a, d.a)) < .05) { e.st = 'ram'; e.t = 0; e.v = 0; } } }
    else if (e.st === 'ram') {
      e.v = 0; if (!e.crew.length) { e.log *= .9; e.work = 0; return; } e.work = 1; const was = e.t; e.t += dt * (.45 + .55 * e.crew.length / 6); e.log = e.t < 1.6 ? -.75 * Math.sin(Math.min(1, e.t / 1.5) * 1.5708) : e.t < 1.76 ? mix(-.75, .22, (e.t - 1.6) / .16) : mix(.22, 0, Math.min(1, (e.t - 1.76) / .5));
      if (was < 1.76 && e.t >= 1.76) { A.war.door(d.id, RAMS.blow, d.x + Math.sin(d.a) * 2, d.z + Math.cos(d.a) * 2, d.a); w.jolt(.05); } if (e.t > 2.3) e.t = 0; if (!o || o.br || !o.sh) { e.st = 'back'; e.t = 0; e.work = 0; }
    } else if (e.st === 'back') { // out of the way, so the others can get in
      e.t += dt; e.log *= .9; e.v = .5; const s = Math.sin(d.a), c = Math.cos(d.a), on = e.k >= N && nav.kind[e.k - N] === BRIDGE, side = e.t > 1.6 && !on ? .55 : 0, X = e.x + (-s + c * side) * .95 * dt, Z = e.z + (-c - s * side) * .95 * dt, k = step(e.k, X, Z); if (k >= 0) { e.k = k; e.x = X; e.z = Z; if (on) e.t = Math.min(e.t, 1.7); } if (e.t > 4.4 || k < 0) { e.v = 0; e.door = null; e.st = 'idle'; e.fail = 1; }
    }
  }

  // ---------- catapults ----------
  const reach = (C, e, y) => C.range + Math.max(-7, Math.min(8, e.y - y));
  /* One throw, never quite where it was meant to go: the crew finds the distance stone by stone, and starts again for a new target. */
  function toss(e, C, from, t, hot, small) {
    const dx = t.x - from.x, dz = t.z - from.z, d = Math.hypot(dx, dz) || 1, z = e.zero, same = z && Math.hypot(z.x - t.x, z.z - t.z) < C.same && Math.hypot(z.X - e.x, z.Z - e.z) < .5, m = same ? Math.max(C.best, z.m * C.learn) : 1; e.zero = { x: t.x, z: t.z, X: e.x, Z: e.z, m };
    const bell = () => R(-1, 1) + R(-1, 1) + R(-1, 1), r = (C.miss[0] + C.miss[1] * d) * m * (Math.random() < C.slip ? 3 : 1), a = Math.max(3 - d, bell() * r), b = bell() * r * C.aside;
    w.throw(from, { x: t.x + (dx * a - dz * b) / d, y: t.y, z: t.z + (dz * a + dx * b) / d }, hot, small, Math.random() < C.lucky ? .9 : R(...C.power), undefined, e.s, e);
  }
  /* A wall worth throwing at: it keeps us out, and we are on the right side of it. */
  const bars = (p, s) => p.far && A.war.theirs(p.o, s) && A.war.outside(p.foot.k) && !A.war.outside(p.far.k);
  /* What to break: walls with enemies right behind them, else any wall seen from outside, else (an inner castle on a cliff) the gatehouse. */
  function barriers(s) {
    const l = sites().filter(p => bars(p, s)), c = new Set(); for (const q of A.war.foes(s)) if (q.k >= 0) c.add(nav.comp[q.k]); const g = l.filter(p => c.has(nav.comp[p.far.k])); if (g.length) return g;
    let X = 0, Z = 0, n = 0; for (const o of w.objs) if (o.t === 'wall') { X += (o.x + o.x2) / 2; Z += (o.z + o.z2) / 2; n++; } const out = l.filter(p => (p.px - X / n) * p.nx + (p.pz - Z / n) * p.nz > 0); if (out.length) return out;
    const gates = []; for (const d of nav.doors) { const o = w.get(d.id); if (!o || o.br || d.small) continue; for (const q of [1, -1]) { const at = r => under(d.x + d.nx * r * q, d.z + d.nz * r * q, d.y + .3), a = at(2.4), b = at(-3.2); if (a >= 0 && b >= 0) gates.push({ gate: d.id, o, px: d.x, pz: d.z, nx: d.nx * q, nz: d.nz * q, top: d.y + 4.4, foot: { k: a }, far: { k: b } }); } } return gates.filter(p => bars(p, s));
  }
  /* Where to stand: within reach of a wall, but no closer than needed, and not on top of another catapult. */
  function pickPost(e) {
    const P = barriers(e.s), d = field(e.k, 1e9, wide()).dist, pals = list.filter(q => q !== e && rolls(q) && q.post); let best = -1, bs = 1e9; if (!P.length) return -1;
    for (let k = 0; k < N; k++) {
      if (k % W & 1 || !(d[k] < bs) || nav.pace[k] < .55 || nav.room[k] < 1.2 || grid.wat[cellAt(cx(k), cz(k))]) continue; const x = cx(k), z = cz(k), me = { y: nav.y[k] }; if (pals.some(q => Math.hypot(cx(q.post.k) - x, cz(q.post.k) - z) < 3.4)) continue;
      let near = 1e9, ok = false; for (const p of P) { const X = x - p.px, Z = z - p.pz, r = Math.hypot(X, Z); if (r < near) near = r; if (!ok && r > CATAPULT.near + 1 && r < reach(CATAPULT, me, p.top - 1.9) - .6 && X * p.nx + Z * p.nz > r * .3) ok = true; }
      const v = d[k] + Math.max(0, CATAPULT.range - near) * 1.5; if (ok && v < bs) { bs = v; best = k; }
    }
    return best;
  }
  /* What to throw at: a wall that keeps us out, then towers and walls with enemies on them, then crowds. */
  function pickTarget(e) {
    const war = A.war, foes = war.foes(e.s), own = war.foes(1 - e.s), far = (x, z) => Math.hypot(x - e.x, z - e.z), inReach = (d, y) => d > CATAPULT.near && d < reach(CATAPULT, e, y), safe = (x, y, z, r) => !own.some(m => Math.abs(m.x - x) < r && Math.abs(m.z - z) < r && Math.abs(m.y - y) < 5);
    if (war.attacks(e.s) && !war.wayIn(e.s)) {
      let best = null, bs = 1e9; const pals = list.filter(q => q !== e && rolls(q) && q.s === e.s && q.aim?.site && stands(q.aim.site)).map(q => q.aim.site);
      for (const p of barriers(e.s)) { const d = far(p.px, p.pz); if (!inReach(d, p.top - 1.9) || !safe(p.px, p.top, p.pz, 2.6)) continue; let v = d * .5 + (e.aim?.site === p ? -6 : 0); for (const q of pals) v -= Math.hypot(q.px - p.px, q.pz - p.pz) < 1.2 ? 5 : 0; const facing = (e.x - p.px) * p.nx + (e.z - p.pz) * p.nz; if (facing < 0) v += 14; if (v < bs) { bs = v; best = p; } }
      if (best) { const g = (e.x - best.px) * best.nx + (e.z - best.pz) * best.nz > 0 ? 1 : -1; return { site: best, x: best.px + best.nx * g * .6, y: best.top - 1.9, z: best.pz + best.nz * g * .6 }; }
    }
    let best = null, bs = 1.5; for (let i = 0; i < 26 && foes.length; i++) {
      const q = foes[Math.random() * foes.length | 0], d = far(q.x, q.z); if (!inReach(d, q.y) || !safe(q.x, q.y, q.z, 3.4)) continue; let v = (q.e ? 5 : 0) + (q.on || q.k >= N ? 3 : 0) - d * .04; for (const m of foes) if (Math.abs(m.x - q.x) < 1.6 && Math.abs(m.z - q.z) < 1.6 && Math.abs(m.y - q.y) < 1.5) v++; if (v > bs) { bs = v; const p = q.on && war.attacks(e.s) ? w.get(q.on) : 0; const wall = q.k >= N && nav.kind[q.k - N] === WALK && war.attacks(e.s); best = p ? { x: p.x, y: q.y - 1.6, z: p.z } : { x: q.x, y: q.y + (wall ? -1.2 : .2), z: q.z }; }
    }
    return best;
  }
  function catapult(e, dt) {
    if (!e.crew.length) { e.work = 0; e.v = 0; return; } e.t += dt * (.4 + .6 * e.crew.length / 3) * (e.st === 'load' ? e.quick || 1 : 1);
    if (e.st === 'fire') { e.arm = mix(LOADED, FIRED, Math.min(1, e.t / .15)); if (e.t >= .13 && e.ball) { e.ball = 0; toss(e, CATAPULT, { x: e.x + Math.sin(e.a) * .5, y: e.y + 2.2, z: e.z + Math.cos(e.a) * .5 }, e.aim, e.kind === HOT); } if (e.t > .5) { e.st = 'load'; e.t = 0; } return; }
    if (e.st === 'load') { e.v = 0; const u = e.t / CATAPULT.reload; e.work = u < .8 ? 1 : 0; e.arm = mix(FIRED, LOADED, Math.min(1, u / .7)); if (u > .8) e.ball = 1; if (u >= 1) { e.st = 'aim'; e.t = R(-.6, 0); e.aim = null; } return; }
    // idle, aiming or on the way
    if (e.ord?.hit) { // a target of the player's choice: within reach of it first, then stone after stone
      const t = aimOf(e), d = t && Math.hypot(t.x - e.x, t.z - e.z); e.work = 0; e.break = false; e.idle = 0; if (!t) { e.ord = e.aim = e.post = null; return; }
      e.far = !(d > CATAPULT.near && d < reach(CATAPULT, e, t.y)); if (e.far) { e.aim = null; if (e.post && e.f && Math.hypot(cx(e.post.k) - e.x, cz(e.post.k) - e.z) > .6) along(e, dt); else { e.post = null; e.v *= .6; } return; } e.post = null; if (!e.aim) { e.aim = t; e.t = Math.min(e.t, 0); }
    }
    const war = A.war, siege = !e.ord && war.attacks(e.s) && war.holder >= 0 && !war.wayIn(e.s), post = siege && e.post; if (!siege) e.post = null; e.break = !!post;
    if (post && Math.hypot(cx(post.k) - e.x, cz(post.k) - e.z) > .7 && (e.late -= dt) > 0) { e.aim = null; e.work = 0; along(e, dt); return; }
    e.work = 0; e.wait -= dt; if (!e.aim && e.wait <= 0) { e.wait = R(.7, 1.1); e.aim = pickTarget(e); if (post && !e.aim && ++post.idle > 3) e.post = null; else if (post && e.aim) post.idle = 0; }
    if (e.aim) { e.idle = 0; e.v *= .7; const a = Math.atan2(e.aim.x - e.x, e.aim.z - e.z), d = diff(e.a, a); e.a += Math.sign(d) * Math.min(Math.abs(d), .8 * dt); if (Math.abs(d) < .03 && e.t > .3) { if (e.aim.site && !stands(e.aim.site)) { e.aim = null; return; } e.st = 'fire'; e.t = 0; } return; }
    if (e.ord) { e.v = 0; return; }
    // nothing in reach: wait with the others, and after a while roll closer, but not into the fight
    const F = war.routes[e.s], f = !war.attacks(e.s) || post ? null : war.field(e.s) && (e.idle += dt) < 8 ? war.field(e.s) : F && F.dist[e.k] > 14 ? F : null; if (f && f.next[e.k] >= 0 && !list.some(q => q !== e && rolls(q) && Math.hypot(q.x - e.x, q.z - e.z) < 3.2 && f.dist[q.k] <= f.dist[e.k])) { e.f = f; along(e, dt); } else e.v = 0;
  }

  // ---------- scorpions and small catapults ----------
  /* The man you play works it himself (e.hand, weapons.js): he counts as one more of the crew and loads faster, and it turns and shoots when you say so. */
  const hands = e => e.crew.length + (e.hand ? 1 : 0), haste = e => e.hand ? A.war.eyes.arms.haste(e) : 1;
  /* Turns the bow or the frame; returns how far off it still is. */
  function swing(e, a, dt) { const d = diff(e.b, a); e.b += Math.sign(d) * Math.min(Math.abs(d), 1.3 * dt); return Math.abs(diff(e.b, a)); }
  function scorpion(e, dt) {
    if (!hands(e)) { e.work = 0; return; } e.t += dt * (.3 + .35 * hands(e)) * (e.st === 'load' ? (e.quick || 1) * haste(e) : 1);
    if (e.st === 'load') { e.work = e.t < SCORPION.reload * .8 ? 1 : 0; if (!e.hand) e.up += (0 - e.up) * Math.min(1, dt * 2); if (e.t > SCORPION.reload * .85) e.ball = 1; if (e.t >= SCORPION.reload) { e.st = 'aim'; e.t = 0; e.aim = null; } return; }
    e.work = 0; if (e.hand) return; e.wait -= dt; if (e.aim && (e.aim.q.dead || e.aim.q.up || e.t > 3)) e.aim = null; if (!e.aim) { if (e.wait <= 0) { e.wait = R(.4, .8); e.aim = A.war.pickBolt(e); e.t = 0; } return; }
    const { q, T } = e.aim, d = Math.hypot(q.x - e.x, q.z - e.z), rise = Math.atan2((q.y + .5 - e.y - 1.1 + 7 * T * T) / T, d / T); e.up += (rise - e.up) * Math.min(1, dt * 5);
    if (swing(e, Math.atan2(q.x - e.x, q.z - e.z), dt) < .03 && e.t > .5) { A.war.shootBolt(e, e.aim); e.ball = 0; e.st = 'load'; e.t = 0; e.aim = null; }
  }
  /* The small catapult: enemy siege engines first, then crowds. */
  function pickSmall(e) {
    const meant = e.ord?.hit?.e; if (meant && !meant.dead && Math.hypot(meant.x - e.x, meant.z - e.z) > SMALLCAT.near && Math.hypot(meant.x - e.x, meant.z - e.z) < reach(SMALLCAT, e, meant.y)) return { q: meant, y: meant.y + .6 };
    const foes = chosen(e, reach(SMALLCAT, e, e.y)) || A.war.foes(e.s), own = A.war.foes(1 - e.s), far = q => Math.hypot(q.x - e.x, q.z - e.z), good = (q, d) => d > SMALLCAT.near && d < reach(SMALLCAT, e, q.y) && !own.some(m => Math.abs(m.x - q.x) < 2.2 && Math.abs(m.z - q.z) < 2.2 && Math.abs(m.y - q.y) < 4); let best = null, bs = foes === A.war.foes(e.s) ? 1.4 : 0;
    if (bs) for (const q of list) if (q.s !== e.s && (q.kind === TOW ? q.st !== 'done' && !q.dead && (q.crew.length || q.st === 'up') : q.crew.length && !['up', 'raise', 'tip', 'left', 'done'].includes(q.st))) { const d = far(q), v = (q.kind === TOW ? 9 : 6) - d * .1 + R(0, 2); if (v > bs && good(q, d)) { bs = v; best = { q, y: q.y + (q.kind === TOW ? q.high * .5 : .6) }; } }
    for (let i = 0; i < 20 && foes.length; i++) { const q = foes[Math.random() * foes.length | 0], d = far(q); if (q.up || q.hop || !good(q, d)) continue; let v = -d * .04; for (const m of foes) if (Math.abs(m.x - q.x) < 1.2 && Math.abs(m.z - q.z) < 1.2 && Math.abs(m.y - q.y) < 1.2) v += m.big ? 4 : 1; if (v > bs) { bs = v; best = { q, y: q.y + .2 }; } }
    return best;
  }
  function smallcat(e, dt) {
    if (!hands(e)) { e.work = 0; return; } e.t += dt * (.3 + .35 * hands(e)) * (e.st === 'load' ? (e.quick || 1) * haste(e) : 1);
    if (e.st === 'fire') {
      e.arm = mix(LOADED, FIRED, Math.min(1, e.t / .14)); if (e.t >= .12 && e.ball && e.hand) { e.ball = 0; w.throw({ x: e.x + Math.sin(e.b) * .35, y: e.y + 1.4, z: e.z + Math.cos(e.b) * .35 }, e.aim, false, 1, ARMS.stone.k, undefined, e.s, e); } else if (e.t >= .12 && e.ball) { e.ball = 0; const { q, y } = e.aim, d = Math.hypot(q.x - e.x, q.z - e.z), T = Math.min(2.7, Math.max(1.1, d / 13)), l = q.v > .1 ? Math.min(3, q.v * T * .85) : 0; toss(e, SMALLCAT, { x: e.x + Math.sin(e.b) * .35, y: e.y + 1.4, z: e.z + Math.cos(e.b) * .35 }, { x: q.x + Math.sin(q.a) * l, y, z: q.z + Math.cos(q.a) * l }, false, 1); }
      if (e.t > .5) { e.st = 'load'; e.t = 0; e.aim = null; } return;
    }
    if (e.st === 'load') { const u = e.t / SMALLCAT.reload; e.work = u < .8 ? 1 : 0; e.arm = mix(FIRED, LOADED, Math.min(1, u / .7)); if (u > .8) e.ball = 1; if (u >= 1) { e.st = 'aim'; e.t = R(-.4, 0); } return; }
    e.work = 0; if (e.hand) return; e.wait -= dt; if (e.aim && (e.aim.q.dead || e.aim.q.up || e.t > 4)) e.aim = null; if (!e.aim) { if (e.wait <= 0) { e.wait = R(.6, 1); e.aim = pickSmall(e); e.t = Math.min(e.t, 0); } return; }
    if (swing(e, Math.atan2(e.aim.q.x - e.x, e.aim.q.z - e.z), dt) < .04 && e.t > .3) { e.st = 'fire'; e.t = 0; }
  }

  // ---------- hot oil ----------
  /* Where most of them stand right below. */
  function pickPour(e) {
    const l = (chosen(e, HOTOIL.reach) || A.war.foes(e.s)).filter(q => !q.dead && !q.up && !q.on && !q.deep && Math.abs(q.x - e.x) < HOTOIL.reach && Math.abs(q.z - e.z) < HOTOIL.reach && e.y - q.y > HOTOIL.drop && Math.hypot(q.x - e.x, q.z - e.z) < HOTOIL.reach && !(!q.hop && q.k >= N && nav.kind[q.k - N] === GATE)); let best = null, bs = 0;
    for (const q of l) { let v = 0; for (const m of l) if (Math.hypot(m.x - q.x, m.z - q.z) < HOTOIL.r) v += m.big ? 3 : 1; if (v > bs) { bs = v; best = q; } } return best && (bs >= HOTOIL.least || e.idle > HOTOIL.bored) ? { x: best.x, y: best.y, z: best.z } : l.length ? 'few' : null;
  }
  function oil(e, dt) {
    if (e.st === 'pour') {
      const g = e.aim, s = Math.sin(e.b), c = Math.cos(e.b), x0 = e.x + s * .42, y0 = e.y + .95, z0 = e.z + c * .42, T = Math.sqrt(Math.max(.5, y0 - g.y) / 8), was = e.t; e.t += dt; e.work = 0; e.arm = e.t < .45 ? mix(0, 1.95, e.t / .45) : e.t > T + 1.1 ? mix(1.95, 0, Math.min(1, (e.t - T - 1.1) / .5)) : 1.95;
      if (e.t > .3 && e.t < 1.4) { e.ball = 0; for (let n = dt * 150; n > Math.random(); n--) w.fx().drip(x0 + R(-.08, .08), y0, z0 + R(-.08, .08), [(g.x - x0) / T + R(-.7, .7), R(-.4, .5), (g.z - z0) / T + R(-.7, .7)], R(.045, .1), Math.random() < .3 ? 0xe2a63c : 0x9a5e12); }
      for (const q of [.35, .7, 1.05]) if (was < q + T && e.t >= q + T) { A.war.scald(e.s, g.x, g.y, g.z, e.y, e); w.fx().dust(g.x, g.y, g.z, .9, 4, 0xe6dccb); } if (e.t > T + 1.7) { e.st = 'load'; e.t = 0; e.arm = 0; e.aim = null; } return;
    }
    e.arm *= .8; if (!hands(e)) { e.work = 0; return; } if (e.st === 'idle') { e.st = 'load'; e.t = HOTOIL.heat * .4; }
    if (e.st === 'load') { e.t += dt * hands(e) / 2 * haste(e); const u = e.t / HOTOIL.heat; e.work = u < .25 ? 1 : 0; if (u > .2) e.ball = 1; if (u > .6 && Math.random() < dt * 2.5) w.fx().puff(e.x + R(-.15, .15), e.y + 1.1, e.z + R(-.15, .15), R(.12, .22), w.fx().shade(0xe6dccb, .05), [R(-.15, .15), R(.5, 1), R(-.15, .15)], R(.8, 1.4)); if (u >= 1) { e.st = 'aim'; e.t = e.idle = 0; } return; }
    e.work = 0; if (Math.random() < dt * 3) w.fx().puff(e.x + R(-.15, .15), e.y + 1.1, e.z + R(-.15, .15), R(.12, .24), w.fx().shade(0xe6dccb, .05), [R(-.15, .15), R(.5, 1), R(-.15, .15)], R(.8, 1.4));
    if (e.hand) return; if ((e.wait -= dt) <= 0) { e.wait = .3; const g = pickPour(e); e.idle = g === 'few' ? e.idle + .3 : g ? e.idle : 0; e.aim = g && g !== 'few' ? g : null; } if (e.aim && swing(e, Math.atan2(e.aim.x - e.x, e.aim.z - e.z), dt * 1.8) < .12) { e.st = 'pour'; e.t = 0; e.idle = 0; if (!e.told) { e.told = 1; A.war.tell(`${A.SIDES[e.s]} pours hot oil!`); } }
  }

  // ---------- rolling shields ----------
  /* Rolls in front of the archers and stays there, turned to where the arrows come from (cover.js picks the place). */
  function screen(e, dt) {
    if (!e.crew.length) { e.v = 0; return; } const turned = a => { const d = diff(e.a, a); e.a += Math.sign(d) * Math.min(Math.abs(d), .9 * dt); return Math.abs(d) < .05; };
    if (e.st === 'go') { along(e, dt); if (Math.hypot(e.at.x - e.x, e.at.z - e.z) < .5 || (e.t += dt) > 70) { e.st = 'turn'; e.t = 0; e.f = null; } } else if (e.st === 'turn') { e.v *= .7; if (turned(e.at.a) || (e.t += dt) > 5) { e.st = 'set'; e.v = 0; e.t = 0; e.at.in = A.war.t; } }
    else { e.v = 0; if (e.st === 'set' && (e.t += dt) > 1) { e.t = 0; const a = A.war.cover.facing(e.s, e.x, e.z); if (a !== null) e.face = a; } if (e.st === 'set' && e.face !== undefined && Math.abs(diff(e.a, e.face)) > .25) turned(e.face); }
  }

  // ---------- orders from the player ----------
  /* What an engine with a target aims at right now; nothing once it is done. */
  function aimOf(e) {
    const h = e.ord?.hit; if (!h) return null; if (h.e) return h.e.dead || h.e.fire ? null : { x: h.e.x, y: h.e.y + .6, z: h.e.z }; if (h.prey) { const q = h.prey.find(q => !q.dead && !q.up); return q ? { x: q.x, y: q.y + .2, z: q.z } : null; }
    const o = h.wall ? w.objs.find(o => o.t === 'wall' && (p => Math.hypot(p.x - h.x, p.z - h.z) < .5)(w.onWall(o, h.x, h.z))) : w.get(h.id); if (!o || o.t === 'ruin' || o.br) return null; const dx = e.x - h.x, dz = e.z - h.z, l = Math.hypot(dx, dz) || 1, r = h.wall ? wallOf(o).half - .02 : h.r; return { x: h.x + dx / l * r, y: h.y, z: h.z + dz / l * r };
  }
  /* The men a fixed engine was told to shoot, if any of them is within r. */
  function chosen(e, r) { const h = e.ord?.hit; if (!h) return null; const all = (h.e ? h.e.crew : h.prey || []).filter(q => !q.dead); if (!all.length && (!h.e || h.e.dead)) { e.ord = null; return null; } const l = all.filter(q => !q.up && Math.hypot(q.x - e.x, q.z - e.z) < r); return l.length ? l : null; }
  /* The nearest place from where it can throw at t. */
  function within(e, t) { const d = field(e.k, 1e9, wide()).dist; let best = -1, bs = 1e9; for (let k = 0; k < N; k++) { if (k % W & 1 || !(d[k] < bs) || nav.pace[k] < .55 || nav.room[k] < 1.1 || grid.wat[cellAt(cx(k), cz(k))]) continue; const r = Math.hypot(cx(k) - t.x, cz(k) - t.z); if (r < CATAPULT.near + 1 || r > reach(CATAPULT, { y: nav.y[k] }, t.y) - .6 || list.some(q => q !== e && Math.hypot((q.post ? cx(q.post.k) : q.x) - cx(k), (q.post ? cz(q.post.k) : q.z) - cz(k)) < 3.2)) continue; bs = d[k]; best = k; } return best; }
  const UP = { make: 1, dock: 1, up: 1, raise: 1, tip: 1, left: 1, done: 1 };
  /* c: an order as in orders.js, with site: the part of a building that was clicked. Returns what is wrong, or nothing. */
  function order(e, c) {
    if (e.fire || e.dead || UP[e.st]) return 'busy'; const stop = () => { if (parks(e)) { e.st = 'idle'; e.door = e.site = null; } else if (e.st === 'sent') e.st = 'aim'; e.ord = e.post = e.f = null; e.goal = -1; e.v = 0; e.lost = 0; e.fail = 0; e.wait = 0; if (e.st !== 'fire') e.aim = null; };
    if (c.kind === 'free') { stop(); return ''; }
    if (c.kind === 'gate' || c.gate) { const id = c.gate || c.id; if (e.kind === RAM) { stop(); e.ord = { gate: id }; return ''; } }
    if (c.site && A.war.theirs(c.site.o, e.s) && !(e.kind === RAM)) {
      const { o, x, y, z } = c.site; if (e.kind === LAD || e.kind === TOW) { if (o.t === 'wall') { stop(); e.ord = { wall: { x, z } }; return ''; } }
      else if (rolls(e)) { stop(); const p = o.t === 'wall' ? w.onWall(o, x, z) : o, b = o.t === 'wall' ? 0 : w.BOX[o.t]; e.ord = { hit: { wall: o.t === 'wall', id: o.id, x: p.x, z: p.z, y, r: b ? Math.min(b[0], b[2]) * .8 : 1.6 } }; return ''; }
    }
    if (c.kind === 'hit') { if (e.kind === SCR) return 'cover'; if (opener(e)) return 'men'; stop(); e.ord = { hit: { prey: c.prey, e: c.e } }; return ''; }
    if (fixed(e)) return 'fixed'; if (c.on || (c.kind === 'gate')) return 'ground';
    const k = nearest(c.x, c.z, c.y ?? 0, c.y === undefined ? 0 : .6, k => k < N && nav.comp[k] === nav.comp[e.k] && nav.room[k] > .9 && !grid.wat[cellAt(cx(k), cz(k))] && !list.some(q => q !== e && !q.dead && Math.hypot((q.goal >= 0 ? cx(q.goal) : q.x) - cx(k), (q.goal >= 0 ? cz(q.goal) : q.z) - cz(k)) < 3.2)); if (k < 0) return 'ground';
    if (nav.boggy && e.kind !== LAD && !(field(k, 1e9, ways(e)).dist[e.k] < Infinity)) return 'marsh'; stop(); e.ord = { go: 1 }; e.goal = k; if (rolls(e) && e.st === 'fire') e.ball = 0; e.st = 'sent'; e.redo = 1; e.t = 0; return '';
  }
  /* On the way to the place the player picked. There a catapult shoots at whatever it can reach; a ram or a ladder waits. */
  function sent(e, dt) { if (!e.crew.length) { e.v = 0; return; } if (rolls(e)) { e.work = 0; e.arm += (LOADED - e.arm) * Math.min(1, dt); } if (!e.f) return; if (Math.hypot(cx(e.goal) - e.x, cz(e.goal) - e.z) < .5 || (e.t += dt) > 150) { e.v = 0; e.f = null; e.st = parks(e) ? 'wait' : e.ball ? 'aim' : 'load'; e.t = 0; return; } along(e, dt); }

  /* A ladder that men without a way in make where m stands. Returns it, null if there is no room here, or 'none' if no wall can be climbed. */
  function craft(m) { const e = add({ kind: LAD, s: m.s, x: m.x, y: m.y, z: m.z, a: m.a, crew: 0 }); if (!e) return null; Object.assign(e, { st: 'make', lost: 0, fail: 0, work: 0, site: null, foot: null, hurt: 0, ord: null, old: 0 }); const p = pickWall(e); if (!p || p === 'dry') { list = list.filter(q => q !== e); return 'none'; } lastJoin = 0; return e; }
  function make(e, dt) { e.v = 0; e.work = e.crew.length ? 1 : 0; e.old += dt; if (!e.crew.length) { if (e.old > 25) e.dead = 1; return; } e.t += dt * e.crew.length / NEED[LAD]; if (Math.random() < dt * 3) { const m = e.crew[Math.random() * e.crew.length | 0]; m.lunge = 1; w.fx().burst(m.x + Math.sin(m.a) * .3, m.y + .3, m.z + Math.cos(m.a) * .3, [.15, .1, .15, 0], 'wood', 2, [0, 0], .35); } if (e.t >= MAKE.time) { e.st = 'idle'; e.t = 0; e.work = 0; } }

  // ---------- set alight by a party from the castle ----------
  function light(e) { if (e.fire || e.dead) return; e.fire = .01; e.aim = e.post = null; e.work = e.v = 0; if (e.st === 'up') { unhook(e); e.st = 'done'; } free(e); w.burn(e.x, e.y + .5, e.z, RIDE.burn); A.war.tell(`${A.SIDES[e.s]}'s ${ENAMES[e.kind]} is burning!`); }
  function flames(e, dt) { e.fire += dt; for (let n = dt * (e.kind === TOW ? 90 : 26); n > Math.random(); n--) w.fx().lick(e.x + R(-.9, .9), e.y + R(.3, e.kind === TOW ? e.high + .6 : 1.7), e.z + R(-.9, .9), R(.4, .9)); if (e.fire > RIDE.burn) smash(e); }
  /* Is there a siege tower at this point, of anybody but side s? */
  const struck = (x, y, z, s) => list.some(e => e.kind === TOW && e.s !== s && !e.dead && y > e.y && y < e.y + e.high + .8 && touch(e, x, z, .15));
  /* Is this point right next to the engine? */
  function touch(e, x, z, r) { const dx = x - e.x, dz = z - e.z, s = Math.sin(e.a), c = Math.cos(e.a), h = HALF[e.kind]; return Math.abs(dx * c - dz * s) < h[0] + r && Math.abs(dx * s + dz * c) < h[1] + r; }

  // ---------- each moment of the battle ----------
  const WORK = [ladder, ram, catapult, catapult, scorpion, smallcat, oil, tower, screen];
  function tick(dt) {
    const fight = A.war.on; for (const e of list) {
      if (e.fire) { flames(e, dt); continue; } const x = e.x, z = e.z; if (fight) e.st === 'sent' ? sent(e, dt) : e.st === 'wait' ? e.v = 0 : e.st === 'make' ? make(e, dt) : WORK[e.kind](e, dt); else if (e.st === 'march') { if (along(e, dt) !== undefined && Math.hypot(e.to.x - e.x, e.to.z - e.z) < .25 || (e.t += dt) > 240) { e.st = 'idle'; e.v = 0; } } else e.v *= .6;
      if (!fixed(e) && (x !== e.x || z !== e.z)) { lie(e, Math.min(1, dt * 8)); if (nav.spiked && fight && e.kind !== LAD && e.k < N && nav.spike[e.k]) w.crush(e.x, e.z); if (fight && e.kind !== LAD) A.war.pits.cart(e); } if (e.st !== 'up' && e.st !== 'left') { seat(e, dt); if (e.kind !== LAD) shove(e, dt); } else if (e.kind === TOW) shove(e, dt);
    }
    if (list.some(e => e.dead)) list = list.filter(e => !e.dead);
  }
  /* Slow decisions, one per picture: which wall, which gate, who takes over from fallen crew. Returns true if it did work. */
  function think(now) {
    for (const e of list) if (e.redo) { e.redo = 0; if (e.goal >= 0 && nav.pace[e.goal]) { e.f = field(e.goal, 1e9, ways(e)); if (e.f.dist[e.k] < Infinity) return true; } if (e.st === 'go') e.st = 'idle'; else if (e.st === 'sent') { e.f = null; e.goal = -1; e.st = parks(e) ? 'wait' : 'aim'; } return true; }
    for (const e of list) if (e.st === 'idle' && e.crew.length && opener(e) && !(e.lost > now) && (e.ord || !A.war.siege.holds(e.s))) {
      const p = e.kind === LAD ? pickWall(e) : e.kind === TOW ? pickTower(e) : pickDoor(e); e.dry = p === 'dry'; if (p === 'wait' || e.dry) { e.lost = now + 1500; if (e.dry && !A.war.hands(e.s)) free(e); /* nobody else is there to pull the drawbridge down */ return true; } if (!p && e.ord) { e.ord = null; A.war.tell(`There is no room for that ${ENAMES[e.kind]} there. Its crew looks for another place.`); return true; } if (!p) { e.lost = now + 4000; e.fail = (e.fail || 0) + 1; if (e.fail > 1) { e.st = e.kind === LAD ? 'left' : 'done'; if (e.kind === TOW) A.war.tell(`${A.SIDES[e.s]}'s siege tower finds no flat, open ground at a wall. Its crew leaves it.`); else if (e.mud) A.war.tell(`${A.SIDES[e.s]}'s ram cannot get through the marsh. Its crew leaves it.`); free(e); } return true; }
      e.fail = 0; if (e.kind === LAD) { e.site = p; const f = p.foot, r = p.half + .08, run = Math.hypot(p.px + p.nx * r - f.x, p.pz + p.nz * r - f.z); e.foot = { x: f.x, y: f.y, z: f.z, a: Math.atan2(-p.nx, -p.nz), lean: Math.atan2(run, p.top - f.y), long: long(run, p.top - f.y) }; e.goal = f.k; } else if (e.kind === TOW) { e.site = p; e.dock = { ...berth(p) }; e.tall = e.dock.high; e.goal = e.dock.sk; } else { e.door = p; e.goal = p.k; } e.ang = undefined; e.f = field(e.goal, 1e9, ways(e)); e.st = 'go'; e.t = 0; return true;
    }
    for (const e of list) if (e.kind === SCR && e.crew.length && !e.ord && e.st !== 'turn' && !(e.lost > now) && A.war.attacks(e.s)) { const g = A.war.cover.place(e); e.lost = now + 2200; if (!g) return true; const f = field(g.k, 1e9, wide()); if (!(f.dist[e.k] < Infinity)) return true; e.at = g; e.goal = g.k; e.f = f; e.st = 'go'; e.t = 0; return true; }
    for (const e of list) if (e.ord?.hit && e.far && rolls(e) && e.crew.length && !e.post && e.st !== 'fire' && !(e.lost > now)) { const t = aimOf(e), k = t ? within(e, t) : -1; if (k < 0) { e.lost = now + 3000; if (t) A.war.tell(`${A.SIDES[e.s]}'s ${ENAMES[e.kind]} cannot get within reach of that.`); return true; } e.post = { k, idle: 0 }; e.goal = k; e.f = field(k, 1e9, wide()); return true; }
    for (const e of list) if (rolls(e) && !e.ord && e.crew.length && !e.post && e.st !== 'fire' && !(e.lost > now) && A.war.holder >= 0 && A.war.attacks(e.s) && !A.war.wayIn(e.s)) { const k = pickPost(e); if (k < 0) { e.lost = now + 5000; return true; } e.post = { k, idle: 0 }; e.late = 90; e.goal = k; e.f = field(k, 1e9, wide()); return true; }
    if (now - lastJoin > 900) { lastJoin = now; for (const e of list) { if (e.st === 'up' || e.st === 'tip' || e.st === 'left' || e.st === 'done' || e.fire || e.dry || e.lost > now) continue; if (e.on) { if (!e.crew.length) for (const m of A.men.filter(m => m.on === e.on && m.s === e.s && !m.dead && !m.mine && !m.e && !m.ord && !m.up && !m.foe && !m.post && !m.deep).slice(0, 2)) { m.e = e; m.shot = null; e.crew.push(m); } continue; } const coming = A.men.filter(m => m.join === e).length, n = NEED[e.kind] - e.crew.length - coming, far = e.kind === RAM || e.kind === TOW || e.far2 ? 45 : 20; if (n <= 0 || (e.crew.length > NEED[e.kind] / 2 && e.kind !== RAM && e.kind !== TOW)) continue; e.rf = field(e.k, far + 2); const arms = A.men.some(m => m.s === e.s && !m.dead && !m.e && !MEN[m.t].shot && !m.low && !MEN[m.t].aid && !MEN[m.t].hero); A.men.filter(m => m.s === e.s && (!MEN[m.t].shot || !arms) && !m.low && !MEN[m.t].aid && !MEN[m.t].hero && !MEN[m.t].boom && !m.job && !m.mine && !m.dead && !m.e && !m.ord && !m.join && !m.out && !m.foe && !m.hop && !m.up && m.k >= 0 && e.rf.dist[m.k] < far).sort((p, q) => e.rf.dist[p.k] - e.rf.dist[q.k]).slice(0, n).forEach(m => { m.join = e; }); return true; } }
    return false;
  }
  /* A soldier who reached the engine he was sent to. */
  function enlist(m) { const e = m.join; if (!e || m.mine || e.dead || e.crew.length >= NEED[e.kind] || !list.includes(e)) { m.join = null; return; } if (Math.hypot(m.x - e.x, m.z - e.z) > 1.9) return; m.join = null; m.e = e; m.foe = m.shot = null; e.crew.push(m); }
  /* Is any engine of this side still trying to open a way in? */
  const opens = (e, s) => e.s === s && !e.dry && (e.crew.length || A.men.some(m => m.join === e)) && (e.kind === LAD ? ['make', 'idle', 'go', 'hook', 'raise', 'tip'].includes(e.st) : e.kind === RAM ? ['idle', 'go', 'line', 'ram'].includes(e.st) : e.kind === TOW ? ['idle', 'go', 'line', 'dock'].includes(e.st) : e.break), busy = s => list.some(e => opens(e, s));
  /* The same for ladders and rams only: those are quick, so the others wait for them. */
  const opening = s => list.some(e => e.kind < CAT && opens(e, s));

  /* A drawbridge came down: engines that waited for it go on, and whoever left them to pull at it comes back. */
  function dryLand() { for (const e of list) if (e.dry) { e.dry = false; e.lost = 0; e.far2 = 1; } }
  const noInner = e => { const l = e.hops.splice(e.ups.length * 2); for (const h of l) for (const m of [...h.on]) { m.hop = null; m.fall = .01; m.top = m.y; A.settle(m); } e.inner = null; };
  /* The map changed: new footing, and ladders that lost their wall come down. */
  function mapped() {
    places = null; nav.hops.clear(); dryLand(); for (const e of list) {
      if (fixed(e)) { // it stands or falls with what is under it
        if (e.on) { const p = w.get(e.on); if (p && w.STACK[p.t]) e.y = w.footY(p) + e.dy; else { e.on = 0; for (const m of e.crew) m.on = 0; smash(e); } } else { const k = under(e.x, e.z, e.y); if (k < 0 || Math.abs(nav.y[k] - e.y) > 1.3 || (k < N && grid.wat[cellAt(e.x, e.z)])) smash(e); else { e.k = k; e.y = yAt(k, e.x, e.z); } } if (!e.dead) seat(e, 0); continue;
      }
      if (e.kind === TOW && !A.war.on) { e.bed = null; e.high = e.tall = guess(e); } if (e.kind === TOW && e.st === 'up') { const p = e.site, g = e.dock; if (!stands(p) || g.ways.some(q => !nav.pace[q.from] || !nav.pace[q.to])) { e.hops.forEach(h => h.on.forEach(m => { m.k = -1; })); unhook(e); e.st = 'done'; } else { if (e.inner && !nav.pace[p.far.k]) noInner(e); tie(e); } continue; }
      if (e.st === 'up') { const p = e.site; if (!stands(p) || !nav.pace[p.foot.k] || !nav.pace[p.kt]) { e.hops.forEach(h => h.on.forEach(m => { m.k = -1; })); dropLadder(e); } else { if (e.inner && !nav.pace[p.far.k]) noInner(e); tie(e); } continue; }
      let k = under(e.x, e.z, e.y); if (k < 0) k = nearest(e.x, e.z, e.y, 1); if (k >= 0) { e.k = k; if (under(e.x, e.z, e.y) < 0) { e.x = cx(k); e.z = cz(k); } if (e.st !== 'raise') lie(e, 1); if (!A.war.on) seat(e, 0); } if (e.f && e.goal >= 0) e.redo = 1; if (e.aim?.site && e.st !== 'fire') e.aim = null;
    } if (list.some(e => e.dead)) list = list.filter(e => !e.dead);
  }
  /* Something heavy or hot landed here. */
  function hit(x, y, z, r, dmg) { if (dmg < 70) return; for (const e of list) { if (e.kind === TOW) { if (Math.hypot(e.x - x, e.z - z) > r + 1.1 || y < e.y - 1 || y > e.y + e.high + 1.2) continue; e.hurt = (e.hurt || 0) + dmg; w.fx().burst(x, y, z, [.5, .4, .5, e.a], 'wood', 8, [0, 0], .6); if (e.hurt >= TOWER.hp) smash(e); continue; } const up = e.st === 'up' || e.st === 'raise', p = up ? e.foot : e, d = Math.hypot(p.x - x, p.z - z); if (d > r + .7 || (up ? y > p.y + 4.5 || y < p.y - 1 : Math.abs(e.y + .6 - y) > r + 1)) continue; if (dmg < 110 && e.kind !== LAD && (e.hurt = (e.hurt || 0) + dmg) < 150) continue; smash(e); } if (list.some(e => e.dead)) list = list.filter(e => !e.dead); }
  function smash(e) { if (e.dead) return; if (e.st === 'up') e.kind === TOW ? unhook(e) : dropLadder(e); free(e); e.dead = 1; if (e.kind === TOW) for (let i = 1; i < 4; i++) { const y = e.y + e.high * i / 3.2; w.fx().burst(e.x, y, e.z, [1, .7, 1, e.a], e.fire ? 'burnt' : 'wood', 14, [Math.sin(e.a) * .5, Math.cos(e.a) * .5], .9); w.fx().dust(e.x, y, e.z, 1.3, 5); } w.fx().burst(e.x, e.y + .7, e.z, [HALF[e.kind][0], .5, HALF[e.kind][1], e.a - Math.PI / 2], e.fire ? 'burnt' : 'wood', e.kind === LAD ? 9 : 22, [0, 0], e.fire ? .35 : .8); if (e.kind !== LAD) w.fx().dust(e.x, e.y, e.z, 1, 6); if (!e.fire) A.war.tell(`${A.SIDES[e.s]} lost a ${ENAMES[e.kind]}.`); }

  // ---------- outside the battle ----------
  /* Follows a marching side and parks behind it. */
  function send(s, o, near) {
    const mine = list.filter(e => e.s === s && !fixed(e)); if (!mine.length) return; const spots = []; for (let k = 0; k < N; k++) if (o.f.dist[k] > near && o.f.dist[k] < near + 16 && nav.pace[k] > .6 && !grid.wat[cellAt(cx(k), cz(k))]) spots.push(k); spots.sort((p, q) => o.f.dist[p] - o.f.dist[q]); const got = [];
    for (const e of mine) { if (nav.comp[e.k] !== nav.comp[o.goal]) continue; const k = spots.find(k => got.every(g => Math.hypot(cx(g) - cx(k), cz(g) - cz(k)) > 3.2)); if (k === undefined) return; got.push(k); e.goal = k; e.to = { x: cx(k), z: cz(k) }; e.f = field(k, 1e9, nav.boggy ? ways(e) : null); if (!(e.f.dist[e.k] < Infinity)) { e.f = null; continue; } e.st = 'march'; e.t = 0; }
  }
  function halt(s) { for (const e of list) if (e.s === s) { e.st = 'idle'; e.v = 0; e.f = null; e.goal = -1; } }
  /* Ready for a new battle, or tidy after one. */
  function begin() { for (const e of list) Object.assign(e, { st: 'idle', t: R(-3, 0), f: null, goal: -1, aim: null, wait: R(0, 1), arm: e.kind === OIL ? 0 : LOADED, ball: 1, log: 0, lost: 0, fail: 0, work: 0, hand: null, kills: 0, site: null, foot: null, door: null, break: false, redo: 0, hurt: 0, flap: 1, dock: null, ups: null, dry: false, far2: 0, post: null, zero: null, idle: 0, fire: 0, heat: 0, told: 0, held: 0, up: 0, b: e.a, ord: null, far: 0, at: null, face: undefined }); }
  function finish() { for (const e of list) { if (e.hops) { for (const h of e.hops) for (const m of [...h.on]) { m.hop = null; m.fall = .01; m.top = -99; A.settle(m); } } e.work = 0; e.v = 0; if (e.kind === LAD && e.foot) continue; e.st = 'idle'; e.f = null; e.goal = -1; e.log = 0; } }
  /* After "keep the ruins", ladders against walls are taken down. */
  function tidy() { nav.hops.clear(); list = list.filter(e => !(e.kind === LAD && (e.foot || !e.crew.length))); }
  const covers = (x, z, y) => list.some(e => { const dx = x - e.x, dz = z - e.z, s = Math.sin(e.a), c = Math.cos(e.a), h = HALF[e.kind]; return Math.abs(dx * c - dz * s) < h[0] + .45 && Math.abs(dx * s + dz * c) < h[1] + .35 && Math.abs(e.y - y) < 1.5; });
  function pick(o, d, max) { let best = null, t1 = max; for (const e of list) for (let h = .8; h < (e.kind === TOW ? e.high + 1 : 1); h += 1.3) { const x = e.x - o.x, y = e.y + h - o.y, z = e.z - o.z, t = x * d.x + y * d.y + z * d.z; if (t < 0 || t - 1 > t1) continue; if (x * x + y * y + z * z - t * t < 1.1) { t1 = t; best = e; } } return best; }
  const r2 = v => Math.round(v * 100) / 100, save = () => list.filter(e => !e.foot && !e.fire).map(e => [e.s, 10 + e.kind, r2(e.x), r2(e.y), r2(e.z), r2(e.a), e.crew.length, ...(e.on ? [e.on, r2(e.dy)] : [])]);
  return { get list() { return list; }, room4, berth, dryLand, sites, barriers, wide, byHand, fixed, order, aimOf, chosen, add, draw, tick, think, climb, open, mount, enlist, busy, opening, craft, mapped, hit, light, touch, struck, send, halt, begin, finish, tidy, pick, save, free, spot, covers, clear() { list = []; places = null; nav.hops.clear(); }, drop(e) { list = list.filter(q => q !== e); }, moving: () => list.some(e => e.st === 'march' || e.v > .02 || e.fire), lose(m) { const e = m.e; if (e) { e.crew = e.crew.filter(q => q !== m); m.e = null; } if (m.hop) { m.hop.on = m.hop.on.filter(q => q !== m); m.hop = null; } } };
}
