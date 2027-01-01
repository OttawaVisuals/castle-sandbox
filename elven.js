// Castle sandbox: the elven look (m: 2 on a part). Same sizes as the stone parts, so soldiers, ladders, damage and
// saved maps need no rules of their own; only the shapes differ: ogee arches, slender columns, swept leaf-green roofs.
import * as THREE from 'three';
import { put, at, box, cyl, rough, blob, rr, rnd, lerp, ARCH, SIZE, FLOOR_H, WALL_H } from './parts.js';

const DEEP = 14, IVORY = 0xf6eedb, SHADE = 0xc9c4b0, BASE = 0xd9d3c1, GOLD = 0xdcb55c, LEAF = 0xffffff, DARK = 0x26302c, PALEWOOD = 0xc3b592, H = Math.PI / 2;

// ---------- shapes ----------
const quad = (a, c, b, n) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
/* An S-curved (ogee) arch from its left foot over the tip to its right foot. w: half width, s: where it starts to bend, t: tip. */
function ogee(w, s, t, n = 3) {
  const d = t - s, a = [-w, s], m = [-.48 * w, s + .68 * d], l = [a, ...quad(a, [-w, s + .45 * d], m, n), ...quad(m, [-.09 * w, s + .8525 * d], [0, t], n)];
  return [...l, ...l.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
}
const poly = (pts, depth) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2); };
const arch = (w, s, t, y0, d, n) => poly([[-w, y0], ...ogee(w, s, t, n), [w, y0]], d);                                                           // a filled arch
const band = (w, s, t, y0, b, d, n) => poly([[-w - b, y0], ...ogee(w + b, s, t + b * 1.9, n), [w + b, y0], [w, y0], ...ogee(w, s, t, n).reverse(), [-w, y0]], d);   // just its frame
const panel = (W, top, w, s, t, y0, d, n) => poly([[-W, y0], [-W, top], [W, top], [W, y0], [w, y0], ...ogee(w, s, t, n).reverse(), [-w, y0]], d);    // a piece of wall with the arch cut out
/* A roof that sweeps in and then up to a point. seg 4 gives a square one. */
function sweep(r, h, seg, droop = .16) {
  const p = [[.72, -droop * .4], [.98, -droop], [1, -droop * .7], [.86, .04], [.66, .15], [.46, .31], [.29, .51], [.15, .74], [.05, .93], [0, 1]].map(([a, b]) => new THREE.Vector2(a * r, b < 0 ? b : b * h));
  let g = new THREE.LatheGeometry(p, seg); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(8, Math.round(r * 5)), uv.getY(i) * (r + h) * 1.1);
  if (seg < 9) { g.rotateY(Math.PI / seg); g = g.toNonIndexed(); g.computeVertexNormals(); } return g;
}
const finial = (x, y, z, k = 1) => { put('gold', cyl(.02 * k, .07 * k, .2 * k, 6), x, y + .08 * k, z, { c: GOLD }); put('gold', new THREE.OctahedronGeometry(.11 * k).scale(1, 1.5, 1), x, y + .3 * k, z, { c: GOLD }); put('gold', cyl(.001, .04 * k, .5 * k, 5), x, y + .66 * k, z, { c: GOLD }); };
const column = (x, z, y0, y1, r = .1) => { put('pale', cyl(r * .82, r, y1 - y0, 7), x, (y0 + y1) / 2, z, { c: IVORY }); put('pale', cyl(r * 1.7, r * .9, .16, 7), x, y1 - .08, z, { c: IVORY }); put('pale', cyl(r * 1.1, r * 1.7, .16, 7), x, y0 + .08, z, { c: IVORY }); };
/* A leaf-shaped tooth on a parapet. */
const leaf = (x, y, z, ry, w = .23, h = .92) => put('pale', poly([[-w * .7, 0], ...ogee(w, h * .28, h, 2), [w * .7, 0]], .13), x, y, z, { ry, c: IVORY });
const lancet = (x, y, z, ry, w = .2, h = 1.3) => { put('glow', arch(w, h * .5, h, 0, .05, 2), x, y, z, { ry, c: DARK }); };

