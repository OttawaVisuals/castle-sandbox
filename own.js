// Castle sandbox: your own archer and your own fighter. The first man of each kind you play in a battle is him: he has a name, and gains a rank when he has done and lived through enough. With each rank you pick
// one of three gifts for him. If he falls he is gone for good, and a recruit takes his place. Kept in this browser (castle.me), for all maps together. Numbers: OWN in units.js. The page's half is in report.js.
import { MEN, OWN, ARCHER, PLAYER } from './units.js';

const KEY = 'castle.me', NAMES = ['Wat', 'Osric', 'Hob', 'Godric', 'Bryn', 'Cade', 'Rowan', 'Ivo', 'Piers', 'Hamo', 'Sweyn', 'Brand', 'Merek', 'Aldous', 'Gareth', 'Colm', 'Edric', 'Tobin', 'Ralf', 'Stig'];
export const RANKS = ['Recruit', 'Trained', 'Seasoned', 'Veteran', 'Sergeant', 'Master', 'Champion', 'Legend'];
/* n: its name, d: what it does, for: a archer, f fighter, most: how often he can take it. The rest is what it changes, each time again. */
export const GIFTS = {
  tough: { n: 'Tough', d: 'A fifth less harm from everything', for: 'af', most: 3, take: .8 },
  strong: { n: 'Strong arm', d: 'Hits 20% harder', for: 'af', most: 3, hit: 1.2 },
  quick: { n: 'Quick hands', d: 'Ready to shoot 15% sooner', for: 'a', most: 3, load: .85 },
  blade: { n: 'Fast blade', d: 'Strikes 15% faster', for: 'f', most: 3, cool: .85 },
  light: { n: 'Light feet', d: 'Walks 12% faster', for: 'af', most: 2, pace: 1.12 },
  quiver: { n: 'Full quiver', d: '5 more fire arrows and 5 more heavy ones', for: 'a', most: 3, quiver: 5 },
  sly: { n: 'Hard to spot', d: 'Their archers need much longer to notice him', for: 'a', most: 2, sly: 1.6 },
  shield: { n: 'Sure shield', d: 'A third more time for the perfect block', for: 'f', most: 2, shield: 1.35 },
  step: { n: 'Nimble', d: 'The quick step is ready again sooner', for: 'f', most: 2, step: .7 },
  wrap: { n: 'Bandages', d: 'Once in a battle: half his health back', for: 'af', most: 3, wraps: 1 },
  crew: { n: 'Weapon master', d: 'Castle weapons load 25% faster in his hands', for: 'af', most: 2, crew: 1.25 },
};
const SUM = new Set(['quiver', 'wraps']), any = l => l[Math.random() * l.length | 0];

