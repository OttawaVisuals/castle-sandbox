// Castle sandbox: the old-stone look (m: 3 on a part). Rough stones stacked without mortar and grown over with moss, leaning
// door posts under one huge lintel, stone caps on the towers. Same sizes as the stone parts, so it needs no rules of its own.
import * as THREE from 'three';
import { put, at, box, cyl, rough, blob, rr, rnd, lerp, SIZE, FLOOR_H, WALL_H } from './parts.js';

const DEEP = 14, BASE = 0xb9b2a2, LIGHT = 0xb4b7b6, STONE = 0x9da09f, PALE = 0xece6d8, WOOD = 0x6b5138, WOOD2 = 0x8a6a48, THATCH = 0xd9c79c, DARK = 0x231f1a, MOSS = 0x6b7a3e, H = Math.PI / 2;

// ---------- shapes ----------
const slab = (w, h, d, k = .2) => rough(box(w, h, d), k);
/* Lays the courses of stone level on every face. */
function flat(g) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); y > x && y > z ? uv.setXY(i, p.getX(i), p.getZ(i)) : x > z ? uv.setXY(i, p.getZ(i), p.getY(i)) : uv.setXY(i, p.getX(i), p.getY(i)); } return g; }
const poly = (pts, depth) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); return flat(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)); };
/* A long block with the given outline (across, up), running along x, its courses lying flat. */
function ridge(pts, L) { const g = poly(pts, L), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getZ(i), p.getY(i)); return g; }
/* A tall stone set on end: broad side to the front, leaning in towards a slanted top. */
function upright(w, h, d) { const g = new THREE.BoxGeometry(w, h, d, 2, 5, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = Math.max(0, p.getY(i) / h + .5), x = p.getX(i) / w; p.setX(i, p.getX(i) * (1.05 - .42 * u ** 2.2) + Math.sin(u * 4 + 1) * .05); p.setZ(i, p.getZ(i) * (1.1 - .4 * u)); if (u > .95) p.setY(i, p.getY(i) + (x * .55 - Math.abs(x) * .35) * w); } const q = rough(g, .09).toNonIndexed(); q.computeVertexNormals(); return q; }
/* A block with a braid cut into it, the braid in the middle of each face. */
function carved(w, h, d, top = 1) { const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { if (p.getY(i) > 0) { p.setX(i, p.getX(i) * top); p.setZ(i, p.getZ(i) * top); } uv.setXY(i, (Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i)) + .25, Math.abs(n.getY(i)) > .5 ? p.getZ(i) : p.getY(i)); } return g; }
/* A cap of flat stones, each ring a little further in than the one below. bend 1: a plain cone, more: fuller, like a beehive. seg 4 gives a square one. */
function cap(r, h, seg, n = 9, bend = 1.35) {
  const R = i => r * (1 - (i / n) ** bend), p = []; for (let i = 0; i < n; i++) p.push(new THREE.Vector2(R(i), h * i / n), new THREE.Vector2(R(i) * .985, h * (i + .86) / n)); p.push(new THREE.Vector2(0, h));
  let g = new THREE.LatheGeometry(p, seg); const uv = g.attributes.uv, q = g.attributes.position, wrap = Math.max(4, Math.round(r * 1.6) * 4); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wrap, q.getY(i) + Math.hypot(q.getX(i), q.getZ(i)));
  if (seg < 9) g.rotateY(Math.PI / seg); g = rough(g, .035).toNonIndexed(); g.computeVertexNormals(); return g;
}
/* A dark opening, narrower at the top, with a lintel and a sill. */
const slot = (x, y, z, ry, w = .24, h = .8) => at(x, y, z, ry, () => { put('glow', poly([[-w, 0], [-w * .72, h], [w * .72, h], [w, 0]], .06), 0, 0, 0, { c: DARK }); put('bare', slab(w * 3.1, .2, .26), 0, h + .08, .03, { c: LIGHT }); put('bare', slab(w * 2.9, .12, .22), 0, -.05, .03, { c: LIGHT }); });
const moss = (x, y, z, r = .2) => put('vc', blob(r).scale(1.5, .42, 1.1), x, y, z, { ry: rnd() * 3, c: MOSS });
/* Three spirals turning out of one middle. */
function triskele(r, d) {
  for (let k = 0; k < 3; k++) { const p = []; for (let i = 0; i <= 26; i++) { const u = i / 26, a = k * 2.094 + u * 7.4, q = r * (.06 + .4 * (1 - u)); p.push(new THREE.Vector3(Math.sin(k * 2.094) * r * .5 + Math.sin(a) * q * .95, Math.cos(k * 2.094) * r * .5 + Math.cos(a) * q * .95, 0)); } put('bare', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 30, d, 4), 0, 0, 0, { c: 0xfff8e8 }); }
}
/* Stones that stick out of a face: n of them, between y0 and y1; place(u, y) puts one somewhere along it. */
const studs = (n, y0, y1, place) => { for (let i = 0; i < n; i++) place((i + rnd()) / n, rr(y0, y1), slab(rr(.42, .85), rr(.18, .32), .24)); };
/* A row of uneven stones, as a parapet. l: how long, along x. */
function teeth(l, y, z, lo = .4, hi = .95, turn = 0) { let u = -l / 2; while (u < l / 2 - .2) { const w = Math.min(rr(.4, .78), l / 2 - u), h = rnd() < .16 ? hi * 1.18 : rr(lo, hi); at(0, 0, 0, turn, () => put('bare', slab(w * .93, h + .2, rr(.28, .36), .18), u + w / 2, y + h / 2 - .1, z, { rz: rr(-.05, .05), c: STONE })); u += w; } }