// ---------- walls and bridges ----------
/* One straight stretch of wall, standing on its own ground. L: how long. */
export function wall(L) {
  const h = WALL_H, t = 1.25, n = Math.max(1, Math.round(L / 2.1)), s = L / n;
  put('pale', box(L, h + DEEP, t), 0, (h - DEEP) / 2, 0); put('pale', box(L, DEEP + .5, t + .44), 0, (.5 - DEEP) / 2, 0, { c: BASE }); put('pale', box(L, .16, t + .2), 0, .58, 0, { c: IVORY });
  put('pale', box(L, .2, t + .3), 0, h - .1, 0, { c: IVORY }); put('gold', box(L, .05, t + .18), 0, h - .26, 0, { c: GOLD });
  for (let i = 0; i < n; i++) {
    const u = -L / 2 + s * (i + .5), w = Math.min(.74, s * .34);
    put('pale', arch(w, 1.7, 3.25, .66, .04), u, 0, t / 2 + .01, { c: SHADE }); put('pale', band(w, 1.7, 3.25, .66, .13, .2), u, 0, t / 2 + .06, { c: IVORY }); if (i % 2 === 0) lancet(u, 1.15, t / 2 + .035, 0, .13, 1.25);
    put('pale', band(w, 1.7, 3.25, .1, .12, .1, 2), u, 0, -t / 2 - .03, { c: IVORY });
    if (i) { put('pale', cyl(.1, .15, h - .5, 7), u - s / 2, h / 2 + .1, t / 2 + .06, { c: IVORY }); }
  }
  put('pale', box(L, .22, .24), 0, h + .11, t / 2 - .08, { c: IVORY });
  const q = Math.max(2, Math.round(L / .7)); for (let i = 0; i < q; i++) leaf(-L / 2 + (i + .5) * L / q, h + .18, t / 2 - .08, 0, .25, i % 3 === 1 ? 1.12 : .86);
}
/* The tall wall: a row of high arches with slender columns between them, and bigger leaves on top. W: its sizes (wallOf). */
export function great(L, W) {
  const h = W.top, f = W.half, t = f * 2, n = Math.max(1, Math.round(L / 2.7)), s = L / n;
  put('pale', box(L, h + DEEP, t), 0, (h - DEEP) / 2, 0); put('pale', box(L, DEEP + .8, t + .5), 0, (.8 - DEEP) / 2, 0, { c: BASE }); put('pale', box(L, .18, t + .34), 0, .88, 0, { c: IVORY });
  put('pale', box(L, .24, t + .36), 0, h - .12, 0, { c: IVORY }); put('gold', box(L, .06, t + .24), 0, h - .31, 0, { c: GOLD });
  for (let i = 0; i < n; i++) {
    const u = -L / 2 + s * (i + .5), w = Math.min(.95, s * .35);
    put('pale', arch(w, 3, 5.5, .97, .04), u, 0, f + .01, { c: SHADE }); put('pale', band(w, 3, 5.5, .97, .16, .26), u, 0, f + .08, { c: IVORY }); put('pale', band(w * .5, 2.5, 4, .97, .08, .14), u, 0, f + .05, { c: IVORY }); lancet(u, 1.5, f + .035, 0, .15, 1.9); lancet(u, 4.25, f + .035, 0, .09, .62);
    put('pale', band(w, 2.8, 5.2, .1, .13, .1, 2), u, 0, -f - .03, { c: IVORY });
    if (i) { const x = u - s / 2; put('pale', cyl(.12, .2, h - .9, 7), x, h / 2 + .4, f + .1, { c: IVORY }); put('pale', cyl(.26, .13, .26, 7), x, h - .32, f + .12, { c: IVORY }); put('pale', cyl(.13, .17, 1.15, 7), x, h + .5, f + .06, { c: IVORY }); finial(x, h + 1.05, f + .06, .85); }
  }
  put('pale', box(L, .28, .32), 0, h + .13, f - .02, { c: IVORY }); put('pale', box(L, .14, .2), 0, h + .04, -f + .04, { c: IVORY });
  const q = Math.max(2, Math.round(L / .78)); for (let i = 0; i < q; i++) leaf(-L / 2 + (i + .5) * L / q, h + .22, f - .02, 0, .29, i % 3 === 1 ? 1.3 : 1);
}
/* Local x runs along the bridge; top(u) is the height of its deck, X(u) the place along it, low the ground or water bed below. */
export function bridge(len, top, X, low, W) {
  const [n, span, r] = ARCH(len), bot = low - 1.2;
  const s = [[-len / 2, bot]]; for (let i = 0; i <= 20; i++) s.push([X(i / 20), top(i / 20)]); s.push([len / 2, bot]);
  for (let i = n - 1; i >= 0; i--) { const cx = -len / 2 + .6 + span * (i + .5), y1 = top(cx / len + .5) - .34, y0 = Math.max(Math.min(low + .5, y1 - .7), y1 - r * 1.35), o = ogee(r, y0, y1, 4).reverse(); s.push([cx + r, bot], ...o.map(([x, y]) => [cx + x, y]), [cx - r, bot]); }
  put('pale', poly(s, W - .3), 0, 0, 0, { c: IVORY });
  const strip = (lo, hi, d, z, mat = 'pale', c = IVORY) => { const p = []; for (let i = 0; i <= 16; i++) p.push([X(i / 16), top(i / 16) + lo]); for (let i = 16; i >= 0; i--) p.push([X(i / 16), top(i / 16) + hi]); put(mat, poly(p, d), 0, 0, z, { c }); };
  strip(-.24, 0, W, 0); const q = Math.max(3, Math.round(len / .62));
  for (const k of [-1, 1]) {
    const z = k * (W / 2 - .06); strip(.52, .62, .16, z); strip(-.1, .06, .2, z); strip(-.2, -.14, .06, z + k * .06, 'gold', GOLD);
    for (let i = 0; i <= q; i++) { const u = (i + .001) / (q + .002), end = !i || i === q; if (end) { put('pale', cyl(.11, .15, 1.5, 7), X(u), top(u) + .55, z, { c: IVORY }); finial(X(u), top(u) + 1.28, z, .8); } else put('pale', cyl(.035, .055, .5, 5), X(u), top(u) + .3, z, { c: IVORY }); }
  }
}

