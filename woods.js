// Castle sandbox: woods in a battle. Trees stop arrows. Men who wait among three or more of them are not seen: an ambush, until somebody comes close.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (WOODS); nav.wood = how many trees stand near a square (paths.js).
import { MEN, WOODS } from './units.js';
import { N, nav } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random(), TREES = { pine: 1, oak: 1, tall: 1, oldoak: 1 }, LEAF = 0x7f9a4a;

export function createWoods(A, war, h) {
  const { w } = A, { live } = h; let groups = [], trees = [], slow = 0, set = false, hint = 0;
  /* m.lurk: he is one of those who wait among the trees (the number of his group), m.amb: until when he has surprise on his side.
     groups: { n, s side, men, top: the most enemies that were close at one time, since: since when a crowd is there } */
  const among = m => m.k >= 0 && m.k < N && !m.on && !m.up ? nav.wood[m.k] : 0;
  /* Share of the arrows that the trees around him stop. */
  const cover = m => nav.woody ? Math.min(WOODS.stop[1], among(m) * WOODS.stop[0]) * (m.big > .5 ? .5 : 1) : 0;
  const near = (a, b, r) => Math.abs(a.x - b.x) < r && Math.abs(a.z - b.z) < r && Math.abs(a.y - b.y) < 4 && Math.hypot(a.x - b.x, a.z - b.z) < r;

  /* Who waits: those who stand in a wood, outside the walls and away from any enemy. Attackers of a castle go at once. */
  function hide() {
    mapped(); if (!nav.woody) return; for (const s of [0, 1]) {
      if (war.holder >= 0 && war.attacks(s)) continue; const foes = A.men.filter(m => m.s !== s), own = A.men.filter(m => m.s === s && !m.e && !m.ord && m.big <= .5 && among(m) && !h.within(m.k) && !foes.some(q => near(m, q, WOODS.far))), deep = own.filter(m => among(m) >= WOODS.thick), left = own.filter(m => deep.some(q => near(m, q, 2.4))); let all = 0;
      while (left.length) { const men = [left.pop()]; for (let i = 0; i < men.length; i++) for (let j = left.length - 1; j >= 0; j--) if (near(men[i], left[j], 4.5)) men.push(...left.splice(j, 1)); const n = groups.length + 1; for (const m of men) m.lurk = n; groups.push({ n, s, men, top: 0, since: 0 }); all += men.length; }
      if (all) hint = war.t + 3;
    }
  }
  const mapped = () => { trees = nav.woody ? w.objs.filter(o => TREES[o.t]) : []; };
  /* Out they come. */
  function spring(g, why) {
    groups = groups.filter(q => q !== g); let n = 0; for (const m of g.men) { if (m.dead || m.lurk !== g.n) continue; m.lurk = 0; n++; m.calm = war.t + 15; if (why === 'late') continue; m.amb = war.t + WOODS.last; m.cool = R(0, .5); for (const q of live[1 - g.s]) if (near(m, q, WOODS.shock[0])) q.grief = Math.max(q.grief || 0, war.t + WOODS.shock[1]); for (let i = 0; i < 2; i++) w.fx().puff(m.x + R(-.5, .5), m.y + R(.5, 1.6), m.z + R(-.5, .5), R(.08, .16), w.fx().shade(LEAF), [R(-.8, .8), R(.2, 1), R(-.8, .8)], R(.7, 1.2)); }
    if (n && why !== 'late') war.tell(why === 'fire' ? `The wood is burning: ${A.SIDES[g.s]}'s men have to come out.` : `Ambush! ${A.SIDES[g.s]}'s men come out of the trees.`); war.last = war.t; A.wake?.();
  }
  function tick(dt) {
    if (!set) { set = true; hide(); } if (!groups.length || (slow += dt) < .3) return; slow = 0; if (hint && war.t > hint) { hint = 0; for (const s of [0, 1]) { const n = live[s].filter(m => m.lurk).length; if (n) war.tell(`${n} of ${A.SIDES[s]}'s men hide among the trees.`); } } const lit = trees.filter(o => w.aflame(o.id)); for (const g of [...groups]) {
      g.men = g.men.filter(m => !m.dead && m.lurk === g.n); for (const m of g.men) if (m.ord || !among(m)) m.lurk = 0; g.men = g.men.filter(m => m.lurk); if (!g.men.length) { groups = groups.filter(q => q !== g); continue; }
      if (lit.some(o => g.men.some(m => Math.hypot(o.x - m.x, o.z - m.z) < 2.4))) { spring(g, 'fire'); continue; } if (g.men.some(m => m.hp < MEN[m.t].hp) || h.broken()) { spring(g); continue; } if (war.t > (war.holder < 0 ? WOODS.long[0] : WOODS.long[1])) { spring(g, 'late'); continue; }
      const foes = live[1 - g.s].filter(q => !q.up && !q.on && !q.hop && !q.lurk), crowd = new Set(); let go = false; for (const m of g.men) { const [one, far] = MEN[m.t].shot ? WOODS.bows : WOODS.spring; for (const q of foes) { if (near(m, q, one)) go = true; if (near(m, q, far)) crowd.add(q); } }
      // a crowd goes past: they let the first ones through and come out when it gets no bigger
      const n = crowd.size; if (n >= WOODS.many) g.since ||= war.t; else if (!n) g.since = g.top = 0; g.top = Math.max(g.top, n); if (go || (g.since && (n < g.top * .8 || war.t - g.since > WOODS.wait))) spring(g);
    }
  }
  function clear() { groups = []; slow = hint = 0; set = false; for (const m of A.men) m.lurk = m.amb = 0; }
  return { cover, mapped, tick, clear, get groups() { return groups; }, fresh: m => m.amb > war.t };
}
