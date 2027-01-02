// Castle sandbox: how the castle's men wait for the attack when nobody gives them orders. The fighters in the courtyard line up
// behind the gates the attackers are heading for, a few walk their rounds along the walls and a few stay with the banner.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers.
import { MEN, RANKS } from './units.js';
import { N, nav, cx, cz, field, nearest, under, bar, sees, GATE, WALK } from './paths.js';
import { WORTH } from './ride.js';

export function createRanks(A, war, h) {
  const { w } = A; let check = 0, tidy = 0, turn = 0, list = [] /* the gates with men behind them: { id, x z: just inside, ix iz: inwards, k, comp, n: how many of the attackers looked at go there } */, groups = [] /* { k, f: the way there, id, old } */, beat = null /* the round of the patrol: [{ k, f }] */, lanes = [] /* places in front of the gates the attackers will come past */, jobs = [], shares = null, due = 0, planned = false, stirred = 0, full0 = 0 /* what the fighters of a careful side were worth when the gate broke */, keep = null /* a careful side that is outnumbered falls back to here: { x z k } */;
  /* m.rank: { x z k: his place, a: the way he faces, g: his group } or { beat: 1, i: the point he walks to, wait } */
  const free = m => { const t = MEN[m.t]; return !m.e && !m.lurk && !m.ord && !m.out && !m.up && !m.hop && !m.on && !m.task && !m.raid && !m.axe && !m.haven && !m.dead && m.k >= 0 && m.k < N && !m.big && !m.low && !t.charge && !t.shot && !t.boom && t.aid !== 'mason' && h.within(m.k); };
  const strong = m => { const t = MEN[m.t]; return t.aid ? 0 : t.hp * (1 + t.block + t.arm[0]) + (t.brace ? 60 : 0) + (t.pavise ? 200 : 0); };
  /* Just inside a gate or back door. Between two yards of the castle, inside is the side nearer to the heart of it. */
  function inside(d) {
    const side = o => { for (let l = .5; l < 6.5; l += .5) { const x = d.x + d.nx * l * o, z = d.z + d.nz * l * o, k = under(x, z, d.y); if (k >= 0 && k < N && nav.pace[k] > 0 && h.within(k) && !bar(k)) return { x, z, k, ix: d.nx * o, iz: d.nz * o, comp: nav.comp[k] }; } return null; }, a = side(-1), b = side(1); if (!a || !b) return a || b;
    const c = war.refuge(war.holder), q = c && nearest(c.x, c.z, c.y ?? 0, 1, k => k < N && h.within(k)), home = q >= 0 ? nav.comp[q] : -1, far = p => p.comp === home ? -1 : Math.hypot(p.x - c.x, p.z - c.z); return !c || far(a) <= far(b) ? a : b;
  }
  /* Which gates the attackers' routes lead through, by number. */
  function watch(s) {
    const f = h.route(1 - s), l = h.live[1 - s], n = Math.min(l.length, 60), hits = new Map(), seen = []; if (!f) return hits;
    for (let i = 0; i < n; i++) { let k = l[i * l.length / n | 0].k, last = 0, first = true; const trail = []; for (let j = 0; k >= 0 && j < 900; j++, k = f.next[k]) { const d = bar(k); if (d && d !== last) { hits.set(d, (hits.get(d) || 0) + 1); last = d; if (first) { first = false; for (const b of [8, 15, 24]) if (j > b) seen.push({ x: cx(trail[j - b]), y: nav.y[trail[j - b]], z: cz(trail[j - b]), k: trail[j - b] }); } } trail.push(k); } }
    /* They are after men outside first: then every one of them counts for the gate he is closest to. */
    if (!hits.size) for (let i = 0; i < n; i++) { const q = l[i * l.length / n | 0]; let b = -1, e = 1e9; nav.doors.forEach((d, j) => { const o = Math.hypot(d.ox - q.x, d.oz - q.z); if (!d.lift && !d.small && o < e && inside(d)) { e = o; b = j; } }); if (b < 0) break; if (!hits.has(b + 1)) { const d = nav.doors[b], m = inside(d); for (const a of [3, 6, 10]) { const x = d.ox - m.ix * a, z = d.oz - m.iz * a, k = under(x, z, d.y) >= 0 ? under(x, z, d.y) : nearest(x, z, d.y, 1); if (k >= 0) seen.push({ x: cx(k), y: nav.y[k], z: cz(k), k }); } } hits.set(b + 1, (hits.get(b + 1) || 0) + 1); }
    if (seen.length) lanes = seen; return hits;
  }
  function plan(s, hits) {
    planned = true; stirred = 0; const doors = []; nav.doors.forEach((d, i) => { if (d.lift) return; const q = inside(d); if (q) doors.push({ ...q, id: d.id, n: hits.get(i + 1) || 0 }); }); if (doors.some(d => d.n) || !list.length) list = doors; if (!list.length) return;
    for (const m of h.live[s]) m.rank = null; groups = []; jobs = []; const all = h.live[s].filter(free), b = war.fort; if (b && !b.on) { const d = m => Math.hypot(m.x - b.x, m.z - b.z), near = all.filter(m => d(m) < 9).sort((u, v) => d(u) - d(v)); for (const m of near.slice(0, Math.max(3, Math.min(12, all.length * RANKS.home | 0)))) all.splice(all.indexOf(m), 1); }
    const yards = new Map(); for (const m of all) { const c = nav.comp[m.k], l = yards.get(c); l ? l.push(m) : yards.set(c, [m]); }
    const big = [...yards.values()].sort((u, v) => v.length - u.length)[0]; if (big && big.length >= 8) { const n = Math.min(RANKS.roam[2], Math.max(RANKS.roam[1], Math.round(big.length * RANKS.roam[0]))), l = big.filter(m => !MEN[m.t].aid && !MEN[m.t].pavise && !MEN[m.t].hero).sort((u, v) => MEN[v.t].pace - MEN[u.t].pace || u.side - v.side).slice(0, n); beat = null; jobs.push(() => rounds(nav.comp[big[0].k], l)); for (const m of l) big.splice(big.indexOf(m), 1); }
    for (const [c, l] of yards) {
      const own = list.filter(d => d.comp === c); if (!own.length || !l.length) continue; const sum = own.reduce((a, d) => a + d.n, 0), idle = sum ? own.filter(d => !d.n) : [], few = l.length >= 12 * own.length ? RANKS.few : 0; let left = l.length - idle.length * few;
      const want = own.map(d => sum ? d.n ? Math.round(left * d.n / sum) : few : Math.ceil(l.length / own.length)), pairs = l.flatMap(m => own.map((d, i) => [Math.hypot(m.x - d.x, m.z - d.z), m, i])).sort((u, v) => u[0] - v[0]), sets = own.map(() => []), got = new Set(); for (const [, m, i] of pairs) if (!got.has(m) && sets[i].length < want[i]) { got.add(m); sets[i].push(m); }
      const main = want.indexOf(Math.max(...want)); for (const m of l) if (!got.has(m)) sets[main].push(m); const skip = new Set(l); own.forEach((d, i) => { if (sets[i].length) jobs.push(() => form(d, sets[i], skip)); });
    }
  }
  /* Ranks across the way in: everybody as close as can be to where he stands already, the strongest rather in front. */
  function form(d, men, skip) {
    men = men.filter(m => !m.dead && free(m)); const n = men.length; if (!n) return; const deep = Math.sqrt(n * .084); let k = -1; for (let b = RANKS.gap + deep; b > 1.5 && k < 0; b -= 1.5) { const X = d.x + d.ix * b, Z = d.z + d.iz * b, q = nearest(X, Z, nav.y[d.k], 1, q => q < N && nav.comp[q] === d.comp && nav.pace[q] > .5 && nav.room[q] >= 1); if (q >= 0 && Math.hypot(cx(q) - X, cz(q) - Z) < 2.5) k = q; } if (k < 0) k = d.k;
    const f = field(k, 160), g = { k, f, id: d.id }, lanes = n >= RANKS.lanes ? 5 : 0, l = A.places(k, Math.ceil(n * 1.9) + 8, f, -d.ix, -d.iz, skip).filter(p => h.within(p.k) && !(lanes && p.a % lanes === 0) /* lanes for those who have to get past */ && (p.x - d.x) * d.ix + (p.z - d.z) * d.iz > RANKS.gap - .9).slice(0, n).sort((u, v) => v.b - u.b || u.a - v.a); groups.push(g);
    const a = Math.atan2(-d.ix, -d.iz), best = Math.max(1, ...men.map(strong)), b0 = l.length ? l.at(-1).b : 0, b1 = l.length ? l[0].b : 0, left = new Set(men); for (const p of l) { const row = b1 > b0 ? (p.b - b0) / (b1 - b0) * 2 - 1 : 0; let who = null, e = 1e9; for (const m of left) { const c = Math.hypot(m.x - p.x, m.z - p.z) - strong(m) / best * row * RANKS.pull; if (c < e) { e = c; who = m; } } if (!who) break; left.delete(who); who.rank = { x: p.x, z: p.z, k: p.k, a, g }; who.stuck = 0; }
  }
  /* A gate that is about to break, or is broken: everybody who can fight hand to hand stands in a half circle round the way out of it, pikes and shields in front.
     At the other gates only a few stay. */
  function arc(d) {
    const s = war.holder, few = new Map(), men = h.live[s].filter(m => { if (!free(m) || nav.comp[m.k] !== d.comp || (m.rank?.g?.arc && m.rank.g.id !== d.id) || m.rank?.g?.keep) return false; const g = m.rank?.g; if (!g || g.id === d.id) return !(war.fort && !war.fort.on && !m.rank && Math.hypot(m.x - war.fort.x, m.z - war.fort.z) < 9); const n = few.get(g) || 0; few.set(g, n + 1); return n >= RANKS.few; }); if (!men.length) return;
    const r0 = Math.min(RANKS.arc[2], RANKS.arc[1] + men.length * .011) /* few men stand close to the gate */, A0 = Math.atan2(d.ix, d.iz), y = nav.y[d.k], l = [], used = new Set(); for (const clear of [1, 0]) for (let r = r0, j = 0; l.length < men.length && r < 14; r += .78, j++) { const n = Math.floor(r * 2.9 / .66); for (let i = 0; i <= n; i++) { const a = A0 + (i - n / 2) * .66 / r, x = d.x + Math.sin(a) * r, z = d.z + Math.cos(a) * r, k = under(x, z, y); if (k < 0 || k >= N || nav.comp[k] !== d.comp || !(nav.pace[k] > .5) || !h.within(k) || used.has(k) || (clear && !sees(k, x, z, d.x, d.z))) continue; used.add(k); l.push({ x, z, k, a: a + Math.PI, j: clear ? j : j + 20, off: Math.abs(i - n / 2) / r }); } }
    if (!l.length) return; l.length = Math.min(l.length, men.length); let k = d.k; { const c = l.reduce((b, p) => Math.hypot(p.x - d.x - d.ix * 4.5, p.z - d.z - d.iz * 4.5) < Math.hypot(b.x - d.x - d.ix * 4.5, b.z - d.z - d.iz * 4.5) ? p : b); k = c.k; } groups = groups.filter(g => g.id !== d.id); const g = { k, f: field(k, 160), id: d.id, arc: 1 }; groups.push(g);
    const hard = m => strong(m) + (MEN[m.t].pike ? 160 : 0), best = Math.max(1, ...men.map(hard)), last = l.at(-1).j || 1, left = new Set(men); for (const m of men) m.rank = null; for (const p of l) { const row = 1 - p.j / last * 2; let who = null, e = 1e9; for (const m of left) { const c = Math.hypot(m.x - p.x, m.z - p.z) - hard(m) / best * row * RANKS.pull * 2; if (c < e) { e = c; who = m; } } if (!who) break; left.delete(who); take(who, p, g); } g.l = l;
  }
  /* Whoever stands farthest back steps into a gap in front of him. */
  function close(g) {
    const l = A.men.filter(m => !m.dead && m.rank?.g === g), at = new Set(l.map(m => m.rank.p)), J = m => m.rank?.p?.j ?? 99, back = [...h.live[war.holder].filter(m => !m.rank && !m.foe && free(m) && nav.comp[m.k] === nav.comp[g.k]), ...l.filter(m => !m.foe).sort((a, b) => J(b) - J(a))]; let n = 0; for (const p of g.l) { if (at.has(p) || n > 11) continue; let who = null, e = 1e9; for (const m of back) { if (J(m) <= p.j) break; const c = Math.hypot(m.x - p.x, m.z - p.z) - Math.min(8, J(m) - p.j) * 1.5; if (c < e) { e = c; who = m; } } if (!who) break; back.splice(back.indexOf(who), 1); take(who, p, g); n++; }
  }
  const take = (m, p, g) => { m.rank = { x: p.x, z: p.z, k: p.k, a: p.a, p, g, arc: 1, idle: 0, at: 0 }; m.stuck = 0; };
  /* In the half circle nobody runs after an enemy far from his own place. */
  const leash = (m, q) => { const r = m.rank; return !!r?.arc && Math.hypot(m.x - r.x, m.z - r.z) < 3.2 && Math.hypot(q.x - r.x, q.z - r.z) > RANKS.leash + MEN[m.t].reach && !!w.get(r.g.id)?.br; };
  /* Outnumbered inside the walls, they run into the keep and bar its door (keep.js); those who do not fit stand in front of it. Without a keep only a careful side runs back, to the heart of the castle. */
  function fallBack(s) {
    const inn = war.keep.call(s), c = inn || war.refuge(s), k = c ? nearest(c.x, c.z, c.y ?? 0, 1, k => k < N && h.within(k)) : -1; if (k < 0) return false; const d = list.find(d => d.arc) || list[0], X = d ? cx(k) - d.x : 0, Z = d ? cz(k) - d.z : 1, l = Math.hypot(X, Z) || 1; keep = { x: cx(k), z: cz(k), k };
    const men = h.live[s].filter(m => free(m) && nav.comp[m.k] === nav.comp[k]); for (const m of men) m.rank = null; groups = []; jobs = []; if (men.length) { form({ x: cx(k) - X / l * 3, z: cz(k) - Z / l * 3, k, ix: X / l, iz: Z / l, comp: nav.comp[k], id: 0 }, men, new Set(men)); for (const g of groups) g.keep = 1; } h.tell(`${A.SIDES[s]} ${inn ? 'falls back into the keep and bars the door' : 'is outnumbered and falls back to the heart of the castle'}.`); return true;
  }
  /* Are they in the court of the keep (or the middle of the castle) yet? As long as a wall with a shut gate lies in between, nobody gives up. */
  function reached(s) { const c = war.keep.now || war.refuge(s), k = c ? nearest(c.x, c.z, c.y ?? 0, 1, k => k < N && h.within(k)) : -1; return k < 0 || h.live[1 - s].some(m => m.k >= 0 && nav.comp[m.k] === nav.comp[k]); }
  const worth = l => l.reduce((a, m) => a + WORTH[m.t], 0);
  function outnumbered(s) { const plan = war.plans[s] ? 1 : 0, inn = h.live[1 - s].filter(m => (m.k >= 0 && (h.within(m.k) || (m.k >= N && nav.kind[m.k - N] === WALK))) || m.on), own = h.live[s].filter(m => !MEN[m.t].shot && !MEN[m.t].aid && !m.e); if (inn.length > 5 && worth(inn) > worth(own) * RANKS.back[plan]) return true;
    const W = worth(own), d = list.find(d => d.arc); full0 = Math.max(full0, W); return !!d && W < full0 * RANKS.lost[plan] && worth(h.live[1 - s].filter(m => !MEN[m.t].shot && !m.e && (inn.includes(m) || Math.hypot(m.x - d.x, m.z - d.z) < 11))) > W * RANKS.back[plan]; }
  /* On his way back to the others he does not stop to fight, but hits whoever stands in his way. */
  function fall(m, i, dt) {
    const r = m.rank, f = r.g?.keep && !r.done && !m.ord && r.g.f; if (!f || !(f.dist[m.k] > 4.5) || !(f.dist[m.k] < Infinity) || m.stuck > 1.5) return false; if ((A.ticks + i) % 8 === 0) h.look(m); const q = m.foe; if (q && !q.dead && !q.up) { const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || .01; if (l < MEN[m.t].reach + q.big && m.cool <= 0) h.strike(m, q, dx / l, dz / l); } h.follow(m, f, dt, i, 1.2); return true;
  }
  /* The patrol's way round, close to the walls on the inside. */
  function rounds(c, men) {
    const l = []; let X = 0, Z = 0; for (let k = 0; k < N; k++) if (nav.comp[k] === c && h.within(k) && nav.pace[k] > .6 && nav.room[k] >= 1 && h.away(k) > 1.5 && h.away(k) < 5) { l.push(k); X += cx(k); Z += cz(k); } if (l.length < 20) return; X /= l.length; Z /= l.length; const best = Array(8).fill(-1), far = Array(8).fill(4);
    for (const k of l) { const x = cx(k) - X, z = cz(k) - Z, i = Math.floor((Math.atan2(x, z) / 6.2832 + .5) * 8) % 8, d = Math.hypot(x, z); if (d > far[i]) { far[i] = d; best[i] = k; } } const pts = best.filter(k => k >= 0).map(k => ({ k, f: null })); if (pts.length < 2) return; beat = pts; for (const p of pts) jobs.push(() => { p.f = field(p.k, 160); });
    men.forEach((m, i) => { if (!m.dead && free(m)) m.rank = { beat: 1, i: (i >> 1) * 3 % pts.length, wait: 0 }; });
  }
  /* How far a man in line goes for an enemy when n of them are inside; 0: as far as anybody. While his gate holds he leaves it only for many of them. */
  function reach(m, n, dt, d) {
    const r = m.rank, o = !r.beat && w.get(r.g.id); if (r.g?.keep || (r.arc && o?.br)) { if (war.t - r.at > .6) r.idle = 0; /* he was fighting until now */ r.at = war.t; r.idle += dt; return 1.6 + Math.max(0, r.idle - RANKS.wait[r.g.keep || d < 12 ? 1 : 0]) * 1.5; } /* in the half circle they let them come, and go for them only when nobody comes */
    if (r.arc) return 12; return o && o.sh && !o.br ? Math.min(70, 12 + n * 2) : 0;
  }
  /* Once it is broken they close in on the way out of it, but do not run into the gateway themselves: whoever comes through has all of them round him. */
  function mouth(m, f) { if (war.plans[m.s] === 2 || (m.rank ? m.rank.beat : !groups.some(g => g.arc)) || m.k >= N) return false; for (let k = f.next[m.k], i = 0; k >= 0 && i < 3; i++, k = f.next[k]) if (k >= N && nav.kind[k - N] === GATE) return true; return false; }
  function act(m, i, dt) {
    const r = m.rank; if (m.ord) { m.rank = null; return false; }
    if (r.beat) { const p = beat?.[r.i]; if (!p) { m.rank = null; return false; } if (r.wait > 0 || !p.f) { r.wait -= dt; h.stand(m, null, dt); return true; } const d = p.f.dist[m.k]; if (!(d < Infinity) || m.stuck > 4 || d < 1.6) { m.stuck = 0; r.i = (r.i + 1) % beat.length; r.wait = d < 1.6 ? 1 + Math.abs(m.side) * 1.5 : .5; h.stand(m, null, dt); return true; } h.follow(m, p.f, dt, i, .7); return true; }
    const d = Math.hypot(r.x - m.x, r.z - m.z); if (d < .14 || (r.done && d < .45)) { r.done = 1; h.stand(m, r.a, dt); return true; } r.done = 0; if (m.stuck > 3.5) { m.stuck = 0; if (d < 4) { r.x = m.x; r.z = m.z; } else m.rank = null; h.stand(m, null, dt); return true; }
    if (d < 6 && ((A.ticks + i) % 6 && r.see !== undefined ? r.see : (r.see = sees(m.k, m.x, m.z, r.x, r.z)))) { m.ax = r.x; m.az = r.z; m.go = true; m.f = null; A.walk(m, dt, true); m.stuck = m.v < .15 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); m.q = Math.min(.5, m.stuck * .3); A.foot(m, dt); return true; }
    const f = r.g.f; if (!(f.dist[m.k] < Infinity) || f.next[m.k] < 0) { m.rank = null; return false; } h.follow(m, f, dt, i); return true;
  }
  /* One slow thing at a time: which gates, then a group each. Again when the attackers turn to other gates, or when those who broke in are all dead. */
  function think(now) {
    const s = war.holder; if (s < 0 || war.stay || !h.yard() || !h.live[1 - s].length) return false; if (jobs.length) { jobs.shift()(); return true; }
    const g0 = now > tidy && groups.filter(g => g.l)[turn++ % Math.max(1, groups.filter(g => g.l).length)]; if (g0) { tidy = now + 700; close(g0); return true; } const plan0 = war.plans[s]; if (plan0 < 2 && !keep) for (const d of list) { const o = w.get(d.id); if (!o || d.arc || !(o.br || o.dr > h.full(o) * RANKS.arc[0])) continue; d.arc = 1; arc(d); return true; }
    if (!keep && h.broken() > 5 && now > check && (war.keep.ready() ? plan0 < 2 : plan0 === 0 && list.some(d => d.arc))) { check = now + 900; if (reached(s) && outnumbered(s)) return fallBack(s); } if (h.broken()) { stirred = war.t; return false; }
    const g = groups.find(g => g.old); if (g) { g.old = false; if (nav.pace[g.k] > 0) g.f = field(g.k, 160); return true; } if (now < due || !h.route(1 - s)) return false; due = now + 2600;
    if (keep) return false; if (list.some(d => d.arc)) { if (stirred && war.t - stirred > 4) { stirred = 0; for (const d of list) if (d.arc) jobs.push(() => arc(d)); } return true; }   // those who broke in are dead: back into the half circle
    const hits = watch(s), all = [...hits.values()].reduce((a, b) => a + b, 0), part = new Map([...hits].map(([d, n]) => [nav.doors[d - 1].id, n / all])); let moved = 0; if (shares && all) for (const id of new Set([...part.keys(), ...shares.keys()])) moved += Math.abs((part.get(id) || 0) - (shares.get(id) || 0)); if (planned && !(stirred && war.t - stirred > 4) && moved < .7) return true; if (all) shares = part; else if (!planned) return false; plan(s, hits); return true;
  }
  /* The danger is over: back to the gates. */
  function release() { keep = null; groups = []; jobs = []; planned = false; full0 = due = stirred = 0; for (const d of list) d.arc = 0; for (const m of A.men) m.rank = null; }
  const clear = () => { list = []; groups = []; jobs = []; lanes = []; beat = shares = null; planned = false; keep = null; full0 = due = stirred = check = tidy = 0; for (const m of A.men) m.rank = null; };
  const mapped = () => { for (const g of groups) g.old = true; };
  return { act, think, clear, mapped, reach, mouth, fall, leash, release, get keep() { return keep; }, get lanes() { return lanes; }, get groups() { return groups; }, get beat() { return beat; } };
}
