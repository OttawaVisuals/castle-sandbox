// Castle sandbox: short goals for the man you play yourself: "Stop the ram", "Hold this wall for 30 seconds". Each is picked from what is going on around him at that moment.
// One that is reached gives him back some health and arrows. Nothing is lost if he does not manage: after a while, or when it makes no sense any more, the next one comes. Numbers: GOALS in units.js.
import { MEN, GOALS } from './units.js';
import { N, WALK, nav } from './paths.js';
import { worth } from './archer.js';

const cart = q => q.dead ? q.was : q.e;   // the engine he pushes, or pushed when he fell
const any = l => l[Math.random() * l.length | 0], far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), people = n => n === 1 ? '1 man' : `${n} men`;
const RAM = 1, LAD = 0, TOW = 7, NAME = { 1: 'ram', 2: 'catapult', 3: 'catapult', 7: 'siege tower' };

/* `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers, news: for the view. bow: what archer.js knows of his arrows and stones. */
export function createGoals(A, war, h, news, bow, arms) {
  const { live } = h; let g = null /* the one he has: { id, text, need, n, left seconds or null, did(what, who, how) how much that counts, tick(m, dt) true = done, null = makes no sense any more, wants(q) is he one of those it is about? } */, rest = GOALS.first, old = [], count = 0, age = 0;
  const high = m => !!m.on || (m.k >= N && nav.kind[m.k - N] === WALK), up = q => !q.dead && !q.up && !q.air;
  const drop = (id, text, need, wants, more) => ({ id, text, need, wants, did: (what, q) => what === 'down' && wants(q) ? 1 : 0, ...more });
  /* Everything that makes sense right now. bowman: he shoots. */
  function choices(m, bowman) {
    const l = [], foes = live[1 - m.s].filter(up), range = bowman ? 42 : 20, near = foes.filter(q => far(q, m) < range), close = foes.filter(q => far(q, m) < 11), defends = !war.attacks(m.s);
    const engines = A.eng.list.filter(e => e.s !== m.s && !e.dead && !e.fire && e.crew.length && far(e, m) < range + 8);
    const chief = any(near.filter(q => MEN[q.t].hero || MEN[q.t].aid)); if (chief) l.push({ id: 'chief', text: `Bring down the ${MEN[chief.t].n.toLowerCase()}`, need: 1, wants: q => q === chief, did: (what, q) => what === 'down' && q === chief ? 1 : 0, tick: () => chief.dead ? null : 0 });
    if (bowman) {
      const ram = engines.find(e => e.kind === RAM), tow = engines.find(e => e.kind === TOW), lads = engines.filter(e => e.kind === LAD), gone = e => () => e.fire || e.dead ? null : 0;
      if (defends && ram) l.push(drop('ram', 'Stop the ram: drop its crew', 3, q => cart(q) === ram, { tick: gone(ram) }), drop('ram', 'Stop the ram: drop its crew', 3, q => cart(q) === ram, { tick: gone(ram) })); if (defends && tow) l.push(drop('tower', 'Stop the siege tower: drop its crew', 4, q => cart(q) === tow, { tick: gone(tow) })); if (defends && lads.length) l.push(drop('ladder', 'Drop the ladder carriers', 3, q => cart(q)?.kind === LAD));
      const burn = engines.find(e => NAME[e.kind] && e.kind !== RAM); if (burn && bow.left(m, 'fire') > 3 && bow.kinds(m).includes('fire')) l.push({ id: 'fire', text: `Set the ${NAME[burn.kind]} on fire with fire arrows`, need: 1, wants: q => q.e === burn || q === burn, did: (what, e) => what === 'lit' && e === burn ? 1 : 0, tick: gone(burn) });
      if (near.length > 5) l.push({ id: 'heads', text: 'Head shots', need: 3, wants: () => false, did: (what, q, how) => what !== 'down' && how === 'head' ? 1 : 0 }, { id: 'row', text: 'Hits in a row without a miss', need: 4, wants: () => false, did(what) { if (what === 'miss') this.n = 0; return what === 'hit' ? 1 : 0; } });
      if (high(m) && bow.below(m).length > 2) l.push({ id: 'stone', text: 'Hit men at the foot of the wall with stones', need: 3, wants: () => false, did: (what, q, n) => what === 'stone' ? n : 0 });
      if (!defends && near.filter(q => high(q) || q.post).length > 3) l.push(drop('walls', 'Clear the walls: drop men up there', 3, q => high(q) || q.post));
      if (defends && high(m) && !m.on && close.length > 3) { const k = nav.comp[m.k], name = 'Hold this wall'; if (!foes.some(q => !q.hop && q.k >= N && nav.comp[q.k] === k)) l.push({ id: 'hold', text: name, need: 0, left: GOALS.hold, tick(p, dt) { if (p.on || p.k < 0 || nav.comp[p.k] !== k) return (this.away = (this.away || 0) + dt) > 8 ? null : 0; this.away = 0; const on = live[1 - p.s].filter(q => up(q) && !q.hop && q.k >= N && nav.comp[q.k] === k).length; this.text = on ? `${name}: drive ${people(on)} off it` : name; if (!on) this.left -= dt; return this.left <= 0; }, wants: q => q.k >= N && !q.hop && nav.comp[q.k] === k }); }
    } else {
      if (close.length > 4) l.push({ id: 'quick', text: 'Bring men down in 30 seconds', need: 4, left: 30, wants: () => false, did: what => what === 'down' ? 1 : 0, tick(p, dt) { this.left -= dt; return this.left <= 0 ? null : 0; } });
      if (close.length > 1) l.push({ id: 'block', text: 'Block at the right moment', need: 2, wants: q => !!q.lift, did: what => what === 'perfect' ? 1 : 0 }, { id: 'kick', text: 'Kick men over', need: 3, wants: () => false, did: what => what === 'kick' ? 1 : 0 });
      if (high(m) && close.some(q => high(q))) l.push({ id: 'off', text: 'Kick a man off the wall', need: 1, wants: () => false, did: what => what === 'off' ? 1 : 0 });
      if (close.length > 3) { const at = { x: m.x, z: m.z }; l.push({ id: 'ground', text: 'Hold this place', need: 0, left: GOALS.hold * .7, wants: () => false, tick(p, dt) { const d = far(p, at); this.text = d > GOALS.near ? 'Hold this place: go back' : 'Hold this place'; if (d > GOALS.near) return (this.away = (this.away || 0) + dt) > 8 ? null : 0; this.away = 0; this.left -= dt; return this.left <= 0; } }); }
      if (!defends && !high(m) && nav.hops.size) l.push({ id: 'up', text: 'Get up on the wall', need: 0, wants: () => false, tick: p => high(p) });
    }
    if (arms.held) { const k = arms.held.kind, n = near.length + close.length, one = (id, text, need) => l.unshift({ id, tool: 1, text, need: 1, wants: () => false, did: (what, q, how, tool) => what === 'many' && how >= need && tool === id ? 1 : 0 }); if (n > 8) k === 4 ? one('bolt', 'Two men down with one bolt', 2) : k === 5 ? one('stone', 'Two men down with one stone', 2) : one('oil', 'Three men down with one pot of oil', 3);
      return l.filter(q => q.tool); }
    return l;
  }
  function next(m, bowman) { const l = choices(m, bowman), fresh = l.filter(q => !old.includes(q.id)); if (!l.length || (!fresh.length && l.length < 2 && old.at(-1) === l[0].id)) { rest = 3; return; } g = { n: 0, left: null, ...any(fresh.length ? fresh : l) }; age = 0; old.push(g.id); if (old.length > 3) old.shift(); news.push('goal'); }
  function win(m) { const full = MEN[m.t].hp, more = Object.entries(m.quiver || {}); m.hp = Math.min(full, (m.hp ?? full) + full * GOALS.heal); for (const [k, n] of more) m.quiver[k] = n + GOALS.arrows; count++; g = null; rest = GOALS.rest; news.push('goaldone'); h.reached(); }
  /* What he did: 'down' with who fell, 'hit', 'miss', 'stone', 'lit', 'perfect', 'kick', 'off'. */
  let him = null, tool = null /* the weapon he works */; function did(what, q, how, tool) { if (!g || !him) return; const n = g.did?.(what, q, how, tool) || 0; if (!n) return; g.n += n; age = 0; if (g.n >= g.need) win(him); }
  function tick(m, dt, bowman) {
    him = m; if (arms.held !== tool) { tool = arms.held; if (g && (tool || g.tool)) { g = null; rest = 1; news.push('goalgone'); } } if (!g) { if ((rest -= dt) <= 0) next(m, bowman); return; } age += dt; const r = g.tick?.(m, dt); if (r) return win(m); if (r === null || age > GOALS.most) { g = null; rest = GOALS.rest * .6; news.push('goalgone'); }
  }
  const clear = () => { g = him = tool = null; rest = GOALS.first; old = []; count = age = 0; };
  return { did, tick, clear, worth, get now() { return g; }, get count() { return count; }, drop() { if (g) { g = null; rest = GOALS.rest; news.push('goalgone'); } },
    /* The line on the screen. */ get line() { return !g ? '' : g.text + (g.need > 1 ? `: ${g.n} of ${g.need}` : '') + (g.left !== null && g.left !== undefined ? `: ${Math.max(0, Math.ceil(g.left))} s` : ''); }, wants: q => !!g?.wants(q) };
}
