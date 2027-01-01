// Castle sandbox: orders in a battle. The men you picked go to a place and hold it, attack what you point at, or fall back.
// Everybody else, and everybody you let go again, decides for himself (battle.js).
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers.
import * as THREE from 'three';
import { mats, capture, marker } from './parts.js';
import { MEN } from './units.js';
import { N, nav, GATE, cx, cz, field, freely, sees, nearest, inGate, follows, bar } from './paths.js';

const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), low = k => k >= 0 && (k < N || nav.kind[k - N] <= GATE);

export function createOrders(A, war, h) {
  const { w } = A; let list = [], picked = new Set(), lastPlan = 0, looked = 0;
  /* Order O: s: side, kind: 'go' (x z, y, on: a tower's top part, or with win: a building with windows; without y: next to it), 'back' (the same, but they do not stop to fight),
     'hit' (prey: the men meant, e: the engine meant) or 'gate' (id), men: who has it, from: where they stood, redo: the routes are old.
     parts: groups that share one route: f: the route, goal, partial: there is no way, this is as close as they get, doors: squares from
     where a tower can be entered, rows: places to stand. A man has m.ord = his part, m.spot = his place, m.came = he has been there. */
  const placed = O => O.kind === 'go' || O.kind === 'back';

  // ---------- routes ----------
  const towerOf = m => m.up ? m.up.to : m.on, squareOf = m => m.hop ? m.hop.to : m.up ? m.back : m.k;
  /* The best square to step out of the tower he is on. */
  function exit(m, f) { const p = w.get(towerOf(m)); let best = -1, d = Infinity; if (p) for (const k of h.doorsteps(p, m.s)) if (f.dist[k] < d) { d = f.dist[k]; best = k; } return best; }
  function reach(f, m) { if (towerOf(m)) { const k = exit(m, f); return k < 0 ? Infinity : f.dist[k]; } const k = squareOf(m); return k < 0 ? Infinity : f.dist[k]; }
  const gateNo = id => nav.doors.findIndex(d => d.id === id) + 1;
  /* The holder's own gates open for men with an order; for the others a shut gate is a wall. */
  const way = (O, goals, flat, claws) => { const own = O.s === war.holder, go = () => field(goals, 1e9, flat ? A.eng.byHand() : null, { side: O.s, low: flat, claws, door: own ? 8 : 0 }); return own && !flat ? freely(go) : go(); };
  function aims(O, flat) {
    const goals = [], doors = new Map(), seen = new Set(), add = k => { if (k >= 0 && nav.pace[k] > 0 && !seen.has(k) && (!flat || low(k))) { seen.add(k); goals.push(k); } };
    const tower = id => { const p = w.get(id); if (!p) return; if (flat) add(nearest(p.x, p.z, 0, 0, k => k < N)); else for (const k of h.doorsteps(p, O.s)) { add(k); if (seen.has(k)) doors.set(k, id); } };
    if (O.kind === 'gate') { let n = gateNo(O.id); n = n && nav.doors[n - 1].bridge || n; /* the drawbridge in front of it first */ if (n) for (let k = 0; k < 2 * N; k++) if (bar(k) === n) add(k); }
    else if (O.kind === 'hit') { for (const q of O.prey) if (!q.dead) { const t = towerOf(q); t ? tower(t) : add(squareOf(q)); } if (O.e && !O.e.on && !O.e.dead) add(O.e.k); }
    else if (O.on) tower(O.on);
    else if (O.y === undefined) { const c = new Set([...O.men].map(m => nav.comp[squareOf(m)])), k = nearest(O.x, O.z, 0, 0, k => k < N && c.has(nav.comp[k])); add(k >= 0 && Math.hypot(cx(k) - O.x, cz(k) - O.z) < 6 ? k : nearest(O.x, O.z, 0, 0, k => k < N)); }
    else add(nearest(O.x, O.z, O.y, 1.2, flat ? low : null));
    return { goals, doors };
  }
  function part(O, men, flat, claws, f, goal, doors, partial) {
    const P = { o: O, f, goal, flat, claws, partial, doors, rows: [], near: 0, face: 0 }; O.parts.push(P); for (const m of men) { unspot(m); m.ord = P; } if (!placed(O)) return;
    // they line up facing the way they came, or outwards on a wall
    const big = men.reduce((n, m) => Math.max(n, m.big), 0), l = men.filter(m => squareOf(m) >= 0 && !towerOf(m)).sort((a, b) => reach(f, a) - reach(f, b)), mid = l[l.length >> 1] || men[0]; let b = squareOf(mid), px = mid.x, pz = mid.z; if (b >= 0) while (f.dist[b] > 7 && f.next[b] >= 0) { b = f.next[b]; px = cx(b); pz = cz(b); }
    let dx = cx(goal) - px, dz = cz(goal) - pz; const d = Math.hypot(dx, dz); if (d < .3) { dx = Math.sin(mid.a); dz = Math.cos(mid.a); } else { dx /= d; dz /= d; } P.face = O.out !== undefined && goal >= N && !partial ? O.out : Math.atan2(dx, dz);
    const rows = new Map(); let far = 0; for (const p of A.places(goal, men.length, f, dx, dz, new Set(men), big)) { far = Math.max(far, f.dist[p.k]); (rows.get(p.b) || rows.set(p.b, []).get(p.b)).push(p); } P.rows = [...rows].sort((p, q) => q[0] - p[0]).map(r => r[1]); P.near = far + 1.5;
  }
  function plan(O) {
    O.redo = 0; O.due = war.t + 1.2; for (const m of O.men) if (m.dead) O.men.delete(m); if (!O.men.size) return;
    // the map changed, but they can still get there: same places, new route
    if (placed(O) && O.parts.length && O.parts.every(P => !P.partial && nav.pace[P.goal] > 0)) { const f = O.parts.map(P => way(O, P.doors.size ? [...P.doors.keys()].filter(k => nav.pace[k] > 0) : P.goal, P.flat, P.claws)); if ([...O.men].every(m => reach(f[O.parts.indexOf(m.ord)], m) < Infinity)) { O.parts.forEach((P, i) => { P.f = f[i]; }); return; } }
    O.parts = []; for (const [flat, claws] of [[false, false], [true, false], [false, true]]) {
      let left = [...O.men].filter(m => m.low === flat && !!m.claws === claws); if (!left.length) continue; const { goals, doors } = aims(O, flat), c = O.kind === 'hit' ? O.prey.find(q => !q.dead) || O.e : O.kind === 'gate' ? nav.doors[gateNo(O.id) - 1] : O; if (!c) continue;
      if (goals.length) { const f = way(O, goals, flat, claws), ok = left.filter(m => reach(f, m) < Infinity); if (ok.length) { const g = goals.length > 1 && placed(O) ? goals.reduce((a, k) => Math.hypot(cx(k) - ok[0].x, cz(k) - ok[0].z) < Math.hypot(cx(a) - ok[0].x, cz(a) - ok[0].z) ? k : a) : goals[0]; part(O, ok, flat, claws, f, g, doors, false); left = left.filter(m => !ok.includes(m)); } }
      for (let n = 0; left.length && n < 4; n++) { // no way there: as close as they can
        const m = left[0], k0 = towerOf(m) ? exit(m, way(O, h.doorsteps(w.get(towerOf(m)), m.s), flat, claws)) : squareOf(m); if (k0 < 0) { left.shift(); continue; } const near = way(O, k0, flat, claws), k = nearest(c.x, c.z, c.y ?? 0, c.y === undefined ? 0 : .6, q => near.dist[q] < Infinity && !(q >= N && nav.shut[q - N])); if (k < 0) { left.shift(); continue; }
        const f = way(O, k, flat, claws), g = left.filter(q => reach(f, q) < Infinity); if (!g.length) { left.shift(); continue; } part(O, g, flat, claws, f, k, new Map(), true); left = left.filter(q => !g.includes(q));
      }
    }
    for (const m of O.men) if (m.ord?.o !== O || !O.parts.includes(m.ord)) { O.men.delete(m); m.ord = null; }
  }

  // ---------- giving and taking back ----------
  const unspot = m => { if (m.spot) m.spot.by = null; m.spot = null; m.came = false; };
  function release(men) { for (const m of men) { unspot(m); if (m.ord) { m.ord.o.men.delete(m); m.ord = null; } } }
  /* c: an order without its men, or { kind: 'free' }. Returns { men: how many heard it, short: how many cannot get there, no: what went wrong with engines }. */
  function give(all, c) {
    const men = all.filter(m => !m.dead), on = men.filter(m => !m.e), dig = on.length ? h.dig.send(on, c) : [], foot = on.filter(m => !dig.includes(m)), no = new Set(); let works = 0; if (!men.length) return null; war.stir();
    for (const e of new Set(men.filter(m => m.e).map(m => m.e))) { const r = A.eng.order(e, c); if (r) no.add(r); else works++; }
    release(on); const O = { ...c, s: men[0].s, men: new Set(foot), parts: [], redo: 0, due: 0 };
    if (foot.length && c.kind !== 'free' && !(c.kind === 'hit' && !c.prey.length && !c.e)) { const X = foot.reduce((n, m) => n + m.x / foot.length, 0), Z = foot.reduce((n, m) => n + m.z / foot.length, 0), m = foot.reduce((a, b) => Math.hypot(a.x - X, a.z - Z) < Math.hypot(b.x - X, b.z - Z) ? a : b); O.from ||= { x: m.x, y: m.y, z: m.z, ...(towerOf(m) && { on: towerOf(m) }), ...((m.post || m.deep) && { win: 1 }) }; for (const m of foot) { m.join = m.task = null; m.out = 0; m.foe = m.shot = m.ch = null; m.round = false; m.stuck = 0; } plan(O); if (O.men.size) list.push(O); }
    return { men: on.length, dig: dig.length, works, no: [...no], short: O.parts.filter(P => P.partial).reduce((n, P) => n + [...O.men].filter(m => m.ord === P).length, 0) };
  }
  /* Done: attackers go on by themselves, the castle's own men go back to where they stood. */
  function end(O) { const men = [...O.men].filter(m => !m.dead); release(men); list = list.filter(o => o !== O); if (men.length && O.s === war.holder) give(men, { kind: 'go', ...O.from }); }

  // ---------- what one man does ----------
  const ask = new Map();   // gates somebody wants to go through, and when he last did
  /* The number of the gate that is open for him right now; asks for one that is in his way. */
  function pass(m, P) {
    if (m.s !== war.holder) return 0; for (let n = 0; n < nav.doors.length; n++) {
      const d = nav.doors[n], x = m.x - d.x, z = m.z - d.z; if (follows(n) || Math.abs(x) > 3 + d.long || Math.abs(z) > 3 + d.long || Math.abs(m.y - d.y) > 2) continue; let on = inGate(d, m.x, m.z);
      for (let k = m.k, i = 0; !on && !m.came && k >= 0 && i < 14; i++, k = P.f.next[k]) on = nav.key[bar(k)] === n + 1; if (!on) continue; ask.set(d.id, war.t); return w.get(d.id)?.op ? n + 1 : 0;
    } return 0;
  }
  function claim(m, P) { for (const r of P.rows) { let b = null, d = 1e9; for (const p of r) if (!p.by || p.by.dead) { const e = (p.x - m.x) ** 2 + (p.z - m.z) ** 2; if (e < d) { d = e; b = p; } } if (b) { b.by = m; m.spot = b; return true; } } return false; }
  function travel(m, P, i, dt) {
    const O = P.o, d = P.f.dist[m.k], id = P.doors.get(m.k); if (id && !m.low && h.enter(m, id)) return; if (!(d < Infinity)) return h.stand(m, null, dt);
    if (!m.spot && d < P.near && (!P.doors.size || h.full(O.on, O.s, O.win))) claim(m, P); const s = m.spot; if (!s) return d > (P.doors.size ? .01 : .6) ? h.follow(m, P.f, dt, i) : h.stand(m, P.face, dt);
    const l = apart(m, s), fine = m.wheels ? 1.4 : m.big ? .4 : .1; if (l < fine || (m.came && l < .5) || (l < 1.3 + m.big && m.stuck > 1.5)) { m.came = true; return h.stand(m, P.face, dt); }
    if ((A.ticks + i) % 5 === 0 || !m.go || m.f) { // straight to his place, or round the corner first
      let ok = false; if (sees(m.k, m.x, m.z, s.x, s.z)) { m.ax = s.x; m.az = s.z; ok = true; } else for (let k = s.k, n = 0; n < 120 && k >= 0; n++, k = P.f.next[k]) { const x = cx(k), z = cz(k); if (Math.abs(x - m.x) < 9 && Math.abs(z - m.z) < 9 && sees(m.k, m.x, m.z, x, z)) { m.ax = x; m.az = z; ok = true; break; } } if (!ok) return h.follow(m, P.f, dt, i);
    }
    m.f = null; m.go = true; A.walk(m, dt, l < 1.5); m.stuck = m.v < .25 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); m.q = Math.min(.5, m.stuck * .3); A.foot(m, dt);
  }
  /* Returns false if he should do what he would do without an order. */
  function one(m, i, dt) {
    const P = m.ord, O = P.o, my = MEN[m.t];
    if (placed(O)) {
      if ((A.ticks + i) % 8 === 0) h.look(m); const q = m.foe; if (q) {
        const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || .01; if (q.dead || q.up || (q.on && !q.post) || l > 4.5 || Math.abs(q.y - m.y) > 1.5) m.foe = null;
        else if (l < my.reach + q.big) { if (m.cool <= 0) h.strike(m, q, dx / l, dz / l); if (m.came || m.stuck > (O.kind === 'back' ? 1.5 : .6)) { h.stand(m, Math.atan2(dx, dz), dt); return true; } }
        else if (m.came && !q.hop && apart(q, m.spot || m) < 3.8 && sees(m.k, m.x, m.z, q.x, q.z)) { m.ax = q.x; m.az = q.z; m.go = true; m.f = null; A.walk(m, dt, false, 1.15); A.foot(m, dt); return true; }
      }
      if (m.came && h.shooter(m) && h.archer(m, dt)) return true; travel(m, P, i, dt); return true;
    }
    if (O.kind === 'gate') { if (h.behind(m) || !my.door || P.partial) return false; if (h.melee(m, i, dt) || h.batter(m, P.f, dt, m.big ? 4 : 1)) return true; h.follow(m, P.f, dt, i); return true; }
    if (my.charge ? h.charge(m, i, dt) : h.melee(m, i, dt)) return true; const e = O.e;
    if (e && !e.on && !h.behind(m) && !e.fire && A.eng.touch(e, m.x, m.z, .85)) { h.stand(m, Math.atan2(e.x - m.x, e.z - m.z), dt); e.heat = (e.heat || 0) + dt; if (!m.lunge && Math.random() < dt * 2) m.lunge = 1; if (e.heat > h.TORCH) A.eng.light(e); return true; }
    const d = P.f.dist[m.k]; if (h.shooter(m)) { if (h.archer(m, dt, O.prey)) return true; if (O.prey.some(q => !q.dead && apart(q, m) < 3.5)) { h.stand(m, null, dt); return true; } } else if (P.partial) return false;
    if (!(d < Infinity)) return false; const id = P.doors.get(m.k); if (id && !m.low && h.enter(m, id)) return true; if (d > (P.doors.size ? .01 : .6)) h.follow(m, P.f, dt, i); else h.stand(m, null, dt); return true;
  }
  function act(m, i, dt) { nav.pass = pass(m, m.ord); const r = one(m, i, dt); nav.pass = 0; return r; }
  /* On a tower: does he have to come down? */
  function leave(m) {
    const P = m.ord, O = P.o; if (placed(O) ? O.on === m.on || !P.f : O.kind === 'hit' && (O.prey.some(q => !q.dead && q.on === m.on) || (h.shooter(m) && O.prey.some(q => !q.dead && apart(q, m) < h.far(m, q))))) return false; if (!placed(O) && P.partial) return false;
    const k = exit(m, P.f); if (k < 0 || !(P.f.dist[k] < Infinity)) return false; m.up = { to: 0, t: 0, T: 1.2 + Math.max(0, m.y - nav.y[k]) * .3 }; m.back = k; m.foe = m.shot = null; return true;
  }

  // ---------- each step, and the slow decisions ----------
  function tick() {
    for (const d of nav.doors) h.gate(d.id, 'order', war.t - (ask.get(d.id) ?? -9) < .5);
    if (war.t - looked < .3 && war.t >= looked) return; looked = war.t; for (const m of picked) if (m.dead) picked.delete(m);
    for (const O of [...list]) { for (const m of O.men) if (m.dead) O.men.delete(m); if (!O.men.size) { list = list.filter(o => o !== O); continue; } if (O.kind === 'gate') { const o = w.get(O.id); if (!o || o.br) end(O); } else if (O.kind === 'hit') { O.prey = O.prey.filter(q => !q.dead); if (O.e && (O.e.dead || O.e.fire)) O.e = null; if (!O.prey.length && !O.e) end(O); } }
  }
  function think(now) { if (now - lastPlan < 170) return false; const O = list.find(O => O.redo) || list.find(O => O.kind === 'hit' && war.t > O.due); if (!O) return false; lastPlan = now; plan(O); return true; }
  const old = s => { for (const O of list) if (s === undefined || O.s === s) O.redo = 1; };
  function clear(s) { for (const m of A.men) if (s === undefined || m.s === s) { m.ord = m.spot = null; m.came = false; picked.delete(m); } list = s === undefined ? [] : list.filter(O => O.s !== s); if (s === undefined) { picked.clear(); ask.clear(); } lastPlan = looked = 0; }

  // ---------- showing who is picked and what they are after ----------
  const look = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }), circle = new THREE.RingGeometry(.27, .36, 20).rotateX(-Math.PI / 2), mx = new THREE.Matrix4();
  let gold = null, red = null; const poles = [[], []];
  function put(mesh, l, c) { if (!l.length && !mesh) return null; if (!mesh || mesh.instanceMatrix.count < l.length) { if (mesh) { w.scene.remove(mesh); mesh.dispose(); } mesh = A.mesh(circle, look(c), Math.max(64, l.length * 2)); mesh.renderOrder = 2; } l.forEach((m, i) => { const k = 1 + (m.big || 0) * 2.3; mesh.setMatrixAt(i, mx.makeScale(k, 1, k).setPosition(m.x, m.y + .07, m.z)); }); mesh.count = l.length; mesh.instanceMatrix.needsUpdate = true; return mesh; }
  function draw() {
    const on = war.on ? [...picked].filter(m => !m.dead && !m.up) : [], mine = new Set(on.map(m => m.ord?.o).filter(Boolean)), prey = new Set(), at = [[], []];
    for (const O of mine) if (O.kind === 'hit') { O.prey.forEach(q => { if (!q.dead && !q.up) prey.add(q); }); if (O.e) prey.add(O.e); } else if (O.kind === 'gate') { const d = nav.doors[gateNo(O.id) - 1]; if (d) prey.add({ x: d.x + d.nx, y: d.y, z: d.z + d.nz, big: .6 }); } else { const P = O.parts[0], p = O.on && w.get(O.on); if (p) at[O.s].push([O.x ?? p.x, O.y ?? w.footY(p), O.z ?? p.z]); else if (P) at[O.s].push([cx(P.goal), nav.y[P.goal], cz(P.goal)]); }
    for (const e of new Set(on.map(m => m.e).filter(Boolean))) { const o = e.ord; if (o?.go && e.goal >= 0) at[e.s].push([cx(e.goal), nav.y[e.goal], cz(e.goal)]); else if (o?.hit) { const t = A.eng.aimOf(e); if (t) prey.add({ x: t.x, y: t.y, z: t.z, big: .5 }); } }
    gold = put(gold, on, 0xffd873); red = put(red, [...prey], 0xff5a3c);
    poles.forEach((l, s) => { while (l.length < Math.min(8, at[s].length)) { const g = new THREE.Group(); for (const [k, q] of Object.entries(capture(() => marker(s)))) g.add(new THREE.Mesh(q, mats[k])); w.scene.add(g); l.push(g); } l.forEach((g, i) => { g.visible = i < at[s].length; if (g.visible) g.position.set(...at[s][i]); }); });
  }
  return { give, act, leave, tick, think, clear, draw, old, mapped: () => old(), any: s => list.some(O => O.s === s) || A.eng.list.some(e => e.s === s && e.ord), get list() { return list; }, get picked() { return picked; }, pick(l) { picked = new Set(l); } };
}