// ---------- walls and bridges ----------
/* One straight stretch of wall, standing on its own ground. L: how long. */
export function wall(L) {
  const h = WALL_H, t = 1.25, f = t / 2;
  put('rag', box(L, h + DEEP, t), 0, (h - DEEP) / 2, 0); put('rag', box(L, DEEP + .35, t + .5), 0, (.35 - DEEP) / 2, 0, { c: BASE });
  put('rag', ridge([[-f - .16, -DEEP], [-f, h - .2], [f, h - .2], [f + .3, .1], [f + .3, -DEEP]], L), 0, 0, 0, { ry: -H });   // both faces lean in
  for (const k of [-1, 1]) studs(Math.round(L * 1.15), .4, h - .7, (u, y, g) => put('bare', g, (u - .5) * (L - .7), y, k * (f + (k > 0 ? .3 : .16) * (1 - y / h) - .02), { c: LIGHT }));
  for (let i = 0, n = Math.max(1, Math.round(L / .9)); i < n; i++) put('bare', slab(L / n * 1.02, rr(.16, .24), t + rr(.12, .3), .06), -L / 2 + (i + .5) * L / n, h - .1, .02, { c: LIGHT });
  put('rag', box(L, .3, .34), 0, h + .12, f - .08); teeth(L - .06, h + .26, f - .08); for (let i = 0; i < L / 2.4; i++) moss(rr(-L / 2 + .3, L / 2 - .3), h + rr(.02, .06), rr(-.5, .1), rr(.12, .2));
}
/* The tall wall: both faces lean in more, big boulders at its foot, and a course of long stones that go right through it. W: its sizes (wallOf). */
export function great(L, W) {
  const h = W.top, f = W.half, t = f * 2, face = (k, y) => k * (f + (k > 0 ? .42 : .28) * (1 - y / h) - .02);
  put('rag', box(L, h + DEEP, t), 0, (h - DEEP) / 2, 0); put('rag', box(L, DEEP + .45, t + .8), 0, (.45 - DEEP) / 2, 0, { c: BASE });
  put('rag', ridge([[-f - .28, -DEEP], [-f, h - .2], [f, h - .2], [f + .42, .1], [f + .42, -DEEP]], L), 0, 0, 0, { ry: -H });
  for (const k of [-1, 1]) studs(Math.round(L * 1.7), .9, h - .7, (u, y, g) => put('bare', g, (u - .5) * (L - .7), y, face(k, y), { c: LIGHT }));
  for (let i = 0, n = Math.max(1, Math.round(L / 1.5)); i < n; i++) { const u = -L / 2 + (i + .5) * L / n, y = h * .56 + (i % 2) * .5; put('bare', slab(rr(.4, .55), .24, t + .95, .07), u, y, .05, { c: PALE }); put('bare', slab(rr(.8, 1.2), rr(.6, .95), rr(.5, .7), .24), u + rr(-.3, .3), .28, f + .38, { ry: rr(-.2, .2), c: STONE }); }
  for (const k of [-1, 1]) for (let i = 0, n = Math.max(1, Math.round(L / 1)); i < n; i++) put('bare', slab(L / n * 1.02, rr(.18, .26), f + rr(.1, .22), .06), -L / 2 + (i + .5) * L / n, h - .11, k * (f / 2 + .03), { c: LIGHT });
  put('rag', box(L, .36, .42), 0, h + .15, f - .06); teeth(L - .06, h + .32, f - .06, .5, 1.02); for (let i = 0; i < L / 1.5; i++) moss(rr(-L / 2 + .3, L / 2 - .3), h + rr(.02, .06), rr(-1.1, .6), rr(.14, .24));
}
/* The stones along both sides of a bridge. */
export function rail(len, top, X, W) { const n = Math.max(4, Math.round(len / .62)); for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const u = (i + .5) / n, h = i % 4 === 1 ? rr(.7, .85) : rr(.35, .58); put('bare', slab(len / n * .92, h + .3, .3, .16), X(u), top(u) + h / 2 - .15, k * (W / 2 - .05), { rz: Math.atan((top(u + .01) - top(u - .01)) / (len * .02)), c: LIGHT }); } }