// ---------- towers ----------
/* A ring of arches in front of a plain core: n sides of half width W, standing r from the middle. */
function arcade(n, W, r, y0, top, s, t, o = {}) {
  for (let i = 0; i < n; i++) at(0, 0, 0, i / n * Math.PI * 2 + (o.turn || 0), () => {
    put('pale', panel(W, top, W * (o.open || .66), s, t, y0, .16, o.n || 3), 0, 0, r); put('pale', band(W * (o.open || .66), s, t, y0, .06, .08, o.n || 3), 0, 0, r + .1, { c: IVORY });
    if (o.lit && i % o.lit === 0) lancet(0, y0 + (s - y0) * .2, o.core + .02, 0, W * .32, (t - y0) * .66);
  });
}
export function floor(kind, root) {
  const h = FLOOR_H[kind], [a, b] = SIZE[kind], y0 = root ? .95 : .2;
  if (kind === 'round') {
    const r = 1.88, W = r * Math.tan(Math.PI / 8) + .02;
    put('pale', cyl(1.66, 1.66, h, 16), 0, h / 2, 0, { c: SHADE }); arcade(8, W, r, y0, h - .1, root ? 1.75 : 1.5, 2.7, { lit: 2, core: 1.66 });
    for (let i = 0; i < 8; i++) { const q = (i + .5) * Math.PI / 4; column(Math.sin(q) * 2.02, Math.cos(q) * 2.02, y0, h - .1, .1); }
    if (root) { put('pale', cyl(2.12, 2.5, 1, 16), 0, .5, 0, { c: BASE }); put('pale', cyl(2.5, 2.5, DEEP, 16), 0, -DEEP / 2, 0, { c: BASE }); } else put('pale', cyl(2.14, 2.06, .22, 16), 0, .11, 0, { c: IVORY });
    put('pale', cyl(2.2, 2.02, .2, 16), 0, h - .1, 0, { c: IVORY }); put('gold', cyl(2.09, 2.09, .05, 16), 0, h - .24, 0, { c: GOLD }); return;
  }
  if (kind === 'gate') {
    const face = [[-a, -.4], [-1, -.4], ...ogee(1, 1.8, 3.7, 5), [1, -.4], [a, -.4], [a, h], [-a, h]];
    put('pale', poly(face, 2 * b)); put('pale', box(2 * a, DEEP, 2 * b), 0, -DEEP / 2 - .03, 0, { c: BASE });
    for (const k of [-1, 1]) {
      put('pale', band(1, 1.8, 3.7, 0, .16, .2, 5), 0, 0, k * (b + .04), { c: IVORY }); put('gold', band(1.2, 1.8, 4.05, 1.8, .035, .06, 5), 0, 0, k * (b + .03), { c: GOLD }); put('pale', box(2 * a + .1, .14, .16), 0, 5.72, k * (b + .03), { c: IVORY });
      for (const x of [-1.15, 1.15]) at(x, 4.1, k * (b + .01), k > 0 ? 0 : Math.PI, () => { lancet(0, 0, .01, 0, .2, 1.15); put('pale', band(.2, .57, 1.15, 0, .07, .12, 2), 0, 0, .03, { c: IVORY }); });
      for (const x of [-a, a]) column(x, k * b, 0, h - .1, .17); put('pale', cyl(.26, .26, .1, 12), 0, 5.05, k * (b + .04), { rx: H, c: IVORY }); put('gold', new THREE.OctahedronGeometry(.19).scale(.8, 1, .3), 0, 5.05, k * (b + .1), { c: GOLD });
      put('timber', box(.1, 2.3, .95), k * .93, 1.15, -b + .7, { c: PALEWOOD }); put('gold', box(.03, .07, .8), k * .87, 1.5, -b + .7, { c: GOLD });
    }
    return;
  }
  const keep = kind === 'keep', n = keep ? 3 : 2, W = a / n;
  put('pale', box(2 * a - .5, h, 2 * a - .5), 0, h / 2, 0, { c: SHADE });
  if (root) put('pale', box(2 * a + .6, DEEP + .9, 2 * b + .6), 0, (.9 - DEEP) / 2, 0, { c: BASE }); else put('pale', box(2 * a + .24, .2, 2 * b + .24), 0, .1, 0, { c: IVORY });
  for (let k = 0; k < 4; k++) at(0, 0, 0, k * H, () => {
    for (let i = 0; i < n; i++) at((i - (n - 1) / 2) * 2 * W, 0, 0, 0, () => {
      const mid = keep && i === 1, t = h - (mid ? .3 : .55), s = mid ? 1.9 : 1.6; put('pale', panel(W, h - .1, W * .68, s, t, y0, .18), 0, 0, a - .08); put('pale', band(W * .68, s, t, y0, .06, .08), 0, 0, a + .03, { c: IVORY });
      if (keep && root && mid && !k) { put('timber', arch(W * .5, 1.5, 2.5, .3, .1), 0, 0, a - .2, { c: PALEWOOD }); put('gold', box(.04, 1.7, .04), 0, 1.2, a - .13, { c: GOLD }); } else lancet(0, y0 + .5, a - .23, 0, W * .3, (t - y0) * .62);
      if (i) column(-W, a + .04, y0, h - .1, .1);
    });
    column(a - .02, a - .02, y0, h - .1, keep ? .26 : .16);
  });
  put('pale', box(2 * a + .36, .2, 2 * a + .36), 0, h - .1, 0, { c: IVORY }); put('gold', box(2 * a + .16, .05, 2 * a + .16), 0, h - .23, 0, { c: GOLD });
}
export function battlements(cls) {
  const [a, b] = SIZE[cls];
  if (cls === 'round') {
    put('pale', cyl(2.36, 2, .5, 20), 0, -.15, 0, { c: IVORY }); put('timber', cyl(1.98, 1.98, .06, 20), 0, .12, 0, { c: PALEWOOD });
    const g = new THREE.LatheGeometry([[2, 0], [2.36, 0], [2.32, .34], [2.04, .34], [2, 0]].map(p => new THREE.Vector2(...p)), 20).toNonIndexed(); g.computeVertexNormals(); put('pale', g, 0, .08, 0, { c: IVORY });
    for (let i = 0; i < 16; i++) { const q = i / 16 * Math.PI * 2; leaf(Math.sin(q) * 2.17, .4, Math.cos(q) * 2.17, q, .27, i % 4 ? .72 : 1.05); } return;
  }
  put('timber', box(2 * a, .06, 2 * b), 0, .06, 0, { c: PALEWOOD }); put('pale', box(2 * a + .4, .2, 2 * b + .4), 0, -.09, 0, { c: IVORY });
  for (const k of [-1, 1]) {
    put('pale', box(2 * a + .2, .3, .26), 0, .2, k * (b - .02), { c: IVORY }); put('pale', box(.26, .3, 2 * b + .2), k * (a - .02), .2, 0, { c: IVORY });
    for (const [m, along] of [[a, 0], [b, 1]]) { const n = Math.round((2 * m - .5) / .62), s = (2 * m - .5) / n; for (let i = 0; i < n; i++) { const u = -m + .25 + s * (i + .5), H1 = i % 2 ? .95 : .72; along ? leaf(k * (a - .02), .33, u, H, .26, H1) : leaf(u, .33, k * (b - .02), 0, .26, H1); } }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) if (cls === 'keep') at(x * (a - .4), 0, z * (a - .4), 0, () => { // four little open turrets
    put('pale', cyl(.92, .8, .5, 8), 0, .25, 0, { c: IVORY }); for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3; column(Math.sin(q) * .68, Math.cos(q) * .68, .5, 2.1, .08); } put('pale', cyl(.9, .8, .16, 12), 0, 2.16, 0, { c: IVORY }); put('leaf', sweep(1.14, 1.9, 12), 0, 2.26, 0, { c: LEAF }); finial(0, 4.1, 0, .8);
  }); else { put('pale', cyl(.16, .2, 1.35, 7), x * (a - .02), .62, z * (b - .02), { c: IVORY }); put('leaf', cyl(.001, .24, .7, 6), x * (a - .02), 1.62, z * (b - .02), { c: LEAF }); }
}
export function roof(cls, onB, h) {
  const [a] = SIZE[cls];
  if (cls === 'round') { for (let i = 0; i < 8; i++) { const q = (i + .5) * Math.PI / 4; column(Math.sin(q) * 1.82, Math.cos(q) * 1.82, -1, .28, .08); } put('leaf', sweep(2.8, h + .3, 18, .3), 0, .22, 0, { c: LEAF }); put('gold', cyl(2.62, 2.66, .05, 18), 0, .06, 0, { c: GOLD }); finial(0, h + .42, 0, 1.1); return; }
  if (cls === 'keep') {
    const r = (onB ? 2.6 : 3.7) * Math.SQRT2, y = onB ? -.9 : 0; put('leaf', sweep(r, h * .92, 4, .2), 0, y + .1, 0, { c: LEAF });
    const c = y + h * .5; put('pale', cyl(.62, .74, .7, 8), 0, c, 0, { c: IVORY }); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4; column(Math.sin(q) * .56, Math.cos(q) * .56, c + .3, c + 1.3, .06); } put('leaf', sweep(1.1, 2.5, 12), 0, c + 1.4, 0, { c: LEAF }); finial(0, c + 3.8, 0, 1.1); return;
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) column(x * (a - .3), z * (a - .3), -1, .28, .1); put('leaf', sweep((a + .55) * Math.SQRT2, h + .35, 4, .24), 0, .2, 0, { c: LEAF }); finial(0, h + .48, 0, 1.1);
}
/* How high the opening of an elven gate is, x from its middle. */
export function doorTop(x) { const l = ogee(.97, 1.8, 3.62, 5); x = -Math.min(.96, Math.abs(x)); for (let i = 1; i < l.length; i++) if (l[i][0] >= x) { const [a, b] = [l[i - 1], l[i]], d = b[0] - a[0]; return d ? lerp(a[1], b[1], (x - a[0]) / d) : b[1]; } return 1.8; }

