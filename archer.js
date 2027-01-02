// Castle sandbox: what the archer you play yourself can do besides shooting (eyes.js): duck behind the battlement, choose an arrow, throw a stone down on who stands at the foot of the wall.
// Also what the enemy does about him: after a few shots from one place their archers aim at him, and he sees where it comes from. Numbers: ARCHER in units.js.
import * as THREE from 'three';
import { MEN, ARCHER } from './units.js';
import { N, WALK, GATE, nav } from './paths.js';

const R = (a, b) => a + (b - a) * Math.random();
export const QUIVER = ['plain', 'fire', 'heavy'], ARROWS = { plain: 'Normal', fire: 'Fire', heavy: 'Heavy' };
const CREWS = ['Ladder carrier', 'Ram crew', 'Catapult crew', 'Catapult crew', 'Scorpion crew', 'Catapult crew', 'Oil crew', 'Siege tower crew', 'Shield wall crew'], JOBS = { banner: 'Banner bearer', horn: 'Horn blower', mason: 'Mason', 1: 'Druid' };
/* Who is worth more than others: what he does, or ''. */
export const worth = q => q.e ? CREWS[q.e.kind] || '' : MEN[q.t].hero || MEN[q.t].sap || MEN[q.t].boom || MEN[q.t].shot?.fire ? MEN[q.t].n : JOBS[MEN[q.t].aid] || '';