// ---------- towers ----------
export function floor(kind, root) {
  const h = FLOOR_H[kind], [a, b] = SIZE[kind];
  if (kind === 'round') {
    put('rag', rough(cyl(1.92, 2.02, h, 18), .035), 0, h / 2, 0); studs(16, .4, h - .3, (u, y, g) => { const q = u * 6.283; put('bare', g, Math.sin(q) * 1.93, y, Math.cos(q) * 1.93, { ry: q, c: LIGHT }); });
    if (root) { put('rag', rough(cyl(2.02, 2.36, 1.2, 18), .04), 0, .55, 0, { c: BASE }); put('rag', cyl(2.4, 2.4, DEEP, 18), 0, -DEEP / 2, 0, { c: BASE }); for (let i = 0; i < 13; i++) { const q = i / 13 * 6.283 + rr(-.1, .1); put('bare', slab(rr(.7, 1.05), rr(.45, .85), .5, .35), Math.sin(q) * 2.24, .2, Math.cos(q) * 2.24, { ry: q, c: STONE }); } }
    else for (let i = 0; i < 13; i++) { const q = i / 13 * 6.283; put('bare', slab(1.02, rr(.16, .24), .34, .08), Math.sin(q) * 1.95, .08, Math.cos(q) * 1.95, { ry: q, c: LIGHT }); }
    for (let i = 0; i < 3; i++) { const q = .5 + i * 2.094; slot(Math.sin(q) * 1.96, 1.3 + i * .22, Math.cos(q) * 1.96, q, .17, .74); } return;
  }
  if (kind === 'gate') {
    put('rag', poly([[-a, -.4], [-1, -.4], [-.86, 2.9], [.86, 2.9], [1, -.4], [a, -.4], [a, h], [-a, h]], 2 * b)); put('rag', box(2 * a, DEEP, 2 * b), 0, -DEEP / 2 - .03, 0, { c: BASE }); put('bare', slab(2.9, .62, 2 * b + .34, .1), 0, 3.16, 0, { c: LIGHT });
    for (const k of [-1, 1]) at(0, 0, 0, k > 0 ? 0 : Math.PI, () => {
      for (const x of [-1, 1]) { put('carve', carved(.52, 3.1, .3, .9), x * 1.36, 1.5, b + .1, { rz: x * .042, c: PALE }); put('timber', box(.1, 2.6, .9), x * .86, 1.35, b - .7, { rz: x * .042, c: WOOD }); }
      put('rag', cyl(.78, .78, .16, 16), 0, 4.55, b + .03, { rx: H, c: BASE }); at(0, 4.55, b + .12, 0, () => triskele(.72, .045));
      studs(5, 3.8, h - .4, (u, y, g) => { const x = (u - .5) * 3.4; if (Math.abs(x) > .95) put('bare', g, x, y, b + .01, { c: LIGHT }); }); put('bare', slab(2 * a + .16, .2, .3, .05), 0, h - .12, b, { c: LIGHT });
    });
    return;
  }
  const keep = kind === 'keep', s = keep ? .16 : .1; put('rag', poly([[-a, 0], [-a + s, h], [a - s, h], [a, 0]], 2 * a - s), 0, 0, 0); put('rag', poly([[-a, 0], [-a + s, h], [a - s, h], [a, 0]], 2 * a - s), 0, 0, 0, { ry: H });
  if (root) put('rag', box(2 * a + .5, DEEP + .7, 2 * b + .5), 0, (.7 - DEEP) / 2, 0, { c: BASE });
  for (let k = 0; k < 4; k++) at(0, 0, 0, k * H, () => {
    for (let i = 0, n = Math.round(h / .55); i < n; i++) { const w = i % 2 ? .62 : 1.05, y = (i + .5) * h / n, d = a - s * y / h; put('bare', slab(w, h / n * .94, i % 2 ? 1.05 : .62, .09), d - w / 2 + .09, y, d - (i % 2 ? 1.05 : .62) / 2 + .09, { c: LIGHT }); }   // big corner stones
    studs(keep ? 9 : 5, .5, h - .4, (u, y, g) => put('bare', g, (u - .5) * (2 * a - 2.4), y, a - s * y / h, { c: LIGHT })); if (!root) put('bare', slab(2 * a - 1, .2, .3, .05), 0, .08, a, { c: LIGHT });
    if (!keep) return slot(0, 1.4, a - .03, 0, .18, .8);
    for (const x of [-1.35, 1.35]) slot(x, root ? 1.9 : 1.4, a - .06, 0, root ? .2 : .3, root ? .8 : 1.25);
    if (root && !k) { put('timber', poly([[-.5, 0], [-.4, 1.75], [.4, 1.75], [.5, 0]], .12), 0, .1, a + .16, { c: WOOD2 }); for (const x of [-1, 1]) put('carve', carved(.36, 1.95, .34, .9), x * .68, .98, a + .16, { rz: x * .05, c: PALE }); put('bare', slab(2, .4, .5, .12), 0, 2.1, a + .16, { c: LIGHT }); }
    else put('carve', carved(.42, h - .3, .2), 0, h / 2, a - .02, { c: PALE });
  });
}
export function battlements(cls) {
  const [a, b] = SIZE[cls];
  if (cls === 'round') {
    put('rag', rough(cyl(2.3, 1.95, .5, 18), .03), 0, -.15, 0, { c: PALE }); put('timber', cyl(1.96, 1.96, .06, 18), 0, .12, 0, { c: WOOD2 });
    for (let i = 0; i < 15; i++) { const q = i / 15 * 6.283, h = i % 5 === 2 ? 1.35 : rr(.6, 1.02); put('bare', slab(.88, h, .32, .14), Math.sin(q) * 2.12, h / 2 + .06, Math.cos(q) * 2.12, { ry: q, c: STONE }); } return;
  }
  put('timber', box(2 * a, .06, 2 * b), 0, .06, 0, { c: WOOD2 }); put('bare', slab(2 * a + .34, .24, 2 * b + .34, .02), 0, -.1, 0, { c: LIGHT });
  for (let k = 0; k < 4; k++) { const [m, d] = k % 2 ? [b, a] : [a, b]; at(0, 0, 0, k * H, () => { put('rag', box(2 * m + .1, .34, .32), 0, .24, d - .05); teeth(2 * m, .38, d - .05, .3, .8); }); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) if (cls === 'keep') at(x * (a - .45), 0, z * (a - .45), 0, () => { put('rag', rough(cyl(.86, .95, 1.5, 11), .05), 0, .75, 0); slot(x * .62, .55, z * .62, Math.atan2(x, z), .13, .5); put('rag', cap(1.08, 1.5, 11, 6, 1.7), 0, 1.46, 0, { c: PALE }); }); else put('bare', slab(.5, 1.5, .5, .2), x * (a - .05), .72, z * (b - .05), { c: LIGHT });
}
/* A small ringed cross, standing on y. */
const cross = (x, y, z, k = 1, mt = 'carve') => { put(mt, carved(.2 * k, 1.5 * k, .13 * k, .8), x, y + .75 * k, z, { c: LIGHT }); put(mt, carved(.86 * k, .2 * k, .12 * k), x, y + 1.02 * k, z, { c: LIGHT }); put('bare', new THREE.TorusGeometry(.3 * k, .055 * k, 5, 14), x, y + 1.02 * k, z, { c: LIGHT }); };
export function roof(cls, onB, h) {
  const [a] = SIZE[cls];
  if (cls === 'round') { for (let i = 0; i < 7; i++) { const q = i / 7 * 6.283 + .3; put('bare', slab(.3, 1.3, .3, .12), Math.sin(q) * 1.78, -.32, Math.cos(q) * 1.78, { ry: q, c: STONE }); } put('rag', cap(2.5, h, 17, 11, 1.18), 0, .14, 0, { c: PALE }); cross(0, h + .05, 0, .72); return; }
  if (cls === 'keep') { put('rag', cap((onB ? 2.55 : 3.6) * Math.SQRT2, h * 1.08, 4, 10, 1.3), 0, onB ? -.8 : .05, 0, { c: PALE }); cross(0, h * 1.08 + (onB ? -.85 : 0), 0, .95); return; }
  for (const x of [-1, 1]) for (const z of [-1, 1]) put('bare', slab(.34, 1.3, .34, .12), x * (a - .3), -.32, z * (a - .3), { c: STONE }); put('rag', cap((a + .42) * Math.SQRT2, h, 4, 9, 1.25), 0, .14, 0, { c: PALE }); cross(0, h + .05, 0, .72);
}
/* How high the opening of an old-stone gate is, x from its middle. */
export const doorTop = x => { x = Math.abs(x); return x < .85 ? 2.86 : lerp(2.86, 0, Math.min(1, (x - .85) / .16)); };

