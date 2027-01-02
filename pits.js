// Castle sandbox: hidden pits. Whoever does not know about them falls in: riders, trolls and siege engines always, men on foot now and then.
// The men who hold the castle know where they are. An open pit (g: 1 on the part) is seen by everyone and works like stakes: slow to cross, and riders go round it.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (PIT).
import { MEN, PIT } from './units.js';
import { N, nav } from './paths.js';
import { ENAMES } from './engines.js';

const R = (a, b) => a + (b - a) * Math.random();

export function createPits(A, war, h) {
  const { w } = A; let down = new Set() /* who is in a hole, or climbing out */, said = false;
  function clear() { down = new Set(); said = false; }
  /* The cover gives way. */
  function open(id, x, y, z) {
    const o = w.get(id); if (!o || o.g) return; o.g = 1; for (const [k, v] of nav.pits) if (v === id) { nav.pits.delete(k); nav.spike[k] = 1; if (nav.pace[k]) { nav.pace[k] = Math.min(nav.pace[k], PIT.pace); nav.cost[k] = Math.max(nav.cost[k], 2 / PIT.pace); } } nav.spiked = true;
    w.fx().burst(x, y + .3, z, [.5, .1, .5, 0], 'wood', 9, [0, 0], .8); w.fx().dust(x, y + .1, z, .35, 3); w.redraw(false); if (!said) { said = true; h.tell('They fall into the hidden pits!'); }
  }
  const foe = s => war.holder !== s;
  /* Called for every man on the move. Returns true while he is stuck in a hole. */
  function step(m, dt) {
    if (m.sunk) { if (war.t < m.sunk) { m.v = 0; m.go = false; h.stand(m, null, dt); return true; } m.sunk = 0; m.stuck = 0; }
    if (!nav.pits.size || m.k >= N) return false; const id = nav.pits.get(m.k); if (!id) { m.pit = 0; return false; } if (m.pit === id || !foe(m.s)) return false; m.pit = id;
    const rides = MEN[m.t].charge, heavy = rides || m.big > .4; if (!heavy && Math.random() > PIT.foot) return false;
    open(id, m.x, m.y, m.z); m.sunk = war.t + R(...(heavy && !rides ? PIT.long : PIT.hold)); m.foe = m.shot = null; m.v = 0; if (m.ch) m.ch.st = ''; down.add(m); if (heavy) w.jolt(.03); h.harm(m, R(...(rides ? PIT.rider : heavy ? PIT.big : PIT.man)), 0, 0, false, 'pit'); return !m.dead;
  }
  /* The same for a siege engine. */
  function cart(e) { if (!nav.pits.size || e.k >= N || !foe(e.s)) return; const id = nav.pits.get(e.k); if (!id) return; open(id, e.x, e.y, e.z); e.held = war.t + PIT.cart; e.v = 0; w.jolt(.05); h.tell(`${A.SIDES[e.s]}'s ${ENAMES[e.kind]} is stuck in a pit.`); }
  /* How deep they stand in it (m.dip), for the picture. */
  function tick(dt) { for (const m of down) { const to = m.sunk > war.t ? m.big > .5 ? 1 : .5 : 0; m.dip = (m.dip || 0) + (to - (m.dip || 0)) * Math.min(1, dt * (to ? 12 : 4)); if (m.dead || (!to && m.dip < .02)) { m.dip = 0; down.delete(m); } } }
  return { step, cart, tick, clear };
}
