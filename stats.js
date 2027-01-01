// Castle sandbox: the numbers of each kind of soldier that the player may change, for red and blue alike. They are kept with the map.
import { MEN } from './units.js';
import { weigh } from './ride.js';

export const BASE = structuredClone(MEN);
const mean = l => (l[0] + l[1]) / 2, near = (l, v) => { const m = mean(l); return m > 0 ? l.map(q => q * v / m) : [v * .8, v * 1.2]; }, pct = v => Math.round(v * 100);
/* key, what it says, least, most, step, how to read it, how to set it (k: the row in MEN, v: the new number, b: the row as it was), who has it */
export const ROWS = [
  ['hp', 'Health', 1, 9999, 5, k => k.hp, (k, v) => { k.hp = v; }],
  ['pace', 'Walking speed (a spearman has 1)', .2, 4, .05, k => k.pace, (k, v) => { k.pace = v; }],
  ['hurt', 'Damage of one blow', 0, 999, 1, k => mean(k.hurt), (k, v, b) => { k.hurt = near(b.hurt, v); }],
  ['cool', 'Seconds between blows', .2, 20, .1, k => mean(k.cool), (k, v, b) => { k.cool = near(b.cool, v); }],
  ['block', 'Blows stopped by the shield, %', 0, 95, 5, k => pct(k.block), (k, v) => { k.block = v / 100; }],
  ['arm', 'Armour: a blow does less, %', 0, 95, 5, k => pct(k.arm[0]), (k, v) => { k.arm[0] = v / 100; }],
  ['mail', 'Armour: an arrow does less, %', 0, 95, 5, k => pct(k.arm[1]), (k, v) => { k.arm[1] = v / 100; }],
  ['door', 'Damage of a blow to a gate (gate: 900)', 0, 999, 1, k => k.door, (k, v) => { k.door = v; }],
  ['range', 'Shooting range', 3, 40, 1, k => k.shot.range, (k, v) => { k.shot.range = v; }, k => k.shot],
  ['dart', 'Damage of one shot', 0, 999, 1, k => mean(k.shot.hurt), (k, v, b) => { k.shot.hurt = near(b.shot.hurt, v); }, k => k.shot && !k.shot.fire],
  ['load', 'Seconds between shots', .3, 30, .1, k => mean(k.shot.cool), (k, v, b) => { k.shot.cool = near(b.shot.cool, v); }, k => k.shot],
];
export const rows = t => ROWS.filter(r => !r[7] || r[7](BASE[t])), normal = (t, r) => +r[5](BASE[t]).toFixed(2);
let tune = {};
/* Only what differs from normal is kept: { kind: { key: number } }. */
export const tuned = t => t === undefined ? Object.keys(tune).length > 0 : !!tune[t], saved = () => tuned() ? { tune } : {}, value = (t, r) => tune[t]?.[r[0]] ?? normal(t, r);
function write() { const old = MEN.map(k => k.pace); MEN.forEach((k, t) => { Object.assign(k, structuredClone(BASE[t])); for (const r of rows(t)) { const v = tune[t]?.[r[0]]; if (v !== undefined) r[6](k, v, BASE[t]); } }); weigh(); return MEN.map((k, t) => k.pace / old[t]); }
const fit = (r, v) => Math.min(r[3], Math.max(r[2], +v.toFixed(2)));
/* These three return how much faster each kind walks now than before, for the men who are on the table already. */
export function change(t, r, v) { if (Number.isFinite(v)) { v = fit(r, v); const own = { ...tune[t] }; if (v === normal(t, r)) delete own[r[0]]; else own[r[0]] = v; tune = { ...tune, [t]: own }; if (!Object.keys(own).length) delete tune[t]; } return write(); }
export function reset(t) { if (t === undefined) tune = {}; else { tune = { ...tune }; delete tune[t]; } return write(); }
/* From a saved map; whatever makes no sense is left out. */
export function load(d) { tune = {}; if (d && typeof d === 'object') for (const t in d) { if (!BASE[t] || !d[t] || typeof d[t] !== 'object') continue; const own = {}; for (const r of rows(t)) { const v = d[t][r[0]]; if (Number.isFinite(v) && fit(r, v) !== normal(t, r)) own[r[0]] = fit(r, v); } if (Object.keys(own).length) tune[t] = own; } return write(); }
