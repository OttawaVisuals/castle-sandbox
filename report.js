// Castle sandbox: what happened in a battle, and why it ended the way it did. createBook is the battle's half: who brought down whom and with what, and the moments that mattered.
// createReport shows it when the battle is over, and "Your men": your own archer and fighter (own.js), their ranks and the gifts you pick for them.
import { MEN } from './units.js';
import { ENAMES } from './engines.js';
import { N, WALK, nav } from './paths.js';
import { GIFTS, RANKS } from './own.js';

/* The moments worth telling, out of what is said during the battle: how it is found, how much it matters (1 to 5). Only the first time each. */
const TURNS = [[/gate is broken/, 5], [/back door is broken/, 5], [/gate from inside/, 5], [/drawbridge is down/, 4], [/siege tower is at the wall/, 4], [/breaks into the keep/, 4], [/takes the keep\b/, 5], [/breaks and runs/, 4], [/are at your banner/, 4], [/'s ladder is up/, 3], [/takes the outer tower/, 3], [/falls back/, 3], [/party is back/, 3], [/^Ambush/, 2], [/lost a (ram|siege tower|catapult|fire catapult)/, 2], [/bell/, 1], [/hidden pits/, 1]];
const CAUSE = { hand: 'swords, axes and spears', arrow: 'arrows', bolt: 'scorpion bolts', stone: 'stones', oil: 'hot oil', fire: 'fire', fall: 'falls', pit: 'hidden pits', stakes: 'stakes', magic: 'magic', powder: 'powder', bridge: 'the drawbridge', tower: 'the siege tower', self: 'their own powder' };
const an = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n.toLowerCase(), people = n => n === 1 ? '1 man' : `${n} men`, clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, top = m => [...m].sort((a, b) => b[1] - a[1]);

/* `A` is what army.js shares, `war` the battle. */
export function createBook(A, war) {
  let by, cause, notes, first, gate, best, played, size, star;
  function clear() { by = [new Map(), new Map()] /* what each side brought down, by who did it: a kind of soldier, or 100 + a kind of engine */; cause = [new Map(), new Map()] /* what each side's men fell to */; notes = []; first = gate = best = star = null; played = []; size = [0, 0]; } clear();
  const count = () => [0, 1].map(s => A.men.reduce((n, m) => n + (m.s === s && !m.dead), 0)), add = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  /* Man m died. k: of what, who: the man or the engine that did it, if anybody. */
  function fell(m, k = 'other', who) { add(cause[m.s], k); if (!who || who.s === m.s) return; who.kills = (who.kills || 0) + 1; if (who.kills > (star?.n || 0)) star = { n: who.kills, who, t: who.t === undefined || who.crew ? 100 + who.kind : who.t, s: who.s }; add(by[who.s], who.t === undefined || who.crew ? 100 + who.kind : who.t); if (who.crew && who.hand) who.hand.kills = (who.hand.kills || 0) + 1; }
  function note(text) { const i = TURNS.findIndex(q => q[0].test(text)); if (i < 0) return; if (i < 3 && !gate) gate = { t: war.t, left: count(), inside: i === 2, back: i === 1 }; const old = notes.find(q => q.i === i); if (!old) notes.push({ i, t: war.t, w: TURNS[i][1], text: text.split(/(?<=[.!])\s/)[0].replace('!', '.') }); }
  /* The first enemies are in. l: who they are. */
  function inside(l) { if (first) return; const up = l.filter(q => q.k >= N && nav.kind[q.k - N] === WALK).length, open = A.w.objs.filter(o => (o.t === 'gate' || o.t === 'postern') && o.br), ladder = [...nav.hops.values()].some(q => q.some(e => e.e)); first = { t: war.t, left: count(), way: up >= l.length / 2 && (ladder || !open.length) ? 'over the wall' : open.length ? open.some(o => o.t === 'gate') ? 'through the broken gate' : 'through the back door' : war.holder >= 0 && ladder ? 'over the wall' : 'through a hole in the wall' }; }
  /* What the man you play did: the best of it is told. */
  function deed(m, what, q, how, tool) {
    let v = 0, text = ''; const much = q ? (MEN[q.t].hero ? 30 : q.big ? 16 : 0) : 0; if (what === 'down' && q) {
      const d = Math.round(Math.hypot(q.x - m.x, q.z - m.z)), name = MEN[q.t].hero ? 'the ' + MEN[q.t].n.toLowerCase() : an(MEN[q.t].n); if (how === 'arrow' || how === 'head') { v = d + much + (how === 'head' ? 9 : 0); text = `${how === 'head' ? 'Head shot on' : 'Shot'} ${name} at ${d} steps`; } else if (how === 'kick') { v = 12 + much; text = `Kicked ${name} to his death`; } else if (how === 'blow') { v = MEN[q.t].hp / 12 + much; text = `Cut down ${name}`; } else if (how === 'stone') { v = 8 + much; text = `Dropped a stone on ${name}`; } else if (how === 'bolt') { v = d * .7 + much; text = `Pinned ${name} with a bolt at ${d} steps`; }
    } else if (what === 'many' && how > 1) { v = 13 * how; text = `${people(how)} ${{ bolt: 'with one bolt', stone: 'with one stone', oil: 'with one pot of oil' }[tool] || 'under the drawbridge'}`; } if (v > (best?.v || 0)) best = { v, text };
  }
  /* You play m: remembered, so the report can tell what he did. */
  const play = m => { if (!played.includes(m)) played.push(m); };
  function begin() { clear(); size = count(); }
  return { begin, fell, note, inside, deed, play, get data() { return { by, cause, notes, first, gate, best, played, size, star }; } };
}

/* The reason in two sentences. r: the result of the battle, b: the book, S: what the sides are called, mine: the side you defend with in a wave, or -1. */
export function reason(r, b, S, has) {
  const s = r.holder, a = 1 - s, of = v => has.wave ? v === 1 ? 'your' : `the enemy's` : `${S[v]}'s`, fell = v => { const l = top(b.cause[v]), n = l.reduce((x, q) => x + q[1], 0); return l.length && n > 2 && CAUSE[l[0][0]] ? `${l[0][1] > n * .5 ? 'Most' : 'Many'} of ${of(v)} men fell to ${CAUSE[l[0][0]]} (${l[0][1]} of ${n}).` : ''; };
  if (r.winner === -3) return ['You stopped the battle.']; if (s < 0) return [r.winner >= 0 ? fell(1 - r.winner) : 'Both sides were used up.'].filter(Boolean);
  const in1 = b.first, out = []; if (r.winner !== a) {
    out.push(!in1 ? b.gate ? `The gate broke at ${clock(b.gate.t)}, but nobody got past it.` : 'Nobody got in.' : `${S[a]} got in ${in1.way} at ${clock(in1.t)} with ${people(in1.left[a])} of ${b.size[a]}. That was not enough.`); out.push(fell(a)); return out.filter(Boolean);
  }
  const way = b.gate && !b.gate.inside && (!in1 || b.gate.t < in1.t + 5) ? { ...b.gate, way: b.gate.back ? 'through the back door' : 'through the gate' } : in1; if (way) out.push(`${S[a]} came in ${way.way} at ${clock(way.t)}: ${people(way.left[a])} against ${of(s)} ${way.left[s]}.`); out.push(fell(s));
  const arrows = b.cause[s].get('arrow') || 0, all = [...b.cause[s].values()].reduce((x, n) => x + n, 0) || 1; let tip = ''; if (way?.way === 'through the gate') tip = !has.oil ? 'hot oil above the gate' : !has.mason ? 'a mason behind the gate' : !has.lift ? 'a drawbridge in front of the gate' : 'a second gate behind the first'; else if (way?.way === 'over the wall') tip = has.tall ? 'more men with shields on the wall they climbed' : 'a tall wall where they climbed'; else if (way?.way === 'through a hole in the wall') tip = 'a small catapult of your own, to hit theirs'; else if (way) tip = 'a few guards at the back door'; if (arrows > all * .5) tip = has.gallery ? 'shield bearers beside your archers' : 'covered galleries on the walls'; if (tip) out.push(`Next time, try ${tip}.`); return out.filter(Boolean);
}

/* The page's half. h: own (own.js), SIDES, things() what the castle has, busy() a battle is on, say. */
export function createReport(h) {
  const $ = id => document.getElementById(id), { own } = h, el = (t, c, text) => { const e = document.createElement(t); if (c) e.className = c; if (text !== undefined) e.textContent = text; return e; }, name = k => k > 99 ? ENAMES[k - 100] : MEN[k].n;
  /* The three gifts for a new rank. after: what to do once one is picked. */
  function gifts(k, after) {
    const l = own.offer(k), p = own.get(k), box = el('div', 'gifts'); if (!l) return null; box.append(el('p', 'ask', `${p.name} is now ${RANKS[p.rank].toLowerCase()}. Pick one${p.due > 1 ? ` (${p.due} left)` : ''}:`)); const row = el('div', 'pick'); for (const g of l) { const b = el('button'), n = p.gifts[g] || 0; b.append(el('b', '', GIFTS[g].n + (n ? ` ${n + 1}` : '')), el('span', '', GIFTS[g].d)); b.onclick = () => { own.pick(k, g); h.say(`${p.name}: ${GIFTS[g].n.toLowerCase()}. ${GIFTS[g].d}.`); badge(); after(); }; row.append(b); } box.append(row); return box;
  }
  const badge = () => { const n = own.due, b = $('mymen'); b.textContent = n ? `Your men (${n})` : 'Your men'; b.classList.toggle('new', n > 0); b.disabled = h.busy(); };
  const list = p => Object.entries(p.gifts).map(([g, n]) => GIFTS[g].n + (n > 1 ? ` ${n}` : '')).join(', ');

  // ---------- after the battle ----------
  let last = null; function show(r, b, title, wave) {
    last = [r, b, title, wave]; const box = $('report'), why = reason(r, b, wave ? ['The enemy', 'Blue'] : h.SIDES, { ...h.things(), wave }); box.replaceChildren(); const head = el('div', 'head'), x = el('button', 'key', 'Close'); head.append(el('h2', '', title), x); x.onclick = hide; box.append(head); for (const t of why) box.append(el('p', '', t));
    const l = b.notes.sort((a, c) => c.w - a.w || a.t - c.t).slice(0, 5).sort((a, c) => a.t - c.t); if (l.length) { box.append(el('h3', '', 'Turning points')); const t = el('table'); for (const q of l) { const tr = el('tr'); tr.append(el('td', 'time', clock(q.t)), el('td', '', q.text)); t.append(tr); } box.append(t); }
    const rows = [1, 0].map(s => [s, top(b.by[s]).slice(0, 3)]).filter(q => q[1].length); if (rows.length) { box.append(el('h3', '', 'Who did the most')); const t = el('table'); for (const [s, q] of rows) { const tr = el('tr'), th = el('td', 'side'); th.append(el('i', 'dot s' + s), h.SIDES[s]); tr.append(th, el('td', '', q.map(([k, n]) => `${name(k).replace(/^./, c => c.toUpperCase())} ${n}`).join(', '))); t.append(tr); } if (b.star?.n > 1) { const q = b.star, tr = el('tr'); tr.append(el('td', 'side', 'Best one'), el('td', '', `${b.played.includes(q.who) ? 'You' : name(q.t).replace(/^./, c => c.toUpperCase())} (${h.SIDES[q.s]}), ${q.n} down`)); t.append(tr); } box.append(t); }
    const n = b.played.reduce((a, m) => a + (m.kills || 0), 0), mine = [...own.lost.map(q => `${q.name} the ${q.kind} has fallen${q.battles ? '' : ' in his first battle'}: ${RANKS[q.rank].toLowerCase()}, ${q.battles ? `${q.battles} ${q.battles === 1 ? 'battle' : 'battles'} behind him, ` : ''}${q.downs} down. ${own.get(q.kind).name}, a recruit, takes his place in the next battle.`), ...own.grown.map(q => { const p = own.get(q.kind), next = own.toNext(q.kind); return `${p.name} the ${q.kind} lives: ${q.xp} ${q.xp === 1 ? 'point' : 'points'}${q.up ? '' : next ? `, ${next} more for the next rank` : ''}.`; })];
    if (b.played.length && (n || mine.length)) { box.append(el('h3', '', 'You')); box.append(el('p', '', `${n} brought down.${b.best ? ` Best: ${b.best.text.replace(/^./, c => c.toLowerCase())}.` : ''}`)); for (const t of mine) box.append(el('p', '', t)); for (const k of own.KINDS) { const g = own.grown.some(q => q.kind === k) && gifts(k, () => show(...last)); if (g) box.append(g); } } badge(); box.hidden = false; box.scrollTop = 0;
  }
  function hide() { $('report').hidden = true; }

  // ---------- your men ----------
  function men() {
    const box = $('menlist'); box.replaceChildren(); for (const k of own.KINDS) {
      const p = own.get(k), q = el('section'), i = el('input'), d = el('div', 'who'); i.value = p.name; i.maxLength = 18; i.setAttribute('aria-label', `Name of your ${k}`); i.onchange = () => { i.value = own.name(k, i.value); }; d.append(i, el('span', '', `your ${k}`)); q.append(d); const next = own.toNext(k); q.append(el('p', '', `${RANKS[p.rank]}. ${p.battles} ${p.battles === 1 ? 'battle' : 'battles'}, ${p.downs} down.${next ? ` ${next} ${next === 1 ? 'point' : 'points'} to ${RANKS[p.rank + 1].toLowerCase()}.` : ''}`));
      const bar = el('div', 'bar'), fill = el('i'); fill.style.width = `${own.share(k) * 100}%`; bar.append(fill); q.append(bar); if (Object.keys(p.gifts).length) q.append(el('p', '', `Gifts: ${list(p)}.`)); const g = gifts(k, men); if (g) q.append(g); box.append(q);
    }
    const gone = own.gone; if (gone.length) { const q = el('section'), t = el('table'); q.append(el('h3', '', 'Fallen')); for (const p of gone) { const tr = el('tr'); tr.append(el('td', '', p.name), el('td', '', `${RANKS[p.rank]} ${p.kind}`), el('td', '', `${p.battles} ${p.battles === 1 ? 'battle' : 'battles'}, ${p.downs} down`)); t.append(tr); } q.append(t); box.append(q); } badge();
  }
  $('mymen').onclick = () => { $('mymen').blur(); men(); $('men').showModal(); }; $('menclose').onclick = () => $('men').close(); badge();
  return { show, hide, badge, get open() { return !$('report').hidden; } };
}
