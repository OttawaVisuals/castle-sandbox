// Castle sandbox: the soldiers. They share one route per order, keep out of each other's way,
// and line up in ranks where they arrive. In a battle (battle.js) each soldier decides for himself; the siege engines
// are in engines.js. `w` is the live map as app.js hands it over.
import * as THREE from 'three';
import { HX, HZ, mats, capture, soldier, marker, reseed, wallOf } from './parts.js';
import { inside, heightAt, grid, cellAt } from './land.js';
import { N, nav, GATE, cx, cz, yAt, buildNav, buildTall, field, step, sees, nearest, under } from './paths.js';
import { MEN, RUSH, KEEP, MARSH } from './units.js';
import { createEngines } from './engines.js';
import { createWar } from './battle.js';
import { opening } from './posts.js';
import { roomIn } from './keep.js';

export const SIDES = ['Red', 'Blue'];
const GAP = .56, GX = .66, GZ = .74, SPEED = 1.8, HS = .6, HW = Math.ceil(2 * HX / HS) + 2, HD = Math.ceil(2 * HZ / HS) + 2;
const R = (a, b) => a + (b - a) * Math.random(), turnTo = (a, b, k) => { let d = (b - a) % 6.28319; if (d > 3.14159) d -= 6.28319; else if (d < -3.14159) d += 6.28319; return Math.abs(d) < k ? b : a + Math.sign(d) * k; };