/* `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers, news: what happened, for the view; did(what, who, how): the same for the short goals. */
export function createArcher(A, war, h, news, did) {
  const { w } = A, { live } = h, P = new THREE.Vector3(), D = new THREE.Vector3(); let me = null, spot = null /* where he shot from last */, seen = 0 /* how much they have noticed him: from 1 on they aim at him */, hunted = false, danger = [] /* what comes at him: { x z from where, t until then, hurt } */, rest = 0;
  const high = m => !!m.on || (m.k >= N && nav.kind[m.k - N] === WALK);

  // ---------- ducking ----------
  /* m.duck: you hold the key, m.bent: how far he is down. Behind stone nothing that flies flat gets to him; out in the open he is only a smaller target. */
  const down = m => m === me && m.bent > .6, hidden = m => down(m) && (high(m) || m.post);
  /* The share of the arrows from height y that ducking keeps off him. */
  const shelter = (m, y) => !down(m) ? 0 : !high(m) ? ARCHER.duck.open : y > m.y + ARCHER.duck.steep ? ARCHER.duck.above : 1;
  const pace = m => 1 - (1 - ARCHER.duck.walk) * (m.bent || 0);

  // ---------- danger ----------
  const alarm = (from, T) => { danger.push({ x: from.x, z: from.z, t: war.t + T }); if (danger.length > 24) danger.shift(); };
  const felt = (dx, dz) => { if (me && (dx || dz)) danger.push({ x: me.x - dx * 9, z: me.z - dz * 9, t: war.t + .7, hurt: 1 }); };
  /* An arrow for him that did no harm: it stays in the stone before him, or it goes by. */
  function past(a, stopped) {
    if (!me) return; const l = Math.hypot(a.vx, a.vz) || 1, x = a.vx / l, z = a.vz / l; news.push('past'); if (!stopped || !high(me) || me.post) return; const side = R(-.55, .55), c = w.trace(P.set(me.x - x * 2.4 + z * side, me.y + R(.3, .62), me.z - z * 2.4 - x * side), D.set(x, 0, z), 2.3, o => ['wall', 'gate', 'battle', 'round', 'square', 'keep', 'gallery', 'turret'].includes(o.t)); if (!c) return;
    a.x = P.x + x * (c.t - .05); a.y = P.y; a.z = P.z + z * (c.t - .05); a.t = 2; h.stuck.push(a); w.fx().burst(a.x, a.y, a.z, [.05, .05, .05, 0], c.o.m === 1 || c.o.t === 'gallery' ? 'wood' : 'stone', 2, [-x, -z], .5);
  }

  // ---------- being noticed ----------
  function shot(m) { const S = ARCHER.notice; if (!spot || Math.hypot(m.x - spot.x, m.z - spot.z) > S.spot || Math.abs(m.y - spot.y) > 2) { spot = { x: m.x, y: m.y, z: m.z }; seen *= .3; } seen = Math.min(1.7, seen + (m.post || war.rampart.shelter(m) ? .6 : 1) / S.shots / (m.gift?.sly || 1)); }
  /* Is he the one that archer q of the other side should aim at? */
  const prey = q => hunted && me && q.s !== me.s && !me.up && Math.random() < ARCHER.notice.share && danger.reduce((n, a) => n + (!a.hurt && a.t > war.t ? 1 : 0), 0) < ARCHER.notice.most ? me : null;
  function watch(m, dt) {
    const S = ARCHER.notice, gone = spot && Math.hypot(m.x - spot.x, m.z - spot.z) > S.spot; seen = Math.max(0, seen - dt * (gone ? S.move : down(m) ? S.hide : S.cool));
    if (!hunted && seen >= 1) { const n = live[1 - m.s].filter(q => MEN[q.t].shot && !q.dead && !q.up && !q.e && Math.hypot(q.x - m.x, q.z - m.z) < war.farOf(q, m) + S.far).length; if (n > 1) { hunted = true; news.push('seen'); } else seen = .9; } else if (hunted && seen < S.off) { hunted = false; news.push('unseen'); }
  }

  // ---------- arrows ----------
  const kinds = m => { const g = MEN[m.t].shot; return !g || g.fire || [14, 28, 52].includes(m.t) ? ['plain'] : g.burn ? ['plain', 'heavy'] : QUIVER; };
  const left = (m, k) => k === 'plain' ? Infinity : (m.quiver ??= { ...ARCHER.quiver })[k];
  const loaded = m => m.nocked && left(m, m.nocked) > 0 && kinds(m).includes(m.nocked) ? m.nocked : 'plain';
  function turn(m) { const l = kinds(m).filter(k => left(m, k) > 0); if (l.length < 2) return false; m.nocked = l[(l.indexOf(loaded(m)) + 1) % l.length]; return true; }
  /* What the arrow on the string does to an arrow object, and one less in the quiver. */
  function dress(m, a) { const k = loaded(m); if (k === 'plain') return a; m.quiver[k]--; if (k === 'fire') return Object.assign(a, { burn: ARCHER.warm }); const H = ARCHER.heavy; return Object.assign(a, { burn: 0, heavy: 1, size: 1.25, k: a.k * H.hit }); }
  const speed = m => loaded(m) === 'heavy' ? ARCHER.heavy.fast : 1;

  // ---------- stones ----------
  /* Those at the foot of the wall he stands on. */
  const below = m => live[1 - m.s].filter(q => !q.dead && !q.up && !q.deep && !q.on && !q.air && q.y < m.y - ARCHER.stone.drop && q.y > m.y - 13 && Math.hypot(q.x - m.x, q.z - m.z) < ARCHER.stone.reach + (m.on ? .8 : 0) && !(q.k >= N && !q.hop && nav.kind[q.k - N] === GATE));
  const ready = m => (high(m) || m.post) && !(war.t < rest);
  /* Throws one. Returns '' or why not. */
  function toss(m) {
    if (!high(m) && !m.post) return 'You need to be up on a wall, a gate or a tower to drop a stone.'; if (war.t < rest) return ''; const l = below(m); if (!l.length) return 'Nobody stands below you here.'; rest = war.t + ARCHER.stone.every; const sa = Math.sin(m.look), ca = Math.cos(m.look); let q = null, b = -1e9;
    for (const o of l) { const x = o.x - m.x, z = o.z - m.z, d = Math.hypot(x, z) || 1; let v = (x * sa + z * ca) / d * 1.5 + (o.hop ? 1 : 0) + (worth(o) ? .8 : 0); for (const p of l) if (p !== o && Math.hypot(p.x - o.x, p.z - o.z) < .9) v += .6; if (v > b) { b = v; q = o; } }
    const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz) || 1, x = m.x + dx / d * Math.min(1, d * .5), z = m.z + dz / d * Math.min(1, d * .5), y = m.y + 1; m.lunge = 1; war.rampart.hurl({ x, y, z, to: q, s: m.s, by: m, tell(n, k) { news.push(k ? 'stonekill' : n ? 'stone' : 'miss'); for (let i = 0; i < k; i++) did('down', q, 'stone'); if (n) did('stone', q, n); } }); shot(m); return '';
  }

  /* One step. */
  function tick(m, dt) { m.bent = m.duck ? Math.min(1, (m.bent || 0) + dt / ARCHER.duck.time) : Math.max(0, (m.bent || 0) - dt / ARCHER.duck.time); watch(m, dt); if (danger.length) danger = danger.filter(q => q.t > war.t - .25); }
  function take(m) { me = m; spot = null; seen = rest = 0; hunted = false; danger = []; if (m) { m.duck = false; m.bent = 0; } }
  const clear = m => { m.duck = false; m.bent = 0; if (m === me) me = null; hunted = false; danger = []; };
  return { down, hidden, shelter, pace, alarm, felt, past, shot, prey, kinds, left, loaded, turn, dress, speed, below, ready, toss, tick, take, clear, get danger() { return danger; }, get hunted() { return hunted; }, get seen() { return seen; }, get rest() { return Math.max(0, rest - war.t); } };
}
