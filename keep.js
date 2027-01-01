// Castle sandbox: the keep, the last place the castle's men hold. Men put inside before the battle wait there as a reserve and come out when a gate breaks.
// When the yard is lost, as many as there is room for run in and bar the door. Attackers have to break that door and fight their way up floor by floor.
// While the keep stands, the castle's men hit a little harder; when it is lost, they break and run.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (KEEP).
import { MEN, KEEP } from './units.js';
import { N, nav, cx, cz, field } from './paths.js';
import { WORTH } from './ride.js';
import { BUNKS } from './works.js';

const R = (a, b) => a + (b - a) * Math.random(), worth = l => l.reduce((a, m) => a + WORTH[m.t], 0);
/* Where the door of a keep is, seen from its middle. */
export const KEEPDOOR = [0, 3.7];
/* Places for men inside one floor of a keep, seen from its middle. */
const ROOM = []; for (const z of [-2, -1, 0, 1, 2]) for (const x of [-2, -1, 0, 1, 2]) ROOM.push([x * 1.1, z * 1.1]);
ROOM.sort((a, b) => Math.hypot(a[0], a[1] - 1) - Math.hypot(b[0], b[1] - 1));
/* The free ones: x y z on the map, a: the way he looks. */
export function roomIn(w, p, men) {
  const t = (p.r || 0) * w.TURN, c = Math.cos(t), s = Math.sin(t), y = w.footY(p) + KEEP.dy; return (p.t === 'barracks' ? BUNKS : ROOM).map(([x, z]) => ({ x: p.x + x * c + z * s, y, z: p.z - x * s + z * c, a: t, on: p.id, dy: KEEP.dy })).filter(q => !men.some(m => m.on === p.id && !m.dead && Math.abs(m.x - q.x) < .5 && Math.abs(m.z - q.z) < .5 && Math.abs(m.dy - KEEP.dy) < .5));
}

