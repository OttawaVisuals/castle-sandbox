// Castle sandbox: what you add to a wall (a covered gallery, a corner turret, a sloped foot) and the buildings with a job (infirmary, bell tower, barracks).
// Only their shapes and sizes. rampart.js and annex.js say what they do in a battle.
import * as THREE from 'three';
import { put, at, box, cyl, blob, rr, wallOf } from './parts.js';

const OAK = 0x9a7a58, DARK = 0x6b5138, IVORY = 0xf6eedb, GOLD = 0xdcb55c, PALE = 0xc3b592, INK = 0x15120f, Q = Math.PI / 2;

// ---------- sizes ----------
/* Parts that hang on a wall: `on` is the wall, and they move, break and disappear with it. A gallery and a sloped foot have a length l and their x z in the middle of the wall; a turret has its own middle. */
export const HANG = { gallery: 1, turret: 1, talus: 1 };
/* Seen across the wall S (wallOf), + is outside. A gallery: from its posts at the inner edge of the walkway to its front, where the ridge of its roof is and how high: the roof covers both rows. A sloped foot: how far it sticks out at the bottom, and how high it goes. */
export const galleryOf = S => ({ lo: S.walk[0] + .02, hi: S.half + .95, ridge: S.walk[1] - .35, head: S.half > 1 ? 2.4 : 2.2 }), talusOf = S => S.half > 1 ? { out: 1, h: 1.9 } : { out: .75, h: 1.35 };
/* A turret: how wide, and how far its middle is from the face of the wall. places: where men stand in it. */
export const TURRET = { r: 1.02, off: .3, places: [[-.42, .5], [.42, .5], [-.62, -.25], [.62, -.25]] };
/* Places for men inside a barracks, and for the hurt in an infirmary, seen from the middle. */
export const BUNKS = []; for (const z of [-.8, 0, .8]) for (let x = -3; x <= 3; x++) BUNKS.push([x * .76, z]);
export const COTS = []; for (const z of [.25, 1.05]) for (const x of [-1.55, -.5, .5, 1.55]) COTS.push([x, z]);

const sizes = (m, q) => { const g = q >= 1000 ? 1 : 0; return { g, l: (q % 1000) / 100, S: wallOf({ m: m === 1 ? 1 : 0, g }) }; };
/* A block with this outline (across the wall, up), as long as l along it. */
const along = (pts, l) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false }).translate(0, 0, -l / 2).rotateY(-Q); };
/* The same, with rows of stone that run along it. */
const bank = (pts, l) => { const g = along(pts, l), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, o = rr(0, 4); for (let i = 0; i < p.count; i++) Math.abs(n.getX(i)) > .5 ? uv.setXY(i, p.getZ(i), p.getY(i)) : uv.setXY(i, p.getX(i) + o, p.getY(i) * 1.1); return g; };
/* A beam between two points that are beside each other along the wall. */
const strut = (x, y0, z0, y1, z1, w, c, mt = 'timber') => put(mt, box(w, Math.hypot(y1 - y0, z1 - z0), w), x, (y0 + y1) / 2, (z0 + z1) / 2, { rx: Math.atan2(z1 - z0, y1 - y0), c });

