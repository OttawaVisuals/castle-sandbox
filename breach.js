// Castle sandbox: ways over and through a wall without an engine. Sappers dig a piece of it down, orcs with powder blow it up, goblins climb it.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (SAP, POWDER).
import { MEN, SAP, POWDER, FOOTING, GALLERY } from './units.js';
import { N, nav, cx, cz, field, sees, under } from './paths.js';
import { wallOf } from './parts.js';

const R = (a, b) => a + (b - a) * Math.random(), works = m => MEN[m.t].sap ? 'sap' : MEN[m.t].boom ? 'boom' : '';

export function createBreach(A, war, h) {
  const { w } = A, { live } = h; let jobs = [], bangs = [], climbs = new Map(), looked = 0, told = {}, none = [0, 0];
  /* A job: some men at one place of a wall or at a gate. s: side, kind: 'sap' or 'boom', gate: its id or 0, o: the wall, x z: the middle of the wall there,
     nx nz: which way is out, k: the square at its foot, px pz: where they stand, f: the way there, men, most: how many it takes, spent: barrels that went off, done: work since the last piece came out, part: how much is dug away. */
  const say = (key, text) => { if (!told[key]) { told[key] = 1; h.tell(text); } };
  const quit = m => { if (m.job) { m.job.men.delete(m); m.job = null; } };

  // ---------- where ----------
  /* As close to the wall as a man can stand. */
  function foot(p, j) { for (const d of p.gate ? [1.5, 1.8, 2.1, 2.4] : [.68, .83, .98, 1.18, 1.33].map(d => d + p.half)) { const x = p.px + p.nx * d, z = p.pz + p.nz * d, k = under(x, z, nav.y[p.foot.k] + .4); if (k >= 0 && Math.abs(nav.y[k] - nav.y[p.foot.k]) < 1.2) { j.px = x; j.pz = z; j.k = k; return j; } } j.px = cx(p.foot.k); j.pz = cz(p.foot.k); j.k = p.foot.k; return j; }
  /* Shut gates as places to blow up, from the side we are on. */
  const gates = s => nav.doors.flatMap(d => { const o = w.get(d.id); if (!o || d.lift || o.br || !o.sh || !war.theirs(o, s)) return []; return [1, -1].map(q => ({ gate: d.id, o, px: d.x, pz: d.z, nx: d.nx * q, nz: d.nz * q, foot: { k: under(d.x + d.nx * 2.05 * q, d.z + d.nz * 2.05 * q, d.y + .3) }, far: { k: under(d.x - d.nx * 3.2 * q, d.z - d.nz * 3.2 * q, d.y + .3) } })).filter(p => p.foot.k >= 0 && !(p.far.k >= 0 && war.outside(p.far.k))); });
  const places = (s, kind) => { const l = A.eng.barriers(s).filter(p => !p.gate); return kind === 'boom' ? [...l, ...gates(s)] : l; };
  const need = p => p.gate ? Math.max(1, Math.ceil((h.DOORHP * (p.o.m === 1 ? .6 : 1) - (p.o.dr || 0)) / POWDER.gate)) : Math.ceil(2 * wallOf(p.o).strong / POWDER.wall / (p.has?.talus ? FOOTING.stop : 1)) + (p.o.g ? 1 : 0);
  /* How many go to one place: enough for it, and nobody left over for a second place that would never fall. */
  const crowd = (p, free) => { const n = need(p), all = free.filter(q => works(q) === 'boom').length; return p.gate ? n : Math.max(n, Math.ceil(all / Math.max(1, Math.floor(all / n)))); };
  /* Somebody has nothing to do: where does he go, and who comes along? */
  function pick(m, free) {
    const s = m.s, kind = works(m), d = field(m.k, 1e9).dist, foes = live[1 - s], at = m.at; let best = null, bs = 1e9;
    for (const J of jobs) if (J.s === s && J.kind === kind && J.men.size + J.spent < J.most && d[J.k] < Infinity && !(at && Math.hypot(J.x - at.x, J.z - at.z) > 4)) { const v = d[J.k] - 12; if (v < bs) { bs = v; best = J; } }
    for (const p of places(s, kind)) {
      if (!(d[p.foot.k] < Infinity) || jobs.some(J => J.s === s && Math.hypot(J.x - p.px, J.z - p.pz) < 4.5)) continue; const away = at ? Math.hypot(p.px - at.x, p.pz - at.z) : 0; if (away > 5) continue;
      let v = d[p.foot.k] + R(0, 2) + away * 20 - (p.gate ? 6 : 0); for (const q of foes) if (!p.gate && Math.abs(q.x - p.px) < 3 && Math.abs(q.z - p.pz) < 3 && q.y > p.top - .5) v += .8;
      for (const e of A.eng.list) if (e.s === s && !e.dead && (p.gate ? e.kind === 1 && e.door?.id === p.gate && e.crew.length : e.st === 'up' && Math.hypot(e.site.px - p.px, e.site.pz - p.pz) < 3)) v += 25; /* not where our own ram or ladder is */ if (v < bs) { bs = v; best = p; }
    }
    if (!best) return false; let J = best; if (!J.men) { J = foot(best, { s, kind, gate: best.gate || 0, o: best.o, x: best.px, z: best.pz, face: (best.half || .62) + .04, nx: best.nx, nz: best.nz, top: best.top, men: new Set(), most: kind === 'sap' ? SAP.men : crowd(best, free), spent: 0, done: 0, part: 0, f: null, redo: 1 }); jobs.push(J); }
    for (const q of free.filter(q => q === m || (works(q) === kind && d[q.k] < 22 && !q.at === !at)).sort((a, b) => d[a.k] - d[b.k])) { if (J.men.size + J.spent >= J.most) break; J.men.add(q); q.job = J; q.seat = J.men.size - 1; }
    return true;
  }
  /* A slow job, at most one per picture. Returns true if it did one. */
  function think(now) {
    const old = jobs.find(J => J.redo); if (old) { old.redo = 0; old.f = field(old.k, 1e9); return true; } if (now - looked < 300 || war.holder < 0) return false; looked = now;
    const s = 1 - war.holder; if (war.t < none[s]) return false; const free = live[s].filter(m => works(m) && !m.job && !m.ord && !m.e && !m.join && !m.foe && !m.hop && !m.up && !m.on && m.k >= 0); if (!free.length) return false;
    if (!pick(free[Math.random() * free.length | 0], free)) none[s] = war.t + 2.5; return true;
  }

  // ---------- what one of them does ----------
  function act(m, i, dt) {
    const J = m.job; if (!J) return false; if (!J.f || !(J.f.dist[m.k] < Infinity)) { if (J.f) quit(m); return false; } const boom = J.kind === 'boom', a = Math.atan2(-J.nx, -J.nz), u = boom ? (m.seat % 2 ? .3 : -.3) : ((m.seat % 2 ? 1 : -1) * Math.ceil(m.seat / 2)) * .58, X = J.px + J.nz * u, Z = J.pz - J.nx * u, l = Math.hypot(X - m.x, Z - m.z);
    /* A tall wall takes many barrels, and one barrel sets off the next: two go at a time, the others wait out of the blast. */
    if (boom && !J.gate && J.o.g && l < POWDER.r + 2.4) { let n = 0; for (const q of J.men) { if (q === m) break; n++; } if (n > 1) { h.stand(m, a, dt); return true; } }
    if (boom && l < (J.o?.g && !J.gate ? POWDER.r + 2.4 : POWDER.fuse)) { m.lit = 1; if (Math.random() < dt * 14) w.fx().lick(m.x - Math.sin(m.a) * .15, m.y + 1.3, m.z - Math.cos(m.a) * .15, R(.1, .2), .3); }
    if (l < (boom ? .35 : .25) || (m.stuck > .8 && l < 1.1)) { if (boom) { J.spent++; quit(m); go(m); return true; } h.stand(m, a, dt); dig(m, J, dt); return true; }
    if (J.f.dist[m.k] > 2.5 || !sees(m.k, m.x, m.z, X, Z)) { h.follow(m, J.f, dt, i); return true; }
    m.ax = X; m.az = Z; m.f = null; m.go = true; A.walk(m, dt, l < 1, boom ? 1.2 : 1); m.stuck = m.v < .25 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); m.q = Math.min(.5, m.stuck * .3); A.foot(m, dt); return true;
  }
  function dig(m, J, dt) {
    war.last = war.t; say('dig', `${A.SIDES[J.s]}'s sappers dig at the wall.`); if (m.cool <= 0) { m.cool = R(.7, 1.1); m.lunge = 1; w.chip(J.o, J.x + J.nx * J.face + R(-.5, .5) * J.nz, J.z + J.nz * J.face - R(-.5, .5) * J.nx, m.y + .5, [J.nx, J.nz]); }
    J.done += dt; if (J.done < SAP.time / 8) return; J.done = 0; J.part++; if (J.part === Math.floor(wallOf(J.o).strong * 5)) say('crack', 'The wall is cracking.'); w.chip(J.o, J.x + J.nx * J.face, J.z + J.nz * J.face, m.y + .5, [J.nx, J.nz], .25);
  }

  // ---------- powder ----------
  const go = m => { m.lit = 1; h.harm(m, 1e6, 0, 0, false, 'self'); };
  /* In a crowd of enemies he does not wait for a wall. Returns true if he went off. */
  function fuse(m, i) {
    if ((A.ticks + i) % 6 || (m.s === war.holder && m.k >= N)) return false; let n = 0, near = 9; for (const q of live[1 - m.s]) { const dx = Math.abs(q.x - m.x), dz = Math.abs(q.z - m.z); if (dx > 4 || dz > 4 || q.dead || q.up || Math.abs(q.y - m.y) > 1.4) continue; const d = Math.hypot(dx, dz) - q.big; if (d < 1.7) n++; if (d < near) near = d; }
    if (near < 4) m.lit = 1; if (n < 3 && near > .95) return false; quit(m); go(m); return true;
  }
  /* He fell. Lit, or hit by fire, stones or another blast (hot), the barrel goes off. */
  function fell(m, hot) { quit(m); if (!MEN[m.t].boom || !(m.lit || hot)) return false; bangs.push({ x: m.x, y: m.y, z: m.z, s: m.s, t: hot ? R(.06, .3) : 0 }); return true; }
  function bang(b) {
    const P = POWDER; war.last = war.t; w.bang(b.x, b.y, b.z, P); for (const d of nav.doors) { const o = w.get(d.id); if (o && o.sh && !o.br && Math.abs(d.y - b.y) < 2 && Math.hypot(d.x - b.x, d.z - b.z) < P.r + .5) h.door(d.id, P.gate, d.x, d.z, Math.atan2(d.x - b.x, d.z - b.z), true); }
    say('bang' + b.s, 'A powder barrel goes off!');
  }

  // ---------- climbing ----------
  /* Every place a goblin can get up a wall, as a way for him only (claw). Called when the map changed, after the ladders. */
  function mapped() {
    for (const J of [...jobs]) { const l = places(J.s, J.kind).filter(p => (p.gate || 0) === J.gate && Math.hypot(p.px - J.x, p.pz - J.z) < 1.4).sort((a, b) => Math.hypot(a.px - J.x, a.pz - J.z) - Math.hypot(b.px - J.x, b.pz - J.z))[0]; if (!l || (J.kind === 'boom' && J.spent >= J.most)) { drop(J); continue; } J.o = l.o; if (l.half) J.face = l.half + .04; foot(l, J); J.redo = 1; }
    none = [0, 0]; const s = 1 - war.holder, old = climbs; climbs = new Map(); if (war.on && war.holder >= 0 && live[s].some(m => m.claws)) for (const p of A.eng.sites()) {
      if (!war.theirs(p.o, s) || p.has.turret) continue; const key = p.foot.k + '|' + p.kt; if (climbs.has(key)) continue; let c = old.get(key);
      if (!c) { const r = p.half + .12, x = p.px + p.nx * r, z = p.pz + p.nz * r, a = Math.atan2(-p.nx, -p.nz), up = [[p.foot.x, p.foot.y, p.foot.z], [x, p.foot.y + .15, z], [x, p.top + .1, z], [p.tx, p.top, p.tz]], len = up.reduce((n, q, i) => i ? n + Math.hypot(q[0] - up[i - 1][0], q[1] - up[i - 1][1], q[2] - up[i - 1][2]) : 0, 0), hop = (from, to, pts, back) => ({ claw: 1, slow: p.has.gallery ? GALLERY.climb : p.has.talus ? FOOTING.climb : 0, s, from, to, pts, back, len, face: a, on: [] }); c = { key, men: 0, foes: 0, p, up: hop(p.foot.k, p.kt, up, p.has.gallery ? GALLERY.round : 9) /* up through the floor of a gallery only if there is no better place */, down: hop(p.kt, p.foot.k, [...up].reverse(), 16) }; }
      climbs.set(key, c); for (const q of [c.up, c.down]) (nav.hops.get(q.from) || nav.hops.set(q.from, []).get(q.from)).push(q);
    }
    for (const [key, c] of old) if (!climbs.has(key)) loose(c);
  }
  /* The wall under his hands is gone. */
  const loose = c => { for (const q of [c.up, c.down]) { for (const m of [...q.on]) { m.hop = null; m.k = under(m.x, m.z, m.y); m.top = m.y; m.fall = .01; if (m.k < 0) A.settle(m); } q.on = []; } };
  /* Where many defenders stand it is a bad place to climb. */
  function weigh() { const foes = live[war.holder] || []; for (const c of climbs.values()) { let n = 0; for (const q of foes) if (Math.abs(q.x - c.p.tx) < 2 && Math.abs(q.z - c.p.tz) < 2 && q.y > c.p.top - 1) n++; c.foes = n; c.men = 0; c.down.back = 16 + Math.min(18, n * 4) + c.up.on.length * 1.5; } for (const m of live[1 - war.holder]) if (m.claw) m.claw.men++; }
  /* A goblin whose way goes up a wall close by: he picks a place for himself, so that they come up everywhere along it. Returns false if there is no wall to climb next. */
  function scale(m, f, dt, i) {
    if (m.k >= N || !climbs.size) return false; if (m.claw && !climbs.has(m.claw.key)) m.claw = null;
    if (!m.claw || (A.ticks + i) % 40 === 0) {
      let c0 = null; for (let k = m.k, n = 0; n < 26 && k >= 0 && !c0; n++) { const x = f.next[k]; if (x >= N && k < N) c0 = climbs.get(k + '|' + x); k = x; } if (!c0) { m.claw = null; return false; }
      const l = []; for (const c of climbs.values()) { const q = c.p.foot; if (Math.abs(q.x - c0.p.foot.x) > 13 || Math.abs(q.z - c0.p.foot.z) > 13 || f.dist[c.p.kt] > f.dist[c0.p.kt] + 14) continue; l.push([Math.hypot(q.x - m.x, q.z - m.z) + ((c.men || 0) - (c === m.claw ? 2 : 0)) * 1.1 + (c.foes || 0) * 2.5, c]); }
      l.sort((a, b) => a[0] - b[0]); const best = l.slice(0, 6).find(([, c]) => sees(m.k, m.x, m.z, c.p.foot.x, c.p.foot.z)); if (!best) { m.claw = null; return false; } if (m.claw !== best[1]) { if (m.claw) m.claw.men--; m.claw = best[1]; m.claw.men = (m.claw.men || 0) + 1; }
    }
    const c = m.claw, q = c.p.foot, l = Math.hypot(q.x - m.x, q.z - m.z); if (l < .4 || (l < 1 && m.stuck > 1)) { if (!A.eng.open(c.up)) { h.stand(m, c.up.face, dt); return true; } m.claw = null; m.f = null; A.eng.mount(m, c.up); return true; }
    m.ax = q.x; m.az = q.z; m.f = null; m.go = true; A.walk(m, dt, false); m.stuck = m.v < .25 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); m.q = Math.min(.5, m.stuck * .3); A.foot(m, dt); if (m.stuck > 3) { m.claw = null; m.stuck = 0; return false; } return true;
  }

  // ---------- each step ----------
  const drop = J => { for (const m of [...J.men]) quit(m); jobs = jobs.filter(q => q !== J); };
  function tick(dt) { for (const J of [...jobs]) { for (const m of J.men) if (m.dead || m.ord || m.e) quit(m); if (!J.men.size) drop(J); } for (const b of [...bangs]) if ((b.t -= dt) <= 0) { bangs = bangs.filter(q => q !== b); bang(b); } }
  /* An order: these men go for that wall or gate. Returns those who can do it. */
  function send(men, c) { const at = c.gate ? { x: c.x, z: c.z } : c.site?.o.t === 'wall' && war.theirs(c.site.o, men[0].s) ? { x: c.site.x, z: c.site.z } : null; const l = at ? men.filter(m => (works(m) === 'sap' && !c.gate) || works(m) === 'boom') : []; for (const m of men) { quit(m); m.at = l.includes(m) ? at : null; } none = [0, 0]; looked = 0; return l; }
  function clear() { jobs = []; bangs = []; for (const c of climbs.values()) loose(c); climbs = new Map(); told = {}; none = [0, 0]; looked = 0; for (const m of A.men) { m.job = m.at = m.claw = null; m.lit = 0; } }
  return { think, act, fuse, fell, scale, mapped, weigh, tick, send, clear, get climbs() { return climbs.size; }, get jobs() { return jobs; }, busy: s => jobs.some(J => J.s === s && J.men.size) };
}
