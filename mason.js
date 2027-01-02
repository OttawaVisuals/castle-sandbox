// Castle sandbox: masons. During a battle they mend what the attackers damage: a gate that is being rammed, a cracked wall, a tower that was hit.
// They only work for the side that holds the castle, from the inside, and they cannot rebuild what has already fallen.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (MASON).
import { MEN, MASON, LENGTH } from './units.js';
import { N, nav, WALK, cx, cz, field, sees, under, nearest, bar } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random(), is = m => MEN[m.t].aid === 'mason';

export function createMasons(A, war, h) {
  const { w } = A, { live } = h; let jobs = [], looked = 0, told = {};
  /* A job: one damaged place. id: the part, kind: gate, wall or tower, x z: where the damage is, k: the square in front of it, px pz: where the first man stands, a: which way he looks, f: the way there, men. */
  const say = (key, text) => { if (!told[key]) { told[key] = 1; h.tell(text); } }, quit = m => { if (m.mend) { m.mend.men.delete(m); m.mend = null; } }, drop = J => { for (const m of [...J.men]) quit(m); jobs = jobs.filter(q => q !== J); };
  const safe = (x, z, y, s) => !live[1 - s].some(q => !q.up && !q.dead && Math.abs(q.x - x) < MASON.shy && Math.abs(q.z - z) < MASON.shy && Math.abs(q.y - y) < 2.5 && (q.on || (q.k >= 0 && (h.within(q.k) || (q.k >= N && nav.kind[q.k - N] === WALK)))));
  const hurtAt = (o, x, z) => (o.h || []).reduce((n, q) => n + (Math.hypot(q[0] - x, q[1] - z) < 1.9 ? q[2] : 0), 0);
  /* Is a ram on its way to this gate, or at it? Then they get behind it in time. */
  const rammed = id => A.eng.list.some(e => e.kind === 1 && e.s !== war.holder && e.door?.id === id && e.crew.length && !e.dead && ['go', 'line', 'ram'].includes(e.st));
  /* What is left of a blow on a gate with masons behind it. */
  const brace = id => { const J = jobs.find(J => J.id === id && J.kind === 'gate'); if (!J) return 1; let n = 0; for (const m of J.men) if (m.busy > war.t - 1) n++; return 1 - n * MASON.brace; };
  /* How bad the damage of a job is now: 0 is mended. */
  function left(J) { const o = w.get(J.id); if (!o || o.br) return 0; return J.kind === 'gate' ? (o.sh ? Math.max(rammed(J.id) ? .1 : 0, (o.dr || 0) / h.full(o)) : 0) : J.kind === 'wall' ? hurtAt(o, J.x, J.z) / 2 : (o.d || 0) / 3; }

  // ---------- what is there to mend? ----------
  function places(s) {
    const l = [], has = (x, z) => jobs.some(J => Math.hypot(J.x - x, J.z - z) < 1.6); for (const d of nav.doors) {
      const o = w.get(d.id); if (!o || d.lift || o.br || !o.sh || !(o.dr > MASON.least[0] || rammed(d.id)) || has(d.x, d.z)) continue; const q = [1, -1].find(q => { const k = under(d.x + d.nx * 1.5 * q, d.z + d.nz * 1.5 * q, d.y + .3); return k >= 0 && h.inner(under(d.x + d.nx * 3.2 * q, d.z + d.nz * 3.2 * q, d.y + .3)); }); if (!q) continue;
      for (const r of [1.05, 1.3, 1.6, 2]) { const x = d.x + d.nx * r * q, z = d.z + d.nz * r * q, k = under(x, z, d.y + .3); if (k >= 0 && !bar(k)) { l.push({ kind: 'gate', id: d.id, x: d.x, z: d.z, y: d.y, k, px: x, pz: z, a: Math.atan2(-d.nx * q, -d.nz * q), worth: 3 }); break; } }
    }
    for (const o of w.objs) {
      if (o.t === 'wall' && o.h?.length) { const near = A.eng.sites().filter(p => p.o === o && p.far && h.inner(p.far.k)); for (const q of o.h) { const v = hurtAt(o, q[0], q[1]); if (v < MASON.least[1] || has(q[0], q[1]) || l.some(j => Math.hypot(j.x - q[0], j.z - q[1]) < 1.9)) continue; let p = null, bs = 2; for (const c of near) { const d = Math.hypot(c.px - q[0], c.pz - q[1]); if (d < bs) { bs = d; p = c; } } if (p) l.push({ kind: 'wall', id: o.id, x: q[0], z: q[1], y: p.far.y, k: p.far.k, px: p.far.x, pz: p.far.z, a: Math.atan2(p.nx, p.nz), worth: 1 + v }); } }
      else if (o.d > MASON.least[1] && !o.lift && w.STACK[o.t] && !o.on && !has(o.x, o.z)) { const k = nearest(o.x, o.z, w.footY(o), 1, k => h.inner(k) && k < N); if (k >= 0 && Math.hypot(cx(k) - o.x, cz(k) - o.z) < 5.5) l.push({ kind: 'tower', id: o.id, x: o.x, z: o.z, y: nav.y[k], k, px: cx(k), pz: cz(k), a: Math.atan2(o.x - cx(k), o.z - cz(k)), worth: 1 + o.d / 3 }); }
    }
    return l.filter(p => safe(p.px, p.pz, p.y, s));
  }
  /* A slow job, at most one per picture. Returns true if it did one. */
  function think(now) {
    const old = jobs.find(J => J.redo); if (old) { old.redo = 0; old.f = field(old.k, 1e9, null, { side: war.holder }); return true; } if (now - looked < 700 || war.holder < 0) return false; looked = now;
    const s = war.holder, free = live[s].filter(m => is(m) && !m.mend && !m.ord && !m.task && !m.e && !m.join && !m.foe && !m.hop && !m.up && !m.on && m.k >= 0 && !(m.calm > war.t)); if (!free.length) return false;
    const m = free[Math.random() * free.length | 0], d = field(m.k, 1e9, null, { side: s }).dist; let best = null, bs = 1e9;
    for (const J of jobs) if (J.men.size < MASON.men && d[J.k] < Infinity) { const v = d[J.k] - J.worth * 8 + J.men.size * 6; if (v < bs) { bs = v; best = J; } } for (const p of places(s)) if (d[p.k] < Infinity) { const v = d[p.k] - p.worth * 8; if (v < bs) { bs = v; best = p; } }
    if (!best) { m.calm = war.t + 1.5; return true; } let J = best; if (!J.men) { J = { ...best, men: new Set(), f: null, redo: 1, t: 0 }; jobs.push(J); } J.men.add(m); m.mend = J; m.seat = [0, 1, 2, 3].find(n => ![...J.men].some(q => q !== m && q.seat === n)) ?? 0; return true;
  }

  // ---------- at work ----------
  function act(m, i, dt) {
    const J = m.mend; if (!J) return false; if (!J.f) return false; if (!(J.f.dist[m.k] < Infinity)) { quit(m); return false; }
    const u = (m.seat % 2 ? 1 : -1) * Math.ceil(m.seat / 2) * .6, X = J.px + Math.cos(J.a) * u, Z = J.pz - Math.sin(J.a) * u, l = Math.hypot(X - m.x, Z - m.z);
    if (l < .3 || (m.stuck > .8 && l < 1.3)) { h.stand(m, J.a, dt); mend(m, J, dt); return true; } if (J.f.dist[m.k] > 2.2 || !sees(m.k, m.x, m.z, X, Z)) { h.follow(m, J.f, dt, i); return true; }
    m.ax = X; m.az = Z; m.f = null; m.go = true; A.walk(m, dt, l < 1, 1); m.stuck = m.v < .25 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); m.q = Math.min(.5, m.stuck * .3); A.foot(m, dt); return true;
  }
  function mend(m, J, dt) {
    const o = w.get(J.id); if (!o) return quit(m); m.busy = war.t; say(J.kind, J.kind === 'gate' ? `${A.SIDES[m.s]}'s masons shore up the gate.` : `${A.SIDES[m.s]}'s masons mend the ${J.kind}.`);
    if (m.cool <= 0) { m.cool = R(.6, .95); m.lunge = 1; w.fx().burst(m.x + Math.sin(J.a) * .5, m.y + .55, m.z + Math.cos(J.a) * .5, [.1, .1, .1, 0], J.kind === 'gate' || o.m === 1 ? 'wood' : 'stone', 2, [-Math.sin(J.a) * .4, -Math.cos(J.a) * .4], .3); }
    if (J.kind === 'gate') o.dr = Math.max(0, (o.dr || 0) - MASON.gate / LENGTH.gate[war.length] * dt); else if (J.kind === 'wall') { let n = MASON.wall * dt; for (const q of o.h || []) if (n > 0 && Math.hypot(q[0] - J.x, q[1] - J.z) < 1.9) { const v = Math.min(n, q[2]); q[2] -= v; n -= v; } } else o.d = Math.max(0, (o.d || 0) - MASON.wall * dt);
  }
  /* What is mended looks whole again. */
  function whole(J) {
    const o = w.get(J.id); if (!o || J.kind === 'gate') return; if (o.h) { o.h = o.h.filter(q => q[2] > .02); if (!o.h.length) delete o.h; } if (J.kind === 'tower') delete o.d; if (o.sc) { o.sc = J.kind === 'tower' ? [] : o.sc.filter(q => Math.hypot(q[0] - J.x, q[1] - J.z) > 1.9); if (!o.sc.length) delete o.sc; } w.redraw(false); if (o.h) for (const q of o.h) q[2] = Math.round(q[2] * 1000) / 1000;
  }
  function tick(dt) { for (const J of [...jobs]) { for (const m of J.men) if (m.dead || m.ord || m.e || m.task) quit(m); if (!J.men.size) { drop(J); continue; } if ((J.t += dt) < .5) continue; J.t = 0; if (left(J) <= .01) { whole(J); drop(J); } else if (!w.get(J.id) || !safe(J.px, J.pz, J.y, war.holder)) { for (const m of J.men) m.calm = war.t + 4; drop(J); } } }
  function mapped() { for (const J of [...jobs]) { const k = under(J.px, J.pz, J.y + .3); if (!w.get(J.id) || k < 0 || w.get(J.id).br) drop(J); else { J.k = k; J.redo = 1; } } }
  function clear() { jobs = []; told = {}; looked = 0; for (const m of A.men) { m.mend = null; m.busy = -9; } }
  return { brace, think, act, tick, mapped, clear, get jobs() { return jobs; } };
}