// ---------- on a wall ----------
const EAVE = 1.62;   // how high a gallery is at its open back
function gallery(m, q) {
  const { S, l } = sizes(m, q), T = S.top, { lo, hi, ridge, head } = galleryOf(S), fair = m === 2, old = m === 3, wood = fair ? 0xcbbb95 : old ? 0xbba485 : 0xdcc8a2, wood2 = fair ? 0xbcab84 : old ? 0xa58f72 : 0xc8b189, beam = fair ? 0x9d8c69 : old ? 0x6d543b : DARK, tm = fair ? 'plain' : 'timber';
  const fl = S.walk[1] - .06; put(tm, box(l, .1, hi - fl), 0, T - .035, (hi + fl) / 2, { c: wood2 });
  const n = Math.max(2, Math.round(l / .85)); for (let i = 0; i < n; i++) { const x = -l / 2 + (i + .5) * l / n; put(tm, box(.13, .15, hi - S.half + .5), x, T - .15, (hi + S.half - .5) / 2, { c: beam }); strut(x, T - 1.15, S.half - .02, T - .2, hi - .18, .11, beam, tm); }
  put(tm, box(l, .14, .12), 0, T - .15, hi - .03, { c: beam });
  // the front: boards to lean over, with a taller one now and then, and an open strip to shoot through
  const b = Math.max(3, Math.round(l / .24)), w = l / b; for (let i = 0; i < b; i++) { const x = -l / 2 + (i + .5) * w, tall = i % 4 === 0 || i === b - 1, top = tall ? 1.1 : .6 + rr(-.03, .03); put(tm, box(w * .95, top + .34, .07), x, T + (top - .34) / 2, hi + rr(-.012, .012), { c: i % 2 ? wood : wood2 }); }
  put(tm, box(l, .07, .13), 0, T + .62, hi, { c: beam }); put(tm, box(l, .24, .08), 0, T + 1.17, hi, { c: fair ? IVORY : wood2 }); if (fair) put('gold', box(l, .05, .1), 0, T + 1.07, hi + .01, { c: GOLD });
  for (const k of [-1, 1]) { const x = k * (l / 2 - .07); put(fair ? 'pale' : tm, fair ? cyl(.045, .06, EAVE, 7) : box(.1, EAVE, .1), x, T + EAVE / 2, lo + .06, { c: fair ? IVORY : beam }); put(tm, box(.1, 1.5, .1), k * (l / 2 - .06), T + .55, hi - .07, { c: beam }); strut(x, T + EAVE, lo, T + head - .06, ridge, .08, beam, tm); strut(x, T + head - .06, ridge, T + 1.2, hi, .08, beam, tm); strut(x, T + EAVE - .04, lo + .06, T + 1.24, hi - .05, .07, beam, tm); }
  put(tm, box(l, .1, .1), 0, T + EAVE, lo + .06, { c: beam });
  // the roof: from the ridge down to the front, and down to the posts at the back
  const y0 = T + head + .05; for (const [y1, z1] of [[T + 1.3, hi + .28], [T + EAVE - .01, lo - .16]]) { const Y = y0 - y1, Z = z1 - ridge; put(fair ? 'leaf' : old ? 'thatch' : 'slate', box(l + .03, old ? .2 : .09, Math.hypot(Y, Z) + .04), 0, (y0 + y1) / 2 + .05, (ridge + z1) / 2, { rx: Math.sign(Z) * Math.atan2(Y, Math.abs(Z)), c: fair ? 0xffffff : old ? 0xe6d3a4 : 0xa98560 }); if (fair) put('gold', box(l + .03, .05, .06), 0, y1 + .05, z1, { c: GOLD }); }
  put(fair ? 'gold' : old ? 'thatch' : tm, box(l + .03, old ? .16 : .08, old ? .34 : .17), 0, y0 + (old ? .14 : .1), ridge, { c: fair ? GOLD : old ? 0xcdb98a : beam });
}
function turret(m, q) {
  const S = wallOf({ m: m === 1 ? 1 : 0, g: q }), T = S.top, R = TURRET.r, off = TURRET.off, fair = m === 2, old = m === 3, mt = fair ? 'pale' : old ? 'rag' : 'stone', trim = fair ? IVORY : old ? 0xece6d8 : 0xe8e2d6, wall = fair ? IVORY : 0xffffff;
  const ring = (n, from, fn) => { for (let i = 0; i < n; i++) { const a = from * (2 * (i + .5) / n - 1); fn(a, i); } }, W = 2.05;   // from one side round the front to the other: the back is open to the wall walk
  if (m === 1) {
    put('timber', cyl(R, R, .14, 14), 0, T - .06, 0, { c: OAK }); put('timber', cyl(R + .05, R + .05, .1, 14), 0, T - .17, 0, { c: DARK });
    for (const x of [-.55, 0, .55]) strut(x, T - 1.7, -off - .1, T - .2, Math.sqrt(R * R - x * x) - .15, .14, DARK);
    ring(15, W, (a, i) => { const h = 1 + rr(-.06, .06); put('timber', cyl(.085, .09, h, 6), Math.sin(a) * (R - .05), T + h / 2, Math.cos(a) * (R - .05), { c: 0xe2d0b2, ry: i }); put('timber', cyl(.005, .085, .2, 6), Math.sin(a) * (R - .05), T + h + .1, Math.cos(a) * (R - .05), { c: 0xf5e8d0 }); }); return;
  }
  put(mt, cyl(R, R, .24, 20), 0, T - .11, 0, { c: wall }); put(mt, cyl(R + .07, R + .07, .12, 20), 0, T - .24, 0, { c: trim });
  const n = 6; for (let i = 0; i < n; i++) { const u = (i + .5) / n, r0 = R * Math.cos(i / n * 1.42), r1 = R * Math.cos((i + 1) / n * 1.42), h = .38; put(mt, cyl(r0, r1 + .04, h, 16), 0, T - .3 - h * (i + .5), -off * 1.15 * u, { c: i % 2 ? wall : trim }); }
  put(mt, blob(.2), 0, T - 2.62, -off - .05, { c: trim });
  ring(11, W, (a, i) => { const h = .5 + (old ? rr(-.06, .1) : 0), x = Math.sin(a) * (R - .07), z = Math.cos(a) * (R - .07); put(mt, box(.42, h, .18), x, T + h / 2, z, { ry: a, c: wall }); if (fair) { put(mt, cyl(.01, .2, .62, 4), x, T + .8, z, { ry: a + Q / 2, c: IVORY }); return; } if (i % 2 === 0) { put(mt, box(old ? rr(.3, .44) : .38, old ? rr(.35, .55) : .46, .2), x, T + h + .2, z, { ry: a + (old ? rr(-.15, .15) : 0), c: trim }); } });
  for (const a of [-.95, 0, .95]) { const r = R * .985; put('plain', box(.07, .34, .05), Math.sin(a) * r, T + .2, Math.cos(a) * r, { ry: a, c: INK }); } if (fair) put('gold', cyl(R + .09, R + .09, .05, 20), 0, T - .33, 0, { c: GOLD });
}
function talus(m, q) {
  const { S, l } = sizes(m, q), { out, h } = talusOf(S), H = S.half, mt = m === 2 ? 'pale' : m === 3 ? 'rag' : 'stone', c = m === 2 ? 0xe6dfcc : m === 3 ? 0xd9d2c2 : m === 1 ? 0xc9bda6 : 0xe0dace;
  put(mt, bank([[H - .3, -9], [H + out + .45, -9], [H + out, 0], [H + .12, h], [H - .3, h]], l + .02), 0, 0, 0, { c }); put(mt, box(l + .02, .15, .42), 0, h + .03, H - .04, { c: m === 2 ? IVORY : m === 3 ? 0xece6d8 : 0xe8e2d6 });
  put(mt, bank([[H, h * .5 - .07], [H + .12 + (out - .12) * .57 + .03, h * .5 - .07], [H + .12 + (out - .12) * .43 + .03, h * .5 + .07], [H, h * .5 + .07]], l + .02), 0, 0, 0, { c: m === 2 ? IVORY : 0xe8e2d6 });
}