// ---------- houses, stones and trees ----------
/* A thatched cone in three layers, with a rope round each. */
function thatch(r, h, y) {
  const p = [[0, 1.0], [.13, .9], [.31, .7], [.36, .655], [.38, .69], [.62, .4], [.67, .35], [.69, .385], [.97, .03], [1.02, -.05], [.96, -.07], [.5, .2]].map(([a, b]) => new THREE.Vector2(Math.max(.001, a * r), b * h)).reverse(), g = new THREE.LatheGeometry(p, 20), uv = g.attributes.uv, q = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(r * 5), Math.hypot(q.getX(i), q.getZ(i)) * .8 - q.getY(i) * .4); put('thatch', rough(g, .02), 0, y, 0, { c: THATCH }); for (const [a, b] of [[.35, .69], [.66, .385]]) put('timber', new THREE.TorusGeometry(a * r * 1.02, .035, 4, 20), 0, y + b * h, 0, { rx: H, c: WOOD });
}
/* A round house: low stone wall, posts, thatch, and a porch on the +z side. */
function hut(r, h, R, top, porch) {
  put('rag', rough(cyl(r, r + .08, h + 1.2, 18), .04), 0, h / 2 - .6, 0); for (let i = 0; i < Math.round(r * 5); i++) { const q = i / Math.round(r * 5) * 6.283; put('bare', slab(.5, rr(.2, .5), .3, .3), Math.sin(q) * (r + .06), rr(.08, .2), Math.cos(q) * (r + .06), { ry: q, c: LIGHT }); }
  thatch(R, top, h - .08);
  for (const k of [-1, 1]) { put('timber', cyl(.045, .06, .95, 5), k * .16, h + top * .98, 0, { rz: k * .55, c: WOOD }); put('timber', box(.14, h + .5, .14), k * porch * .62, (h + .5) / 2 - .1, R + .02, { c: WOOD }); put('thatch', box(porch * .98, .12, R - r * .62), k * porch * .36, h + .56, (R + r * .62) / 2 + .1, { rz: -k * .78, c: THATCH }); }
  put('timber', box(porch * 1.5, .1, .12), 0, h + .32, R + .02, { c: WOOD }); put('timber', box(porch * .9, h * .92, .08), 0, h * .46, r + .02, { c: WOOD2 }); put('glow', box(porch * .3, h * .3, .05), porch * .16, h * .62, r + .05, { c: DARK });
}
export const HOUSES = {
  roundhall() {
    hut(2.55, 1.6, 3.2, 3.9, 1.05); for (const k of [-1, 1]) { put('carve', carved(.34, 2.1, .3, .85), k * 1.12, .95, 3.12, { c: PALE }); const q = k * .95; slot(Math.sin(q) * 2.56, .7, Math.cos(q) * 2.56, q, .16, .5); }
    for (const [q, c] of [[.62, 0x9a4238], [-.62, 0x4a6386], [1.35, 0xc9a24a], [-1.35, 0x5d7350]]) at(Math.sin(q) * 2.62, 1.02, Math.cos(q) * 2.62, q, () => { put('plain', cyl(.3, .3, .05, 12), 0, 0, 0, { rx: H, c }); put('iron', new THREE.SphereGeometry(.09, 7, 4), 0, 0, .03, { c: 0xb0a58e }); });   // shields by the door
  },
  roundhouse() { hut(1.2, 1.1, 1.68, 2.15, .62); },
  /* A tall carved cross with a ring, on two steps. */
  cross() { put('bare', slab(1.25, .5, .95, .12), 0, .05, 0, { c: BASE }); put('bare', slab(.86, .34, .62, .1), 0, .42, 0, { c: STONE }); put('carve', carved(.42, 2.75, .26, .78), 0, 1.9, 0, { c: PALE }); put('carve', carved(1.42, .36, .24), 0, 2.45, 0, { c: PALE }); put('bare', new THREE.TorusGeometry(.5, .085, 6, 20), 0, 2.45, 0, { c: LIGHT }); put('bare', new THREE.SphereGeometry(.12, 8, 5), 0, 2.45, .11, { c: LIGHT }); put('bare', slab(.5, .24, .34, .1), 0, 3.32, 0, { c: LIGHT }); },
  /* A standing stone, taller than a man. */
  menhir() { put('bare', upright(.92, 2.9, .44), 0, .85, 0, { rz: .03, c: STONE }); put('bare', slab(.5, .3, .4, .4), .42, .02, .2, { ry: 1, c: BASE }); moss(-.1, .06, .34, .16); },
  dolmen() { for (const [x, z, q] of [[-.72, .1, .2], [.7, .22, -.3], [.02, -.5, 1.5]]) put('bare', slab(.42, 1.7, .72, .22), x, .5, z, { ry: q, rz: x * -.08, c: STONE }); put('bare', rough(new THREE.CylinderGeometry(1.12, 1.24, .46, 9), .2).scale(1.12, 1, .84), 0, 1.5, 0, { rz: .06, c: LIGHT }); moss(.3, 1.74, .1, .26); moss(-.4, 1.68, -.2, .2); },
  /* An oak older than the fort: a short twisted trunk, crooked limbs, a wide dark crown. */
  oldoak() {
    const BARK = 0x5b4b3a, g = new THREE.LatheGeometry([[.95, -.3], [.62, .12], [.42, .6], [.37, 1.3], [.46, 1.9], [.2, 2.4]].map(p => new THREE.Vector2(...p)), 8); put('vc', rough(g, .28), 0, 0, 0, { c: BARK });
    for (let i = 0; i < 7; i++) put('vc', rough(cyl(.05, .19, 1.3, 5), .2), Math.sin(i * .9) * .72, .1, Math.cos(i * .9) * .72, { ry: i * .9, rx: -1.2, c: 0x54463a });
    const limbs = [[.2, 1.9], [1.35, 2.1], [2.5, 1.8], [3.7, 2.1], [5, 1.95]]; for (const [q, l] of limbs) { put('vc', cyl(.1, .2, l, 5), Math.sin(q) * l * .42, 2 + l * .27, Math.cos(q) * l * .42, { ry: q, rx: 1, c: BARK }); put('vc', cyl(.03, .1, l * .6, 5), Math.sin(q + .3) * l * .85, 2.3 + l * .5, Math.cos(q + .3) * l * .85, { ry: q + .5, rx: .7, c: BARK }); }
    limbs.forEach(([q, l], i) => { put('vc', blob(1).scale(1.15, .68, 1.15), Math.sin(q) * l * .92, 3.1 + (i % 2) * .22, Math.cos(q) * l * .92, { ry: q, c: [0x4c5a2e, 0x566533, 0x455429, 0x5f6d38, 0x505f30][i] }); put('vc', blob(.6).scale(1.1, .6, 1.1), Math.sin(q + .62) * l * 1.12, 2.65 + (i % 3) * .2, Math.cos(q + .62) * l * 1.12, { ry: i, c: 0x465528 }); });
    put('vc', blob(1.2).scale(1.1, .7, 1.1), 0, 3.95, 0, { c: 0x65743b }); put('vc', blob(.8).scale(1.1, .7, 1.1), .7, 4.35, -.3, { c: 0x6f7d40 }); put('vc', blob(.7).scale(1.1, .7, 1.1), -.75, 4.2, .4, { c: 0x5d6b36 });
    for (const [q, d] of [[.9, 1.5], [2.9, 1.7], [4.4, 1.6], [5.7, 1.5]]) put('vc', new THREE.ConeGeometry(.09, .7, 4), Math.sin(q) * d, 2.3, Math.cos(q) * d, { rx: Math.PI, c: 0x7d8a55 });   // hanging moss
  },
};

