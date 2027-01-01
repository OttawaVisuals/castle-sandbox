// Castle sandbox: windows and doorways where a man can stand, for every kind of building. He stands in the opening, half outside:
// he sees what is in front of him, most arrows hit the wall, and whoever wants him has to come in through the door (battle.js).
import { put, box } from './parts.js';

const Q = Math.PI / 2;
/* Every list is [x, y, z, which way he looks, 1 if the building has no opening there that is big enough: then a window with shutters is drawn round him]. */
const round = (n, r, y, mark, from = 0) => Array.from({ length: n }, (_, i) => { const a = from + i * Math.PI * 2 / n; return [Math.sin(a) * r, y, Math.cos(a) * r, a, mark]; });
const sides = (xs, z, y, mark) => [0, 1, 2, 3].flatMap(k => xs.map(x => [x * Math.cos(k * Q) + z * Math.sin(k * Q), y, z * Math.cos(k * Q) - x * Math.sin(k * Q), k * Q, mark]));
/* A plain house: two windows and the door in front, two more windows at the back. */
const house = (w, d, h, door = 1) => { const y = Math.max(.34, h * .5 - .26), z = d / 2 + .08; return [[-w * .28, y, z, 0, 1], [w * .34, y, z, 0, 1], ...(door ? [[w * .05, .2, z + .06, 0, 0]] : []), [-w * .28, y, -z, Math.PI, 1], [w * .28, y, -z, Math.PI, 1]]; };
const MAKE = {
  round: (m, root) => m === 2 ? round(8, 1.84, root ? .95 : .2, 0) : m === 3 ? [0, 1, 2].map(i => { const a = .5 + i * 2.094; return [Math.sin(a) * 2.14, 1.2 + i * .22, Math.cos(a) * 2.14, a, 1]; }) : round(4, 2.05, 1.4, 1, .4),
  square: (m, root) => m === 2 ? sides([-.925, .925], 1.8, root ? .95 : .2, 0) : sides([0], m === 3 ? 1.84 : 1.92, 1.4, 1),
  keep: (m, root) => m === 2 ? sides([-2.2, 0, 2.2], 3.26, root ? .95 : .2, 0).filter((_, i) => !root || i !== 1) : m === 3 ? sides([-1.35, 1.35], 3.28, root ? 1.8 : 1.35, 1) : sides([-1.25, 1.25], 3.44, root ? 1.5 : 1.35, 1),
  gate: m => m === 2 ? [[-1.15, 4, 1.78, 0, 1], [1.15, 4, 1.78, 0, 1], [1.15, 4, -1.78, Math.PI, 1], [-1.15, 4, -1.78, Math.PI, 1]] : m === 3 ? [] : [[0, 4.1, 1.88, 0, 1], [0, 4.1, -1.88, Math.PI, 1]],
  elfhouse: () => round(8, 1.4, .25, 0),
  elfhall: () => [...[0, 1].flatMap(k => [-2, -1, 0, 1, 2].map(i => [i * 1.3, .4, k ? -1.62 : 1.62, k * Math.PI, 0])), [3.44, .42, 0, Q, 0], [-3.44, .42, 0, -Q, 0]],
  hall: () => [...house(6.6, 3.2, 2.6), [.33, 1.04, -1.68, Math.PI, 1]],
  barracks: () => [1, -1].flatMap(k => [-2.1, -1.2, 1.2, 2.1].map(x => [x, .95, k * 1.63, k > 0 ? 0 : Math.PI, 1])),
  cottage: () => house(3.3, 2.3, 1.5), townhouse: () => house(3.6, 2.5, 2.4),
  roundhouse: () => round(1, 1.5, .05, 0),   // only the porch: everywhere else the thatch hangs too low
  roundhall: () => [[0, .05, 2.95, 0, 0], ...[.95, 1.75, 2.6, -2.6, -1.75, -.95].map(a => [Math.sin(a) * 2.64, .3, Math.cos(a) * 2.64, a, 1])],
};
/* The houses, and where the front door of each one is. */
export const HOUSES = { elfhouse: [0, 1.6], elfhall: [3.5, 0], hall: [.33, 1.8], barracks: [0, 1.55], cottage: [.17, 1.3], townhouse: [.18, 1.4], roundhouse: [0, 1.5], roundhall: [0, 2.8] };
const lists = new Map();
export function postsOf(t, m, root) { const key = `${t}|${m || 0}|${root ? 1 : 0}`; if (!lists.has(key)) lists.set(key, MAKE[t] ? MAKE[t](m || 0, root) : []); return lists.get(key); }
/* The window round him: a dark opening, a frame, a sill and two open shutters. */
export function opening() {
  const wood = 0x7a5b3c, dark = 0x17130f, P = (g, x, y, z, c, ry = 0) => put('paint', g, x, y, z, { c, ry });
  P(box(.62, 1.14, .04), 0, .55, -.05, dark); P(box(.8, .07, .36), 0, -.03, .07, wood); P(box(.76, .08, .1), 0, 1.15, -.01, wood);
  for (const k of [-1, 1]) { P(box(.07, 1.14, .1), k * .34, .55, -.01, wood); P(box(.3, 1.04, .04), k * .49, .55, .07, 0x94704a, k * -.5); }
}
