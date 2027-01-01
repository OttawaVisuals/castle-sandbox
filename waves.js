// Castle sandbox: fortress mode. What the computer sends in each wave, where it gathers, and putting it on the table.
// Red is always the attacker. The waves never end; each one is bigger than the last, up to MOST soldiers.
import { MEN } from './units.js';
import { grid, cellAt, heightAt, inside } from './land.js';
import { N, W, D, nav, cx, cz, field, nearest } from './paths.js';
import { ENAMES } from './engines.js';

/* FIRST: soldiers in the first wave (small, medium, large). GROW: how much of that each later wave adds. */
export const FIRST = [25, 46, 84], GROW = .38, MOST = 300;
const cap = (v, top) => Math.min(top, Math.max(0, Math.floor(v)));
/* The same wave of the same map is always the same. */
function dice(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* Wave n. has: { walls, gates, tall, burns }: what the castle has (tall: walls of the tall kind). Returns men: [kind, how many] from the front rank to the back,
   big: the same for those who need room, engines: kinds as in engines.js. */
export function compose(n, style, level, has) {
  const size = Math.min(MOST, Math.round(FIRST[level] * (1 + GROW * (n - 1)))), hard = Math.min(1.4, (n - 1) / 8), late = n + level; let mix, big = [], k = 1;
  const heroes = [], fire = n > 2 ? has.burns ? 6 : 2 : 0 /* fire archers */; let who = '';   // from about the fifth wave on they bring a hero, later a second one
  if (style === 1) { if (n % 3 === 0) {
      const folk = n / 3 % 3; who = ['dwarves', 'elves and dwarves', "the king's men"][folk]; k = .7; if (folk === 1) { mix = [[11, 26], [33, 9], [36, 12], [10, 18], [34, 6], [26, 1.6], [9, 28]]; big = [[37, cap(late - 4, 8)]]; if (late > 4) heroes.push(n % 2 ? 42 : 44); if (late > 7) heroes.push(45); }
      else if (folk === 2) { mix = [[39, 26], [38, 36], [26, 1.6], [40, 37]]; k = .8; big = [[41, cap(late - 2, 12)]]; if (late > 4) heroes.push(46); if (late > 7) heroes.push(47); } else { mix = [[33, 24], [11, 46], [34, 30]]; big = [[35, cap(late - 4, 10)]]; heroes.push(42, 43); }
    } else { mix = [[7, 13 + 23 * hard], [6, 60 - 23 * hard], [27, has.walls && n > 3 ? 4 : 0], [23, n > 1 ? 16 : 0], [51, fire], [24, 14]]; big = [[8, cap(late / 2, 8)], [25, n % 2 ? 0 : cap(late / 1.5, 10)]]; who = n > 1 ? 'orcs and goblins' : 'orcs'; if (late > 4) heroes.push(48); if (late > 6) heroes.push(49); } }
  else if (style === 2) { mix = [[13, 31], [12, 34], [29, n > 1 ? 1.6 : 0], [14, 20], [52, fire], [28, 11], [15, 3]]; if (late > 4) heroes.push(55); if (late > 6) heroes.push(56); if (n % 2 === 0) mix.push([18, 16]); else if (n > 2) mix.unshift([30, 12]); big = [[17, cap((late - 1) / 3, 5)], [16, cap((late - 1) / 2, 5)]]; }
  else { mix = [[3, 5 + 15 * hard], [5, 18], [20, 6 + 4 * hard], [21, has.walls && n > 2 ? 6 : 0], [0, 28 - 12 * hard], [32, n > 2 ? 5 : 0], [22, n > 1 ? 1.4 : 0], [50, fire], [1, 27 - 6 * hard], [4, 11]]; if (late > 4) heroes.push(53); if (late > 7) heroes.push(54); big = [[19, n > 1 ? cap(late * .8, 12) : 0]]; }
  const all = mix.reduce((a, [, v]) => a + v, 0), men = mix.map(([t, v]) => [t, Math.round(size * k * v / all)]).filter(q => q[1]), engines = []; if (heroes.length) men.splice(1, 0, ...heroes.map(t => [t, 1]));
  if (has.gates) for (let i = 0; i < (n > 5 ? 2 : 1); i++) engines.push(1);
  if (has.walls) { for (let i = 0; i < Math.min(6, 1 + Math.floor(size / 45)); i++) engines.push(0); const c = cap(late / 2, 4); for (let i = 0; i < c; i++) engines.push(i === 1 && n > 2 && has.burns ? 3 : 2); if (style !== 2) for (let i = has.tall ? 3 : 5; i <= Math.min(n, 9); i += 3) engines.push(7); /* warbands have no siege towers */ if (style !== 2) for (let i = 3; i <= Math.min(n, 9); i += 3) engines.push(8); }
  return { n, men, big: big.filter(q => q[1]), engines, who: style === 1 ? who : style === 2 ? n % 2 ? n > 2 ? 'a warband with boars' : 'a warband' : 'a warband with wolves' : 'knights and foot soldiers' };
}
export const many = n => n.replace(/f$/, 've').replace(/man$/, 'men').replace(/men$|$/, v => v || 's').toLowerCase();
const CREW = { 0: 4, 1: 6, 2: 3, 3: 3, 7: 6, 8: 3 };   // who carries a ladder, pushes a ram, works a catapult, pushes a siege tower or a rolling shield
/* "106 soldiers, 2 trolls, 3 ladders and a ram" */
export function tell(v) {
  const hero = v.men.filter(([t]) => MEN[t].hero), l = [[v.men.reduce((a, [t, c]) => a + (MEN[t].hero ? 0 : c), 0) + v.engines.reduce((a, e) => a + CREW[e], 0), 'Soldier'], ...[...hero, ...v.big].map(([t, c]) => [c, MEN[t].n]), ...[0, 1, 7, 2, 3, 8].map(k => [v.engines.filter(e => e === k).length, ENAMES[k]])].filter(q => q[0]).map(([c, n]) => c > 1 ? `${c} ${many(n)}` : `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n.toLowerCase()}`);
  return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0];
}

