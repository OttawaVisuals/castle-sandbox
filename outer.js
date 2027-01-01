// Castle sandbox: towers outside the walls that hang on the castle by a high bridge. Attackers send a party to break in at the foot, fight their way to the top,
// and then the bridge is open to all of them, unless the castle's men cut it first.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (OUTER).
import { MEN, OUTER } from './units.js';
import { N, nav, cx, cz, field } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random();

export function createOuter(A, war, h) {
  const { w } = A, { live, root } = h; let list = [], T = null /* the way to those towers, for the party */, doors = new Map() /* square: the tower it leads into */, next = 0, pick = 0, looked = 0; const kept = new Map();
  /* A tower: id (its lowest part), top: its highest part, doors: squares at its foot, bridges: { o, f: the way to its other end, x z: that end, cut: work done }, work: blows on the door, open: they broke in, held: somebody of the castle is in it,
     lost: the attackers have it. m.raid: in the party. m.axe: the bridge he is cutting. */
  const at = m => { const id = m.on || m.up?.to; return id ? root(w.get(id) || {}).id : 0; }, inside = (t, s) => live[s].filter(m => at(m) === t.id);
  const is = id => list.length > 0 && !!id && (r => list.some(t => t.id === r))(root(w.get(id) || {}).id);
  function clear() { list = []; kept.clear(); T = null; doors.clear(); next = pick = looked = 0; for (const m of A.men) m.raid = m.axe = 0; }
  /* The map changed. */
  function mapped() {
    list = []; doors.clear(); if (war.holder < 0) return; const high = w.objs.filter(o => o.hi && w.hang(o)); if (!high.length) return;
    const tops = new Map(); for (const o of w.objs) if (w.STACK[o.t] && o.t !== 'roof') { const r = root(o); if (high.some(b => { const s = w.hang(b); return s.A.id === r.id || s.B.id === r.id; })) tops.set(r.id, o); }
    for (const [id, top] of tops) {
      if (!h.apart(top)) continue; const was = kept.get(id) || { id, work: 0, open: false, held: true, lost: false, cut: new Map() }; kept.set(id, was); const on = high.map(b => [b, w.hang(b)]).filter(([, s]) => s.A.id === id || s.B.id === id);
      Object.assign(was, { top, doors: h.doorsteps(top).filter(k => k < N), bridges: on.map(([o, s]) => { const far = s.A.id === id ? { x: s.x2, z: s.z2, y: s.yb, id: s.B.id } : { x: s.x, z: s.z, y: s.ya, id: s.A.id }; return { o, ...far, f: null }; }) }); if (!was.doors.length) continue; list.push(was); for (const k of was.doors) doors.set(k, was);
    }
    T = null; next = 0; look();
  }
  /* Who is in there, and is the way through it open? */
  function look() {
    const s = war.holder; for (const t of list) t.held = inside(t, s).length > 0; for (const l of nav.hops.values()) for (const p of l) if (p.outer) { const t = kept.get(p.outer); p.shut = !t || !t.open || t.held; }
  }
  function tick(dt) {
    if (!list.length || (looked += dt) < .4) return; const step = looked; looked = 0; look(); const s = war.holder, foe = 1 - s;
    for (const t of list) {
      if (!t.lost && t.open && !t.held && (inside(t, foe).length || live[foe].some(m => m.k >= N && nav.high[m.k - N] && Math.hypot(m.x - t.top.x, m.z - t.top.z) < 14))) { t.lost = true; for (const m of live[foe]) if (m.raid === t.id) m.raid = 0; h.tell(`${A.SIDES[foe]} takes the outer tower!`); }
      if (!t.lost) continue; for (const b of t.bridges) {
        if (!b.f || live[s].some(m => m.k >= N && nav.high[m.k - N] && Math.hypot(m.x - b.x, m.z - b.z) < w.dragLen(b.o))) continue; const near = live[s].filter(m => m.axe === b.o.id);
        if (near.length < OUTER.axes) { const l = live[s].filter(m => !m.axe && !m.e && !m.ord && !m.task && !m.out && !m.up && !m.hop && !m.on && !m.foe && !m.low && m.k >= 0 && b.f.dist[m.k] < OUTER.far).sort((p, q) => b.f.dist[p.k] - b.f.dist[q.k]).slice(0, OUTER.axes - near.length); for (const m of l) { m.axe = b.o.id; near.push(m); } }
        const n = near.filter(m => m.chop > war.t - .6).length; if (!n) continue; const was = t.cut.get(b.o.id) || 0, now = was + n * step; t.cut.set(b.o.id, now); war.last = war.t; if (!was) h.tell(`${A.SIDES[s]} is cutting the bridge to the lost tower.`); if (now >= OUTER.cut) { w.smash(b.o); h.tell(`${A.SIDES[s]} cuts the bridge. The way from the lost tower is gone.`); }
      }
    }
  }
  /* A slow job, at most one per picture. Returns true if it did one. */
  function think(now) {
    if (!list.length || war.holder < 0) return false; for (const t of list) if (t.lost) for (const b of t.bridges) if (!b.f) { const k = ends(b); b.f = k.length ? field(k, OUTER.far + 4, null, { side: war.holder }) : { dist: new Float32Array(2 * N).fill(Infinity), next: [] }; return true; }
    if (now < next) return false; next = now + 1100; const l = list.filter(t => !t.lost), s = 1 - war.holder; if (!l.length) { T = null; return false; } T = field(l.flatMap(t => t.doors), 1e9, null, { foot: 1 }); if (now > pick) { pick = now + 2000; choose(l, s); } return true;
  }
  /* The castle's side of a bridge: the squares right behind its end. */
  function ends(b) { const l = []; for (let g = 0; g < N; g++) { const k = g + N; if (nav.pace[k] > 0 && !nav.high[g] && Math.abs(cx(g) - b.x) < 1.3 && Math.abs(cz(g) - b.z) < 1.3 && Math.abs(nav.y[k] - b.y) < .8) l.push(k); } return l; }
  function choose(l, s) {
    const foot = live[s].filter(m => MEN[m.t].door && !MEN[m.t].shot && !MEN[m.t].aid && !MEN[m.t].boom && !MEN[m.t].charge && !m.low && !m.e), only = !live[1 - s].some(q => !is(q.on)), most = only ? 1e9 : Math.ceil(foot.length * OUTER.part); let n = foot.filter(m => m.raid).length;
    const free = foot.filter(m => !m.raid && !m.ord && !m.job && !m.hop && !m.up && !m.on && !m.join && !m.claws && !m.party && m.k >= 0 && T.dist[m.k] < Infinity).sort((a, b) => T.dist[a.k] - T.dist[b.k]);
    for (const t of l) { const d = inside(t, 1 - s).length, want = only ? 1e9 : Math.min(OUTER.raid[2], OUTER.raid[0] + d * OUTER.raid[1]); let got = foot.filter(m => m.raid === t.id).length; for (const m of free) { if (got >= want || n >= most) break; if (m.raid) continue; let k = m.k, i = 0; while (T.next[k] >= 0 && i++ < 600) k = T.next[k]; if (doors.get(k) !== t) continue; m.raid = t.id; m.round = false; got++; n++; } }
  }
  /* What one of the party, or one who cuts a bridge, does. Returns false if he has nothing to do here. */
  function act(m, i, dt) {
    if (m.axe) {
      const b = list.flatMap(t => t.bridges).find(b => b.o.id === m.axe); if (!b || !b.f || !(b.f.dist[m.k] < Infinity) || !w.get(m.axe)) { m.axe = 0; return false; } if (b.f.dist[m.k] > .5) { h.follow(m, b.f, dt, i); return true; }
      h.stand(m, Math.atan2(b.o.x + b.o.x2 - 2 * b.x, b.o.z + b.o.z2 - 2 * b.z), dt); m.chop = war.t; if (m.cool <= 0) { m.cool = R(.7, 1); m.lunge = 1; w.fx().burst(b.x, b.y + .2, b.z, [.3, .1, .3, 0], 'wood', 3, [0, 0], .6); } return true;
    }
    if (!m.raid) return false; const t = kept.get(m.raid); if (!T || !t || t.lost || !list.includes(t) || !(T.dist[m.k] < Infinity)) { m.raid = 0; return false; }
    const d = T.dist[m.k]; if (d > (t.open ? .05 : 1.3)) { h.follow(m, T, dt, i); return true; } if (t.open) { if (!h.enter(m, t.top.id)) h.stand(m, null, dt); return true; }
    h.stand(m, Math.atan2(t.top.x - m.x, t.top.z - m.z), dt); if (m.cool <= 0) { m.cool = R(.9, 1.3); m.lunge = 1; t.work += MEN[m.t].door; war.last = war.t; w.fx().burst(m.x + Math.sin(m.a) * .6, m.y + .8, m.z + Math.cos(m.a) * .6, [.2, .3, .2, 0], 'wood', 2, [0, 0], .6); if (t.work >= OUTER.door) { t.open = true; look(); h.tell(`${A.SIDES[m.s]} breaks into the outer tower.`); } } return true;
  }
  return { mapped, clear, tick, think, act, is, get list() { return list; } };
}