export function createArmy(w) {
  /* Soldier: s side, t type (units.js: 0 spearman, 1 archer, 2 crew, 3 knight, 4 crossbowman, 5 swordsman, 6 orc, 7 armoured orc, 8 troll, 9 elf archer, 10 elf swordsman, 11 dwarf, 12 painted warrior, 13 shield warrior, 14 javelin thrower, 15 druid, 16 chariot, 17 antlered giant, 18 wolf, 19 to 30 see units.js), big: how much wider than a man, low: stays on the ground, x y z, a heading, k square (paths.js; -1 on a tower), on + dy: the tower part he stands on, post: the window he stands in, deep: he is inside a building where nobody sees him,
     hx hz ha: his place, go: walking, o: order, slot: his place in it, v: speed now, q: how much he squeezes past others,
     e: the engine he works on, hop: the ladder he is on, up: he is inside a tower, foe: who he is fighting, f: route in a battle */
  let men = [], stale = true, still = true, live = false, builtAt = -1e9, ticks = 0, lastSay = 0, lastSave = 0, shown = '';
  const orders = [null, null];     // per side: { want, list of routes }
  const stats = { nav: 0, field: 0, tick: 0 };

  // ---------- drawing ----------
  const kinds = [], TN = MEN.length, KN = TN * 2, geos = {}, geo = (s, t) => geos[s + '|' + t] ??= (reseed(70), capture(() => soldier(s, t)));
  function mesh(g, mat, n) { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; w.scene.add(m); return m; }
  function kindMesh(i, n) { let k = kinds[i]; if (!k || k.instanceMatrix.count < n) { if (k) { w.scene.remove(k); k.dispose(); } k = kinds[i] = mesh(geo(i / TN | 0, i % TN).paint, mats.paint, Math.max(64, Math.ceil(n * 1.5))); k.receiveShadow = true; k.castShadow = still; } return k; }
  // while they walk, a soft painted streak stands in for each soldier's shadow: redrawing the real ones every frame is too slow
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 64; { const c = cv.getContext('2d'); c.filter = 'blur(3px)'; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(16, 12, 9, 7, 0, 0, 7); c.fill(); c.fillRect(10, 12, 12, 34); c.beginPath(); c.ellipse(16, 50, 5, 6, 0, 0, 7); c.fill(); }
  const streakTex = new THREE.CanvasTexture(cv); streakTex.flipY = false;
  const streakGeo = new THREE.BufferGeometry(); streakGeo.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 0, 1, -.5, 0, 1], 3)); streakGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); streakGeo.setIndex([0, 2, 1, 0, 3, 2]);
  const streakMat = new THREE.MeshBasicMaterial({ color: 0x0a0806, alphaMap: streakTex, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  let streak = null, frames = null;
  const flags = [0, 1].map(s => { const g = new THREE.Group(); for (const [k, q] of Object.entries(capture(() => marker(s)))) { const m = new THREE.Mesh(q, mats[k]); m.receiveShadow = true; g.add(m); } g.visible = false; w.scene.add(g); return g; });
  const dots = mesh(new THREE.CircleGeometry(.27, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf3dfa8, transparent: true, opacity: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 1500), mx = new THREE.Matrix4();
  // who would stand where you point: see-through men of that side (t: their kind), or dots for a mixed crowd
  const shadeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .72 }); let shade = null;
  function preview(list = [], s = -1, t = -1, a = 0) {
    const n = Math.min(1500, list.length), men = t >= 0 && n <= 300; if (shade) shade.count = 0; dots.count = n; dots.material.color.set([0xff8d74, 0x86b6ff][s] ?? 0xf3dfa8); for (let i = 0; i < n; i++) dots.setMatrixAt(i, mx.makeTranslation(list[i].x, list[i].y + .06, list[i].z)); dots.instanceMatrix.needsUpdate = true;
    if (men && n) { const g = geo(s, t).paint; if (!shade || shade.geometry !== g || shade.instanceMatrix.count < n) { if (shade) { w.scene.remove(shade); shade.dispose(); } shade = mesh(g, shadeMat, Math.max(50, n)); } shade.count = n; for (let i = 0; i < n; i++) shade.setMatrixAt(i, mx.makeRotationY(list[i].a ?? a).setPosition(list[i].x, list[i].y, list[i].z)); shade.instanceMatrix.needsUpdate = true; } w.wake();
  }

  /* Men in a building or on the stairs of a tower: you see them through the wall, in the colour of their side. */
  const ghostMat = [0xff5a3c, 0x4f9bff].map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .5, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, toneMapped: false })), ghosts = [];
  const indoorsNow = m => m.up || m.post || m.deep || (m.on && w.covered(w.get(m.on))) || (m.k >= N && nav.cover[m.k - N] & 1) /* in a gallery or an infirmary */;
  function drawGhosts(l) {
    const n = new Map(); for (const m of l) { const i = m.s * TN + m.t; n.set(i, (n.get(i) || 0) + 1); } const at = new Map();
    for (const [i, c] of n) { let g = ghosts[i]; if (!g || g.instanceMatrix.count < c) { if (g) { w.scene.remove(g); g.dispose(); } g = ghosts[i] = mesh(geo(i / TN | 0, i % TN).paint, ghostMat[i / TN | 0], Math.max(16, Math.ceil(c * 1.5))); g.renderOrder = 5; } at.set(i, 0); }
    for (const m of l) {
      const i = m.s * TN + m.t, o = at.get(i); at.set(i, o + 1); let x = m.x, y = m.y, z = m.z; const u = m.up; if (u) { const p = w.get(u.to || m.on), q = Math.min(1, u.t / u.T), b = !u.to && m.back >= 0 ? nav.y[m.back] : p ? w.footY(p) + (w.covered(p) ? .3 : w.partH(p)) : y; y += (b - y) * q; if (p) { const k = u.to ? q : 1 - q, h = Math.min(1, k * 2); x += (p.x - x) * h; z += (p.z - z) * h; } }
      ghosts[i].setMatrixAt(o, base.makeRotationY(m.a).setPosition(x, y, z));
    }
    ghosts.forEach((g, i) => { if (g) { g.count = n.get(i) || 0; g.instanceMatrix.needsUpdate = true; } });
  }
  let frameGeo = null; const lying = new THREE.Matrix4(), base = new THREE.Matrix4(), tilt = new THREE.Quaternion(), axis = new THREE.Vector3();
  function draw() {
    const n = Array(KN).fill(0); for (const m of men) if (!m.up && !m.unseen) n[m.s * TN + m.t]++; for (const f of war.fallen) n[f.s * TN + f.t]++;
    const at = Array(KN).fill(0), arr = n.map((c, i) => c || kinds[i] ? kindMesh(i, c).instanceMatrix.array : null), calm = w.calm();
    for (const m of men) {
      if (m.up || m.unseen) continue;
      if (m.down > war.t && !calm) { /* knocked over by a dwarf king: he lies there for a moment and gets up again */ const i = m.s * TN + m.t, k = Math.min(1, (war.t - m.fellAt) * 6, (m.down - war.t) * 3.5) * 1.45; axis.set(Math.cos(m.fell), 0, -Math.sin(m.fell)); base.makeRotationY(m.a); lying.makeRotationFromQuaternion(tilt.setFromAxisAngle(axis, k)).multiply(base).setPosition(m.x, m.y + .15 * Math.sin(k), m.z).toArray(arr[i], at[i]++ * 16); continue; }
      // toy pieces rock from side to side as they are walked along, and jab forward when they strike
      const i = m.s * TN + m.t, amp = calm ? 0 : m.amp || 0, j = m.lunge || 0, r = Math.sin(m.ph) * (MEN[m.t].gait ?? (m.big ? .075 : .13)) * amp, p = .07 * amp + (m.hop ? .22 : 0) + j * (MEN[m.t].jab ?? (m.big ? .42 : .34)), up = (Math.abs(Math.sin(m.ph)) * .07 + .015) * amp, a = arr[i], o = at[i]++ * 16;
      const face = m.a + (m.twist || 0), ca = Math.cos(face), sa = Math.sin(face), cr = Math.cos(r), sr = Math.sin(r), cp = Math.cos(p), sp = Math.sin(p), f = j > 0 && !m.wheels ? j * (m.big ? .35 : .2) : 0;
      // turn(a) * lean forward(p) * rock(r)
      a[o] = ca * cr + sa * sp * sr; a[o + 1] = cp * sr; a[o + 2] = -sa * cr + ca * sp * sr; a[o + 3] = 0;
      a[o + 4] = -ca * sr + sa * sp * cr; a[o + 5] = cp * cr; a[o + 6] = sa * sr + ca * sp * cr; a[o + 7] = 0;
      a[o + 8] = sa * cp; a[o + 9] = -sp; a[o + 10] = ca * cp; a[o + 11] = 0; a[o + 12] = m.x + sa * f; a[o + 13] = m.y + up - (m.dip || 0); a[o + 14] = m.z + ca * f; a[o + 15] = 1;
    }
    // the fallen: knocked over flat, and gone after a while
    for (const f of war.fallen) { const i = f.s * TN + f.t, k = f.u * f.u * f.spin, sink = Math.max(0, f.life - (MEN[f.t].hero ? 28.5 : 13.5)) * .3; axis.set(Math.cos(f.d), 0, -Math.sin(f.d)); base.makeRotationY(f.a); lying.makeRotationFromQuaternion(tilt.setFromAxisAngle(axis, k)).multiply(base).setPosition(f.x, f.y + .16 * (MEN[f.t].tall || 1) * Math.sin(Math.min(1.57, k)) - sink * (MEN[f.t].tall || 1), f.z).toArray(arr[i], at[i]++ * 16); }
    drawGhosts(men.filter(m => !m.unseen && indoorsNow(m)));
    { // a window round everybody who stands in a building without a big enough opening
      const l = men.filter(m => m.post?.mark && !m.up); if (l.length && (!frames || frames.instanceMatrix.count < l.length)) { if (frames) { w.scene.remove(frames); frames.dispose(); } reseed(70); frames = mesh(frameGeo ??= capture(opening).paint, mats.paint, Math.max(32, l.length * 2)); frames.receiveShadow = true; }
      if (frames) { l.forEach((m, i) => frames.setMatrixAt(i, base.makeRotationY(m.post.a).setPosition(m.post.x, m.post.y, m.post.z))); frames.count = l.length; frames.instanceMatrix.needsUpdate = true; }
    }
    kinds.forEach((k, i) => { if (k) { k.count = n[i]; k.instanceMatrix.needsUpdate = true; k.castShadow = still; } }); eng.draw(still); war.draw();
    if (!still) {
      if (!streak || streak.instanceMatrix.count < men.length) { if (streak) { w.scene.remove(streak); streak.dispose(); } streak = mesh(streakGeo, streakMat, Math.max(64, Math.ceil(men.length * 1.5))); streak.renderOrder = 1; }
      const s = w.sun.position, h = Math.hypot(s.x, s.z), dx = -s.x / h, dz = -s.z / h, L = Math.min(2.6, h / s.y), a = streak.instanceMatrix.array;
      men.forEach((m, i) => {
        const o = i * 16; if (m.up || m.post || m.deep) { a.fill(0, o, o + 16); return; } const x = m.x + dx * L, z = m.z + dz * L; let dy = m.k >= 0 && m.k < N && inside(x, z) ? heightAt(x, z) - m.y : 0; if (Math.abs(dy) > L * .7) dy = Math.sign(dy) * L * .7;
        const z2 = 1 + m.big * 2.6; a[o] = dz * .62 * z2; a[o + 1] = 0; a[o + 2] = -dx * .62 * z2; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = dx * L * z2; a[o + 9] = dy * z2; a[o + 10] = dz * L * z2; a[o + 11] = 0; a[o + 12] = m.x - dx * .18 * z2; a[o + 13] = m.y + .045; a[o + 14] = m.z - dz * .18 * z2; a[o + 15] = 1;
      });
      streak.count = men.length; streak.instanceMatrix.needsUpdate = true;
    }
    if (streak) streak.visible = !still;
    w.wake();
  }
  function setStill(v) { if (v === still) return; still = v; for (const k of kinds) if (k) k.castShadow = v; w.shadows(); }

  // ---------- the walkable map ----------
  let roomy = false; const rooms = () => { if (!roomy) { roomy = true; buildTall(w); } };
  function refresh() {
    const t0 = performance.now(); buildNav(w); stale = false; roomy = false; builtAt = t0; if (war.on || eng.list.length) rooms(); stats.nav = performance.now() - t0;
    eng.mapped(); for (const m of men) if (!m.e && !m.hop && !m.up) settle(m); war.mapped(); if (war.on) return;
    for (let s = 0; s < 2; s++) {
      const O = orders[s]; if (!O) continue; const again = new Set();
      for (const o of O.routes) {
        if (!nav.pace[o.goal]) { o.men.forEach(m => again.add(m)); continue; }
        o.f = way(o.goal, o.big); for (const m of o.men) if (m.go && m.k >= 0 && o.f.dist[m.k] === Infinity) again.add(m);
        // a way in opened up (a broken wall, a new bridge): those who had to stop short go on
        if (o.partial) { const t = target(O.want, o.men); if (t >= 0 && nav.comp[t] === nav.comp[o.goal]) o.men.forEach(m => again.add(m)); }
      }
      if (again.size) send(s, [...again].filter(m => men.includes(m)), O.want, true);
    }
  }
  /* The window he stands in, if he is in one. */
  function seat(m, p = w.get(m.on)) { if (m.deep) return; m.post = (p && w.posts(p).find(q => !q.no && Math.abs(q.dy - m.dy) < .3 && Math.hypot(q.x - m.x, q.z - m.z) < .3)) || null; if (!m.post && war.on && w.covered(p)) m.deep = true; }
  /* Finds a soldier's footing again after the map changed under him. */
  function settle(m) {
    if (m.on) { const p = w.get(m.on); if (p && (w.STACK[p.t] || w.posts(p).length)) { if (m.dy === KEEP.dy && !w.covered(p) && p.t === 'keep') m.dy = w.partH(p); /* the floor above him is gone */ m.y = w.footY(p) + m.dy; m.k = -1; seat(m, p); return; } m.on = 0; m.post = null; m.deep = false; }
    m.k = under(m.x, m.z, m.y); m.esc = m.k < 0; if (m.esc) { m.k = nearest(m.x, m.z, m.y, .5); m.go = true; free(m); if (!m.o && m.k >= 0) { m.hx = cx(m.k); m.hz = cz(m.k); } }
    if (m.k >= 0 && !m.esc && Math.abs(yAt(m.k, m.x, m.z) - m.y) > .02) m.go = true;
  }
  /* A route for men, or for those who keep to the ground and to where there is room (trolls, chariots, wolves). */
  const way = (goal, big, extra) => { if (big) rooms(); return field(goal, 1e9, big ? eng.byHand() : extra, big ? { low: 1 } : undefined); }, low = k => k >= 0 && (k < N || nav.kind[k - N] <= GATE);
  const free = m => { if (m.slot) m.slot.by = null; m.slot = null; }, ready = () => { if (stale) refresh(); };

  // ---------- placing ----------
  const taken = (x, z, y, r = .5) => men.some(m => { const q = r + m.big; return Math.abs(m.x - x) < q && Math.abs(m.z - z) < q && Math.hypot(m.x - x, m.z - z) < q && Math.abs(m.y - y) < 1; }) || eng.covers(x, z, y);
  function make(p) { const m = { s: p.s, t: p.t, x: p.x, y: p.y, z: p.z, a: p.a || 0, k: -1, on: p.on || 0, dy: p.dy || 0, hx: p.x, hz: p.z, ha: p.a || 0, go: false, o: null, slot: null, v: 0, ph: R(0, 6), amp: 0, sp: R(.92, 1.1) * MEN[p.t].pace, side: R(-1, 1), q: 0, fall: 0, ax: p.x, az: p.z, stuck: 0, tries: 0, best: 1e9, e: p.e || null, lunge: 0, cool: 0, big: MEN[p.t].big || 0, low: !!(MEN[p.t].big || MEN[p.t].low), wheels: MEN[p.t].charge ? RUSH[MEN[p.t].charge].turn : 0, claws: MEN[p.t].claws || 0, push: MEN[p.t].push || 1 }; if (m.e) m.k = m.e.k; else settle(m); men.push(m); return m; }
  /* Has a troll room all around him here? */
  const fits = (x, z, y, b) => { for (let i = 0; i < 8; i++) { const k = under(x + Math.sin(i * .7854) * (b + .15), z + Math.cos(i * .7854) * (b + .15), y); if (!low(k) || Math.abs(nav.y[k] - y) > 1.4) return false; } return true; };
  /* Adds one soldier; returns nothing if nobody can stand there. */
  function add(p) {
    const b = MEN[p.t].big || 0, flat = b || MEN[p.t].low; ready(); if (p.on) { if (flat) return null; if (taken(p.x, p.z, p.y, .42)) return null; return make(p); }
    let k = under(p.x, p.z, p.y); if (k < 0) { k = nearest(p.x, p.z, p.y, 1); if (k < 0 || Math.hypot(cx(k) - p.x, cz(k) - p.z) > .7 || Math.abs(nav.y[k] - p.y) > 1) return null; p = { ...p, x: cx(k), z: cz(k) }; }
    if ((flat && !low(k)) || (b && !fits(p.x, p.z, nav.y[k], b))) return null; if (taken(p.x, p.z, nav.y[k], .48 + b)) return null; return make({ ...p, y: yAt(k, p.x, p.z) });
  }
  /* Adds a siege engine with its crew: p.kind 0 ladder, 1 ram, 2 catapult, 3 fire catapult, 4 scorpion, 5 small catapult, 6 hot oil, 7 siege tower, 8 rolling shield. */
  function engine(p) { ready(); return eng.add(p); }
  /* Free places in ranks around a square. dir: the way they face. */
  function places(goal, n, f, dx, dz, skip, big = 0) {
    const [SX, SZ] = big ? [1.95, 2.1] : [GX, GZ];
    const out = [], ex = -dz, ez = dx, gx = cx(goal), gz = cz(goal), A = Math.ceil(Math.sqrt(n * .75) * 2.2) + 3, B = Math.ceil(Math.sqrt(n * .75) * 1.9) + 3, up = !big && goal >= N, busy = men.filter(m => !skip.has(m));
    for (let b = -B; b <= B; b++) for (let a = -A; a <= A; a++) {
      const x = gx + ex * a * SX + dx * b * SZ, z = gz + ez * a * SX + dz * b * SZ; if (!inside(x, z)) continue; const k = under(x, z, up ? nav.y[goal] : heightAt(x, z)); if (k < 0 || nav.comp[k] !== nav.comp[goal] || (big && !fits(x, z, nav.y[k], big - .1))) continue;
      if (!up && (k >= N || grid.wat[cellAt(x, z)])) continue; const e = Math.hypot(a * SX, b * SZ); if (f.dist[k] > 2.1 * e + 4) continue;
      out.push({ x, z, k, a, b, y: nav.y[k], m: Math.max(Math.abs(a) * SX / 1.45, Math.abs(b) * SZ, f.dist[k] * .7 - 1.5) + (1 - Math.min(1, nav.pace[k])) * 7 + (nav.cost[k] > 1.25 ? .8 : 0) });
    }
    out.sort((p, q) => p.m - q.m); const got = []; for (const p of out) { if (got.length >= n) break; if (!busy.some(m => Math.abs(m.x - p.x) < .5 + big + m.big && Math.abs(m.z - p.z) < .5 + big + m.big && Math.abs(m.y - p.y) < 1)) got.push(p); } return got;
  }
  /* Where a block of soldiers would stand if dropped here. */
  function block(p, n, a) { ready(); const k = nearest(p.x, p.z, p.y, 1); if (k < 0) return []; const f = field(k, 60); return places(k, n, f, Math.sin(a), Math.cos(a), new Set()).sort((u, v) => v.b - u.b || u.a - v.a); }
  /* Rows filling a rectangle on the ground: from a corner, along two directions. */
  function area(p, ux, uz, lu, vx, vz, lv, t = 0) { ready(); const big = MEN[t].big || 0, [SX, SZ] = big ? [1.95, 2.1] : [GX, GZ], out = [], su = Math.sign(lu) || 1, sv = Math.sign(lv) || 1; for (let v = 0; v <= Math.abs(lv) + .01 && out.length < 1500; v += SZ) for (let u = 0; u <= Math.abs(lu) + .01; u += SX) { const x = p.x + ux * u * su + vx * v * sv, z = p.z + uz * u * su + vz * v * sv; if (!inside(x, z)) continue; const y = heightAt(x, z), k = under(x, z, y); if (k >= 0 && k < N && !grid.wat[cellAt(x, z)] && (!big || fits(x, z, y, big)) && !taken(x, z, y, .5 + big)) out.push({ x, z, y }); } return out; }

  const keepOf = id => { let o = w.get(id); while (o?.on && w.STACK[o.t] && w.get(o.on)) o = w.get(o.on); return o?.t === 'keep' || o?.t === 'barracks' ? o : null; };
  /* Where n men of one kind would stand around a place you point at: in ranks on the ground, in a row along a wall walk, close together on a tower, one at each window. a: the way they face. */
  function group(p, n, t, a) {
    ready(); const big = MEN[t].big || 0, flat = big || MEN[t].low, near = (u, v) => Math.hypot(u.x - p.x, u.z - p.z) - Math.hypot(v.x - p.x, v.z - p.z); if (flat && (p.on || p.top)) return [];
    const keep = (p.win || p.ins) && keepOf(p.on); if (keep) { // the whole keep: windows for archers, the rest inside, from the floor he points at
      const l = []; for (let o = keep; o && w.covered(o); o = w.objs.find(q => q.on === o.id && w.STACK[q.t])) if (o.t !== 'battle') l.push(o); const at = Math.max(0, l.findIndex(o => o.id === p.on)), by = l.map((o, i) => [Math.abs(i - at), o]).sort((u, v) => u[0] - v[0]).map(q => q[1]), win = p.win || MEN[t].shot ? by.flatMap(o => w.posts(o).filter(q => !q.no && !men.some(m => m.on === o.id && Math.hypot(m.x - q.x, m.z - q.z) < .3 && Math.abs(m.y - q.y) < .5)).sort(near).map(q => ({ x: q.x, y: q.y, z: q.z, a: q.a, on: o.id, dy: q.dy }))) : [];
      return [...win, ...by.flatMap(o => roomIn(w, o, men))].slice(0, n);
    }
    if (p.win) { const o = w.get(p.on); return w.posts(o).filter(q => !q.no && !men.some(m => m.on === o.id && Math.hypot(m.x - q.x, m.z - q.z) < .3 && Math.abs(m.y - q.y) < .5)).sort(near).slice(0, n).map(q => ({ x: q.x, y: q.y, z: q.z, a: q.a, on: o.id, dy: q.dy })); }
    if (p.on) { const o = w.get(p.on), r = war.room(o) - .5, out = [], s = .56; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const x = (i + (j & 1) * .5) * s, z = j * s * .87; if (Math.hypot(x, z) <= r && !taken(o.x + x, o.z + z, p.y, .42)) out.push({ x: o.x + x, y: p.y, z: o.z + z, on: p.on, dy: p.dy }); } return out.sort(near).slice(0, n); }
    const k = nearest(p.x, p.z, p.y, 1); if (k < 0) return []; if (!p.top) return places(k, n, field(k, 60), Math.sin(a), Math.cos(a), new Set(), big).map(q => ({ x: q.x, y: q.y, z: q.z }));
    const f = field(k, 45), l = [], walls = w.objs.filter(o => o.t === 'wall'), out = []; for (let q = N; q < 2 * N; q++) if (f.dist[q] < 45 && nav.pace[q] > 0 && nav.kind[q - N] === nav.kind[k % N] && !nav.high[q - N]) l.push(q); l.sort((u, v) => f.dist[u] - f.dist[v]);
    for (const q of l) { const y = nav.y[q]; let ax = 0, az = 0; for (const t of [0, .17, -.17, .33, -.33]) { if (out.length >= n) break; let x = cx(q), z = cz(q); if (t && !ax && !az) break; x += ax * t; z += az * t; for (const o of walls) { const S = wallOf(o), v = w.onWall(o, x, z), e = (x - v.x) * v.nx + (z - v.z) * v.nz; if (Math.hypot(x - v.x, z - v.z) < Math.max(S.half, -S.walk[0]) + .05) { const d = S.lanes.reduce((u, b) => Math.abs(b - e) < Math.abs(u - e) ? b : u); x = v.x + v.nx * d; z = v.z + v.nz * d; ax = v.nz; az = -v.nx; break; } } if (out.some(u => Math.hypot(u.x - x, u.z - z) < .62) || taken(x, z, y, .5)) continue; const g = under(x, z, y); if (g >= N) out.push({ x, y: yAt(g, x, z), z }); } }
    return out;
  }
  const stands = (x, z, y) => { ready(); const k = under(x, z, y); return k >= 0 && k < N && nav.pace[k] > 0; };

  // ---------- orders ----------
  /* p without a height means a building was clicked: go next to it, preferably where this side can get to. */
  function target(p, list) {
    if (p.y !== undefined) return nearest(p.x, p.z, p.y, 1.2, p.top ? null : k => k < N || nav.kind[k - N] <= GATE);
    const c = new Set(list.map(m => m.k >= 0 ? nav.comp[m.k] : 0)), k = nearest(p.x, p.z, 0, 0, k => k < N && c.has(nav.comp[k])); return k >= 0 && Math.hypot(cx(k) - p.x, cz(k) - p.z) < 6 ? k : nearest(p.x, p.z, 0, 0, k => k < N);
  }
  function send(s, list, want, quiet) {
    ready(); const goal = target(want, list); if (goal < 0 || !list.length) return null; const t0 = performance.now();
    if (!quiet || !orders[s]) { for (const m of men) if (m.s === s) m.o = null; orders[s] = { want, routes: [] }; } const O = orders[s]; O.goal = goal; O.told = ''; const groups = new Map(), all = new Set(list);
    for (const o of O.routes) o.men = o.men.filter(m => !all.has(m)); O.routes = O.routes.filter(o => o.men.length);
    for (const m of list) if (m.k >= 0) { const c = nav.comp[m.k] + (m.big ? .5 : m.low ? .25 : 0); (groups.get(c) || groups.set(c, []).get(c)).push(m); }
    for (let [c, g] of groups) {
      const big = g[0].big, flat = g[0].low; c = Math.floor(c); let partial = c !== nav.comp[goal], k = partial ? nearest(want.x, want.z, nav.y[goal], .6, q => nav.comp[q] === c && (flat ? low(q) : q < N || g[0].k >= N)) : goal; if (flat && !low(k)) k = nearest(want.x, want.z, nav.y[goal], .3, q => nav.comp[q] === c && low(q)); if (k < 0) continue; let f = way(k, flat);
      if (flat && !g.some(m => f.dist[m.k] < Infinity)) { const h = way(g[0].k, flat); k = nearest(want.x, want.z, nav.y[goal], .6, q => h.dist[q] < Infinity); partial = true; f = way(k, flat); } if (flat) { for (const m of g) if (f.dist[m.k] === Infinity) { free(m); rest(m); } g = g.filter(m => f.dist[m.k] < Infinity); if (!g.length) continue; }
      const o = { goal: k, partial, f, men: g, s, big: flat };
      g.sort((p, q) => f.dist[p.k] - f.dist[q.k]);
      // they face the way they came in
      const mid = g[g.length >> 1]; let b = mid.k, px = mid.x, pz = mid.z; while (f.dist[b] > 7 && f.next[b] >= 0) { b = f.next[b]; px = cx(b); pz = cz(b); } let dx = cx(k) - px, dz = cz(k) - pz, d = Math.hypot(dx, dz); if (d < .3) { dx = Math.sin(mid.a); dz = Math.cos(mid.a); d = 1; } dx /= d; dz /= d;
      o.face = Math.atan2(dx, dz); const spots = places(k, g.length, f, dx, dz, all, big), rows = new Map(); let far = 0; for (const p of spots) far = Math.max(far, f.dist[p.k]);
      // places fill up from the far end, seen from where they come in
      let e = mid.k; while (f.dist[e] > far + 2 && f.next[e] >= 0) e = f.next[e]; const back = field(e).dist; for (const p of spots) { const r = Math.floor(back[p.k] / .8); (rows.get(r) || rows.set(r, []).get(r)).push(p); }
      o.rows = [...rows].sort((p, q) => q[0] - p[0]).map(r => r[1]); o.near = far + 1.5; O.routes.push(o);
      for (const m of g) { free(m); m.o = o; m.go = true; m.ha = o.face; m.stuck = m.tries = 0; m.best = 1e9; m.ax = m.x; m.az = m.z; m.side = R(-1, 1); }
    }
    stats.field = performance.now() - t0; lastSay = 0; lastSave = performance.now(); return { total: list.length, short: O.routes.filter(o => o.partial).reduce((n, o) => n + o.men.length, 0) };
  }
  function march(s, want) {
    const list = men.filter(m => m.s === s && !m.on && !m.e), own = eng.list.filter(e => e.s === s && !eng.fixed(e)); let r = list.length ? send(s, list, want) : null; if (!own.length) return r;
    ready(); const o = orders[s]?.routes.find(o => !o.partial); if (r && o) eng.send(s, o, o.near); else if (!r) { const goal = target(want, own); if (goal < 0) return null; eng.send(s, { f: field(goal), goal }, 0); r = { total: 0, short: 0 }; } live = true; return r;
  }
  function halt(s) { orders[s] = null; eng.halt(s); for (const m of men) if (m.s === s && !m.e) { m.o = m.slot = null; if (!m.esc) { m.hx = m.x; m.hz = m.z; m.ha = m.a; } } }
  /* The first to arrive take the far places, so nobody has to push through those already standing. */
  function claim(m) { for (const r of m.o.rows) { let b = null, d = 1e9; for (const p of r) if (!p.by) { const e = (p.x - m.x) ** 2 + (p.z - m.z) ** 2; if (e < d) { d = e; b = p; } } if (b) { b.by = m; m.slot = b; m.hx = b.x; m.hz = b.z; return true; } } return false; }

  /* Every few seconds the route is worked out again with the jams in it, so some take another way round. */
  const jam = new Float32Array(2 * N); let turnOf = 0, lastJam = 0;
  function reroute(now) {
    if (now - lastJam < 1200) return; lastJam = now; const all = [0, 1].flatMap(s => orders[s]?.routes || []).filter(o => o.men.reduce((n, m) => n + (m.go && !m.slot), 0) > 25); if (!all.length) return; const o = all[turnOf++ % all.length];
    jam.fill(0); for (const m of men) if (m.k >= 0) jam[m.k] += m.go ? Math.max(0, 1 - m.v / SPEED * 1.6) * 2.2 : 3; const t0 = performance.now(); o.f = way(o.goal, o.big, jam); stats.field = performance.now() - t0;
  }

  // ---------- walking ----------
  const head = new Int32Array(HW * HD), hop = [], hash = m => (Math.floor((m.z + HZ) / HS) + 1) * HW + Math.floor((m.x + HX) / HS) + 1;
  function around(m, fn) { const h = hash(m); for (let b = -HW; b <= HW; b += HW) for (let a = -1; a <= 1; a++) for (let i = head[h + a + b]; i >= 0; i = hop[i]) fn(men[i], i); }
  /* The same, but further out (r cells), for trolls. */
  function wider(m, r, fn) { const h = hash(m); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const c = h + b * HW + a; if (c >= 0 && c < head.length) for (let i = head[c]; i >= 0; i = hop[i]) fn(men[i], i); } }
  /* A troll keeps his shoulders off walls, houses and edges: pushed sideways, never backwards, or he would stop in front of a gate. */
  function elbow(m, dt) { let x = 0, z = 0; for (let i = 0; i < 8; i++) { const u = Math.sin(i * .7854), v = Math.cos(i * .7854), k = under(m.x + u * .85, m.z + v * .85, m.y); if (!low(k) || Math.abs(nav.y[k] - m.y) > 1.6) { x -= u; z -= v; } } const sa = Math.sin(m.a), ca = Math.cos(m.a), b = Math.min(0, x * sa + z * ca); x -= sa * b; z -= ca * b; const l = Math.hypot(x, z); if (l > .3) shift(m, x / l * dt * 1.3, z / l * dt * 1.3); }
  function shift(m, dx, dz) {
    if (m.k < 0 || m.esc) return false; const D = m.o ? m.o.f.dist : m.f?.dist; let k = step(m.k, m.x + dx, m.z + dz, D); if (m.low) { if (!low(k)) k = -1; if (k < 0) { k = step(m.k, m.x + dx, m.z, D); if (low(k)) { m.k = k; m.x += dx; return true; } k = step(m.k, m.x, m.z + dz, D); if (low(k)) { m.k = k; m.z += dz; return true; } return false; } } if (k >= 0) { m.k = k; m.x += dx; m.z += dz; return true; }
    k = step(m.k, m.x + dx, m.z, D); if (k >= 0 && Math.abs(dx) > 1e-4) { m.k = k; m.x += dx; return true; } k = step(m.k, m.x, m.z + dz, D); if (k >= 0 && Math.abs(dz) > 1e-4) { m.k = k; m.z += dz; return true; } return false;
  }
  function rest(m) { m.go = false; m.hx = m.x; m.hz = m.z; }
  /* Picks the point to walk straight towards: his place if he can see it, else the furthest visible bit of the route. */
  function think(m) {
    const o = m.o;
    if (o && !m.slot) { const d = o.f.dist[m.k]; if (d < o.near && !claim(m) && d < o.near * .6) { m.o = null; rest(m); return; } }
    if (m.slot || !o) {
      if (sees(m.k, m.x, m.z, m.hx, m.hz, nav.boggy && o && m.slot && !(m.k < N && nav.bog[m.k]) && !(m.slot.k < N && nav.bog[m.slot.k]))) { m.ax = m.hx; m.az = m.hz; return; }
      if (!o) { rest(m); return; }
      // round a corner: walk to the nearest visible square on the way back from his place
      for (let k = m.slot.k, n = 0; n < 120 && k >= 0; n++, k = o.f.next[k]) { const x = cx(k), z = cz(k); if (Math.abs(x - m.x) < 9 && Math.abs(z - m.z) < 9 && sees(m.k, m.x, m.z, x, z)) { m.ax = x; m.az = z; return; } }
    }
    ahead(m, o.f, m.side);
  }
  /* The furthest bit of a route he can walk straight to; side: how far he keeps left or right of it. */
  function ahead(m, f, side) {
    let k = m.k, best = -1, dry = nav.boggy && !(k < N && nav.bog[k]) /* the way goes round the marsh, so no short cut through it */; for (let n = 1; n <= 22; n++) { k = f.next[k]; if (k < 0) break; if (dry && k < N && nav.bog[k]) dry = false; if (n < 3 || n % 4 === 0) { if (sees(m.k, m.x, m.z, cx(k), cz(k), dry)) best = k; else if (n > 2) break; } }
    if (best < 0) best = f.next[m.k]; if (best < 0) best = m.k;
    // spread out sideways where there is room, so they walk as a column and not in single file
    const X = cx(best), Z = cz(best), dx = X - m.x, dz = Z - m.z, d = Math.hypot(dx, dz) || 1; m.ax = X; m.az = Z; if (!side) return;
    for (const u of [2.6, 1.2, .5]) { const x = X - dz / d * side * u, z = Z + dx / d * side * u; if (sees(m.k, m.x, m.z, x, z, dry)) { m.ax = x; m.az = z; break; } }
  }
  /* One step towards the point he is heading for. */
  function walk(m, dt, home, haste = 1) {
    let dx = m.ax - m.x, dz = m.az - m.z; const d = Math.hypot(dx, dz); dx /= d || 1; dz /= d || 1; let f = home ? Math.min(1, d * 2.2 + .15) : 1, side = 0;
    // slow down behind the man in front, and lean past whoever is standing or coming the other way
    around(m, q => { if (q === m || q.hop || q.up || (m.big && !q.big) || Math.abs(q.y - m.y) > .9) return; const ex = q.x - m.x, ez = q.z - m.z, a = ex * dx + ez * dz, c = ex * -dz + ez * dx; if (a <= 0 || a > .95 || Math.abs(c) > .42) return; const along = q.go && q.k >= 0 ? q.v * (Math.sin(q.a) * dx + Math.cos(q.a) * dz) / (SPEED * (nav.pace[q.k] || 1)) * 1.12 : 0; if (along < -.2) side += .9; else if (along < .45) side += c > 0 ? -.5 : .5; f = Math.min(f, Math.max(q.go && along > -.2 ? .5 : .25, along, (a - .2) * 1.7)); });
    if (side) { side = Math.max(-1, Math.min(1, side)); const x = dx - dz * side * .7, z = dz + dx * side * .7, l = Math.hypot(x, z); dx = x / l; dz = z / l; }
    if (m.wheels) { const w = Math.atan2(dx, dz); m.a = turnTo(m.a, w, dt * m.wheels); f *= Math.max(.3, Math.cos(w - m.a)); dx = Math.sin(m.a); dz = Math.cos(m.a); }   // on wheels: only where the horses look
    const want = SPEED * haste * war.heroes.pace(m) * m.sp * nav.pace[m.k] * (m.wheels && nav.boggy && m.k < N && nav.bog[m.k] ? MARSH.ride : 1) * f; m.v += (want - m.v) * Math.min(1, dt * (m.wheels ? 1.6 : 7)); const s = Math.min(m.v * dt, d);
    if (!shift(m, dx * s, dz * s)) m.v *= .5; m.a = turnTo(m.a, Math.atan2(dx, dz), dt * 7); m.ph += s * (m.big ? 3.4 : 7.5); if (m.big) elbow(m, dt); m.amp += (Math.min(1, m.v / .7) - m.amp) * Math.min(1, dt * 8); return d;
  }
  /* Keeps his feet on whatever he walks on, and lets him fall if it is gone. */
  function foot(m, dt) { const y = yAt(m.k, m.x, m.z); if (m.y > y + .5 || m.fall > 0) { if (!(m.fall > 0) || m.top === undefined) m.top = m.y; m.fall += 15 * dt; m.y -= m.fall * dt; if (m.y <= y) { const d = m.top - y; m.y = y; m.fall = 0; m.top = undefined; war.landed(m, d); } } else m.y += (y - m.y) * Math.min(1, dt * 16); }
  function tick(dt) {
    ticks++; head.fill(-1); for (let i = 0; i < men.length; i++) { const h = hash(men[i]); hop[i] = head[h]; head[h] = i; }
    if (war.on) war.tick(dt); eng.tick(dt); const fight = war.on;
    for (let i = 0; i < men.length; i++) {
      const m = men[i]; if (m.dead) continue; if (m.e) { if (fight) war.crew(m, i, dt); continue; }
      if (fight && !m.esc) { if (m.fall > 0 && m.k >= 0 && !m.hop) foot(m, dt); else war.act(m, i, dt); continue; }
      if (!m.go) { if (m.amp) m.amp = Math.max(0, m.amp - dt * 6); if (m.a !== m.ha) m.a = turnTo(m.a, m.ha, dt * 5); continue; }
      if (m.k < 0) { m.go = false; continue; }
      if (m.esc) { // stuck in something that was just built: straight out to open ground
        const dx = cx(m.k) - m.x, dz = cz(m.k) - m.z, d = Math.hypot(dx, dz), s = Math.min(d, SPEED * .7 * dt); if (m.y > heightAt(m.x, m.z) + .3 && !(m.fall > 0)) m.top = m.y; if (d < .12) { m.esc = false; if (m.k >= 0 && m.y <= yAt(m.k, m.x, m.z) + .5) { if (m.fall > 0) war.landed(m, m.top - m.y); m.fall = 0; m.top = undefined; } } else { m.x += dx / d * s; m.z += dz / d * s; m.a = turnTo(m.a, Math.atan2(dx, dz), dt * 7); m.ph += dt * 8; m.amp = 1; }
        const y = heightAt(m.x, m.z); if (m.y > y + .3) { m.fall += 15 * dt; m.y = Math.max(y, m.y - m.fall * dt); } else m.y += ((m.k >= N ? nav.y[m.k] : Math.max(y, m.y - 2)) - m.y) * Math.min(1, dt * 5); continue;
      }
      if (!(m.fall > 0)) {
        if ((ticks + i) % 5 === 0 || Math.hypot(m.ax - m.x, m.az - m.z) < .4) think(m); if (!m.go) continue;
        const d = Math.hypot(m.ax - m.x, m.az - m.z), home = m.ax === m.hx && m.az === m.hz;
        if (home && d < .06) { m.v = 0; const y = yAt(m.k, m.x, m.z); if (Math.abs(y - m.y) < .02) { m.y = y; m.go = false; continue; } }
        walk(m, dt, home);
        // getting nowhere for a while: squeeze past; close to his place: that will do
        const left = m.slot ? Math.hypot(m.hx - m.x, m.hz - m.z) + (home ? 0 : 50) : m.o ? m.o.f.dist[m.k] + 100 : d; if (left < m.best - .12) { m.best = left; m.stuck = 0; m.q = Math.max(0, m.q - dt); } else if ((m.stuck += dt) > 1.6) { if (home && d < 1.1 && m.stuck > 3) { rest(m); if (m.o) m.ha = m.o.face; continue; } m.q = Math.min(1, m.q + dt * .5); if (m.stuck > 6) { m.best = 1e9; m.stuck = 0; m.tries++; const near = Math.hypot(m.hx - m.x, m.hz - m.z); if (m.slot && m.k < N && nav.cost[m.k] < 1.25 && (near < 3 ? m.tries > 1 : m.tries > 5)) { free(m); rest(m); continue; } } }
      }
      foot(m, dt);
    }
    if (purge) { purge = false; men = men.filter(m => !m.dead); return; }
    // keep them apart
    for (let i = 0; i < men.length; i++) {
      const m = men[i]; if (m.k < 0 || m.esc || m.e || m.hop || m.up) continue;
      around(m, (q, j) => {
        if (j <= i || q.k < 0 || q.esc || q.e || q.hop || q.up || m.big || q.big) return; let dx = q.x - m.x, dz = q.z - m.z; const both = !m.go && !q.go, g = both ? .42 : GAP * (1 - .45 * Math.max(m.q, q.q)); if (Math.abs(dx) > g || Math.abs(dz) > g || Math.abs(q.y - m.y) > .9) return;
        let d = Math.hypot(dx, dz); if (d >= g) return; if (d < .01) { dx = R(-1, 1); dz = R(-1, 1); d = Math.hypot(dx, dz) || 1; }
        // whoever is further along the same route has right of way; standing men give a little
        let a = both ? .5 : m.go ? q.go ? .5 : .8 : .2; if (m.go && q.go && m.o && m.o === q.o && !m.slot && !q.slot) a = m.o.f.dist[m.k] > m.o.f.dist[q.k] ? .75 : .25; if (m.push !== q.push) a = a * q.push / (a * q.push + (1 - a) * m.push); if (m.s === q.s && (m.mine || q.mine)) { /* his own men step aside for the one you play yourself, and do not push him */ const u = m.mine ? m : q; a = m.mine ? 0 : 1; if (u.go) { const X = u.ax - u.x, Z = u.az - u.z, l = Math.hypot(X, Z) || 1, e = (dx * -Z + dz * X) / l < 0 ? -1 : 1; dx = dx * .4 - Z / l * e * g; dz = dz * .4 + X / l * e * g; } }
        const c = (g - d) * .5 / d; shift(m, -dx * c * a, -dz * c * a); shift(q, dx * c * (1 - a), dz * c * (1 - a));
        if (fight) return; if (both) { rest(m); rest(q); return; }
        for (const u of [m, q]) if (!u.go && Math.hypot(u.hx - u.x, u.hz - u.z) > .22) { u.go = true; u.best = 1e9; u.stuck = 0; u.ax = u.hx; u.az = u.hz; }
      });
    }
    // trolls shove everybody out of their way
    for (let i = 0; i < men.length; i++) {
      const m = men[i]; if (!m.big || m.k < 0 || m.esc || m.dead) continue;
      wider(m, 3, (q, j) => {
        if (q === m || (q.big && j < i) || q.k < 0 || q.esc || q.e || q.hop || q.up || q.dead || Math.abs(q.y - m.y) > 1.4) return; let dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz); const g = GAP + m.big + q.big - (!m.go && !q.go ? .1 : 0); if (d >= g) return; if (d < .01) { dx = R(-1, 1); dz = R(-1, 1); d = Math.hypot(dx, dz) || 1; }
        const c = Math.min(.12, (g - d) * .5) / d, a = q.push / (q.push + m.push); shift(m, -dx * c * a, -dz * c * a); shift(q, dx * c * (1 - a), dz * c * (1 - a)); if (fight) return; if (!m.go && !q.go) { rest(m); rest(q); return; }
        for (const u of [m, q]) if (!u.go && Math.hypot(u.hx - u.x, u.hz - u.z) > .22) { u.go = true; u.best = 1e9; u.stuck = 0; u.ax = u.hx; u.az = u.hz; }
      });
    }
  }
  /* Off the table. */
  let purge = false; function gone(m) { purge = true; live = true; free(m); if (m.o) m.o.men = m.o.men.filter(q => q !== m); m.o = null; w.lost?.(); }
  const count = s => men.reduce((n, m) => n + (m.s === s), 0);
  function report(now) {
    for (let s = 0; s < 2; s++) {
      const O = orders[s]; let go = 0, all = 0, short = 0, there = 0; if (O) for (const o of O.routes) for (const m of o.men) { all++; if (o.partial) short++; else if (!m.go) there++; if (m.go) go++; }
      flags[s].visible = !!O && (go > 0 || short > 0); if (O) { const k = O.goal; if (k >= 0) flags[s].position.set(cx(k), nav.y[k], cz(k)); }
      if (O && all && w.watching() && O.told !== 'done') { const n = SIDES[s]; if (go) w.say(`${n}: ${there} of ${all} are there.${short ? ` ${short === all ? 'There is no way in' : `${short} have no way there`}, so they stop as close as they can.` : ''}`); else { w.say(short ? `${short} ${n.toLowerCase()} soldiers cannot get there. Break a wall or add a bridge and they go on.` : `All ${all} ${n.toLowerCase()} soldiers are there.`); } }
      if (O) O.told = go ? 'going' : 'done';
    }
    if (now - lastSave > 4000) { lastSave = now; w.changed(); }
  }
  /* Returns true while anything moves. */
  function update(dt, now) {
    if (!men.length && !eng.list.length && !war.lively()) { if (flags[0].visible || flags[1].visible) { flags[0].visible = flags[1].visible = false; w.wake(); } if (purge) { purge = false; } return false; }
    if (stale && !w.busy() && performance.now() - builtAt > (war.on ? 450 : 250)) { refresh(); live = true; } if (war.paused) return false; if (!war.on) reroute(now);
    if (!live && !war.on && !men.some(m => m.go) && !eng.moving() && !war.lively()) return false;
    const t0 = performance.now(); dt = Math.min(.15, dt * (war.on ? war.speed : 1)); const n = Math.max(1, Math.ceil(dt / (war.on ? .045 : .036))); for (let i = 0; i < n; i++) tick(dt / n); if (purge) { purge = false; men = men.filter(m => !m.dead); } war.after(dt); if (war.on && !eng.think(now)) war.think(now); stats.tick = performance.now() - t0;
    const busy = war.on || war.lively() || eng.moving() || men.some(m => m.go || m.amp > 0 || (!m.e && m.a !== m.ha)); setStill(!busy); if (!war.on && !war.over && (now - lastSay > 450 || !busy)) { lastSay = now; report(now); } draw(); if (live && !busy) w.changed(); return live = busy;
  }
  const A = { w, SIDES, SPEED, wider, halt() { halt(0); halt(1); flags[0].visible = flags[1].visible = false; }, get men() { return men; }, get ticks() { return ticks; }, make, settle, seat, ahead, walk, foot, shift, around, mesh, turnTo, count, gone, ready, rooms, places, fresh() { stale = true; refresh(); }, wake() { live = true; } };
  const eng = A.eng = createEngines(A), war = A.war = createWar(A);

  // ---------- the rest of the page ----------
  const r2 = v => Math.round(v * 100) / 100;
  // in a saved map 10-19 are siege engines, so soldiers from the tenth kind on are saved as 20 and up
  const code = t => t < 10 ? t : t + 10, kindOf = c => c >= 20 ? c - 10 : c;
  const save = () => [...men.filter(m => !m.e).map(m => m.on ? [m.s, code(m.t), r2(m.x), r2(m.y), r2(m.z), r2(m.a), m.on, r2(m.dy)] : [m.s, code(m.t), r2(m.x), r2(m.y), r2(m.z), r2(m.a)]), ...eng.save()];
  const clean = l => (Array.isArray(l) ? l : []).filter(q => Array.isArray(q) && q.length >= 6 && q.every(Number.isFinite) && inside(q[2], q[4])).slice(0, 5000).map(q => q[1] >= 10 && q[1] < 20 ? [q[0] ? 1 : 0, Math.min(18, q[1] | 0), ...q.slice(2, 6), Math.min(6, Math.max(0, q[6] | 0)), ...(q.length > 8 ? [q[7] | 0, q[8]] : [])] : [q[0] ? 1 : 0, code(Math.max(0, Math.min(MEN.length - 1, kindOf(q[1] | 0)))), ...q.slice(2)]);
  function load(l) { war.reset(); eng.clear(); men = []; orders[0] = orders[1] = null; stale = true; if (l.length) { ready(); for (const [s, t, x, y, z, a, on, dy, h] of l) t >= 10 && t < 20 ? eng.add({ s, kind: t - 10, x, y, z, a, crew: on, on: dy, dy: h, force: 1 }) : make({ s, t: kindOf(t), x, y, z, a, on, dy }); } live = true; still = false; setStill(true); draw(); w.shadows(); }
  /* Takes soldiers, or whole engines with their crew, off the table. */
  function drop(list) { const gone = new Set(list); for (const q of list) { const e = q.crew ? q : q.e; if (e) { e.crew.forEach(m => gone.add(m)); eng.drop(e); } } men = men.filter(m => !gone.has(m)); for (const O of orders) if (O) { for (const o of O.routes) o.men = o.men.filter(m => !gone.has(m)); O.routes = O.routes.filter(o => o.men.length); } orders.forEach((O, s) => { if (O && !O.routes.length) { orders[s] = null; flags[s].visible = false; } }); draw(); w.shadows(); }
  /* The soldier under the mouse. */
  function pick(o, d, max = 1e9) { let best = null, t1 = max; for (const m of men) { const x = m.x - o.x, y = m.y + (m.big ? 1.2 : .5) - o.y, z = m.z - o.z, t = x * d.x + y * d.y + z * d.z; if (t < 0 || t - .4 > t1) continue; const e = x * x + y * y + z * z - t * t; if (e < (m.big ? .9 : .15)) { t1 = t; best = m; } } return best?.e || (best ? best : eng.pick(o, d, max)); }
  /* Puts saved soldiers back on the table; whoever lost the wall or tower he stood on stands on the ground below. */
  function station(l) { ready(); load(l.map(q => { const e = q[1] >= 10 && q[1] < 20, on = e ? q[7] : q[6]; if (on && !w.get(on)) q = e ? q.slice(0, 7) : q.slice(0, 6); else if (on) return q; const k = under(q[2], q[4], q[3]); if (k < 0 || Math.abs(yAt(k, q[2], q[4]) - q[3]) < .6) return q; q = [...q]; q[3] = yAt(k, q[2], q[4]); return q; })); }
  return { war, engines: eng, station, prepare() { ready(); rooms(); }, engine, add, group, stands, block, area, march, halt, preview, drop, pick, load, save, clean, count, update, draw, geo, mapChanged() { stale = true; }, placed() { live = true; draw(); w.shadows(); }, get men() { return men; }, get orders() { return orders; }, stats };
}
