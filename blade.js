// Castle sandbox: you play one man who fights hand to hand, seen from behind his shoulder. createBlade is the battle's half (swinging, the shield, hacking at a gate,
// climbing a ladder), createShow draws the ring under him and the stroke of his weapon. The camera and the mouse are in eyes.js, the numbers in units.js (FIGHT).
import * as THREE from 'three';
import { MEN, FIGHT } from './units.js';
import { N, WALK, nav, cx, cz, yAt, under, sees } from './paths.js';
import { inside } from './land.js';

const R = (a, b) => a + (b - a) * Math.random();

/* `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers, news: what happened, for the view to show. */
export function createBlade(A, war, h, news, did) {
  const { w } = A, { live } = h, fights = t => { const g = MEN[t]; return !g.shot && !g.big && !g.charge && !g.low && !g.boom; }, thrusts = t => !!(MEN[t].brace || MEN[t].pike), hero = m => !!MEN[m.t].hero;
  /* Small bright bits where a weapon meets somebody. */
  function spark(o, dx, dz, n, c) { const fx = w.fx(); for (let i = 0; i < n; i++) fx.puff(o.x - dx * .3, o.y + R(.5, .85), o.z - dz * .3, R(.03, .07), fx.shade(c, .1), [R(-1.6, 1.6) - dx, R(.6, 2.6), R(-1.6, 1.6) - dz], R(.2, .4)); }

  // ---------- blows you see coming ----------
  const lifts = [] /* those who have lifted their weapon at him, or who reel */, flying = [] /* those he kicked over an edge */; let hitter = null, kicked = 0;
  const calm = o => { o.lift = null; o.twist = 0; }, stop = o => { const i = lifts.indexOf(o); if (i >= 0) lifts.splice(i, 1); calm(o); };
  /* Man o wants to strike your man q: he lifts his weapon first, and the blow lands a moment later. True: it is taken care of here. */
  function warned(o, q) { if (!fights(q.t) || q.hop || MEN[o.t].charge || o.e) return false; if (o.lift) return true; o.lift = { t: 0, T: FIGHT.warn[o.big ? 1 : 0] * R(.92, 1.12) }; o.cool = o.lift.T + .1; if (!lifts.includes(o)) lifts.push(o); return true; }
  /* He reels for so many seconds: he does nothing, and the next blow hits him much harder. */
  function reel(o, t) { o.reel = war.t + t; o.cool = Math.max(o.cool, t); if (!lifts.includes(o)) lifts.push(o); o.lift = null; }
  function threats(m, dt) {
    for (const o of [...lifts]) {
      if (o.dead || o.up || o.hop || o.air || o.down > war.t) { stop(o); continue; } if (o.reel > war.t) { o.lunge = -.5; o.twist = Math.sin(war.t * 11) * .45; o.cool = Math.max(o.cool, .1); continue; }
      const q = o.lift; if (!q) { o.twist = (o.twist || 0) * Math.max(0, 1 - dt * 12); if (Math.abs(o.twist) < .05) stop(o); continue; } q.t += dt; const u = Math.min(1, q.t / q.T); o.lunge = -.6 * u; o.twist = -.95 * u; o.cool = Math.max(o.cool, .05); if (u < 1) continue;
      o.lift = null; o.twist = .8; const dx = m.x - o.x, dz = m.z - o.z, d = Math.hypot(dx, dz) || .01; o.cool = R(...MEN[o.t].cool) * .6; if (m.dead || m.up || d > MEN[o.t].reach + o.big + .25 || Math.abs(m.y - o.y) > 1.5) { o.lunge = 1; continue; } hitter = o; h.land(o, m, dx / d, dz / d); hitter = null;
    }
    for (const f of [...flying]) { f.t -= dt; if (f.t > 0) { f.o.x += f.x * dt; f.o.z += f.z * dt; } if (!f.o.dead && (f.o.fall > 0 || f.t > -.1)) continue; flying.splice(flying.indexOf(f), 1); if (f.o.dead) { news.push('kill'); did('down', f.o, 'kick'); } }
  }

  // ---------- a quick step, and the kick ----------
  /* A quick step to x z (or back): while it lasts no blow gets him. */
  function dash(m, x, z) {
    if (m.hop || m.up || m.air || m.inside > war.t || m.down > war.t || m.sunk || m.dash || war.t < (m.dashed || 0)) return false; let l = Math.hypot(x, z); if (l < .05) { x = -Math.sin(m.look); z = -Math.cos(m.look); l = 1; } m.dash = { t: FIGHT.dodge.time, x: x / l, z: z / l }; m.dashed = war.t + FIGHT.dodge.every * (m.gift?.step || 1); m.safe = war.t + FIGHT.dodge.safe; m.swing = null; m.wind = 0; m.v = A.SPEED * FIGHT.dodge.pace; w.fx().dust(m.x, m.y + .1, m.z, .3, 2); return true;
  }
  /* Where somebody at o falls to if he is pushed in direction x z: { k the square, x z }, or null if there is no edge. */
  function edge(o, x, z) {
    const most = o.on ? 3.4 : 2.5; for (let r = .6; r <= most; r += .2) { const X = o.x + x * r, Z = o.z + z * r; if (!inside(X, Z)) return null; const k = under(X, Z, o.y - 1.9); if (k >= 0 && yAt(k, X, Z) < o.y - 1.5) return { k, x: X, z: Z }; } return null;
  }
  function over(o, e) { const t = .28; if (o.hop) { const l = o.hop.on, i = l.indexOf(o); if (i >= 0) l.splice(i, 1); o.hop = null; } stop(o); o.on = 0; o.post = o.home = null; o.deep = false; o.task = o.rank = o.foe = o.shot = o.f = null; o.k = e.k; o.top = o.y; o.fall = .01; o.go = false; o.hx = e.x; o.hz = e.z; flying.push({ o, t, x: (e.x - o.x) / t, z: (e.z - o.z) / t }); did('off', o); did('kick', o); news.push('off'); }
  /* A hard kick at who stands in front of him: he falls over, or off the wall. At the top of a ladder it pushes the ladder. */
  function kick(m) {
    if (war.t < kicked || m.hop || m.up || m.air || m.down > war.t || m.sunk) return ''; kicked = war.t + FIGHT.kick.every; m.swing = null; m.wind = 0; m.lunge = .95; war.last = war.t; const sa = Math.sin(m.look), ca = Math.cos(m.look); let q = null, b = 1e9;
    for (const o of live[1 - m.s]) { if (o.dead || o.up || o.deep || o.air || o.fall > 0 || Math.abs(o.y - m.y) > 1.7 || ((o.on || 0) !== (m.on || 0) && !o.hop && !o.post)) continue; const dx = o.x - m.x, dz = o.z - m.z, d = Math.hypot(dx, dz) || .01; if (d > FIGHT.kick.reach + o.big || (d > .45 && (dx * sa + dz * ca) / d < .35)) continue; if (d < b) { b = d; q = o; } }
    const lad = A.eng.list.find(e => e.kind === 0 && e.st === 'up' && e.s !== m.s && Math.hypot(e.site.tx - m.x, e.site.tz - m.z) < 1.7 && Math.abs(e.site.top - m.y) < 1.2); if (lad && (!q || q.hop)) { lad.push = (lad.push || 0) + FIGHT.kick.ladder; news.push('ladder'); if (!q) return ''; }
    if (!q) { news.push('air'); return ''; } const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz) || 1, X = dx / d * .5 + sa * .5, Z = dz / d * .5 + ca * .5, L = Math.hypot(X, Z) || 1, x = X / L, z = Z / L; spark(q, x, z, 3, 0xd8cfc0); w.jolt(.012);
    if (q.big > .5 || q.wheels) { reel(q, .35); news.push('big'); return ''; } q.was = q.e; h.harm(q, R(...FIGHT.kick.hurt), x * 2, z * 2, 'hand', m); if (q.dead) { news.push('kill'); did('down', q, 'kick'); did('kick', q); return ''; }
    if (q.hop) { const k = under(q.x + x * .5, q.z + z * .5, q.y - 1.6); if (k >= 0) { over(q, { k, x: cx(k), z: cz(k) }); return ''; } } const e = (q.on || (q.k >= N && nav.kind[q.k - N] === WALK)) && edge(q, x, z); if (e) { over(q, e); return ''; }
    for (let i = 0; i < 6; i++) if (!q.on) A.shift(q, x * FIGHT.kick.push / 6 / (q.push || 1), z * FIGHT.kick.push / 6 / (q.push || 1)); stop(q); const t = FIGHT.kick.down * (hero(q) ? .5 : 1); q.down = war.t + t; q.fell = Math.atan2(x, z); q.fellAt = war.t; q.cool = Math.max(q.cool, t + .3); did('kick', q); news.push('kick'); return '';
  }

  /* Hits whoever stands in front of him. k: 0 a quick blow, up to 1 a heavy one that was held back for long. */
  function blow(m, q) {
    const own = MEN[m.t], k = q.k, stab = thrusts(m.t), sa = Math.sin(m.a), ca = Math.cos(m.a), far = own.reach + FIGHT.far, l = []; war.last = war.t; m.lunge = stab ? 1.25 : .6 + .4 * k;
    for (const o of live[1 - m.s]) { if (o.dead || o.up || o.deep || o.air || Math.abs(o.x - m.x) > 5 || Math.abs(o.y - m.y) > 1.5 || ((o.on || 0) !== (m.on || 0) && !o.post)) continue; const dx = o.x - m.x, dz = o.z - m.z, d = Math.hypot(dx, dz) || .01; if (d > far + o.big || (d > .5 && (dx * sa + dz * ca) / d < (stab ? .88 : k ? .2 : .45))) continue; l.push([d - o.big, o, dx / d, dz / d]); }
    l.sort((a, b) => a[0] - b[0]); const most = (stab ? k ? 2 : 1 : k ? 4 : 2) + (own.sweep || 1) - 1, power = (hero(m) ? FIGHT.hero : FIGHT.man)[k ? 1 : 0] * (k ? .6 + .4 * k : 1) * h.fury(m);
    l.slice(0, most).forEach(([, o, dx, dz], i) => {
      const his = MEN[o.t], open = o.reel > war.t || o.down > war.t, face = Math.sin(o.a) * dx + Math.cos(o.a) * dz; o.was = o.e; if (his.block && !open && !o.hop && face < -.3 && Math.random() < his.block * (k ? .3 : 1)) { spark(o, dx, dz, 4, 0xaeb6c2); news.push('stop'); o.cool = Math.max(o.cool, R(.2, .5)); return; }
      h.harm(o, R(...own.hurt) * power * (open ? FIGHT.open : 1) * (i ? .7 : 1) * (own.pike && (o.big || his.charge) ? own.pike : 1) * (1 - his.arm[0] * (k ? .5 : 1)), dx * (k ? 4 : 1), dz * (k ? 4 : 1), 'hand', m); spark(o, dx, dz, k ? 7 : 4, 0xffe2a0); news.push(o.dead ? 'kill' : 'hit'); did('hit', o); if (o.dead) return did('down', o, 'blow'); if (open && o.reel > war.t) o.reel = war.t;
      if (!o.on && !o.hop) { const p = (k ? .9 : .22) / (o.push || 1); for (let j = 0; j < 4; j++) A.shift(o, dx * p * .25, dz * p * .25); } o.cool = Math.max(o.cool, k ? R(.6, 1.1) : R(.15, .4));
    });
    if (l.length) { if (k) w.jolt(.025); return; } const d = gate(m, sa, ca); if (d) { if (d.lift) { m.haul = war.t; m.hook = d; } h.door(d.id, own.door * (k ? 1.5 + 2 * k : 1.5), d.x, d.z, m.a, true); if (k) w.jolt(.02); news.push('gate'); }
  }
  /* The shut gate (or the drawbridge that is up) he stands at and looks at, if he is one of those who want to get in. */
  function gate(m, sa, ca) { if (!h.attacks(m.s) || m.on) return null; for (const d of nav.doors) { const X = d.lift ? d.ox : d.x, Z = d.lift ? d.oz : d.z, x = X - m.x, z = Z - m.z, l = Math.hypot(x, z); if (l < (d.lift ? 3.2 : 2.3) && Math.abs(m.y - d.y) < 3 && (l < .7 || (x * sa + z * ca) / l > .3)) return d; } return null; }
  /* Starts a blow. False: not yet. */
  function swing(m, k) {
    if (m.cool > 0 || m.swing || m.down > war.t || m.hop || m.up || m.air || m.sunk) return false; const own = MEN[m.t]; m.hand = -(m.hand || -1); m.cool = Math.max(.42, (own.cool[0] + own.cool[1]) / 2 * h.cool(m) * (k ? FIGHT.slow : FIGHT.quick)); m.swing = { t: 0, at: k ? .15 : .08, k, d: m.hand, stab: thrusts(m.t), done: false }; m.wind = 0; return true;
  }
  /* One step of his arms: the blow lands a moment after it starts; before a heavy one he turns away, with the shield up he turns it to the front. */
  function tick(m, dt) {
    const q = m.swing; let want = 0;
    if (q) { q.t += dt; if (!q.done && q.t >= q.at) { q.done = true; blow(m, q); } want = q.stab ? 0 : q.t < q.at ? -.6 * q.d : q.t < q.at + .17 ? 1.05 * q.d : 0; if (q.t > q.at + .3) m.swing = null; }
    else if (m.wind > 0) { want = thrusts(m.t) ? 0 : -.8 * m.wind * -(m.hand || -1); m.lunge = -.5 * m.wind; } else if (m.guard) { want = thrusts(m.t) ? .45 : .7; m.lunge = -.18; }
    m.twist = (m.twist || 0) + (want - (m.twist || 0)) * Math.min(1, dt * (q ? 28 : 11));
  }
  const haste = m => FIGHT.run * (m.guard ? .5 : m.wind > 0 ? .7 : 1);
  /* What he feels of a blow that comes from dx dz. Behind a raised shield hardly anything; without one he can still turn part of it aside. */
  function took(m, dmg, dx, dz) {
    if (m.safe > war.t) { news.push('dodge'); return 0; } const l = Math.hypot(dx, dz), own = MEN[m.t]; if (m.guard && l > .01 && (Math.sin(m.a) * dx + Math.cos(m.a) * dz) / l < -.2) {
      if (hitter && war.t - m.raised < FIGHT.timed[0] * (m.gift?.shield || 1)) { const o = hitter; reel(o, o.big ? FIGHT.timed[2] : FIGHT.timed[1]); if (!o.big) for (let i = 0; i < 3; i++) A.shift(o, -dx * .1, -dz * .1); spark(m, dx / l, dz / l, 11, 0xfff0b8); w.jolt(.02); news.push('perfect'); did('perfect', o); return o.big ? dmg * .1 : 0; } news.push('parry'); spark(m, dx / l, dz / l, 4, 0xaeb6c2); dmg *= dmg > 60 ? FIGHT.shield[2] : own.block >= .1 ? FIGHT.shield[0] : FIGHT.shield[1]; } return dmg * FIGHT.take[hero(m) ? 1 : 0];
  }
  /* Walking at the foot of his side's ladder, or off the wall where one leans, for a moment: he climbs. x z: where he wants to go. */
  function ladder(m, dt, x, z) {
    let p = null, b = .95; if (nav.hops.size && m.k >= 0 && !m.on) for (const [k, l] of nav.hops) { if (Math.abs(nav.y[k] - m.y) > .9) continue; const d = Math.hypot(cx(k) - m.x, cz(k) - m.z); if (d >= b) continue; for (const q of l) { if (q.s !== m.s || q.tower || q.claw || q.shut || !q.pts) continue; const e = q.pts.at(-1), X = e[0] - q.pts[0][0], Z = e[2] - q.pts[0][2], L = Math.hypot(X, Z) || 1; if ((X * x + Z * z) / L < .6) continue; p = q; b = d; } }
    if (!p) { m.climb = 0; return false; } m.climb = (m.climb || 0) + dt; if (m.climb < .2 || !A.eng.open(p)) return false; m.climb = 0; m.k = p.from; m.f = null; A.eng.mount(m, p); return true;
  }
  /* Which way the fight is: the direction of the route his own side takes from here, or null if he is there already (or there is no way). */
  function way(m) {
    if (m.on || m.k < 0 || m.hop || live[1 - m.s].some(o => !o.dead && !o.up && !o.on && !o.hop && Math.abs(o.y - m.y) < 1.5 && Math.hypot(o.x - m.x, o.z - m.z) < 4 && sees(m.k, m.x, m.z, o.x, o.z))) return null; const f = war.wayOf(m); if (!f || !(f.dist[m.k] < Infinity)) return null;
    let k = m.k; for (let i = 0; i < 9 && f.next[k] >= 0; i++) k = f.next[k]; return k === m.k ? null : Math.atan2(cx(k) - m.x, cz(k) - m.z);
  }
  /* The shield goes up or down. Up just before a blow lands is worth most, and holding it up all the time, or hammering the button, does not count. */
  function guard(m, on) { if (on && !m.guard) m.raised = war.t - (m.lowered ?? -9) > FIGHT.timed[3] ? war.t : -9; else if (!on && m.guard) m.lowered = war.t; m.guard = on; }
  const clear = m => { m.swing = m.dash = null; m.guard = false; m.wind = m.twist = m.climb = m.safe = m.dashed = 0; m.raised = m.lowered = -9; for (const o of lifts) calm(o); lifts.length = 0; kicked = 0; for (const f of flying) f.t = Math.min(f.t, 0); };
  return { warned, threats, dash, kick, guard, get lifts() { return lifts; }, fights, thrusts, swing, tick, haste, took, ladder, way, clear };
}

