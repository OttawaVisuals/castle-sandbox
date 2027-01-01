// Castle sandbox: big shields that keep arrows off the men behind them: shield bearers, and shield walls on wheels (an engine, engines.js).
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (PAVISE, SCREEN).
import { MEN, PAVISE, SCREEN } from './units.js';
import { grid, cellAt, inside } from './land.js';
import { N, nav, sees, under } from './paths.js';

const NOOKS = [-.32, .32, -.94, .94].flatMap(x => [[x, -1.08], [x, -1.56]]) /* where archers stand behind a rolling shield */, apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createCover(A, war, h) {
  const { live, stand } = h, men = [[], []], carts = [[], []], archers = [[], []]; let due = 0;
  const shoots = q => !!MEN[q.t].shot;
  function tick() { if (war.t < due) return; due = war.t + .25; for (const s of [0, 1]) { men[s] = live[s].filter(m => MEN[m.t].pavise); carts[s] = A.eng.list.filter(e => e.s === s && e.kind === 8 && !e.dead); } const any = men[0].length + men[1].length + carts[0].length + carts[1].length; for (const s of [0, 1]) archers[s] = any ? live[s].filter(shoots) : []; }
  function clear() { due = 0; for (const s of [0, 1]) men[s] = [], carts[s] = [], archers[s] = []; }
  /* Does this shield (turned to a, b wide to each side, H high) stand between q and where the arrow comes from? dx dz: the way it flies, steep: how much it falls for every step forward. */
  function shade(o, q, a, dx, dz, steep, wide, high, back) { const x = q.x - o.x, z = q.z - o.z; if (Math.abs(x) > back + 1 || Math.abs(z) > back + 1 || Math.abs(q.y - o.y) > .9 || Math.sin(a) * dx + Math.cos(a) * dz > -.4) return false; const u = x * dx + z * dz; return u > -.2 && u < Math.min(back, high / Math.max(.05, steep) + .4) && Math.abs(x * dz - z * dx) < wide; }
  /* The chance that a big shield stops an arrow that comes down on q. */
  function of(q, dx, dz, steep = 0) {
    for (const e of carts[q.s]) if (!e.dead && shade(e, q, e.a, dx, dz, steep, SCREEN.wide, SCREEN.high, SCREEN.back)) return SCREEN.stop;
    for (const m of men[q.s]) if (m !== q && !m.dead && !m.up && !m.hop && !m.deep && shade(m, q, m.a, dx, dz, steep, PAVISE.wide, PAVISE.high, PAVISE.back)) return PAVISE.stop; return 0;
  }
  const veiled = (q, m) => { if (!men[q.s].length && !carts[q.s].length) return false; const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || 1; return of(q, dx / l, dz / l, .6) > 0; };

  // ---------- what a shield bearer does ----------
  /* Where the arrows come from, seen from q: the direction of the nearest enemy who shoots, or of the nearest enemy. */
  function enemy(q) { let b = null, bd = PAVISE.look; for (const l of [archers[1 - q.s], live[1 - q.s]]) { for (const o of l) { if (o.dead || o.up || o.deep) continue; const d = apart(o, q) + (o.post ? 3 : 0); if (d < bd) { bd = d; b = o; } } if (b) break; } return b; }
  const threat = q => { const b = enemy(q); return b ? Math.atan2(b.x - q.x, b.z - q.z) : null; };
  /* The way he holds his shield; worked out now and then. */
  function face(m, i) { if (m.watch === undefined || (A.ticks + i) % 30 === 0) m.watch = threat(m); return m.watch; }
  const fit = (q, m) => !q.dead && !q.e && !q.on && !q.up && !q.hop && !q.post && q.k >= 0 && !q.out && Math.abs(q.y - m.y) < 2 && apart(q, m) < PAVISE.far;
  /* An archer of his own side with nobody in front of him yet. */
  function pick(m) {
    let b = null, bd = 1e9; for (const q of archers[m.s]) { if (!fit(q, m)) continue; let d = apart(q, m) + (q === m.ward ? -3 : 0) + (q.v > .5 ? 4 : 0); if (d >= bd) continue; if (men[m.s].some(o => o !== m && o.ward && !o.dead && (o.ward === q || apart(o.ward, q) < 1.3)) || carts[m.s].some(e => e.st === 'set' && apart(e, q) < SCREEN.back)) continue; if (!sees(m.k, m.x, m.z, q.x, q.z)) continue; bd = d; b = q; } return b;
  }
  /* Attackers stand in front of their archers. Returns false if there is nobody to stand in front of. */
  function act(m, i, dt) {
    if ((A.ticks + i) % 24 === 0 || (m.ward && (m.ward.dead || !fit(m.ward, m)))) { m.ward = pick(m); if (m.ward) m.watch = threat(m.ward); } const q = m.ward; if (!q || m.watch === null || m.watch === undefined) return false;
    const a = m.watch, X = q.x + Math.sin(a) * .8, Z = q.z + Math.cos(a) * .8, d = Math.hypot(X - m.x, Z - m.z); if (d < (m.v > .1 ? .25 : .7) || m.stuck > 1.2) { stand(m, a, dt); return true; }
    if (!sees(m.k, m.x, m.z, X, Z)) { stand(m, a, dt); return true; } m.ax = X; m.az = Z; m.go = true; m.f = null; A.walk(m, dt, true, 1.3); m.stuck = m.v < .2 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); A.foot(m, dt); return true;
  }

  // ---------- rolling shields ----------
  const back = (e, q) => { const x = q.x - e.x, z = q.z - e.z, s = Math.sin(e.a), c = Math.cos(e.a), f = x * s + z * c; return f < 0 && f > -SCREEN.back - .5 && Math.abs(x * c - z * s) < SCREEN.wide + .3; };
  /* The way a rolling shield at x z should face: the middle of all archers who can shoot at it. */
  function facing(s, x, z) { let X = 0, Z = 0, n = 0; for (const o of archers[1 - s]) { if (o.dead || o.up || o.deep) continue; const dx = o.x - x, dz = o.z - z, l = Math.hypot(dx, dz) || 1; if (l > PAVISE.far) continue; const v = 1 / (l + 2); X += dx / l * v; Z += dz / l * v; n++; } return n ? Math.atan2(X, Z) : threat({ x, z, s }); }
  /* How many enemies can be hit from x z. */
  function marks(c, x, z) { let n = 0; for (const q of live[1 - c.s]) if (!q.dead && !q.up && !q.deep && Math.hypot(q.x - x, q.z - z) < h.far(c, q) - 1.3) n++; return n; }
  /* Where the crew of e should roll it: in front of a group of archers without cover. Null if it is fine where it is, or if there are none. */
  function place(e) {
    const own = archers[e.s].filter(q => !q.dead && !q.on && !q.up && !q.hop && !q.e && !q.post && q.k >= 0 && q.k < N && !h.within(q.k)); if (own.length < 2 || (e.st !== 'idle' && e.at && war.t - e.at.t < 5)) return null; const mine = own.filter(q => q.nook?.e === e); if (e.st === 'set' && (war.t - e.at?.in < 5 || marks(own[0], e.x, e.z) > 3)) return null; /* still a good place */ if (e.st === 'go' && own.filter(q => apart(q, e.at) < 4.5).length > 1) return null;
    let best = null, bs = e.st === 'set' ? marks(own[0], e.x, e.z) * .8 + 4 : -1e9; for (let i = 0; i < 16; i++) {
      const from = i < 8 && mine.length ? mine : own, c = from[Math.random() * from.length | 0], foe = enemy(c); if (!foe) continue; const a = Math.atan2(foe.x - c.x, foe.z - c.z), s = Math.sin(a), o = Math.cos(a); let n = 0, far = 0;
      for (const q of own) { const x = q.x - c.x, z = q.z - c.z, f = x * s + z * o; if (Math.abs(x * o - z * s) < SCREEN.wide && Math.abs(f) < 2.2) { n++; far = Math.max(far, f); } } const go = Math.min(18, Math.max(far + 1.2, apart(foe, c) - Math.max(5.2, h.far(c, foe) - 2 - Math.random() * 3))) /* well within reach of the enemy */, X = c.x + s * go, Z = c.z + o * go, k = inside(X, Z) ? under(X, Z, c.y) : -1; if (k < 0 || k >= N || !(nav.pace[k] > .5) || nav.room[k] < .9 || grid.wat[cellAt(X, Z)] || carts[e.s].some(o => o !== e && !o.dead && Math.hypot((o.at || o).x - X, (o.at || o).z - Z) < 3.7)) continue;
      const v = Math.min(8, marks(c, X, Z)) * .8 + n * .8 + (war.t - c.shotAt < 8 ? 3 : 0) + (c.nook?.e === e ? 3 : 0) - apart(e, c) * .12; if (v > bs) { bs = v; best = { x: X, z: Z, a: facing(e.s, X, Z) ?? a, k, t: war.t }; }
    } return best;
  }
  /* An archer who has just shot goes behind a rolling shield close by, shoots from there and walks along when it rolls on. Returns false if there is none. */
  function hide(m, i, dt) {
    if (!carts[m.s].length || m.low) return false; if (m.nook && (m.nook.e.dead || !m.nook.e.crew.length || m.nook.e.st === 'idle')) m.nook = null;
    if (!m.nook) {
      if ((m.cool < .8 && m.shot && !m.shot.q.dead) || (A.ticks + i) % 8 || war.t < m.bare) return false; let b = null, bd = 7.5; for (const e of carts[m.s]) { if (e.st !== 'set' || e.dead || apart(e, m) > 8.5) continue; const used = new Set(); for (const q of archers[m.s]) if (q.nook?.e === e && !q.dead) used.add(q.nook.n); for (let n = 0; n < NOOKS.length; n++) { if (used.has(n)) continue; const [X, Z] = spot(e, n), d = Math.hypot(X - m.x, Z - m.z); if (d < bd && sees(m.k, m.x, m.z, X, Z)) { bd = d; b = { e, n }; } } }
      if (!b) { m.bare = war.t + 1.5; return false; } m.nook = b; m.stuck = 0;
    }
    let [X, Z] = spot(m.nook.e, m.nook.n); if (Math.hypot(X - m.x, Z - m.z) < (m.v > .1 ? .2 : .55)) { if (m.blind && war.t - m.blind > 14 && m.nook.e.st === 'set') { m.nook = null; m.bare = war.t + 15; return false; } /* nobody to shoot at from here */ if (!h.archer(m, dt)) stand(m, m.nook.e.a, dt); return true; }
    if (m.stuck > 2.5) { m.nook = null; m.bare = war.t + 9; return false; } { const e = m.nook.e, x = m.x - e.x, z = m.z - e.z, s = Math.sin(e.a), c = Math.cos(e.a), f = x * s + z * c, u = x * c - z * s, q = u < 0 ? -2.3 : 2.3; if (f > -.75) [X, Z] = at(e, q, Math.abs(u) < 2 ? f : -1.4); /* round the end of it */ } m.ax = X; m.az = Z; m.go = true; m.f = null; A.walk(m, dt, true, m.nook.e.st === 'set' ? 1.15 : .95); m.stuck = m.v < .2 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); A.foot(m, dt); return true;
  }
  const at = (e, x, z) => { const s = Math.sin(e.a), c = Math.cos(e.a); return [e.x + c * x + s * z, e.z - s * x + c * z]; }, spot = (e, n) => at(e, ...NOOKS[n]);
  return { tick, clear, of, veiled, act, face, facing, place, hide };
}
