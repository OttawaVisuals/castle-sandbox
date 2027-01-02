// Castle sandbox: the battle. Who goes where, who hits whom, arrows, the fallen, and when it is over.
// `A` is what army.js shares (soldiers and walking), `A.eng` the siege engines, `A.w` the live map.
import * as THREE from 'three';
import { capture, ENGINE, mats, SIZE, reseed, HX, HZ } from './parts.js';
import { heightAt, grid, cellAt, inside, waterY } from './land.js';
import { MEN, SCORPION, RIDE, DRUID, RAMS, LEAD, SPELL, GATES, OIL, LIFT, TOWER, POSTERN, GUARD, KEEP, RING, FLAME, POWERS, ARCHER, SHIELDS, LENGTH, ARMS, OWN } from './units.js';
import { createRides, WORTH } from './ride.js';
import { createDruids } from './druid.js';
import { createChariots } from './chariot.js';
import { createOrders } from './orders.js';
import { createSiege } from './siege.js';
import { createBreach } from './breach.js';
import { createMasons } from './mason.js';
import { createLead } from './lead.js';
import { createGuard } from './guard.js';
import { createRanks } from './ranks.js';
import { createCover } from './cover.js';
import { createPits } from './pits.js';
import { createOuter } from './outer.js';
import { createKeep, KEEPDOOR } from './keep.js';
import { createHeroes } from './heroes.js';
import { HOUSES } from './posts.js';
import { createRampart } from './rampart.js';
import { createAnnex } from './annex.js';
import { createWoods } from './woods.js';
import { createFlame } from './flame.js';
import { createEyes } from './eyes.js';
import { createBook } from './report.js';
import { N, W, D, nav, WALK, GATE, HUT, cx, cz, yAt, field, sees, under, nearest, spread, bar } from './paths.js';

const LAG = 10 /* in fortress mode attackers would rather go to the banner than this much farther for a man */, HOLD = 20, G = 14, SHUT = 400, UNBAR = 4 /* seconds to open a gate from inside */, DOORHP = 900, TOPMEN = 8, UPSTAIRS = 13 /* attackers would rather go this much farther for a man on the ground than up into a tower */, AHEAD = 5;
const R = (a, b) => a + (b - a) * Math.random(), shooter = m => !!MEN[m.t].shot, behind = m => shooter(m) || !!MEN[m.t].aid /* stays out of the fighting */, chest = q => q.big ? MEN[q.t].tall * .54 : .5, sq = (x, z) => Math.floor((z + HZ) * 2) * W + Math.floor((x + HX) * 2);

