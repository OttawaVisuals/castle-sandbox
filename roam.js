// Castle sandbox: how the man you play yourself (eyes.js, blade.js) gets about. He slides along the edge of a wall walk, and does not catch on it; his own men make room. A wall ends at every tower, so walking on
// into a tower takes him through it: on to the next wall, over to the gate beside it, or up on top if it leads nowhere else. From the top he walks on the same way, and two keys take him up and down. Numbers: PLAYER in units.js.
import { SIZE, wallOf } from './parts.js';
import { N, WALK, nav, step, sees, cx, cz, yAt } from './paths.js';
import { HOUSES } from './posts.js';
import { PLAYER } from './units.js';

const FAN = [0, .2, .4, .62, .85], WIDE = [...FAN, 1.1, 1.35];   // how far he turns aside to get past something; the last two only when he touches it, and slowly

/* `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers, news: what happened, for the view. */
export function createRoam(A, war, h, news) {
  const { w } = A, flat = k => k >= N && nav.kind[k - N] === WALK, room = o => Math.max(...h.size(o)); let at = -9, of = null, where = 0, sites = [], push = 0, seen = -9, panels = []; const ENDS = [];

  // ---------- towers and houses ----------
  /* What one of them has to offer: a top to stand on, windows, and the squares in front of its doors. */
  function site(o, s) {
    const l = w.objs.filter(p => p === o || (p.on && w.STACK[p.t] && h.root(p) === o)).sort((a, b) => w.footY(a) - w.footY(b)), top = l.find(p => w.STACK[p.t] && p.t !== 'roof' && p.t !== 'ruin' && !w.covered(p)), win = l.filter(p => h.windows(p).length);
    return { o, top, win, doors: h.doorsteps(l.at(-1), s).filter(k => nav.pace[k] > 0) };
  }
  const near = (m, s) => { let d = 9; for (const k of s.doors) if (nav.comp[k] === nav.comp[m.k]) d = Math.min(d, Math.hypot(cx(k) - m.x, cz(k) - m.z)); return d; };
  /* Those he could go into from here, the nearest first; or the one he is in. */
  function about(m) {
    const c = m.on || -nav.comp[m.k]; if (of === m && where === c && war.t < at) return sites; of = m; where = c; at = war.t + .25; if (m.on) { const p = w.get(m.on); return sites = p ? [site(h.root(p), m.s)] : []; }
    sites = []; for (const o of w.objs) { if (o.on || o.t === 'ruin' || !(w.STACK[o.t] || HOUSES[o.t]) || Math.hypot(o.x - m.x, o.z - m.z) > room(o) * 1.5 + 2) continue; const s = site(o, m.s); if (!s.top && !s.win.length && !s.doors.some(flat)) continue; s.d = near(m, s); if (s.d < PLAYER.door) sites.push(s); } return sites.sort((a, b) => a.d - b.d);
  }
  /* Towers and gates close enough to step over to from the top of this one, or from the wall walk beside it. */
  const beside = (o, y) => w.objs.filter(q => !q.on && q !== o && w.STACK[q.t] && q.t !== 'ruin' && Math.hypot(q.x - o.x, q.z - o.z) < room(o) + room(q) + 1 && Math.abs(w.footY(q) - w.footY(o)) < 3);
  /* Where he comes out if he walks on in direction x z: the way that turns him least, at least this straight on. */
  function onward(m, s, x, z, least) {
    const o = s.o, c = m.on ? 0 : nav.comp[m.k], ways = new Map(); let best = null, b = least; const take = (v, q) => { if (v > b) { b = v; best = q; } };
    for (const t of [s, ...beside(o).map(q => site(q, m.s))]) {
      for (const k of t.doors) { if (!flat(k) || nav.comp[k] === c) continue; const X = cx(k) - t.o.x, Z = cz(k) - t.o.z, d = Math.hypot(X, Z), q = ways.get(nav.comp[k]); if (!q || d < q.d) ways.set(nav.comp[k], { k, d, v: ((cx(k) - o.x) * x + (cz(k) - o.z) * z) / (Math.hypot(cx(k) - o.x, cz(k) - o.z) || 1) }); }
      if (t !== s && t.top && Math.abs(w.footY(t.top) - (m.on ? w.footY(w.get(m.on)) : w.footY(s.top || t.top))) < 4) take(((t.o.x - o.x) * x + (t.o.z - o.z) * z) / Math.hypot(t.o.x - o.x, t.o.z - o.z) - .12, { top: t.top });
    }
    for (const q of ways.values()) take(q.v, { k: q.k }); return best;
  }
  /* The ways up and down from here: { up, down }, each { text, and where it takes him } or null. inside: may he go to a window? */
  function doors(m, inside) {
    const no = { up: null, down: null }; if (m.hop || m.up || m.air || m.fall > 0 || m.inside > war.t || (!m.on && m.k < 0)) return no; const s = about(m)[0]; if (!s) return no;
    const nearest = ok => { let k = -1, d = 1e9; for (const q of s.doors) if (ok(q)) { const e = Math.hypot(cx(q) - m.x, cz(q) - m.z); if (e < d) { d = e; k = q; } } return k; }, low = nearest(k => k < N), wall = nearest(flat), high = !m.on && flat(m.k), house = HOUSES[s.o.t];
    const top = s.top && s.top.id !== m.on ? { top: s.top, text: s.o.t === 'gate' ? 'Up on the gate' : s.o.t === 'keep' ? 'Up on the keep' : 'Up the tower' } : null;
    if (m.on) return { up: !m.post ? null : top || (wall >= 0 && low >= 0 ? { k: wall, text: 'To the wall' } : null), down: low >= 0 ? { k: low, text: house ? 'Out' : 'Down' } : wall >= 0 ? { k: wall, text: 'To the wall' } : null };
    const down = high && low >= 0 ? { k: low, text: 'Down' } : null; if (top) return { up: top, down }; if (!high && wall >= 0) return { up: { k: wall, text: 'Up to the wall' }, down }; if (!inside) return { up: null, down };
    const p = s.win.filter(p => h.windows(p).some(q => !A.men.some(o => !o.dead && o.on === p.id && o.post && Math.hypot(o.x - q.x, o.z - q.z) < .3))).sort((a, b) => Math.abs(w.footY(a) - m.y) - Math.abs(w.footY(b) - m.y))[0]; return { up: p ? { win: p, text: house ? 'Into the house' : 'To a window' } : null, down };
  }
  /* Takes him there. */
  function go(m, q) {
    if (!q) return false; const y = m.y; if (q.win) { if (!h.sit(m, q.win, m)) return false; }
    else if (q.top) { const p = q.top; m.on = p.id; m.k = -1; m.dy = p.t === 'battle' ? .12 : w.partH(p); m.y = w.footY(p) + m.dy; [m.x, m.z] = within(p, m.x, m.z); }
    else { m.on = 0; m.k = q.k; m.x = cx(q.k); m.z = cz(q.k); m.y = yAt(q.k, m.x, m.z); }
    if (!q.win) m.post = null; m.deep = false; m.home = m.foe = m.shot = m.f = null; m.back = -1; m.fall = m.v = 0; m.top = undefined; m.hx = m.x; m.hz = m.z; m.inside = war.t + PLAYER.stairs[0] + Math.abs(m.y - y) * PLAYER.stairs[1]; at = -9; push = 0; news.push('stairs'); return true;
  }

  // ---------- on foot ----------
  /* The nearest place on top of p where he can stand: a round top, or a square one turned as the tower is. Third: how far x z was outside. */
  function within(p, x, z) {
    const [a, b] = h.size(p).map(v => v - .45); let c = p; while (c && !SIZE[c.c || c.t]) c = w.get(c.on); let X = x - p.x, Z = z - p.z; if (!c || (c.c || c.t) === 'round') { const d = Math.hypot(X, Z), l = Math.min(a, b), k = d > l ? l / d : 1; return [p.x + X * k, p.z + Z * k, Math.max(0, d - l)]; }
    const t = (c.r || 0) * w.TURN, C = Math.cos(t), S = Math.sin(t), u = X * C - Z * S, v = X * S + Z * C, U = Math.max(-a, Math.min(a, u)), V = Math.max(-b, Math.min(b, v)); return [p.x + U * C + V * S, p.z - U * S + V * C, Math.hypot(u - U, v - V)];
  }
  /* A panel closes each end of a covered gallery, out over the edge of the wall, except where the next one begins: he walks round it on the wall side. */
  const zone = (q, x, z) => Math.abs((x - q.x) * q.c - (z - q.z) * q.s) < .3 && (x - q.x) * q.s + (z - q.z) * q.c > q.v;
  function ends(m) {
    if (!(m.k >= N && nav.cover[m.k - N] & 1)) return ENDS; if (war.t < seen) return panels; seen = war.t + .4; panels = []; const l = w.objs.filter(o => o.t === 'gallery' && Math.abs(o.x - m.x) + Math.abs(o.z - m.z) < o.l + 4);
    for (const o of l) { const p = w.get(o.on), c = Math.cos(o.r * w.TURN), s = Math.sin(o.r * w.TURN); if (p) for (const e of [-.5, .5]) { const x = o.x + e * o.l * c, z = o.z - e * o.l * s; if (!l.some(q => q !== o && q.on === o.on && Math.hypot(q.x - x, q.z - z) < q.l / 2 + .3)) panels.push({ x, z, c, s, v: wallOf(p).half - .1 }); } } return panels;
  }
  const free = (m, x, z) => !ends(m).some(q => !zone(q, m.x, m.z) && (zone(q, x, z) || zone(q, (x + m.x) / 2, (z + m.z) / 2)));
  /* How far he has to turn aside to keep going: 0 if the way is open, NaN if it is blocked. He keeps to the side he turned to last. */
  function bend(m, x, z) { for (const l of [.8, .35]) for (const f of l < .5 ? WIDE : FAN) for (const e of f ? [m.bend < 0 ? -f : f, m.bend < 0 ? f : -f] : [0]) { const c = Math.cos(e), s = Math.sin(e); const X = m.x + (x * c - z * s) * l, Z = m.z + (x * s + z * c) * l; if (sees(m.k, m.x, m.z, X, Z) && free(m, X, Z)) return e; } return NaN; }
  /* One step in direction x z. */
  function walk(m, dt, x, z, pace, firm /* he stays where he is when he comes to a tower */) {
    if (m.k < 0) return; m.go = true; m.f = null; m.ax = m.x + x * 2; m.az = m.z + z * 2; m.v += (A.SPEED * pace * war.heroes.pace(m) * m.sp * nav.pace[m.k] - m.v) * Math.min(1, dt * 9); const X = m.x, Z = m.z, e = bend(m, x, z); let s = m.v * dt;
    if (e === e) { m.bend = (m.bend || 0) + (e - (m.bend || 0)) * Math.min(1, dt * 12); for (const b of [m.bend, e]) { const c = Math.cos(b), q = Math.sin(b), u = x * c - z * q, v = x * q + z * c; if (free(m, m.x + u * .1, m.z + v * .1) && A.shift(m, u * s * c, v * s * c)) break; } } else { const k = step(m.k, m.x + x * s, m.z + z * s); if (k >= 0 && free(m, m.x + x * s, m.z + z * s)) { m.k = k; m.x += x * s; m.z += z * s; } }
    const on = (m.x - X) * x + (m.z - Z) * z; s = Math.hypot(m.x - X, m.z - Z); m.ph += s * 7.5; m.amp += (Math.min(1, s / dt / .7) - m.amp) * Math.min(1, dt * 8); if (on > m.v * dt * .35) { push = 0; return; } m.v *= .6;
    if (!firm && flat(m.k) && (push += dt) > PLAYER.push[0]) { push = -.3; const t = about(m).find(t => { const X = t.o.x - m.x, Z = t.o.z - m.z; return (X * x + Z * z) / (Math.hypot(X, Z) || 1) > .3; }); if (t) go(m, onward(m, t, x, z, -.7) || (t.top && { top: t.top })); }
  }
  /* The same on top of tower p. */
  function roof(m, p, dt, x, z, pace, firm) {
    const s = A.SPEED * pace * war.heroes.pace(m) * m.sp * .9 * dt, X = m.x, Z = m.z, [a, b, over] = within(p, m.x + x * s, m.z + z * s); m.x = a; m.z = b; const d = Math.hypot(a - X, b - Z); m.ph += d * 7.5; m.amp = d > s * .2 ? .8 : 0;
    if (over < s * .5 || (a - X) * x + (b - Z) * z > s * .6) { push = 0; return; } if (!firm && (push += dt) > PLAYER.push[1]) { push = -.3; const t = about(m)[0]; if (t) go(m, onward(m, t, x, z, .6)); }
  }
  return { walk, roof, doors, go, clear(m) { push = 0; at = seen = -9; m.inside = m.bend = 0; } };
}
