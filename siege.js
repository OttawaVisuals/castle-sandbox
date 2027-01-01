// Castle sandbox: what attackers do while there is no way in. Nobody stands about under the arrows: archers go where they can
// shoot back, the others wait out of range, and if there is no ladder, ram or gate to go for they make ladders themselves.
import { MEN, MAKE } from './units.js';
import { grid, cellAt } from './land.js';
import { N, W, D, nav, WALK, cx, cz, field } from './paths.js';

const range = q => MEN[q.t].shot?.range || 0, lift = h => Math.max(-4, Math.min(7, h * .9)) /* shooting down reaches farther */, high = q => !!q.on || (q.k >= N && nav.kind[q.k - N] === WALK);

export function createSiege(A, war, h) {
  const { live, stand, follow, batter } = h;
  /* per side: REST: the way to a safe place to wait, AIM: to where men with long and with short reach can shoot from */
  const REST = [null, null], AIM = [[null, null], [null, null]], due = [0, 0], part = [0, 0], made = [0, 0], tried = [0, 0], none = [false, false] /* no wall here can be climbed */, far = m => range(m) >= 11 ? 0 : 1;
  function clear() { for (const s of [0, 1]) { REST[s] = AIM[s][0] = AIM[s][1] = null; due[s] = part[s] = made[s] = 0; tried[s] = 4; none[s] = false; } }
  const mapped = () => { due[0] = due[1] = 0; none[0] = none[1] = false; };
  const waits = s => war.attacks(s) && !war.wayIn(s);

  /* The open squares on the attackers' side, one in four. v: how far out of reach of the nearest archer, n: how far from the nearest enemy, a: the same as an archer down there feels it. */
  function squares(s) {
    const foes = new Map(), own = new Set(); for (const m of live[s]) if (m.k >= 0) own.add(nav.comp[m.k]); for (const q of live[1 - s]) if (!q.up) { const r = range(q), key = Math.round(q.x / 2.5) + '|' + Math.round(q.z / 2.5) + '|' + r; if (!foes.has(key)) foes.set(key, [q.x, q.z, q.y, r]); }
    const l = [...foes.values()].slice(0, 80), out = []; for (let j = 2; j < D - 2; j += 2) for (let i = 2; i < W - 2; i += 2) {
      const k = j * W + i; if (!(nav.pace[k] > .55) || !own.has(nav.comp[k]) || h.within(k) || grid.wat[cellAt(cx(k), cz(k))]) continue; const x = cx(k), z = cz(k), y = nav.y[k]; let v = 1e9, n = 1e9, a = 1e9;
      for (const [X, Z, Y, r] of l) { const d = Math.hypot(X - x, Z - z); if (d < n) n = d; if (r) v = Math.min(v, d - r - lift(Y - y)); a = Math.min(a, d - lift(y - Y)); } out.push({ k, v, n, a });
    } return out;
  }
  const spread = l => { const g = []; for (const { k } of l) for (const q of [k, k + 1, k + W, k + W + 1]) if (nav.pace[q] > 0) g.push(q); return g; };
  function plan(s) {
    const all = squares(s), men = live[s].filter(m => m.k >= 0), need = men.map(m => m.k), p = part[s]++ % 3; if (!all.length || !men.length) return;
    if (p) { const reach = p === 1 ? 12 : 8.5, l = men.some(m => range(m) && far(m) === p - 1) ? all.filter(q => q.a < reach - 1.2 && q.a > reach - 4.5 && h.away(q.k) > 2.5) : []; AIM[s][p - 1] = l.length ? field(spread(l), 1e9, null, { need }) : null; return; }
    let l; if (war.holder < 0) l = all.sort((a, b) => a.n - b.n).slice(0, Math.ceil(men.length * .8) + 15);   // a river in between: to the bank
    else { const room = Math.ceil(men.length * 1.5) + 30; l = all.filter(q => q.v > 1.2 && h.away(q.k) > 6); l = l.length >= room ? l.sort((a, b) => Math.min(a.v, h.away(a.k) - 6) - Math.min(b.v, h.away(b.k) - 6)).slice(0, room) : all.sort((a, b) => b.v - a.v).slice(0, room); }
    REST[s] = field(spread(l), 1e9, null, { need });
  }
  /* One plan per picture at most. Returns true if it did work. */
  function think(now) { for (const s of [0, 1]) if (waits(s) && now >= due[s]) { plan(s); due[s] = now + (part[s] < 3 ? 60 : part[s] % 3 ? 100 : 3500); return true; } return false; }

  const go = (m, f, dt, i, near = .3) => f && f.dist[m.k] < Infinity && f.dist[m.k] > near && m.stuck < 1.5 && (follow(m, f, dt, i), true);
  /* One man without a way in. f: the way to the enemy, if a shut gate is all there is in between. */
  function act(m, f, dt, i) {
    const s = m.s, my = MEN[m.t], gate = f && f.dist[m.k] < Infinity, own = A.eng.list;
    if (gate && my.door > 20 && !own.some(e => e.s === s && e.kind === 1 && (e.st === 'line' || e.st === 'ram'))) return batter(m, f, dt, 4) || follow(m, f, dt, i);   // a troll needs no ram
    if (my.shot && war.t > (m.shy || 0)) { const p = AIM[s][far(m)]; if (p && p.dist[m.k] < Infinity) { if (go(m, p, dt, i)) return; if ((m.none = (m.none || 0) + dt) > 9) { m.none = 0; m.shy = war.t + (m.dull = (m.dull || 12) * 2); } /* nothing to hit from there: something else first, longer each time */ return stand(m, null, dt); } }
    if (gate && !m.low && my.door && !A.eng.opening(s) && !(war.t < 25 && A.eng.busy(s))) return batter(m, f, dt, 1) || follow(m, f, dt, i);
    if (!go(m, REST[s], dt, i)) stand(m, null, dt);
  }

  // ---------- ladders made on the spot ----------
  function craft(s) {
    if (war.holder < 0 || !waits(s) || war.t < tried[s] || made[s] >= MAKE.most || h.gate(s) || A.eng.list.filter(e => e.s === s && e.kind === 0 && !['up', 'left'].includes(e.st)).length > Math.min(2, live[s].length / 50)) return; tried[s] = war.t + 3;
    const ok = m => !m.e && !m.ord && !m.low && !m.join && !m.hop && !m.up && !m.on && !m.foe && !m.out && m.k >= 0 && !MEN[m.t].aid && (war.t > 20 || !REST[s] || REST[s].dist[m.k] < .3), l = live[s].filter(ok), hands = l.filter(m => !range(m)), men = hands.length > 3 ? hands : l; if (men.length < 2) { none[s] = !live[s].some(m => !m.low && !MEN[m.t].aid); return; }
    for (let i = 0; i < 8; i++) { const m = men[Math.random() * men.length | 0], r = A.eng.craft(m); if (r === 'none') { none[s] = true; tried[s] = war.t + 12; return; } if (r) { none[s] = false; made[s]++; tried[s] = war.t + 7; if (made[s] === 1) h.tell(`${A.SIDES[s]} has no way in and starts to make ladders.`); return; } }
  }
  const tick = () => { for (const s of [0, 1]) craft(s); };
  return { clear, mapped, think, act, tick, high, stuck: s => none[s] || made[s] >= MAKE.most };
}
