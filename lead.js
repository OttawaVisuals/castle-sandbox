// Castle sandbox: banners and horns. Close to a banner men hit harder, and a side that still has one (or a hero) runs much later. A horn makes everybody around it run and fight harder for a while.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (LEAD, HORN).
import * as THREE from 'three';
import { MEN, LEAD, HORN, KEEP } from './units.js';

const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createLead(A, war, h) {
  let slow = 0, told = [0, 0]; const { live } = h, all = (s, kind) => live[s].filter(m => MEN[m.t].aid === kind && !m.dead);
  const banner = s => all(s, 'banner').length > 0 || war.heroes.any(s);   // a hero holds them together just as well
  /* How much harder he hits right now. m.bold, m.loud: until when the banner and the horn work on him. */
  const fury = m => (m.bold > war.t ? LEAD.hit : 1) * (m.loud > war.t ? HORN.hit : 1) * (war.keep.brave(m) ? KEEP.hit : 1) * war.heroes.hit(m);
  function blow(m) {
    m.rest = war.t + HORN.last + HORN.rest * (.8 + .4 * Math.random()); m.lunge = -.6; for (const q of live[m.s]) if (apart(q, m) < HORN.r && Math.abs(q.y - m.y) < 4) q.loud = war.t + HORN.last;
    const fx = A.w.fx(), c = new THREE.Color(0xf0c860), n = 26; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; fx.puff(m.x + Math.sin(a) * .5, m.y + 1.5, m.z + Math.cos(a) * .5, .15, c, [Math.sin(a) * 9, .2, Math.cos(a) * 9], 1); } for (let i = 0; i < 6; i++) fx.puff(m.x + Math.sin(m.a) * .9, m.y + 2.2, m.z + Math.cos(m.a) * .9, .16, c, [Math.sin(m.a) * 2 + Math.random() - .5, 1 + Math.random(), Math.cos(m.a) * 2 + Math.random() - .5], .9);
    if (!told[m.s]) h.tell(`${A.SIDES[m.s]} blows a war horn: faster and harder for ${HORN.last} seconds.`); told[m.s] = 1;
  }
  function tick(dt) {
    slow += dt; if (slow < .4) return; slow = 0; for (const s of [0, 1]) {
      const b = all(s, 'banner').filter(m => !m.up); if (b.length) for (const m of live[s]) if (b.some(q => q !== m && Math.abs(q.y - m.y) < 4 && apart(q, m) < LEAD.near)) m.bold = war.t + .9;
      for (const m of all(s, 'horn')) if (!m.up && !m.hop && war.t > (m.rest || 0) && !(m.loud > war.t) && live[1 - s].reduce((n, q) => n + (apart(q, m) < HORN.r ? 1 : 0), 0) >= HORN.foes) blow(m);
    }
  }
  function clear() { slow = 0; told = [0, 0]; for (const m of A.men) m.bold = m.loud = 0; }
  return { tick, fury, banner, clear };
}
