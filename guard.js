// Castle sandbox: what the castle's own men do when nobody gives them an order. Archers who see nobody to shoot at look for a better
// place (a wall walk, a tower, a window), men who are cut off run to the others, and men on the far side, where no enemy comes, go in.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers.
import { MEN, GUARD } from './units.js';
import { N, W, D, nav, WALK, HUT, GATE, cx, cz, field, nearest, under, inGate, follows, bar } from './paths.js';
import { HX, HZ, SIZE, wallOf } from './parts.js';
import { WORTH } from './ride.js';

const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), EYES = 9;

export function createGuard(A, war, h) {
  const { w } = A; let odd = false, spots = null, turn = 0, foes = [], nextSpots = 0, nextPosts = 0, nextLook = 0, nextIn = 0, nextWard = 0, slice = 0, run = null /* the way to the others: { f, flat, at } */, groups = null /* where the others are: { l, at } */, told = -99, heart = null /* the middle of the castle: { x z, k, comp } */, left = false; const doors = new Map() /* part id -> squares it is entered from */, danger = new Float32Array(2 * N), outer = new Float32Array(2 * N) /* extra cost of open ground outside the walls */, lastAsk = new Map();
  /* A man has m.task: { post: 1, k: the square to go to, s: the place, f: the route, t } (in: on his way into the castle, he stops that far from the middle of it) or { flee: 1, t }. m.hold: he stays where he is until then,
     m.calm: he does not run again until then, m.rally: he stays with the others until then. */
  const mine = m => !m.e && !m.lurk && !m.ord && !m.haven && !war.keep.stays(m) && !m.out && !m.up && !m.hop && !m.dead && !(m.fall > 0);
  const doorsOf = id => { let l = doors.get(id); if (!l) { const p = w.get(id); doors.set(id, l = p ? h.doorsteps(p) : []); } return l; };

  // ---------- places for archers ----------
  /* Every place in the castle an archer could stand: x y z, k: the squares from which he gets there, on dy a: on a tower, win: at a window, v: how good it is now. */
  function survey() {
    spots = []; turn = 0; for (let k = 0; k < N; k++) outer[k] = nav.pace[k] > 0 && !h.within(k) ? 5 : 0; const mid = war.refuge(war.holder), c = mid ? nearest(mid.x, mid.z, mid.y ?? 0, 1, k => k < N && h.within(k)) : -1; heart = c < 0 ? null : { k: c, x: cx(c), z: cz(c), comp: nav.comp[c] }; const seen = new Set(); for (const o of w.objs) if (o.t === 'wall') { const S = wallOf(o), L = w.dragLen(o), X = (o.x2 - o.x) / L, Z = (o.z2 - o.z) / L, c = w.wallChunks(o); S.lanes.forEach((d, j) => { for (let u = .5 + (j & 1) * .55; u < L - .3; u += 1.1) { const x = o.x + X * u - Z * d, z = o.z + Z * u + X * d, y = (c.find(c => u <= c.u1 + .01) || c.at(-1)).y + S.top, k = under(x, z, y); if (k >= N && nav.kind[k - N] === WALK && !nav.high[k - N] && Math.abs(nav.y[k] - y) < .3 && !spots.some(p => Math.hypot(p.x - x, p.z - z) < .6 && Math.abs(p.y - y) < 1)) spots.push({ x, y, z, k: [k], v: 0 }); } }); }
    for (const p of war.rampart.spots()) { const k = under(p.x, p.z, p.y); if (k >= N && Math.abs(nav.y[k] - p.y) < .3 && !spots.some(q => Math.hypot(q.x - p.x, q.z - p.z) < .5 && Math.abs(q.y - p.y) < 1)) spots.push({ x: p.x, y: p.y, z: p.z, a: p.a, k: [k], v: 0, part: p.part }); }
    for (const p of spots) if (!p.part && nav.cover[p.k[0] - N] === 1) { const g = war.rampart.roof(p); if (g) { p.part = g.o; p.back = 1; } } /* the inner row under a gallery */
    for (let g = 0; g < N; g++) { const k = g + N, kd = nav.kind[g]; if (!(nav.pace[k] > 0) || kd !== HUT || nav.cover[g] === 3 /* beds */ || !h.within(k)) continue; const key = Math.floor(cx(k) / 1.1) + ' ' + Math.floor(cz(k) / 1.1) + ' ' + Math.round(nav.y[k]); if (seen.has(key)) continue; seen.add(key); spots.push({ x: cx(k), y: nav.y[k], z: cz(k), k: [k], v: 0 }); }
    for (const p of w.objs) {
      const win = w.posts(p).filter(q => !q.no), top = w.STACK[p.t] && !w.covered(p) && p.t !== 'roof' && p.t !== 'ruin'; if (!win.length && !top) continue; const all = [...doorsOf(p.id), ...(top ? beside(p).flatMap(q => doorsOf(q.id).filter(k => k >= N && nav.kind[k - N] === WALK)) : [])].filter(k => h.within(k) || (k >= N && nav.kind[k - N] === WALK)); if (!all.length) continue;
      const by = new Map(); for (const k of all) { const c = nav.comp[k], b = by.get(c); if (b === undefined || Math.hypot(cx(k) - p.x, cz(k) - p.z) < Math.hypot(cx(b) - p.x, cz(b) - p.z)) by.set(c, k); } const k = [...by.values()], y = w.footY(p);
      for (const q of win) spots.push({ x: q.x, y: q.y, z: q.z, a: q.a, k, on: p.id, dy: q.dy, win: 1, post: q, v: 0 });
      if (top) { const eng = A.eng.list.filter(e => e.on === p.id), R = h.room(p) - .6, dy = p.t === 'battle' ? .12 : w.partH(p), ring = []; for (let r = R, j = 0; r > .5 && j < 3; r -= .8, j++) { const n = Math.max(3, Math.floor(r * 6.283 / .8)); for (let i = 0; i < n; i++) { const a = (i + j * .5) * 6.283 / n, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (eng.some(e => Math.hypot(e.x - x, e.z - z) < 1)) continue; const q = { x, y: y + dy, z, a, k, on: p.id, dy, v: 0, in: j }; if (j || i % 2) { const b = ring.reduce((b, o) => !b || Math.hypot(o.x - x, o.z - z) < Math.hypot(b.x - x, b.z - z) ? o : b, null); if (b) { q.as = b; b.kin.push(q); } } if (!q.as) { q.kin = []; ring.push(q); } spots.push(q); } } }
    }
  }
  /* Towers and gates right next to this one: from the top of one you step over to the other. */
  const wide = o => { const c = SIZE[o.c || o.t] || (w.BOX[o.t] ? [w.BOX[o.t][0], w.BOX[o.t][2]] : [2, 2]); return Math.max(...c); }, root = o => { while (o.on && w.get(o.on)) o = w.get(o.on); return o; };
  function beside(p) { const a = root(p), y = w.footY(p), l = []; for (const q of w.objs) { if (q === p || !w.STACK[q.t] || w.covered(q)) continue; const b = root(q); if (b !== a && Math.hypot(a.x - b.x, a.z - b.z) < wide(a) + wide(b) + 1 && Math.abs(w.footY(q) - y) < 3.5) l.push(q); } return l; }
  /* Places over or beside a gate that is under attack are worth more. */
  let hot = [], near2 = 4.6; const key = p => hot.some(d => Math.hypot(d.x - p.x, d.z - p.z) < near2);
  /* How many of the enemies in `foes` could be shot from here, 0 to 1. Those who will soon be in range count half. */
  function rate(p, range) { let n = 0; for (const q of h.live[1 - war.holder]) if (Math.abs(q.x - p.x) < 4 && Math.abs(q.z - p.z) < 4 && Math.abs(q.y - p.y) < (p.win ? 2 : 1.6) && !q.up) return 0; /* too close to them */ for (const q of foes) { if (q.dead || q.up || q.deep) continue; const d = apart(p, q), r = range + Math.max(-4, Math.min(7, (p.y - q.y) * .9)); if (d > r + 7 || d < 1.2) continue; if (h.clear(p, q, Math.max(.3, d / 17)) || h.clear(p, q, Math.max(.8, d / 9))) n += d < r ? 1 : .5; } return Math.min(1, n / 4); }
  /* Some of those who are closest, and some from everywhere: those right below a gate cannot be seen from anywhere, and would make every place look useless. */
  function sample(s) { const l = h.live[1 - s], n = Math.min(l.length, EYES * 3), o = Math.random() * l.length | 0, c = []; for (let i = 0; i < n; i++) { const q = l[(o + i * Math.max(1, l.length / n | 0)) % l.length]; if (!q.up && !q.deep) c.push(q); } const near = h.route(1 - s)?.dist, rest = c.slice(0, EYES - 4); c.sort((a, b) => (near && a.k >= 0 ? near[a.k] : 99) - (near && b.k >= 0 ? near[b.k] : 99)); foes = [...new Set([...c.slice(0, 4), ...rest, ...c])].slice(0, EYES); const soon = war.ranks.lanes; if (soon.length && !h.broken()) { foes.length = Math.min(foes.length, war.t < 15 ? 2 : 5); while (foes.length < EYES) foes.push(soon[Math.random() * soon.length | 0]); } /* and those who will come past the gate */ }
  const bow = m => MEN[m.t].shot && !MEN[m.t].aid;
  /* Goes round all the places, a few at a time. */
  function scan(s) { sample(s); const l = h.live[s].filter(m => bow(m) && !m.e); if (!l.length || !spots.length) return; const range = l[Math.random() * l.length | 0]; const r = MEN[range.t].shot.range; for (let i = 0, n = Math.min(GUARD.scan, spots.length); i < n; i++) { const p = spots[turn++ % spots.length]; if (p.as) continue; p.v = p.v * .6 + rate(p, r) * .4; if (p.kin) for (const q of p.kin) q.v = p.v * (q.in ? .9 : 1); } }
  /* On every quiet tower and stretch of wall one or two stay as lookouts, those who can see somebody first. None in an all-out fight. */
  function lookouts(s) {
    const stay = new Set(), by = new Map(), most = GUARD.watch[war.plans[s]]; if (!most || war.bell > war.t) return stay; for (const m of h.live[s]) if (bow(m) && !m.task && !m.up && !m.e && (m.on || m.k >= N)) { const key = m.on || Math.round(m.x / 7) + ' ' + Math.round(m.z / 7), l = by.get(key); l ? l.push(m) : by.set(key, [m]); }
    for (const l of by.values()) { l.sort((a, b) => !!a.blind - !!b.blind || a.side - b.side); for (const m of l.slice(0, l.length < 6 ? Math.min(1, most) : most)) stay.add(m); } return stay;
  }
  function send(s) {
    const now = war.t, can = m => bow(m) && mine(m) && (!m.task || m.task.in) && !m.foe && !m.deep && !MEN[m.t].charge && !m.low && now > m.hold, stay = lookouts(s), want = h.live[s].filter(m => can(m) && m.blind && now - m.blind > (m.k >= 0 && m.k < N && !war.stay || war.bell > war.t ? 1 : GUARD.dry) && !stay.has(m)); left = false;
    hot = nav.doors.filter(d => !d.lift && (w.get(d.id)?.dr > 0 || h.live[1 - s].some(q => Math.hypot(q.x - d.ox, q.z - d.oz) < 12))).concat(w.objs.filter(o => o.t === 'gate' && o.br)); near2 = 4.6; if (war.ranks.keep) { hot = [{ ...war.ranks.keep, ox: war.ranks.keep.x, oz: war.ranks.keep.z }]; near2 = 10; } /* the last stand: over the heart of the castle */ const top = p => p.part && war.rampart.lit(p.part) ? -1 : p.v + (p.v > 0 && key(p) ? GUARD.key : 0) + (p.v > 0 && p.part ? GUARD.roof * (p.back ? .5 : 1) : 0);
    if (hot.length && want.length < 5 && spots.some(p => p.v > .3 && key(p))) { const l = h.live[s].filter(m => can(m) && !m.blind && !key(m)); for (let i = 0; i < 4 && l.length; i++) want.push(l.splice(Math.random() * l.length | 0, 1)[0]); } if (!want.length) return false; /* if nobody is idle, a few who have a worse place go over the gate */
    const good = spots.filter(p => top(p) > .12).sort((a, b) => top(b) - top(a)).slice(0, 240); if (!good.length) return false; const busy = A.men.filter(m => !m.dead && !(m.k >= 0 && m.k < N)), held = h.live[s].filter(m => m.task?.post && (now - m.task.t < 15 || apart(m, m.task.s) < 5) /* whoever is stuck in the crowd keeps no place for long */).map(m => m.task.s);
    const free = good.filter(p => !held.some(q => apart(p, q) < .7 && Math.abs(p.y - q.y) < 1) && !busy.some(m => Math.abs(m.x - p.x) < .6 && Math.abs(m.z - p.z) < .6 && Math.abs(m.y - p.y) < 1)); if (!free.length) return false;
    const at = new Map(); for (const p of free) for (const k of p.k) { const l = at.get(k); l ? l.push(p) : at.set(k, [p]); } const goals = [...at.keys()], roofs = free.some(p => p.part), first = goals.map(k => { const p = at.get(k)[0]; return (1 - Math.min(1, top(p))) * GUARD.pick + (p.on ? 3 : 0) + (roofs && !p.part && !key(p) ? GUARD.open : 0); }), from = m => m.on ? doorsOf(m.on) : [m.k];
    const far = m => Math.min(...hot.map(d => Math.hypot(d.x - m.x, d.z - m.z))); want.sort(free.some(p => p.v > .2 && key(p)) ? (a, b) => far(a) - far(b) : (a, b) => a.blind - b.blind); const go = want.slice(0, 32), most = GUARD.far + GUARD.pick + (roofs ? GUARD.open : 0), f = field(goals, most, outer, { side: s, door: 4, first, need: go.flatMap(from) }); let n = 0;
    for (const m of go) {
      let k = -1, d = most; for (const q of from(m)) if (f.dist[q] < d) { d = f.dist[q]; k = q; } if (k < 0) { m.hold = now + 4; continue; } while (f.next[k] >= 0) k = f.next[k]; const p = at.get(k)?.shift(); if (!p) { left = true; if (!m.task) m.hold = now + .25; continue; }
      const r = MEN[m.t].shot.range; if (top(p) < rate(m, r) + .15 || rate(p, r) < .1) { m.hold = now + 1.5; continue; } m.task = { post: 1, k, s: p, f, t: now }; for (const q of p.k) if (q !== k) { const l = at.get(q), i = l ? l.indexOf(p) : -1; if (i >= 0) l.splice(i, 1); } if (++n >= 20) break;
    } return true;
  }

  /* When a gate is about to break, a few fighters from the back of the half circle go up to protect the archers on it and beside it. */
  function wards(s) {
    if (!war.ranks.groups.some(g => g.arc) || !hot.length) return false; const now = war.t, by = new Map(); for (const p of spots) if (p.on && !p.win && key(p)) { const l = by.get(p.on); l ? l.push(p) : by.set(p.on, [p]); }
    for (const [id, l] of by) {
      const n = GUARD.ward - h.live[s].filter(m => !MEN[m.t].shot && !m.e && (m.on === id || m.up?.to === id || (m.task?.post && m.task.s.on === id))).length; if (n < 2) continue; const c = l[0], men = h.live[s].filter(m => mine(m) && !m.task && !m.foe && !m.on && !m.big && !m.low && !MEN[m.t].shot && !MEN[m.t].aid && !MEN[m.t].pike && !MEN[m.t].pavise && !MEN[m.t].hero && m.k >= 0 && m.k < N && h.within(m.k) && now > m.hold && (!m.rank || (m.rank.arc && m.rank.p.j > 1))).sort((a, b) => apart(a, c) - apart(b, c)).slice(0, n); if (!men.length) continue;
      const taken = h.live[s].filter(m => m.on === id), open = l.filter(p => !taken.some(m => Math.hypot(m.x - p.x, m.z - p.z) < .6)), f = field(c.k, 60, outer, { side: s, door: 4, need: men.map(m => m.k) }); let did = false; for (const m of men) { if (!(f.dist[m.k] < 60)) { m.hold = now + 5; continue; } let k = m.k; while (f.next[k] >= 0) k = f.next[k]; m.task = { post: 1, k, s: open.pop() || c, f, t: now }; m.ward2 = id; m.rank = null; m.stuck = 0; did = true; } if (did) return true;
    } return false;
  }
  /* Men on open ground that is shut off from the middle of the castle, farther from the enemy than that, with nobody to shoot at: there is nothing for them to do there. */
  function gather(s) {
    if (!heart || war.t < GUARD.stray) return false; const now = war.t, foe = h.live[1 - s], n = Math.min(foe.length, 24), some = []; for (let i = 0; i < n; i++) some.push(foe[i * foe.length / n | 0]); const mean = p => some.reduce((a, q) => a + apart(p, q), 0) / n, limit = mean(heart) + 4;
    const l = h.live[s].filter(m => mine(m) && !m.task && !m.foe && !m.low && !m.on && m.k >= 0 && m.k < N && now > m.calm && (nav.comp[m.k] !== heart.comp || !h.within(m.k)) && (!bow(m) || (m.blind && now - m.blind > GUARD.stray)) && mean(m) > limit && !home(m) && !foe.some(q => apart(q, m) < 8 && Math.abs(q.y - m.y) < 3)); if (!l.length) return false;
    const f = field(heart.k, 1e9, l.some(m => !h.within(m.k)) ? null : outer, { side: s, door: 4, need: l.map(m => m.k) }), r = 2 + Math.sqrt(l.length) * .6, near = foe.filter(q => q.k >= 0 && !q.e), safe = new Map(); for (const m of l) { let v = 9; if (!h.within(m.k)) { const key = Math.round(m.x / 4) + ' ' + Math.round(m.z / 4); v = safe.get(key); if (v === undefined) safe.set(key, v = spare(m, f, near)); } if (!(f.dist[m.k] < GUARD.far * 3) || v < GUARD.late) { m.calm = now + 10; continue; } m.task = { post: 1, in: r, k: heart.k, s: heart, f, t: now }; m.stuck = 0; } return true;
  }

  // ---------- cut off ----------
  const comps = m => m.on ? new Set(doorsOf(m.on).map(k => nav.comp[k])) : new Set([nav.comp[m.k]]), ground = m => m.on ? m.y - m.dy : m.y;
  /* Those of a list who are near and can get to him: [how many, what they are worth]. */
  function near(m, list, r, c) { let n = 0, v = 0; const y = ground(m); for (const q of list) { if (Math.abs(q.x - m.x) > r || Math.abs(q.z - m.z) > r || q.dead || apart(q, m) > r || Math.abs(ground(q) - y) > 3.4) continue; if (q.k >= 0 && !c.has(nav.comp[q.k])) continue; n++; v += WORTH[q.t]; } return [n, v]; }
  const outside = m => m.on ? !doorsOf(m.on).some(h.within) && !doorsOf(m.on).some(k => k >= N) : !h.within(m.k) && !(m.k >= N && nav.kind[m.k - N] === WALK);
  const home = m => war.fort && Math.hypot(m.x - war.fort.x, m.z - war.fort.z) < 9;
  /* Looks at a third of the men each time. */
  function check(s) {
    const own = h.live[s], list = h.live[1 - s], now = war.t, lost = []; slice = (slice + 1) % 3; own.forEach((m, i) => {
      if (i % 3 !== slice || !mine(m) || m.task?.flee || now < m.calm || m.big || m.hp <= 0 || (!m.on && m.k < 0) || home(m)) return; const c = comps(m), far = outside(m), [n, v] = near(m, list, far ? GUARD.see[1] : GUARD.see[0], c); if (n < (far ? 2 : 4)) return; const [f, u] = near(m, own, 7, c);
      if (f > GUARD.few[far ? 1 : 0] || v < u * GUARD.odds[far ? 1 : 0]) return; if (m.on && (list.some(q => q.on === m.on) || doorsOf(m.on).every(k => list.some(q => q.k >= 0 && Math.hypot(q.x - cx(k), q.z - cz(k)) < 2.2)))) return; /* too late to get out */ lost.push([m, f]);
    });
    if (lost.length) { way(s, lost); return true; } return false;
  }
  /* How much later than he the enemy could be on his way home (in steps, less than 0: earlier), at the worst point of it. */
  function spare(m, f, foe) { let k = -1, d = Infinity; for (const q of m.on ? doorsOf(m.on) : [m.k]) if (f.dist[q] < d) { d = f.dist[q]; k = q; } if (k < 0) return -Infinity; let least = Infinity, n = 0, l = m.on ? 4 : 0, x = cx(k), z = cz(k); for (let g = 0; k >= 0 && n < 400; n++, k = f.next[k]) { const X = cx(k), Z = cz(k); g += Math.hypot(X - x, Z - z); x = X; z = Z; if (n % 10) continue; for (const q of foe) { const e = Math.hypot(q.x - x, q.z - z) - (l + g / GUARD.haste); if (e < least) least = e; } if (h.within(k)) break; } return least; }
  const starts = l => [...new Set(l.flatMap(m => m.on ? doorsOf(m.on) : [m.k]))];
  /* Small groups outside the walls leave while the way home is still open. */
  function outposts(s) {
    const l = h.live[s].filter(m => mine(m) && !m.task && !m.big && !m.foe && war.t > m.calm && (m.on || m.k >= 0) && !home(m) && outside(m)); if (!l.length) return false; const foe = h.live[1 - s].filter(q => q.k >= 0 && !q.e); if (foe.length < 3 || !l.some(m => foe.some(q => apart(m, q) < 34))) return false; if (!groups || war.t - groups.at > 3) { groups = { l: crowds(s, new Set(l), GUARD.group), at: war.t }; if (run) run.at = -99; return true; } if (!groups.l.length) return false;
    if (!run || war.t - run.at > 2) { run = { f: route(s, groups.l, false, starts(l)), flat: null, at: war.t }; return true; }
    const seen = new Map(), lost = []; for (const m of l) { if (m.low) continue; const key = m.on || Math.round(m.x / 3) + ' ' + Math.round(m.z / 3); let v = seen.get(key); if (v === undefined) { const f = l.filter(q => apart(m, q) < 9), a = f.reduce((n, q) => n + WORTH[q.t], 0), b = foe.reduce((n, q) => n + (apart(m, q) < 50 ? WORTH[q.t] : 0), 0); v = f.length <= GUARD.few[1] && b > a * GUARD.odds[1] ? spare(m, run.f, foe) : Infinity; seen.set(key, v); } if (v < GUARD.late && v > -GUARD.lost) lost.push([m, 1]); else if (v <= -GUARD.lost) m.calm = war.t + 2; }
    if (lost.length) go(s, lost); return true;
  }
  /* Where enough of the others stand together and are not overrun themselves. */
  function crowds(s, not, least) {
    const own = h.live[s].filter(m => !not.has(m) && !m.task?.flee && !m.up && !m.hop && !m.out && !outside(m)), goals = new Set(), seen = new Set(); for (const m of own) { const key = Math.round(m.x / 5) + ' ' + Math.round(m.z / 5) + ' ' + Math.round(m.y / 3); if (seen.has(key)) continue; seen.add(key); let n = 0, v = 0, e = 0; for (const q of own) if (apart(m, q) < 7 && Math.abs(q.y - m.y) < 7) { n++; v += WORTH[q.t]; } if (n < least) continue; for (const q of h.live[1 - s]) if (apart(m, q) < 6 && Math.abs(q.y - m.y) < 2.5) e += WORTH[q.t]; if (e > v) continue; if (m.on) for (const k of doorsOf(m.on)) goals.add(k); else if (m.k >= 0) goals.add(m.k); } return [...goals];
  }
  /* The way there keeps clear of the enemy. */
  function route(s, goals, flat, need) {
    danger.fill(0); for (const q of h.live[1 - s]) if (q.k >= 0) { const g = q.k % N, i = g % W, j = g / W | 0; for (let b = Math.max(0, j - 5); b <= Math.min(D - 1, j + 5); b++) for (let a = Math.max(0, i - 5); a <= Math.min(W - 1, i + 5); a++) { const k = b * W + a; if (Math.abs(nav.y[k] - q.y) < 2) danger[k] += 3; if (nav.pace[k + N] && Math.abs(nav.y[k + N] - q.y) < 2) danger[k + N] += 3; } } for (let k = 0; k < 2 * N; k++) if (danger[k] > 12) danger[k] = 12;
    return field(goals, 1e9, danger, { side: s, door: 8, low: flat, need });
  }
  function way(s, lost) {
    const old = h.live[s].filter(m => m.task?.flee), not = new Set([...old, ...lost.map(l => l[0])]), least = Math.max(GUARD.group, ...lost.map(l => l[1] + 2)), goals = crowds(s, not, least); run = null; for (const m of old) if (!goals.length) stop(m); if (!goals.length) { for (const [m] of lost) m.calm = war.t + 4; return; }
    run = { f: route(s, goals, false, starts([...not, ...h.live[s].filter(m => mine(m) && outside(m))])), flat: null, at: war.t }; if ([...not].some(m => m.low)) { const l = goals.filter(k => k < N || nav.kind[k - N] <= GATE); run.flat = l.length ? route(s, l, true) : null; }
    go(s, lost.filter(([m]) => !m.on || !outside(m) || spare(m, run.f, h.live[1 - s]) > -GUARD.lost));
  }
  function go(s, lost) {
    let n = 0, out = 0; for (const [m] of lost) { const f = m.low ? run.flat : run.f, d = f ? m.on ? Math.min(...doorsOf(m.on).map(k => f.dist[k])) : f.dist[m.k] : Infinity; if (!(d < Infinity) || d < 4) { m.calm = war.t + 5; continue; } const far = outside(m); if (m.on && !h.out(m, f)) { m.calm = war.t + 3; continue; } m.task = { flee: 1, t: war.t, far }; m.foe = m.shot = m.join = null; m.job = null; m.stuck = 0; n++; if (far) out++; }
    if (n && war.t - told > 25) { told = war.t; h.tell(out ? `${A.SIDES[s]}'s men outside the walls run back to the castle.` : `Some of ${A.SIDES[s]}'s men are cut off and run to the others.`); }
  }
  /* Out of a burning house: a few steps away from it. */
  let fled = null; function away(m, p) {
    if (!fled || fled.id !== p.id || war.t - fled.t > 3) { const o = doorsOf(p.id)[0], near = field(o, 12), l = []; for (let k = 0; k < N; k++) if (near.dist[k] < 12 && Math.hypot(cx(k) - p.x, cz(k) - p.z) > 5.5) l.push(k); if (!l.length) return; l.sort((a, b) => near.dist[a] - near.dist[b]); fled = { id: p.id, t: war.t, k: l[0], f: field(l[0], 20) }; }
    m.task = { post: 1, k: fled.k, s: { x: cx(fled.k), y: nav.y[fled.k], z: cz(fled.k) }, f: fled.f, t: war.t };
  }
  const stop = m => { m.task = null; m.f = null; m.stuck = 0; m.calm = war.t + GUARD.calm; m.rally = war.t + GUARD.rally; m.hold = 0; };
  /* A shut gate in his way: 0 if there is none, else its number, minus if it stays shut because too many enemies are in front of it. */
  function gateFor(m, f) {
    for (let n = 0; n < nav.doors.length; n++) {
      const d = nav.doors[n], x = m.x - d.x, z = m.z - d.z; if (follows(n) || Math.abs(x) > 5 + d.long || Math.abs(z) > 5 + d.long || Math.abs(m.y - d.y) > 2) continue; const inn = inGate(d, m.x, m.z); let on = inn; for (let k = m.k, i = 0; !on && k >= 0 && i < 20; i++, k = f.next[k]) on = nav.key[bar(k)] === n + 1; if (!on) continue;
      if (!inn) { let a = 0, b = 0; for (const q of h.live[1 - m.s]) if (Math.hypot(q.x - d.ox, q.z - d.oz) < 4 && Math.abs(q.y - d.y) < 2 && q.k >= 0 && !h.within(q.k)) a += WORTH[q.t]; for (const q of h.live[m.s]) if (Math.hypot(q.x - d.ox, q.z - d.oz) < 6 && Math.abs(q.y - d.y) < 2) b += WORTH[q.t]; if (a > Math.max(1, b * .8)) return -n - 1; }
      lastAsk.set(d.id, war.t); return n + 1;
    } return 0;
  }

  // ---------- what one man does ----------
  /* Returns false if he has nothing of this kind to do. */
  function act(m, i, dt) {
    const t = m.task; if (t.bed) return war.annex.act(m, i, dt); if (t.post) {
      if (t.s.on && m.ward2 !== t.s.on && (A.ticks + i) % 16 === 0 && h.live[1 - m.s].some(q => q.on === t.s.on && !q.dead)) { m.task = null; m.hold = war.t + 2; return false; } /* the enemy is up there now */
      if (war.t - t.t > 60 || nav.pace[t.k] <= 0) { m.task = null; return false; } if (t.in && nav.comp[m.k] === heart?.comp && (Math.hypot(heart.x - m.x, heart.z - m.z) < t.in || m.stuck > 1)) { m.task = null; m.ha = m.a; h.stand(m, null, dt); return true; } const d = Math.hypot(cx(t.k) - m.x, cz(t.k) - m.z); if (d < .7 && Math.abs(nav.y[t.k] - m.y) < .8) { m.task = null; m.hold = war.t + 6; m.blind = 0; if (t.s.on) { m.k = t.k; return h.enter(m, t.s.on, t.s); } m.ha = m.a; h.stand(m, null, dt); return true; }
      if (!(t.f.dist[m.k] < Infinity) || t.f.next[m.k] < 0 || m.stuck > 5) { m.task = null; m.hold = war.t + 5; m.stuck = 0; return false; } const g = nav.doors.length ? gateFor(m, t.f) : 0; if (g < 0) { m.task = null; m.hold = m.calm = war.t + 4; return false; } nav.pass = g > 0 && w.get(nav.doors[g - 1].id)?.op ? g : 0; h.follow(m, t.f, dt, i); nav.pass = 0; return true;
    }
    const f = run && (m.low ? run.flat : run.f); if (!f || !(f.dist[m.k] < Infinity) || war.t - t.t > 60) { stop(m); return false; } if (f.dist[m.k] < 2.2) { stop(m); return false; }
    if ((A.ticks + i) % 8 === 0) h.look(m); const q = m.foe; if (q) { const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || .01; if (q.dead || q.up || (q.on && !q.post) || l > 4.5 || Math.abs(q.y - m.y) > 1.5) m.foe = null; else if (l < MEN[m.t].reach + q.big) { if (m.cool <= 0) h.strike(m, q, dx / l, dz / l); if (m.stuck > 1) { h.stand(m, Math.atan2(dx, dz), dt); return true; } } }
    const g = nav.doors.length ? gateFor(m, f) : 0; if (g < 0) { const d = nav.doors[-g - 1]; if (Math.hypot(d.ox - m.x, d.oz - m.z) < 2.6) { if (!h.melee(m, i, dt)) h.stand(m, Math.atan2(m.x - d.ox, m.z - d.oz), dt); return true; } }
    nav.pass = g > 0 && w.get(nav.doors[g - 1].id)?.op ? g : 0; h.follow(m, f, dt, i, GUARD.haste); nav.pass = 0; return true;
  }

  // ---------- each step, and the slow decisions ----------
  function tick() { for (const d of nav.doors) h.gate(d.id, 'guard', war.t - (lastAsk.get(d.id) ?? -9) < .5); }
  function think(now) {
    const s = war.holder; if (s < 0 || !h.live[s].length || !h.live[1 - s].length) return false;
    if (now >= nextLook) { nextLook = now + 260; if (war.t > 1 && ((odd = !odd) ? outposts(s) : check(s))) return true; if (run && war.t - run.at > 1.3 && h.live[s].some(m => m.task?.flee)) { way(s, []); return true; } }
    if (!spots) { survey(); return true; } if (now >= nextPosts) { nextPosts = now + 900; const did = send(s); if (left) nextPosts = now + 300; if (did) return true; } if (now >= nextWard) { nextWard = now + 1100; if (wards(s)) return true; } if (now >= nextIn) { nextIn = now + 1700; if (gather(s)) return true; } if (now >= nextSpots) { nextSpots = now + 170; scan(s); return true; } return false;
  }
  const clear = () => { spots = null; run = groups = null; doors.clear(); lastAsk.clear(); told = -99; nextSpots = nextPosts = nextLook = nextIn = nextWard = 0; hot = []; heart = null; for (const m of A.men) m.task = null; };
  /* The castle changed: other places, other ways. Whoever is on his way to a place goes on (a gate that opens for him is such a change as well). */
  const mapped = () => { spots = groups = null; doors.clear(); if (run) run.at = -99; };
  return { act, think, tick, away, clear, mapped, hurry: () => { nextPosts = 0; }, get spots() { return spots; }, get run() { return run; }, get heart() { return heart; } };
}
