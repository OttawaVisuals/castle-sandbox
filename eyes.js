// Castle sandbox: you play one man yourself: an archer through his eyes, or a fighter from behind his shoulder (blade.js). createEyes is the battle's half: who can be played, how he moves, and arrows that hit whatever is in their way.
// createView is your half: the camera at his eyes, the mouse, keys or fingers, and the bow in your hands. The numbers are in units.js (PLAYER).
import * as THREE from 'three';
import { capture, put, ENGINE, mats, reseed } from './parts.js';
import { MEN, PLAYER, FIGHT, ARCHER, POWERS, RAMS, TOWER, ARMS, OIL } from './units.js';
import { heightAt, grid, cellAt, inside, waterY } from './land.js';
import { N, WALK, nav } from './paths.js';
import { createBlade, createShow } from './blade.js';
import { createRoam } from './roam.js';
import { createArcher } from './archer.js';
import { createGoals } from './goals.js';
import { createSigns } from './signs.js';
import { createArms, createAim } from './weapons.js';
import { createOwn } from './own.js';

const R = (a, b) => a + (b - a) * Math.random(), TAU = Math.PI * 2, TABLE = -3.35;
const PASS = new Set(['torch', 'lantern', 'brazier', 'campfire', 'lamp', 'flag', 'banner', 'home', 'rubble', 'snag', 'pit', 'crater', 'stakes', 'stairs']); // nothing an arrow would stop at
/* Siege engines as something to hit: how wide and how high. */
const BODY = { 1: [1.05, 1.5], 2: [.9, 1.1], 3: [.9, 1.1], 4: [.45, 1.1], 5: [.5, .9], 6: [.45, 1.1], 7: [1.2, 0], 8: [1, 1.5] };