export function createWar(A) {
  const { w } = A, live = [[], []], F = [null, null], B = [null, null] /* the same for those who stay on the ground (m.low: trolls, chariots, wolves) */, C = [null, null] /* the same for those who climb bare walls (goblins) */, K = [null, null] /* the same for attackers who break gates by themselves (trolls, giants) */, aim = [null, null], O = [null, null] /* the way in on foot: no ladders, and a shut gate costs SHUT */, jams = [new Float32Array(2 * N), new Float32Array(2 * N)] /* where men of this side stand about, over the last seconds */, picked = [false, false], gaps = [] /* squares in gateways that were broken open */, H = [null, null], way = [true, true], gated = [false, false] /* is a shut gate all there is between them and the enemy */, towers = [new Map(), new Map()], run = [false, false], start = [0, 0], front = [Infinity, Infinity] /* how far from the enemy most of a side is */, due = [0, 0], arrows = [], stuck = [], fallen = [], away = new Float32Array(N), inner = new Uint8Array(2 * N), deep = new Uint8Array(2 * N) /* how many gates lie between a court and the land outside (255: no gate leads there, but there are men or the keep in it) */, jam = new Float32Array(2 * N), taken = new Set();
  let fort = null /* fortress mode: { id of the banner, x y z, on: the tower part it stands on, k: its square, hold: seconds the attackers have held it, red, blue: men next to it } */;
  let E = null, ring = [], turnOf = 0, lastPlan = 0, laid = false, yard = false /* do the walls close off any ground */, checked = 0, shutOut = -1, breach = 0 /* how many enemies are inside */, since = 0 /* and since when */, pressed = false /* a gate is under attack */, mop = false /* few enemies are left and the gate is broken: out, to finish them */, arrowMesh = null, news = '';
  /* holder: the side in the castle (-1: nobody, a battle in the open). over: the result, once there is one. */
  const war = { length: 1 /* how long battles last: 0 quick, 1 normal, 2 long */, get tough() { return LENGTH.tough[war.length]; }, get sting() { return LENGTH.tough[war.length] / LENGTH.arrow[war.length]; } /* arrows lose less strength than blows */, plans: [1, 1] /* how each side fights: 0 careful, 1 normal, 2 all-out */, on: false, paused: false, speed: 1, t: 0, last: 0, holder: -1, over: null, lost: [0, 0], stats: { plan: 0 } };
  const shuts = o => o.t === 'gate' || o.t === 'postern' || !!o.lift, full2 = o => o.lift ? LIFT.hp : o.t === 'postern' ? POSTERN.hp : DOORHP * (o.m === 1 ? .6 : 1) /* how much a shut gate or a drawbridge that is up can take */;
  const mixed = [false, false] /* not only crews at the start */, alone2 = [0, 0] /* since when only crews are left */, ran = [0, 0] /* since when a side runs */;
  const attacks = s => war.holder !== s, came = [null, null] /* where each side stood at the start */, keys = new Map(), book = createBook(A, war) /* what the report tells afterwards */, tell = t => { if (t !== news) { news = t; if (war.on) book.note(t); w.say(t); } };

  /* Opens a shut gate for somebody of the castle (who: a ride-out or men with an order), and shuts it when nobody needs it any more.
     The enemy cannot use the moment: for the map of ways it stays shut (nav.pass). */
  function gate(id, who, open) { const o = w.get(id), l = keys.get(id) || keys.set(id, new Set()).get(id); open ? l.add(who) : l.delete(who); if (!o || !!o.op === l.size > 0) return; if (l.size) o.op = 1; else delete o.op; w.redraw(false); }

  // ---------- getting ready ----------
  /* Whose castle is it? Whoever has more men on top of it; if nobody has, whoever stands closest around it. */
  function whose() {
    const p = w.objs.filter(o => o.t === 'wall' || (!o.on && SIZE[o.t])), up = [0, 0], d = [0, 0], n = [0, 0]; if (!p.length) return -1; let X = 0, Z = 0; for (const o of p) { X += (o.x + (o.x2 ?? o.x)) / 2 / p.length; Z += (o.z + (o.z2 ?? o.z)) / 2 / p.length; }
    for (const m of A.men) { n[m.s]++; d[m.s] += Math.hypot(m.x - X, m.z - Z); if (m.on ? w.STACK[w.get(m.on)?.t] : m.k >= N && nav.kind[m.k - N] === WALK) up[m.s]++; }
    if (p.length < 3) { const s = up[0] > up[1] ? 0 : 1; return up[s] >= n[s] * .4 ? s : -1; }
    if (up[0] !== up[1]) return up[0] > up[1] ? 0 : 1; const a = d[0] / n[0], b = d[1] / n[1]; return Math.min(a, b) > 22 ? -1 : a < b ? 0 : 1;
  }
  /* In the open, but one side is up on walls where the other cannot follow: then those walls are what the battle is about. */
  function claim(h) { war.holder = h; laid = false; for (const o of w.objs) if (shuts(o) && !o.br) { o.sh = 1; o.dr = 0; } w.redraw(); A.fresh(); tell(`${A.SIDES[h]} holds the walls. ${A.SIDES[1 - h]} attacks.`); }
  function begin(banner) {
    const n = [A.count(0), A.count(1)]; if (!n[0] || !n[1]) return n[0] || n[1] ? `Only ${A.SIDES[n[0] ? 0 : 1]} is on the table. Add some ${n[0] ? 'blue' : 'red'} soldiers first.` : 'Place red and blue soldiers first.';
    for (const s of [0, 1]) { mixed[s] = A.men.some(m => m.s === s && !m.e); alone2[s] = 0; } A.halt(); A.ready(); fort = war.fort = banner ? { id: banner.id, x: 0, y: 0, z: 0, on: 0, k: -1, hold: 0, red: 0, blue: 0 } : null; war.holder = fort ? 1 : whose(); if (war.holder >= 0) for (const o of w.objs) if (shuts(o) && !o.br) { o.sh = 1; o.dr = 0; }
    Object.assign(war, { on: true, paused: false, speed: 1, t: 0, last: 0, over: null, lost: [0, 0] }); start[0] = n[0]; start[1] = n[1]; run[0] = run[1] = way[0] = way[1] = gated[0] = gated[1] = laid = picked[0] = picked[1] = false; O[0] = O[1] = K[0] = K[1] = null; jams[0].fill(0); jams[1].fill(0); work.clear(); madeFor[0] = madeFor[1] = null; shutOut = -1; siege.clear(); E = null; breach = since = 0; pressed = mop = false; arrows.length = stuck.length = fallen.length = 0; news = ''; book.begin(); eyes.arms.clear(); eyes.own.begin();
    for (const m of A.men) Object.assign(m, { hp: MEN[m.t].hp, kills: 0, sore: -99, own: null /* your own man (own.js) */, gift: null, wraps: 0, mend: 0, quiver: undefined, nocked: null, foe: null, shot: null, join: null, f: null, cool: R(0, 1.5), lunge: 0, stuck: 0, q: 0, go: false, up: null, round: false, party: 0, mind: -99, lad: null /* the ladder he picked */, haul: -9, hook: null /* the drawbridge he pulls at */, rush: 0 /* until when his shield is up, just off a siege tower */, ch: null, rest: R(0, 3), rolled: -9, ord: null, none: 0, shy: 0, dull: 0, near: -99, wing: null, held: 0, job: null, at: null, claw: null, lit: 0, bold: 0, loud: 0, spot: null, came: false, home: null, task: null, calm: 0, rally: 0, hold: 3, shotAt: 0, blind: 0 /* since when he sees nobody to shoot at */, sunk: 0 /* until when he is stuck in a pit */, pit: 0, dip: 0, ward: null /* the archer he holds his shield for */, watch: undefined, nook: null /* his place behind a rolling shield */, ward2: 0 /* the tower over the gate on which he protects the archers */, bare: 0, wait: 0, side: R(-1, 1), hx: m.x, hz: m.z, ha: m.a, back: -1, rank: null /* his place in the lines behind the gate (ranks.js) */, lazy: 0 /* how long enemies have been in the castle */ });
    for (const s of [0, 1]) { const l = A.men.filter(m => m.s === s), X = l.reduce((q, m) => q + m.x / l.length, 0), Z = l.reduce((q, m) => q + m.z / l.length, 0), m = l.reduce((a, b) => Math.hypot(a.x - X, a.z - Z) < Math.hypot(b.x - X, b.z - Z) ? a : b); came[s] = { x: m.x, y: m.y, z: m.z }; }
    keys.clear(); rides.begin(); orders.clear(); druids.clear(); digs.clear(); masons.clear(); lead.clear(); heroes.clear(); guards.clear(); ranks.clear(); cover.clear(); pits.clear(); outer.clear(); keep.clear(); rampart.clear(); annex.clear(); keep.begin(); woods.clear(); flames.clear(); C[0] = C[1] = aim[0] = aim[1] = null; A.eng.begin(); w.redraw(); fill(); A.fresh();
    const h = war.holder; tell(h < 0 ? 'Red and Blue go for each other.' : `${A.SIDES[h]} holds the castle and shuts the gates.${nav.doors.some(d => d.lift) ? ' The drawbridge goes up.' : ''} ${A.SIDES[1 - h]} attacks.`); return '';
  }
  /* One who breaks gates by himself. And the map a man goes by. */
  const breaker = m => m.big > 0 && MEN[m.t].door > 20, wayOf = m => { const s = m.s; return m.low ? (breaker(m) && K[s]) || B[s] : m.claws && C[s] ? C[s] : m.round && O[s] && O[s].dist[m.k] < Infinity ? O[s] : F[s]; };
  const fill = () => { live[0].length = live[1].length = 0; for (const m of A.men) if (!m.dead) live[m.s].push(m); };
  /* Towers are staircases: from a door in the courtyard to the wall walks next to them, and back. */
  function stairways() {
    const top = new Map(); for (const o of w.objs) if (w.STACK[o.t]) top.set(root(o).id, o); for (const [, p] of top) {
      if (root(p).t === 'ruin') continue; const all = doorsteps(p), o = root(p), up = new Map(), down = new Map(), mid = k => Math.hypot(cx(k) - o.x, cz(k) - o.z);
      for (const k of all) { const walk = k >= N && nav.kind[k - N] === WALK, m = walk ? up : down, c = nav.comp[k], b = m.get(c); if (b === undefined || mid(k) < mid(b)) m.set(c, k); }
      const far = war.holder >= 0 && outlying(p) ? o.id : 0;
      for (const a of up.values()) for (const b of down.values()) for (const [from, to] of [[a, b], [b, a]]) for (const s of [0, 1]) { if (far && s === war.holder) continue; const l = nav.hops.get(from) || nav.hops.set(from, []).get(from); l.push({ tower: 1, s, from, to, back: 7, T: 1.3 + Math.abs(nav.y[a] - nav.y[b]) * .3, free: 0, ...(far && { outer: far, shut: true }) }); }
    }
  }
  /* Where the banner is now. If what it stood on fell down, it stands in the rubble. */
  function findBanner() { let o = w.get(fort.id); if (!o) { const k = nearest(fort.x, fort.z, 0, 0, k => k < N); o = w.raise(cx(k), cz(k)); fort.id = o.id; } const p = o.on && w.get(o.on); fort.x = o.x; fort.z = o.z; fort.y = w.footY(o); fort.on = p && w.STACK[p.t] ? p.id : 0; fort.k = fort.on ? -1 : nearest(o.x, o.z, fort.y, 1.5);
    if (fort.on && w.covered(p)) { const k = doorsteps(p).find(k => nav.pace[k] > 0); fort.on = 0; fort.k = k ?? nearest(o.x, o.z, 0, 0, k => k < N); fort.x = cx(fort.k); fort.z = cz(fort.k); fort.y = nav.y[fort.k]; } /* inside a tower, in an old map: whoever holds its door has it */ }
  /* The walkable map was rebuilt. */
  function mapped() {
    rampart.mapped(); annex.mapped(); woods.mapped(); if (!war.on) return; if (fort) findBanner(); rides.mapped(); orders.mapped(); siege.mapped(); digs.mapped(); masons.mapped(); guards.mapped(); ranks.mapped(); dueClaw = 0; gaps.length = 0; for (const o of w.objs) if (o.t === 'gate' && o.br) for (let g = 0; g < N; g++) if (nav.kind[g] === GATE && nav.pace[g + N] > 0 && Math.abs(cx(g) - o.x) < 1.6 && Math.abs(cz(g) - o.z) < 1.6) gaps.push(g + N); for (const o of w.objs) if (o.t === 'postern' && o.br) for (let g = 0; g < N; g++) if (nav.small[g] && Math.hypot(cx(g) - o.x, cz(g) - o.z) < 2) gaps.push(g); const s = war.holder >= 0 ? 1 - war.holder : 0; due[0] = due[1] = 0; dueBig[0] = dueBig[1] = dueBreak[0] = dueBreak[1] = 0; E = null;
    const walls = []; for (const o of w.objs) if (o.t === 'wall') { const L = w.dragLen(o), n = Math.ceil(L); for (let i = 0; i <= n; i++) walls.push(sq(o.x + (o.x2 - o.x) * i / n, o.z + (o.z2 - o.z) * i / n)); } else if (!o.on && (SIZE[o.t] || o.t === 'ruin')) walls.push(sq(o.x, o.z)); spread(walls.filter(k => k >= 0 && k < N), away);
    if (war.holder < 0) { inner.fill(0); yard = false; H[0] = H[1] = null; stairways(); outer.mapped(); keep.mapped(); return; }
    if (!laid) { laid = true; // which side of the walls is inside, and where the attackers wait
      const out = new Set(); for (const m of live[s]) if (m.k >= 0) out.add(nav.comp[m.k]); for (let n = -1; n !== out.size;) { n = out.size; for (const d of nav.doors) if (d.lift && d.joins.some(c => out.has(c))) for (const c of d.joins) out.add(c); } /* between the moat and the wall is still outside */ for (let k = 0; k < 2 * N; k++) inner[k] = nav.pace[k] > 0 && !out.has(nav.comp[k]) && !bar(k) ? 1 : 0; yard = false; for (let k = 0; k < N && !yard; k++) yard = !!inner[k];
      const lay = new Map([...out].map(c => [c, 0])); for (let n = 1, more = true; more; n++) { const l = nav.doors.filter(d => !d.lift && [...d.sides].some(c => lay.has(c))).flatMap(d => [...d.sides]).filter(c => !lay.has(c)); for (const c of l) lay.set(c, n); more = l.length > 0; } const held = new Set(live[1 - s].filter(m => m.k >= 0).map(m => nav.comp[m.k])), mid = w.objs.filter(o => (o.t === 'keep' || o.t === 'home') && !o.on); for (let k = 0; k < N; k++) if (nav.pace[k] > 0 && mid.some(o => Math.hypot(cx(k) - o.x, cz(k) - o.z) < 4.8)) held.add(nav.comp[k]); for (let k = 0; k < 2 * N; k++) deep[k] = lay.get(nav.comp[k]) ?? (held.has(nav.comp[k]) ? 255 : 0);
      // the holder's men who stood in the gateway step inside before the doors shut
      const busy = new Set(live[1 - s].map(m => m.k)); for (const m of live[1 - s]) if (m.k >= 0 && !inner[m.k] && !m.e && nav.doors.some(o => Math.hypot(o.x - m.x, o.z - m.z) < (o.small ? 2 : 3.4))) { const k = nearest(m.x, m.z, m.y, 1, k => inner[k] && k < N && !busy.has(k) && !busy.has(k + 1) && !busy.has(k - 1)); if (k >= 0 && Math.hypot(cx(k) - m.x, cz(k) - m.z) < 9) { busy.add(k); m.k = k; m.x = m.hx = cx(k); m.z = m.hz = cz(k); m.y = yAt(k, m.x, m.z); } }
      // and nobody stays on a drawbridge that goes up
      if (nav.doors.some(d => d.lift)) for (const m of [...A.men.filter(m => !m.dead && !m.e), ...A.eng.list]) if (m.k >= N && nav.lifted[nav.shut[m.k - N]]) { const own = m.s !== s, k = nearest(m.x, m.z, m.y, 1, k => !(k >= N && nav.shut[k - N]) && (own ? inner[k] : !inner[k]) && !busy.has(k)); if (k >= 0) { busy.add(k); m.k = k; m.x = m.hx = cx(k); m.z = m.hz = cz(k); m.y = yAt(k, m.x, m.z); } }
      for (const r of [16, 13, 10, 7, 4]) { ring = []; for (let k = 0; k < N; k++) if (away[k] >= r && away[k] < r + 4 && !inner[k] && nav.pace[k] > .55 && !grid.wat[cellAt(cx(k), cz(k))]) ring.push(k); if (ring.length > start[s] * 2.2 + 40) break; }
    }
    stairways(); outer.mapped(); keep.mapped(); const l = ring.filter(k => nav.pace[k] > 0); taken.clear(); for (const k of l) taken.add(nav.comp[k]); H[s] = l.length ? field(l) : null; H[1 - s] = null;
  }

  // ---------- plans, one per picture at most ----------
  const root = o => { while (o.on && w.STACK[o.t] && w.get(o.on)) o = w.get(o.on); return o; }, topSize = o => { let c = o; while (c && !SIZE[c.c || c.t]) c = w.get(c.on); return c ? SIZE[c.c || c.t] : w.BOX[o.t] ? [w.BOX[o.t][0], w.BOX[o.t][2]] : [2, 2]; };
  /* Open squares right next to a tower, on the ground or on a wall walk: from there you can go in and up. Towers in a castle
     wall have their door on the inside. who: the side of the man who asks. */
  function doorsteps(p, who) {
    const o = root(p), [a, b] = topSize(p), t = o.r * w.TURN, c = Math.cos(t), s = Math.sin(t), y0 = w.footY(o), y1 = w.footY(p), r = Math.hypot(a, b) + 1.6; let out = []; for (let j = Math.max(1, Math.floor((o.z - r + HZ) * 2)); j < Math.min(D - 1, (o.z + r + HZ) * 2); j++) for (let i = Math.max(1, Math.floor((o.x - r + HX) * 2)); i < Math.min(W - 1, (o.x + r + HX) * 2); i++) {
      const g = j * W + i, dx = cx(g) - o.x, dz = cz(g) - o.z, e = o.t === 'round' || o.c === 'round' ? Math.hypot(dx, dz) - a : Math.max(Math.abs(dx * c - dz * s) - a, Math.abs(dx * s + dz * c) - b); if (e > 1.15) continue; for (const k of [g, g + N]) if (nav.pace[k] > 0 && !(k >= N && nav.shut[g]) && nav.y[k] > y0 - 1.2 && nav.y[k] < y1 + .6) out.push(k);
    }
    if (HOUSES[p.t] && out.length) { // a house has one door
      const [X, Z] = HOUSES[p.t], x = o.x + X * c + Z * s, z = o.z - X * s + Z * c, far = k => Math.hypot(cx(k) - x, cz(k) - z), l = out.filter(k => far(k) < 1.5); return l.length ? l : [out.reduce((a, b) => far(b) < far(a) ? b : a)];
    }
    if (o.t === 'keep') { const [X, Z] = KEEPDOOR, x = o.x + X * c + Z * s, z = o.z - X * s + Z * c, l = out.filter(k => k < N && (!yard || inner[k]) && Math.hypot(cx(k) - x, cz(k) - z) < 1.5); if (l.length) out = [...l, ...out.filter(k => k >= N && nav.kind[k - N] === WALK)]; }   // so has a keep, but there are also ways from the wall walks
    if (!yard) return out; let safe = out.filter(k => inner[k] || (k >= N && nav.kind[k - N] === WALK)); { const down = k => k < N || nav.kind[k - N] !== WALK, n = safe.reduce((a, k) => down(k) && deep[k] < 255 ? Math.max(a, deep[k]) : a, 0); safe = safe.filter(k => !down(k) || deep[k] >= n); } /* the door is on the side of the innermost court */ return safe.length && (who === war.holder || !safe.every(high)) ? safe : out; // a tower outside, on a high bridge: only its own men know no other way out
  }
  const high = k => k >= N && nav.high[k - N] > 0, outlying = p => { const l = doorsteps(p); return yard && l.some(high) && !l.some(k => inner[k] && k < N) && l.every(k => k < N || high(k)); };
  function plan(s) {
    const t0 = performance.now(), foes = live[1 - s], att = attacks(s), goals = [], first = [], seen = new Set(), at = q => q.hop ? q.hop.to : q.k, lag = fort && att ? LAG : 0; towers[s] = new Map(); let list = foes;
    if (lag) { const own = fort.on ? doorsteps(w.get(fort.on)) : fort.k >= 0 ? [fort.k] : []; for (const k of own) { if (fort.on) towers[s].set(k, [fort.on]); seen.add(k); goals.push(k); first.push(0); } }
    if (att) { const l = foes.filter(q => !q.out && !q.lurk /* nobody sees them */); if (l.length) list = l; } // a party outside is chased by whoever is near, not by everybody
    if (!att) { const q = foes.filter(q => { const k = at(q); return k >= 0 && !q.up && (inner[k] || (k >= N && nav.kind[k - N] === WALK) || (fort && Math.hypot(q.x - fort.x, q.z - fort.z) < 12)); }); pressed = nav.doors.some(d => w.get(d.id)?.dr > 0); if (q.length && !breach) { since = war.t; book.inside(q); } breach = q.length; if (breach) list = q; }
    for (const q of list) { const k = at(q); if (k >= 0 && !q.up && !q.on && nav.pace[k] > 0 && !seen.has(k)) { seen.add(k); goals.push(k); first.push(lag); } }
    let tops = att ? [...new Set(foes.filter(q => q.on && !outer.is(q.on)).map(q => q.on))] : []; { const l = tops.filter(id => !full(id, s)); if (goals.length || l.length) tops = l; } /* nobody queues at the door of a tower that is full of his own */ for (const id of tops) { const p = w.get(id); if (p) for (const k of doorsteps(p)) { const l = towers[s].get(k); l ? l.push(id) : towers[s].set(k, [id]); if (!seen.has(k)) { seen.add(k); goals.push(k); first.push(UPSTAIRS + lag); } } }
    aim[s] = att && goals.length ? { goals, first } : null; if (!goals.length) { F[s] = C[s] = null; way[s] = false; return; } const J = jams[s]; for (let k = 0; k < 2 * N; k++) if (J[k]) J[k] = J[k] < .02 ? 0 : J[k] * .88; for (const m of live[s]) if (m.k >= 0 && !m.e) J[m.k] += m.v < .5 ? .17 : .036;
    /* While ladders stand, this map is the way up them; who goes round through a broken gate instead is decided in share(). */
    const toll = att && gaps.length > 0 && up1(s); if (toll) for (const k of gaps) J[k] += 50; F[s] = field(goals, att ? 1e9 : 80, J, { door: att ? SHUT : 0, side: s, first, need: [...live[s].map(m => m.k), ...A.eng.list.map(e => e.s === s ? e.k : -1)] }); if (toll) for (const k of gaps) J[k] -= 50; let c = 0, n = 0, near = 0, shut = 0, up = 0; const crews = live[s].every(m => m.e); for (const m of live[s]) if (m.k >= 0 && !m.hop) { if (m.claws && C[s] && C[s].dist[m.k] < SHUT) { up++; near++; continue; } const d = (m.low ? B[s] : F[s])?.dist[m.k] ?? Infinity; if (d < Infinity && MEN[m.t].door && !m.low) shut++; if (d < (MEN[m.t].door ? Infinity : SHUT)) near++; if (!m.e || crews) { n++; if (d < SHUT) c++; } } way[s] = n ? c > 0 && c > n * .15 : up > 0; gated[s] = shut > n * .15; if (att) share(s, goals, first);
    if (att && !near && war.t > 1 && live[s].some(m => m.k >= 0 || m.hop) && !A.eng.busy(s) && !digs.busy(s) && !A.eng.list.some(e => e.s === s && (e.kind === 2 || e.kind === 3) && e.crew.length && (e.aim || e.st === 'load'))) { if (shutOut < 0) { shutOut = war.t; if (war.holder < 0) tell(`${A.SIDES[s]} has no way across. Add a bridge.`); } } else if (att) shutOut = -1; war.stats.plan = performance.now() - t0;
  }
  /* Ladder or gate? A ladder takes one man every half second, so a man far back in the line goes for the gate if that is quicker: one that is
     broken, or one that will be by the time he could climb (m.round). He sticks to what he chose for a while. Some are picked at the start to go
     for the gate and nothing else (m.party). TURN_COST: how far he could have walked in the time one man needs. */
  const TURN_COST = .75, one = () => SHUT * (nav.doors.some(d => d.lift) ? 4.9 : 3.9) /* one shut gate on the way at most, and its drawbridge: a gate is two or three squares deep, and each costs SHUT */, up1 = s => [...nav.hops.values()].some(l => l.some(h => h.e && h.s === s)), work = new Map() /* gate -> { dr, t, rate }: how fast it is being broken */, mineShut = s => nav.doors.filter(d => { const o = w.get(d.id); return o && !o.br && war.holder === 1 - s; });
  /* How long until a gate gives, in steps a man walks in that time. */
  function gives(s) {
    let best = Infinity; const big = live[s].filter(breaker).length, left = new Map(), l = mineShut(s); for (const d of l) { const o = w.get(d.id), was = o.dr || 0; let q = work.get(d.id); if (!q) work.set(d.id, q = { dr: was, t: war.t, rate: 0 }); else if (war.t - q.t > 3) { const r = (was - q.dr) / (war.t - q.t); q.rate = q.rate ? (q.rate + r) / 2 : r; q.dr = was; q.t = war.t; } left.set(d.id, (full2(o) - was) / Math.max(q.rate, 1 / LENGTH.gate[war.length] * GATES.guess + 26 * big)); }
    for (const d of l) if (!d.lift || l.length === 1) best = Math.min(best, left.get(d.id) + (left.get(nav.doors[d.bridge - 1]?.id) || 0)); return best * 1.7;
  }
  function share(s, goals, first) {
    O[s] = null; const line = new Map(), any = up1(s), ladder = k => { const x = F[s].next[k], h = x >= 0 && nav.hops.get(k)?.find(p => p.s === s && p.to === x); return h && h.e ? h : null; }, foot = live[s].filter(m => m.k >= 0 && !m.e && !m.ord && !m.low && !m.claws && !m.job && !m.hop && !m.up && !m.band), pick = !picked[s] && war.t > .5 && mineShut(s).length > 0;
    const crowd = []; if (any) for (const m of foot) { if (F[s].dist[m.k] >= SHUT) { m.lad = null; continue; } let hit = null; for (let k = m.k, i = 0; k >= 0 && i < 240; i++, k = F[s].next[k]) { const h = ladder(k); if (!h) continue; hit = h; if (h.e.ups.includes(h)) crowd.push([F[s].dist[m.k] - F[s].dist[k], m]); else (line.get(h) || line.set(h, []).get(h)).push([F[s].dist[m.k] - F[s].dist[k], m]); break; } if (!hit || !hit.e.ups.includes(hit)) m.lad = null; }
    if (!line.size && !crowd.length && !pick && !foot.some(m => m.round)) return; O[s] = field(goals, 1e9, jams[s], { first, side: s, foot: 1, door: SHUT, need: foot.map(m => m.k) }); if (pick) choose(s, foot);
    const late = gives(s), by = m => { const d = O[s].dist[m.k]; return d < SHUT ? d : d < one() && MEN[m.t].door && !shooter(m) ? Math.max(d % SHUT, late + 4) : Infinity; };
    const ups = rungs(s).filter(r => F[s].dist[r.h.to] < SHUT && F[s].next[r.h.to] !== r.h.from); for (const r of ups) { r.n = 0; r.top = F[s].dist[r.h.to] + r.h.back; } crowd.sort((a, b) => a[0] - b[0]);
    for (const [, m] of crowd) {
      const on = by(m), held = war.t - m.mind < GATES.stick; if (m.party && on < Infinity && O[s].dist[m.k] >= SHUT) { m.round = true; continue; } if (on === Infinity) m.round = false; else if (m.round && held) continue;
      let best = null, bc = Infinity; for (const r of ups) { const d = r.f.dist[m.k]; if (!(d < Infinity)) continue; const c = Math.max(d, r.n * TURN_COST) + r.top - (m.lad === r ? held ? 1e6 : 8 : 0); if (c < bc) { bc = c; best = r; } }
      const go = on - (m.round ? 12 : -4) < bc; if (go !== m.round || (!go && best !== m.lad)) m.mind = war.t; m.round = go; m.lad = go ? null : best; if (!go && best) best.n++;
    }
    for (const l of line.values()) { l.sort((a, b) => a[0] - b[0]); let n = 0; for (const [d, m] of l) { const on = O[s].dist[m.k], wait = F[s].dist[m.k] + Math.max(0, n * TURN_COST - d); m.round = on < SHUT && on + (m.round ? -6 : 2) < wait; if (!m.round) n++; } }
  }
  /* The ladders a side has up (a siege tower counts as two), each with its own way to the foot of it. */
  const made = [[], []], madeFor = [null, null]; function rungs(s) { const l = A.eng.list.flatMap(e => e.s === s && e.st === 'up' && e.hops ? e.ups : []); if (madeFor[s] !== nav.doors || l.length !== made[s].length || l.some((h, i) => made[s][i].h !== h)) { madeFor[s] = nav.doors; made[s] = l.map(h => ({ e: h.e, h, f: field(h.from), n: 0, top: 0 })); } return made[s]; }
  /* To the ladder he picked, and up. False if that is no longer a way. */
  function queue(m, dt, i) { const r = m.lad; if (r.e.st !== 'up' || !made[m.s].includes(r) || !(r.f.dist[m.k] < Infinity)) { m.lad = null; return false; } if (m.k !== r.h.from) { follow(m, r.f, dt, i); return true; } if (A.eng.open(r.h)) { m.f = m.lad = null; A.eng.mount(m, r.h); } else stand(m, r.h.face, dt); return true; }
  /* The gate party: those for whom the gate is close and the ladders are far, first of all the ones who hit it hard. */
  function choose(s, foot) {
    const l = foot.filter(m => MEN[m.t].door && !shooter(m) && !MEN[m.t].aid && !MEN[m.t].boom && O[s].dist[m.k] < one()); if (!l.length) return; picked[s] = true; if (l.length < GATES.least) return; const up = A.eng.list.filter(e => e.s === s && (e.kind === 0 || e.kind === 7) && !e.dead), strong = live[s].some(breaker) || A.eng.list.some(e => e.s === s && e.kind === 1 && e.crew.length);
    const v = new Map(l.map(m => [m, O[s].dist[m.k] % SHUT - (up.length ? Math.min(...up.map(e => Math.hypot(e.x - m.x, e.z - m.z))) : 0) - MEN[m.t].door * 1.2])); l.sort((a, b) => v.get(a) - v.get(b)); for (const m of l.slice(0, Math.round(l.length * GATES.party[strong ? 1 : 0]))) { m.party = 1; m.round = true; }
  }
  /* Trolls, chariots and wolves stay on the ground. If only men on walls and towers are left they go and stand below them, breaking the gate on the way. */
  const dueBig = [0, 0], dueBreak = [0, 0], low = k => k >= 0 && (k < N || nav.kind[k - N] <= GATE);
  function planBig(s) {
    const mine = live[s].filter(m => m.low && m.k >= 0), goals = [], first = [], seen = new Set(), goal = (k, v = fort && attacks(s) ? LAG : 0) => { if (low(k) && nav.pace[k] > 0 && !seen.has(k)) { seen.add(k); goals.push(k); first.push(v); } }; B[s] = null; if (!mine.length) return;
    const l = live[1 - s], here = attacks(s) ? l.filter(q => !q.out && !q.lurk) : l; for (const q of here.length ? here : l) if (!q.up && !q.on && !q.hop) goal(q.k);
    if (fort && attacks(s) && !fort.on) goal(fort.k, 0);
    if (!goals.length && attacks(s)) for (const k of keep.goals()) goal(k);
    if (!goals.length && attacks(s)) for (const q of l) for (let i = 0; i < 8; i++) { const r = q.on ? 3.4 : 1.7, x = q.x + Math.sin(i * .7854) * r, z = q.z + Math.cos(i * .7854) * r; if (inside(x, z)) { const k = sq(x, z); if (inner[k]) goal(k); } }
    if (goals.length) B[s] = field(goals, attacks(s) ? 1e9 : 80, A.eng.byHand(), { door: attacks(s) ? SHUT : 0, low: 1, first, need: mine.map(m => m.k) });
  }
  /* Trolls and giants who attack go straight for the gate. They turn aside only for enemies outside the walls, or at a low window, who are much closer than that. */
  function planBreak(s) {
    K[s] = null; const mine = live[s].filter(m => breaker(m) && m.k >= 0); if (!mine.length || !attacks(s)) return; const at = new Map(), lag = fort ? LAG : 0, goal = (k, v) => { if (low(k) && nav.pace[k] > 0 && !(at.get(k) <= v)) at.set(k, v); }, l = live[1 - s]; let inn = false;
    for (const q of l) { if (q.up || q.hop || q.out || q.lurk) continue; if (!q.on) { const i = q.k >= 0 && inner[q.k]; if (i && low(q.k)) inn = true; goal(q.k, i || war.holder < 0 ? lag : GATES.aside[0] + lag); } else if (q.post) { const k = under(q.x + Math.sin(q.post.a) * 1.5, q.z + Math.cos(q.post.a) * 1.5, q.y); if (k >= 0 && q.y - nav.y[k] < 1.5) goal(k, GATES.aside[HOUSES[w.get(q.on)?.t] ? 1 : 2] + lag); } }
    if (fort && !fort.on) { goal(fort.k, 0); inn = true; }
    if (!inn) for (const k of keep.goals()) { goal(k, lag); inn = true; }
    if (!inn) for (const q of l) for (let i = 0; i < 8; i++) { const r = q.on ? 3.4 : 1.7, x = q.x + Math.sin(i * .7854) * r, z = q.z + Math.cos(i * .7854) * r; if (inside(x, z)) { const k = sq(x, z); if (inner[k]) goal(k, lag); } }
    if (at.size) K[s] = field([...at.keys()], 1e9, A.eng.wide(true), { door: 20, low: 1, first: [...at.values()], need: mine.map(m => m.k) });
  }
  /* He does not run into the yard alone: for a moment he waits in the gateway until some of his own are there. */
  const alone = m => { let n = 0; for (const q of live[m.s]) if (q !== m && Math.abs(q.x - m.x) < 7 && Math.abs(q.z - m.z) < 7 && ++n > 4) return false; return true; };
  /* The same way in, but straight up the walls as well. */
  let dueClaw = 0; function planClaws(s) { if (!aim[s] || !digs.climbs) { C[s] = null; return; } digs.weigh(); jam.fill(0); for (const m of live[s]) if (m.k >= 0 && !m.e) jam[m.k] += m.v < .5 ? 1.4 : .3; C[s] = field(aim[s].goals, 1e9, jam, { door: SHUT, side: s, first: aim[s].first, claws: 1, need: live[s].filter(m => m.claws).map(m => m.k) }); }
  function think(now) { if (rides.think(now) || orders.think(now) || siege.think(now) || digs.think(now) || masons.think(now) || outer.think(now) || now - lastPlan < 380 || ranks.think(now) || guards.think(now)) return; if (war.holder >= 0 && now >= dueClaw && aim[1 - war.holder] && live[1 - war.holder].some(m => m.claws)) { lastPlan = now - 200; dueClaw = now + 900; planClaws(1 - war.holder); return; } for (let s = 0; s < 2; s++) if (now >= dueBig[s] && live[s].some(m => m.low)) { lastPlan = now - 200; dueBig[s] = now + 1100; planBig(s); return; } for (let s = 0; s < 2; s++) if (now >= dueBreak[s] && attacks(s) && live[s].some(breaker)) { lastPlan = now - 200; dueBreak[s] = now + 1100; planBreak(s); return; } for (let i = 0; i < 2; i++) { const s = turnOf++ % 2; if (now >= due[s]) { lastPlan = now; due[s] = now + 850; plan(s); return; } } }
  function edge() { if (!E) { const l = []; for (let k = 0; k < N; k++) { const i = k % W, j = k / W | 0; if ((i < 4 || j < 4 || i > W - 5 || j > D - 5) && nav.pace[k] > 0) l.push(k); } E = l.length ? field(l) : { dist: new Float32Array(2 * N).fill(Infinity), next: new Int32Array(2 * N).fill(-1) }; } return E; }

  // ---------- hitting and falling ----------
  /* full: a fall, or a blow of the man you play: that counts in full, however long battles last. why: of what (CAUSE in report.js), who: the man or the engine that did it. */
  function harm(m, dmg, dx = 0, dz = 0, full, why, who) { if (!full && m !== eyes.me) dmg /= war.tough; if (m.rush > war.t) dmg *= TOWER.rush[1]; if (m.dead) return; if (m === eyes.me) { dmg = eyes.took(m, dmg, dx, dz); m.sore = war.t; } if (m.own) dmg *= OWN.take; dmg *= heroes.take(m); m.hp = (m.hp ?? MEN[m.t].hp) - dmg; war.last = war.t; if (m.hp <= 0) die(m, dx, dz, why, who); }
  function die(m, dx, dz, why, who) {
    A.eng.lose(m); m.dead = 1; war.lost[m.s]++; book.fell(m, why, who); if (m.own) eyes.own.fell(m); A.gone(m); heroes.fell(m); if (digs.fell(m, hot) || m.up || m.deep) return; if (m.post) { dx = Math.sin(m.post.a) * 4; dz = Math.cos(m.post.a) * 4; } /* out of the window */ const l = Math.hypot(dx, dz), a = l > .01 ? Math.atan2(dx, dz) : R(0, 6.28);
    fallen.push({ s: m.s, t: m.t, x: m.x, y: m.y, z: m.z, a: m.a, d: a, v: 0, u: 0, life: 0, spin: R(1.35, 1.6), push: Math.min(1.6, l > 3 ? 1.6 : R(.2, .7)) }); if (fallen.length > 450) fallen.shift();
  }
  function landed(m, d) { if (d > 1.7) harm(m, (d - 1.4) * 36, 0, 0, true, 'fall'); }
  /* Something heavy, hot or sharp-edged landed here: x y z, how far it reaches, how bad it is. */
  let hot = false;
  function hit(x, y, z, r, dmg, by, why = 'stone') {
    let n = 0, met = 0; hot = true; const yours = !!by?.hand && by.hand === eyes.me; if (yours) r = ARMS.stone.r; for (const m of A.men) { if (m.dead || hid(m)) continue; const dx = m.x - x, dz = m.z - z, d = Math.max(0, Math.hypot(dx, dz) - m.big); if (d > r + .25 || Math.abs(m.y + .4 - y) > Math.min(r, 2.2) + .5 + m.big) continue; harm(m, dmg * (1.15 - .6 * d / (r + .25)), dx / (d || 1) * 4, dz / (d || 1) * 4, yours, why, by); if (by && m.s === by.s) continue; met++; if (m.dead) { n++; if (yours) eyes.did('down', m, 'weapon'); } } hot = false; if (yours) eyes.arms.landed(by, met, n); A.eng.hit(x, y, z, r, dmg); if (n) A.wake(); return n;
  }
  /* A gush of hot oil from the castle at height `top`: only its enemies, and a ram's roof keeps most of it off the men under it. */
  function scald(s, x, y, z, top, by) { hot = true; const yours = !!by?.hand && by.hand === eyes.me; let n = 0, k = 0; for (const m of [...live[1 - s]]) { if (m.dead || m.up || m.deep || m.on || m.y > top - 1) continue; const dx = m.x - x, dz = m.z - z, d = Math.max(0, Math.hypot(dx, dz) - m.big); if (d < OIL.r && Math.abs(m.y - y) < 2.5) harm(m, R(...OIL.hurt) * (1 - .5 * d / OIL.r) * (m.e?.kind === 1 ? 1 - RAMS.roof : m.e?.kind === 7 ? 1 - TOWER.cover : 1) * (yours ? ARMS.oil : 1), dx, dz, yours, 'oil', by), n++, m.dead && (k++, yours && eyes.did('down', m, 'weapon')); } hot = false; if (yours) eyes.arms.landed(by, n, k); war.last = war.t; A.wake(); }
  /* A siege tower's gangway falls on the wall, and on who stands there. The others step back. */
  function slam(s, x, y, z) { for (const m of [...live[1 - s]]) { if (m.dead || m.up || m.on || Math.abs(m.y - y) > 1) continue; const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz) || .01; if (d < TOWER.slam[2]) harm(m, R(TOWER.slam[0], TOWER.slam[1]), dx / d * 2, dz / d * 2, false, 'tower'); else if (d < 2) { A.shift(m, dx / d * .4, dz / d * .4); m.cool = Math.max(m.cool, 1); } } A.wake(); }
  /* A troll's club: everybody in front of him, shield or not. Who lives through it is knocked back, who does not goes flying. */
  function sweep(m, q) {
    const own = MEN[m.t], a = Math.atan2(q.x - m.x, q.z - m.z), l = []; for (const o of live[1 - m.s]) { const dx = o.x - m.x, dz = o.z - m.z, d = Math.hypot(dx, dz) || .01; if (d > own.reach + .35 + o.big || o.dead || o.up || (o.on && !o.post) || o.hop || Math.abs(o.y - m.y) > 1.5 || (dx * Math.sin(a) + dz * Math.cos(a)) / d < .35) continue; l.push([o === q ? -1 : d, o, dx / d, dz / d]); }
    l.sort((p, o) => p[0] - o[0]); for (const [, o, dx, dz] of l.slice(0, own.sweep)) { const n = fallen.length; harm(o, R(...own.hurt) * lead.fury(m) * (1 - MEN[o.t].arm[0] * .5), dx * 4, dz * 4, false, 'hand', m); if (o.dead) { const f = fallen[fallen.length - 1]; if (f && (fallen.length > n || n > 440)) { f.y += .08; f.v = -R(3, 5.5); } } else { const k = 1.1 / o.push; for (let i = 0; i < 4; i++) A.shift(o, dx * k * .25, dz * k * .25); o.cool = Math.max(o.cool, R(.5, 1)); } }
    w.fx().dust(m.x + Math.sin(a) * 1.5, m.y, m.z + Math.cos(a) * 1.5, .7, 3);
  }
  /* now: he has already lifted his weapon at the man you play, and this is the blow. */
  function strike(m, q, dx, dz, now) { const own = MEN[m.t], his = MEN[q.t]; if (q === eyes.me && !now && eyes.warned(m, q)) return; m.cool = R(...own.cool) * heroes.cool(m); m.lunge = 1; war.last = war.t; if (own.sweep) return sweep(m, q); if (q.post && Math.random() < .3) return; const face = Math.sin(q.a) * dx + Math.cos(q.a) * dz; if (his.block && !now && !q.hop && face < -.3 && Math.random() < his.block) return; harm(q, R(...own.hurt) * lead.fury(m) * (own.pike && (q.big || his.charge) ? own.pike : 1) * (1 - his.arm[0]), dx, dz, false, 'hand', m); }
  function door(id, dmg, x, z, a, full) {
    const o = w.get(id); if (!o || o.br || !o.sh) return; const hp = full2(o), was = o.dr || 0; o.dr = was + dmg * masons.brace(id) / (full ? 1 : LENGTH.gate[war.length]); war.last = war.t; if (o.lift) return pull(o, hp, was); if (dmg > 20 || Math.random() < .3) w.fx().burst(x, nav.doors.find(d => d.id === id).y + R(.5, 1.4), z, [.3, .3, .2, a], 'wood', dmg > 20 ? 5 : 1, [-Math.sin(a), -Math.cos(a)], .7);
    if (o.dr >= hp) { o.br = 1; w.fx().burst(x, w.footY(o) + 1.2, z, [.9, 1, .2, a], 'wood', 26, [Math.sin(a), Math.cos(a)], 1.2); w.jolt(.09); w.redraw(); tell(o.t === 'postern' ? 'The back door is broken!' : 'The gate is broken!'); } else if (was < hp / 2 && o.dr >= hp / 2) { w.redraw(false); tell(o.t === 'postern' ? 'The back door is splintering.' : 'The gate is splintering.'); }
  }

  /* Men with hooks and ropes pull at a drawbridge that is up, until its chains break. From then on it stays down. */
  const ropes = []; function pull(o, hp, was) {
    const d = nav.doors.find(d => d.id === o.id), s = 1 - war.holder; if (Math.random() < .25) w.fx().burst(d.x, d.y + d.tall * R(.6, .95), d.z, [.2, .2, .9, Math.atan2(d.nx, d.nz)], 'wood', 2, [d.nx * .6, d.nz * .6], .5);
    if (o.dr >= hp) return fell(o); if (!was) tell(`${A.SIDES[s]} throws hooks at the drawbridge to pull it down.`); else if (was < hp / 2 && o.dr >= hp / 2) tell('The chains of the drawbridge are giving way.');
  }
  function fell(o) { if (!war.on || o.br) return; o.br = 1; w.jolt(.06); w.redraw(); siege.down(1 - war.holder); tell('The drawbridge is down!'); }

  // ---------- arrows ----------
  const reload = m => R(...MEN[m.t].shot.cool) * heroes.load(m);
  const boxed = q => !!q.hop?.cover && q.hd > q.hop.cover[0] && q.hd < q.hop.cover[1] /* inside a siege tower */, hid = q => q.up || q.deep || q.air || boxed(q), facing = (p, dx, dz) => (Math.sin(p.a) * dx + Math.cos(p.a) * dz) / (Math.hypot(dx, dz) || 1);   // facing: 1 straight before a window, 0 beside it
  const span = m => m.wide || (m.on && !m.post ? (p => p ? Math.max(...topSize(p)) + .5 : .9)(w.get(m.on)) : .9);
  function clear(m, q, T) {
    if (m.post && facing(m.post, q.x - m.x, q.z - m.z) < .3) return false; if (q.post && facing(q.post, m.x - q.x, m.z - q.z) < .15) return false;
    const y0 = m.y + .7, y1 = q.y + chest(q), dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz), vy = (y1 - y0 + .5 * G * T * T) / T, a = span(m), b = span(q), n = Math.ceil(d / .45); for (let i = 1; i < n; i++) { const u = i / n; if (u * d < a || (1 - u) * d < b) continue; const x = m.x + dx * u, z = m.z + dz * u; if (!inside(x, z)) return false; const t = u * T; if (y0 + vy * t - .5 * G * t * t < nav.tall[sq(x, z)] + .08) return false; } return true;
  }
  const farOf = (m, q) => MEN[m.t].shot.range + Math.max(-4, Math.min(7, (m.y - q.y) * .9));
  /* A wizard looks for a crowd with none of his own men in it. */
  function pickFire(m, list) {
    const foes = list || live[1 - m.s], c = []; for (let i = 0, n = Math.min(foes.length, 20), o = Math.random() * foes.length | 0; i < n; i++) { const q = foes[(o + i * (1 + (foes.length / 20 | 0))) % foes.length]; if (q.dead || q.lurk || hid(q)) continue; const d = Math.hypot(q.x - m.x, q.z - m.z); if (d > farOf(m, q) || d < 3) continue; let v = R(0, .5) + (q.e ? 2 : 0) + (q.big ? 1.5 : 0); const near = (p, r) => Math.abs(p.x - q.x) < r && Math.abs(p.z - q.z) < r && Math.abs(p.y - q.y) < 1.5; for (const p of live[1 - m.s]) if (near(p, SPELL.r)) v++; for (const p of live[m.s]) if (near(p, SPELL.r + .7)) v -= 4; if (v > 0) c.push([v, q, d]); }
    c.sort((a, b) => b[0] - a[0]); for (const [, q, d] of c.slice(0, 4)) { const T = Math.min(2.7, Math.max(1.1, d / 13)); if (clear(m, q, T)) return { q, T }; } return null;
  }
  function pickShot(m, list) {
    if (MEN[m.t].shot.fire) return pickFire(m, list); if (!list && eyes.bow.hunted) { const q = eyes.bow.prey(m), d = q ? Math.hypot(q.x - m.x, q.z - m.z) : 0; if (q && d > 1 && d < farOf(m, q) + ARCHER.notice.far) for (const T of [Math.max(.3, d / MEN[m.t].shot.fast), Math.max(.8, d / MEN[m.t].shot.slow), Math.max(1.5, d / MEN[m.t].shot.slow * 1.4)]) if (clear(m, q, T)) return { q, T }; } if (dared(m, POWERS.dare.far)) list = [m.darer]; const g = MEN[m.t].shot, hot = g.burn && !list; if (hot && Math.random() < FLAME.share) { const t = flames.pick(m); if (t) return t; } const foes = list || live[1 - m.s], c = []; for (let i = 0, n = Math.min(foes.length, 26), o = Math.random() * foes.length | 0; i < n; i++) { const q = foes[(o + i * (1 + (foes.length / 26 | 0))) % foes.length]; if (q.dead || q.lurk || hid(q)) continue; const d = Math.hypot(q.x - m.x, q.z - m.z); if (d > farOf(m, q) || d < 1) continue; c.push([d + R(0, 5) - (q.hop ? 5 : 0) - (q.e ? 3 : 0) - (q.big ? 4 : 0) + (druids.hidden(q) ? 7 : 0) + woods.cover(q) * 7 + (cover.veiled(q, m) ? 5 : 0) + rampart.shelter(q, q.x - m.x, q.z - m.z) * 5 + (q === eyes.me && eyes.bow.hidden(q) ? 12 : 0), q, d]); }
    c.sort((a, b) => a[0] - b[0]); for (const [, q, d] of c.slice(0, 3)) for (const T of [Math.max(.3, d / g.fast), Math.max(.8, d / g.slow)]) if (clear(m, q, T)) return { q, T }; return hot ? flames.pick(m) : null;
  }
  function loose(m, { q, T }) {
    m.shotAt = war.t;
    const g = MEN[m.t].shot, e = (g.off[0] + Math.hypot(q.x - m.x, q.z - m.z) * g.off[1]) * (druids.hidden(q) ? DRUID.wide : 1) * heroes.aim(m), l = q.go ? Math.min(1, q.v * T * .9) : 0, X = q.x + Math.sin(q.a) * l + R(-e, e), Z = q.z + Math.cos(q.a) * l + R(-e, e), y = m.y + .7, Y = q.y + (q.big ? chest(q) : .45); if (g.fire) { m.lunge = 1; war.last = war.t; return w.throw({ x: m.x + Math.sin(m.a) * .3, y: m.y + 1.5, z: m.z + Math.cos(m.a) * .3 }, { x: X, y: q.y + .25, z: Z }, true, true, SPELL.wall, 1, m.s, m); } if (q === eyes.me) eyes.bow.alarm(m, T); arrows.push({ by: m, for: q === eyes.me, y0: y, burn: g.burn, thing: q.src && q, blunt: g.blunt, size: g.size, x: m.x, y, z: m.z, vx: (X - m.x) / T, vy: (Y - y + .5 * G * T * T) / T, vz: (Z - m.z) / T, t: 0, T, s: m.s, Y: q.y, hurt: g.hurt, bolt: g.pierce, k: heroes.hit(m) }); m.lunge = -.6;
  }
  /* One arrow of an elf queen's rain: high up, and down on X Y Z after T seconds. */
  const volley = (m, X, Y, Z, T, hurt) => arrows.push({ by: m, x: m.x, y: m.y + 1.1, z: m.z, vx: (X - m.x) / T, vy: (Y - m.y - 1.1 + .5 * G * T * T) / T, vz: (Z - m.z) / T, t: 0, T, s: m.s, Y, hurt, k: heroes.hit(m) });
  /* What a scorpion shoots at: crews of siege engines, knights, and wherever several men stand in one line. */
  function pickBolt(e) {
    const foes = A.eng.chosen(e, SCORPION.range + 4) || live[1 - e.s], c = [], me = { x: e.x, y: e.y + .4, z: e.z, on: e.on }; for (let i = 0; i < 24 && foes.length; i++) {
      const q = foes[Math.random() * foes.length | 0]; if (q.dead || q.lurk || hid(q)) continue; const dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz); if (d < 2 || d > SCORPION.range + Math.max(-5, Math.min(8, (e.y - q.y) * .9))) continue;
      let v = (q.e ? 2.5 : 0) + (MEN[q.t].hero ? 3 : 0) + (q.t === 3 || q.t === 7 ? 1.5 : 0) + (q.big ? 5 : 0) - d * .05; for (const o of foes) { const x = o.x - e.x, z = o.z - e.z, a = (x * dx + z * dz) / d, s = Math.abs(x * dz - z * dx) / d; if (s < .4 && a > d - 3 && a < d + 4 && Math.abs(o.y - q.y) < 1) v++; } c.push([v, q, d]);
    }
    c.sort((a, b) => b[0] - a[0]); for (const [, q, d] of c.slice(0, 4)) for (const T of [Math.max(.15, d / SCORPION.fast), Math.max(.4, d / SCORPION.slow)]) if (clear(me, q, T)) return { q, T }; return null;
  }
  function shootBolt(e, { q, T }) {
    const x0 = e.x + Math.sin(e.b) * .5, z0 = e.z + Math.cos(e.b) * .5, y0 = e.y + 1.1, l = q.go ? Math.min(1.2, q.v * T) : 0, d = Math.hypot(q.x - x0, q.z - z0), r = (.06 + d * .016) * (druids.hidden(q) ? DRUID.wide * 1.5 : 1), X = q.x + Math.sin(q.a) * l + R(-r, r), Z = q.z + Math.cos(q.a) * l + R(-r, r), Y = q.y + chest(q);
    arrows.push({ big: 1, by: e, hits: [], x: x0, y: y0, z: z0, vx: (X - x0) / T, vy: (Y - y0 + .5 * G * T * T) / T, vz: (Z - z0) / T, t: 0, T, s: e.s, Y: q.y, aimed: q === eyes.me && eyes.bow.alarm(e, T), far: 0, d, from: span({ on: e.on }), to: span(q) });
  }
  /* A scorpion's bolt: straight through whoever is in the way, until it meets the ground or a wall. */
  function heavy(a, dt) {
    const x0 = a.x, z0 = a.z, sx = a.vx * dt, sz = a.vz * dt, l = Math.hypot(sx, sz) || 1e-4; a.t += dt; a.x += sx; a.z += sz; a.y += a.vy * dt - .5 * G * dt * dt; a.vy -= G * dt; a.far += l;
    for (const q of live[1 - a.s]) { const dx = q.x - x0, dz = q.z - z0; if (Math.abs(dx) > l + .4 || Math.abs(dz) > l + .4 || q.dead || hid(q) || (q === eyes.me && eyes.bow.hidden(q)) || a.hits.includes(q) || Math.abs(q.y + chest(q) - a.y) > (q.big ? 1.5 : .7)) continue; const u = (dx * sx + dz * sz) / l; if (u < -.1 || u > l + .1 || Math.abs(dx * sz - dz * sx) / l > .36 + q.big) continue; a.hits.push(q); harm(q, R(...SCORPION.hurt) * (q === eyes.me ? 1 / LENGTH.arrow[war.length] : war.sting) * (q.big ? 1.5 : .85 ** (a.hits.length - 1)), sx / l * 4, sz / l * 4, false, 'bolt', a.by); if (q.big || a.hits.length >= SCORPION.through) return true; }
    if (!inside(a.x, a.z) || a.t > 4) return true; const near = a.far < a.from || Math.abs(a.far - a.d) < a.to; if (a.y > (near ? a.Y : nav.tall[sq(a.x, a.z)]) + .1) return false;
    if (!grid.wat[cellAt(a.x, a.z)] || a.y > waterY(grid.wat[cellAt(a.x, a.z)]) + .5) { a.t = 0; a.x -= sx * .5; a.z -= sz * .5; stuck.push(a); } return true;
  }
  function flight(dt) {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i]; if (a.big) { if (a.free ? eyes.arms.fly(a, dt) : heavy(a, dt)) arrows.splice(i, 1); continue; } if (a.free) { if (a.burn) flames.trail(a, dt); if (eyes.fly(a, dt)) arrows.splice(i, 1); continue; } a.t += dt; a.x += a.vx * dt; a.z += a.vz * dt; a.y += a.vy * dt - .5 * G * dt * dt; a.vy -= G * dt; if (a.burn) flames.trail(a, dt); if (a.t < a.T) continue; arrows.splice(i, 1); if (a.thing && flames.land(a)) continue; let best = null, bd = .42; for (const q of live[1 - a.s]) { if (q.dead || hid(q) || Math.abs(q.y - a.Y) > 1) continue; const d = Math.hypot(q.x - a.x, q.z - a.z) - q.big; if (d < bd) { bd = d; best = q; } }
      const l = Math.hypot(a.vx, a.vz) || 1; if (best && a.T > .3 && Math.random() < woods.cover(best)) { if (Math.random() < .3) w.fx().burst(a.x, a.y + .8, a.z, [.2, .3, .2, 0], 'wood', 1, [0, 0], .4); continue; } /* a tree stopped it */ if (best && druids.hidden(best) && Math.random() < DRUID.lost) best = null; if (best && Math.random() < cover.of(best, a.vx / l, a.vz / l, -a.vy / l) * (a.bolt ? .85 : 1)) { if (Math.random() < .25) w.fx().burst(best.x - a.vx / l * .7, best.y + .7, best.z - a.vz / l * .7, [.1, .2, .1, 0], 'wood', 1, [-a.vx / l, -a.vz / l], .4); continue; } if (best) { const face = (Math.sin(best.a) * a.vx + Math.cos(best.a) * a.vz) / l, kind = best.k >= N ? nav.kind[best.k - N] : 0, high = best.on || kind === WALK, roofed = kind === HUT; const his = MEN[best.t], you = best === eyes.me; if (Math.random() < (you ? eyes.bow.shelter(best, a.y0) : 0) + (his.block && face < -.2 ? (his.block + SHIELDS.shut + (best.foe || you ? 0 : SHIELDS.up)) * (a.bolt ? .5 : 1) : 0) + (best.post ? .5 : rampart.shelter(best, a.vx, a.vz) || (roofed ? .4 : 0) || (high && !best.hop && a.vy > -7 ? .35 : 0)) + (best.e ? best.e.kind === 1 ? RAMS.roof : best.e.kind === 7 ? TOWER.cover : .3 : 0)) { if (you) eyes.bow.past(a, true); continue; } harm(best, R(...a.hurt) * (you ? 1 / LENGTH.arrow[war.length] : war.sting) * (a.k || 1) * (a.bolt ? his.arm[1] > .3 ? a.bolt : 1 : Math.max(.2, 1 - his.arm[1] * (a.blunt || 1))), a.vx / l, a.vz / l, false, 'arrow', a.by); continue; }
      if (a.for) eyes.bow.past(a, false); if (!inside(a.x, a.z) || grid.wat[cellAt(a.x, a.z)]) continue; const k = under(a.x, a.z, a.Y); if (k < 0) continue; a.y = yAt(k, a.x, a.z) + .16; a.t = 0; stuck.push(a); if (stuck.length > 380) stuck.shift();
    }
    for (let i = stuck.length - 1; i >= 0; i--) { const a = stuck[i]; if ((a.t += dt) > 9) stuck.splice(i, 1); else if (a.burn && a.t < 2.2) flames.trail(a, dt * .5); }
  }

  // ---------- what one soldier does ----------
  function stand(m, a, dt) { m.go = false; m.v = 0; if (a !== null) m.a = A.turnTo(m.a, a, dt * 7); m.ha = m.a; m.amp = Math.max(0, m.amp - dt * 6); m.stuck = Math.max(0, m.stuck - dt); m.q = Math.max(0, m.q - dt); A.foot(m, dt); }
  /* Somebody has dared him to a fight (m.dare until then, m.darer the black knight). */
  const dared = (m, r) => m.dare > war.t && m.darer && !m.darer.dead && !hid(m.darer) && Math.hypot(m.darer.x - m.x, m.darer.z - m.z) < r;
  function look(m) {
    if (dared(m, 7) && !m.darer.on && !m.darer.hop && Math.abs(m.darer.y - m.y) < 1.3 && sees(m.k, m.x, m.z, m.darer.x, m.darer.z)) { m.foe = m.darer; return; }
    const sure = breaker(m) && attacks(m.s) && K[m.s] && K[m.s].dist[m.k] > 8 /* on his way to the gate: he walks past windows */, lim = behind(m) ? 1.5 : 3.4 + m.big, up = m.k; let best = null, bd = lim; for (const q of live[1 - m.s]) { const dx = Math.abs(q.x - m.x); if (dx > bd) continue; const dz = Math.abs(q.z - m.z); if (dz > bd || q.dead || q.up || boxed(q) || (q.on && !q.post) || (m.low && q.hop) || Math.abs(q.y - m.y) > 1.3 || (q.post && sure)) continue; const d = Math.hypot(dx, dz) - q.big * .8; if (q.post && (d > MEN[m.t].reach + m.big || facing(q.post, m.x - q.x, m.z - q.z) < .2)) continue; if (d < bd && (d < .8 || q.post || (!q.hop && sees(up, m.x, m.z, q.x, q.z)) || (q.hop && d < MEN[m.t].reach))) { bd = d; best = q; } } m.foe = best;
  }
  /* Follows a route, taking ladders where the route does. */
  function follow(m, f, dt, i, haste = 1) {
    m.f = f; const nx = f.next[m.k]; if (nav.hops.size && nx >= 0) { const h = nav.hops.get(m.k)?.find(p => p.s === m.s && p.to === nx && !p.shut && (!p.claw || m.claws)); if (h?.tower) { if (war.t < h.free) return stand(m, null, dt); h.free = war.t + .7; m.up = { to: 0, t: 0, T: h.T }; m.back = h.to; m.foe = m.shot = m.f = null; m.go = false; return; }
      if (h) { if (A.eng.open(h)) { m.f = null; return A.eng.mount(m, h); } return stand(m, h.face, dt); } }
    if (war.bell > war.t && m.s === war.holder) haste = Math.max(haste, RING.haste); if ((A.ticks + i) % 5 === 0 || Math.hypot(m.ax - m.x, m.az - m.z) < .4 || !m.go) A.ahead(m, f, m.side); m.go = true; A.walk(m, dt, false, haste); m.stuck = m.v < .3 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2); m.q = Math.min(.5, m.stuck * .3); A.foot(m, dt);
  }
  /* Hand to hand with whoever is close. Returns false if there is nobody. */
  function melee(m, i, dt) {
    const tick = A.ticks + i; if (tick % 8 === 0) look(m); const q = m.foe; if (!q) return false;
    const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || .01; if (q.dead || q.up || (q.on && !q.post) || l > (q === m.darer ? 7.5 : 4.5) || Math.abs(q.y - m.y) > 1.5 || (m.rank && q !== m.darer && ranks.leash(m, q))) { m.foe = null; return false; }
    if (l < MEN[m.t].reach + q.big + (q.post ? .1 : 0)) { stand(m, Math.atan2(dx, dz), dt); if (m.cool <= 0) strike(m, q, dx / l, dz / l); return true; }
    if (q.hop || q.post || (tick % 4 === 0 && !sees(m.k, m.x, m.z, q.x, q.z))) { m.foe = null; return false; } m.ax = q.x; m.az = q.z; m.go = true; m.f = null; A.walk(m, dt, false, 1.15); A.foot(m, dt); return true;
  }
  /* Hacks at a shut gate that is the next thing (n steps) on his way. */
  function batter(m, f, dt, n) {
    if (bar(m.k)) return false; let g = 0; for (let x = m.k, i = 0, lim = nav.doors.some(d => d.lift) ? Math.max(n, LIFT.ropes) : n; i < lim && x >= 0 && !g; i++) { x = f.next[x]; if (x >= 0) g = bar(x); if (i >= n && !nav.lifted[g]) g = 0; } if (!g) return false;
    const o = nav.doors[g - 1], my = MEN[m.t]; stand(m, Math.atan2(o.x - m.x, o.z - m.z), dt); if (m.cool <= 0) { m.cool = m.big ? R(...my.cool) : R(.9, 1.3); m.lunge = 1; if (o.lift) { m.haul = war.t; m.hook = o; } door(o.id, my.door, o.x, o.z, m.a); if (m.big && !o.lift) w.jolt(.02); } return true;
  }
  function act(m, i, dt) {
    m.cool -= dt; if (m.lunge) m.lunge = Math.abs(m.lunge) < dt * 4 ? 0 : m.lunge - Math.sign(m.lunge) * dt * 4; if (m.air) return; /* in the middle of a leap */ if (m.hop) return A.eng.climb(m, dt); if (m.up) return inTower(m, dt); if (m === eyes.me && (m.on || m.k >= 0)) { if (m.on || !(nav.pits.size || m.sunk) || !pits.step(m, dt)) eyes.act(m, i, dt); return; } if (m.on) return m.post || m.deep ? indoors(m, i, dt) : onTop(m, i, dt); if (m.k < 0) return; if (m.down > war.t) return stand(m, null, dt);
    const s = m.s, my = MEN[m.t], f = wayOf(m), smasher = attacks(s) && breaker(m), d = f ? f.dist[m.k] : Infinity; if (run[s]) { const e = edge(); if (e.dist[m.k] < .3 || (e.dist[m.k] === Infinity && (m.stuck > 6 || war.t - ran[s] > 8))) { m.dead = 1; A.gone(m); return; } if (e.dist[m.k] < Infinity) return follow(m, e, dt, i); }
    if (nav.spiked && m.big && !my.charge && m.k < N && nav.spike[m.k] && (A.ticks + i) % 5 === 0) w.crush(m.x, m.z);
    if ((nav.pits.size || m.sunk) && pits.step(m, dt)) return; if (m.lurk) { m.foe = m.shot = null; return stand(m, null, dt); }
    if (m.out) { if (rides.on) return rides.act(m, i, dt); m.out = 0; }
    if (my.boom && digs.fuse(m, i)) return; if (m.ord && orders.act(m, i, dt)) return; if (my.boom && m.job && digs.act(m, i, dt)) return;
    if (m.haven && keep.run(m, i, dt)) return; if ((m.task?.flee || m.task?.bed) && guards.act(m, i, dt)) return; if (m.rank && ranks.fall(m, i, dt)) return;
    if (my.charge ? chariots.act(m, i, dt) || (m.foe && melee(m, i, dt)) : melee(m, i, dt)) return; if (m.task && guards.act(m, i, dt)) return;
    if (m.job && digs.act(m, i, dt)) return; if (m.mend && masons.act(m, i, dt)) return;
    if (m.join) { const e = m.join.rf; A.eng.enlist(m); if (m.e) return; if (m.join && e && e.dist[m.k] < Infinity) { if (e.dist[m.k] > .8) return follow(m, e, dt, i); m.join = null; } else m.join = null; }
    if ((m.raid || m.axe) && outer.act(m, i, dt)) return;
    if (shooter(m) && ((attacks(s) && cover.hide(m, i, dt)) || archer(m, dt))) return;
    if (my.pavise && attacks(s) && cover.act(m, i, dt)) return;
    if (attacks(s)) {
      const c = rides.chase; if (c && !behind(m) && !smasher && c.dist[m.k] < RIDE.alarm * (.75 + m.side * .25)) return follow(m, c, dt, i);
      if (my.aid && d < SHUT && d < front[s] + 2 && front[s] < SHUT) return stand(m, null, dt);   // right behind the others
      if (my.pavise && front[s] > 9 && d < front[s] - 5 && front[s] < SHUT) return stand(m, cover.face(m, i), dt);   // shields go in front, but not alone
      if (my.pace > 1.5 && d < front[s] - AHEAD && front[s] < SHUT) return stand(m, null, dt);   // wolves and chariots do not get there long before the rest
      if (smasher && inner[m.k] && (m.held += dt) < GATES.hold && alone(m)) return stand(m, null, dt);
      if (m.band && siege.band(m, dt, i)) return;
      if (d < SHUT) { m.near = war.t; const up0 = (fort ? LAG : 0) + UPSTAIRS; if (((d > up0 - .2 && d < up0 + 3) || ((fort || m.low) && d < 3)) && keep.knock(m, dt)) return; const l = !m.low && towers[s].get(m.k), own = l && fort && l.includes(fort.on); if (l && (own || d > (fort ? LAG : 0) + UPSTAIRS - .1) && ((own && enter(m, fort.on)) || l.some((_, n) => enter(m, l[(n + i) % l.length])))) return; if (fort && !fort.on && d < 1.2 + Math.min(1.8, fort.red * .07)) return stand(m, null, dt); if (m.claws && digs.scale(m, f, dt, i)) return; if (m.lad && !m.round && queue(m, dt, i)) return; return smasher ? siege.smash(m, f, dt, i) : follow(m, f, dt, i, my.pavise && d > front[s] - 2 && d > 6 ? 1.25 : 1); }
      return siege.act(m, f, dt, i);
    }
    /* The castle's own men. Once enemies are inside, whoever has nothing to do there goes farther and farther to find them; men in line behind a gate that still holds leave it only for many of them, or close by. */
    const high = m.k >= N && nav.kind[m.k - N] === WALK, [soon, late, more] = war.bell > war.t ? RING.idle : GUARD.idle, near = fort && Math.hypot(m.x - fort.x, m.z - fort.z) < 9; const astray = !near && m.k < N && !inner[m.k] && (pressed || breach) && !(m.hold > war.t + 5); m.lazy = breach && !near ? m.lazy + dt : 0; /* astray: left outside, and there is no safe way in any more: then he goes for their backs */
    if (m.amb > war.t && !behind(m) && d < SHUT) return follow(m, f, dt, i); if (astray ? d < SHUT && !(behind(m) && !m.blind) : behind(m) ? m.lazy > soon && m.blind && war.t - m.blind > (high ? late : soon) && war.t > m.hold && d < SHUT : d < (war.t < m.rally ? 7 : mop && m.side > -.6 ? SHUT : breach ? (m.rank && ranks.reach(m, breach, dt, d)) || Math.min(SHUT, (high && !(war.bell > war.t) ? 26 : 70) + Math.max(0, m.lazy - (high ? late : soon)) * more) : m.rank ? 6 : 9)) return !mop && ranks.mouth(m, f) ? stand(m, Math.atan2(cx(f.next[m.k]) - m.x, cz(f.next[m.k]) - m.z), dt) : follow(m, f, dt, i);
    if (m.rank && ranks.act(m, i, dt)) return; stand(m, my.pavise ? cover.face(m, i) : null, dt);
  }
  function archer(m, dt, list) {
    if (m.cool <= 0) { m.shot = pickShot(m, list); if (m.shot) { m.none = 0; loose(m, m.shot); m.cool = reload(m); m.blind = 0; } else { m.cool = R(.4, .8); m.blind ||= war.t; } }
    if (m.shot && !m.shot.q.dead) { stand(m, Math.atan2(m.shot.q.x - m.x, m.shot.q.z - m.z), dt); return true; } return false;
  }
  /* The men working an engine hit back, but do not leave it. */
  function crew(m, i, dt) { m.cool -= dt; if (m.lunge) m.lunge = Math.max(0, m.lunge - dt * 4); if (run[m.s]) { A.eng.free(m.e); return; } if ((A.ticks + i) % 8 === 0) if (m.on) m.foe = live[1 - m.s].find(q => q.on === m.on && !q.dead && !q.up && Math.hypot(q.x - m.x, q.z - m.z) < 1.1) || null; else look(m); const q = m.foe; if (!q || q.dead) return; const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || .01; if (l < 1.1 + q.big && Math.abs(q.y - m.y) < 1.3 && m.cool <= 0) strike(m, q, dx / l, dz / l); }

  // ---------- towers: in at the bottom, out at the top, or to a window ----------
  const windows = p => w.posts(p).filter(q => !q.no);
  /* win: he wants a window, not the top. */
  function full(id, s, win) { const p = w.get(id), c = keep.cap(id, s); let n = 0; for (const q of live[s]) if (q.on === id || q.up?.to === id) n++; if (c) return n >= c; return n >= (p && win && !live[1 - s].some(q => q.on === id) ? windows(p).length : TOPMEN); }
  /* seat: the place in there he has in mind (guard.js): { x z dy a, win: a window }. */
  function enter(m, id, seat) { if (!seat && keep.is(id)) id = keep.floor(m, id); const p = id && w.get(id); if (!p || (!seat && full(id, m.s, m.ord?.o.win))) return false; m.up = { to: id, t: 0, T: 1.2 + Math.max(0, w.footY(p) - m.y) * .3, seat }; m.back = m.k; m.foe = m.shot = null; m.go = false; return true; }
  /* Takes the free window nearest to `near`; false if they are all taken. */
  function sit(m, p, near) {
    let best = null, bd = 1e9; for (const q of windows(p)) { const d = (q.x - near.x) ** 2 + (q.z - near.z) ** 2; if (d < bd && !A.men.some(o => o !== m && !o.dead && o.on === p.id && ((Math.abs(o.x - q.x) < .3 && Math.abs(o.z - q.z) < .3 && o.post) || (o.home && o.home.x === q.x && o.home.z === q.z)))) { bd = d; best = q; } }
    if (!best) return false; Object.assign(m, { on: p.id, k: -1, x: best.x, z: best.z, dy: best.dy, y: w.footY(p) + best.dy, a: best.a, ha: best.a, post: best, home: null, deep: false, wait: 0, amp: 0, hold: war.t + 8 }); return true;
  }
  function inTower(m, dt) {
    const u = m.up; u.t += dt; if (u.t < u.T) return; m.up = m.post = null; m.deep = false; const p = u.to && w.get(u.to);
    if (p) {
      const own = fort && u.to === fort.on, l = live[1 - m.s].filter(q => q.on === u.to && !q.dead && !q.up && !(own && hid(q)) && !(own && q.post)), foe = l[Math.random() * l.length | 0], lim = Math.min(...topSize(p)) - .6, shut = w.covered(p), inn = foe ? !!(foe.post || foe.deep) : shut;
      if (!foe && !u.seat && !m.ord?.o.win && keep.arrive(m, p)) return; if (!foe && (u.seat?.win || m.ord?.o.win) && sit(m, p, u.seat || m.ord.o)) return; let a = R(0, 6.28), r = Math.max(.15, lim * .8); if (foe) a = Math.atan2(p.x - foe.x, p.z - foe.z) + R(-.6, .6);
      m.on = u.to; m.k = -1; m.deep = inn; m.wait = 0; m.hold = war.t; m.home = null; m.dy = foe ? foe.dy : inn ? .3 : p.t === 'battle' ? .12 : w.partH(p); if (u.seat && !foe && !inn) { m.x = u.seat.x; m.z = u.seat.z; m.a = m.ha = u.seat.a; m.hold = war.t + 8; } else { m.x = p.x + Math.sin(a) * r; m.z = p.z + Math.cos(a) * r; } m.y = w.footY(p) + m.dy; return;
    }
    let k = m.back; if (!(k >= 0 && nav.pace[k] > 0)) k = nearest(m.x, m.z, m.y, .6); m.on = 0; m.k = k; if (k >= 0) { m.x = cx(k); m.z = cz(k); m.y = yAt(k, m.x, m.z); } else { m.dead = 1; A.gone(m); }
  }
  /* Down the stairs and out of the door. f: the route he wants to go on with. */
  function out(m, f) {
    const p = w.get(m.on), l = p ? doorsteps(p, m.s) : []; if (!l.length) return false; const v = k => f ? f.dist[k] : Math.hypot(cx(k) - m.x, cz(k) - m.z); let k = m.back >= 0 && !f && nav.pace[m.back] > 0 ? m.back : l.reduce((a, b) => v(b) < v(a) ? b : a); if (!(v(k) < Infinity)) return false;
    m.up = { to: 0, t: 0, T: 1.2 + Math.max(0, m.y - nav.y[k]) * .3 }; m.back = k; m.foe = m.shot = m.post = m.home = null; m.deep = false; return true;
  }
  /* At a window or inside a building. If enemies come in he leaves the window and fights them in there, and comes back to it when they are dead. */
  function indoors(m, i, dt) {
    const p = w.get(m.on); if (!p) { m.post = null; m.deep = false; return A.settle(m); } if (m.ord && orders.leave(m)) return; m.amp = Math.max(0, m.amp - dt * 6); if (m.deep) keep.spread(m, p, dt);
    if ((A.ticks + i) % 6 === 0 || m.foe?.dead || (m.foe && m.foe.up)) { m.foe = null; let b = 9, near = 9; for (const q of live[1 - m.s]) { const X = Math.abs(q.x - m.x); if (X > 9 || q.dead || q.up) continue; const d = Math.hypot(X, q.z - m.z); if (q.on === m.on && (q.post || q.deep)) { if (b > 8 || d < b) { b = d; near = 0; m.foe = q; } } else if (m.post && near && !q.on && d < MEN[m.t].reach + .1 + q.big && d < near && Math.abs(q.y - m.y) < 1.4 && facing(m.post, q.x - m.x, q.z - m.z) > .2) { near = d; m.foe = q; } } }
    const q = m.foe; if (q) {
      const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz) || .01; m.a = A.turnTo(m.a, Math.atan2(dx, dz), dt * 7); if (q.on !== m.on) { if (m.cool <= 0 && d < MEN[m.t].reach + .3 + q.big) strike(m, q, dx / d, dz / d); return; }
      if (m.post) { m.home = m.post; m.post = null; m.deep = true; } if (d < MEN[m.t].reach) { if (m.cool <= 0) { strike(m, q, dx / d, dz / d); if (Math.random() < .35) w.fx().dust(m.x, m.y + .6, m.z, .3, 1); } } else { const s = Math.min(d, 1.6 * dt); m.x += dx / d * s; m.z += dz / d * s; } return;
    }
    if (m.deep) { if (keep.inside(m, i, dt, p)) return; if ((m.wait += dt) < .8) return; m.wait = 0; const mine = m.ord && m.ord.o.on === m.on; if (m.home ? sit(m, p, m.home) : (!attacks(m.s) || mine) && !m.task && sit(m, p, m)) return; m.home = null; if (!mine) out(m); return; }
    if ((p.ch || 0) > .06 && !m.ord && out(m)) { if (!attacks(m.s)) guards.away(m, p); return; }   // the house is on fire
    if (shooter(m)) { if (m.cool <= 0) { m.shot = (m.ord?.o.prey && pickShot(m, m.ord.o.prey)) || pickShot(m); if (m.shot) { loose(m, m.shot); m.cool = reload(m); m.blind = 0; } else { m.cool = R(.5, .9); m.blind ||= war.t; } } if (m.shot && !m.shot.q.dead) { m.a = A.turnTo(m.a, Math.atan2(m.shot.q.x - m.x, m.shot.q.z - m.z), dt * 6); return; } }
    m.a = A.turnTo(m.a, m.post.a, dt * 3); if (bored(m)) return; if (m.task?.post) relocate(m); else if (idle(m)) out(m);
  }
  /* One of the castle's men up there who has had nobody to shoot at or to fight for a long time, while enemies are inside, comes down to look for them. */
  const bored = m => !attacks(m.s) && breach > 0 && !keep.stays(m) && !(m.ward2 === m.on && ranks.groups.some(g => g.arc)) /* he protects the archers */ && !m.ord && !m.task && war.t - Math.max(since, shooter(m) ? m.blind || 1e9 : 0) > (war.bell > war.t ? RING.idle[1] : GUARD.idle[1]) && war.t > m.hold && !(fort && fort.on === m.on) && F[m.s] && out(m, F[m.s]);
  /* An archer on a tower or at a window goes to his new place. */
  function relocate(m) { const t = m.task; if (t.s.on === m.on) { m.task = null; m.back = t.k; m.up = { to: m.on, t: 0, T: 1.5, seat: t.s }; m.foe = m.shot = m.post = m.home = null; m.deep = false; } else if (!out(m, t.f)) { m.task = null; m.hold = war.t + 6; } }
  /* Attackers who have nothing to do up there come down and join the others. */
  const idle = m => attacks(m.s) && !m.ord && war.t - Math.max(m.shotAt, m.hold) > (m.back >= 0 ? 5 : 20) && m.cool < (shooter(m) && live[1 - m.s].length ? 1 : -1.5) && (m.back >= 0 || (way[m.s] && war.t > 20));
  function onTop(m, i, dt) {
    const p = w.get(m.on); if (!p) return A.settle(m); if (m.ord && orders.leave(m)) return; const foes = live[1 - m.s]; if ((A.ticks + i) % 6 === 0 || m.foe?.dead) { m.foe = null; let b = 9; for (const q of foes) if (q.on === m.on && !q.dead && !q.up && !q.post && !q.deep) { const d = Math.hypot(q.x - m.x, q.z - m.z); if (d < b) { b = d; m.foe = q; } } }
    m.amp = Math.max(0, m.amp - dt * 6); const q = m.foe, lim = Math.min(...topSize(p)) - .45, move = (dx, dz) => { let x = m.x + dx - p.x, z = m.z + dz - p.z; const l = Math.hypot(x, z); if (l > lim) { x *= lim / l; z *= lim / l; } m.x = p.x + x; m.z = p.z + z; };
    A.around(m, o => { if (o === m || o.on !== m.on || o.post || o.deep) return; const x = m.x - o.x, z = m.z - o.z, d = Math.hypot(x, z) || .01; if (d < .5) move(x / d * (.5 - d) * .4, z / d * (.5 - d) * .4); }); for (const e of A.eng.list) if (e.on === m.on) { const x = m.x - e.x, z = m.z - e.z, d = Math.hypot(x, z) || .01; if (d < .8) move(x / d * (.8 - d) * .3, z / d * (.8 - d) * .3); }
    if (q && q.on === m.on) { const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz) || .01; m.a = A.turnTo(m.a, Math.atan2(dx, dz), dt * 7); if (d < MEN[m.t].reach) { if (m.cool <= 0) strike(m, q, dx / d, dz / d); } else { move(dx / d * 1.2 * dt, dz / d * 1.2 * dt); m.ph += dt * 9; m.amp = .8; } return; }
    if (shooter(m)) { if (m.cool <= 0) { m.shot = (m.ord?.o.prey && pickShot(m, m.ord.o.prey)) || pickShot(m); if (m.shot) { loose(m, m.shot); m.cool = reload(m); m.blind = 0; } else { m.cool = R(.5, .9); m.blind ||= war.t; } } if (m.shot && !m.shot.q.dead) { m.a = A.turnTo(m.a, Math.atan2(m.shot.q.x - m.x, m.shot.q.z - m.z), dt * 6); return; } }
    if (MEN[m.t].pavise) { const a = cover.face(m, i); if (a !== null) m.a = A.turnTo(m.a, a, dt * 5); }
    // the top is taken: back down for the rest
    if (fort && m.on === fort.on && attacks(m.s)) return;
    if (bored(m)) return; if (m.task?.post) relocate(m); else if (idle(m)) out(m);
  }

  // ---------- each step ----------
  /* Attackers who hold a court open its gate from the inside, and let down the drawbridge: then their ram and their riders can come in as well. */
  const unbarred = new Map(); function unbar() {
    const s = 1 - war.holder; if (war.holder < 0 || !yard || run[s]) return; const own = new Set(); for (const m of live[s]) if (m.k >= 0 && !m.hop && inner[m.k]) own.add(nav.comp[m.k]); if (!own.size) return;
    for (const d of nav.doors) {
      const o = !d.lift && !d.small && w.get(d.id); if (!o || o.op) continue; const at = g => under(d.x + d.nx * g, d.z + d.nz * g, d.y + .3), a = at(-3.2), b = at(2.05), near = (m, r) => Math.abs(m.y - d.y) < 3 && Math.hypot(m.x - d.x, m.z - d.z) < r;
      const k = [[a, b], [b, a]].find(([p, q]) => p >= 0 && inner[p] && own.has(nav.comp[p]) && deep[p] > (q >= 0 ? deep[q] : 0))?.[0]; if (k === undefined || !live[s].some(m => m.k >= 0 && nav.comp[m.k] === nav.comp[k] && near(m, 24)) || live[1 - s].some(m => !m.up && near(m, 8))) { unbarred.delete(d.id); continue; }
      if (!unbarred.has(d.id)) unbarred.set(d.id, war.t); if (war.t - unbarred.get(d.id) < UNBAR) continue; unbarred.delete(d.id); o.sh = 0; const l = w.objs.find(q => q.t === 'bridge' && q.lift && q.sh && !q.br && w.gateOf(q) === o); if (l) l.sh = 0;
      war.last = war.t; w.redraw(); A.fresh(); siege.down(s); tell(`${A.SIDES[s]} opens ${l ? 'the gate from inside and lets down the drawbridge' : 'a gate from inside'}.`); return;
    }
  }
  function tick(dt) {
    war.t += dt; fill(); flight(dt); rides.tick(dt); orders.tick(); guards.tick(); cover.tick(); pits.tick(dt); outer.tick(dt); keep.tick(dt); druids.tick(dt); lead.tick(dt); heroes.tick(dt); digs.tick(dt); masons.tick(dt); rampart.tick(dt); annex.tick(dt); woods.tick(dt); flames.tick(dt); eyes.arms.tick(dt); if (fort && guard(dt)) return; if (war.t - checked < .5 && war.t > checked) return; checked = war.t; const n = [live[0].length, live[1].length]; siege.tick(); unbar();
    { const s = war.holder, sum = l => l.reduce((a, m) => a + WORTH[m.t], 0); mop = s >= 0 && !breach && !war.stay && gaps.length > 0 && sum(live[1 - s]) < sum(live[s].filter(m => !behind(m) && !m.e)) * (mop ? .7 : .45); }
    if (war.holder < 0 && war.t > 2) for (const s of [0, 1]) if (n[s] && n[1 - s] && !way[1 - s] && live[s].filter(siege.high).length >= n[s] * .5) { claim(s); break; }
    if (shutOut >= 0 && war.holder >= 0 && siege.stuck(1 - war.holder)) tell(`${A.SIDES[1 - war.holder]} has no way in and cannot use a ladder here. Give them a catapult, a ram or a bridge.`);
    for (let s = 0; s < 2; s++) { const l = live[s].filter(m => m.k >= 0 && !m.e && !MEN[m.t].aid && !breaker(m)).map(m => (m.low ? B[s] : m.claws && C[s] ? C[s] : F[s])?.dist[m.k] ?? Infinity).sort((a, b) => a - b); front[s] = l.length ? l[l.length >> 1] : Infinity; }
    const told = [0, 1].some(s => attacks(s) && orders.any(s)); if (told || A.eng.busy(0) || A.eng.busy(1)) war.last = Math.max(war.last, war.t - 45);
    for (let s = 0; s < 2; s++) { const k = n[s]; if (!run[s] && attacks(s) && start[s] >= 12 && k && k < (war.t > 270 * LENGTH.late[war.length] ? Math.max(8, start[s] * .2) : lead.banner(s) && war.t < 180 * LENGTH.late[war.length] ? Math.max(2, start[s] * LEAD.hold) : Math.max(3, start[s] * .13)) && n[1 - s] > k * (war.t > 270 * LENGTH.late[war.length] ? 0 : war.t > 180 * LENGTH.late[war.length] ? 1 : 2.5) /* after a long battle the last few give up sooner */) { run[s] = true; orders.clear(s); tell(`${A.SIDES[s]} breaks and runs.`); } }
    /* (Almost) nobody but the crews of siege engines is left: after a while they storm too, or run if they are the weaker ones. Not if they came without anybody else. */
    for (const s of [0, 1]) { ran[s] = run[s] ? ran[s] || war.t : 0; if (ran[s] && war.t - ran[s] > KEEP.gone) for (const m of live[s]) { m.dead = 1; A.gone(m); } /* whoever still has not found a way off the table */ }
    for (const s of [0, 1]) { if (!attacks(s) || run[s] || !mixed[s] || !n[s] || orders.any(s) || live[s].filter(m => !m.e).length > Math.max(1, n[s] * .25) || !live[s].some(m => m.e)) { alone2[s] = 0; continue; } alone2[s] ||= war.t; if (war.t - alone2[s] < 15) continue; alone2[s] = 0; const sum = l => l.reduce((a, m) => a + WORTH[m.t], 0); if (sum(live[s]) > sum(live[1 - s])) { for (const e of new Set(live[s].map(m => m.e))) if (e) A.eng.free(e); tell(`${A.SIDES[s]}'s last men leave their engines and storm.`); } else { run[s] = true; tell(`${A.SIDES[s]} breaks and runs.`); } }
    if (keep.over()) return finish(1 - war.holder, 'keep'); if (!n[0] || !n[1]) finish(n[0] ? 0 : n[1] ? 1 : -1); else if ((war.t > 100 && war.t - war.last > 75) || (!told && shutOut >= 0 && war.t - shutOut > 25 && war.t - war.last > 20)) finish(-2);
  }
  /* Who stands at the banner? Attackers alone there for HOLD seconds have won. */
  function guard(dt) {
    const n = [0, 0]; for (const s of [0, 1]) for (const m of live[s]) if (!m.up && !m.hop && !m.post && !m.deep && (fort.on ? m.on === fort.on : !m.on && Math.abs(m.y - fort.y) < 1.6 && Math.hypot(m.x - fort.x, m.z - fort.z) < 2.8)) n[s]++; fort.red = n[0]; fort.blue = n[1]; if (n[0]) war.last = war.t;
    if (n[0] && !n[1]) { if (!fort.hold) tell('They are at your banner. Drive them off!'); fort.hold += dt; } else if (!n[0]) fort.hold = Math.max(0, fort.hold - dt * 2); if (fort.hold < HOLD) return false; finish(0, true); return true;
  }
  /* winner: a side, -1 nobody left, -2 nobody can reach anybody, -3 stopped by hand. taken: they held the banner long enough */
  function finish(winner, taken) { if (!war.on) return; if (fort && (winner === -1 || winner === -2)) winner = 1; war.on = false; war.paused = false; war.over = { winner, start: [...start], left: [A.men.filter(m => !m.dead && m.s === 0).length, A.men.filter(m => !m.dead && m.s === 1).length], holder: war.holder, t: war.t, taken: taken === true, keep: taken === 'keep' }; eyes.arms.clear(); eyes.own.end(winner, winner === -3); heroes.land(); A.eng.finish(); digs.clear(); lead.clear(); heroes.clear(); druids.stop(); orders.clear(); if (rides.stop()) w.redraw(false); calmDown(); w.over(war.over); }
  function calmDown() { for (const m of A.men) { m.task = m.rank = null; if (m.deep && !m.up) { const p = w.get(m.on); m.deep = false; if (p && (p.t === 'barracks' || root(p).t === 'keep') && w.covered(p) && m.s === war.holder) m.dy = KEEP.dy; else if (!p || !(sit(m, p, m.home || m) || !w.covered(p))) { m.on = 0; m.k = m.back >= 0 && nav.pace[m.back] ? m.back : nearest(m.x, m.z, m.y, .6); if (m.k >= 0) { m.x = cx(m.k); m.z = cz(m.k); m.y = yAt(m.k, m.x, m.z); } } } if (m.up) { m.up = null; if (!m.on && m.back >= 0 && nav.pace[m.back]) { m.k = m.back; m.x = cx(m.k); m.z = cz(m.k); m.y = yAt(m.k, m.x, m.z); } } m.foe = m.shot = m.join = m.f = null; m.lunge = 0; m.go = false; m.v = 0; m.q = m.stuck = 0; m.hx = m.x; m.hz = m.z; m.ha = m.a; if (!m.on && m.k >= 0 && Math.abs(yAt(m.k, m.x, m.z) - m.y) > .02) m.go = true; } }
  /* Keep the ruins: gates open again, the table is tidied. */
  function close() { for (const o of w.objs) if (shuts(o)) { delete o.sh; delete o.dr; delete o.op; } A.eng.tidy(); war.over = null; w.redraw(); }
  function reset() { fort = war.fort = null; rides.stop(); orders.clear(); druids.clear(); war.on = war.paused = false; war.over = null; arrows.length = stuck.length = fallen.length = 0; run[0] = run[1] = false; F[0] = F[1] = B[0] = B[1] = K[0] = K[1] = O[0] = O[1] = H[0] = H[1] = E = null; digs.clear(); lead.clear(); heroes.clear(); keep.clear(); rampart.clear(); annex.clear(); woods.clear(); flames.clear(); unbarred.clear(); C[0] = C[1] = aim[0] = aim[1] = null; }

  // ---------- drawing the arrows and moving the fallen ----------
  function after(dt) { druids.drift(dt); if (war.on) rides.draw(dt); else flight(dt); for (let i = fallen.length - 1; i >= 0; i--) { const f = fallen[i]; f.life += dt; if (f.life > (MEN[f.t].hero ? 30 : 15)) { fallen.splice(i, 1); continue; } f.u = Math.min(1, f.u + dt * (1.2 + f.u * 6)); if (f.push > .01) { const k = Math.min(1, dt * 5) * f.push; f.push -= k; f.x += Math.sin(f.d) * k * .5; f.z += Math.cos(f.d) * k * .5; } if (f.life < 4) { const k = inside(f.x, f.z) ? under(f.x, f.z, f.y) : -1, wt = inside(f.x, f.z) ? grid.wat[cellAt(f.x, f.z)] : 0, y = k >= 0 ? yAt(k, f.x, f.z) : inside(f.x, f.z) ? heightAt(f.x, f.z) : -3.3; if (f.y > y + .02) { f.v += 15 * dt; f.y = Math.max(y, f.y - f.v * dt); } if (wt && k < N && f.y < waterY(wt) && !f.wet) { f.wet = 1; if (f.v > 2) w.fx().splash(f.x, waterY(wt), f.z, 6); } } } }
  const lively = () => arrows.length + stuck.length + fallen.length + druids.mists.length > 0;
  function draw() {
    druids.draw(); orders.draw(); heroes.draw(); rampart.draw(); annex.draw(); drawRopes(); const sticks = rides.sticks(), n = arrows.length + stuck.length + sticks.length; if (!n && !arrowMesh) return; if (!arrowMesh || arrowMesh.instanceMatrix.count < n) { if (arrowMesh) { w.scene.remove(arrowMesh); arrowMesh.dispose(); } reseed(81); arrowMesh = A.mesh(capture(() => ENGINE.arrow()).paint, mats.paint, Math.max(300, n * 2)); }
    const b = arrowMesh.instanceMatrix.array; let o = 0; for (const l of [arrows, stuck, sticks]) for (const a of l) { const v = Math.hypot(a.vx, a.vy, a.vz) || 1, S = a.big ? 1.9 : a.bolt ? .75 : a.size || 1, x = a.vx / v, y = a.vy / v, z = a.vz / v, h = Math.hypot(x, z) || 1e-4, rx = z / h, rz = -x / h; b[o] = rx * S; b[o + 1] = 0; b[o + 2] = rz * S; b[o + 3] = 0; b[o + 4] = -y * x / h * S; b[o + 5] = h * S; b[o + 6] = -y * z / h * S; b[o + 7] = 0; b[o + 8] = x * S; b[o + 9] = y * S; b[o + 10] = z * S; b[o + 11] = 0; b[o + 12] = a.x; b[o + 13] = a.y; b[o + 14] = a.z; b[o + 15] = 1; o += 16; }
    arrowMesh.count = n; arrowMesh.instanceMatrix.needsUpdate = true;
  }
  /* A rope from everybody who pulls to the top of the drawbridge. */
  let ropeMesh = null; function drawRopes() {
    const l = []; if (war.on) for (const s of [0, 1]) for (const m of live[s]) if (m.hook && war.t - m.haul < 1.7 && !m.dead && l.length < 40) { if (m.hook.y) { l.push(m); continue; } const o = w.get(m.hook.id); if (o && o.sh && !o.br) l.push(m); } if (!l.length && !ropeMesh) return;
    if (!ropeMesh) { reseed(82); ropeMesh = A.mesh(capture(() => ENGINE.rope()).paint, mats.paint, 40); } const b = ropeMesh.instanceMatrix.array; let i = 0;
    for (const m of l) { const d = m.hook, k = m.side * .85, x = m.x + Math.sin(m.a) * .25, y = m.y + .62 + (m.big ? 1 : 0), z = m.z + Math.cos(m.a) * .25, [X, Y, Z] = d.id ? [d.x + d.nz * k - x, d.y + d.tall * .93 - y, d.z - d.nx * k - z] : [d.x - x, d.y - y, d.z - z] /* hooks in a gallery */, v = Math.hypot(X, Y, Z), h = Math.hypot(X, Z) || 1e-4; b.set([Z / h, 0, -X / h, 0, -Y / v * X / h, h / v, -Y / v * Z / h, 0, X, Y, Z, 0, x, y, z, 1], i); i += 16; }
    ropeMesh.count = l.length; ropeMesh.instanceMatrix.needsUpdate = true;
  }
  const flames = createFlame(A, war, { live, far: farOf, clear, yard: (x, z) => { const k = sq(x, z); return [0, 7, -7, 7 * W, -7 * W].some(d => k + d >= 0 && k + d < N && inner[k + d]); } });
  const eyes = createEyes(A, war, { live, G, arrows, stuck, harm: (m, d, x, z, why, who) => harm(m, d, x, z, true, why, who), gate, strike, land: (m, q, x, z) => strike(m, q, x, z, true), stand, door, attacks, fury: m => lead.fury(m), cool: m => heroes.cool(m), size: topSize, root, windows, sit, doorsteps, runs: s => run[s] });
  const woods = createWoods(A, war, { live, within: k => inner[k], broken: () => breach });
  const rampart = createRampart(A, war, { live, tell, harm }), annex = createAnnex(A, war, { live, stand, follow, tell, within: k => inner[k], broken: () => breach, hurry: () => guards.hurry() });
  const outer = createOuter(A, war, { live, root, stand, follow, enter, tell, doorsteps, apart: outlying }), pits = createPits(A, war, { stand, tell, harm }), cover = createCover(A, war, { live, stand, archer, far: farOf, within: k => inner[k] }), druids = createDruids(A, war, { live, far: farOf }), lead = createLead(A, war, { live, tell }), heroes = createHeroes(A, war, { live, fallen, within: k => inner[k], harm, door, volley, hid, far: farOf, runs: s => run[s] }), digs = createBreach(A, war, { live, stand, follow, tell, harm, door, DOORHP }), chariots = createChariots(A, war, { live, fallen, harm, strike, fury: lead.fury });
  const keep = createKeep(A, war, { live, root, stand, follow, look, strike, enter, out, sit, tell, doorsteps, windows, shooter, within: k => inner[k], yard: () => yard, gaps: () => gaps.length, broken: () => breach, route: s => F[s], changed: s => { due[s] = 0; }, rout: (s, t) => { run[s] = true; orders.clear(s); tell(t); } });
  const rides = createRides(A, war, { live, stand, follow, look, strike, tell, gate, breach: () => breach, within: k => inner[k], trample: m => chariots.trample(m) });
  const siege = createSiege(A, war, { full: full2, live, stand, follow, batter, tell, within: k => inner[k], away: k => away[k], gate: s => gated[s], door, dig: digs, face: (m, i) => cover.face(m, i) });
  const orders = createOrders(A, war, { live, stand, follow, look, strike, melee, batter, archer, shooter, behind, enter, full, doorsteps, gate, far: farOf, dig: digs, TORCH: RIDE.torch, charge: (m, i, dt) => chariots.act(m, i, dt) });
  const ranks = createRanks(A, war, { live, stand, follow, look, strike, tell, full: full2, yard: () => yard, broken: () => breach, within: k => inner[k], away: k => away[k], route: s => F[s] });
  const masons = createMasons(A, war, { live, stand, follow, tell, full: full2, inner: k => k >= 0 && !!inner[k], within: k => inner[k] });
  const guards = createGuard(A, war, { live, stand, follow, look, strike, melee, enter, out, tell, gate, doorsteps: p => doorsteps(p, war.holder), clear, within: k => inner[k], broken: () => breach, room: o => Math.min(...topSize(o)), route: s => F[s] });
  /* Where men fall back to: the heart of the castle for its own men (near a keep, high up and in the middle of the walls), for the others where they came from. */
  function refuge(s) {
    if (s !== war.holder) return came[s]; if (fort) return fort.on ? { on: fort.on, x: fort.x, y: fort.y, z: fort.z } : { x: fort.x, y: fort.y, z: fort.z }; let best = -1, bs = -1e9; const keeps = w.objs.filter(o => o.t === 'keep' && !o.on), parts = w.objs.filter(o => o.t === 'wall' || o.t === 'gate' || (!o.on && w.STACK[o.t] && !HOUSES[o.t])), X = parts.reduce((a, o) => a + (o.x + (o.x2 ?? o.x)) / 2, 0) / parts.length, Z = parts.reduce((a, o) => a + (o.z + (o.z2 ?? o.z)) / 2, 0) / parts.length; for (let k = 0; k < N; k++) { if (!inner[k] || !(nav.pace[k] > .55) || nav.room[k] < 1) continue; let v = nav.y[k] + Math.min(6, away[k]) * .3 - (parts.length ? Math.hypot(cx(k) - X, cz(k) - Z) * .8 : 0) /* a mountain behind the castle is not the castle */; for (const o of keeps) v += Math.max(0, 9 - Math.hypot(cx(k) - o.x, cz(k) - o.z)) * .7; if (v > bs) { bs = v; best = k; } }
    return best < 0 ? came[s] : { x: cx(best), y: nav.y[best], z: cz(best) };
  }
  return Object.assign(war, { HOLD, book, woods, flames, eyes, rampart, annex, heroes, siege, ranks, rides, orders, digs, lead, guards, cover, pits, outer, keep, refuge, clear, farOf, druids, scald, slam, begin, mapped, think, tick, act, crew, after, draw, lively, harm, landed, hit, door, tell, attacks, pickBolt, shootBolt, room: o => Math.min(...topSize(o)), close, reset, fallen, stop: () => finish(-3), foes: s => live[1 - s].some(q => q.lurk) ? live[1 - s].filter(q => !q.lurk) : live[1 - s], theirs: (o, s) => war.holder === 1 - s, wayIn: s => way[s], fell, hands: s => live[s].filter(m => !m.e && MEN[m.t].door && !shooter(m) && !m.up && !m.on).length > 2, outside: k => !inner[k] || taken.has(nav.comp[k]) /* a courtyard counts once its gate or wall is broken */, field: s => H[s], changed: s => { due[s] = 0; orders.old(s); }, stir: () => { war.last = war.t; }, get routes() { return F; }, get maps() { return { F, B, C, O, K }; }, wayOf });
}
