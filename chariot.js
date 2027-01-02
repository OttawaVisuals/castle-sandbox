// Castle sandbox: how chariots, horsemen, wolf riders and war boars fight. They pick somebody, drive straight through, go on for a bit, turn round and come again.
// Men with spears who see them coming stop them. `h`: helpers from battle.js. The numbers are in units.js (RUSH).
import { MEN, RUSH, STAKES } from './units.js';
import { inside } from './land.js';
import { N, nav, sees, under } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random(), bend = d => { d %= 6.28319; return d > 3.14159 ? d - 6.28319 : d < -3.14159 ? d + 6.28319 : d; };

export function createChariots(A, war, h) {
  const { w } = A, SIGHT = 11, of = m => RUSH[MEN[m.t].charge];
  /* m.ch: { st: '' looking, 'run' at somebody (q), 'out' driving on to x z; t: seconds of it, still: seconds without getting anywhere } */
  const target = q => !(q.dead || q.up || q.on || q.hop || q.k < 0);
  /* Are there sharpened stakes between him and that point? */
  function spikes(m, X, Z) { const dx = X - m.x, dz = Z - m.z, n = Math.ceil(Math.hypot(dx, dz) / .4); for (let i = 1; i <= n; i++) { const k = under(m.x + dx * i / n, m.z + dz * i / n, m.y); if (k >= 0 && k < N && nav.spike[k]) return true; } return false; }
  /* He is in them: that hurts, and it stops him. */
  function caught(m, c) { const k = m.k; if (!(k >= 0 && k < N && nav.spike[k])) { c.cut = 0; return; } if (c.cut) return; c.cut = 1; if (m.v < 1) return; w.fx().burst(m.x + Math.sin(m.a) * .5, m.y + .5, m.z + Math.cos(m.a) * .5, [.3, .2, .3, 0], 'wood', 4, [-Math.sin(m.a), -Math.cos(m.a)], .6); m.v *= .12; if (Math.random() < STAKES.snap) w.crush(m.x, m.z, .75); h.harm(m, R(...STAKES.hurt), -Math.sin(m.a) * 2, -Math.cos(m.a) * 2, false, 'stakes'); }
  /* How far he can drive that way in a straight line. */
  function room(m, a, max) { let d = 0; for (let r = 1.5; r <= max; r += 1.5) { const x = m.x + Math.sin(a) * r, z = m.z + Math.cos(a) * r; if (!inside(x, z) || !sees(m.k, m.x, m.z, x, z) || (nav.spiked && spikes(m, x, z))) break; d = r; } return d; }
  function prey(m) {
    const l = []; for (const q of h.live[1 - m.s]) { if (!target(q) || Math.abs(q.y - m.y) > 2.5) continue; const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz); if (d < SIGHT) l.push([d + Math.abs(bend(Math.atan2(dx, dz) - m.a)) * 1.8 + (d < 3 ? 4 : 0) + (MEN[q.t].brace || 0) * 3 - (MEN[q.t].shot || q.e ? of(m).likes : 0) + R(0, 1.5), q]); }
    const wary = nav.spiked && Math.random() > STAKES.blind; l.sort((a, b) => a[0] - b[0]); for (const [, q] of l.slice(0, 4)) if (sees(m.k, m.x, m.z, q.x, q.z) && !(wary && spikes(m, q.x, q.z))) return q; return null;
  }
  /* On past them, roughly straight ahead; `any`: whichever way is open, the emptier the better. */
  function onward(m, any) {
    const c = m.ch, want = R(...of(m).out); let best = 0, a1 = m.a, bs = -1e9; for (const o of any ? [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1] : [0, .3, -.3, .7, -.7]) { const a = m.a + o, d = room(m, a, want); let s = d - Math.abs(o) * 1.2; if (any) A.wider(m, 5, q => { if (q.s !== m.s && !q.dead && Math.abs(bend(Math.atan2(q.x - m.x, q.z - m.z) - a)) < .5) s -= .8; }); if (s > bs) { bs = s; best = d; a1 = a; } }
    c.t = 0; c.still = 0; if (best < 2.5) { c.st = ''; return; } c.st = 'out'; c.x = m.x + Math.sin(a1) * best; c.z = m.z + Math.cos(a1) * best;
  }
  /* Everybody in front of the horses. */
  function trample(m) {
    const C = of(m); if (m.v < C.slow) return; const sa = Math.sin(m.a), ca = Math.cos(m.a), full = m.v / (1.8 * MEN[m.t].pace);
    A.wider(m, 3, q => {
      if (q.s === m.s || !target(q) || m.v < C.slow || war.t - q.rolled < 1 || Math.abs(q.y - m.y) > 1.2) return; const dx = q.x - m.x, dz = q.z - m.z, f = dx * sa + dz * ca, c = dx * ca - dz * sa; const k = MEN[q.t]; if (f < 0 || f > C.front + q.big + (k.brace === 2 ? .8 : 0) || Math.abs(c) > C.side + q.big) return; q.rolled = war.t;
      const braced = k.brace && Math.sin(q.a) * sa + Math.cos(q.a) * ca < -.4; if (braced) { h.harm(m, R(...C.spear) * k.brace, -sa, -ca, false, 'hand', q); q.lunge = 1; } if (m.dead) return;
      const n = h.fallen.length; h.harm(q, R(...C.hurt) * Math.min(1.25, full) * h.fury(m) * (braced ? .75 : 1) * (1 - k.arm[0] * .5), sa * 4, ca * 4, false, 'hand', m); m.v *= q.big ? .2 : braced ? .5 / k.brace : C.keep;
      if (q.dead) { const o = h.fallen[h.fallen.length - 1]; if (o && (h.fallen.length > n || n > 440)) { o.y += .08; o.v = -R(2.2, 4.2); } } else if (!q.big) { const s = c < 0 ? -1 : 1, p = .7 / q.push; A.shift(q, ca * s * p, -sa * s * p); q.cool = Math.max(q.cool, R(.4, .8)); }
    });
  }
  /* The man with the spear reaches whoever is next to the cart, driving or not. */
  function stab(m) { if (m.cool > 0) return; let best = null, bd = 9; A.wider(m, 4, q => { if (q.s === m.s || !target(q) || Math.abs(q.y - m.y) > 1.4) return; const d = Math.hypot(q.x - m.x, q.z - m.z) - q.big; if (d < bd) { bd = d; best = q; } }); if (best && bd < MEN[m.t].reach) { const dx = best.x - m.x, dz = best.z - m.z, l = Math.hypot(dx, dz) || .01; h.strike(m, best, dx / l, dz / l); } else m.cool = .15; }
  function drive(m, x, z, dt, haste) { m.ax = x; m.az = z; m.go = true; m.f = null; A.walk(m, dt, false, haste); A.foot(m, dt); }
  /* Returns false if there is nobody to charge: then he follows the others. */
  function act(m, i, dt) {
    const c = m.ch ||= { st: '', t: 0, x: 0, z: 0, q: null, still: 0, dust: 0 }; c.t += dt; if (nav.spiked) { caught(m, c); if (m.dead) return true; } stab(m); trample(m); if (m.dead) return true;
    if (m.v > 2.2 && (c.dust += dt) > .3) { c.dust = 0; w.fx().dust(m.x - Math.sin(m.a) * .9, m.y, m.z - Math.cos(m.a) * .9, .3, 1); }
    c.still = c.st && m.v < .7 ? c.still + dt : Math.max(0, c.still - dt * 2); if (c.still > of(m).stuck) onward(m, true);
    if (c.st === 'run') { const q = c.q, dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz) || .01; if (!target(q) || c.t > 7 || d < 1.1 || (d < 3 && Math.sin(m.a) * dx + Math.cos(m.a) * dz < 0)) onward(m); else { drive(m, q.x + dx / d, q.z + dz / d, dt, 1.35); return true; } }
    if (c.st === 'out') { if (Math.hypot(c.x - m.x, c.z - m.z) < .8 || c.t > 5) c.st = ''; else { drive(m, c.x, c.z, dt, 1.2); return true; } }
    if ((A.ticks + i) % 5 === 0 || c.t > .3) { c.t = 0; const q = prey(m); if (q) { c.q = q; c.st = 'run'; c.still = 0; drive(m, q.x, q.z, dt, 1.2); return true; } } return false;
  }
  return { act, trample };
}
