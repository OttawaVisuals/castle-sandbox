// Castle sandbox: fire archers and torch throwers. About half of their shots go at things that burn: siege engines, and for attackers also galleries, thatch and timber.
// Every hit heats the thing up; with enough of them it catches fire. Left alone it cools down again.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (FLAME).
import { MEN, FLAME, RIDE } from './units.js';

const R = (a, b) => a + (b - a) * Math.random(), TOW = 7, HOUSE = { cottage: 1, townhouse: 1, roundhouse: 1, roundhall: 1, infirmary: 1, barracks: 1, belltower: 1 }, SMOKE = 0x8d867d, TREES = { pine: 1, oak: 1, tall: 1, oldoak: 1 };
const NAMES = { gallery: 'gallery', turret: 'corner turret', stakes: 'stakes', wall: 'timber wall', gate: 'timber gate', bridge: 'bridge', roof: 'roof', infirmary: 'infirmary', barracks: 'barracks', belltower: 'bell tower' };

export function createFlame(A, war, h) {
  const { w } = A, { live } = h, hot = new Map() /* how hot each part is: id -> { n hits, t when the last one came, x y z } */, seen = [null, null]; let slow = 0;
  const cooled = f => Math.max(0, f.n - (war.t - f.t) * FLAME.cool), share = q => q.e ? (q.e.heat || 0) / RIDE.torch : hot.has(q.o.id) ? cooled(hot.get(q.o.id)) / q.need : 0;

  // ---------- what to shoot at ----------
  /* Everything side s would like to see burning: { e an engine or o a part, x y z its middle, r how close a shot has to land, wide how much of it is in the way of the line of sight, v how much it is worth, need: hits }. */
  function things(s) {
    const c = seen[s]; if (c && war.t >= c.t && war.t - c.t < 1.2) return c.l; const l = [], foes = live[1 - s], own = live[s];
    for (const e of A.eng.list) { const need = FLAME.engine[e.kind]; if (e.s !== s && need && !e.dead && !e.fire) l.push({ e, need, r: e.kind === TOW ? 1.4 : 1.1, wide: e.on ? 0 : 1.7, v: e.crew.length ? 2 : .8 }); }
    if (war.holder >= 0 && war.attacks(s)) for (const o of w.objs) {
      const need = FLAME.need[o.t]; if (!need || !w.flammable(o) || w.aflame(o.id) || (o.ch || 0) > .9 || (o.t === 'bridge' && !o.hi && !(o.lift && o.sh && !o.br))) continue;
      const b = w.body(o), r = Math.max(.7, Math.min(b.h[0], 2.2), Math.min(b.h[2], 2.2)), close = (m, d) => Math.abs(m.x - b.x) < b.h[0] + d && Math.abs(m.z - b.z) < Math.max(b.h[0], b.h[2]) + d; if (own.some(m => close(m, 1.5) && Math.abs(m.y - b.y) < b.h[1] + 2)) continue; /* not where his own men are */
      let n = 0; for (const m of foes) if (m.on === o.id || (!HOUSE[o.t] && close(m, .5) && Math.abs(m.y - b.y) < b.h[1] + 1.5)) n++; if (HOUSE[o.t] && !n && !h.yard(b.x, b.z)) continue; /* an empty house outside the walls is no use */
      l.push({ o, b, need, r, wide: Math.hypot(b.h[0], b.h[2]) + .5, v: (o.t === 'gallery' || o.t === 'turret' || o.lift ? 2 : o.t === 'wall' || o.t === 'stakes' ? .6 : 1) + Math.min(6, n) * .3 });
    }
    seen[s] = { t: war.t, l }; return l;
  }
  /* A point on it, in the shape of a man to shoot at. */
  function mark(q) {
    const e = q.e; if (e) return { src: q, x: e.x, y: e.y + (e.kind === TOW ? (e.high || 4) * R(.25, .7) : .25), z: e.z, a: e.a, v: e.v || 0, go: e.v > .1, on: e.on, wide: q.wide, get dead() { return !!e.dead || !!e.fire; } };
    const { o, b } = q, long = b.h[0] > 1.6 ? R(-.75, .75) * (b.h[0] - 1) : 0, a = b.h[3]; return { src: q, x: b.x + Math.cos(a) * long, y: b.y + b.h[1] * R(-.2, .5) - .45, z: b.z - Math.sin(a) * long, a: 0, v: 0, go: false, wide: q.wide, get dead() { return w.get(o.id) !== o || w.aflame(o.id); } };
  }
  function pick(m) {
    const g = MEN[m.t].shot, c = []; for (const q of things(m.s)) { const p = q.e || q.b, d = Math.hypot(p.x - m.x, p.z - m.z); if (d < 1.5 || d > h.far(m, p)) continue; c.push([q.v * 2 + share(q) * 5 - d * .15 + R(0, 2.5), q, d]); }
    c.sort((a, b) => b[0] - a[0]); for (const [, q, d] of c.slice(0, 3)) { const t = mark(q); if (t.dead) continue; for (const T of [Math.max(.3, d / g.fast), Math.max(.8, d / g.slow)]) if (h.clear(m, t, T)) return { q: t, T }; } return null;
  }

  // ---------- a hit ----------
  /* A burning arrow comes down. True if it hit the thing it was meant for. */
  function land(a) { const t = a.thing, q = t.src; if (t.dead || Math.hypot(a.x - (q.e || t).x, a.z - (q.e || t).z) > q.r) return false; heat(a, q); return true; }
  /* A burning arrow is in something: an engine (q.e) or a part (q.o). Returns what came of it: 'warm', 'lit', or nothing if it does not burn. */
  function heat(a, q) {
    if (q.need === undefined) { const o = q.o; q = { ...q, need: q.e ? FLAME.engine[q.e.kind] : o ? FLAME.need[o.t] ?? (TREES[o.t] ? 3 : 0) : 0 }; if (o && (!w.flammable(o) || w.aflame(o.id) || (o.ch || 0) > .9)) q.need = 0; if (q.e?.fire) q.need = 0; }
    const fx = w.fx(); for (let i = 0; i < 3; i++) fx.lick(a.x + R(-.1, .1), a.y, a.z + R(-.1, .1), R(.14, .26), .4); if (!q.need) return ''; war.last = war.t;
    if (q.e) { q.e.heat = (q.e.heat || 0) + RIDE.torch * a.burn / q.need; if (q.e.heat > RIDE.torch) { A.eng.light(q.e); return 'lit'; } return 'warm'; }
    const f = hot.get(q.o.id), n = (f ? cooled(f) : 0) + a.burn; if (n < q.need) { hot.set(q.o.id, { n, t: war.t, x: a.x, y: a.y, z: a.z }); return 'warm'; }
    hot.delete(q.o.id); seen[0] = seen[1] = null; w.kindle(q.o, a.x, a.z); war.tell(`${A.SIDES[a.s]}'s burning arrows set the ${NAMES[q.o.t] || (HOUSE[q.o.t] ? 'house' : TREES[q.o.t] ? 'tree' : 'tower')} on fire!`); return 'lit';
  }
  /* Flames on what is in the air or has just come down. */
  const trail = (a, dt) => { if (Math.random() < dt * (a.burn > 1 ? 26 : 17)) w.fx().lick(a.x, a.y, a.z, (a.burn > 1 ? 1.5 : 1) * R(.1, .18), .2); };
  /* Smoke from what is getting hot. */
  function tick(dt) { if ((slow += dt) < .5) return; slow = 0; for (const [id, f] of hot) { if (!w.get(id) || !cooled(f)) { hot.delete(id); continue; } if (cooled(f) > 1.5) w.fx().puff(f.x, f.y + .2, f.z, R(.1, .2), w.fx().shade(SMOKE), [R(0, .4), R(.7, 1.3), R(-.2, .2)], R(.9, 1.5)); } }
  const clear = () => { hot.clear(); seen[0] = seen[1] = null; slow = 0; };
  return { pick, land, heat, trail, tick, clear, hot };
}