// ---------- the battle's half ----------
/* `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers. */
export function createEyes(A, war, h) {
  const { w } = A, { live, G } = h, news = [] /* what your arrows did, for the view to show */, go = { x: 0, z: 0 } /* where you want to walk */, P = new THREE.Vector3(), D = new THREE.Vector3(), did = (...a) => { goals.did(...a); if (me) { own.did(me, ...a); war.book.deed(me, ...a); } }, blade = createBlade(A, war, h, news, did), bow = createArcher(A, war, h, news, did), roam = createRoam(A, war, h, news), fights = m => blade.fights(m.t), own = createOwn(war, fights, news); let me = null; h.reached = () => own.did(me, 'goal');
  const high = m => !!m.on || (m.k >= N && nav.kind[m.k - N] === WALK), tall = q => q.big ? MEN[q.t].tall || 1.6 : MEN[q.t].hero ? 1.25 : 1.05;
  const can = m => { const g = MEN[m.t].shot; return (g ? !g.fire : fights(m) && !m.post) && !m.dead && !m.e && !m.up && !m.hop && !m.deep && !m.lurk && !m.air && !m.out && (m.on ? !!m.post || !w.covered(w.get(m.on)) : m.k >= 0); };
  const arms = createArms(A, war, h, news, did, { under: (o, d) => under(o, d), tall, roam, bow, PASS, BODY }), goals = createGoals(A, war, h, news, bow, arms);
  /* The one of side s to play: your own man if he is in this battle, else a hero with a bow (the archer captain) before anyone else, then an archer with a good view, high up, near the enemy and not in a fight; or a fighter (sword), a hero first, near the enemy and not up on a tower. */
  function best(s, skip, sword) {
    { const m = own.man(sword); if (m && m !== me && m.s === s && !skip?.has(m) && can(m)) return m; } const foes = live[1 - s].filter(q => !q.dead && !q.up); let out = null, v = -1e9;
    for (const m of live[s]) { if (m === me || skip?.has(m) || fights(m) !== !!sword || !can(m)) continue; let d = 60; for (const q of foes) d = Math.min(d, Math.hypot(q.x - m.x, q.z - m.z)); const n = (MEN[m.t].hero ? 200 : 0) + (high(m) ? 30 : 0) - (m.post ? 8 : 0) - Math.max(d, 6) - (d < 2 ? 25 : 0) + 8 * (m.hp ?? MEN[m.t].hp) / MEN[m.t].hp; const f = sword ? (MEN[m.t].hero ? 14 : 0) - (m.on ? 50 : 0) - Math.max(d, 3) - (MEN[m.t].aid ? 9 : 0) + 8 * (m.hp ?? MEN[m.t].hp) / MEN[m.t].hp : n; if (f > v) { v = f; out = m; } }
    return out;
  }
  function take(m) { leave(); me = m; m.mine = true; own.attach(m); war.book.play(m); arms.set(m); bow.take(m); blade.clear(m); roam.clear(m); m.look = m.a; m.foe = m.shot = m.f = null; m.go = false; news.length = go.x = go.z = 0; }
  function leave() { const m = me; me = null; go.x = go.z = 0; if (!m) return; m.unseen = m.mine = false; arms.set(null); bow.clear(m); blade.clear(m); roam.clear(m); m.cool = R(.4, 1.2); m.hold = war.t + 6; m.blind = 0; if (!m.dead && !m.on && m.k >= 0) { m.hx = m.x; m.hz = m.z; m.go = false; } }

  /* What he does in one step: he goes where you want, looks where you look, and strikes by himself at whoever comes too close. */
  function act(m, i, dt) {
    const sword = fights(m); if (sword) blade.threats(m, dt); bow.tick(m, dt); own.tick(m, dt); goals.tick(m, dt, !sword); if (m.inside > war.t) { m.a = m.ha = m.look; return; } /* on the stairs of a tower */ if (arms.act(m, dt)) { m.a = m.ha = m.look; m.go = false; m.v = 0; m.amp = Math.max(0, m.amp - dt * 6); return; } const l = Math.hypot(go.x, go.z), pace = sword ? blade.haste(m) : PLAYER.pace * bow.pace(m); m.foe = m.shot = null;
    if (m.dash) { const q = m.dash, p = m.on && w.get(m.on); q.t -= dt; if (p) roam.roof(m, p, dt, q.x, q.z, FIGHT.dodge.pace, true); else if (m.k >= 0) { roam.walk(m, dt, q.x, q.z, FIGHT.dodge.pace, true); A.foot(m, dt); } if (q.t <= 0) { m.dash = null; m.v = A.SPEED; } m.a = m.ha = m.look; return blade.tick(m, dt); } if (sword && l > .05 && !m.swing && blade.ladder(m, dt, go.x / l, go.z / l)) return;
    if (m.on) {
      const p = w.get(m.on); if (!p) { m.post = null; m.deep = false; return A.settle(m); } m.amp = Math.max(0, m.amp - dt * 6);
      if (!m.post && l > .05) { roam.roof(m, p, dt, go.x / l, go.z / l, pace); if (m.inside > war.t) return; }
    } else if (l > .05 && !(m.down > war.t)) { roam.walk(m, dt, go.x / l, go.z / l, pace); if (m.inside > war.t) return; A.foot(m, dt); } else h.stand(m, null, dt);
    m.a = m.ha = m.look; if (sword) return blade.tick(m, dt);
    if (m.cool > 0 || m.down > war.t) return; let q = null, b = MEN[m.t].reach + .15; for (const o of live[1 - m.s]) { if (o.dead || o.up || Math.abs(o.x - m.x) > 3 || Math.abs(o.y - m.y) > 1.3 || (o.on || 0) !== (m.on || 0)) continue; const d = Math.hypot(o.x - m.x, o.z - m.z) - o.big; if (d < b) { b = d; q = o; } }
    if (q) { const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz) || 1; h.strike(m, q, dx / d, dz / d); news.push('hand'); }
  }

  // ---------- aiming ----------
  /* What is under the cross when you look from o in direction d: { t how far, x y z, q the enemy }, or null for the sky. */
  function under(o, d) {
    let t = Infinity, who = null; for (const q of live[1 - me.s]) { if (q.dead || q.up || q.deep || q.air) continue; const H = tall(q), x = q.x - o.x, y = q.y + H / 2 - o.y, z = q.z - o.z, s = x * d.x + y * d.y + z * d.z; if (s < .4 || s > t) continue; const ex = x - d.x * s, ey = y - d.y * s, ez = z - d.z * s, r = .32 + q.big * .6; if (ex * ex + ez * ez < r * r && Math.abs(ey) < H / 2 + .08) { t = s; who = q; } }
    /* their siege engines */ for (const e of A.eng.list) { const b = BODY[e.kind]; if (e.s === me.s || e.dead || !b) continue; const H = b[1] || (e.high || 4) + .8, x = e.x - o.x, z = e.z - o.z, f = Math.hypot(d.x, d.z); if (f < .05) continue; const s = (x * d.x + z * d.z) / f; if (s < .5 || Math.abs(x * d.z - z * d.x) / f > b[0]) continue; const k = (s - b[0] * .6) / f, y = o.y + d.y * k; if (k < t && y > e.y && y < e.y + H) { t = k; who = { e }; } }
    const c = w.cast(o, d, p => !PASS.has(p.t), true); if (c && c.t < t - (who?.post ? .9 : who?.e ? .5 : 0)) { t = c.t; who = null; } return t < 400 ? { t, x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t, q: who } : null;
  }
  /* Lets an arrow go from o, pulled back this far (0 to 1), towards what is under the cross: as high as it needs to get there. Too far away, it falls short. */
  function shoot(o, d, pull) {
    const m = me, g = MEN[m.t].shot, v = g.fast * PLAYER.fast * bow.speed(m) * (PLAYER.weak + (1 - PLAYER.weak) * pull), to = under(o, d) || { x: o.x + d.x * PLAYER.sky, y: o.y + d.y * PLAYER.sky, z: o.z + d.z * PLAYER.sky }; let vx = d.x * v, vy = d.y * v, vz = d.z * v;
    { const dx = to.x - o.x, dz = to.z - o.z, dy = to.y - o.y, l = Math.hypot(dx, dz), q = v ** 4 - G * (G * l * l + 2 * dy * v * v); if (l > .5) { const a = Math.atan(q >= 0 ? (v * v - Math.sqrt(q)) / (G * l) : v * v / (G * l)), c = Math.cos(a) * v / l; vx = dx * c; vz = dz * c; vy = Math.sin(a) * v; } }
    h.arrows.push(bow.dress(m, { by: m, free: 1, pull, y0: o.y, burn: g.burn, blunt: g.blunt, size: g.size, bolt: g.pierce, x: o.x + d.x * .2, y: o.y + d.y * .2 - .03, z: o.z + d.z * .2, vx, vy, vz, t: 0, T: 99, s: m.s, Y: 0, hurt: g.hurt, k: war.heroes.hit(m) })); bow.shot(m); m.shotAt = war.t; m.blind = 0; m.lunge = -.6;
  }

  // ---------- your arrows ----------
  const stick = a => { a.t = 0; h.stuck.push(a); return true; };
  /* One step of your arrow. True: it is over. */
  function fly(a, dt) {
    const n = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vy, a.vz) * dt / .4)), e = dt / n;
    for (let i = 0; i < n; i++) {
      const x = a.x, y = a.y, z = a.z; a.t += e; a.x += a.vx * e; a.z += a.vz * e; a.y += a.vy * e - .5 * G * e * e; a.vy -= G * e; const dx = a.x - x, dy = a.y - y, dz = a.z - z, len = Math.hypot(dx, dy, dz) || 1e-5, flat = dx * dx + dz * dz;
      const c = w.trace(P.set(x, y, z), D.set(dx / len, dy / len, dz / len), len, o => !PASS.has(o.t)); let u = c ? c.t / len : 2, q = null, cart = null;
      for (const o of live[1 - a.s]) {
        if (o.dead || o.up || o.deep || o.air || Math.abs(o.x - x) > 2 || Math.abs(o.z - z) > 2) continue; const H = tall(o), k = flat < 1e-6 ? 1 : Math.max(0, Math.min(1, ((o.x - x) * dx + (o.z - z) * dz) / flat)), Y = y + dy * k - o.y;
        if (Math.hypot(x + dx * k - o.x, z + dz * k - o.z) > .3 + o.big * .6 + (o.post && c ? .55 : 0) || Y < -.05 || Y > H) continue; if (o.post ? q : k > u) continue; u = o.post ? Math.min(u, k) : k; q = o; a.head = !o.big && Y > H * .74;
      }
      if (!q) for (const o of A.eng.list) { const b = BODY[o.kind]; if (o.s === a.s || o.dead || !b) continue; const H = b[1] || (o.high || 4) + .8; if (Math.hypot(a.x - o.x, a.z - o.z) < b[0] && a.y > o.y && a.y < o.y + H) { cart = o; break; } }
      if (q) return struck(a, q); if (cart) { land(a, { e: cart }); return stick(a); }
      if (c) { const k = Math.max(0, u - .12 / len); a.x = x + dx * k; a.y = y + dy * k; a.z = z + dz * k; land(a, { o: c.o }); if (!a.burn && ['wall', 'gate', 'round', 'square', 'keep'].includes(c.o.t) && c.o.m !== 1) w.fx().burst(a.x, a.y, a.z, [.05, .05, .05, 0], 'stone', 1, [-a.vx * .04, -a.vz * .04], .4); return stick(a); }
      if (!inside(a.x, a.z)) { if (a.y < TABLE) { a.y = TABLE; return stick(a); } continue; }
      const C = cellAt(a.x, a.z), wat = grid.wat[C]; if (wat) { if (a.y < waterY(wat)) { w.fx().splash(a.x, waterY(wat), a.z, 5); return true; } continue; } const g = heightAt(a.x, a.z); if (a.y < g) { a.y = g + .1; if (a.burn) land(a, {}); return stick(a); }
    }
    return a.t > 9;
  }
  function land(a, q) { const r = a.burn && war.flames.heat(a, q); news.push(r || 'miss'); if (!r) did('miss'); else if (r === 'lit') did('lit', q.e || q.o); }
  /* It met a man. His shield, the roof over him or the wall in front of him may still stop it. */
  function struck(a, q) {
    const l = Math.hypot(a.vx, a.vz) || 1, x = a.vx / l, z = a.vz / l, his = MEN[q.t], face = Math.sin(q.a) * x + Math.cos(q.a) * z, below = a.y0 < q.y - .4;
    const shield = his.block && face < -.2 && !a.head ? (his.block + .1) * (a.bolt ? .5 : 1) * (a.heavy ? ARCHER.heavy.shield : 1) : 0, wall = q.post ? .3 : war.rampart.shelter(q, a.vx, a.vz) || (below && high(q) && !q.hop ? .35 : 0), cart = q.e ? q.e.kind === 1 ? RAMS.roof : q.e.kind === 7 ? TOWER.cover : 0 : 0;
    if (Math.random() < war.cover.of(q, x, z, -a.vy / l) * (a.bolt ? .85 : 1) || Math.random() < shield + wall + cart) { w.fx().burst(q.x - x * .4, q.y + .7, q.z - z * .4, [.1, .2, .1, 0], 'wood', 2, [-x, -z], .5); news.push('stop'); did('miss'); return true; }
    q.was = q.e; h.harm(q, R(...a.hurt) * a.k * PLAYER.hit * (PLAYER.weak + (1 - PLAYER.weak) * a.pull) * (a.head ? PLAYER.head : 1) * (a.bolt ? his.arm[1] > .3 ? a.bolt : 1 : a.heavy ? 1 : Math.max(.2, 1 - his.arm[1] * (a.blunt || 1))), x, z, 'arrow', a.by); did('hit', q, a.head ? 'head' : ''); if (q.dead) did('down', q, a.head ? 'head' : 'arrow');
    if (a.burn && !q.dead) w.fx().lick(q.x, q.y + .6, q.z, .2, .4); news.push(q.dead ? a.head ? 'headkill' : 'kill' : a.head ? 'head' : 'hit'); return true;
  }
  const unit = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  /* What is left of harm to your man. */
  const took = (m, dmg, dx, dz) => (bow.felt(...unit(dx, dz)), fights(m)) ? blade.took(m, dmg, dx, dz) : dmg * (MEN[m.t].hero ? PLAYER.hero : PLAYER.take);
  /* How far the camera can go from o in direction d, up to len, before something is in its way. */
  const room = (o, d, len) => { const c = w.trace(o, d, len, q => !PASS.has(q.t)); return c ? c.t : len; };
  return { bow, goals, arms, own, did, warned: (o, q) => blade.warned(o, q), dash: (x, z) => blade.dash(me, x, z), kick: () => blade.kick(me), guard: on => blade.guard(me, on), get me() { return me; }, go, news, fights, took, room, swing: k => blade.swing(me, k), way: m => blade.way(m), floor: (x, z) => inside(x, z) ? heightAt(x, z) : TABLE, can, high, best, take, leave, act, doors: () => roam.doors(me, !fights(me)), pass: q => roam.go(me, q), under, shoot, fly, runs: s => h.runs(s), ok: m => !m.dead && !m.e && !m.deep && (fights(m) || (!m.up && !m.hop && !m.air)) };
}