/* Where wave n gathers: near the edge of the table, with room for everybody, a way to the castle if there is one, and not under the walls.
   Later waves come from two and then three sides. home: the banner. */
export function camps(army, w, home, n, seed, size) {
  army.prepare(); const rnd = dice(seed + n * 7919), sides = n < 4 ? 1 : n < 8 ? 2 : 3, size1 = new Map(), up = !!home.on; if (up) for (let k = 0; k < N; k++) if (nav.pace[k] > 0) size1.set(nav.comp[k], (size1.get(nav.comp[k]) || 0) + 1);
  const main = up ? [...size1].sort((a, b) => b[1] - a[1])[0]?.[0] : 0, yard = nearest(home.x, home.z, 0, 0, k => k < N && (!up || nav.comp[k] === main)), way = yard < 0 ? null : field(yard, 1e9, null, { door: 30 });
  const solid = w.objs.filter(o => o.t === 'wall' || (!o.on && w.STACK[o.t])).flatMap(o => o.t === 'wall' ? [[o.x, o.z], [(o.x + o.x2) / 2, (o.z + o.z2) / 2], [o.x2, o.z2]] : [[o.x, o.z]]), own = army.men.filter(m => m.s === 1);
  const dry = k => k >= 0 && k < N && nav.pace[k] > .6 && !grid.wat[cellAt(cx(k), cz(k))], R = Math.ceil(Math.sqrt(size / sides * .8 / 3.14) * 2) + 2, spots = Array.from({ length: 16 }, () => []);
  for (let j = 7; j < D - 7; j += 3) for (let i = 7; i < W - 7; i += 3) { if (Math.min(i, j, W - 1 - i, D - 1 - j) > 16) continue; const k = j * W + i; if (!dry(k) || nav.room[k] < 1.2) continue; spots[Math.floor((Math.atan2(cx(k) - home.x, cz(k) - home.z) + 3.1416) / 6.2833 * 15.99)].push(k); }
  const best = []; for (const l of spots) {
    const luck = rnd() * 70; let b = null; for (let t = 0; t < 14 && l.length; t++) {   // luck: so that it is not always the same side
      const k = l.splice(rnd() * l.length | 0, 1)[0], x = cx(k), z = cz(k), i = k % W, j = k / W | 0; let all = 0, ok = 0; for (let v = -R; v <= R; v += 2) for (let u = -R; u <= R; u += 2) if (u * u + v * v <= R * R) { all++; if (i + u > 1 && j + v > 1 && i + u < W - 2 && j + v < D - 2 && dry(k + u + v * W) && nav.comp[k + u + v * W] === nav.comp[k]) ok++; }
      const wall = Math.min(99, ...solid.map(p => Math.hypot(p[0] - x, p[1] - z))), man = Math.min(99, ...own.map(m => Math.hypot(m.x - x, m.z - z)));
      const s = (way && way.dist[k] < Infinity ? 0 : 1000) + Math.max(0, .75 - ok / all) * 400 + Math.max(0, 15 - wall) * 25 + Math.max(0, 14 - man) * 15 + Math.max(0, 75 - (way ? way.dist[k] : 0)) * .9 + luck; if (!b || s < b.s) b = { s, k, x, z, y: nav.y[k], q: Math.atan2(x - home.x, z - home.z) };
    } if (b) best.push(b);
  }
  best.sort((a, b) => a.s - b.s); const out = []; for (const b of best) { if (out.length >= sides) break; if (out.length && (b.s > out[0].s + 120 || out.some(o => Math.cos(o.q - b.q) > .2))) continue; out.push(b); }
  out.cut = !up && !!out.length && out[0].s >= 1000;   // nobody can walk to the banner
  for (const b of out) { let k = b.k; if (way && way.dist[k] < Infinity) for (let i = 0; i < 18 && way.next[k] >= 0; i++) k = way.next[k]; b.a = k === b.k ? b.q + Math.PI : Math.atan2(cx(k) - b.x, cz(k) - b.z); }
  return out;
}

