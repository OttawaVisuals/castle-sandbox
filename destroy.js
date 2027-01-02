// Castle sandbox: damage, collapse and fire. `w` is the live map as app.js hands it over.
import * as THREE from 'three';
import { SIZE, wallOf, glowU, ss } from './parts.js';
import { grid, cellAt, heightAt, inside, waterY } from './land.js';
import { SPELL, FOOTING } from './units.js';
import { HANG } from './works.js';
import { createEffects } from './effects.js';

const R = (a, b) => a + (b - a) * Math.random(), FLOORS = { round: 1, square: 1, keep: 1, gate: 1 }, STACK = { ...FLOORS, battle: 1, roof: 1, ruin: 1 };
const HP = { round: 3, square: 3, keep: 4, gate: 3, stairs: 2, hall: 3, elfhall: 3, elfhouse: 2, roundhall: 3, roundhouse: 2, dolmen: 2, townhouse: 2, gallery: .5, turret: 1.2, infirmary: 2, belltower: 2.5, barracks: 3, bridge: 2, wall: 2 };           // boulder hits; anything else falls at the first
/* seconds; in a battle fire is slower, so there is time to fight */
const BURN = { pine: 6, oak: 7, tall: 11, oldoak: 13, roundhall: 17, roundhouse: 13, cottage: 13, townhouse: 15, stakes: 7, gallery: 9, turret: 9, infirmary: 14, barracks: 16, belltower: 15, flag: 2.5, banner: 2.5, bridge: 13, wall: 9, stairs: 8, battle: 8, roof: 8, round: 14, square: 14, keep: 16, gate: 15 };   // seconds
const ALWAYS = { gallery: 1, infirmary: 1, barracks: 1, pine: 1, oak: 1, tall: 1, oldoak: 1, roundhall: 1, roundhouse: 1, cottage: 1, townhouse: 1, flag: 1, banner: 1, stakes: 1 }, LITTER = { rubble: 1, snag: 1, rock: 1, ruin: 1 }, TREE = { pine: 1, oak: 1, tall: 1, oldoak: 1 }, HUT = { roundhall: 3, roundhouse: 2 }, OLD = { cross: 1, menhir: 1, dolmen: 1 }, ELF = { elfhall: 3, elfhouse: 1, pavilion: 1 };
const burns = o => !!BURN[o.t] && (ALWAYS[o.t] || o.m === 1 || !!o.lift || !!o.hi);

