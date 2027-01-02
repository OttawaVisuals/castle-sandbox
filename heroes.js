// Castle sandbox: heroes. Men near one fight better, each hero has a power of his own, and when he falls the men around him lose heart for a while.
// A hero uses his power by himself at a good moment; `use` is for the player's button. `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers.
// The numbers are in units.js (HERO, POWERS).
import * as THREE from 'three';
import { MEN, HERO, POWERS, HORN, WOODS } from './units.js';
import { ENGINE, capture, mats, reseed } from './parts.js';
import { roots } from './elite.js';
import { inside } from './land.js';
import { N, nav, cx, cz, sees, under, nearest, yAt } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random(), G = 14, GOLD = 0xf2cd62, LIGHT = 0xfff1b0, RED = 0xd8402a, GREEN = 0x7fd24f, PALE = 0xbfd4ea, EARTH = 0x8a6f4a;

export function createHeroes(A, war, h) {
  /* Until when something works on a man: m.aura a hero is near, m.cry, m.rage, m.shell his power, m.hex a curse, m.grief his hero fell, m.down he lies on the ground,
     m.dare he has to fight m.darer, m.proud he has dared others, m.swift he shoots fast, m.root roots hold him (since m.root0). m.air: she is in the middle of a leap: { t, T, from and to }. m.rest: when a hero can use his power again. */
  const { w } = A, { live } = h; let slow = 0, told = {}, kegs = [], rains = [], all = [[], []];
  const of = m => POWERS[MEN[m.t].hero], is = m => !!MEN[m.t].hero, near = (m, q, r) => Math.abs(q.y - m.y) < 4 && Math.hypot(q.x - m.x, q.z - m.z) < r, until = (m, k) => m[k] > war.t, Side = s => A.SIDES[s];

  // ---------- what it does to a man ----------
  /* How much harder he hits, how much of a blow gets through to him, how much faster he runs, how long between his blows. */
  /* m.gift: what your own man has learned (own.js). */
  const hit = m => (m.gift?.hit || 1) * (until(m, 'grief') ? HERO.fall.hit : until(m, 'aura') ? HERO.hit : 1) * (until(m, 'cry') ? POWERS.cry.hit : until(m, 'rage') ? POWERS.rage.hit : 1) * (until(m, 'hex') ? POWERS.curse.hit : 1) * (until(m, 'amb') ? WOODS.hit : 1) * (until(m, 'proud') ? POWERS.dare.hit : 1);
  const take = m => (m.gift?.take || 1) * (until(m, 'aura') ? HERO.take : 1) * (until(m, 'shell') ? POWERS.wall.take : 1) * (until(m, 'proud') ? POWERS.dare.take : 1);
  const load = m => (m.gift?.load || 1) * (until(m, 'swift') ? POWERS.hail.load : 1), aim = m => until(m, 'swift') ? POWERS.hail.aim : 1;
  const pace = m => until(m, 'root') ? 0 : (m.gift?.pace || 1) * Math.max(until(m, 'amb') ? WOODS.haste : 1, until(m, 'loud') ? HORN.haste : 1, until(m, 'cry') ? POWERS.cry.pace : 1, until(m, 'rage') ? POWERS.rage.pace : 1) * (until(m, 'hex') ? POWERS.curse.pace : 1), cool = m => (m.gift?.cool || 1) * (until(m, 'rage') ? POWERS.rage.cool : 1);

  // ---------- to look at ----------
  const puff = (q, hex, up = 1, size = .13) => w.fx().puff(q.x + R(-.25, .25), q.y + (MEN[q.t].tall || 1) * R(.3, 1), q.z + R(-.25, .25), R(size * .7, size * 1.3), w.fx().shade(hex), [R(-.2, .2), up, R(-.2, .2)], R(.5, .95));
  /* A ring that runs outwards along the ground. */
  function wave(x, y, z, r, hex, high = .35) { const fx = w.fx(), c = new THREE.Color(hex), n = 30; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, v = r * 1.75; fx.puff(x + Math.sin(a) * .5, y + high, z + Math.cos(a) * .5, .17, c, [Math.sin(a) * v, .25, Math.cos(a) * v], .95); } }

  // ---------- the powers ----------
  const open = q => !q.dead && !q.up && !h.hid(q);
  /* A hero you play yourself aims with his eyes: only who is in front of him counts. */
  const aims = (m, q) => !m.mine || Math.cos(Math.atan2(q.x - m.x, q.z - m.z) - m.a) > .8, some = (m, l, n) => m.mine ? l.length : Math.min(l.length, n);
  /* The best spot for something that lands far away: the one with the most enemies around it. clean: and none of his own men. */
  function spot(m, P, clean) {
    const foes = live[1 - m.s], own = live[m.s]; let best = null, bs = 0; for (let i = 0, n = some(m, foes, 26), o = Math.random() * foes.length | 0; i < n; i++) {
      const q = foes[(o + i * (m.mine ? 1 : 1 + (foes.length / 26 | 0))) % foes.length]; if (!open(q) || !aims(m, q)) continue; const d = Math.hypot(q.x - m.x, q.z - m.z), at = (p, r) => Math.abs(p.x - q.x) < r && Math.abs(p.z - q.z) < r && Math.abs(p.y - q.y) < 1.6; if (d > P.far + Math.max(-4, Math.min(6, (m.y - q.y) * .8)) || (clean && d < P.r + 1)) continue;
      let v = 0; for (const p of foes) if (open(p) && at(p, P.r)) v += p.big > .5 ? 3 : p.big || p.e ? 1.5 : 1; if (clean) for (const p of own) if (at(p, P.r + .5)) v -= 3; if (v > bs) { bs = v; best = q; }
    } return best && { q: best, n: bs };
  }
  /* The shut gate in front of an attacker. */
  function gate(m, r) { if (!war.attacks(m.s) || war.holder < 0) return null; let b = null, bd = r; for (const d of nav.doors) { const o = w.get(d.id); if (!o || d.lift || !o.sh || o.br || o.op || Math.abs(d.y - m.y) > 4) continue; const l = Math.hypot(d.ox - m.x, d.oz - m.z); if (l < bd) { bd = l; b = d; } } return b; }
  const count = (l, m, r) => l.reduce((n, q) => n + (q !== m && !q.up && near(m, q, r) ? q.big > .5 ? 3 : 1 : 0), 0);
  /* Is it the moment for a power that works on his own men: enough of them around him, and enough of those in a fight. */
  const ready = (m, P) => count(live[m.s], m, P.r) >= P.friends && live[m.s].reduce((n, q) => n + (q.foe && !q.foe.dead && near(m, q, P.r) ? 1 : 0), 0) >= P.foes;
  const bold = (m, P, key, hex) => { let n = 0; for (const q of live[m.s]) if (near(m, q, P.r)) { q[key] = war.t + P.last; q.grief = 0; n++; if (Math.random() < .7) puff(q, hex, 1.6); } wave(m.x, m.y, m.z, P.r, hex); return n; };
  /* Each returns '' when it worked, otherwise why not. asked: the player pressed the button, so he does not wait for a better moment. */
  const alone = (m, P) => count(live[m.s], m, P.r) ? '' : 'None of his men are near him.';
  /* Throws down everybody in l, away from x z. */
  function slam(m, P, l, x, z) { for (const q of l) { const dx = q.x - x, dz = q.z - z, r = Math.hypot(dx, dz) || .01, n = h.fallen.length; h.harm(q, R(...P.hurt) * hit(m) * (1 - MEN[q.t].arm[0] * .5) * (1.1 - .5 * r / P.r), dx / r * 4, dz / r * 4, false, 'hand', m); if (q.dead) { const f = h.fallen[h.fallen.length - 1]; if (f && (h.fallen.length > n || n > 440)) { f.y += .08; f.v = -R(3, 5.5); } } else if (!q.on) { const k = 1.3 / q.push; for (let i = 0; i < 4; i++) A.shift(q, dx / r * k * .25, dz / r * k * .25); if (!q.big && !q.e) { q.down = war.t + R(.8, 1.2) * P.down; q.fellAt = war.t; q.fell = Math.atan2(dx, dz); } q.cool = Math.max(q.cool, P.down); } } }
  /* Where she can come down for a leap at q: an open square next to him. The castle's own queen does not jump out of the castle. */
  function ledge(m, q, P) { const d = Math.hypot(q.x - m.x, q.z - m.z), dy = q.y - m.y; if (q.on || q.hop || q.k < 0 || d < 2.2 || dy > P.up || dy < -P.up - 2) return -1; const k = nearest(q.x - (q.x - m.x) / d * .5, q.z - (q.z - m.z) / d * .5, q.y, 2, k => nav.pace[k] > .3 && !(k >= N && nav.shut[k - N])); return k < 0 || Math.abs(nav.y[k] - q.y) > 1 || (!m.mine && war.holder >= 0 && !war.attacks(m.s) && k < N && !h.within(k) && (m.k >= N || h.within(m.k))) ? -1 : k; }
  function touch(m) {
    const a = m.air, P = POWERS.leap; m.air = null; let k = under(a.X, a.Z, a.Y); if (k < 0) k = nearest(a.X, a.Z, a.Y, 1); if (k < 0) return; m.k = k; m.x = m.hx = a.X; m.z = m.hz = a.Z; m.y = yAt(k, m.x, m.z); m.f = m.foe = null; m.go = false; m.lunge = 1; m.cool = .3; if (!war.on) return;
    slam(m, P, live[1 - m.s].filter(q => open(q) && !q.hop && !q.on && Math.abs(q.y - m.y) < 1.5 && Math.hypot(q.x - m.x, q.z - m.z) < P.r + q.big), m.x, m.z); w.jolt(.06); w.fx().burst(m.x, m.y + .1, m.z, [.5, .1, .5, 0], 'earth', 9, [0, 0], .9); wave(m.x, m.y, m.z, P.r, GOLD, .15);
  }
  const DO = {
    dare(m, P, asked) {
      const l = live[1 - m.s].filter(q => open(q) && !q.hop && !(m.on && q.on !== m.on) && (near(m, q, P.r) || (MEN[q.t].shot && near(m, q, P.far)))), n = count(l, m, P.r); if (n < (asked ? 1 : P.foes)) return asked ? 'No enemy is close enough to hear him.' : 'wait';
      m.proud = war.t + P.last; m.lunge = -.6; for (const q of l) { q.dare = war.t + P.last; q.darer = m; q.foe = null; if (Math.random() < .5) puff(q, RED, 1.2); } for (let i = 0; i < 8; i++) puff(m, GOLD, 2.6); wave(m.x, m.y, m.z, P.r, RED); return '';
    },
    hail(m, P, asked) {
      const l = live[m.s].filter(q => MEN[q.t].shot && !q.up && near(m, q, P.r)); if (!asked && l.filter(q => q.shot && !q.shot.q.dead).length < P.friends) return 'wait'; if (l.length < 2) return 'No archers are near him.';
      m.lunge = -.6; for (const q of l) { q.swift = war.t + P.last; q.cool = Math.min(q.cool, R(0, .9)); for (let i = 0; i < 2; i++) puff(q, i ? GOLD : LIGHT, 2); } wave(m.x, m.y, m.z, P.r, GOLD); return '';
    },
    leap(m, P, asked) {
      if (m.on || m.k < 0) return asked ? 'She cannot leap from in here.' : 'wait'; if (until(m, 'root')) return asked ? 'Roots hold her.' : 'wait'; let best = null, bs = 0; const foes = live[1 - m.s]; for (let i = 0, n = some(m, foes, 30), o = Math.random() * foes.length | 0; i < n; i++) {
        const q = foes[(o + i * (m.mine ? 1 : 1 + (foes.length / 30 | 0))) % foes.length]; if (!open(q) || !aims(m, q) || Math.hypot(q.x - m.x, q.z - m.z) > P.far) continue; let v = (q.k >= N && war.attacks(m.s) && m.k < N ? 2.5 : 0) + (MEN[q.t].shot ? 1 : 0); for (const p of foes) if (open(p) && near(q, p, P.r)) v += p.big > .5 ? 2 : 1; if (v > bs) { const k = ledge(m, q, P); if (k >= 0) { bs = v; best = { q, k }; } }
      }
      for (let d = 5.5; m.mine && !best && d > 2; d -= .7) { const k = under(m.x + Math.sin(m.a) * d, m.z + Math.cos(m.a) * d, m.y); if (k >= 0 && nav.pace[k] > .3 && !(k >= N && nav.shut[k - N]) && Math.abs(nav.y[k] - m.y) < 3) { best = { k }; bs = 1; } } // played: she also jumps where nobody stands
      if (!best || bs < (asked ? 1 : P.foes)) return asked ? m.mine ? 'There is no room to leap there.' : 'Nobody is within her reach.' : 'wait';
      const k = best.k, X = cx(k), Z = cz(k), Y = yAt(k, X, Z), d = Math.hypot(X - m.x, Z - m.z), up = Math.max(0, Y - m.y); m.a = Math.atan2(X - m.x, Z - m.z); m.air = { t: 0, T: .55 + d * .045 + up * .05, x: m.x, y: m.y, z: m.z, X, Y, Z, high: 1.5 + d * .1 + up * .18 }; m.foe = m.f = m.slot = null; m.lunge = -.6; w.fx().burst(m.x, m.y + .1, m.z, [.3, .1, .3, 0], 'earth', 6, [0, 0], .6); return '';
    },
    roots(m, P, asked) {
      const t = spot(m, P); if (!t || t.n < (asked ? 1 : P.foes)) return asked ? 'Nobody is within his reach.' : 'wait'; const q = t.q; m.a = Math.atan2(q.x - m.x, q.z - m.z); m.lunge = 1;
      for (const p of [...live[1 - m.s]]) if (open(p) && !p.hop && near(q, p, P.r)) { p.root0 = war.t; p.root = war.t + P.last * (p.big > .5 ? .6 : 1) * R(.85, 1.1); p.v = 0; h.harm(p, R(...P.hurt), 0, 0, false, 'magic', m); for (let i = 0; i < 2; i++) puff(p, i ? GREEN : EARTH, 1.1, .15); } for (const e of A.eng.list) if (e.s !== m.s && !e.on && near(q, e, P.r)) e.held = Math.max(e.held || 0, war.t + P.last);
      w.fx().burst(q.x, q.y + .1, q.z, [P.r * .6, .1, P.r * .6, 0], 'earth', 14, [0, 0], .8); wave(q.x, q.y, q.z, P.r, EARTH, .15); for (let i = 0; i < 5; i++) puff(m, GREEN, 2.4); return '';
    },
    hammer(m, P, asked) {
      const l = live[1 - m.s].filter(q => open(q) && !q.hop && (q.on || 0) === (m.on || 0) && Math.abs(q.y - m.y) < 1.5 && Math.hypot(q.x - m.x, q.z - m.z) < P.r + q.big && (m.on || sees(m.k, m.x, m.z, q.x, q.z))), d = m.on ? null : gate(m, P.r); if (!asked && l.reduce((n, q) => n + (q.big > .5 ? 3 : 1), 0) < P.foes && !d) return 'wait'; if (!l.length && !d) return 'No enemy is close enough to him.';
      m.lunge = 1; slam(m, P, l, m.x, m.z);
      if (d) h.door(d.id, P.gate, d.x, d.z, Math.atan2(d.x - m.x, d.z - m.z)); w.jolt(.07); w.fx().burst(m.x + Math.sin(m.a) * .6, m.y + .1, m.z + Math.cos(m.a) * .6, [.5, .1, .5, 0], 'earth', 12, [0, 0], 1); wave(m.x, m.y, m.z, P.r, 0xc9b994, .12); return '';
    },
    keg(m, P, asked) {
      const g = gate(m, P.far), t = spot(m, P, true); let to = t && t.n >= (asked ? 1 : P.foes) ? { x: t.q.x, y: t.q.y, z: t.q.z } : null; if (g && (!to || t.n < P.foes)) to = { x: g.ox, y: g.y + .4, z: g.oz }; if (!to) return asked ? 'Nobody is within his reach, or his own men are in the way.' : 'wait';
      const x = m.x, y = m.y + 1.2, z = m.z, T = Math.min(1.9, Math.max(.9, Math.hypot(to.x - x, to.z - z) / 7.5)); m.a = Math.atan2(to.x - x, to.z - z); m.lunge = 1; kegs.push({ s: m.s, by: m, x, y, z, vx: (to.x - x) / T, vy: (to.y - y + .5 * G * T * T) / T, vz: (to.z - z) / T, t: 0, T, a: m.a, mesh: barrel() }); return '';
    },
    rain(m, P, asked) { const t = spot(m, P); if (!t || t.n < (asked ? 1 : P.foes)) return asked ? 'Nobody is within reach of her arrows.' : 'wait'; m.a = Math.atan2(t.q.x - m.x, t.q.z - m.z); m.lunge = -.6; rains.push({ m, s: m.s, q: t.q, x: t.q.x, y: t.q.y, z: t.q.z, t: 0, n: 0 }); for (let i = 0; i < 8; i++) puff(m, LIGHT, 3); return ''; },
    light(m, P, asked) {
      const l = live[m.s].filter(q => near(m, q, P.r)), bad = l.filter(q => q.hp < MEN[q.t].hp * (asked ? .97 : .62)); if (bad.length < (asked ? 1 : P.friends) && (asked || !(m.hp < MEN[m.t].hp * .35 && m.hp > 0))) return asked ? 'Nobody near is hurt.' : 'wait';
      for (const q of l) { const full = MEN[q.t].hp; q.hp = Math.min(full, q.hp + full * (q.big > .5 ? P.big : P.part)); q.hex = q.grief = q.down = 0; for (let i = 0; i < 2; i++) puff(q, i ? GREEN : LIGHT, 1.8); } wave(m.x, m.y, m.z, P.r, LIGHT); return '';
    },
    cry(m, P, asked) { if (!asked && !ready(m, P)) return 'wait'; const no = alone(m, P); if (no) return no; m.lunge = -.6; bold(m, P, 'cry', GOLD); return ''; },
    rage(m, P, asked) { if (!asked && !ready(m, P)) return 'wait'; const no = alone(m, P); if (no) return no; m.lunge = -.6; bold(m, P, 'rage', RED); return ''; },
    wall(m, P, asked) { if (!asked && !ready(m, P) && (count(live[m.s], m, P.r) < P.friends || live[1 - m.s].reduce((n, q) => n + (MEN[q.t].shot && open(q) && Math.hypot(q.x - m.x, q.z - m.z) < h.far(q, m) ? 1 : 0), 0) < 8)) return 'wait'; const no = alone(m, P); if (no) return no; bold(m, P, 'shell', PALE); return ''; },
    curse(m, P, asked) { const t = spot(m, P); if (!t || t.n < (asked ? 1 : P.foes)) return asked ? 'Nobody is within his reach.' : 'wait'; const q = t.q; m.a = Math.atan2(q.x - m.x, q.z - m.z); m.lunge = 1; for (const p of live[1 - m.s]) if (open(p) && near(q, p, P.r)) { p.hex = war.t + P.last; for (let i = 0; i < 2; i++) puff(p, GREEN, .9, .16); } wave(q.x, q.y, q.z, P.r, GREEN); for (let i = 0; i < 5; i++) puff(m, GREEN, 2.4); return ''; },
  };
  const SAY = {
    dare: s => `${s}'s black knight challenges them: whoever is near has to fight him.`, hail: s => `${s}'s archer captain gives the word: the archers near him shoot twice as fast.`, leap: s => `${s}'s war queen leaps among them.`, roots: s => `${s}'s high druid calls up roots that hold them in place.`,
    hammer: s => `${s}'s dwarf king strikes the ground and throws them off their feet.`, keg: s => `${s}'s dwarf engineer throws a powder keg.`, rain: s => `${s}'s elf queen calls down a rain of arrows.`, light: s => `${s}'s elf healer heals everybody around her.`,
    cry: s => `${s}'s king shouts his battle cry: his men run faster and hit harder.`, wall: s => `${s}'s marshal calls for a shield wall: blows and arrows do half as much there.`, rage: s => `${s}'s orc warlord drives the men around him into a rage.`, curse: s => `${s}'s orc shaman lays a curse: they are slow and weak now.`,
  };
  const can = m => war.on && !m.dead && !m.up && !m.hop && !m.air && !(m.down > war.t), left = m => Math.max(0, (m.rest || 0) - war.t);
  function power(m, asked) { const key = MEN[m.t].hero, P = of(m), no = DO[key](m, P, asked); if (no) return no; m.rest = war.t + P.rest * (asked ? 1 : R(1, 1.25)); war.last = war.t; if (asked || !told[key + m.s]) war.tell(SAY[key](Side(m.s))); told[key + m.s] = 1; A.wake?.(); return ''; }
  /* The player's button. Returns why it does not work, or ''. */
  function use(m) { const she = MEN[m.t].she; if (!is(m) || m.dead) return `${she ? 'She' : 'He'} has fallen.`; if (!can(m)) return `Not now: ${she ? 'she' : 'he'} is on a ladder or in a stairway.`; if (left(m) > .05) return `${she ? 'She' : 'He'} needs ${Math.ceil(left(m))} more second${left(m) > 1 ? 's' : ''}.`; return power(m, true); }

  // ---------- kegs and arrows in the air ----------
  let kegGeo = null; const free = [];
  function barrel() { if (free.length) { const q = free.pop(); q.visible = true; return q; } if (!kegGeo) { reseed(83); kegGeo = capture(() => ENGINE.keg()).paint; } const q = new THREE.Mesh(kegGeo, mats.paint); q.castShadow = false; w.scene.add(q); return q; }
  const stow = k => { k.mesh.visible = false; free.push(k.mesh); };
  function fly(dt) {
    for (let i = kegs.length - 1; i >= 0; i--) { const k = kegs[i]; k.t += dt; k.x += k.vx * dt; k.z += k.vz * dt; k.y += k.vy * dt - .5 * G * dt * dt; k.vy -= G * dt; if (Math.random() < dt * 26) w.fx().lick(k.x, k.y + .2, k.z, R(.18, .34)); if (k.t < k.T && inside(k.x, k.z)) continue; kegs.splice(i, 1); stow(k); if (inside(k.x, k.z)) boom(k); }
    for (let i = rains.length - 1; i >= 0; i--) {
      const r = rains[i], P = POWERS.rain; r.t += dt; if (r.m.dead || r.n >= P.lot || r.t > P.last + 1) { rains.splice(i, 1); continue; } if (open(r.q)) { const l = r.q.go ? r.q.v * 1.5 : 0; r.x = r.q.x + Math.sin(r.q.a) * l; r.y = r.q.y; r.z = r.q.z + Math.cos(r.q.a) * l; }
      for (const n = Math.min(P.lot, r.t / P.last * P.lot); r.n < n; r.n++) { const a = R(0, 6.28), d = Math.sqrt(Math.random()) * P.r, X = r.x + Math.sin(a) * d, Z = r.z + Math.cos(a) * d; if (!inside(X, Z)) continue; const u = under(X, Z, r.y), y = u >= 0 && Math.abs(nav.y[u] - r.y) < 1.5 ? yAt(u, X, Z) : r.y; h.volley(r.m, X, y, Z, R(1.5, 2), P.hurt); if (r.n % 6 === 0) w.fx().puff(r.m.x, r.m.y + 1.2, r.m.z, .1, w.fx().shade(LIGHT), [0, 5, 0], .6); }
    }
  }
  /* A hero's keg spares his own side. */
  function boom(k) {
    const P = POWERS.keg; w.bang(k.x, k.y, k.z, { ...P, hurt: 0 }); for (const q of [...live[1 - k.s]]) { if (!open(q) && !q.post) continue; const dx = q.x - k.x, dz = q.z - k.z, d = Math.max(0, Math.hypot(dx, dz) - q.big); if (d < P.r && Math.abs(q.y + .4 - k.y) < 2) h.harm(q, P.hurt * (1.2 - .6 * d / P.r), dx / (d || 1) * 4, dz / (d || 1) * 4, false, 'powder', k.by); }
    if (!A.eng.list.some(e => e.s === k.s && Math.hypot(e.x - k.x, e.z - k.z) < P.r + 1.6)) A.eng.hit(k.x, k.y, k.z, P.r, P.hurt); for (const d of nav.doors) { const o = w.get(d.id); if (o && o.sh && !o.br && !d.lift && war.attacks(k.s) && Math.abs(d.y - k.y) < 2.5 && Math.hypot(d.x - k.x, d.z - k.z) < P.r + .8) h.door(d.id, P.gate, d.x, d.z, Math.atan2(d.x - k.x, d.z - k.z)); } A.wake?.();
  }

  // ---------- each step ----------
  function tick(dt) {
    if (kegs.length || rains.length) fly(dt);
    for (const s of [0, 1]) for (const m of all[s]) if (m.air && !m.dead) { const a = m.air; a.t += dt; const u = Math.min(1, a.t / a.T); m.x = a.x + (a.X - a.x) * u; m.z = a.z + (a.Z - a.z) * u; m.y = a.y + (a.Y - a.y) * u + 4 * a.high * u * (1 - u); if (Math.random() < dt * 30) puff(m, GOLD, .3, .1); if (u >= 1) touch(m); }
    slow += dt; if (slow < .4) return; slow = 0;
    for (const s of [0, 1]) {
      const l = all[s] = live[s].filter(m => is(m) && !m.dead), at = l.filter(m => !m.up); if (at.length) for (const q of live[s]) if (at.some(m => m !== q && near(m, q, HERO.r))) q.aura = war.t + .9;
      if (war.t > HERO.first) for (const m of l) if (can(m) && !m.mine && !left(m) && !h.runs(s)) power(m, false);
      for (const q of live[s]) { const c = until(q, 'cry') ? GOLD : until(q, 'rage') ? RED : until(q, 'shell') ? PALE : until(q, 'hex') ? GREEN : until(q, 'proud') ? GOLD : until(q, 'swift') ? LIGHT : 0; if (c && Math.random() < .16) puff(q, c); }
    }
    const eng = [0, 1].map(s => all[s].filter(m => MEN[m.t].hero === 'keg' && !m.up)); for (const e of A.eng.list) e.quick = eng[e.s].some(m => near(m, e, POWERS.keg.near)) ? POWERS.keg.load : 1;
  }
  /* Somebody died: was it a hero? */
  function fell(m) {
    m.air = null; if (!is(m)) return; if (MEN[m.t].hero === 'dare') for (const q of live[1 - m.s]) if (q.darer === m) q.dare = 0; all[m.s] = all[m.s].filter(q => q !== m); for (const q of live[m.s]) if (!q.dead && q !== m && !is(q) && near(m, q, HERO.fall.r)) { q.grief = war.t + HERO.fall.last; q.aura = q.cry = q.rage = q.shell = q.swift = 0; if (Math.random() < .6) puff(q, 0x6b6a72, .5, .17); }
    wave(m.x, m.y, m.z, HERO.fall.r * .6, 0x6b6a72); w.jolt(.05); war.tell(`${Side(m.s)}'s ${MEN[m.t].n.toLowerCase()} has fallen! The men near ${MEN[m.t].she ? 'her' : 'him'} lose heart.`);
  }
  let rootMesh = null; const mx = new THREE.Matrix4(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), big = new THREE.Vector3();
  function drawRoots() {
    let n = 0; for (const s of [0, 1]) for (const m of live[s]) if (m.root > war.t && !m.dead && !m.up && n < 80) { rootMesh ||= (reseed(84), A.mesh(capture(roots).paint, mats.paint, 80)); const k = (1 + m.big * 1.6) * Math.min(1, (war.t - m.root0) * 4, (m.root - war.t) * 2.5); rootMesh.setMatrixAt(n++, mx.compose(at.set(m.x, m.y, m.z), turn.setFromAxisAngle(UP, m.root0 * 7 + n), big.set(k, k, k))); }
    if (rootMesh) { rootMesh.count = n; rootMesh.instanceMatrix.needsUpdate = true; }
  }
  function draw() { drawRoots(); for (const k of kegs) { k.mesh.position.set(k.x, k.y, k.z); k.mesh.rotation.set(k.t * 7, k.a, 0, 'YXZ'); } }
  /* The battle is over: whoever was in the middle of a leap comes down, the roots go. */
  function land() { for (const m of A.men) { if (m.air && !m.dead) touch(m); m.root = 0; } }
  function clear() { for (const k of kegs) stow(k); kegs = []; rains = []; told = {}; slow = 0; all = [[], []]; for (const e of A.eng.list) e.quick = 1; for (const m of A.men) { if (m.air && !m.dead) touch(m); m.air = m.darer = null; m.dare = m.proud = m.swift = m.root = 0; } for (const m of A.men) m.aura = m.cry = m.rage = m.shell = m.hex = m.grief = m.down = 0; }
  return { land, hit, take, pace, cool, load, aim, tick, draw, clear, use, left, fell, is, busy: () => kegs.length > 0, any: s => live[s].some(m => is(m) && !m.dead), list: s => live[s].filter(m => is(m) && !m.dead) };
}