// ---------- your half ----------
const SPEAR = 14, TORCH = 52, SLING = 28, WORDS = { hit: 'Hit', head: 'Head shot', kill: 'Down!', headkill: 'Head shot, down!', stop: 'Shield', warm: 'It is getting hot', lit: 'It burns!', parry: 'Blocked', gate: '', perfect: 'Perfect block! Strike now', dodge: 'Dodged', kick: 'Kicked over', off: 'Over the edge!', ladder: 'You push the ladder', big: 'Too heavy to kick', stone: 'Stone hit', stonekill: 'Stone hit, down!' }, GREEN = new Set([24, 51]);
/* What you see of yourself: made of the same parts as everything else, very close to the camera. x right, y up, -z forward. */
function gear(t, side) {
  const g = THREE, root = new THREE.Group(), cloth = side ? 0x4a6386 : 0x9a4238, skin = GREEN.has(t) ? 0x74824c : 0x6a4a34, shot = MEN[t].shot, kind = shot.pierce ? 'crossbow' : t === SPEAR || t === TORCH || t === SLING ? 'hand' : 'bow';
  const make = fn => { reseed(71); const o = new THREE.Group(); for (const [k, geo] of Object.entries(capture(fn))) { const m = new THREE.Mesh(geo, mats[k]); m.frustumCulled = false; m.receiveShadow = true; o.add(m); } return o; }, P = (geo, c, x, y, z, rx = 0, ry = 0, rz = 0) => put('paint', geo, x, y, z, { c, rx, ry, rz });
  const B = (a, b, c) => new g.BoxGeometry(a, b, c), Y = (a, b, h, n = 8) => new g.CylinderGeometry(a, b, h, n), C = (r, h, n = 6) => new g.ConeGeometry(r, h, n);
  /* A sleeve with a hand at the end: from the elbow (x y z, behind you) to the hand at 0 0 0. */
  const arm = (x, y, z, n = 1) => { const l = Math.hypot(x, y, z), v = new g.Vector3(x, y, z).normalize(), q = new g.Quaternion().setFromUnitVectors(new g.Vector3(0, 1, 0), v), e = new g.Euler().setFromQuaternion(q, 'YXZ'); const at = (u, r0, r1, L, c) => P(Y(r1 * n, r0 * n, L, 9), c, x / l * u, y / l * u, z / l * u, e.x, e.y, e.z); at(l * .62, .075, .12, l * .8, cloth); at(l * .12, .04, .046, l * .24, skin); at(l * .25, .062, .07, .1, 0x4a3420); P(new g.SphereGeometry(.058 * n, 9, 7), skin, 0, 0, 0); for (const i of [-1, 0, 1]) P(new g.SphereGeometry(.026 * n, 7, 5), skin, -.012 * n, i * .036 * n, -.046 * n); P(new g.SphereGeometry(.024 * n, 7, 5), skin, .04 * n, .045 * n, -.02 * n); };
  const fire = (x, y, z, s = 1) => { put('flame', C(.05 * s, .2 * s), x, y + .07 * s, z, { c: 0xff7a1f }); put('flame', C(.03 * s, .13 * s), x + .012 * s, y + .05 * s, z + .012 * s, { c: 0xffd060 }); };
  const o = { root, kind, str: [], t };
  if (kind === 'bow') {
    const fine = MEN[t].hero || t === 9, wood = GREEN.has(t) ? 0x4a3b2c : fine ? 0x8a5a30 : 0x7a5535;
    o.bow = make(() => { P(B(.032, .2, .045), 0x3d2c1d, 0, 0, 0); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y0 = .09 + i * .088, y1 = y0 + .09, f = y => .17 * (y / .62) ** 2, a = Math.atan2(f(y1) - f(y0), y1 - y0); P(B(.027 - i * .0022, .1, .022 - i * .0014), i % 5 === 4 ? 0xdcb95a : wood, 0, s * (y0 + y1) / 2, (f(y0) + f(y1)) / 2, s * a); } });
    o.left = make(() => arm(-.2, -.62, .5, .72)); o.left.position.set(-.006, -.03, .03); o.right = make(() => arm(.42, -.4, .4, .72)); for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new g.CylinderGeometry(.0018, .0018, 1, 4), new THREE.MeshBasicMaterial({ color: 0x8f8570 })); s.frustumCulled = false; o.str.push(s); root.add(s); }
    o.arrow = make(() => { ENGINE.arrow(); if (shot.burn) { P(new g.SphereGeometry(.03, 7, 5), 0x2a2420, 0, 0, .3); fire(0, 0, .33, .8); } }); o.arrow.rotation.y = Math.PI; root.add(o.bow, o.left, o.right, o.arrow);
  } else if (kind === 'crossbow') {
    o.bow = make(() => { P(B(.075, .085, .95), 0x6b4a2b, 0, -.05, .1); P(B(.05, .02, .6), 0x4a3420, 0, 0, -.05); P(B(.09, .13, .22), 0x6b4a2b, 0, -.08, .6); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) P(B(.14, .045 - i * .005, .05), 0x8b9094, s * (.07 + i * .125), 0, -.34 + .016 * i * i, 0, -s * .09 * i); P(new g.TorusGeometry(.07, .014, 5, 10), 0x8b9094, 0, -.05, -.46); });
    o.left = make(() => arm(-.3, -.42, .5)); o.left.position.set(-.03, -.11, -.12); o.right = make(() => arm(.34, -.4, .5)); o.right.position.set(.02, -.13, .38); for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new g.CylinderGeometry(.0035, .0035, 1, 4), new THREE.MeshBasicMaterial({ color: 0x8f8570 })); s.frustumCulled = false; o.str.push(s); root.add(s); }
    o.arrow = make(() => ENGINE.arrow()); o.arrow.rotation.y = Math.PI; o.arrow.scale.setScalar(.62); root.add(o.bow, o.left, o.right, o.arrow);
  } else {
    o.right = make(() => arm(.24, -.5, .5, .8)); o.arrow = make(() => { if (t === SPEAR) { P(Y(.014, .014, 1.35, 6), 0x9a7448, 0, 0, -.1, g.MathUtils.degToRad(90)); P(C(.035, .16, 5), 0xc9ced2, 0, 0, -.85, -Math.PI / 2); P(B(.05, .05, .1), cloth, 0, 0, -.66); } else if (t === SLING) P(new g.SphereGeometry(.06, 7, 5), 0x8d867d, 0, .08, -.03); else { P(Y(.02, .024, .36, 6), 0x7a5b3c, 0, .07, 0); P(Y(.04, .028, .1, 7), 0x2a2420, 0, .27, 0); fire(0, .31, 0, 1.15); } }); root.add(o.right, o.arrow);
  }
  /* The special arrows, made when they are first taken. */
  o.darts = { plain: o.arrow }; o.dart = k => { if (o.load === k || kind === 'hand') return; o.load = k; const a = o.darts[k] ??= (() => { const a = make(() => { ENGINE.arrow(); if (k === 'fire') { P(new g.SphereGeometry(.03, 7, 5), 0x2a2420, 0, 0, .3); fire(0, 0, .33, .8); } else { P(C(.042, .15, 4), 0x42474d, 0, 0, .4, Math.PI / 2); P(Y(.02, .02, .09, 6), 0x8b9094, 0, 0, .3, Math.PI / 2); } }); a.rotation.y = Math.PI; a.scale.copy(o.arrow.scale); root.add(a); return a; })(); o.arrow.visible = false; o.arrow = a; };
  root.scale.setScalar(.3); return o;
}
/* E: the battle's half. h: what the page lends: camera, controls, scene, cast, lens(angle) sets how wide you look, calm, touch() and so on. */
export function createView(E, h) {
  const { camera, controls, scene, army } = h, $ = id => document.getElementById(id), sight = $('sight'), cross = $('cross'), word = $('crossword'), eye = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), eye0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), keys = new Set(), kits = new Map();
  let gun = null /* the weapon he works */, off = null /* the weapon he is running to */, slow = .75 /* seconds the camera takes to get to him */, fov0 = 28, lag = 1 /* the pale end of the health bar */, warned = false, aim = null, dark = 0, leap = false /* he came through a tower: the view follows at once, after a dark moment */, on = false, yaw = 0, pitch = 0, pull = 0, busy = 0, held = false, close = false, blend = 0, fov = 62, fall = 0, back = null, kit = null, locked = false, free = false /* the browser gives no pointer lock: then the view follows the mouse as it is */, was = '', hp = 0, tally = null, seen = new Set(), edge = null, frames = 0, flash = 0, lean = 0, raise = 0, loosed = 0, pad = null, sent = 0, step = 0 /* seconds he still walks to the edge by himself */, sword = false /* he fights hand to hand */, hold = 0 /* seconds the button is down */, blow = null /* a blow that waits for the last one to be over */, span = 3, back2 = FIGHT.behind, whither = null /* where the fight is */, veil = [], show = null, signs = null, low = false /* the Duck button is down */, seen1 = null /* whom you look at */;
  const SAY = { 4: ['Scorpion. Aim and click: the bolt goes through several men in a row.', 'Scorpion. Drag to aim, tap Shoot: the bolt goes through several men in a row.'], 5: ['Small catapult. The ring shows where the stone lands. Click to throw, and aim ahead of men who walk.', 'Small catapult. The ring shows where the stone lands. Tap Throw, and aim ahead of men who walk.'], 6: ['Hot oil. Put the ring on those at the foot of the wall and click to pour.', 'Hot oil. Put the ring on those at the foot of the wall and tap Pour.'] };
  const g = () => MEN[E.me.t].shot, pace = () => (g().cool[0] + g().cool[1]) / 2 * army.war.heroes.load(E.me), ease = k => k * k * (3 - 2 * k), ahead = () => dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

  // ---------- in and out ----------
  /* side: whose men. one: the man you want, if he can be played. fight: a fighter, not an archer. Returns what is wrong, or nothing. */
  function enter(side, one, fight) {
    const W = army.war; if (!W.on || on) return ''; const m = one && E.can(one) ? one : E.best(side, null, fight); if (!m) return fight ? 'There is nobody you could play right now who fights hand to hand. Riders, big creatures and crews cannot be played.' : 'There is no archer you could play right now. He has to stand on the ground, on a wall, on a tower or at a window.';
    E.goals.clear(); signs ??= createSigns(E, h); aim ??= createAim(scene); on = true; back = { p: camera.position.clone(), t: controls.target.clone() }; controls.enabled = false; document.body.classList.add('eyes'); sight.hidden = false; tally = { shots: 0, hits: 0, blows: 0, down: 0 }; seen = new Set(); free = false; h.start(); be(m); grab(); return '';
  }
  /* Turns to where the nearest enemies are. */
  function face(m) {
    const foes = army.men.filter(q => q.s !== m.s && !q.dead && !q.up).map(q => [Math.hypot(q.x - m.x, q.z - m.z), q]).sort((a, b) => a[0] - b[0]).slice(0, 12); if (foes.length) { const X = foes.reduce((a, [, q]) => a + q.x, 0) / foes.length - m.x, Z = foes.reduce((a, [, q]) => a + q.z, 0) / foes.length - m.z, Y = foes.reduce((a, [, q]) => a + q.y, 0) / foes.length - m.y - 1; yaw = Math.atan2(X, Z); pitch = Math.max(-.5, Math.min(.5, Math.atan2(Y, Math.hypot(X, Z)))); } else { yaw = m.a; pitch = -.15; }
  }
  /* Looks through the eyes of m from now on. */
  function be(m) {
    if (E.me) E.me.unseen = false; lift(); E.take(m); gun = off = null; slow = .75; fov0 = camera.fov; aim.hide(); document.body.classList.remove('arms'); lag = (m.hp ?? MEN[m.t].hp) / MEN[m.t].hp; warned = false; sword = E.fights(m); hold = 0; blow = null; close = false; span = FIGHT.behind; document.body.classList.toggle('sword', sword); low = false; seen1 = null; label(); $('duck').textContent = sword ? 'Dodge' : 'Duck'; $('third').textContent = sword ? 'Kick' : 'Stone'; (show ??= createShow(scene)).hide(); seen.add(m); blend = fall = pull = busy = lean = raise = dark = 0; leap = false; $('dark').style.opacity = $('hurt').style.opacity = 0; held = false; q0.copy(camera.quaternion); eye0.copy(camera.position); eye.copy(camera.position); hp = m.hp ?? MEN[m.t].hp; was = '';
    face(m);
    step = m.post || !E.high(m) ? 0 : m.on ? 1.3 : .4; if (m.post) { yaw = m.post.a; pitch = Math.min(pitch, -.1); } if (sword) { pitch = Math.max(-.5, Math.min(-.27, pitch)); whither = E.way(m); yaw = whither ?? yaw; } if (kit) scene.remove(kit.root); kit = null; if (!sword) { const key = m.t + '/' + m.s; if (!kits.has(key)) kits.set(key, gear(m.t, m.s)); kit = kits.get(key); kit.root.visible = false; scene.add(kit.root); } ring(0); say2();
  }
  const label = () => { $('loose').textContent = gun ? { 4: 'Shoot', 5: 'Throw', 6: 'Pour' }[gun.kind] : sword ? 'Strike' : 'Shoot'; $('nexteye').firstChild.data = gun ? 'Next weapon' : 'Next man'; };
  const me1 = m => m.own ? E.own.title(m) : an(MEN[m.t].n), say2 = () => { const m = E.me, hero = MEN[m.t].hero; if (sword) return h.say(h.touch() ? `You are ${me1(m)}. Drag to look round. Tap Strike to hit, hold it for a heavy blow. Raise the shield just as a blow lands, and he reels.` : `You are ${me1(m)}. Click: strike. Hold and let go: heavy blow. Right button: ${MEN[m.t].block >= .1 ? 'shield' : 'block'}; just as a blow lands it throws him back. Shift: quick step. T: kick. W A S D: walk. F and C: up and down a tower. V: work a weapon.${hero ? ` G: ${POWERS[hero].n.toLowerCase()}.` : ''}`); h.say(h.touch() ? `You are ${me1(m)}. Drag to look round. Hold Shoot, let go and the arrow flies. Hold Duck to hide behind the stone. Stone drops one on who is below.${!E.high(m) && m.s === army.war.holder ? ' You are in the yard: walk to a tower to get up.' : ''}` : `You are ${me1(m)}. ${g().pierce ? 'Click to shoot' : 'Hold the left button to draw, let go to shoot'}. Right button: look closer. Hold Shift: duck. R: other arrow. T: drop a stone. W A S D: walk, also through towers. F and C: up and down. V: work a weapon.${!E.high(m) && m.s === army.war.holder ? ' You are in the yard: press F next to a tower to get up.' : ''}${hero ? ` G: ${POWERS[hero].n.toLowerCase()}.` : ''}`); };
  const an = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n[0].toLowerCase() + n.slice(1);
  function leave(text) {
    if (!on) return; on = false; gun = off = null; aim.hide(); E.leave(); document.body.classList.remove('eyes', 'sword', 'arms'); lift(); show.hide(); signs.off(); sight.hidden = true; if (kit) scene.remove(kit.root); kit = null; keys.clear(); held = false; controls.enabled = true; if (document.pointerLockElement === sight) document.exitPointerLock(); locked = false; h.end(back); back = null; if (text) h.say(text);
  }
  function next(text) { const s = E.me.s; let m = E.best(s, seen, sword); if (!m && seen.size > 1) { const now = E.me; seen = new Set([now]); m = E.best(s, seen, sword); } if (!m && E.me.dead) m = E.best(s, seen, !sword); if (!m) return E.me.dead || text ? leave(text || 'You have nobody else left to play.') : h.say('There is nobody else like him you could play right now.'); be(m); }
  /* Shows those again who stood in the way of the camera. */
  function lift() { for (const q of veil) q.unseen = false; veil.length = 0; }

  // ---------- mouse, keys, fingers ----------
  function grab() { if (h.touch() || free || locked || !sight.requestPointerLock) return; try { const p = sight.requestPointerLock(); p?.catch?.(() => { if (++sent > 1) free = true; }); } catch { free = true; } }
  document.addEventListener('pointerlockchange', () => { const now = document.pointerLockElement === sight; if (!now && locked && on) { locked = false; return leave(); } locked = now; sent = 0; });
  const turn = (x, y) => { const k = PLAYER.mouse * fov / 62; yaw -= x * k; pitch = sword ? Math.max(-1.15, Math.min(.5, pitch - y * k)) : Math.max(-1.45, Math.min(1.2, pitch - y * k)); const p = E.me?.post; if (p) { const d = Math.atan2(Math.sin(yaw - p.a), Math.cos(yaw - p.a)); yaw = p.a + Math.max(-1.3, Math.min(1.3, d)); } };
  const press = () => { if (!on || fall) return; held = true; if (off) return; if (gun) { if (!army.war.paused) E.arms.fire(); return; } if (sword) { hold = 0; return; } if (g().pierce && !busy && !army.war.paused && !E.bow.down(E.me)) shoot(1); }, release = () => { if (!on || !held) return; held = false; if (gun || off) return; if (sword) { const k = (hold - FIGHT.hold[0]) / FIGHT.hold[1]; hold = E.me.wind = 0; if (!army.war.paused) blow = { k: k > .05 ? Math.min(1, k) : 0, t: .4 }; return; } if (g().pierce) return; if (pull > .18 && !army.war.paused) shoot(pull); pull = 0; };
  function shoot(k) { ahead(); E.shoot(camera.position, dir, k); tally.shots++; busy = pace() * (g().pierce ? PLAYER.click : PLAYER.nock); loosed = .22; }
  const fingers = new Map();
  sight.addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch') { fingers.set(ev.pointerId, [ev.clientX, ev.clientY]); sight.setPointerCapture(ev.pointerId); return; } if (!locked && !free) { sent++; grab(); if (ev.button === 0 && sent < 2) return; } if (ev.button === 0) press(); else if (ev.button === 2) close = true; });
  sight.addEventListener('pointermove', ev => { const f = fingers.get(ev.pointerId); if (f) { turn((ev.clientX - f[0]) * 1.5, (ev.clientY - f[1]) * 1.5); f[0] = ev.clientX; f[1] = ev.clientY; return; } if (ev.pointerType === 'touch') return; edge = locked ? null : [ev.clientX / innerWidth, ev.clientY / innerHeight]; turn(ev.movementX, ev.movementY); });
  sight.addEventListener('pointerup', ev => { fingers.delete(ev.pointerId); if (ev.pointerType === 'touch') return; if (ev.button === 0) release(); else if (ev.button === 2) close = false; }); sight.addEventListener('pointercancel', ev => fingers.delete(ev.pointerId)); sight.addEventListener('pointerleave', () => edge = null); sight.addEventListener('contextmenu', ev => ev.preventDefault());
  sight.addEventListener('wheel', ev => { ev.preventDefault(); if (sword) back2 = Math.max(1.8, Math.min(5.5, back2 * (ev.deltaY < 0 ? .88 : 1.14))); else close = ev.deltaY < 0; }, { passive: false });
  { // for fingers: a button that draws the bow, and that you can aim with while you hold it, and a pad to walk
    const b = $('loose'), p = $('pad'); let l = null, f = null; b.addEventListener('pointerdown', ev => { l = [ev.clientX, ev.clientY]; b.setPointerCapture(ev.pointerId); press(); }); b.addEventListener('pointermove', ev => { if (!l) return; turn((ev.clientX - l[0]) * 1.5, (ev.clientY - l[1]) * 1.5); l = [ev.clientX, ev.clientY]; }); b.addEventListener('pointerup', () => { l = null; release(); }); b.addEventListener('pointercancel', () => { l = null; held = false; pull = 0; }); b.addEventListener('contextmenu', ev => ev.preventDefault());
    const at = ev => { const r = p.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 2 - 1, y = (ev.clientY - r.top) / r.height * 2 - 1, d = Math.hypot(x, y), k = d > 1 ? 1 / d : 1; pad = d > .2 ? [x * k, -y * k] : null; p.firstElementChild.style.transform = `translate(${x * k * 30}px, ${y * k * 30}px)`; }, off = () => { f = pad = null; p.firstElementChild.style.transform = ''; };
    const u = $('shield'), down = () => close = true, upp = () => close = false; u.addEventListener('pointerdown', ev => { u.setPointerCapture(ev.pointerId); down(); }); u.addEventListener('pointerup', upp); u.addEventListener('pointercancel', upp); u.addEventListener('contextmenu', ev => ev.preventDefault());
    p.addEventListener('pointerdown', ev => { E.arms.drop(); f = ev.pointerId; p.setPointerCapture(f); at(ev); }); p.addEventListener('pointermove', ev => { if (f === ev.pointerId) at(ev); }); p.addEventListener('pointerup', off); p.addEventListener('pointercancel', off);
  }
  /* The buttons that take you up and down where you are. */
  /* The camera goes from where it is now to his new place in so many seconds. */
  const shift = t => { eye0.copy(camera.position); q0.copy(camera.quaternion); fov0 = camera.fov; blend = 0; slow = t; held = false; pull = hold = 0; blow = null; };
  /* Work the weapon he stands at, or let go of it. With none near he runs to the nearest one. */
  const use = () => {
    if (fall || off || army.war.paused) return; const m = E.me, r = E.arms.use(m); if (r) return h.say(r, true); if (r !== undefined) return; run();
  }, run = () => { const m = E.me, e = E.arms.next(m); if (!e) return h.say(m.s !== army.war.holder ? 'Only the men of the castle have weapons on their walls.' : gun ? 'There is no other weapon.' : 'There is no weapon here. Scorpions, small catapults and hot oil are under Troops, a drawbridge and a bell tower under Castle.', true); const T = E.arms.run(m, e); if (typeof T === 'string') return h.say(T, true); off = e; gun = null; aim.hide(); document.body.classList.remove('arms'); label(); m.post = null; shift(T); face(m); h.say(`You run to the ${E.arms.name(e)}.`); };
  const wrap = () => { if (fall) return; const no = E.own.bind(E.me); if (no) h.say(no, true); };
  $('use').onclick = () => { $('use').blur(); use(); }; $('wrap').onclick = () => { $('wrap').blur(); wrap(); };
  const word2 = (id, t) => { const b = $(id); if (b.hidden !== !t) b.hidden = !t; if (t && b.firstChild.data !== t) b.firstChild.data = t; };
  const tip = () => { { const m = E.me, n = fall || off ? null : gun ? { text: 'Let go' } : E.arms.near(m) || (e => e && { text: `To the ${E.arms.name(e)}` })(E.arms.next(m)); word2('use', n?.text || ''); word2('wrap', !fall && m.wraps > 0 ? `Bandage${m.wraps > 1 ? ' ' + m.wraps : ''}` : ''); } const q = fall || gun || off ? {} : E.doors(); for (const k of ['up', 'down']) { const b = $('go' + k), t = q[k]?.text || ''; if (b.hidden !== !t) b.hidden = !t; if (t && b.firstChild.data !== t) b.firstChild.data = t; } };
  const stairs = k => { if (fall || off || army.war.paused) return; E.arms.drop(); const q = E.doors(), to = q[k] || (k === 'up' ? q.down : null); if (to) { if (E.pass(to) && to !== q.down) { face(E.me); if (E.me.post) { yaw = E.me.post.a; pitch = Math.min(pitch, -.1); } } } else if (!(E.me.inside > army.war.t)) h.say('There is no door here. Stand next to a tower or a house.', true); };
  /* The quick step of a fighter goes where he walks; the archer ducks as long as the key is down. */
  const dodge = () => { if (!fall && !gun && !off && !army.war.paused) E.dash(E.go.x, E.go.z); }, third = () => { if (fall || gun || off || army.war.paused) return; if (sword) return E.kick(); const no = E.bow.toss(E.me); if (no) h.say(no, true); }, swap = () => { if (fall || sword || gun || off) return; if (!E.bow.turn(E.me)) h.say(E.bow.kinds(E.me).length > 1 ? 'You have no special arrows left. A goal you reach gives you more.' : 'He has only one kind to throw.', true); else if (!g().pierce) { pull = 0; busy = Math.max(busy, pace() * PLAYER.nock); } };
  { const d = $('duck'), up = () => low = false; d.addEventListener('pointerdown', ev => { d.setPointerCapture(ev.pointerId); sword ? dodge() : low = true; }); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up); d.addEventListener('contextmenu', ev => ev.preventDefault()); $('third').addEventListener('pointerdown', third); $('arrows').onclick = () => { $('arrows').blur(); swap(); }; }
  const power = () => { if (!MEN[E.me.t].hero || fall) return; const no = army.war.heroes.use(E.me); if (no) h.say(no, true); };
  const another = () => { if (fall || off) return; gun ? run() : next(); }; $('nexteye').onclick = () => { $('nexteye').blur(); another(); }; $('closer').onclick = () => { $('closer').blur(); close = !close; $('closer').setAttribute('aria-pressed', close); }; $('outeye').onclick = () => leave(); for (const k of ['up', 'down']) $('go' + k).onclick = () => { $('go' + k).blur(); stairs(k); };
  addEventListener('keydown', ev => {
    if (!on || document.querySelector('dialog[open]')) return; const k = ev.key.toLowerCase(); if (ev.ctrlKey || ev.metaKey || ev.altKey || k === ' ' || '124'.includes(k) || k === 'tab' || k === 'enter') return; ev.stopImmediatePropagation(); if ('wasd'.includes(k) || k.startsWith('arrow')) { if (gun && !ev.repeat) E.arms.drop(); keys.add(k); ev.preventDefault(); } else if (ev.repeat) return; else if (k === 'shift' || k === 'x') { keys.add(k); if (sword) dodge(); } else if (k === 't') third(); else if (k === 'r') swap(); else if (k === 'escape' || k === 'e') leave(); else if (k === 'q') another(); else if (k === 'v') use(); else if (k === 'b') wrap(); else if (k === 'f') stairs('up'); else if (k === 'c') stairs('down'); else if (k === 'g') power();
  }, true);
  addEventListener('keyup', ev => keys.delete(ev.key.toLowerCase()), true); addEventListener('blur', () => { low = false; keys.clear(); held = close = false; pull = 0; });

  // ---------- what you see ----------
  const ring = (k, warm) => { cross.style.setProperty('--gap', `${Math.round(15 - 11 * k)}px`); cross.style.setProperty('--load', warm ?? 0); };
  function tell(what) {
    if (typeof what === 'object') { if (what.down) tally.down += what.down; if (!what.say) return; word.textContent = what.say; word.className = what.good ? 'good' : what.dull ? 'dull' : ''; word.style.opacity = 1; flash = what.good ? 1.5 : .9; if (!what.dull) { cross.classList.remove('hit'); void cross.offsetWidth; cross.classList.add('hit'); } return; }
    if (what === 'goaldone') { signs.done(); return; } if (what === 'stairs') { dark = 1; leap = true; lean = 0; tip(); return; }
    const good = ['kill', 'headkill', 'stonekill', 'off', 'perfect'].includes(what), count = ['hit', 'head', 'warm', 'lit', 'kill', 'headkill'].includes(what), hit = good || count || what === 'stone' || what === 'kick'; if (count) tally[sword ? 'blows' : 'hits']++; if (good && what !== 'off' && what !== 'perfect') tally.down++; if (!WORDS[what]) return; word.textContent = WORDS[what]; word.className = good || what === 'lit' ? 'good' : hit ? '' : 'dull'; word.style.opacity = 1; flash = good ? 1.1 : .7; if (hit) { cross.classList.remove('hit'); void cross.offsetWidth; cross.classList.add('hit'); }
  }
  /* The string from one end of the bow to the hand and on to the other end. */
  function strings(a, b, n) { kit.str.forEach((s, i) => { const e = i ? b : a; v.subVectors(n, e); s.position.copy(e).addScaledVector(v, .5); s.scale.set(1, v.length() || 1e-4, 1); s.quaternion.setFromUnitVectors(UP, v.normalize()); }); }
  const e0 = new THREE.Vector3(), e1 = new THREE.Vector3(), nock = new THREE.Vector3();
  function hands(dt, walk, now) {
    const o = kit.root, k = ease(pull), click = kit.kind === 'crossbow', wait = click ? Math.min(1, busy / .5) : 0; raise += ((held || pull > 0 || (click && !wait) ? 1 : loosed > 0 ? .9 : .35) - raise) * Math.min(1, dt * 11); loosed = Math.max(0, loosed - dt); const bob = h.calm() ? 0 : Math.sin(now * .011) * .012 * walk, r = ease(Math.max(0, Math.min(1, raise)));
    kit.dart(E.bow.loaded(E.me)); const have = busy < pace() * PLAYER.nock * .5 || (click && busy < .45); kit.arrow.visible = have; let x, y, z, rz = 0, rx = 0;
    if (kit.kind === 'bow') {
      x = .3 - .12 * r; y = -.5 + .25 * r; z = -1.12; rz = -.62 + .3 * r; kit.bow.scale.set(1, 1 - .07 * k, 1 + 1.25 * k); const tip = .17 * (.62 / .62) ** 2 * (1 + 1.25 * k), Y = .615 * (1 - .07 * k); nock.set(0, 0, .17 + .3 * k); strings(e0.set(0, Y, tip), e1.set(0, -Y, tip), nock); kit.arrow.position.set(.02, .012, nock.z - .36); kit.right.visible = have && (held || pull > 0 || raise > .6); kit.right.position.set(.03, -.01, nock.z + .03);
    } else if (click) { const w = Math.min(1, wait * 1.2); x = .2 - .1 * r; y = -.27 - .1 * w; z = -.84; rx = -.3 * w; nock.set(0, .01, -.28 + (busy ? .3 * (1 - Math.min(1, busy / (pace() * PLAYER.click))) : .3)); strings(e0.set(-.46, 0, -.2), e1.set(.46, 0, -.2), nock); kit.arrow.position.set(0, .03, -.18); if (loosed > 0) z += .09 * loosed / .22; }
    else { const t = loosed / .22; x = .36 - .1 * t; y = -.36 + .1 * k + .05 * r; z = -.98 + .2 * k - .45 * t; rx = .28 * k - .8 * t; kit.arrow.position.set(0, .02, 0); }
    o.position.set(x, y + bob, z).multiplyScalar(.3).applyQuaternion(camera.quaternion).add(camera.position); o.quaternion.copy(camera.quaternion).multiply(q1.setFromEuler(new THREE.Euler(rx, 0, rz))); o.visible = blend > .55 && !fall;
  }
  /* Runs before every picture. */
  function frame(dt, now) {
    if (!on) return; const W = army.war, m = E.me; if (!W.on) return leave(); const s = W.paused ? 0 : dt * W.speed, calm = h.calm(); frames++;
    if (!fall && m.dead) { fall = .001; pull = hold = 0; held = false; blow = null; off = null; E.arms.drop(); if (gun) pitch = Math.max(pitch, -.25); aim.hide(); if (kit) kit.root.visible = false; h.say(m.own && E.own.lost.length ? `${E.own.lost.at(-1).name} has fallen and is gone for good.` : `Your ${MEN[m.t].n.toLowerCase()} has fallen.`, true); $('hurt').style.opacity = .55; }
    if (fall) { if ((fall += dt) > 1.7) { $('hurt').style.opacity = 0; return next(`Your ${MEN[m.t].n.toLowerCase()} has fallen, and there is nobody else to play. ${score()}`); } }
    else if (E.runs(m.s)) return leave(`Your side runs. ${score()}`); else if (!E.ok(m)) return next();
    // where you want to go
    const has = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0, S0 = has('w', 'arrowup') - has('s', 'arrowdown'), F = pad ? pad[1] : S0 || (step > 0 ? 1 : 0), S = pad ? pad[0] : has('d', 'arrowright') - has('a', 'arrowleft'), walk = (F || S) && !m.post ? 1 : 0; step = pad || S || S0 || !s ? pad || S || S0 ? 0 : step : step - s; E.go.x = Math.sin(yaw) * F - Math.cos(yaw) * S; E.go.z = Math.cos(yaw) * F + Math.sin(yaw) * S; if (!locked && free && edge) { const e = edge, t = (a, b) => a < .06 ? -1 : a > .94 ? 1 : 0; turn(t(e[0]) * dt * 620, 0); }
    m.look = yaw; if (frames % 8 === 0) tip(); if (dark > 0 || leap) { dark = Math.max(0, dark - dt * 2.4); $('dark').style.opacity = Math.min(1, dark * 1.5); } 
    if (off && !(m.inside > W.t)) { const e = off; off = null; const no = E.arms.take(m, e); if (no) h.say(no, true); }
    if (E.arms.held !== gun) { gun = E.arms.held; document.body.classList.toggle('arms', !!gun); label(); aim.hide(); if (blend >= 1 || !gun) shift(calm ? .01 : .4); if (gun) { m.duck = false; show.hide(); face(m); if (gun.kind === 6) pitch = -1.05; else if (gun.kind === 5) pitch = Math.min(pitch, -.35); h.say(`${SAY[gun.kind][h.touch() ? 1 : 0]}${h.touch() ? '' : ' V: let go. Q: next weapon.'}`); } tip(); }
    if (gun && !fall) return gunner(dt, now, m, calm); if (sword) return shoulder(dt, s, now, m, calm);
    // the bow
    const all = pace(); if (!sword) m.duck = !fall && (low || keys.has('shift') || keys.has('x')); const bent = ease(m.bent || 0); if (bent > .4) pull = 0; if (!fall) { busy = Math.max(0, busy - s); if (held && !busy && bent <= .4 && !g().pierce) pull = Math.min(1, pull + s / (all * PLAYER.draw)); } ring(g().pierce ? busy ? 0 : 1 : pull, g().pierce && busy ? 1 - busy / (all * PLAYER.click) : 0);
    // the camera: his eyes, and on a wall a little forward and up, so the battlement is not in your way
    const tall = m.post ? .86 : E.high(m) ? PLAYER.high : PLAYER.low * (MEN[m.t].hero ? 1.2 : 1), up = tall + (ARCHER.duck[m.post ? 'post' : E.high(m) ? 'high' : 'low'] - tall) * bent, a = m.post ? m.post.a : yaw; let far = m.post ? .5 : E.high(m) && bent < .2 ? PLAYER.lean : 0; if (far && !m.post && frames % 3 === 0) { v.set(m.x, m.y + up, m.z); const c = h.cast(v, to.set(Math.sin(a), 0, Math.cos(a)), o => !['flag', 'banner', 'home'].includes(o.t)); far = c ? Math.max(0, Math.min(far, c.t - .25)) : far; lean += (far - lean) * .5; } else if (!far || m.post) lean = far;
    to.set(m.x + Math.sin(a) * lean, m.y + up - Math.min(1, fall * 1.5) * (up - .2), m.z + Math.cos(a) * lean); blend = Math.min(1, blend + dt / (calm ? .01 : slow)); if (blend < 1) { const k = ease(blend); camera.position.lerpVectors(eye0, to, k); eye.copy(to); } else { const d = eye.distanceTo(to); eye.lerp(to, d > 3 || leap ? 1 : Math.min(1, dt * 13)); leap = false; camera.position.copy(eye); if (walk && !calm) camera.position.y += Math.sin(now * .011) * .018; }
    ahead(); m4.lookAt(camera.position, v.copy(camera.position).add(dir), UP); q1.setFromRotationMatrix(m4); if (fall) q1.multiply(new THREE.Quaternion().setFromAxisAngle(v.set(0, 0, 1), Math.min(1, fall) * 1.1)); blend < 1 ? camera.quaternion.slerpQuaternions(q0, q1, ease(blend)) : camera.quaternion.copy(q1);
    const want = close ? PLAYER.zoom : 62 - 8 * ease(pull), f = blend < 1 ? fov0 + (62 - fov0) * ease(blend) : fov + (want - fov) * Math.min(1, dt * 10); if (Math.abs(f - fov) > .01) { fov = f; h.lens(fov); } controls.target.copy(camera.position).addScaledVector(dir, 12); camera.updateMatrixWorld(); lift(); m.unseen = blend > .5; if (blend >= 1) for (const q of army.men) if (q !== m && !q.unseen && Math.abs(q.y - m.y) < .8 && Math.hypot(q.x - eye.x, q.z - eye.z) < (q.s === m.s ? .78 : .3)) { q.unseen = true; veil.push(q); } /* someone he brushes past would fill the whole view */ hands(dt, walk, now);
    after(dt, m);
  }
  /* The same for one who fights hand to hand: his blows, and the camera behind his shoulder. */
  function shoulder(dt, s, now, m, calm) {
    if (held) hold += s; const wind = held ? Math.max(0, Math.min(1, (hold - FIGHT.hold[0]) / FIGHT.hold[1])) : 0; m.wind = m.swing ? 0 : wind; E.guard(close && !held && !m.swing && !fall); if (blow) { if (E.swing(blow.k)) blow = null; else if ((blow.t -= s) <= 0) blow = null; } ring(0, wind);
    const tall = FIGHT.up * (MEN[m.t].hero ? 1.12 : 1); to.set(m.x, m.y + (fall ? .8 : tall), m.z); blend = Math.min(1, blend + dt / (calm ? .01 : slow)); blend < 1 || leap || eye.distanceTo(to) > 3 ? eye.copy(to) : eye.lerp(to, Math.min(1, dt * 16)); leap = false;
    ahead(); const want = back2 * (MEN[m.t].hero ? 1.12 : 1) + (fall ? Math.min(2.5, fall * 2) : 0); v.copy(dir).multiplyScalar(-want); v.x -= Math.cos(yaw) * FIGHT.side; v.z += Math.sin(yaw) * FIGHT.side; const len = v.length(); v.divideScalar(len); const far = Math.max(.35, Math.min(len, E.room(eye, v, len + .25) - .25)); span = far < span ? far : span + (far - span) * Math.min(1, dt * 5);
    to.copy(eye).addScaledVector(v, span); to.y = Math.max(to.y, E.floor(to.x, to.z) + .28); blend < 1 ? camera.position.lerpVectors(eye0, to, ease(blend)) : camera.position.copy(to);
    m4.lookAt(camera.position, v.copy(camera.position).add(dir), UP); q1.setFromRotationMatrix(m4); blend < 1 ? camera.quaternion.slerpQuaternions(q0, q1, ease(blend)) : camera.quaternion.copy(q1);
    const f = blend < 1 ? fov0 + (54 - fov0) * ease(blend) : fov + (54 + 4 * wind - fov) * Math.min(1, dt * 10); if (Math.abs(f - fov) > .01) { fov = f; h.lens(fov); } controls.target.copy(camera.position).addScaledVector(dir, 12); camera.updateMatrixWorld();
    // whoever stands between the camera and him is not drawn
    lift(); m.unseen = blend >= 1 && span < .8 && !fall; /* a wall right behind him: then you look past him */ if (blend >= 1) { const c = camera.position, X = eye.x - c.x, Y = eye.y - c.y, Z = eye.z - c.z, L = X * X + Y * Y + Z * Z || 1; for (const q of army.men) { if (q === m || q.unseen || Math.abs(q.x - c.x) > 5 || Math.abs(q.z - c.z) > 5) continue; const hi = (q.big ? MEN[q.t].tall || 1.6 : 1.05) * .55, x = q.x - c.x, y = q.y + hi - c.y, z = q.z - c.z, u = Math.max(0, Math.min(1, (x * X + y * Y + z * Z) / L)); if (u < .82 && Math.hypot(x - X * u, z - Z * u) < .34 + q.big * .6 && Math.abs(y - Y * u) < hi + .25) { q.unseen = true; veil.push(q); } }
      for (const q of army.engines.list) { const b = BODY[q.kind]; if (!b || Math.abs(q.x - c.x) > 6 || Math.abs(q.z - c.z) > 6) continue; const H = b[1] || (q.high || 4) + 1.2; for (let i = 0; i < 5; i++) { const u = i * .2; if (Math.hypot(c.x + X * u - q.x, c.z + Z * u - q.z) < b[0] + .25 && c.y + Y * u > q.y - .2 && c.y + Y * u < q.y + H + .25) { q.unseen = true; veil.push(q); break; } } } }
    if (frames % 12 === 0) whither = fall ? null : E.way(m); show.draw(m, yaw, s, whither); after(dt, m);
  }
  /* He works a weapon: the camera is right behind it, a little higher, and the ring shows where it comes down. */
  function gunner(dt, now, m, calm) {
    const W = army.war, [b0, u0] = ARMS.eye[gun.kind], side = E.arms.edge(yaw), low = Math.min(.95, Math.max(0, -pitch)), back = gun.kind === 6 ? -side : b0 * (1 - .5 * low), up = gun.kind === 6 ? u0 : Math.max(u0, Math.min(u0 + 1.9, 1.3 + Math.tan(low) * (back + side - .35))) /* looking down, he rises to see over the battlement */, bolt = gun.kind === 4, load = E.arms.load; if (held && load >= 1 && !W.paused) E.arms.fire(); to.set(gun.x - Math.sin(yaw) * back, gun.y + up, gun.z - Math.cos(yaw) * back); blend = Math.min(1, blend + dt / (calm ? .01 : slow)); if (blend < 1) camera.position.lerpVectors(eye0, to, ease(blend)); else camera.position.copy(to); eye.copy(to);
    ahead(); m4.lookAt(camera.position, v.copy(camera.position).add(dir), UP); q1.setFromRotationMatrix(m4); blend < 1 ? camera.quaternion.slerpQuaternions(q0, q1, ease(blend)) : camera.quaternion.copy(q1); const want = close ? bolt ? PLAYER.zoom : 42 : 60, f = blend < 1 ? fov0 + (60 - fov0) * ease(blend) : fov + (want - fov) * Math.min(1, dt * 10); if (Math.abs(f - fov) > .01) { fov = f; h.lens(fov); } controls.target.copy(camera.position).addScaledVector(dir, 12); camera.updateMatrixWorld();
    lift(); m.unseen = true; for (const q of army.men) if (q !== m && !q.unseen && Math.abs(q.y - gun.y) < 1.5 && Math.hypot(q.x - camera.position.x, q.z - camera.position.z) < .8) { q.unseen = true; veil.push(q); } if (kit) kit.root.visible = false;
    E.arms.look(camera.position, dir, yaw, frames % 2 === 0); aim.show(bolt || blend < .7 ? null : E.arms.spot, gun.kind === 5 ? ARMS.stone.r : OIL.r); ring(bolt && load >= 1 ? 1 : 0, load < 1 ? load : 0); after(dt, m);
  }
  /* His health: a bar that goes from green to red, with a pale end for what he has just lost. */
  const bar = { left: -1, lag: -1, name: '' }; function health(dt, m) {
    const u = Math.max(0, Math.min(1, (m.hp ?? MEN[m.t].hp) / MEN[m.t].hp)), n = Math.ceil(100 * u); lag = u > lag ? u : Math.max(u, lag - dt * .45); if (n !== bar.left) { bar.left = n; $('hleft').style.transform = `scaleX(${u})`; $('hnum').textContent = n; const b = $('health'), low = u < PLAYER.hurt; b.classList.toggle('mid', !low && u < .65); b.classList.toggle('low', low); b.setAttribute('aria-label', `Health ${n} of 100`); } const k = Math.round(lag * 200) / 200; if (k !== bar.lag) { bar.lag = k; $('hlost').style.transform = `scaleX(${k})`; }
    const t = m.own ? E.own.title(m) : MEN[m.t].n; if (t !== bar.name && !fall) $('hname').textContent = bar.name = t; const weak = u < PLAYER.hurt && !fall; sight.classList.toggle('weak', weak); if (weak && !warned) { warned = true; h.say(`You are badly hurt. ${m.wraps > 0 ? h.touch() ? 'Tap Bandage. ' : 'B: bandage. ' : ''}Get away from them: after a few seconds out of harm you recover.`, true); } else if (u > .55) warned = false;
  }
  function after(dt, m) {
    // what happened
    for (const n of E.news.splice(0)) tell(n); if (flash > 0 && (flash -= dt) <= 0) word.style.opacity = 0; if (!sword && frames % 5 === 0 && !fall) { const c = E.under(camera.position, dir); cross.classList.toggle('foe', !!c?.q && (c.q.t !== undefined || E.bow.loaded(m) === 'fire' || !!g().burn)); seen1 = c?.q || null; } signs.draw(dt, yaw, close, sword || !!gun, seen1, !!fall); health(dt, m);
    const left = m.hp ?? MEN[m.t].hp; if (left < hp && !fall) { $('hurt').style.opacity = .5; setTimeout(() => { if (!fall) $('hurt').style.opacity = 0; }, 130); } hp = left;
    const line = score(); if (line !== was) $('mine').textContent = was = line;
  }
  const score = () => sword ? `${tally.blows ? `${tally.blows} ${tally.blows === 1 ? 'blow' : 'blows'} landed, ` : ''}${tally.down} down${won()}` : `${tally.shots ? `${tally.hits} of ${tally.shots} shots hit, ` : ''}${tally.down} down${won()}`, won = () => E.goals.count ? `, ${E.goals.count} ${E.goals.count === 1 ? 'goal' : 'goals'}` : '';
  return { enter, leave, frame, next, get on() { return on; }, get fov() { return fov; }, get me() { return E.me; }, turn, press, release, get look() { return { yaw, pitch, pull, busy, blend, locked, free, sword, hold, span }; }, guard(v) { close = v; }, set look(q) { if (q.yaw !== undefined) yaw = q.yaw; if (q.pitch !== undefined) pitch = q.pitch; } };
}