/* Puts a wave on the table. Returns how many soldiers found a place. */
export function muster(army, v, spots) {
  let n = 0; const L = spots.length, zig = i => (i % 2 ? 1 : -1) * Math.ceil(i / 2); spots.forEach((c, i) => {
    const part = q => Math.floor(q / L) + (i < q % L ? 1 : 0), s = Math.sin(c.a), o = Math.cos(c.a), at = (x, z) => { const X = c.x + o * x + s * z, Z = c.z - s * x + o * z; return inside(X, Z) ? { s: 0, x: X, z: Z, y: heightAt(X, Z), a: c.a } : null; };
    // ladders and rams in front, catapults behind, and big ones between them
    const put = (row, gap, fn) => { for (let q = 0; q < 90; q++) { const p = at(zig(q % 9) * gap, row + (row < 0 ? -1 : 1) * Math.floor(q / 9) * 2.4); if (p && fn(p)) return true; } return false; };
    for (const kind of v.engines.filter((e, j) => (e === 7 && !spots[j % L].tow ? spots.findIndex(q => q.tow) : j % L) === i)) put(kind < 2 || kind > 6 ? 4.5 : -4.5, kind ? 3.2 : 2.2, p => army.engine({ ...p, kind }));
    for (const [t, q] of v.big) for (let j = 0; j < part(q); j++) if (put(3, 2.4, p => army.add({ ...p, t }))) n++;
    const kinds = v.men.flatMap(([t, q]) => Array(part(q)).fill(t)), l = army.block(c, Math.ceil(kinds.length * 1.35) + 12, c.a); let j = 0; for (const p of l) { if (j >= kinds.length) break; if (army.add({ s: 0, t: kinds[j], x: p.x, y: p.y, z: p.z, a: c.a })) { j++; n++; } }
  });
  return n;
}