export function createDestroy(w) {
  const fx = createEffects(w.scene), shots = [], falls = [], fires = new Map(), spots = [];
  let stale = false, sooty = false, lastDraw = 0, tick = 0, shake = 0, flash = 0;
  const alive = o => w.get(o.id) === o;
  const mark = (x, y, z, r, p) => { w.marks.push([x, y, z, r, p].map(v => Math.round(v * 100) / 100)); if (w.marks.length > 400) w.marks.shift(); sooty = true; };
  const hit = (...a) => w.hit?.(...a);
  const thump = (x, y, z, k) => { shake = Math.max(shake, k); };
  const flare = (x, y, z, k) => { if (k < flash) return; flash = k; glowU.flash.value.set(x, y, z, k); };

  // ---------- where things are ----------
  function away(p, x, y, z) {
    const dy = Math.max(p.y0 - y, 0, y - p.y1), dx = x - p.x, dz = z - p.z; if (p.cyl) return Math.hypot(Math.max(0, Math.hypot(dx, dz) - p.cyl), dy);
    const c = Math.cos(p.a), s = Math.sin(p.a); return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - p.h[0]), Math.max(0, Math.abs(dx * s + dz * c) - p.h[1]), dy);
  }
  function near(x, y, z, r) { const out = new Map(); for (const p of w.shapes()) { if (!alive(p.o)) continue; const d = away(p, x, y, z); if (d <= r && d < (out.get(p.o) ?? 1e9)) out.set(p.o, d); } return out; }
  /* Centre, half sizes and turn of a part, for breaking it up. */
  function body(o) {
    const y = w.footY(o), hb = HANG[o.t] && w.hungBox(o); if (hb) return { x: hb.x, y: (hb.y0 + hb.y1) / 2, z: hb.z, h: hb.cyl ? [hb.cyl, .8, hb.cyl, 0] : [hb.h[0], o.t === 'talus' ? .5 : 1, hb.h[1], hb.a] };
    if (o.lift && w.up(o)) { const L = w.dragLen(o), c = (o.x2 - o.x) / L, s = (o.z2 - o.z) / L; return { x: o.x + c * .3, y: y + L / 2, z: o.z + s * .3, h: [.2, L / 2, 1.1, w.dragAng(o)] }; }
    if (o.hi) return { x: (o.x + o.x2) / 2, y: y + .1, z: (o.z + o.z2) / 2, h: [Math.max(.6, w.dragLen(o) / 2 - 1.6), .3, .8, w.dragAng(o)] };
    if (o.t === 'wall' || o.t === 'bridge') { const S = o.t === 'wall' && wallOf(o), h = S ? S.crest : .8; return { x: (o.x + o.x2) / 2, y: y + h / 2, z: (o.z + o.z2) / 2, h: [w.dragLen(o) / 2, h / 2, S ? S.half - .02 : .6, w.dragAng(o)] }; }
    if (STACK[o.t]) { const c = SIZE[w.cls(o)], h = w.partH(o), k = o.t === 'roof' ? .7 : 1; return { x: o.x, y: y + h / 2, z: o.z, h: [c[0] * k, h / 2, c[1] * k, o.r * w.TURN] }; }
    const b = w.boxOf(o) || [.25, .8, .25], s = o.s || 1; return { x: o.x, y: y + b[1] * s / 2, z: o.z, h: [b[0] * s, b[1] * s / 2, b[2] * s, (o.r || 0) * w.TURN] };
  }
  const stuff = (o, burnt) => burnt ? 'burnt' : o.lift || o.hi ? 'wood' : o.t === 'gallery' ? 'wood' : HANG[o.t] ? ['stone', 'wood', 'pale', 'old'][o.m || 0] : o.t === 'infirmary' || o.t === 'barracks' ? ['house', 'house', 'pale', 'old'][o.m || 0] : TREE[o.t] || o.t === 'pit' ? 'leaf' : HUT[o.t] ? 'hut' : OLD[o.t] || o.m === 3 ? 'old' : o.t === 'cottage' || o.t === 'townhouse' ? 'house' : o.t === 'flag' || o.t === 'banner' || o.t === 'home' ? 'cloth' : o.t === 'roof' ? ['slate', 'thatch', 'tiles'][o.m || 0] : o.m === 2 || ELF[o.t] ? 'pale' : o.m || ['torch', 'lantern', 'brazier', 'campfire', 'snag', 'stakes'].includes(o.t) ? 'wood' : 'stone';
  const BITS = { gallery: 15, turret: 18, infirmary: 30, belltower: 40, barracks: 44, round: 34, square: 32, keep: 54, gate: 48, hall: 46, elfhall: 56, elfhouse: 34, pavilion: 22, townhouse: 36, cottage: 28, battle: 18, roof: 22, stairs: 18, ruin: 12, pine: 9, oak: 10, tall: 20, oldoak: 20, roundhall: 46, roundhouse: 28, cross: 9, menhir: 8, dolmen: 12, stakes: 7, pit: 6 };
  function crumble(o, at, dir, burnt, force = 1) { const n = o.hi ? 30 : BITS[o.t] || 5; fx.burst(at.x, at.y, at.z, at.h, stuff(o, burnt), n, dir, force); if (n > 9 && !TREE[o.t]) fx.dust(at.x, at.y - at.h[1], at.z, at.h[0] + .4, Math.min(12, n / 3 | 0), burnt ? 0x55504a : 0xb8a88e); }
  function litter(x, z, m, s = 1) { if (!inside(x, z) || grid.wat[cellAt(x, z)]) return; if (w.objs.some(o => o.t === 'rubble' && Math.hypot(o.x - x, o.z - z) < 1)) return; w.add({ t: 'rubble', x, z, r: R(0, 24), s: s * R(1.05, 1.4), ...(m && { m: +m }) }); }

  // ---------- breaking ----------
  function family(o) { const l = [o]; for (let i = 0; i < l.length; i++) l.push(...w.kids(l[i])); return l; }
  function smash(o, dir = [0, 0], burnt = false) {
    if (!alive(o)) return;
    if (o.t === 'wall') return smashWall(o, dir, burnt);
    const all = family(o), above = all.filter((k, i) => i && (STACK[k.t] || all.some(q => q !== o && STACK[q.t] && q.id === k.on))), at = body(o), cls = STACK[o.t] ? w.cls(o) : 0, fall = above.length ? topple(above, o, dir) : null;
    crumble(o, at, dir, burnt); for (const k of all) if (k !== o && !above.includes(k)) crumble(k, body(k), dir, false);
    w.drop(all); stale = true;
    if (FLOORS[o.t]) { w.add({ t: 'ruin', c: cls, x: o.x, z: o.z, r: o.r, ...(o.m && { m: o.m }), ...(burnt && { ch: .8 }), ...(o.on && { on: o.on }) }); if (!o.on) for (let i = 0; i < 2; i++) around(o.x, o.z, SIZE[cls][0] + .9, dir, o.m); }
    else if (TREE[o.t]) { if (burnt) w.add({ t: 'snag', x: o.x, z: o.z, r: o.r, s: o.s }); }
    else if (ELF[o.t]) { const n = ELF[o.t], a = o.r * w.TURN; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 1.9; litter(o.x + Math.cos(a) * u, o.z - Math.sin(a) * u, 2, 1.15); } }
    else if (['hall', 'cottage', 'townhouse', 'infirmary', 'barracks', 'belltower'].includes(o.t)) { const n = o.t === 'hall' || o.t === 'barracks' ? 3 : 2, a = o.r * w.TURN; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 1.7; litter(o.x + Math.cos(a) * u, o.z - Math.sin(a) * u, burnt || (o.m > 1 && o.m), 1.15); } }
    else if (HUT[o.t]) { const n = HUT[o.t]; for (let i = 0; i < n; i++) litter(o.x + Math.sin(i * 6.283 / n) * (n - 1.2), o.z + Math.cos(i * 6.283 / n) * (n - 1.2), burnt ? 1 : 3, 1.1); }
    else if (OLD[o.t]) litter(o.x, o.z, 3, .7);
    else if (o.t === 'stairs' || o.t === 'well') litter(o.x, o.z, burnt || (o.m === 3 && 3), .8);
    else if (o.t === 'bridge' && grid.wat[cellAt(at.x, at.z)]) fx.splash(at.x, waterY(grid.wat[cellAt(at.x, at.z)]), at.z, 24);
    if (fall) falls.push(fall);
  }
  function around(x, z, r, dir, m) { const a = Math.atan2(dir[0], dir[1]) + R(-1.5, 1.5) + (dir[0] || dir[1] ? 0 : R(0, 6.28)); litter(x + Math.sin(a) * r, z + Math.cos(a) * r, m); }
  /* Cuts a wall at two distances along it. Whatever hangs on it stays with its own piece. Returns the middle piece. */
  function carve(o, a, b, gap) {
    const L = w.dragLen(o); if (a < 1) a = 0; if (b > L - 1) b = L;
    const P = d => [o.x + (o.x2 - o.x) * d / L, o.z + (o.z2 - o.z) * d / L], y0 = w.footY(o), hung = w.kids(o).map(k => [k, w.onWall(o, k.x, k.z).u * L]), made = [];
    const piece = (p, q, e0, e1) => { const [x, z] = P(p), [x2, z2] = P(q), n = { ...o, x, z, x2, z2 }; delete n._y; delete n.id; delete n.e0; delete n.e1; if (e0) n.e0 = 1; if (e1) n.e1 = 1; const mine = v => { const d = w.onWall(o, v[0], v[1]).u * L; return d >= p && d <= q; }; if (o.h) n.h = o.h.filter(mine); if (o.sc) n.sc = o.sc.filter(mine).map(v => [v[0], v[1], v[2] + y0 - w.footY(n), v[3], v[4]]); w.add(n); made.push([n, p, q]); return n; };
    if (a > 0) piece(0, a, o.e0, gap); const mid = piece(a, b, a ? 0 : o.e0, b < L ? 0 : o.e1); if (b < L) piece(b, L, gap, o.e1);
    for (const [k, d] of hung) { const half = (k.l || 0) / 2, hole = gap && half && Math.min(b, d + half) - Math.max(a, d - half) > half * .7 /* most of this piece hangs over the hole */, m = ((hole && made.find(q => q[0] === mid)) || made.find(([, p, q]) => d >= p && d <= q) || made[0])[0]; k.on = m.id; if (k.dy !== undefined) k.dy += y0 - w.footY(m); }
    w.drop([o]); stale = true; return mid;
  }
  function smashWall(o, dir, burnt) {
    const len = w.dragLen(o), n = Math.max(1, Math.round(len / 2)), [dx, dz] = [(o.x2 - o.x) / len, (o.z2 - o.z) / len], S = wallOf(o), h = S.crest, big = o.g ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const u = (i + .5) * len / n, x = o.x + dx * u, z = o.z + dz * u, y = Math.max(grid.lev[cellAt(x, z)], w.footY(o));
      fx.burst(x, y + h / 2, z, [len / n / 2, h / 2, S.half - .12, w.dragAng(o)], burnt ? 'burnt' : ['stone', 'wood', 'pale', 'old'][o.m || 0], Math.min(22 + big * 14, (90 + big * 60) / n | 0), dir); if (i % 2 === 0 || n < 3) fx.dust(x, y, z, 1.2 + big * .5, 6 + big * 3, burnt ? 0x55504a : undefined);
      hit(x, y + 1.5, z, 1.5, 55); const s = i % 2 ? 1 : -1; if (n < 5 || i % 2) litter(x - dz * (.7 + big * .35) * s, z + dx * (.7 + big * .35) * s, burnt || o.m, (burnt ? .7 : .95) + big * .2);
    }
    for (const k of w.kids(o)) crumble(k, body(k), dir, false); w.drop(family(o)); stale = true;
  }
  function breach(o, d, half, dir) { smashWall(carve(o, d - half, d + half, true), dir); }

  /* Damage from a boulder (1), falling stone (less) or a blast (lots). at: {x, y, z, n} */
  function hurt(o, amount, at, dir) {
    if (!alive(o) || o.t === 'home' || o.t === 'pit') return; if (o.t === 'postern' || o.t === 'talus') return hurt(w.get(o.on) || {}, amount, at, dir); w.stir?.(); const hp = (HP[o.t] || 1) * (o.t === 'wall' ? wallOf(o).strong : o.m === 1 || o.hi ? .5 : 1);
    if (o.t === 'wall') {
      const d = w.onWall(o, at.x, at.z), L = d.L; if (at.y < w.footY(o) + 1.9 && (at.x - d.x) * d.nx + (at.z - d.z) * d.nz > 0 && w.fit(o, d.u * L).talus) amount *= FOOTING.stop; /* a sloped foot holds it up */ o.h = o.h || []; o.h.push([at.x, at.z, amount].map(v => Math.round(v * 100) / 100));
      const close = o.h.filter(q => { const e = w.onWall(o, q[0], q[1]); return Math.abs(e.u - d.u) * L < 1.9; });
      if (close.reduce((s, q) => s + q[2], 0) >= hp) { const u = close.reduce((s, q) => s + w.onWall(o, q[0], q[1]).u, 0) / close.length * L; o.h = o.h.filter(q => !close.includes(q)); return breach(o, u, 1.9, dir); }
    } else { o.d = Math.round(((o.d || 0) + amount) * 100) / 100; if (o.d >= hp) { if (o.lift && w.up(o)) { o.d = 0; return w.fell(o); } /* the chains break and it comes down */ return smash(o, dir); } }
    if (at.n && Math.abs(at.n[1]) < .5 && !TREE[o.t] && o.t !== 'stakes') { (o.sc = o.sc || []).push([at.x, at.z, at.y - w.footY(o), Math.atan2(at.n[0], at.n[2]), R(.8, 1.25)].map(v => Math.round(v * 1000) / 1000)); if (o.sc.length > 8) o.sc.shift(); stale = true; }
  }

  // ---------- falling ----------
  /* Everything that lost its support comes down as one tilting stack; each part bursts when it lands. */
  function topple(parts, from, dir) {
    const y0 = Math.min(...parts.map(o => w.footY(o))), g = new THREE.Group(), back = Math.hypot(...dir) ? [-dir[0], -dir[1]] : (a => [Math.sin(a), Math.cos(a)])(R(0, 6.28)); g.position.set(from.x, y0, from.z);
    const inv = new THREE.Matrix4().makeTranslation(-from.x, -y0, -from.z), list = parts.map(o => {
      const m = inv.clone().multiply(w.partM(o)), geo = w.variantGeo(w.variant(o)), meshes = Object.keys(geo).map(k => { const q = new THREE.InstancedMesh(geo[k], w.mats[k], 1); q.setMatrixAt(0, m); q.setColorAt(0, fx.WHITE); q.frustumCulled = false; q.receiveShadow = true; g.add(q); return q; });
      return { o, meshes, b: body(o), p: new THREE.Vector3(o.x - from.x, w.footY(o) - y0, o.z - from.z), big: !!STACK[o.t] };
    });
    w.scene.add(g); const base = from.on ? w.get(from.on) : null;
    return { g, list, y: y0, vy: 0, a: 0, va: R(.05, .2), axis: new THREE.Vector3(back[1], 0, -back[0]).normalize(), dir: back, from, base, top: base ? w.footY(base) + w.partH(base) : 0 };
  }
  const tmp = new THREE.Vector3();
  function fall(f, dt) {
    f.vy += 13 * dt; f.y -= f.vy * dt; f.va += 1.05 * dt; f.a += f.va * dt; f.g.position.y = f.y; f.g.quaternion.setFromAxisAngle(f.axis, f.a); f.g.updateMatrixWorld(true);
    f.list = f.list.filter(k => {
      tmp.copy(k.p).applyMatrix4(f.g.matrixWorld); const on = inside(tmp.x, tmp.z), over = f.base && alive(f.base) && Math.hypot(tmp.x - f.from.x, tmp.z - f.from.z) < 1.7;
      const gy = over ? f.top : on ? heightAt(tmp.x, tmp.z) : -3.3; if (tmp.y > gy + .1) return true;
      const c = tmp.clone(), at = { x: c.x, y: gy + k.b.h[1] * .7, z: c.z, h: [k.b.h[0], k.b.h[1] * .7, k.b.h[2], 0] }; crumble(k.o, at, f.dir, false, 1.1); for (const m of k.meshes) { f.g.remove(m); m.dispose(); }
      if (k.big && k.o.t !== 'ruin') {
        const hard = k.o.t === 'keep' ? 1 : FLOORS[k.o.t] ? .6 : .25; thump(c.x, gy, c.z, hard * .16); stale = true; if (FLOORS[k.o.t]) { if (over) around(f.from.x, f.from.z, 3.1, f.dir, k.o.m); else litter(c.x + R(-.8, .8), c.z + R(-.8, .8), k.o.m, 1.1); }
        for (const [o] of near(c.x, gy + 1.5, c.z, 2.3)) if (!LITTER[o.t] && alive(o) && !(over && family(f.base).includes(o) && o !== f.base)) hurt(o, hard, { x: c.x, y: gy + 1.5, z: c.z }, f.dir);
        hit(c.x, gy + .5, c.z, FLOORS[k.o.t] ? 2 : 1.4, 50 + 130 * hard); const wt = on && grid.wat[cellAt(c.x, c.z)]; if (wt) fx.splash(c.x, waterY(wt), c.z, 20);
      }
      return false;
    });
    if (!f.list.length) { w.scene.remove(f.g); return false; } return true;
  }

  // ---------- fire ----------
  function ignite(o, x, z) {
    if (!alive(o) || !burns(o) || fires.has(o.id) || (o.ch || 0) > .95) return;
    if (o.t === 'wall') { const L = w.dragLen(o); if (L > 4.4) { const d = Math.min(L - 1.6, Math.max(1.6, w.onWall(o, x, z).u * L)); o = carve(o, d - 1.6, d + 1.6, false); } }
    fires.set(o.id, { o, dur: BURN[o.t] * R(.85, 1.15) * (w.siege?.() ? 2.4 : 1), t: (o.ch || 0) * BURN[o.t], out: 0 }); stale = true;
  }
  function pointOn(o) {
    const l = w.shapes().filter(p => p.o === o); if (!l.length) { const b = body(o); return [b.x, b.y, b.z]; }
    const p = l[Math.random() * l.length | 0], y0 = Math.max(p.y0, w.footY(o)), v = Math.random(), y = y0 + (p.y1 - y0) * v, thin = TREE[o.t] || o.t === 'cottage' || o.t === 'townhouse' || o.t === 'roof' ? 1 - v * .75 : 1;
    if (p.cyl) { const a = R(0, 6.28); return [p.x + Math.sin(a) * p.cyl * thin, y, p.z + Math.cos(a) * p.cyl * thin]; }
    let a = R(-1, 1), b = R(-1, 1); if (p.h[1] > .8 && !TREE[o.t]) Math.random() < .5 ? a = Math.sign(a) : b = Math.sign(b); a *= p.h[0] * thin; b *= p.h[1] * thin; const c = Math.cos(p.a), s = Math.sin(p.a); return [p.x + a * c + b * s, y, p.z - a * s + b * c];
  }
  const smoke = (x, y, z, s) => fx.puff(x, y, z, s, fx.shade(w.evening() ? 0xa89c90 : 0x8d867d, .18), [R(.1, .7), R(1.3, 2.6), R(-.3, .3)], R(1.3, 2.6));
  function burnOut(o) {
    if (o.lift && w.up(o)) { fires.delete(o.id); o.ch = .9; stale = true; return w.fell(o); } const b = body(o); fires.delete(o.id); mark(b.x, Math.max(.5, w.footY(o)) + .4, b.z, TREE[o.t] ? 1 : Math.max(b.h[0], b.h[2]) + .9, TREE[o.t] ? .5 : .75);
    if (TREE[o.t]) { for (let i = 0; i < 4; i++) smoke(b.x, b.y, b.z, .35); w.drop(family(o)); w.add({ t: 'snag', x: o.x, z: o.z, r: o.r, s: o.s }); stale = true; } else smash(o, [0, 0], true);
  }
  function blaze(dt) {
    tick += dt; const spread = tick > .5; if (spread) tick = 0; const crowd = Math.min(1, 9 / (fires.size + 1));
    const around2 = (x, y, z, hot) => { for (const [o, d] of near(x, y, z, 3.4)) if (burns(o) && o.t !== 'stakes' /* they only burn when something hot lands on them */ && !fires.has(o.id) && Math.random() < (d < hot ? .22 : .01) * (w.siege?.() ? .35 : 1)) ignite(o, x, z); };
    for (const f of [...fires.values()]) {
      const o = f.o; if (!alive(o)) { fires.delete(o.id); continue; } f.t += dt; const u = f.t / f.dur; if (u >= 1) { burnOut(o); continue; }
      if (spread && u > .08) { const b = f.b || body(o); if (Math.max(b.h[0], b.h[2]) < 2.6) hit(b.x, b.y - b.h[1] + .8, b.z, Math.max(b.h[0], b.h[2]) * .8 + .5, 13, null, 'fire'); else for (let i = 0; i < 3; i++) { const q = pointOn(o); hit(q[0], q[1], q[2], 1.1, 26, null, 'fire'); } }
      const c = Math.round(Math.min(1, u * 1.1) * 20) / 20; if (c !== o.ch) { o.ch = c; f.soot = true; }
      const b = f.b = f.b || body(o), big = Math.min(3, Math.max(.5, b.h[0] * b.h[1] / 1.5)) * ss(0, .15, u); f.out += dt * 36 * big * (.15 + .85 * crowd);
      // flames keep to a few hot spots that wander, so they read as tongues of fire
      if (!f.hot || (f.move -= dt) < 0) { f.move = R(.8, 1.6); f.hot = Array.from({ length: Math.ceil(3 + big * 2.5) }, () => pointOn(o)); }
      while (f.out > 1) { f.out--; const [x, y, z] = f.hot[Math.random() * f.hot.length | 0], s = o.t === 'flag' || o.t === 'banner' ? .4 : 1; fx.lick(x + R(-.28, .28) * s, y + R(-.1, .25), z + R(-.28, .28) * s, R(.35, .85) * s); if (Math.random() < .05) smoke(x, y + .9, z, R(.14, .34)); }
      if (spread && u > .12) for (let i = 0; i < 2; i++) around2(...pointOn(o), 1.25 + u * .6);
    }
    for (let i = spots.length - 1; i >= 0; i--) { const s = spots[i]; s.t += dt; if (s.t > s.dur) { spots.splice(i, 1); stale = true; continue; } const k = 1 - s.t / s.dur; if (Math.random() < dt * 26 * k) fx.lick(s.x + R(-.7, .7), s.y, s.z + R(-.7, .7), R(.3, .7) * (.4 + k)); if (Math.random() < dt * 3) smoke(s.x, s.y + .5, s.z, R(.2, .4)); if (spread) { around2(s.x, s.y + .4, s.z, 1.3); hit(s.x, s.y + .4, s.z, .9, 24 * k, null, 'fire'); } }
  }

  // ---------- shots ----------
  const G = 17;
  function shoot(h, hot) {
    const bx = w.camera.position.x - h.x, bz = w.camera.position.z - h.z, q = Math.atan2(bx, bz) + R(-.12, .12), D = 42, T = 1.7, x = h.x + Math.sin(q) * D, z = h.z + Math.cos(q) * D, y = 1.5;
    const p = fx.pools.rock.add({ held: 1, x, y, z, sx: .42, sy: .42, sz: .42, k: 1, c: hot ? new THREE.Color(0x4a2a18) : new THREE.Color(1, 1, 1), life: 9, q: new THREE.Quaternion() });
    shots.push({ p, hot, t: 0, T, vx: (h.x - x) / T, vz: (h.z - z) / T, vy: (h.y - y + .5 * G * T * T) / T, puff: 0 });
  }
  /* A boulder from a catapult on the table: from one point to another. */
  function hurl(a, b, hot, small, power, spell, side, by) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), T = Math.min(2.7, Math.max(1.1, d / 13)), p = fx.pools.rock.add({ held: 1, x: a.x, y: a.y, z: a.z, sx: spell ? .13 : small ? .19 : .3, sy: spell ? .13 : small ? .19 : .3, sz: spell ? .13 : small ? .19 : .3, k: 1, c: hot ? new THREE.Color(0x4a2a18) : new THREE.Color(1, 1, 1), life: 9, q: new THREE.Quaternion() });
    shots.push({ p, hot, small, spell, side, by, t: 0, T, k: power || (small ? .25 : .55), vx: (b.x - a.x) / T, vz: (b.z - a.z) / T, vy: (b.y - a.y + .5 * G * T * T) / T, puff: 0 });
  }
  const axis = new THREE.Vector3(), turn = new THREE.Quaternion(), vel = new THREE.Vector3();
  function fly(s, dt) {
    const p = s.p; s.t += dt; s.vy -= G * dt; vel.set(s.vx, s.vy, s.vz); const v = vel.length();
    if (s.k && s.t > .25 && w.struck(p.x, p.y, p.z, s.side)) { // a siege tower in the way
      delete p.held; p.life = 0; thump(p.x, p.y, p.z, .05 * s.k); hit(p.x, p.y, p.z, s.spell ? SPELL.r : .8, s.spell ? SPELL.hurt : s.small ? 95 : 125, s.by, s.spell ? 'magic' : 'stone'); fx.dust(p.x, p.y, p.z, .7, 6); if (!s.spell) fx.solid('rock', p.x, p.y, p.z, [-s.vx * .12 + R(-1, 1), R(.5, 2), -s.vz * .12 + R(-1, 1)], s.small ? [.19, .19, .19] : [.3, .3, .3], fx.WHITE, 3); if (s.hot) for (let i = 0; i < 16; i++) fx.lick(p.x + R(-.6, .6), p.y + R(-.6, .6), p.z + R(-.6, .6), R(.4, 1)); return false;
    }
    if (s.t > (s.k ? .3 : s.T - .12)) { const h = w.cast(new THREE.Vector3(p.x, p.y, p.z), vel.clone().divideScalar(v)); if (h && h.t <= v * dt + .45) { land(s, h); return false; } }
    p.x += s.vx * dt; p.y += s.vy * dt; p.z += s.vz * dt; p.q.premultiply(turn.setFromAxisAngle(axis.set(s.vz, 0, -s.vx).normalize(), 6 * dt));
    s.puff += dt; if (s.hot && s.puff > .022) { s.puff = 0; for (let i = 0; i < 2; i++) fx.lick(p.x + R(-.15, .15), p.y + R(-.1, .2), p.z + R(-.15, .15), R(.5, .95), .3); if (Math.random() < .55) smoke(p.x - s.vx * .02, p.y, p.z - s.vz * .02, R(.2, .4)); flare(p.x, p.y, p.z, 1.1); }
    if (p.y < -3.2 || s.t > 6) { p.life = 0; delete p.held; fx.dust(p.x, -3.2, p.z, .5, 5); return false; } return true;
  }
  function land(s, h) {
    const n = Math.hypot(s.vx, s.vz) || 1, dir = [s.vx / n, s.vz / n], p = s.p, wt = !h.o && grid.wat[cellAt(h.x, h.z)]; delete p.held; p.life = 0; const f = s.k || 1; thump(h.x, h.y, h.z, .07 * f); hit(h.x + h.n[0] * .3, h.y + .3, h.z + h.n[2] * .3, s.spell ? SPELL.r : s.small ? .62 : s.k ? s.hot ? 1.15 : .8 : 1.4, s.spell ? SPELL.hurt : s.small ? 95 : s.k ? 125 : 170, s.by, s.spell ? 'magic' : 'stone');
    if (wt) { fx.splash(h.x, waterY(wt), h.z, 26); if (s.hot) for (let i = 0; i < 6; i++) fx.puff(h.x, h.y + .4, h.z, .5, fx.shade(0xd8d8d4)); return; }
    if (!s.spell) fx.solid('rock', h.x + h.n[0] * .5, h.y + h.n[1] * .5, h.z + h.n[2] * .5, [-dir[0] * R(1, 3) + R(-1, 1), R(2, 4), -dir[1] * R(1, 3) + R(-1, 1)], s.small ? [.19, .19, .19] : s.k ? [.3, .3, .3] : [.42, .42, .42], s.hot ? new THREE.Color(0x4a3a30) : fx.WHITE, 3);
    if (h.o) { const b = body(h.o); fx.burst(h.x + h.n[0] * .2, h.y, h.z + h.n[2] * .2, [.4, .4, .4, 0], stuff(h.o), 9, [-dir[0], -dir[1]], .8); fx.dust(h.x, h.y - .3, h.z, .5, 5); if (LITTER[h.o.t] && h.o.t !== 'ruin') { crumble(h.o, b, dir, false); w.drop([h.o]); stale = true; } else hurt(h.o, (s.hot && !burns(h.o) ? .8 : s.hot ? .4 : 1) * f, h, dir); }
    else { fx.burst(h.x, h.y + .2, h.z, [.5, .2, .5, 0], 'earth', s.spell ? 3 : 12, [0, 0], s.spell ? .6 : 1); fx.dust(h.x, h.y, h.z, .7, 6, 0x9a8460); mark(h.x, h.y + .2, h.z, .9, s.hot ? .5 : .28); }
    if (s.hot) {
      flare(h.x + h.n[0], h.y + .8, h.z + h.n[2], 2.6); for (let i = 0; i < 22; i++) fx.lick(h.x + R(-.8, .8), h.y + R(-.2, .8), h.z + R(-.8, .8), R(.5, 1.2)); mark(h.x, h.y + .3, h.z, 1.7, .75);
      const on = h.o && h.n[1] < .5, gx = h.x + (on ? h.n[0] * .9 : 0), gz = h.z + (on ? h.n[2] * .9 : 0); if (inside(gx, gz) && !grid.wat[cellAt(gx, gz)]) spots.push({ x: gx, y: on ? heightAt(gx, gz) : h.y, z: gz, t: 0, dur: s.spell ? R(1.4, 2.2) : R(3, 4.5) });
      for (const [o] of near(h.x, h.y, h.z, 1.5)) ignite(o, h.x, h.z); stale = true;
    }
  }

  /* Something on the table burns for a while (a catapult): flames, light, soot, and it can set trees alight. */
  function burn(x, y, z, dur) { spots.push({ x, y, z, t: 0, dur }); mark(x, y, z, 1.7, .6); flare(x, y + 1, z, 1.6); stale = true; }

  // ---------- what the tools call ----------
  const straight = h => { const x = h.x - w.camera.position.x, z = h.z - w.camera.position.z, n = Math.hypot(x, z) || 1; return [x / n * .7, z / n * .7]; };
  function hammer(h) { const o = h.o, dir = straight(h); if (o.t === 'wall') { const d = w.onWall(o, h.x, h.z); breach(o, d.u * d.L, 1.9, dir); } else if (LITTER[o.t]) { crumble(o, body(o), dir, false); w.drop(family(o)); stale = true; } else smash(o, dir); thump(h.x, h.y, h.z, .04); }
  /* What a pick does to a wall: chips, and now and then (amount) a piece comes out. n: which way is out. */
  function chip(o, x, z, y, n, amount) { if (!alive(o)) return; fx.burst(x, y, z, [.25, .25, .25, 0], stuff(o), amount ? 9 : 3, n, .6); if (amount) { fx.dust(x, y - .3, z, .5, 4); hurt(o, amount, { x, y, z, n: [n[0], 0, n[1]] }, [-n[0] * .6, -n[1] * .6]); } }
  /* A troll or a siege engine goes over sharpened stakes. */
  function crush(x, z, r = 1.3) { for (const o of w.objs.filter(o => o.t === 'stakes' && Math.hypot(o.x - x, o.z - z) < r)) smash(o); }
  function fireball(x, y, z, r) {
    flare(x, y + 1.6, z, 2 + r * .6); thump(x, y, z, .1 + r * .03); mark(x, y + .3, z, r * .95, .9); for (let i = 0; i < 26 + r * 9; i++) { const a = R(0, 6.28), d = Math.sqrt(Math.random()) * r * .7; fx.lick(x + Math.cos(a) * d, y + R(0, 1.5), z + Math.sin(a) * d, R(.7, 1.9), 2.4); }
    fx.dust(x, y, z, r * .8, 22 + r * 5, 0x8d8172); if (!grid.wat[cellAt(x, z)]) fx.burst(x, y + .3, z, [r * .4, .3, r * .4, 0], 'earth', 20, [0, 0], 2);
  }
  /* A powder barrel somebody carried here (POWDER): bad for men, and two of them for a wall. */
  function bang(x, y, z, P) {
    fireball(x, y, z, P.r); hit(x, y + .5, z, P.r, P.hurt, null, 'powder'); let wall = null, d = P.r + .2; for (const o of w.objs) if (o.t === 'wall' && Math.abs(w.footY(o) - y) < 3.5) { const e = w.onWall(o, x, z), l = Math.hypot(e.x - x, e.z - z), q = l - wallOf(o).half + .62; if (q < d) { d = q; wall = [o, e, l]; } }
    const l = [...near(x, y + 1, z, 1.7).keys()].filter(o => STACK[o.t] && o.t !== 'ruin' && !o.on); if (wall) { const [o, e, l] = wall, n = [(x - e.x) / (l || 1), (z - e.z) / (l || 1)]; const r = wallOf(o).half + .04; hurt(o, P.wall, { x: e.x + n[0] * r, y: y + .9, z: e.z + n[1] * r, n: [n[0], 0, n[1]] }, [-n[0] * .9, -n[1] * .9]); }
    for (const o of l) hurt(o, P.tower, { x, y: y + 1, z }, [0, 0]); for (const [o] of near(x, y + .6, z, 1.9)) if (alive(o) && Math.random() < .6) ignite(o, x, z); stale = true;
  }
  function blast(x, y, z, r) {
    hit(x, y + .5, z, r, 260); fireball(x, y, z, r);
    const out = (px, pz) => { const n = Math.hypot(px - x, pz - z) || 1; return [(px - x) / n * 1.2, (pz - z) / n * 1.2]; };
    for (const o of w.objs.filter(k => k.t === 'wall')) { const e = w.onWall(o, x, z), d = Math.hypot(e.x - x, e.z - z); if (d < r && Math.abs(w.footY(o) - y) < 7) breach(o, e.u * e.L, Math.max(1.2, Math.sqrt(r * r - d * d)), out(e.x, e.z)); }
    const caught = near(x, y + 1, z, r * .85); for (const o of [...caught.keys()].sort((a, b) => (a.on ? 1 : 0) - (b.on ? 1 : 0))) if (alive(o) && o.t !== 'wall') { if (LITTER[o.t] && o.t !== 'ruin') { crumble(o, body(o), out(o.x, o.z), false); w.drop(family(o)); stale = true; } else smash(o, out(o.x, o.z)); }
  }
  function douse() { for (const f of fires.values()) { const b = body(f.o); for (let i = 0; i < 4; i++) fx.puff(b.x + R(-1, 1), b.y, b.z + R(-1, 1), R(.3, .6), fx.shade(0xd8d8d4)); } fires.clear(); spots.length = 0; stale = true; }
  function stop() { shots.length = 0; for (const f of falls) { w.scene.remove(f.g); f.g.traverse(m => m.isInstancedMesh && m.dispose()); } falls.length = 0; fires.clear(); spots.length = 0; fx.clear(); stale = sooty = false; shake = flash = 0; glowU.flash.value.w = 0; }

  function update(dt, now) {
    dt = Math.min(dt, .05); if (!shots.length && !falls.length && !fires.size && !spots.length && !stale && !sooty && !busy) return false;
    for (let i = shots.length - 1; i >= 0; i--) if (!fly(shots[i], dt)) shots.splice(i, 1);
    for (let i = falls.length - 1; i >= 0; i--) if (!fall(falls[i], dt)) falls.splice(i, 1);
    if (fires.size || spots.length) blaze(dt);
    const live = fx.step(dt); flash *= Math.exp(-6 * dt); if (flash < .02) flash = 0; glowU.flash.value.w = flash; shake = shake < .002 ? 0 : shake * Math.exp(-7 * dt);
    if (sooty) { sooty = false; w.soot(); }
    if (stale) for (const o of w.objs.filter(o => o.hi)) { delete o._s; if (!w.hang(o)) smash(o); } // what held it up is gone
    if (stale || (fires.size && now - lastDraw > 350)) { const solid = stale; stale = false; lastDraw = now; for (const f of fires.values()) f.b = null; w.redraw(solid); w.changed(); }
    return busy = !!(live || shots.length || falls.length || fires.size || spots.length || flash || shake);
  }
  let busy = false;
  const kick = f => (...a) => { busy = true; f(...a); };
  /* Fires light what is around them, like torches do. */
  const lights = () => { const k = w.evening() ? 1.5 : 4, l = [...fires.values()].map(f => { const b = f.b || body(f.o); return { x: b.x, y: b.y + b.h[1] + .2, z: b.z, r: 5 + Math.min(3, b.h[0]), p: k * (TREE[f.o.t] || f.o.t === 'flag' ? .6 : 1) }; }); for (const s of spots) l.push({ x: s.x, y: s.y + .6, z: s.z, r: 5, p: k * .8 }); return l; };
  return { lit: id => fires.has(id), burns, body, kindle: kick(ignite), smash: kick(smash), bang: kick(bang), chip: kick(chip), crush: kick(crush), throw: kick(hurl), burn: kick(burn), jolt: kick(k => thump(0, 0, 0, k)), get fx() { busy = true; return fx; }, shoot: kick(shoot), hammer: kick(hammer), blast: kick(blast), douse: kick(douse), stop, update, lights, get shake() { return shake; }, get burning() { return fires.size + spots.length; }, get state() { return { shots: shots.length, falls: falls.length, fires: fires.size, spots: spots.length }; } };
}
