// Castle sandbox: what attackers do while there is no way in. Nobody stands about under the arrows: archers go where they can
// shoot back, the others wait out of range, and if there is no ladder, ram or gate to go for they make ladders themselves.
import { MEN, MAKE, MARCH, GATES, LENGTH } from './units.js';
import { grid, cellAt, heightAt } from './land.js';
import { N, W, D, nav, WALK, cx, cz, field, bar } from './paths.js';

const range = q => MEN[q.t].shot?.range || 0, lift = h => Math.max(-4, Math.min(7, h * .9)) /* shooting down reaches farther */, high = q => (!!q.on && (!q.post || q.dy > 1.2)) || (q.k >= N && nav.kind[q.k - N] === WALK);

export function createSiege(A, war, h) {
  const { live, stand, follow, batter } = h;
  /* per side: REST: the way to a safe place to wait, AIM: to where men with long and with short reach can shoot from */
  const safe = [false, false] /* is there room out of the archers' reach? */, rush = [false, false] /* going for a shut gate: no turning back */, REST = [null, null], AIM = [[null, null], [null, null]], due = [0, 0], part = [0, 0], made = [0, 0], tried = [0, 0], none = [false, false] /* no wall here can be climbed */, gone = [false, false] /* a careful side has stopped shooting only and goes */, guns = [0, 0] /* how many shooters the castle had up there at first */, bows = [0, 0] /* and how many the attackers had */, road = [null, null] /* the way to the gate the ram goes for: { id, nav, f } */, RISK = [null, null] /* how far out of reach of the castle's archers each patch of ground is, one for every 4 x 4 squares */, here = [0, 0] /* since when the ram is at the gate */, head = [null, null] /* the ram the others walk behind */, late = [false, false] /* the gate is about to go */, escort = [1, 1] /* how fast the ram may go, so that they keep up */, far = m => range(m) >= 11 ? 0 : 1;
  function clear() { muster = 0; for (const m of A.men) m.band = null; for (const s of [0, 1]) { REST[s] = AIM[s][0] = AIM[s][1] = null; rush[s] = safe[s] = false; due[s] = part[s] = made[s] = 0; tried[s] = 4; idle[s] = -99; none[s] = gone[s] = false; guns[s] = bows[s] = here[s] = 0; road[s] = RISK[s] = head[s] = null; escort[s] = 1; } }
  /* The drawbridge is down. If there is a ram, the others make room for it again. */
  const down = s => { A.eng.dryLand(); if (A.eng.list.some(e => e.s === s && e.kind === 1 && !e.dead)) rush[s] = false; };
  const mapped = () => { due[0] = due[1] = 0; none[0] = none[1] = false; };
  const opening = s => A.eng.opening(s) || h.dig.busy(s), idle = [-99, -99] /* when somebody of the gate party last had to wait */, waits = s => war.attacks(s) && (!war.wayIn(s) || war.t - idle[s] < 6);
  /* May the gate party go? Not in front of a ram that is still on its way. */
  const cracked = s => nav.doors.some(d => { const o = A.w.get(d.id); return o && !o.br && o.dr > h.full(o) * MARCH.crack && A.war.theirs(o, s); });
  const broken = s => nav.doors.some(d => { const o = A.w.get(d.id); return o && !o.br && o.dr > GATES.hacked && A.war.theirs(o, s); }), helped = s => A.eng.list.some(e => e.s === s && e.kind === 0 && e.st === 'up') || broken(s) || live[s].some(m => MEN[m.t].door > 20 && nav.doors.some(d => Math.hypot(d.x - m.x, d.z - m.z) < 7)), ram = s => A.eng.list.some(e => e.s === s && e.kind === 1 && e.crew.length && !e.dead && !e.dry);
  /* Who goes to a gate that still holds: men with a good shield. The others come when it is about to give, or when there is no safe place to wait. */
  const brave = m => (MEN[m.t].block || 0) >= MARCH.shield || !safe[m.s] || late[m.s] || rush[m.s] || war.plans[m.s] === 2;
  const ready = s => war.plans[s] === 2 || (ram(s) || !safe[s] || war.t > GATES.wait || helped(s)) && !A.eng.list.some(e => e.s === s && e.kind === 1 && e.crew.length && !e.dead && !e.dry && (e.st === 'idle' || (e.st === 'go' && !(e.door && Math.hypot(e.door.x - e.x, e.door.z - e.z) < 6))));

  /* The open squares on the attackers' side, one in four. v: how far out of reach of the nearest archer, n: how far from the nearest enemy, a: the same as an archer down there feels it. */
  function squares(s) {
    const foes = new Map(), own = new Set(); for (const m of live[s]) if (m.k >= 0) own.add(nav.comp[m.k]); for (const q of live[1 - s]) if (!q.up) { const r = range(q), key = Math.round(q.x / 2.5) + '|' + Math.round(q.z / 2.5) + '|' + r; if (!foes.has(key)) foes.set(key, [q.x, q.z, q.y, r]); }
    const l = [...foes.values()].slice(0, 80), L = l.length, FX = l.map(f => f[0]), FZ = l.map(f => f[1]), FY = l.map(f => f[2]), FR = l.map(f => f[3]), out = []; for (let j = 2; j < D - 2; j += 2) for (let i = 2; i < W - 2; i += 2) {
      const k = j * W + i; if (!(nav.pace[k] > .55) || !own.has(nav.comp[k]) || h.within(k) || grid.wat[cellAt(cx(k), cz(k))]) continue; const x = cx(k), z = cz(k), y = nav.y[k]; let v = 1e9, n = 1e9, a = 1e9;
      for (let f = 0; f < L; f++) { const X = FX[f] - x, Z = FZ[f] - z, r = FR[f], d = Math.sqrt(X * X + Z * Z); if (d < n) n = d; if (r) v = Math.min(v, d - r - lift(FY[f] - y)); a = Math.min(a, d - lift(y - FY[f])); } out.push({ k, v, n, a });
    } return out;
  }
  const patches = [null, null] /* the open squares, kept for the three parts of one plan */, PX = Math.ceil(W / 4), patch = k => { const g = k % N; return (g / W >> 2) * PX + (g % W >> 2); };
  /* How far each patch of ground is out of reach of the castle's archers (less than 0: they can hit a man there). */
  function risk(s) {
    const r = RISK[s] ||= new Float32Array(PX * Math.ceil(D / 4)), l = new Map(); for (const q of live[1 - s]) { const a = !q.up && !q.out && range(q); if (a) l.set(Math.round(q.x / 2) + '|' + Math.round(q.z / 2) + '|' + a, [q.x, q.z, q.y, a]); } const foes = [...l.values()];
    for (let j = 0; j * 4 + 2 < D; j++) for (let i = 0; i * 4 + 2 < W; i++) { const g = (j * 4 + 2) * W + i * 4 + 2, x = cx(g), z = cz(g), y = nav.pace[g] > 0 ? nav.y[g] : nav.pace[g + N] > 0 ? nav.y[g + N] : heightAt(x, z); let v = 99; for (const [X, Z, Y, a] of foes) v = Math.min(v, Math.sqrt((X - x) ** 2 + (Z - z) ** 2) - a - lift(Y - y)); r[j * PX + i] = v; }
  }
  /* The ram the others walk behind, the way it goes, and whether they keep up with it. */
  function lead(s) {
    late[s] = cracked(s);
    const e = head[s] = A.eng.list.find(e => e.s === s && e.kind === 1 && !e.dead && !e.dry && e.door && (e.crew.length || A.men.some(m => m.join === e && !m.dead)) && ['go', 'line', 'ram'].includes(e.st)) || null; escort[s] = 1; if (!e) { here[s] = 0; return; }
    if (road[s]?.id !== e.door.id || road[s].nav !== nav.doors) road[s] = { id: e.door.id, nav: nav.doors, f: field(e.door.k) }; const d = road[s].f.dist, at = d[e.k]; if (!(at < 7)) here[s] = 0; else if (!here[s]) here[s] = war.t; if (war.plans[s] !== 1 && !gone[s]) return;
    let with_ = 0, all = 0; for (const m of live[s]) if (m.k >= 0 && !m.e && !m.on && d[m.k] < Infinity) { if (d[m.k] < at + MARCH.near) with_++; if (brave(m) && !range(m)) all++; } if (all > 4 && e.st === 'go' && with_ < Math.min(MARCH.escort, all * .5)) escort[s] = MARCH.slow;
  }
  /* On the way to the gate: behind the ram, all the way up to it. Before it, and without one, as far as the castle's archers do not reach. Returns false if there is no way. */
  function march(m, f, dt, i) {
    const s = m.s, my = MEN[m.t], e = head[s], r = e && road[s], on = r && r.f.dist[m.k] < Infinity && !m.low ? r.f : f; if (!on || !(on.dist[m.k] < Infinity) || on.next[m.k] < 0) return false; let go = false, hurry = 1;
    if (r) { const gap = my.pavise ? -1 : my.aid ? 7 : MARCH.gap[0] + (1 + m.side) / 2 * MARCH.gap[1] - (my.hp > 130 ? 1 : 0), d = r.f.dist[m.k] - r.f.dist[e.k] - gap; go = d > 0 && (brave(m) || my.pavise || my.shot /* archers cover the ram */); if (d > 6) hurry = 1.15; }
    if (!go && RISK[s]) { let k = m.k; for (let n = 0; n < 5 && on.next[k] >= 0; n++) k = on.next[k]; go = RISK[s][patch(k)] > MARCH.safe || (m.k >= N && !r) /* nobody stops on a bridge */; }
    if (!go || m.stuck > 1.2) { stand(m, my.pavise ? h.face(m, i) : null, dt); return true; } follow(m, on, dt, i, hurry); return true;
  }
  const spread = l => { const g = []; for (const { k } of l) for (const q of [k, k + 1, k + W, k + W + 1]) if (nav.pace[q] > 0) g.push(q); return g; };
  function plan(s) {
    const men = live[s].filter(m => m.k >= 0), need = men.map(m => m.k), p = part[s]++ % 3; if (!p || !patches[s] || patches[s].nav !== nav.doors) patches[s] = { nav: nav.doors, l: squares(s) }; const all = [...patches[s].l]; if (p === 2) patches[s] = null; if (!all.length || !men.length) return;
    if (p) { const reach = p === 1 ? 12 : 8.5, l = men.some(m => range(m) && far(m) === p - 1) ? all.filter(q => q.a < reach - 1.2 && q.a > reach - 4.5 && h.away(q.k) > 2.5) : []; AIM[s][p - 1] = l.length ? field(spread(l), 1e9, null, { need }) : null; return; }
    let l; if (war.holder < 0) l = all.sort((a, b) => a.n - b.n).slice(0, Math.ceil(men.length * .8) + 15);   // a river in between: to the bank
    else { const room = Math.ceil(men.length * 1.5) + 30; l = all.filter(q => q.v > 1.2 && h.away(q.k) > 6); safe[s] = l.length >= room; l = safe[s] ? l.sort((a, b) => Math.min(a.v, h.away(a.k) - 6) - Math.min(b.v, h.away(b.k) - 6)).slice(0, room) : all.sort((a, b) => b.v - a.v).slice(0, room); }
    REST[s] = field(spread(l), 1e9, null, { need });
  }
  /* One plan per picture at most. Returns true if it did work. */
  function think(now) { for (const s of [0, 1]) if (waits(s) && now >= due[s]) { risk(s); plan(s); due[s] = now + (part[s] < 3 ? 60 : part[s] % 3 ? 100 : 3500); return true; } return false; }

  const go = (m, f, dt, i, near = .3) => f && f.dist[m.k] < Infinity && f.dist[m.k] > near && m.stuck < 1.5 && (follow(m, f, dt, i), true);
  const rammed = d => A.eng.list.find(e => e.kind === 1 && e.door?.id === d.id && e.crew.length && ['go', 'line', 'ram'].includes(e.st));
  /* One who breaks gates by himself (a troll). If a ram comes to the same gate he makes room and goes on beside it; only two fit there, the others wait behind the ram. */
  function smash(m, f, dt, i) {
    let d = null; for (let k = m.k, n = 0; n < 16 && k >= 0 && !d; n++) { k = f.next[k]; if (k >= 0 && bar(k)) d = nav.doors[bar(k) - 1]; } const e = d && rammed(d); if (!e || e.s !== m.s) { m.wing = null; return batter(m, f, dt, 4) || follow(m, f, dt, i); }
    if (m.wing?.id !== d.id || (m.wing.n > 1 && (A.ticks + i) % 40 === 0)) { const used = new Set(); for (const q of live[m.s]) if (q !== m && !q.dead && q.wing?.id === d.id) used.add(q.wing.n); const c = Math.cos(e.door.a), s = Math.sin(e.door.a), own = (m.x - d.x) * c - (m.z - d.z) * s > 0 ? 1 : 0; let n = own; if (used.has(n)) n = 1 - own; if (used.has(n)) for (n = 2; used.has(n); n++); m.wing = { id: d.id, n }; }
    const n = m.wing.n, a = e.door.a, out = n < 2 ? 1.3 : 4.6 + (n >> 1) * .9, side = (n & 1 ? 1 : -1) * (n < 2 ? 1.5 : .9), X = d.x - Math.sin(a) * out + Math.cos(a) * side, Z = d.z - Math.cos(a) * out - Math.sin(a) * side, l = Math.hypot(X - m.x, Z - m.z);
    if (n < 2 && Math.hypot(d.x - m.x, d.z - m.z) < 2.5 && (l < .7 || m.stuck > .5)) { stand(m, Math.atan2(d.x - m.x, d.z - m.z), dt); if (m.cool <= 0) { m.cool = MEN[m.t].cool[0] + Math.random() * (MEN[m.t].cool[1] - MEN[m.t].cool[0]); m.lunge = 1; h.door(d.id, MEN[m.t].door, d.x, d.z, m.a); A.w.jolt(.02); } return; }
    if (l < .5) return stand(m, a, dt); m.ax = X; m.az = Z; m.go = true; m.f = null; A.walk(m, dt, false); m.stuck = m.v < .2 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); A.foot(m, dt);
  }
  /* One man without a way in. f: the way to the enemy, if a shut gate is all there is in between. */
  function act(m, f, dt, i) {
    const s = m.s, my = MEN[m.t], gate = f && f.dist[m.k] < Infinity;
    if (gate && my.door > 20) return smash(m, f, dt, i);
    if (my.shot && war.t > (m.shy || 0)) { const p = AIM[s][far(m)]; if (p && p.dist[m.k] < Infinity) { if (go(m, p, dt, i)) return; if ((m.none = (m.none || 0) + dt) > 9) { m.none = 0; m.shy = war.t + (m.dull = (m.dull || 12) * 2); } /* nothing to hit from there: something else first, longer each time */ return stand(m, null, dt); } }
    if (gate && m.round && !rush[s] && !(ready(s) && brave(m))) idle[s] = war.t; else if (gate && !m.low && my.door && (rush[s] || m.round)) return batter(m, f, dt, 1) || follow(m, f, dt, i);
    if (!gate && !my.shot && war.t - m.near < 9 && opening(s)) return stand(m, null, dt);   // the ladder fell: another one is up soon
    if ((war.plans[s] || gone[s]) && f && march(m, f, dt, i)) return;
    if (!go(m, REST[s], dt, i)) stand(m, null, dt);
  }

  // ---------- the party that goes with a ladder ----------
  const bound = e => e && !e.dead && !e.fire && e.kind === 0 && e.goal >= 0 && e.f && ['go', 'hook', 'raise'].includes(e.st); let muster = 0;
  /* Now and then: men on foot who have nothing better to do go with the nearest ladder that is on its way. Otherwise they would come to it one by one once it stands. */
  function bands() {
    if (war.t < muster) return; muster = war.t + .6; for (const s of [0, 1]) { if (!war.attacks(s) || war.holder < 0 || holds(s)) continue; const l = A.eng.list.filter(e => e.s === s && bound(e)); if (!l.length) continue; const n = new Map(l.map(e => [e, 0])), free = [];
      for (const m of live[s]) { if (bound(m.band)) n.set(m.band, n.get(m.band) + 1); else { m.band = null; if (m.k >= 0 && !m.e && !m.ord && !m.join && !m.hop && !m.up && !m.on && !m.low && !m.claws && !m.job && !m.out && !m.lad && !range(m) && !(m.round && brave(m)) && !MEN[m.t].aid && !MEN[m.t].boom && !MEN[m.t].pavise) free.push(m); } }
      for (const e of l) { const want = GATES.band - n.get(e); if (want <= 0) continue; const near = free.filter(m => !m.band && e.f.dist[m.k] < 1e4).map(m => [Math.hypot(m.x - e.x, m.z - e.z), m]).sort((a, b) => a[0] - b[0]); for (const [, m] of near.slice(0, want)) { m.band = e; m.round = false; m.party = 0; } } }
  }
  /* Behind the ladder, until it stands against the wall. Returns false if there is no such ladder any more. */
  function band(m, dt, i) {
    const e = m.band; if (!bound(e) || !(e.f.dist[m.k] < Infinity)) { m.band = null; return false; }
    if (e.f.dist[m.k] < e.f.dist[e.k] + 1.8 + (1 + m.side) * 1.1 || m.stuck > 1.2) { stand(m, null, dt); m.stuck = Math.max(0, m.stuck - dt); return true; } follow(m, e.f, dt, i, 1.12); return true;
  }

  // ---------- ladders made on the spot ----------
  /* So many men on foot for every way in that most of them would only stand in line: then they make more ladders, gate or not. */
  const crowded = s => { const foot = live[s].filter(m => m.k >= 0 && !m.low && !m.e && !MEN[m.t].shot && !MEN[m.t].aid).length, ways = A.eng.list.filter(e => e.s === s && !e.dead && !e.fire && (e.kind === 0 && e.st !== 'done' && e.st !== 'left' || e.kind === 1 || e.kind === 7)).length + (A.war.wayIn(s) && nav.doors.every(d => A.w.get(d.id)?.br) ? 2 : 0) + live[s].filter(m => MEN[m.t].door > 20).length; return foot > GATES.crowd * (1 + ways); };
  function craft(s) {
    if (war.holder < 0 || holds(s) || war.t < tried[s] || made[s] >= MAKE.most) return; const many = crowded(s); if ((!waits(s) && !many) || (h.gate(s) && !many) || A.eng.list.filter(e => e.s === s && e.kind === 0 && !['up', 'left'].includes(e.st)).length > Math.min(many ? 3 : 2, live[s].length / 50)) return; tried[s] = war.t + 3;
    const ok = m => !m.e && !m.ord && !m.low && !m.join && !m.hop && !m.up && !m.on && !m.foe && !m.out && m.k >= 0 && !MEN[m.t].aid && !MEN[m.t].hero && !m.job && !MEN[m.t].boom && !m.claws && !m.party && (many || war.t > 20 || !REST[s] || REST[s].dist[m.k] < .3), l = live[s].filter(ok), hands = l.filter(m => !range(m)), men = hands.length > 3 ? hands : l; if (men.length < 2) { none[s] = !live[s].some(m => !m.low && !MEN[m.t].aid && !MEN[m.t].boom) && !h.dig.busy(s); return; }
    for (let i = 0; i < 8; i++) { let m = men[Math.random() * men.length | 0]; if (RISK[s]) for (let j = 0; j < 6; j++) { const q = men[Math.random() * men.length | 0]; if (RISK[s][patch(q.k)] > RISK[s][patch(m.k)]) m = q; } /* not under the arrows */ const r = A.eng.craft(m); if (r === 'none') { none[s] = true; tried[s] = war.t + 12; return; } if (r) { none[s] = false; made[s]++; tried[s] = war.t + 7; if (made[s] === 1) h.tell(many ? `${A.SIDES[s]} makes more ladders, to attack in several places.` : `${A.SIDES[s]} has no way in and starts to make ladders.`); return; } }
  }
  /* When do they all go for the gate? When nothing else opens a way in, when the ram is at the gate (they get there about when it breaks), or when it is badly damaged. */
  const storm = s => war.plans[s] === 2 || (!opening(s) && !(war.t < 25 && A.eng.busy(s)) && !(safe[s] && war.t < GATES.wait * LENGTH.patience[war.length] && (ram(s) || helped(s)))) || (here[s] && war.t - here[s] > MARCH.press * LENGTH.gate[war.length]) || cracked(s);
  /* A careful side shoots first. It goes when half of the archers up there are dead, when it has nothing to shoot with, or when it has waited long enough. */
  const holds = s => war.holder >= 0 && war.attacks(s) && war.plans[s] === 0 && !gone[s], shooting = s => live[1 - s].filter(q => range(q) && (q.on || (q.k >= N && nav.kind[q.k - N] === WALK))).length;
  function wake(s) {
    if (!holds(s)) return; const up = shooting(s); guns[s] = Math.max(guns[s], up); const own = live[s].filter(m => range(m) && !m.e).length; bows[s] = Math.max(bows[s], own); const cats = A.eng.list.some(e => e.s === s && (e.kind === 2 || e.kind === 3) && e.crew.length);
    if ((own < 6 && !cats) || own < bows[s] * MARCH.lose || (war.t > MARCH.shoot[0] && up <= guns[s] * MARCH.thin) || war.t > MARCH.shoot[1] || war.wayIn(s)) { gone[s] = true; due[s] = 0; if (war.t > 2) h.tell(`${A.SIDES[s]} has shot enough and goes for the walls.`); }
  }
  const tick = () => { bands(); for (const s of [0, 1]) { if (war.attacks(s) && war.holder >= 0) { wake(s); lead(s); if (holds(s)) continue; } if (!rush[s] && war.attacks(s) && h.gate(s) && storm(s)) rush[s] = true; craft(s); } };
  return { clear, band, mapped, down, think, act, smash, tick, high, holds, escort: s => escort[s], stuck: s => none[s] || made[s] >= MAKE.most };
}