// ---------- halls, houses and trees ----------
/* A long roof with S-curved sides whose ends sweep up. len along x, w: half its width, h: how high the ridge is above the eaves. */
function longRoof(len, w, h, lift) {
  const side = [[1, 0], [.86, .07], [.66, .2], [.46, .4], [.26, .66], [.1, .88], [0, 1]], up = side.map(([a, b]) => [-a * w, b * h]), all = [...up, ...up.slice(0, -1).reverse().map(([x, y]) => [-x, y])], low = all.map(([x, y]) => [x * .955, y - .13]).reverse();
  const s = new THREE.Shape(); [...all, ...low].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, steps: 8, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(H), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.abs(p.getX(i)) / len * 2; p.setY(i, p.getY(i) + k ** 4 * lift * (.35 + .65 * Math.max(0, p.getY(i) / h))); p.setX(i, p.getX(i) * (1 + .05 * Math.max(0, p.getY(i) / h))); } g.computeVertexNormals(); return g;
}
export const HOUSES = {
  elfhall() {
    put('pale', box(7.6, 1.4, 4.3), 0, -.5, 0, { c: BASE }); put('pale', box(7.1, .24, 3.8), 0, .3, 0, { c: IVORY }); put('pale', box(6.1, 2.7, 2.7), 0, 1.7, 0, { c: SHADE });
    for (const k of [-1, 1]) at(0, .4, 0, k > 0 ? 0 : Math.PI, () => { for (let i = 0; i < 5; i++) at((i - 2) * 1.3, 0, 0, 0, () => { put('pale', panel(.66, 2.75, .46, 1.35, 2.5, 0, .16), 0, 0, 1.6); put('pale', band(.46, 1.35, 2.5, 0, .06, .08), 0, 0, 1.7, { c: IVORY }); lancet(0, .55, 1.37, 0, .2, 1.45); }); for (let i = 0; i <= 5; i++) column((i - 2.5) * 1.3, 1.66, 0, 2.75, .1); });
    for (const k of [-1, 1]) at(0, .4, 0, k * H, () => { // the two ends: a tall arch with doors under a pointed gable
      put('pale', poly([[-1.62, 0], [-1.62, 2.7], [-1.05, 3.05], [-.5, 3.85], [0, 5.2], [.5, 3.85], [1.05, 3.05], [1.62, 2.7], [1.62, 0]], .16), 0, 0, 3.22); put('pale', band(.78, 1.6, 3.3, 0, .13, .2, 4), 0, 0, 3.32, { c: IVORY }); put('timber', arch(.78, 1.6, 3.3, 0, .06, 4), 0, 0, 3.31, { c: PALEWOOD }); put('gold', box(.04, 2.7, .04), 0, 1.4, 3.36, { c: GOLD }); for (const x of [-1.2, 1.2]) lancet(x, .7, 3.31, 0, .16, 1.3); put('glow', cyl(.2, .2, .05, 10), 0, 3.98, 3.31, { rx: H, c: DARK }); for (const x of [-1.62, 1.62]) column(x, 3.24, 0, 2.75, .14);
    });
    put('gold', box(6.7, .06, 3.5), 0, 3.1, 0, { c: GOLD }); put('leaf', longRoof(7.9, 2.35, 2.9, .75), 0, 3.05, 0, { c: LEAF }); for (const k of [-1, 1]) finial(k * 4.02, 6.6, 0, 1.1);
    put('pale', cyl(.6, .72, .9, 8), 0, 5.7, 0, { c: IVORY }); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4; column(Math.sin(q) * .55, Math.cos(q) * .55, 6.1, 7.1, .06); } put('leaf', sweep(1.05, 2.5, 12), 0, 7.2, 0, { c: LEAF }); finial(0, 9.6, 0, 1);
  },
  elfhouse() {
    const r = 1.42, W = r * Math.tan(Math.PI / 8) + .02; put('pale', cyl(1.75, 1.9, 1.5, 16), 0, -.5, 0, { c: BASE }); put('pale', cyl(1.24, 1.24, 2.2, 12), 0, 1.3, 0, { c: SHADE });
    at(0, .25, 0, 0, () => { arcade(8, W, r, 0, 2.05, 1, 1.85, { open: .7, n: 2 }); for (let i = 0; i < 8; i++) { const q = (i + .5) * Math.PI / 4; column(Math.sin(q) * 1.54, Math.cos(q) * 1.54, 0, 2.05, .08); if (i) { const p = i * Math.PI / 4; lancet(Math.sin(p) * 1.25, .5, Math.cos(p) * 1.25, p, .17, 1); } } put('timber', arch(.36, .95, 1.7, 0, .08), 0, 0, 1.26, { c: PALEWOOD }); });
    put('gold', cyl(1.62, 1.62, .05, 16), 0, 2.3, 0, { c: GOLD }); put('leaf', sweep(2.1, 2.7, 16, .2), 0, 2.42, 0, { c: LEAF }); finial(0, 5.02, 0, .9);
  },
  pavilion() {
    const r = 1.5, W = r * Math.tan(Math.PI / 8) + .02; put('pale', cyl(2, 2.1, 1.3, 16), 0, -.5, 0, { c: BASE }); put('pale', cyl(1.75, 1.75, .16, 16), 0, .22, 0, { c: IVORY });
    at(0, .3, 0, 0, () => { for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4; put('pale', panel(W, 2.5, W * .82, 1.5, 2.3, 1.35, .14), Math.sin(q) * r, 0, Math.cos(q) * r, { ry: q, c: IVORY }); column(Math.sin(q + Math.PI / 8) * 1.6, Math.cos(q + Math.PI / 8) * 1.6, 0, 2.5, .09); } });
    put('pale', cyl(.2, .3, .7, 8), 0, .6, 0, { c: IVORY }); put('pale', cyl(.5, .22, .2, 10), 0, 1, 0, { c: IVORY }); put('glow', new THREE.IcosahedronGeometry(.2, 1), 0, 1.22, 0, { c: 0xe8d9a8 });
    put('gold', cyl(1.72, 1.72, .05, 16), 0, 2.78, 0, { c: GOLD }); put('leaf', sweep(2.15, 2.2, 16, .2), 0, 2.88, 0, { c: LEAF }); finial(0, 4.98, 0, .9);
  },
  /* A silver-barked giant: long bare trunk, crown in wide golden-green layers. */
  tall() {
    const g = new THREE.LatheGeometry([[.72, -.3], [.42, .15], [.27, .8], [.21, 2.4], [.17, 4.6], [.07, 7.6]].map(p => new THREE.Vector2(...p)), 7); put('vc', g, 0, 0, 0, { c: 0xb4aea0 }); for (let i = 0; i < 5; i++) put('vc', cyl(.03, .13, 1, 5), Math.sin(i * 1.257) * .42, .12, Math.cos(i * 1.257) * .42, { ry: i * 1.257, rx: -1.05, c: 0xa8a294 });
    for (const [q, y, l] of [[.4, 4.1, 1.5], [2.6, 4.6, 1.4], [4.4, 4.3, 1.5], [1.5, 5.5, 1.1], [5.4, 5.8, 1]]) put('vc', cyl(.03, .08, l, 5), Math.sin(q) * l * .36, y + l * .3, Math.cos(q) * l * .36, { ry: q, rx: .85, c: 0xb4aea0 });
    for (const [q, d, y, r, c] of [[.4, 1.15, 5, .95, 0x7d8a3c], [2.6, 1.1, 5.4, .9, 0x8a9442], [4.4, 1.2, 5.1, .95, 0x74833a], [1.5, .85, 6.2, .88, 0x99a04a], [3.5, .8, 6.4, .85, 0x8c9845], [5.4, .85, 6.6, .85, 0xa3a24c], [0, .1, 7.3, .95, 0xb0a950], [2, .3, 8.1, .62, 0xc0b257]]) put('vc', blob(r).scale(1.15, .58, 1.15), Math.sin(q) * d, y, Math.cos(q) * d, { ry: q, c });
  },
};