// ---------- buildings ----------
const KIT = m => m === 2 ? { wall: 'pale', c: IVORY, base: 0xd9d3c1, roof: 'leaf', rc: 0xffffff, post: 'pale', pc: IVORY, wood: PALE, wood2: 0xb3a684, thick: .11 }
  : m === 3 ? { wall: 'rag', c: 0xffffff, base: 0xb9b2a2, roof: 'thatch', rc: 0xf0e0b8, post: 'timber', pc: 0x5d4630, wood: 0x7d6248, wood2: 0x6e553d, thick: .24 }
  : { wall: 'plaster', c: 0xffffff, base: 0xd0c9bb, roof: 'slate', rc: 0xb4694c, post: 'timber', pc: DARK, wood: OAK, wood2: 0xa3835f, thick: .13 };
/* A roof with its ridge along x, and the gables under it. y: where it starts. */
function ridge(w, d, y, rise, k, over = .3) {
  const a = Math.atan2(rise, d / 2), half = d / 2 + over, L = half / Math.cos(a); for (const s of [-1, 1]) { put(k.roof, box(w + .55, k.thick, L), 0, y + rise - half / 2 * Math.tan(a) + .06, s * half / 2, { rx: s * a, c: k.rc }); put(k.wall, along([[-d / 2, 0], [d / 2, 0], [0, rise]], .12), s * (w / 2 - .06), y, 0, { c: k.c }); }
  put(k.post, box(w + .6, .12, .14), 0, y + rise + .1, 0, { c: k.pc }); if (k.roof === 'leaf') for (const s of [-1, 1]) { put('gold', cyl(.001, .05, .5, 6), s * (w / 2 + .25), y + rise + .38, 0, { c: GOLD }); }
}
/* Open in front: the hurt lie and sit in there. */
function infirmary(m) {
  const k = KIT(m), w = 4.3, d = 2.9, h = 1.85; put('stone', box(w + .25, 1.3, d + .25), 0, -.54, 0, { c: k.base }); put('timber', box(w, .06, d), 0, .12, 0, { c: k.wood2 });
  put(k.wall, box(w, h, .14), 0, h / 2, -d / 2 + .07, { c: k.c }); for (const s of [-1, 1]) put(k.wall, box(.14, h, d), s * (w / 2 - .07), h / 2, 0, { c: k.c });
  for (const x of [-w / 2 + .1, -.78, .78, w / 2 - .1]) { put(k.post, m === 2 ? cyl(.06, .08, h, 8) : box(.14, h, .14), x, h / 2, d / 2 - .07, { c: k.pc }); if (m !== 2) for (const s of [-1, 1]) if (Math.abs(x + s * .2) < w / 2) put(k.post, box(.08, .5, .08), x + s * .17, h - .2, d / 2 - .07, { rz: -s * .75, c: k.pc }); }
  put(k.post, box(w + .1, .15, .16), 0, h, d / 2 - .07, { c: k.pc }); ridge(w, d, h, 1.1, k);
  for (const x of [-1.55, -.52, .52, 1.55]) { put('timber', box(.66, .16, 1.15), x, .32, -d / 2 + .74, { c: k.wood }); put('cloth', box(.6, .07, 1.08), x, .43, -d / 2 + .74, { c: 0xece5d6 }); put('cloth', box(.64, .08, .62), x, .46, -d / 2 + .98, { c: x < 0 ? 0x7f9a78 : 0xa9b899 }); put('cloth', box(.44, .1, .22), x, .5, -d / 2 + .32, { c: 0xffffff }); }
  // the sign: a white cloth with a green cross, and herbs drying
  put('timber', box(1, .06, .06), 0, h + .02, d / 2 + .1, { c: k.pc }); put('cloth', box(.86, .74, .03), 0, h - .36, d / 2 + .1, { c: 0xf4efe2 }); for (const [a, b] of [[.5, .16], [.16, .5]]) put('cloth', box(a, b, .05), 0, h - .36, d / 2 + .1, { c: 0x4f8a4c });
  for (const x of [-1.7, -1.35, 1.3, 1.65]) { put('vc', cyl(.01, .09, .3, 6), x, h - .26, d / 2 - .06, { c: 0x6f8a45 }); put('vc', blob(.07), x, h - .4, d / 2 - .06, { c: 0x8a9c50 }); }
  put('timber', cyl(.2, .17, .36, 10), w / 2 + .05, .18, d / 2 + .25, { c: k.wood }); put('plain', cyl(.17, .17, .02, 10), w / 2 + .05, .36, d / 2 + .25, { c: 0x6d8b93 });
}
/* Its bell hangs from BELL.y and is drawn by annex.js, because it swings. */
export const BELL = { y: 5.72, t: 2.3 };
function belltower(m) {
  const k = KIT(m), mt = m === 2 ? 'pale' : m === 3 ? 'rag' : 'stone', round = m === 3, H = 4.5, trim = m === 2 ? IVORY : 0xe8e2d6, post = m === 2 ? 'pale' : 'timber', pc = m === 2 ? IVORY : k.pc;
  if (round) { put(mt, cyl(.74, .9, H + 3, 14), 0, H / 2 - 1.5, 0); for (let i = 0; i < 9; i++) { const a = i * .7; put(mt, blob(rr(.16, .28)), Math.sin(a) * .9, .05, Math.cos(a) * .9, { c: k.base }); } }
  else { put(mt, box(1.45, H + 3, 1.45), 0, H / 2 - 1.5, 0); put(mt, box(1.75, 3.6, 1.75), 0, -1.2, 0, { c: k.base }); for (const y of [2.2, H - .05]) put(mt, box(1.62, .14, 1.62), 0, y, 0, { c: trim }); for (const a of [0, 1, 2, 3]) at(0, 0, 0, a * Q, () => { if (a) put('plain', box(.1, .6, .05), 0, 1.5, .735, { c: INK }); put('plain', box(.1, .6, .05), 0, 3.3, .735, { c: INK }); }); }
  put('timber', box(.56, 1.15, .08), 0, .72, round ? .9 : .9, { c: k.wood }); put(mt, box(.8, .16, .2), 0, 1.38, round ? .86 : .84, { c: trim });
  // the open part with the bell
  put(mt, box(1.72, .16, 1.72), 0, H + .06, 0, { c: trim }); for (const x of [-1, 1]) for (const z of [-1, 1]) put(post, m === 2 ? cyl(.08, .11, 1.5, 8) : box(.17, 1.5, .17), x * .68, H + .85, z * .68, { c: pc }); for (const a of [0, 1, 2, 3]) at(0, 0, 0, a * Q, () => { put(post, box(1.55, .14, .14), 0, H + 1.55, .68, { c: pc }); put(post, box(1.4, .08, .08), 0, H + .42, .68, { c: pc }); if (m !== 2) for (const s of [-1, 1]) put(post, box(.07, .5, .07), s * .5, H + 1.36, .68, { rz: s * .8, c: pc }); });
  put('timber', box(1.5, .13, .13), 0, BELL.y + .02, 0, { c: k.wood });
  if (round) put('thatch', cyl(.02, 1.35, 1.6, 12), 0, H + 2.38, 0, { c: k.rc }); else { const g = new THREE.ConeGeometry(1.5, m === 2 ? 2.2 : 1.5, 4, 1).rotateY(Q / 2).toNonIndexed(); g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 2.2); put(k.roof, g, 0, H + 1.6 + (m === 2 ? 1.1 : .75), 0, { c: m === 2 ? 0xffffff : 0x8f9bb0 }); }
  const top = H + (round ? 3.15 : m === 2 ? 3.75 : 3.05); put(m === 3 ? 'timber' : 'gold', cyl(.02, .03, .5, 6), 0, top + .1, 0, { c: m === 3 ? DARK : GOLD }); if (m !== 3) put('gold', blob(.07), 0, top + .35, 0, { c: GOLD });
}
/* One bell and its clapper, hanging from 0 0 0. */
export function bell() {
  const P = (g, x, y, z, c, o = {}) => put('paint', g, x, y, z, { c, ...o }), pts = [[.05, 0], [.14, -.02], [.17, -.12], [.19, -.3], [.24, -.44], [.34, -.56], [.35, -.6], [.3, -.6], [.2, -.42]].map(p => new THREE.Vector2(...p)); P(new THREE.LatheGeometry(pts, 16), 0, -.08, 0, 0xb98a3c); P(box(.08, .12, .16), 0, -.03, 0, 0x6b5138); P(cyl(.02, .02, .5, 5), 0, -.4, 0, 0x4a4641); P(blob(.07), 0, -.68, 0, 0x4a4641); P(cyl(.355, .355, .04, 16), 0, -.66, 0, 0xd0a04a);
}
function barracks(m) {
  const k = KIT(m), w = 5.5, d = 3.1, h = 2.35, zf = d / 2; put('stone', box(w + .14, 1.4, d + .14), 0, -.35, 0, { c: k.base }); put(k.wall, box(w, h, d), 0, h / 2 + .2, 0, { c: k.c }); ridge(w, d, h + .2, 1.25, k);
  if (k.wall === 'plaster') for (const s of [-1, 1]) { const z = s * (zf + .02); for (let i = 0; i <= 5; i++) put('timber', box(.11, h, .06), -w / 2 + .055 + (w - .11) * i / 5, h / 2 + .2, z, { c: DARK }); for (const y of [.27, h * .52 + .2, h + .13]) put('timber', box(w, .11, .07), 0, y, z, { c: DARK }); for (const x of [-1, 1]) put('timber', box(.1, h * .58, .055), x * w * .4, h * .8 - .1, z, { rz: x * .8, c: DARK }); }
  else for (const x of [-1, 1]) for (const s of [-1, 1]) put(k.wall, box(.32, h + .2, .32), x * (w / 2 - .05), h / 2 + .1, s * (zf - .05), { c: m === 2 ? IVORY : 0xece6d8 });
  if (m === 2) for (const s of [-1, 1]) put('gold', box(w + .06, .05, .06), 0, h + .12, s * (zf + .03), { c: GOLD });
  // a wide door, and windows
  for (const x of [-.27, .27]) put('timber', box(.5, 1.5, .09), x, .95, zf + .05, { c: k.wood }); put(k.post, box(1.3, .15, .16), 0, 1.76, zf + .06, { c: k.pc }); for (const x of [-.6, .6]) put(k.post, box(.13, 1.6, .15), x, .95, zf + .06, { c: k.pc }); for (const y of [.55, 1.3]) put('iron', box(1, .07, .05), 0, y, zf + .11, { c: 0x3a3632 });
  for (const s of [-1, 1]) for (const x of [-2.1, -1.2, 1.2, 2.1]) { put('glow', box(.34, .42, .06), x, 1.45, s * (zf + .045), { c: 0x2c2822 }); put(k.post, box(.46, .07, .1), x, 1.2, s * (zf + .06), { c: k.pc }); }
  // shields on the wall, and a rack with spears beside the door
  [[-1.65, 0x4a6386], [-.95, 0x9a4238], [.95, 0xd0a04a], [1.65, 0x4a6386]].forEach(([x, c]) => { put('plain', cyl(.24, .24, .06, 14), x, .78, zf + .1, { rx: Q, c }); put('iron', cyl(.07, .07, .05, 8), x, .78, zf + .15, { rx: Q, c: 0x8d9094 }); });
  put('timber', box(.1, .1, .9), w / 2 + .18, .95, .35, { c: DARK }); for (let i = 0; i < 4; i++) { const z = .02 + i * .22; put('timber', cyl(.022, .022, 1.75, 5), w / 2 + .24, .86, z, { rz: .1, c: 0x9a7448 }); put('iron', cyl(.002, .05, .22, 5), w / 2 + .15, 1.82, z, { rz: .1, c: 0xb9bcc0 }); }
  if (m !== 2) put(m === 3 ? 'rag' : 'stone', box(.46, 2.5, .46), w * .3, h + 1, -d * .2, { c: 0xc9c1b3 });
}
export const WORKS = { gallery, turret, talus, infirmary, belltower, barracks };