/* The ring under your man and the stroke of his weapon. */
export function createShow(scene) {
  const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }), flat = g => g.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(flat(new THREE.RingGeometry(.4, .47, 32)), mat(0xf4cf74, .85)); ring.visible = false; ring.renderOrder = 2;
  const tip = new THREE.BufferGeometry(); tip.setAttribute('position', new THREE.Float32BufferAttribute([-.17, 0, .6, .17, 0, .6, 0, 0, .9], 3)); const arrow = new THREE.Mesh(tip, ring.material); arrow.visible = false; arrow.renderOrder = 2; arrow.frustumCulled = false; /* points to where the fight is */
  const mark = new THREE.Mesh(new THREE.ConeGeometry(.11, .26, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff9412, depthTest: false, transparent: true })); mark.visible = false; mark.renderOrder = 4; let bob = 0; /* over his head, seen through everything, so you find him in a crowd */
  /* A piece of a ring round the man, straight ahead = +z, that fades away towards where the weapon came from. */
  const arc = (wide, inner) => { const n = 18, p = [], c = [], i = []; for (let j = 0; j <= n; j++) { const u = j / n, a = (u - .5) * wide, s = Math.sin(a), e = Math.cos(a), o = u ** 1.4; p.push(s * inner, 0, e * inner, s, 0, e); c.push(1, 1, 1, 0, 1, 1, 1, o); if (j < n) { const k = j * 2; i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(i); return g; };
  const slash = new THREE.Mesh(arc(2.1, .45), Object.assign(mat(0xfff3d6, 0), { vertexColors: true })), stab = new THREE.Mesh(arc(.34, .3), slash.material.clone()); for (const q of [slash, stab]) { q.visible = false; q.frustumCulled = false; q.renderOrder = 3; }
  let last = null, t = 0, now = null; scene.add(ring, arrow, mark, slash, stab);
  /* Every picture: m is your man, yaw where he looks, s the seconds that went by, to: the direction of the fight or null. */
  function draw(m, yaw, s, to) {
    ring.visible = !m.dead && !m.hop && !m.air; ring.position.set(m.x, m.y + .07, m.z); ring.scale.setScalar(MEN[m.t].hero ? 1.25 : 1); arrow.visible = ring.visible && to !== null; arrow.position.copy(ring.position); arrow.scale.copy(ring.scale); arrow.rotation.y = to || 0; bob += s; mark.visible = !m.dead && !m.unseen; mark.position.set(m.x, m.y + (MEN[m.t].hero ? 2 : 1.62) + Math.sin(bob * 3) * .03, m.z); mark.rotation.y = bob;
    if (m.swing && m.swing !== last && m.swing.done) { last = m.swing; now = last.stab ? stab : slash; slash.visible = stab.visible = false; t = .22 + .1 * last.k; now.visible = true; now.userData.k = last.k; now.userData.d = last.d; now.rotation.set(0, yaw, 0); now.scale.set((MEN[m.t].reach + .45) * (last.stab ? 1 : last.d), 1, MEN[m.t].reach + .45); }
    if (!now) return; if ((t -= s) <= 0) { now.visible = false; now = null; return; } now.position.set(m.x, m.y + (MEN[m.t].hero ? .75 : .6), m.z); now.material.opacity = Math.min(1, t / .2) * (.8 + .2 * now.userData.k); now.rotation.y = yaw + (now === stab ? 0 : (.22 - t) * 1.6 * now.userData.d);
  }
  function hide() { ring.visible = arrow.visible = mark.visible = slash.visible = stab.visible = false; now = last = null; }
  return { draw, hide };
}
