// Castle sandbox: what galleries, corner turrets and sloped feet do in a battle. Men in a gallery are hard to hit and drop stones on whoever is below;
// attackers tear it down with hooks before they can raise a ladder there, and when it burns its men get out.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (GALLERY, TURRETS, FOOTING).
import { RAMS, TOWER, GALLERY, TURRETS } from './units.js';
import { N, nav, WALK, cx, cz, field, under } from './paths.js';
import { mats, capture, put, blob, reseed, wallOf, M } from './parts.js';
import { HANG, TURRET, galleryOf, talusOf } from './works.js';

const R = (a, b) => a + (b - a) * Math.random(), NONE = {}, FALL = 15;

export function createRampart(A, war, h) {
  const { w } = A; let list = null, places = null, stones = [], mesh = null, slow = 0, look = 0; const told = {}, rest = new Map() /* gallery id -> when its next stone is ready */;
  const say = (key, text) => { if (!told[key]) { told[key] = 1; h.tell(text); } };
  /* Every gallery. o: the part, k: its wall, x z: the middle of the wall there, nx nz: outwards, dx dz: along it, half: half its length, face: from the middle to the face of the wall, back: to the inner edge of the walkway, top: its floor, foot: a sloped foot is under it */
  function all() {
    if (list) return list; list = []; for (const o of w.objs) if (o.t === 'gallery') { const k = w.get(o.on); if (k?.t !== 'wall') continue; const S = wallOf(k), a = o.r * w.TURN, nx = Math.sin(a), nz = Math.cos(a); list.push({ o, k, x: o.x, z: o.z, nx, nz, dx: nz, dz: -nx, half: o.l / 2, face: S.half, out: galleryOf(S).hi, back: S.walk[0], top: w.footY(o) + S.top, foot: w.objs.some(q => q.t === 'talus' && q.on === o.on && Math.hypot(q.x - o.x, q.z - o.z) < (q.l + o.l) / 2 - .4) }); } return list;
  }
  const along = (g, m) => (m.x - g.x) * g.dx + (m.z - g.z) * g.dz, across = (g, m) => (m.x - g.x) * g.nx + (m.z - g.z) * g.nz;
  const inIt = m => m.k >= N && nav.cover[m.k - N] === 1 && !m.hop, which = m => all().find(g => Math.abs(m.y - g.top) < 1 && Math.abs(along(g, m)) < g.half + .35 && across(g, m) > g.back - .3 && across(g, m) < g.out + .3);
  /* Good places for archers: in the galleries and the turrets. */
  function spots() {
    if (places) return places; places = []; for (const g of all()) { const n = Math.max(1, Math.round(g.half * 2 / 1.1)); for (let i = 0; i < n; i++) { const u = -g.half + (i + .5) * g.half * 2 / n, v = g.face + .4; places.push({ x: g.x + g.dx * u + g.nx * v, y: g.top, z: g.z + g.dz * u + g.nz * v, a: Math.atan2(g.nx, g.nz), part: g.o }); } }
    for (const o of w.objs) if (o.t === 'turret') { const k = w.get(o.on); if (k?.t !== 'wall') continue; const a = o.r * w.TURN, c = Math.cos(a), s = Math.sin(a), y = w.footY(o) + wallOf(k).top; for (const [x, z] of TURRET.places) places.push({ x: o.x + x * c + z * s, y, z: o.z - x * s + z * c, a, part: o }); } return places;
  }
  /* The share of the arrows that do not get through to him. dx dz: which way they fly, if that is known: a gallery is open at the back, so it does not help against arrows from inside the castle. */
  const open = (m, dx, dz) => { const g = dx !== undefined && which(m); return !!g && dx * g.nx + dz * g.nz > .2 * Math.hypot(dx, dz); };
  const shelter = (m, dx, dz) => m.k >= N && !m.hop ? nav.cover[m.k - N] === 1 ? open(m, dx, dz) ? 0 : GALLERY.cover : nav.cover[m.k - N] === 2 ? TURRETS.cover : 0 : 0;
  const lit = o => w.aflame(o.id);

  // ---------- pulled down ----------
  /* The pieces of gallery in the way of a ladder or a tower at this place, which is r wide to each side. */
  const above = (p, r = .6) => !(p.nx * Math.sin(w.dragAng(p.o)) + p.nz * Math.cos(w.dragAng(p.o)) > 0) ? [] : all().filter(g => g.k === p.o && w.get(g.o.id) && Math.abs((p.px - g.x) * g.dx + (p.pz - g.z) * g.dz) < g.half + r - .05);
  function rip(p, r, s) { const l = above(p, r); for (const g of l) w.smash(g.o); if (l.length && s !== undefined) say('rip' + s, `${A.SIDES[s]} tears a gallery down with hooks.`); return l.length; }

  // ---------- stones ----------
  const weight = m => (m.e?.kind === 1 ? 1 - RAMS.roof : m.e?.kind === 7 ? 1 - TOWER.cover : m.e?.kind === 8 ? .5 : 1);
  function aim(g, foes) {
    const far = g.foot ? GALLERY.far : GALLERY.reach, c = []; for (const q of foes) { if (q.dead || q.up || q.on || q.y > g.top - 1.3 || q.y < g.top - 9) continue; const u = Math.abs(along(g, q)), v = across(g, q) - g.face; if (u < g.half + .5 && v > -.1 && v < far) c.push(q); }
    if (!c.length) return null; let best = null, bs = -1; for (const q of c.slice(0, 14)) { let v = R(0, .8) + (q.hop ? 2 : 0) + (q.e?.kind === 0 ? 2 : 0) + (q.big ? 1 : 0); for (const o of c) if (o !== q && Math.hypot(o.x - q.x, o.z - q.z) < GALLERY.r) v += .5; v *= weight(q); if (v > bs) { bs = v; best = q; } } return best;
  }
  function drop(g, q, men) {
    const u = Math.max(-g.half + .2, Math.min(g.half - .2, along(g, q))), x = g.x + g.dx * u + g.nx * (g.out - .25), z = g.z + g.dz * u + g.nz * (g.out - .25), T = Math.sqrt(2 * Math.max(.5, g.top - q.y - .4) / FALL); stones.push({ x, y: g.top - .1, z, vx: (q.x - x) / T, vz: (q.z - z) / T, vy: 0, T, s: men[0].s, by: men[0], q, r: R(0, 6), slope: g.foot });
    const m = men.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a); m.lunge = 1; war.last = war.t; say('stone', `${A.SIDES[m.s]}'s men drop stones from the gallery.`);
  }
  /* A stone that somebody throws down by hand, from x y z at man `to`. tell(hits, fallen): what it did. */
  function hurl({ x, y, z, to, s, tell, by }) { const T = Math.sqrt(2 * Math.max(.5, y - to.y - .4) / FALL), l = to.go && !to.hop ? to.v * T * .85 : 0; stones.push({ x, y, z, vx: (to.x + Math.sin(to.a) * l - x) / T, vz: (to.z + Math.cos(to.a) * l - z) / T, vy: 0, T, s, by, q: to, r: R(0, 6), tell }); war.last = war.t; }
  function land(a) {
    const q0 = a.q, k = under(a.x, a.z, a.y), y = k >= 0 ? nav.y[k] : a.y; w.fx().burst(a.x, Math.min(a.y, y + .3), a.z, [.12, .1, .12, 0], 'stone', 3, [0, 0], .6); w.fx().dust(a.x, a.y, a.z, .25, 2); const foes = [...h.live[1 - a.s]], r = GALLERY.r * (a.slope ? 1.4 : 1); let hits = 0, down = 0;
    for (const q of foes) { if (q.dead || q.up || q.on || Math.abs(q.y - a.y) > 1.4) continue; const dx = q.x - a.x, dz = q.z - a.z, d = Math.max(0, Math.hypot(dx, dz) - q.big); if (d > r) continue; q.was = q.e; h.harm(q, R(...GALLERY.hurt) * (q === q0 && d < .6 ? 1 : .5) * weight(q), dx, dz, !!a.tell, 'stone', a.by); hits++; if (q.dead) down++; } a.tell?.(hits, down);
  }

  // ---------- each step ----------
  function tick(dt) {
    for (let i = stones.length - 1; i >= 0; i--) { const a = stones[i]; a.T -= dt; a.x += a.vx * dt; a.z += a.vz * dt; a.y += a.vy * dt - .5 * FALL * dt * dt; a.vy -= FALL * dt; if (a.T <= 0) { stones.splice(i, 1); land(a); } }
    if ((slow += dt) < .25) return; slow = 0; if (!all().length) return; const by = new Map(); for (const s of [0, 1]) for (const m of h.live[s]) if (inIt(m) && !m.up) { const g = which(m); if (!g) continue; const l = by.get(g); l ? l[s].push(m) : by.set(g, s ? [[], [m]] : [[m], []]); }
    for (const [g, both] of by) for (const s of [0, 1]) { const men = both[s].filter(m => across(g, m) > 0) /* only the front row reaches the edge */; if (!men.length || both[1 - s].length || war.t < (rest.get(g.o.id) || 0)) continue; const q = aim(g, h.live[1 - s]); if (!q) { rest.set(g.o.id, war.t + .4); continue; } rest.set(g.o.id, war.t + GALLERY.every / Math.min(GALLERY.most, men.length) * R(.85, 1.15)); drop(g, q, men); }
    if (war.t - look > 1) { look = war.t; for (const [g, both] of by) if (lit(g.o)) leave(g, [...both[0], ...both[1]]); }
  }
  /* It burns: along the wall, away from the fire. */
  function leave(g, men) {
    men = men.filter(m => !m.ord && !m.hop && !m.up && !(m.task?.post && m.task.from === g.o.id)); if (!men.length) return; const hot = all().filter(q => lit(q.o)); let l = []; for (let k = N; k < 2 * N; k++) { const q = k - N; if (!(nav.pace[k] > 0) || nav.kind[q] !== WALK || Math.abs(nav.y[k] - g.top) > 2.5) continue; const x = cx(k), z = cz(k); if (Math.hypot(x - g.x, z - g.z) > 14 || hot.some(o => Math.hypot(o.x - x, o.z - z) < o.half + 2.2)) continue; l.push(k); }
    { const free = l.filter(k => nav.cover[k - N] !== 1); if (free.length) l = free; } /* under another roof only if there is no open piece of wall */ if (!l.length) return; const f = field(l, 30); for (const m of men) { if (!(f.dist[m.k] < 30)) continue; let k = m.k; while (f.next[k] >= 0) k = f.next[k]; m.task = { post: 1, k, s: { x: cx(k), y: nav.y[k], z: cz(k) }, f, t: war.t, from: g.o.id }; m.rank = null; m.hold = 0; } say('fire', 'A gallery burns. Its men get out.');
  }
  function draw() {
    if (!stones.length && !mesh) return; if (!mesh) { reseed(83); mesh = A.mesh(capture(() => put('paint', blob(.2, 1), 0, 0, 0, { c: 0xa9a296 })).paint, mats.paint, 60); } const l = stones.slice(0, 60); l.forEach((a, i) => mesh.setMatrixAt(i, M(a.x, a.y, a.z, a.r + a.T * 7, a.r))); mesh.count = l.length; mesh.instanceMatrix.needsUpdate = true;
  }
  const mapped = () => { list = places = null; }, clear = () => { stones = []; list = places = null; rest.clear(); look = slow = 0; for (const k in told) delete told[k]; };
  return { hurl, spots, roof: which, shelter, above, rip, tick, draw, mapped, clear, lit, get stones() { return stones; }, get galleries() { return all(); } };
}