/* `war` the battle, fights(m): does he fight hand to hand, news: for the view. */
const TOOLS = new Set(['bolt', 'weapon', 'bridge']);
export function createOwn(war, fights, news) {
  let data = null; const KINDS = ['archer', 'fighter'], here = { archer: null, fighter: null } /* in this battle: { m the man, t seconds you played him, xp, downs } */; let lost = [] /* who fell in this battle */, grown = [] /* who gained something at its end */;
  const fresh = kind => { const used = new Set([...(data?.gone || []).map(q => q.name), ...KINDS.map(k => data?.[k]?.name)]), free = NAMES.filter(n => !used.has(n)); return { kind, name: any(free.length ? free : NAMES), xp: 0, rank: 0, due: 0, gifts: {}, offer: null, battles: 0, downs: 0 }; };
  function load() { try { data = JSON.parse(localStorage.getItem(KEY)); } catch { data = null; } if (!data || typeof data !== 'object') data = {}; if (!Array.isArray(data.gone)) data.gone = []; for (const k of KINDS) { const p = data[k]; data[k] = p && typeof p.name === 'string' && p.rank >= 0 ? { ...fresh(k), ...p, gifts: Object.fromEntries(Object.entries(p.gifts || {}).filter(([g]) => GIFTS[g])) } : fresh(k); } }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* no room: then he is only as good as this visit */ } };
  load();
  /* What all his gifts together change. */
  function sum(p) { const g = {}; for (const [id, n] of Object.entries(p.gifts)) for (const [k, v] of Object.entries(GIFTS[id])) if (typeof v === 'number' && k !== 'most') g[k] = SUM.has(k) ? (g[k] || 0) + v * n : (g[k] || 1) * v ** n; return g; }
  const kindOf = m => fights(m) ? 'fighter' : 'archer', full = m => MEN[m.t].hp;

  // ---------- in a battle ----------
  /* You start to play man m. The first of his kind in this battle is your own; true if this is him. If he falls, the new one waits for the next battle. */
  function attach(m) { const k = kindOf(m), q = here[k]; if (q) return q.m === m; if (m.own) return false; const p = data[k], g = sum(p); here[k] = { m, t: 0, xp: 0, downs: 0 }; m.own = k; m.gift = g; m.wraps = g.wraps || 0; if (g.quiver) { m.quiver ??= { ...ARCHER.quiver }; for (const a in m.quiver) m.quiver[a] += g.quiver; } return true; }
  /* The man who is your own of that kind in this battle, if he lives. */
  const man = fight => { const q = here[fight ? 'fighter' : 'archer']; return q && !q.m.dead ? q.m : null; };
  const who = m => m?.own ? data[m.own] : null, title = m => { const p = who(m); return p ? `${p.name}, ${RANKS[p.rank].toLowerCase()} ${MEN[m.t].n.toLowerCase()}` : MEN[m.t].n; };
  function did(m, what, q, how) { const e = m?.own && here[m.own]; if (!e || e.m !== m) return; if (what === 'down') { e.downs++; e.xp += (q && (MEN[q.t].hero || q.big) ? OWN.chief : OWN.down) * (TOOLS.has(how) ? OWN.tool : 1); } else if (what === 'goal') e.xp += OWN.goal; }
  /* Every step while you play him. Out of harm for a while he recovers by himself, but not all the way. */
  function tick(m, dt) { const e = m.own && here[m.own], [wait, pace, most] = PLAYER.rest; if (e && e.m === m) e.t += dt; if (war.t - (m.sore ?? -99) > wait && m.hp < full(m) * most) m.hp = Math.min(full(m) * most, m.hp + full(m) * pace * dt); if (m.mend > 0) { const n = Math.min(m.mend, full(m) * OWN.wrap / OWN.bind * dt); m.mend -= n; m.hp = Math.min(full(m), (m.hp ?? full(m)) + n); } }
  /* He puts a bandage on. Returns '' or why not. */
  function bind(m) { if (!(m.wraps > 0)) return m.own && data[m.own].gifts.wrap ? 'No bandages left in this battle.' : 'He has no bandages. They are one of the gifts for a new rank.'; if (m.mend > 0) return ''; if ((m.hp ?? full(m)) > full(m) * .95) return 'You are not hurt.'; m.wraps--; m.mend = full(m) * OWN.wrap; news.push({ say: 'Bandaged', good: true }); return ''; }
  const better = (a, b) => b.rank - a.rank || b.downs - a.downs;
  /* He is dead: his name goes on the list, and somebody new takes his place. */
  function fell(m) { const k = m.own, p = data[k], e = here[k]; if (!p || e?.m !== m) return; const q = { name: p.name, kind: k, rank: p.rank, battles: p.battles, downs: p.downs + e.downs }; data.gone = [...data.gone, q].sort(better).slice(0, OWN.list); lost.push(q); data[k] = fresh(k); here[k] = null; save(); }
  /* The battle is over. won: the side that won, or -1. */
  function end(won, stopped) {
    for (const k of KINDS) { const e = here[k]; here[k] = null; if (!e || e.m.dead) continue; const p = data[k], long = e.t >= OWN.least && !stopped, was = p.rank, xp = Math.round(e.xp) + (long ? OWN.lived + (e.m.s === won ? OWN.won : 0) : 0); if (!xp && !long) continue; p.xp += xp; p.downs += e.downs; if (long) p.battles++; while (p.rank < RANKS.length - 1 && p.xp >= OWN.need[p.rank + 1]) { p.rank++; p.due++; } grown.push({ kind: k, xp, up: p.rank - was, downs: e.downs }); save(); }
  }
  function begin() { here.archer = here.fighter = null; lost = []; grown = []; }

  // ---------- gifts ----------
  /* The three he can choose from: they stay the same until one is picked. */
  function offer(k) { const p = data[k]; if (!p.due) return null; const l = Object.keys(GIFTS).filter(g => GIFTS[g].for.includes(k[0]) && (p.gifts[g] || 0) < GIFTS[g].most); if (!l.length) { p.due = 0; save(); return null; } if (!p.offer || p.offer.some(g => !l.includes(g))) { p.offer = []; while (p.offer.length < Math.min(3, l.length)) { const g = any(l); if (!p.offer.includes(g)) p.offer.push(g); } save(); } return p.offer; }
  function pick(k, g) { const p = data[k]; if (!p.due || !offer(k)?.includes(g)) return false; p.gifts[g] = (p.gifts[g] || 0) + 1; p.due--; p.offer = null; save(); return true; }
  function name(k, v) { v = String(v).trim().slice(0, 18); if (v) { data[k].name = v; save(); } return data[k].name; }
  return { attach, man, who, title, did, tick, bind, fell, end, begin, offer, pick, name, KINDS, get: k => data[k], get gone() { return data.gone; }, get lost() { return lost; }, get grown() { return grown; }, get due() { return KINDS.reduce((n, k) => n + data[k].due, 0); }, here: k => here[k], /* How far he is on the way to the next rank, 0 to 1. */ share: k => { const p = data[k], a = OWN.need[p.rank], b = OWN.need[p.rank + 1]; return b ? Math.max(0, Math.min(1, (p.xp - a) / (b - a))) : 1; }, toNext: k => { const p = data[k]; return p.rank < RANKS.length - 1 ? OWN.need[p.rank + 1] - p.xp : 0; } };
}