// ---------- fighters ----------
/* Toy pieces like the ones in parts.js, about 1 high, looking along +z. c: the colour of their side. type: 12 painted warrior, 13 shield
   warrior, 14 javelin thrower, 15 druid, 16 war chariot, 17 antlered giant, 18 wolf (the numbers are in units.js). */
export function folk(c, type) {
  const g = THREE, P = (geo, col, x, y, z, ry, rx, rz) => put('paint', geo, x, y, z, { c: col, ry, rx, rz }), B = (w, h, d) => new g.BoxGeometry(w, h, d), Y = (a, b, h, n = 8, open) => new g.CylinderGeometry(a, b, h, n, 1, !!open), S = (r, a = 9, b = 6, part = Math.PI) => new g.SphereGeometry(r, a, b, 0, 6.3, 0, part), K = (r, h, n = 6) => new g.ConeGeometry(r, h, n), two = fn => { fn(-1); fn(1); };
  const skin = 0xd8a27c, woad = 0x3c6f94, gold = 0xd6b968, bronze = 0xb98a4a, iron = 0x9a9ea1, wood = 0x7a5b3c, pale = 0xece6da, ring = (r, t, col, x, y, z, rx = H, ry = 0) => P(new g.TorusGeometry(r, t, 4, 12), col, x, y, z, ry, rx);
  const base = (col = 0x2f3324) => P(Y(.27, .3, .08, 10), col, 0, .04, 0), oval = (w, h, d) => { const s = new g.Shape(); s.absellipse(0, 0, w, h, 0, Math.PI * 2); return new g.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 9 }); };
  const body = (chest, legs) => { base(); two(k => { P(B(.105, .32, .125), legs, k * .08, .23, -k * .03); P(B(.11, .05, .12), 0x3d2c1d, k * .08, .3, -k * .03); }); P(Y(.15, .125, .3, 8), chest, 0, .61, 0); P(Y(.155, .2, .16, 8), c, 0, .42, 0); P(Y(.158, .158, .045, 8, true), 0x3d2c1d, 0, .49, 0); P(S(.095, 8, 6), skin, 0, .84, 0); ring(.085, .02, gold, 0, .755, .005); };
  if (type === 12) { // bare chest with blue war paint, hair stiff with lime, long sword held up, small round shield
    body(skin, 0x7c6a4e); P(B(.26, .035, .02), woad, 0, .68, .14, 0, -.1, .25); P(B(.26, .035, .02), woad, 0, .6, .138, 0, -.1, -.25); ring(.045, .013, woad, .05, .54, .135, 0); P(B(.17, .045, .03), woad, 0, .855, .085);
    for (let i = 0; i < 9; i++) { const q = i / 8 * 3.6 - 1.8; P(K(.035, .17, 4), 0xeadfae, Math.sin(q) * -.07, .925 + Math.cos(q) * .02, -.03 - Math.cos(q) * .05, 0, -.75 * Math.cos(q), Math.sin(q) * .75); } P(S(.1, 8, 4, 1.4), 0xe0d29a, 0, .855, -.02); P(B(.09, .035, .03), 0xd8c78a, 0, .8, .095);
    P(B(.075, .3, .08), skin, .185, .68, .06, 0, -2.3); P(B(.08, .04, .085), woad, .185, .7, .09, 0, -2.3); P(B(.052, .58, .014), 0xdfe3e6, .19, 1.16, .2, 0, .25); P(B(.13, .03, .04), gold, .19, .86, .13, 0, .25); P(S(.03, 6, 4), gold, .19, .8, .115);
    P(B(.07, .28, .075), skin, -.17, .6, .08, 0, -1); P(Y(.17, .17, .04, 14), c, -.17, .56, .2, -.25, H); P(Y(.17, .17, .02, 14), bronze, -.165, .56, .18, -.25, H); P(S(.05, 7, 4, H), bronze, -.175, .56, .22, -.25, H); P(B(.3, .46, .03), c, 0, .56, -.16, 0, .14); P(B(.05, .46, .012), pale, -.07, .56, -.18, 0, .14); P(B(.05, .46, .012), pale, .07, .56, -.18, 0, .14);
  } else if (type === 13) { // an oval shield as long as he is, bronze helmet with a knob, spear
    body(0x6f7a52, 0x6b5a42); P(S(.112, 9, 5, 1.75), bronze, 0, .86, 0); P(K(.03, .1, 6), bronze, 0, 1, 0); P(S(.03, 6, 4), gold, 0, 1.05, 0); two(k => P(B(.02, .1, .05), bronze, k * .1, .82, .02)); P(B(.11, .06, .03), 0x8a4f24, 0, .785, .09);
    P(B(.075, .3, .08), 0x6f7a52, .18, .6, .06, 0, -.7); P(Y(.015, .015, 1.5, 5), wood, .22, .78, .14, 0, .05); P(K(.045, .22, 4), iron, .22, 1.62, .18, 0, .05);
    P(oval(.2, .4, .035), c, -.12, .54, .19, -.2); P(oval(.215, .415, .02), bronze, -.118, .54, .185, -.2); P(B(.035, .74, .03), pale, -.127, .54, .23, -.2); P(oval(.06, .1, .05), bronze, -.127, .54, .22, -.2); for (const y of [.2, -.2]) ring(.07, .014, pale, -.127, .54 + y, .228, 0, -.2); P(B(.32, .5, .03), 0x8a5a34, 0, .55, -.16, 0, .12);
  } else if (type === 14) { // light on his feet, one javelin drawn back over the shoulder, two more in the other hand
    body(c, 0x7c6a4e); P(S(.105, 8, 5, 1.7), 0x8a4f24, 0, .86, -.015); P(B(.15, .16, .05), 0x8a4f24, 0, .8, -.09); P(B(.12, .03, .03), woad, 0, .845, .085); P(Y(.108, .108, .025, 9, true), pale, 0, .88, 0); P(K(.13, .16, 8), 0x6f7a52, 0, .75, -.01); P(B(.28, .34, .03), 0x6f7a52, 0, .6, -.16, 0, .16);
    P(B(.07, .28, .075), skin, .19, .8, -.06, 0, -2.75); P(Y(.014, .014, 1.05, 5), 0xc9a878, .2, .97, .08, 0, 1.38); P(K(.034, .17, 4), iron, .2, 1.085, .67, 0, 1.38); P(B(.07, .28, .075), skin, -.17, .6, .08, 0, -1.1); for (const i of [0, 1]) { P(Y(.013, .013, 1, 5), 0xc9a878, -.18 - i * .035, .62, .2, 0, .15, i * .06); P(K(.03, .14, 4), iron, -.18 - i * .065, 1.18, .285, 0, .15); } P(oval(.12, .15, .03), c, -.2, .5, .13, -.9); P(S(.035, 6, 3, H), bronze, -.225, .5, .15, -.9, H);
  } else if (type === 15) { // long pale robe with a hood, white beard, a living staff
    const robe = 0xe6e0cc, leaf = 0x7da04e; base(); P(Y(.12, .25, .62, 10), robe, 0, .37, 0); P(Y(.253, .262, .06, 10, true), c, 0, .1, 0); P(B(.09, .56, .03), c, 0, .38, .2, 0, -.2); P(Y(.15, .165, .04, 10, true), gold, 0, .5, 0); P(K(.17, .22, 9), c, 0, .74, -.01); P(S(.092, 8, 6), skin, 0, .86, .015); P(S(.12, 9, 6, 1.9), robe, 0, .875, -.03, 0, -.35); P(K(.075, .28, 6), 0xf4f1e8, 0, .7, .1, 0, 2.9); P(B(.1, .03, .03), 0xf4f1e8, 0, .835, .1);
    P(B(.09, .3, .1), robe, .17, .66, .12, 0, -1.3); P(B(.09, .28, .1), robe, -.16, .62, .1, 0, -.9); P(Y(.02, .028, 1.25, 5), 0x6b5138, .24, .68, .24, 0, .04); ring(.1, .02, 0x6b5138, .24, 1.36, .265, 0); P(S(.05, 7, 5), 0xbfe08a, .24, 1.36, .265); for (let i = 0; i < 5; i++) { const q = i * 1.3 + .4; P(S(.045, 5, 3).scale(1.2, .5, .8), leaf, .24 + Math.sin(q) * .11, 1.36 + Math.cos(q) * .11, .27, q); } P(B(.05, .1, .03), 0x8f6f3c, -.12, .42, .17); P(K(.04, .1, 5), gold, .11, .42, .16, 0, Math.PI);
  } else if (type === 16) { // two ponies, a light cart, a driver and a man with a spear
    P(Y(.55, .59, .07, 18).scale(1, 1, 2), 0x2f3324, 0, .035, .02); const coat = [0x7a4f30, 0xa58a62], mane = [0x2b2018, 0xe9e0c8];
    [-1, 1].forEach((k, i) => { const x = k * .235, h = coat[i], m = mane[i]; P(S(.15, 9, 6).scale(.85, .95, 2), h, x, .56, .62); for (const [z, a] of [[.42, .22], [.84, -.28]]) for (const s of [-1, 1]) P(B(.055, .42, .065), h, x + s * .07, .28, z + s * .04, 0, a * s); P(B(.1, .3, .14), h, x, .76, .93, 0, .7); P(Y(.042, .07, .27, 7), h, x, .9, 1.09, 0, 2.05); P(S(.045, 6, 4), 0x2b2018, x, .845, 1.2); two(s => P(K(.022, .08, 4), h, x + s * .035, .99, 1.02)); P(B(.035, .3, .07), m, x, .83, .87, 0, .7); P(B(.045, .3, .05), m, x, .5, .29, 0, .35); P(B(.2, .16, .3), c, x, .63, .58); P(B(.115, .035, .2), gold, x, .88, 1.07, 0, .5); });
    P(B(.6, .05, .06), wood, 0, .74, .8); P(B(.05, .05, 1.2), wood, 0, .58, .28, 0, -.12); P(B(.62, .06, .66), 0x8a6a48, 0, .44, -.55); two(k => { P(Y(.31, .31, .05, 14, true), 0x3d2c1d, k * .4, .37, -.55, 0, 0, H); P(Y(.3, .3, .03, 14), 0x8a6a48, k * .4, .37, -.55, 0, 0, H); for (let i = 0; i < 3; i++) P(B(.045, .56, .05), 0x5a4028, k * .405, .37, -.55, 0, i * 1.047); P(Y(.06, .06, .14, 7), bronze, k * .43, .37, -.55, 0, 0, H); P(oval(.32, .2, .03), c, k * .32, .56, -.55, H); P(oval(.2, .11, .012), pale, k * (k > 0 ? .352 : .334), .56, -.55, H); });
    const rider = (x, z, col, arm) => { P(Y(.115, .15, .4, 8), col, x, .68, z); P(S(.085, 8, 6), skin, x, .96, z); arm(); }; rider(-.02, -.36, 0x6f7a52, () => { P(S(.095, 7, 4, 1.5), 0x8a4f24, -.02, .975, -.37); two(k => { P(B(.06, .24, .06), skin, -.02 + k * .12, .77, -.24, 0, -1.2); P(B(.012, .012, 1.0), 0x3d2c1d, -.02 + k * .15, .8, .3, k * .08, .05); }); });
    rider(.04, -.72, c, () => { P(S(.1, 8, 5, 1.7), bronze, .04, .98, -.72); P(K(.03, .1, 5), bronze, .04, 1.1, -.72); P(B(.06, .26, .065), skin, .2, .9, -.64, 0, -2.2); P(Y(.015, .015, 1.5, 5), wood, .21, 1.05, -.3, 0, 1.42); P(K(.045, .2, 4), iron, .21, 1.18, .52, 0, 1.42); P(oval(.12, .22, .03), c, -.14, .78, -.7, -1.1); P(oval(.04, .07, .05), bronze, -.15, .78, -.7, -1.1); });
  } else if (type === 17) { const p = 1.06; at(0, 0, 0, 0, () => { // shaggy and moss-grown, antlers wider than his shoulders, a standing stone for a club
    const Q = (geo, col, x, y, z, ry, rx, rz, k = .1) => P(rough(geo, k), col, x * p, y * p, z * p, ry, rx, rz), fur = 0x5f4c38, dark = 0x4b3b2c, hide = 0x8c7a5e, horn = 0xe4d8b8, mossy = 0x70803f; P(Y(.74, .8, .1, 16), 0x2f3324, 0, .05, 0);
    two(k => { Q(Y(.2, .16, .5, 8), fur, k * .3, .82, -.06, 0, -.25); Q(Y(.19, .11, .55, 8), dark, k * .32, .42, -.08, 0, .3); Q(B(.2, .16, .3), 0x2b241c, k * .32, .15, .05); }); Q(S(.42, 10, 7).scale(1.05, 1.1, .85), hide, 0, 1.3, .02); Q(S(.52, 10, 7).scale(1.2, .82, .88), fur, 0, 1.74, -.06); Q(S(.3, 9, 6).scale(1.2, .9, .6), hide, 0, 1.62, .3); for (let i = 0; i < 9; i++) { const q = i / 9 * 6.283; Q(K(.13, .42, 5), i % 2 ? fur : dark, Math.sin(q) * .36, .92, Math.cos(q) * .32, q, Math.PI - .15); }
    P(B(.4, .52, .04), c, 0, .82, .42 * p, 0, -.08); P(B(.46, .5, .04), c, 0, .84, -.4, 0, .1); P(B(.08, .5, .02), pale, 0, .82, .445 * p, 0, -.08); P(Y(.41, .42, .1, 12, true), 0x3d2c1d, 0, 1.12, .01); ring(.12, .03, gold, 0, 1.12, .43, 0); for (const x of [-.16, 0, .16]) P(K(.035, .13, 4), pale, x, 1.86 - Math.abs(x) * -.5, .6, 0, Math.PI + .3);
    Q(S(.24, 9, 7).scale(.95, 1.05, 1.05), hide, 0, 2.08, .22); Q(S(.14, 8, 6).scale(.85, .85, 1.5), hide, 0, 2.02, .44); P(S(.05, 6, 4).scale(1.4, .8, .8), 0x2b241c, 0, 2.18, .68); P(B(.13, .015, .1), 0x2b241c, 0, 2.05, .62, 0, .2); two(k => { P(S(.03, 6, 4), 0xf0c948, k * .1, 2.27, .44); Q(K(.06, .24, 4), fur, k * .27, 2.24, .16, 0, 0, -k * 1.35); }); Q(K(.17, .5, 7), dark, 0, 1.82, .4, 0, Math.PI - .2); Q(S(.25, 8, 5, 1.5), fur, 0, 2.14, .16);
    two(k => { const bone = (r, ...q) => { for (let i = 1; i < q.length; i++) { const v = p => new g.Vector3(p[0] * k, p[1], p[2]), a = v(q[i - 1]), b = v(q[i]), d = b.clone().sub(a), l = d.length(), n = q.length - 1, m = new g.Matrix4().compose(a.add(b).multiplyScalar(.5), new g.Quaternion().setFromUnitVectors(new g.Vector3(0, 1, 0), d.normalize()), new g.Vector3(1, 1, 1)); P(Y(r * (1 - i / n * .75), r * (1 - (i - 1) / n * .75), l + r * .6, 5).applyMatrix4(m), horn, 0, 0, 0); } };
      bone(.062, [.12, 2.32, .12], [.4, 2.62, .02], [.72, 2.86, -.06], [.86, 3.2, -.02], [.8, 3.5, .06]); bone(.04, [.3, 2.52, .05], [.38, 2.66, .3], [.36, 2.9, .42]); bone(.036, [.56, 2.74, -.02], [.58, 2.98, .12], [.52, 3.26, .18]); bone(.034, [.78, 3, -.05], [1.04, 3.14, -.06], [1.12, 3.36, 0]); });
    two(k => { Q(S(.24, 8, 6), fur, k * .62, 1.8, -.02); Q(Y(.15, .13, .6, 8), hide, k * .74, 1.46, .1, 0, -.35, k * .16); Q(Y(.12, .15, .55, 8), hide, k * .78, 1.1, .4, 0, -1.15); Q(S(.15, 7, 5), hide, k * .78, 1.02, .66); Q(Y(.155, .165, .16, 8), 0x3d2c1d, k * .78, 1.07, .5, 0, -1.15); }); for (const [x, y, z, r] of [[-.55, 2.02, -.05, .2], [-.25, 2.08, -.25, .17], [.5, 2.0, -.15, .16], [.1, 1.9, -.48, .2]]) Q(S(r, 6, 4).scale(1.3, .5, 1.1), mossy, x, y, z);
    Q(Y(.06, .07, 1.5, 6), 0x5a4028, .78, 1.35, .86, 0, .3); Q(B(.44, .82, .28), 0x9a9f98, .78, 2.12, 1.1, 0, .3, 0, .18); Q(B(.3, .1, .26), mossy, .78, 2.54, 1.22, 0, .3); for (const y of [1.88, 2.06]) P(B(.5, .05, .34), 0x3d2c1d, .78 * p, y * p, (1.02 + (y - 1.88) * .31) * p, 0, .3); P(Y(.026, .032, 1.2, 5), 0x5a4028, -.3, 2.5, -.5); P(B(.035, .46, .56), c, -.3, 2.85, -.79);
  }); } else if (type === 18) { // low and long, ruff and collar in the colour of his side
    const coat = 0x74757a, under = 0xb9b5aa, dark = 0x4b4c52; P(Y(.26, .29, .07, 12).scale(1, 1, 1.35), 0x2f3324, 0, .035, 0); P(S(.125, 8, 6).scale(.95, 1, 2.05), coat, 0, .42, -.05); P(S(.15, 8, 6).scale(.95, 1.1, 1), coat, 0, .46, .15); P(S(.1, 7, 5).scale(.9, .9, 1.7), under, 0, .355, .02); for (const [z, a] of [[.17, -.2], [-.24, .25]]) two(k => { P(B(.05, .3, .06), dark, k * .075, .21, z + k * .05, 0, a * k); P(B(.055, .04, .09), dark, k * .075, .09, z + k * .08); });
    P(Y(.135, .15, .09, 9), c, 0, .53, .2, 0, .9); P(B(.2, .17, .24), c, 0, .465, -.12); P(B(.21, .02, .25), gold, 0, .385, -.12); P(S(.09, 8, 6).scale(1, .95, 1.1), coat, 0, .63, .29); P(B(.065, .06, .16), under, 0, .605, .4); P(B(.07, .035, .17), dark, 0, .64, .4); P(B(.035, .03, .03), 0x1d1a18, 0, .64, .49); two(k => { P(K(.032, .1, 4), dark, k * .055, .73, .26); P(B(.02, .014, .012), 0xf0c948, k * .042, .66, .372); }); P(Y(.03, .055, .34, 6), coat, 0, .45, -.42, 0, -1.15); P(K(.032, .1, 5), dark, 0, .53, -.6, 0, -1.15); P(B(.05, .03, .34), dark, 0, .55, -.08);
  }
}