export function createKeep(A, war, h) {
  const { w } = A, { live, root } = h; let K = null, old = null /* what happened to this keep so far */, slow = 0, rest = 0, fell = 0, told = false, freed = 0 /* since when a gate is broken */;
  /* K: { id, o: its lowest part, floors: the parts you can be inside of, top: its open top or null, x y z: in front of the door, steps: the squares there, set, f: the castle's men's way there }
     old: { id, work: blows on the door, open: the door is broken, lost: the attackers have it, stand: since when the last stand is on, alone } */
  const at = m => { const id = m.up ? m.up.to || m.on : m.on; return id ? root(w.get(id) || {}).id : 0; }, is = id => !!K && !!id && root(w.get(id) || {}).id === K.id, kid = p => w.objs.find(q => q.on === p.id && w.STACK[q.t]);
  const shut = () => !!K && !old.open && live[war.holder].some(m => at(m) === K.id), burning = () => !!K && K.floors.some(p => (p.ch || 0) > .06);
  function clear() { K = old = null; slow = rest = fell = freed = 0; told = false; for (const m of A.men) m.haven = m.res = 0; }
  /* Who waits inside when the battle starts. */
  function begin() { for (const m of A.men) { const p = m.on && w.get(m.on); m.haven = 0; m.res = p && !m.post && !m.e && w.covered(p) && (p.t === 'barracks' || root(p).t === 'keep') ? 1 : 0; } }
  /* The map changed: which keep is it, and where is its door? With several, the tallest one. */
  function mapped() {
    K = null; if (war.holder < 0) return; let best = null; const mine = live[war.holder], ours = new Set(); for (const m of mine) if (m.k >= 0) ours.add(nav.comp[m.k]);
    for (const o of w.objs) {
      if (o.t !== 'keep' || o.on || (old && !old.lost && o.id !== old.id && w.get(old.id))) continue; const floors = []; let p = o, top = null, n = 0; for (; p && p.t !== 'ruin' && p.t !== 'roof' && n < 20; p = kid(p), n++) { if (w.covered(p)) { if (p.t !== 'battle') floors.push(p); } else top = p; }
      if (!floors.length) continue; const all = h.doorsteps(floors[0]), ground = all.filter(k => k < N), safe = ground.filter(k => !h.yard() || h.within(k)), steps = safe.length ? safe : ground.filter(k => ours.has(nav.comp[k]) || mine.some(m => at(m) === o.id)) /* the battle starts with the castle already open */; if (!steps.length) continue; const sure = safe.length ? 100 : 0; if (!best || floors.length + sure > best.floors.length + best.sure) best = { sure, id: o.id, o, floors, top, steps, all };
    }
    if (best) { const t = (best.o.r || 0) * w.TURN, [X, Z] = KEEPDOOR; K = best; K.x = best.o.x + X * Math.cos(t) + Z * Math.sin(t); K.z = best.o.z - X * Math.sin(t) + Z * Math.cos(t); if (!K.steps.some(k => Math.hypot(cx(k) - K.x, cz(k) - K.z) < 1.6)) { K.x = cx(K.steps[0]); K.z = cz(K.steps[0]); } K.y = nav.y[K.steps[0]]; K.set = new Set(best.all); K.f = null; }
    if (K && old?.id !== K.id) old = { id: K.id, work: 0, open: false, lost: false, stand: 0, alone: false };
    if (!K && old && !old.lost) { old.lost = true; if (old.stand) stop(); h.tell('The keep has fallen down.'); }   // knocked down or burnt
    if (K && old.stand) { K.f = field(K.steps, 1e9, null, { side: war.holder }); } for (const l of nav.hops.values()) for (const p of l) if (p.tower && p.s !== war.holder && K && (K.set.has(p.from) || K.set.has(p.to))) p.keep = 1; doors();
  }
  /* Its stairs lead to the wall walks next to it: not for attackers, as long as the door is shut. */
  function doors() { const s = shut(); for (const l of nav.hops.values()) for (const p of l) if (p.keep) p.shut = s; }
  const gone = () => h.gaps() > 0 || h.broken() > 0;
  const free = m => { const t = MEN[m.t]; return !m.e && !m.lurk && !m.ord && !m.out && !m.up && !m.hop && !m.on && !m.raid && !m.axe && !m.dead && !m.haven && m.k >= 0 && !m.big && !m.low && !t.charge && !t.boom; };
  const inn = (id, s) => live[s].filter(m => (m.up ? m.up.to : m.on) === id).length, seats = p => h.windows(p).filter(q => !live[war.holder].some(m => m.on === p.id && m.post === q)).length;
  /* Can they make a last stand in it? With a banner somewhere else they have to stay with that. */
  const ready = () => !!K && !old.lost && !burning() && war.t > rest && (!war.fort || (!!war.fort.on && is(war.fort.on)));
  /* Everybody in, as far as there is room: archers to the windows, the others inside. */
  function gather() {
    const s = war.holder, d = K.f.dist, l = live[s].filter(m => free(m) && d[m.k] < KEEP.far).sort((a, b) => d[a.k] - d[b.k]), on = live[s].filter(m => m.haven), part = t => on.filter(m => !!h.shooter(m) === t).length;
    let win = K.floors.reduce((a, p) => a + seats(p), 0) + (K.top ? KEEP.top - inn(K.top.id, s) : 0) - part(true), room = K.floors.reduce((a, p) => a + KEEP.room - live[s].filter(m => m.on === p.id && !m.post).length, 0) - part(false); for (const m of l) { const b = h.shooter(m); if (b ? win-- > 0 : room-- > 0) { m.haven = 1; m.task = m.rank = null; m.stuck = 0; } } return live[s].filter(m => m.haven || at(m) === K.id).length;
  }
  function call(s) { if (!ready()) return null; K.f = field(K.steps, 1e9, null, { side: s }); old.stand = war.t; if (!gather()) { old.stand = 0; return null; } for (const m of live[s]) if (at(m) === K.id) m.task = null; return { x: K.x, y: K.y, z: K.z }; }
  function stop() { if (!old?.stand) return; old.stand = 0; rest = war.t + KEEP.rest; for (const m of A.men) m.haven = 0; war.ranks.release(); }
  /* He stays in there whatever happens outside. */
  const stays = m => m.s === war.holder && ((m.res && !!m.on) || (!!K && old.stand > 0 && at(m) === K.id && !burning()));
  const brave = m => !!K && !old.lost && m.s === war.holder;
  /* On his way in he does not stop to fight, but hits whoever stands in his way. */
  function run(m, i, dt) {
    if (!K || !old.stand || !K.f || !(K.f.dist[m.k] < Infinity)) { m.haven = 0; return false; } if (m.stuck > 1.5) return false;
    if (K.set.has(m.k) && K.f.dist[m.k] < .1) { if (h.enter(m, K.floors[0].id)) { m.haven = 0; return true; } m.haven = 0; return false; }
    if ((A.ticks + i) % 8 === 0) h.look(m); const q = m.foe; if (q && !q.dead && !q.up) { const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || .01; if (l < MEN[m.t].reach + q.big && m.cool <= 0) h.strike(m, q, dx / l, dz / l); } h.follow(m, K.f, dt, i, 1.2); return true;
  }
  /* Which floor somebody goes to who comes in at the door: attackers to the lowest one with enemies on it, the castle's men to where there is room. 0: nowhere. */
  function floor(m, id) {
    const s = war.holder, all = K.top ? [...K.floors, K.top] : K.floors; if (m.s !== s) { if (shut()) return 0; const p = all.find(p => inn(p.id, s) > 0 && inn(p.id, 1 - s) < cap(p.id, 1 - s)); return p ? p.id : all.some(p => inn(p.id, s)) ? 0 : war.fort && is(war.fort.on) ? war.fort.on : id; }
    if (!m.haven) return id; if (h.shooter(m)) { const p = K.floors.find(p => seats(p) > live[s].filter(q => q.up?.to === p.id && h.shooter(q)).length); if (p) return p.id; if (K.top && inn(K.top.id, s) < KEEP.top) return K.top.id; } return K.floors.find(p => live[s].filter(q => (q.up ? q.up.to : q.on) === p.id && !q.post).length < KEEP.room)?.id || 0;
  }
  const cap = (id, s) => K && K.floors.some(p => p.id === id) ? s === war.holder ? KEEP.room + h.windows(w.get(id)).length : KEEP.storm : 0;
  /* He has come up the stairs, and nobody is there to fight. */
  function arrive(m, p) { if (root(p).t !== 'keep' || !w.covered(p) || (!h.windows(p).length && p.t === 'battle')) return false; if (m.s === war.holder && h.shooter(m) && h.sit(m, p, m)) return true; const l = roomIn(w, p, A.men.filter(q => q !== m)), q = l.length ? l[0] : { x: p.x + R(-2, 2), z: p.z + R(-2, 2), a: m.a }; Object.assign(m, { on: p.id, k: -1, x: q.x, z: q.z, a: q.a, ha: q.a, dy: KEEP.dy, y: w.footY(p) + KEEP.dy, deep: true, post: null, home: null, wait: 0, hold: war.t }); return true; }
  function climb(m, id) { const p = w.get(id); m.up = { to: id, t: 0, T: 1.2 + Math.abs(w.footY(p) - m.y) * .25 }; m.foe = m.shot = m.post = m.home = null; }
  /* Men in there do not stand in each other. */
  function spread(m, p, dt) { if (root(p).t !== 'keep') return; const lim = 2.75, t = (p.r || 0) * w.TURN, c = Math.cos(t), s = Math.sin(t); let X = m.x, Z = m.z; A.around(m, o => { if (o === m || o.on !== m.on || o.post) return; const x = m.x - o.x, z = m.z - o.z, d = Math.hypot(x, z) || .01; if (d < .55) { X += x / d * (.55 - d) * .3; Z += z / d * (.55 - d) * .3; } }); let x = (X - p.x) * c - (Z - p.z) * s, z = (X - p.x) * s + (Z - p.z) * c; x = Math.max(-lim, Math.min(lim, x)); z = Math.max(-lim, Math.min(lim, z)); m.x = p.x + x * c + z * s; m.z = p.z - x * s + z * c; }
  /* Inside, with no enemy on his floor. False: nothing keeps him here. */
  function inside(m, i, dt, p) {
    const s = war.holder, own = m.s === s; if (root(p).t !== 'keep' && !(p.t === 'barracks' && m.res)) return false;
    if (m.ord) m.res = 0; if (m.res) { if (own && !(freed && war.t > freed + KEEP.out * (m.side + 1)) && !(p.ch > .06)) return help(m, i, p), true; m.res = 0; if (!(old?.stand && is(m.on))) return h.out(m, h.route(s)) || h.out(m); }
    if (!is(m.on)) return false; if (own) { if (help(m, i, p)) return true; return stays(m) ? (h.shooter(m) && (A.ticks + i) % 30 === 0 && h.sit(m, p, m), true) : false; }
    if ((A.ticks + i) % 10) return true; const all = K.top ? [...K.floors, K.top] : K.floors, next = all.find(q => q.id !== m.on && inn(q.id, s) && inn(q.id, 1 - s) < cap(q.id, 1 - s) + (q === K.top ? KEEP.top : 0)) || (war.fort && is(war.fort.on) && war.fort.on !== m.on && w.get(war.fort.on)); if (next) { climb(m, next.id); return true; } return all.some(q => q.id !== m.on && inn(q.id, s)); // the stairs are full: he waits
  }
  /* They fight on another floor: he goes there, if it is not too full already. */
  function help(m, i, p) { if (!K || !is(m.on) || (A.ticks + i) % 12) return false; const s = war.holder, n = K.floors.indexOf(p); let best = null, bd = 9; K.floors.forEach((q, j) => { const e = q === p ? 0 : inn(q.id, 1 - s); if (e && Math.abs(j - n) < bd && inn(q.id, s) < e + KEEP.help) { bd = Math.abs(j - n); best = q; } }); if (!best) return false; climb(m, best.id); return true; }
  /* An attacker at the shut door. */
  function knock(m, dt) {
    if (!K || m.s === war.holder || !MEN[m.t].door || MEN[m.t].aid) return false; const r = Math.hypot(K.x - m.x, K.z - m.z); if (!(r < KEEP.near + m.big || K.set.has(m.k)) || Math.abs(m.y - K.y) > 1.6 || !shut()) return false;
    h.stand(m, Math.atan2(K.o.x - m.x, K.o.z - m.z), dt); if (m.cool > 0) return true; m.cool = m.big ? R(...MEN[m.t].cool) : R(.9, 1.3); m.lunge = 1; old.work += MEN[m.t].door; war.last = war.t; w.fx().burst(K.x + R(-.4, .4), K.y + R(.5, 1.5), K.z, [.3, .3, .3, 0], 'wood', m.big ? 7 : 2, [0, 0], .6); if (m.big) w.jolt(.03);
    if (!told) { told = true; h.tell(`${A.SIDES[m.s]} is at the door of the keep.`); } if (old.work >= KEEP.door) { old.open = true; w.fx().burst(K.x, K.y + 1, K.z, [.6, 1, .6, 0], 'wood', 30, [0, 1], 1); w.jolt(.05); doors(); h.changed(m.s); h.tell(`${A.SIDES[m.s]} breaks into the keep!`); } return true;
  }
  /* Where trolls and giants go when only men in the keep are left. */
  const goals = () => shut() ? K.steps : [];
  function tick(dt) {
    if ((slow += dt) < .5) return; slow = 0; const s = war.holder; if (s < 0) return; if (!freed && gone()) { freed = war.t; if (live[s].some(m => m.res)) h.tell(`${h.gaps() ? 'The gate is broken' : 'They are over the wall'}. ${A.SIDES[s]}'s reserve comes out.`); } if (!old) return; const own = live[s], foe = live[1 - s];
    if (K) {
      doors(); const mine = own.filter(m => at(m) === K.id && !m.up?.out).length, his = foe.filter(m => at(m) === K.id && !m.up).length;
      if (!old.lost && old.open && his && !mine) { old.lost = true; stop(); h.tell(`${A.SIDES[1 - s]} takes the keep.`); } else if (old.lost && !his && mine > 2) { old.lost = false; h.tell(`${A.SIDES[s]} takes the keep back.`); }
      if (old.stand) { if (burning()) { stop(); h.tell('The keep is on fire. Everybody out!'); } else if (worth(foe) < worth(own) * KEEP.calm || (war.t - Math.max(war.last, old.stand) > KEEP.quiet)) { stop(); h.tell(`${A.SIDES[s]} comes out of the keep.`); } else gather(); }
    }
    if (old.lost && !fell && !war.fort && worth(own) < worth(foe)) { fell = war.t; h.rout(s, `The keep is lost. ${A.SIDES[s]} breaks and runs.`); }
  }
  return { clear, begin, mapped, tick, call, stays, brave, run, floor, cap, arrive, spread, inside, knock, goals, is, ready, over: () => fell > 0 && war.t - fell > KEEP.end, get now() { return K && { ...old, x: K.x, z: K.z, steps: K.steps.length, floors: K.floors.length, top: !!K.top, shut: shut() }; }, get lost() { return !!old?.lost; } };
}
