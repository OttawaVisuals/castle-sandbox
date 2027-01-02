// Castle sandbox: the man you play works the castle's weapons himself: a scorpion, a small catapult, a pot of hot oil, and with one pull the drawbridge and the bell.
// createArms is the battle's half, createAim the ring on the ground that shows where a stone or the oil comes down. The camera is in eyes.js (gunner), the numbers in units.js (ARMS).
import * as THREE from 'three';
import { HX, HZ } from './parts.js';
import { MEN, ARMS, SCORPION, SMALLCAT, LIFT, OIL as HOT } from './units.js';
import { heightAt, grid, cellAt, inside, waterY } from './land.js';
import { N, W, nav, cx, cz, under as square } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random(), diff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), SCO = 4, MAN = 5, POT = 6, NAMES = { 4: 'scorpion', 5: 'small catapult', 6: 'hot oil' };
const people = n => n === 1 ? '1 man' : `${n} men`;

/* `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers, news: what happened, for the view; did(what, who, how): the same for the short goals.
   Lent by eyes.js: under(o, d) what is under the cross, tall(q) how high a man is, roam, bow, PASS what nothing stops at, BODY how big engines are. */
export function createArms(A, war, h, news, did, { under, tall, roam, bow, PASS, BODY }) {
  const { w } = A, { live, G } = h, P = new THREE.Vector3(), D = new THREE.Vector3(), eye = new THREE.Vector3(), dir = new THREE.Vector3(0, 0, 1); let me = null, held = null /* the engine he works; e.hand = he */, want = -9 /* you pressed: until then it goes off as soon as it can */, yaw = 0, spot = null /* where the stone or the oil would come down: { x y z ok } */, oiled = null, been = [] /* those he had already, newest last */;
  const down = new Map() /* drawbridges let down by hand: part id -> { t when, hit done, o, d } */;
  const mine = e => A.eng.list.filter(q => q.s === e.s && NAMES[q.kind] && !q.dead && !q.fire), close = (m, r) => live[1 - m.s].some(q => !q.dead && !q.up && !q.hop && Math.abs(q.y - m.y) < 1.3 && Math.hypot(q.x - m.x, q.z - m.z) < r + q.big);

  // ---------- what there is ----------
  /* What he could work where he stands, the nearest first. */
  function near(m) {
    if (!m || m.hop || m.up || m.air || m.post || m.inside > war.t) return null; let best = null, b = 1e9; const put = (d, q) => { if (d < b) { b = d; best = q; } };
    for (const e of mine(m)) { const d = Math.hypot(e.x - m.x, e.z - m.z); if (d < ARMS.reach && Math.abs(e.y - m.y) < 1.5) put(d, { e, text: `Work the ${NAMES[e.kind]}` }); }
    if (war.holder === m.s) {
      for (const d of nav.doors) { if (!d.lift) continue; const o = w.get(d.id), g = o && w.gateOf(o); if (!o || !g || !o.sh || o.br || (o.op && !down.has(o.id)) || g.op) continue; const x = m.x - g.x, z = m.z - g.z, l = Math.hypot(x, z), y = m.y - w.footY(g); if (l < ARMS.winch && y > -1.5 && y < 9 && x * d.nx + z * d.nz < 1.72) put(l + .6, { bridge: o, d, text: 'Drop the drawbridge' }); }
      for (const o of w.objs) if (o.t === 'belltower') { const l = Math.hypot(o.x - m.x, o.z - m.z); if (l < ARMS.rope && Math.abs(w.footY(o) - m.y) < 3) put(l + .3, { bell: o, text: 'Ring the bell' }); }
    }
    return best;
  }
  /* The next weapon to go to from anywhere in his own castle: the nearest he has not had yet. */
  function next(m) { if (!m || war.holder !== m.s) return null; const l = mine(m).filter(e => e !== held && !e.hand), d = e => Math.hypot(e.x - m.x, e.z - m.z) + Math.abs(e.y - m.y); return l.sort((a, b) => been.indexOf(a) - been.indexOf(b) || d(a) - d(b))[0] || null; }
  /* He goes there, over the stairs and walls of his castle. Returns how many seconds that takes, or why not. */
  function run(m, e) {
    if (close(m, 3)) return 'Not with enemies next to you.'; if (close({ s: m.s, x: e.x, y: e.y, z: e.z }, 2.2)) return 'Enemies stand at that weapon.'; drop(); const far = Math.hypot(e.x - m.x, e.z - m.z), T = Math.max(ARMS.run[1], Math.min(ARMS.run[2], far / ARMS.run[0])); let ok = false;
    if (e.on) { const p = w.get(e.on); ok = !!p && roam.go(m, { top: p }); } else { let k = square(e.x - Math.sin(e.a) * .9, e.z - Math.cos(e.a) * .9, e.y); if (k < 0 || Math.abs(nav.y[k] - e.y) > 1) k = e.k; ok = k >= 0 && roam.go(m, { k }); }
    if (!ok) return 'There is no way there.'; news.length = 0; m.inside = war.t + T; return T;
  }

  // ---------- taking it and letting go ----------
  /* Returns '' or why not. */
  function take(m, e) { if (close(m, 1.5)) return 'Deal with those next to you first.'; drop(); held = e; e.hand = m; e.ord = null; want = -9; spot = null; oiled = null; if (e.st !== 'load' && e.st !== 'pour' && e.st !== 'fire') { e.aim = null; if (e.kind === SCO && !e.ball) { e.st = 'load'; e.t = 0; } } been = been.filter(q => q !== e); been.push(e); if (been.length > 12) been.shift(); return ''; }
  function drop() { const e = held; if (!e) return; held = spot = null; want = -9; e.hand = null; if (e.st === 'fire') { e.st = 'load'; e.t = 0; e.ball = 0; } if (e.st !== 'pour') e.aim = null; e.wait = .5; }
  /* The key: work what he stands at, or leave it. Returns '' (done), a reason, or nothing when there is nothing here. */
  function use(m) {
    if (held) { drop(); return ''; } const q = near(m); if (!q) return undefined; if (q.e) return take(m, q.e); if (q.bell) return war.annex.toll(m.s);
    const o = q.bridge, l = down.get(o.id); if (l) return war.t - l.t < ARMS.bridge.down ? 'It is down already.' : `The winch is still turning: ${Math.ceil(ARMS.bridge.every - war.t + l.t)} s.`; down.set(o.id, { t: war.t, o, d: q.d, m }); h.gate(o.id, 'hand', true); return '';
  }

  // ---------- drawbridges ----------
  /* It comes down on whoever stands there, and on the hooks they have thrown. */
  function crash(q) {
    const { o, d, m } = q, B = ARMS.bridge; let n = 0, k = 0; w.jolt(.09); w.fx().dust(d.ox, heightAt(d.ox, d.oz), d.oz, 1.3, 10); w.fx().burst(d.ox, heightAt(d.ox, d.oz) + .3, d.oz, [.4, .1, .9, Math.atan2(d.nx, d.nz)], 'earth', 12, [d.nx, d.nz], .9);
    for (const p of [...live[1 - war.holder]]) { if (p.dead || p.up || p.on || p.deep) continue; const x = p.x - o.x, z = p.z - o.z, u = x * d.nx + z * d.nz; if (u < .4 || u > d.long + B.over || Math.abs(x * d.nz - z * d.nx) > B.side + p.big || Math.abs(p.y - d.y) > 2.8) continue; n++; h.harm(p, R(...B.hurt), d.nx * 4, d.nz * 4, 'bridge', m); if (p.dead) { k++; if (m === me) did('down', p, 'bridge'); } else if (!p.big) { p.down = war.t + 1.2; p.fellAt = war.t; p.fell = Math.atan2(d.nx, d.nz); } p.hook = null; }
    for (let u = 1; u < d.long + 1; u += 1.6) A.eng.hit(o.x + d.nx * u, d.y + .5, o.z + d.nz * u, .7, 120); if (o.dr) o.dr = Math.max(0, o.dr - LIFT.hp * B.free); if (m === me) tellAll(n, k, 'under the drawbridge', 'bridge');
  }
  function tellAll(n, k, how, tool) { news.push({ say: k ? `${people(k)} down${how ? ' ' + how : ''}!` : n ? `${people(n)} hit` : 'Nobody was there', good: k > 0, dull: !n, down: k }); if (n) did('many', null, k, tool); }
  /* Every step of the battle, whoever you play. */
  function tick(dt) {
    for (const [id, q] of down) { const t = war.t - q.t; if (!q.hit && t > ARMS.bridge.fall) { q.hit = true; if (!q.o.br) crash(q); } if (!q.up && (t > ARMS.bridge.down || q.o.br)) { q.up = true; h.gate(id, 'hand', false); } if (t > ARMS.bridge.every || q.o.br) down.delete(id); }
  }

  // ---------- aiming ----------
  /* How fast something has to leave a to get to b at speed v. Too far: as far as it goes. */
  function solve(a, b, v) { const x = b.x - a.x, z = b.z - a.z, y = b.y - a.y, l = Math.hypot(x, z) || .01, q = v ** 4 - G * (G * l * l + 2 * y * v * v), t = Math.atan(q >= 0 ? (v * v - Math.sqrt(q)) / (G * l) : v * v / (G * l)), c = Math.cos(t) * v / l; return { x: x * c, y: Math.sin(t) * v, z: z * c, t }; }
  const ground = (x, z) => { const c = cellAt(x, z), i = grid.wat[c]; return i ? Math.max(heightAt(x, z), waterY(i)) : heightAt(x, z); }, at = (x, z) => Math.floor((z + HZ) * 2) * W + Math.floor((x + HX) * 2);
  const reach = (e, y) => SMALLCAT.range + Math.max(-7, Math.min(8, e.y - y));
  /* Every picture: you look from o in direction d. */
  function look(o, d, a, every) {
    eye.copy(o); dir.copy(d); yaw = a; const e = held; if (!e || e.kind === SCO || !every) return; const c = w.cast(eye, dir, q => !PASS.has(q.t), true), sx = Math.sin(a), sz = Math.cos(a); let l = c ? (c.x - e.x) * sx + (c.z - e.z) * sz : 99;
    if (e.kind === POT) { l = Math.max(.9, Math.min(HOT.reach, l)); const x = e.x + sx * l, z = e.z + sz * l, k = inside(x, z) ? at(x, z) : -1, y = k >= 0 ? ground(x, z) : 0; spot = { x, y, z, ok: k >= 0 && e.y - y > HOT.drop && nav.pace[k] > 0 }; return; }
    if (c && inside(c.x, c.z) && l >= SMALLCAT.near - .5 && l <= reach(e, c.y)) { spot = { x: c.x, y: c.y, z: c.z, ok: true }; return; } const close = c && l < SMALLCAT.near - .5; l = Math.max(SMALLCAT.near, l); let x, z, y, far = 0; for (let i = 0; i < 4; i++) { x = e.x + sx * l; z = e.z + sz * l; if (!inside(x, z)) { l *= .85; continue; } const k = at(x, z); y = nav.pace[k + N] > 0 && (!c || c.y > nav.y[k + N] - 1) ? nav.y[k + N] : ground(x, z); far = reach(e, y); if (l <= far) break; l = far - .01; } spot = { x, y, z, ok: !close && inside(x, z) && l <= far + .5 };
  }

  // ---------- each step of his work ----------
  const ready = e => e.ball && e.st !== 'load' && e.st !== 'fire' && e.st !== 'pour', full = { 4: SCORPION.reload, 5: SMALLCAT.reload, 6: HOT.heat };
  /* True: he works a weapon, and does nothing else. */
  function act(m, dt) {
    const e = held; if (!e) return false; if (e.hand !== m || e.dead || e.fire || !A.eng.list.includes(e) || Math.abs(e.y - m.y) > 1.6) { drop(); news.push({ say: 'It is broken', dull: true }, 'off2'); return false; }
    if (close(m, 1.3)) { drop(); news.push({ say: 'They are on you!', dull: true }, 'off2'); return false; }
    const d = diff(e.b, yaw); e.b += Math.sign(d) * Math.min(Math.abs(d), ARMS.turn * dt); if (e.kind === SCO) e.up += (Math.asin(Math.max(-1, Math.min(1, dir.y))) + .05 - e.up) * Math.min(1, dt * 9);
    if (want > war.t && ready(e) && Math.abs(diff(e.b, yaw)) < .09) { want = -9; go(m, e); } return true;
  }
  function go(m, e) {
    m.shotAt = war.t; m.lunge = .5; if (e.kind === SCO) {
      const s = Math.sin(e.b), c = Math.cos(e.b), from = { x: e.x + s * .5, y: e.y + 1.1, z: e.z + c * .5 }, to = under(eye, dir) || { x: eye.x + dir.x * 60, y: eye.y + dir.y * 60, z: eye.z + dir.z * 60 }, v = solve(from, to, SCORPION.fast * ARMS.bolt.fast), p = e.on && w.get(e.on);
      h.arrows.push({ big: 1, free: 1, hits: [], down: 0, x: from.x, y: from.y, z: from.z, vx: v.x, vy: v.y, vz: v.z, t: 0, T: 99, s: e.s, Y: 0, far: 0, d: 1e9, from: p ? Math.max(...h.size(p)) + .5 : .9, to: 0, by: m }); e.ball = 0; e.st = 'load'; e.t = 0; w.jolt(.02); bow.shot(m); return;
    }
    if (!spot?.ok) return news.push({ say: e.kind === POT ? 'Not there' : spot && Math.hypot(spot.x - e.x, spot.z - e.z) < SMALLCAT.near + .2 ? 'Too near' : 'Too far', dull: true }); const r = e.kind === MAN ? ARMS.stone.miss : 0; e.aim = { x: spot.x + R(-r, r), y: spot.y, z: spot.z + R(-r, r) }; e.t = 0; e.st = e.kind === MAN ? 'fire' : 'pour'; oiled = { n: 0, k: 0, t: 0 }; if (e.kind === POT) e.idle = 0; bow.shot(m);
  }
  const fire = () => { if (!held) return; if (held.st === 'load') return news.push({ say: held.kind === POT ? 'Not hot yet' : 'Not loaded yet', dull: true }); want = war.t + .7; };
  /* A stone of his landed, or a gush of his oil: n hit, k of them dead. */
  function landed(e, n, k) { if (e.kind === MAN) return tellAll(n, k, k > 1 ? 'with one stone' : '', 'stone'); if (!oiled) return; oiled.n = Math.max(oiled.n, n); oiled.k += k; if (++oiled.t < 3) { if (k) news.push({ say: `${people(oiled.k)} down in hot oil!`, good: true, down: k }); return; } const { n: a, k: b } = oiled; oiled = null; news.push({ say: b ? `${people(b)} down in hot oil!` : a ? `${people(a)} burnt` : 'Nobody was there', good: b > 0, dull: !a, down: k }); if (a) did('many', null, b, 'oil'); }

  // ---------- his bolts ----------
  /* One step: through several men, until a wall, a siege engine or the ground stops it. True: it is over. */
  function fly(a, dt) {
    const n = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vy, a.vz) * dt / .5)), e = dt / n, his = a.by === me;
    const over = stick => { if (his) { const c = a.hits.length, k = a.down; news.push({ say: k > 1 ? `${people(k)} down with one bolt!` : k ? 'Down!' : c ? 'Hit' : 'Missed', good: k > 0, dull: !c }); did('bolt', null, c); if (k > 1) did('many', null, k, 'bolt'); } if (stick) { a.t = 0; h.stuck.push(a); } return true; };
    for (let i = 0; i < n; i++) {
      const x = a.x, y = a.y, z = a.z; a.t += e; a.x += a.vx * e; a.z += a.vz * e; a.y += a.vy * e - .5 * G * e * e; a.vy -= G * e; const dx = a.x - x, dy = a.y - y, dz = a.z - z, len = Math.hypot(dx, dy, dz) || 1e-5, flat = dx * dx + dz * dz, l = Math.sqrt(flat) || 1e-5; a.far += l;
      const c = a.far > a.from ? w.trace(P.set(x, y, z), D.set(dx / len, dy / len, dz / len), len, o => !PASS.has(o.t)) : null, U = c ? c.t / len : 1;
      for (const q of [...live[1 - a.s]]) {
        if (q.dead || q.up || q.deep || q.air || Math.abs(q.x - x) > 2.5 || Math.abs(q.z - z) > 2.5 || a.hits.includes(q)) continue; const k = flat < 1e-6 ? 1 : Math.max(0, Math.min(1, ((q.x - x) * dx + (q.z - z) * dz) / flat)), Y = y + dy * k - q.y; if (k > U + .05 || Y < -.1 || Y > tall(q) + .12 || Math.hypot(x + dx * k - q.x, z + dz * k - q.z) > ARMS.bolt.wide + q.big * .6) continue;
        a.hits.push(q); q.was = q.e; h.harm(q, R(...SCORPION.hurt) * (q.big ? 1.5 : ARMS.bolt.less ** (a.hits.length - 1)) * war.heroes.hit(a.by), dx / l * 4, dz / l * 4, 'bolt', a.by); if (his) did('hit', q); if (q.dead) { a.down++; if (his) { did('down', q, 'bolt'); news.push({ down: 1 }); } } if (q.big || a.hits.length >= ARMS.bolt.through) return over(false);
      }
      for (const o of A.eng.list) { const b = BODY[o.kind]; if (o.s === a.s || o.dead || !b || a.far < a.from) continue; const H = b[1] || (o.high || 4) + .8; if (Math.hypot(a.x - o.x, a.z - o.z) < b[0] && a.y > o.y && a.y < o.y + H) { A.eng.hit(a.x, a.y, a.z, .3, ARMS.bolt.engine); w.fx().burst(a.x, a.y, a.z, [.2, .2, .2, 0], 'wood', 7, [-dx / l, -dz / l], .7); return over(false); } }
      if (c) { const k = Math.max(0, U - .15 / len); a.x = x + dx * k; a.y = y + dy * k; a.z = z + dz * k; w.fx().burst(a.x, a.y, a.z, [.08, .08, .08, 0], c.o.m === 1 ? 'wood' : 'stone', 4, [-dx / l, -dz / l], .5); return over(true); }
      if (!inside(a.x, a.z)) { if (a.y < -3.3) return over(true); continue; } const C = cellAt(a.x, a.z), wat = grid.wat[C]; if (wat && a.y < waterY(wat)) { w.fx().splash(a.x, waterY(wat), a.z, 8); return over(false); } const g = heightAt(a.x, a.z); if (a.y < g) { a.y = g + .15; w.fx().dust(a.x, g, a.z, .3, 3); return over(true); }
    }
    return a.t > 7 && over(false);
  }
  /* How far it is from the pot to the edge of what it stands on, in direction a: the camera leans over it. */
  function edge(a) { const p = held?.on && w.get(held.on); if (!p) return .55; const [x, z] = h.size(p), u = a - (p.r || 0) * Math.PI / 12, s = Math.abs(Math.sin(u)), c = Math.abs(Math.cos(u)); return (p.t === 'battle' && Math.abs(x - z) < .05 ? x : Math.min(x / Math.max(s, .01), z / Math.max(c, .01))) + .35; }
  const clear = () => { drop(); down.clear(); been = []; me = null; };
  return { edge, near, next, run, take, drop, use, tick, act, look, fire, landed, fly, clear, ready, name: e => NAMES[e.kind], set(m) { if (m !== me) drop(); me = m; if (!m) been = []; }, get held() { return held; }, get spot() { return spot; }, get turned() { return held ? Math.abs(diff(held.b, yaw)) < .09 : true; },
    /* How far it is loaded, 0 to 1. */ get load() { const e = held; return !e ? 0 : e.st === 'load' ? Math.min(.99, e.t / full[e.kind]) : ready(e) ? 1 : 0; }, haste: e => e.hand ? ARMS.haste * (e.hand.gift?.crew || 1) : 1 };
}

/* The ring where it comes down: gold, or grey when nothing can get there. */
export function createAim(scene) {
  const g = new THREE.BufferGeometry(), p = [], n = 44, ix = []; for (let j = 0; j <= n; j++) { const a = j / n * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); p.push(s, 0, c, s * .86, 0, c * .86); if (j < n) { const k = j * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: .95, depthTest: false, side: THREE.DoubleSide, toneMapped: false }), ring = new THREE.Mesh(g, mat), dot = new THREE.Mesh(new THREE.CircleGeometry(.12, 16).rotateX(-Math.PI / 2), mat); for (const o of [ring, dot]) { o.visible = false; o.frustumCulled = false; o.renderOrder = 5; scene.add(o); }
  return { show(s, r) { ring.visible = dot.visible = !!s; if (!s) return; mat.color.setHex(s.ok ? 0xffd36a : 0x9a9a9a); ring.position.set(s.x, s.y + .12, s.z); dot.position.copy(ring.position); ring.scale.setScalar(r); }, hide() { ring.visible = dot.visible = false; } };
}
