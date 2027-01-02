// Castle sandbox: the infirmary and the bell tower in a battle. Badly hurt men of the castle walk to the infirmary, get better and go back;
// the bell calls everybody from the quiet walls once the enemy is inside. (Men waiting in the barracks: keep.js.)
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. The numbers are in units.js (BED, RING).
import { MEN, BED, RING } from './units.js';
import { N, nav, field, under, sees } from './paths.js';
import { mats, capture, reseed, M } from './parts.js';
import { COTS, BELL, bell } from './works.js';

const R = (a, b) => a + (b - a) * Math.random();

export function createAnnex(A, war, h) {
  const { w } = A; let wards = null, towers = null, mesh = null, slow = 0, next = 0, told = false; war.bell = 0;
  /* Every infirmary. id, o, x y z, seats: the places in it { x z k }, f: the way there, shut: too dangerous now */
  const all = () => wards ||= w.objs.filter(o => o.t === 'infirmary').map(o => { const a = o.r * w.TURN, c = Math.cos(a), s = Math.sin(a), y = w.footY(o) + .15; return { o, id: o.id, x: o.x, y, z: o.z, seats: COTS.map(([x, z]) => { const X = o.x + x * c + z * s, Z = o.z - x * s + z * c; return { x: X, z: Z, k: under(X, Z, y + .2) }; }).filter(q => q.k >= N), f: null, shut: false }; });
  const bells = () => towers ||= w.objs.filter(o => o.t === 'belltower');
  const sound = o => !w.aflame(o.id) && !((o.ch || 0) > .3), foeNear = (s, x, y, z, r) => h.live[1 - s].some(q => !q.dead && !q.up && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && Math.abs(q.y - y) < 3 && Math.hypot(q.x - x, q.z - z) < r);
  const inBed = s => h.live[s].filter(m => m.task?.bed);

  /* He can only leave a fight if others take his place. */
  const alone = m => { let n = 0; for (const s of [0, 1]) for (const q of h.live[s]) if (q !== m && !q.dead && !q.up && Math.abs(q.y - m.y) < 1.5 && Math.hypot(q.x - m.x, q.z - m.z) < 2.6) n += s === m.s ? 1 : -1; return n < 1; };

  // ---------- the hurt ----------
  function nurse(s) {
    const old = inBed(s); for (const b of all()) { b.shut = !sound(b.o) || !b.seats.length || foeNear(s, b.x, b.y, b.z, BED.shy); if (b.shut) { for (const m of old) if (m.task?.bed === b.id) m.task = null; continue; } if (!b.f) b.f = field(b.seats.map(q => q.k), BED.far); }
    for (const m of old) if (m.task && !all().some(b => b.id === m.task.bed)) m.task = null; const l = h.live[s].filter(m => m.hp < MEN[m.t].hp * BED.hurt && m.hp > 0 && !m.e && !m.ord && !m.haven && !m.out && !m.up && !m.hop && !m.on && m.k >= 0 && !m.big && !m.low && !m.join && !m.raid && !m.axe && !m.mend && !m.task?.bed && !m.task?.flee && !MEN[m.t].hero && !(m.foe && Math.hypot(m.foe.x - m.x, m.foe.z - m.z) < 1.2 + m.foe.big && alone(m))); if (!l.length) return; l.sort((a, b) => a.hp - b.hp);
    for (const m of l) { let best = null, bd = BED.far; for (const b of all()) if (!b.shut && b.f.dist[m.k] < bd && inBed(s).filter(q => q.task.bed === b.id).length < b.seats.length) { bd = b.f.dist[m.k]; best = b; } if (!best || (foeNear(s, m.x, m.y, m.z, 2.5) && alone(m))) continue; const used = inBed(s).filter(q => q.task.bed === best.id).map(q => q.task.q), q = best.seats.find(q => !used.includes(q)); if (!q) continue; m.task = { bed: best.id, q, t: war.t, back: m.k >= N ? { x: m.x, y: m.y, z: m.z, k: m.k } : null }; m.rank = m.job = m.shot = m.foe = null; m.stuck = 0; if (!told) { told = true; h.tell(`${A.SIDES[s]}'s hurt men go to the infirmary.`); } }
  }
  /* What one of them does. False: he has given up on it. */
  function act(m, i, dt) {
    const t = m.task, b = all().find(b => b.id === t.bed), q = t.q; if (!b || b.shut || !b.f || (!t.in && (war.t - t.t > 60 || m.stuck > 5 || !(b.f.dist[m.k] < Infinity)))) { m.task = null; m.hold = war.t + 4; return false; }
    const d = Math.hypot(q.x - m.x, q.z - m.z); if (t.in || d < .3 || (m.stuck > 1 && d < 1.2)) { t.in = 1; h.stand(m, b.o.r * w.TURN, dt); m.hp = Math.min(MEN[m.t].hp, m.hp + MEN[m.t].hp * BED.heal * dt); if (Math.random() < dt * .8) w.fx().puff(m.x + R(-.2, .2), m.y + R(.5, 1), m.z + R(-.2, .2), R(.08, .14), w.fx().shade(0x9fd06a), [0, R(.4, .8), 0], R(.6, 1)); if (m.hp >= MEN[m.t].hp * BED.well) well(m, t); return true; }
    if (b.f.dist[m.k] > 2 || !sees(m.k, m.x, m.z, q.x, q.z)) { h.follow(m, b.f, dt, i, BED.haste); return true; } m.ax = q.x; m.az = q.z; m.f = null; m.go = true; A.walk(m, dt, d < 1); m.stuck = m.v < .25 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); m.q = Math.min(.5, m.stuck * .3); A.foot(m, dt); return true;
  }
  /* Back to his place on the wall, if nothing has changed there; else he looks for something to do by himself. */
  function well(m, t) { m.task = null; m.hold = 0; m.blind ||= war.t; const p = t.back; if (!p || h.broken() || !(nav.pace[p.k] > 0) || foeNear(m.s, p.x, p.y, p.z, 4)) return; const f = field(p.k, BED.far * 2, null, { need: [m.k] }); if (f.dist[m.k] < Infinity) m.task = { post: 1, k: p.k, s: p, f, t: war.t }; }

  // ---------- the bell ----------
  const ringing = () => war.on && war.bell > war.t;
  function ring(s) {
    if (war.t < next || !bells().length) return; let n = 0; for (const q of h.live[1 - s]) if (q.k >= 0 && !q.dead && (q.k < N ? h.within(q.k) : q.y > 1 && !q.hop && nav.kind[q.k - N] === 4)) n++; if (!h.broken() && n < RING.men) return; const o = bells().find(o => sound(o) && !foeNear(s, o.x, w.footY(o), o.z, RING.shy)); if (!o) return;
    war.bell = war.t + RING.time; next = war.t + RING.time + RING.rest; h.tell(`The bell rings: ${A.SIDES[s]}'s men come running.`); for (const m of h.live[s]) if (m.hold > war.t && m.hold < 1e6) m.hold = 0; h.hurry();
  }
  /* You ring it yourself. Returns '' or why not. */
  function toll(s) {
    const own = bells().filter(sound); if (!own.length) return 'The bell tower burns.'; if (ringing()) return 'It is ringing already.'; if (war.t < next) return `Give them a moment: ${Math.ceil(next - war.t)} s.`; if (!h.broken() && !w.objs.some(o => o.t === 'gate' && (o.br || o.dr > 0))) return 'Not yet: ring it when they are at the gate or over the wall, and everybody comes.';
    war.bell = war.t + RING.time; next = war.t + RING.time + RING.rest; h.tell(`You ring the bell: ${A.SIDES[s]}'s men come running.`); for (const m of h.live[s]) if (m.hold > war.t && m.hold < 1e6) m.hold = 0; h.hurry(); return '';
  }
  function tick(dt) { if ((slow += dt) < .5) return; slow = 0; const s = war.holder; if (s < 0) { if (war.bell) war.bell = 0; return; } if (all().length) nurse(s); if (bells().length) { ring(s); if (ringing() && !bells().some(sound)) war.bell = 0; } }
  /* The bells hang in their towers all the time; they swing while they ring. */
  function draw() {
    const l = bells(); if (!l.length && !mesh) return; if (!mesh || mesh.instanceMatrix.count < l.length) { if (mesh) { w.scene.remove(mesh); mesh.dispose(); } reseed(84); mesh = A.mesh(capture(bell).paint, mats.paint, Math.max(4, l.length * 2)); mesh.castShadow = true; }
    l.forEach((o, i) => { const on = ringing() && sound(o) ? Math.min(1, (war.bell - war.t) / 2, (war.t - war.bell + RING.time) / .8) : 0, a = o.r * w.TURN; mesh.setMatrixAt(i, M(o.x, w.footY(o) + BELL.y, o.z, a, Math.sin(war.t * 5.5 + i) * .75 * Math.max(0, on))); }); mesh.count = l.length; mesh.instanceMatrix.needsUpdate = true;
  }
  const mapped = () => { const old = wards; wards = towers = null; if (old && war.on) { const ids = new Map(old.map(b => [b.id, b.seats])); for (const b of all()) { const l = ids.get(b.id); if (l && l.length === b.seats.length) { b.seats.forEach((q, i) => { l[i].k = q.k; }); b.seats = l; } } } };
  const clear = () => { wards = towers = null; war.bell = 0; next = slow = 0; told = false; };
  return { act, tick, draw, mapped, clear, toll, hang() { towers = null; draw(); }, get wards() { return all(); } };
}
