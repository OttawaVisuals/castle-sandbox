// Castle sandbox: ride-outs. Defenders open a gate, run out to burn siege engines that stand there shooting, and come back in.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers (stand, follow, look, strike, live, gate, breach).
import { MEN, RIDE } from './units.js';
import { N, nav, WALK, cx, cz, field, sees, under } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random();
/* What a man is worth hand to hand; a spearman is 1, a knight about 3. */
const worth = k => k.hp / (1 - k.arm[0]) / (1 - .6 * k.block) * (k.hurt[0] + k.hurt[1]) / (k.cool[0] + k.cool[1]);
export const WORTH = MEN.map(() => 1), weigh = () => { const one = worth(MEN[0]); MEN.forEach((k, t) => { WORTH[t] = worth(k) / one; }); }; weigh();
const sum = l => l.reduce((n, m) => n + WORTH[m.t], 0), apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createRides(A, war, h) {
  const { w } = A; let P = null, next = 0, turn = 0, chase = null;
  /* The party. s: side, id: the gate, d: where its doors are, q: 1 or -1 (which way is out), n: the gate's number in nav.doors while it
     stands, pass: the same number while it is open, men, all: how many set out, back: how many are in again, e: the engine they go
     for, burnt, long + o: how far the drawbridge in front of the gate reaches and where it ends, st: gather, out or back, t: seconds in that state, way + home: routes, redo: the routes are old. */

  // ---------- is it worth it? ----------
  const parked = e => e.kind >= 2 && !e.on && e.k >= 0 && e.k < N && !e.fire && !e.dead;
  const ends = d => [1, -1].map(q => ({ q, out: under(d.x + d.nx * 2.4 * q, d.z + d.nz * 2.4 * q, d.y + .3), in: under(d.x - d.nx * 4.6 * q, d.z - d.nz * 4.6 * q, d.y + .3) })).filter(p => p.out >= 0 && p.in >= 0);
  /* How many enemies would come for a party on its way to engine e, in spearmen. */
  function danger(s, e, T, k) { const path = [e]; for (let n = 0; k >= 0 && n < 400; k = T.next[k], n++) if (n % 6 === 0) path.push({ x: cx(k), z: cz(k) }); let v = 0; for (const m of h.live[1 - s]) { const d = apart(m, e), c = m.e === e || path.some(p => apart(m, p) < 3.5); v += WORTH[m.t] * (c || d < 6 ? 1 : d < 11 ? .35 : d < 18 ? .15 : 0); } return v; }
  function plan(s) {
    if (h.breach()) return false; let prey = A.eng.list.filter(e => e.s !== s && parked(e) && e.crew.length && e.v < .05 && (e.st === 'load' || e.aim || e.st === 'set')); if (prey.some(e => e.kind < 8)) prey = prey.filter(e => e.kind < 8); /* rolling shields only if there is nothing better */ if (!prey.length) return false;
    const free = h.live[s].filter(m => !MEN[m.t].shot && !m.lurk && m.t !== 2 && (!m.low || MEN[m.t].torch) && !MEN[m.t].aid && !MEN[m.t].hero && !m.ord && !m.e && !m.join && !m.foe && !m.hop && !m.up && !m.on && m.k >= 0); if (free.length < RIDE.men[0]) return false;
    const e = prey[turn++ % prey.length], T = field(e.k, RIDE.far, null, { lifts: 1 }); let best = null, bs = 1e9;
    for (const d of nav.doors) { const o = w.get(d.id); if (!o || o.br || !o.sh || d.lift) continue; for (const p of ends(d)) { const l = T.dist[p.out]; if (!(l < Infinity) || T.dist[p.in] < Infinity) continue; const v = l + sum(h.live[1 - s].filter(m => Math.hypot(m.x - d.ox, m.z - d.oz) < 5)) * 6 - (d.small ? 8 : 0); if (v < bs) { bs = v; best = { d, ...p }; } } }
    if (!best) return true; const home = field(best.in, 45, null, { side: s }), far = m => home.dist[m.k] + (m.k >= N && nav.kind[m.k - N] === WALK ? 10 : 0) - (WORTH[m.t] - 1) * 5;
    const men = free.filter(m => home.dist[m.k] < Infinity && !(best.d.small && m.big)).sort((a, b) => far(a) - far(b)).slice(0, Math.max(RIDE.men[0], Math.min(RIDE.men[1], Math.round(free.length * RIDE.share)))), risk = danger(s, e, T, best.out);
    if (men.length < RIDE.men[0] || risk > sum(men) * RIDE.dare) return true;
    const long = best.d.q === best.q ? best.d.long : 0; P = { s, id: best.d.id, d: { ...best.d }, q: best.q, long, o: long ? { x: best.d.ox, z: best.d.oz } : { x: best.d.x, z: best.d.z }, in: best.in, n: 0, pass: 0, men, all: 0, back: 0, e, burnt: 0, st: 'gather', t: 0, way: null, home, redo: true, risk, power: sum(men) }; men.forEach((m, i) => { m.out = 1; m.torch = i % 3 === 0; m.foe = m.shot = null; }); return true;
  }

  // ---------- the gate ----------
  const side = m => ((m.x - P.d.x) * P.d.nx + (m.z - P.d.z) * P.d.nz) * P.q, aside = m => Math.abs((m.x - P.d.x) * P.d.nz - (m.z - P.d.z) * P.d.nx);
  const inWay = m => aside(m) < 1.3 && side(m) > -1.5 && side(m) < 1.5 + P.long, crowd = r => h.live[1 - P.s].filter(m => apart(m, P.o) < r && side(m) > 0);
  function door(open) { P.pass = open ? P.n : 0; h.gate(P.id, 'ride', open); }
  function number() { P.n = nav.doors.findIndex(d => d.id === P.id) + 1; if (P.pass) P.pass = P.n; }
  function routes() { P.redo = false; number(); const k = under(cx(P.in), cz(P.in), P.d.y + .3); if (k >= 0) P.in = k; const far = RIDE.far + (P.d.small ? 75 : 30) /* the toll of a back door */; P.home = field(P.in, far, null, { side: P.s, pass: P.n }); P.way = P.e ? field(P.e.k, far, null, { side: P.s, pass: P.n }) : null; }

  // ---------- each step ----------
  const letGo = m => { m.out = 0; m.f = null; m.stuck = 0; };
  function end(text) { if (P.men.length) P.men.forEach(letGo); door(false); P = null; chase = null; next = war.t + R(...RIDE.every); if (text) h.tell(text); }
  const turnBack = () => { P.st = 'back'; P.t = 0; P.e = null; };
  function tick(dt) {
    if (!P) return; P.t += dt; P.men = P.men.filter(m => !m.dead && m.out); const name = A.SIDES[P.s], count = () => `${P.burnt ? `${P.burnt} burned` : 'nothing burned'}, ${P.all - P.back} lost`;
    if (!P.men.length) return end(P.st === 'gather' ? '' : P.back ? `${name}'s party is back: ${count()}.` : `${name}'s party did not come back: ${count()}.`);
    if (P.st === 'gather') {
      const here = P.men.filter(m => P.home.dist[m.k] < 4.2), full = here.length >= P.men.length * .8; if (h.breach() || P.e.dead || P.t > 30) return end(''); if (!full && P.t < 14) return; if (here.length < RIDE.men[0] || sum(crowd(6)) > sum(here) * .5) return;
      P.men.forEach(m => { if (!here.includes(m)) letGo(m); }); P.men = here; P.all = here.length; P.st = 'out'; P.t = 0; h.tell(`${name} ${P.d.small ? 'slips out through the back door' : 'opens a gate and runs out'} to burn the ${P.e.kind === 4 ? 'scorpion' : P.e.kind === 8 ? 'rolling shields' : 'catapults'}!`); return;
    }
    if (P.st === 'out') {
      const late = P.men.filter(m => inWay(m) || (side(m) < 1.6 + P.long && side(m) > -9 && (!P.d.small || h.within(m.k)))); /* those who went round the corner from a back door are out */ if (P.t > 14 && late.length && P.n) { late.forEach(m => { if (!inWay(m)) { letGo(m); P.all--; } }); } door(late.length > 0 && !!P.n);
      if (P.e?.dead || P.e?.fire) hunt(); const c = P.men.reduce((p, m) => ({ x: p.x + m.x / P.men.length, z: p.z + m.z / P.men.length }), { x: 0, z: 0 }), near = h.live[1 - P.s].filter(m => !m.e && apart(m, c) < 6);
      if (P.st === 'out' && (h.breach() || P.t > RIDE.stay || P.men.length < P.all * .4 || (P.t > 5 && sum(near) > sum(P.men) * 2.5))) turnBack(); return;
    }
    // coming home: the gate opens for them, unless too many enemies stand in front of it
    const at = P.men.filter(m => Math.min(apart(m, P.d), apart(m, P.o)) < 6.5 && side(m) > -2), wait = at.length > 0, held = sum(crowd(3.4)) > Math.max(1.5, sum(at) * RIDE.hold); door(!!P.n && (P.men.some(inWay) || (wait && !held)));
    for (const m of P.men) if (side(m) < -1.8 && P.home.dist[m.k] < (m.stuck > 1 ? 7 : 3.4)) { letGo(m); P.back++; } if (P.t > RIDE.wait) { P.men = P.men.filter(m => m.out); const n = P.men.length; end(n ? `The gate stays shut: ${n} of ${name}'s men are left outside.` : ''); }
  }
  /* The next engine close by, if they dare; else home. */
  function hunt() {
    if (P.e.fire && !P.e.told) { P.e.told = 1; P.burnt++; } const own = sum(P.men), l = A.eng.list.filter(e => e.s !== P.s && parked(e) && apart(e, P.e) < 12 && P.home.dist[e.k] < Infinity).sort((a, b) => apart(a, P.e) - apart(b, P.e));
    const e = P.t < RIDE.stay * .7 && l.find(e => sum(h.live[1 - P.s].filter(m => apart(m, e) < 5)) < own * RIDE.dare); if (e) { P.e = e; P.redo = true; } else turnBack();
  }
  /* What one of them does. */
  function act(m, i, dt) {
    nav.pass = P.pass; const T = A.ticks + i; if (T % 8 === 0) h.look(m); if (MEN[m.t].charge) h.trample(m); if (m.dead) return; const q = m.foe, my = MEN[m.t];
    if (q) {
      const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || .01; if (q.dead || q.up || (q.on && !q.post) || l > 4.5 || Math.abs(q.y - m.y) > 1.5) m.foe = null;
      else if (l < my.reach) { if (m.cool <= 0) h.strike(m, q, dx / l, dz / l); if (P.st !== 'back' || !P.pass && side(m) < 4) return h.stand(m, Math.atan2(dx, dz), dt); }
      else if (P.st === 'out' && (l < 2.2 || q.e === P.e) && !q.hop && sees(m.k, m.x, m.z, q.x, q.z)) { m.ax = q.x; m.az = q.z; m.go = true; m.f = null; A.walk(m, dt, false, 1.2); return A.foot(m, dt); }
    }
    if (P.st === 'gather') return P.home.dist[m.k] < 2.6 || !(P.home.dist[m.k] < Infinity) ? h.stand(m, Math.atan2(P.d.x - m.x, P.d.z - m.z), dt) : h.follow(m, P.home, dt, i);
    if (P.st === 'out') {
      const e = P.e; if (e && !e.fire && A.eng.touch(e, m.x, m.z, .85)) { h.stand(m, Math.atan2(e.x - m.x, e.z - m.z), dt); e.heat = (e.heat || 0) + dt; if (!m.lunge && Math.random() < dt * 2) m.lunge = 1; if (e.heat > RIDE.torch) A.eng.light(e); return; }
      return P.way && P.way.dist[m.k] < Infinity ? h.follow(m, P.way, dt, i) : h.stand(m, null, dt);
    }
    if (P.n && !P.pass && side(m) > 0 && apart(m, P.o) < 2.4) return h.stand(m, Math.atan2(m.x - P.d.x, m.z - P.d.z), dt);
    return P.home.dist[m.k] < Infinity ? h.follow(m, P.home, dt, i) : h.stand(m, null, dt);
  }
  /* A slow job, at most one per picture. Returns true if it did one. */
  let lastChase = 0, lastLook = 0;
  function think(now) {
    const s = war.holder; if (s < 0) return false;
    if (P) {
      if (P.redo) { routes(); return true; } if (P.st === 'gather' || now - lastChase < 700) return false; lastChase = now; const l = P.men.filter(m => m.k >= 0 && side(m) > 1.5).map(m => m.k); chase = l.length ? field(l, RIDE.alarm) : null; return l.length > 0;
    }
    if (war.t < next || now - lastLook < 900) return false; lastLook = now; next = war.t + 2.5; return plan(s);
  }
  /* Every third man carries a torch: a stick (drawn with the arrows) and a small flame on top. */
  const torches = () => P && P.st !== 'gather' ? P.men.filter(m => m.torch) : [], tip = m => [m.x + Math.cos(m.a) * .34 + Math.sin(m.a) * .12, m.y + 1.12, m.z - Math.sin(m.a) * .34 + Math.cos(m.a) * .12];
  function draw(dt) { for (const m of torches()) if (Math.random() < dt * 20) { const [x, y, z] = tip(m); w.fx().lick(x, y, z, R(.09, .16), .18); } }
  const sticks = () => torches().map(m => { const [x, y, z] = tip(m); return { x, y: y - .12, z, vx: Math.sin(m.a) * .12, vy: 1, vz: Math.cos(m.a) * .12, bolt: 1 }; });
  function stop() { if (P) { P.men.forEach(letGo); P = null; } chase = null; for (const m of A.men) m.out = 0; let n = 0; for (const o of w.objs) if (o.op) { delete o.op; n++; } return n > 0; }
  return { begin() { stop(); next = RIDE.first; turn = 0; }, think, tick, act: (...a) => { act(...a); nav.pass = 0; }, draw, sticks, stop, mapped() { if (P) { number(); P.redo = true; } }, get on() { return !!P; }, get party() { return P; }, get chase() { return chase; } };
}
