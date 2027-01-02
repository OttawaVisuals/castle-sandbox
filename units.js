// Castle sandbox: what each kind of soldier and each fixed engine is good at. New kinds and styles start with a row here.
/* hp: health. reach: how close he has to be. hurt: damage of one blow, from-to. cool: seconds between blows.
   block: chance that his shield stops a blow from the front (arrows a bit more). arm: share of a blow and of an arrow his armour takes away.
   brace 2: a pike; it reaches chargers sooner and hurts them more. pike: how much harder he hits big ones and riders.
   pace: walking speed. push: how hard he is to shove aside (1 = a man). door: damage to a gate per blow. shot: his arrows (range, damage, seconds between them, speed, spread; pierce: goes through armour, and hurts a man in heavy armour this much more). */
export const MEN = [
  { n: 'Spearman', brace: 1, hp: 100, reach: 1.2, hurt: [24, 42], cool: [1.3, 2], block: .3, arm: [0, 0], pace: 1, door: 5 },
  { n: 'Archer', hp: 65, reach: .9, hurt: [10, 17], cool: [1.3, 2], block: 0, arm: [0, 0], pace: 1, door: 2, shot: { range: 13, hurt: [20, 34], cool: [3, 4.4], fast: 15, slow: 8, off: [.1, .04] } },
  { n: 'Crewman', hp: 70, reach: .9, hurt: [13, 22], cool: [1.3, 2], block: 0, arm: [0, 0], pace: 1, door: 5 },
  { n: 'Knight', hp: 160, reach: 1.05, hurt: [36, 58], cool: [1.5, 2.2], block: .35, arm: [.3, .55], pace: .84, door: 9 },
  { n: 'Crossbowman', hp: 70, reach: .9, hurt: [12, 20], cool: [1.3, 2], block: 0, arm: [0, .1], pace: .95, door: 2, shot: { range: 12, hurt: [42, 62], cool: [6.8, 8.8], fast: 24, slow: 13, off: [.09, .034], pierce: 1.6 } },
  { n: 'Swordsman', hp: 110, reach: .95, hurt: [17, 29], cool: [.9, 1.4], block: .4, arm: [0, .1], pace: 1.04, door: 6 },
  // the fantasy fighters. big: how much wider than a man, tall: how high; big ones stay on the ground (no ladders, stairs or towers). sweep: how many one blow can hit.
  { n: 'Orc', hp: 82, reach: 1, hurt: [19, 32], cool: [1.1, 1.8], block: .12, arm: [0, 0], pace: 1.08, door: 5 },
  { n: 'Armoured orc', hp: 140, reach: 1.1, hurt: [27, 45], cool: [1.3, 1.9], block: .33, arm: [.2, .35], pace: .94, door: 9, push: 1.6 },
  { n: 'Troll', hp: 1500, reach: 1.9, hurt: [60, 110], cool: [2.3, 3.1], block: 0, arm: [.25, .28], pace: .8, door: 70, big: .62, tall: 2.5, sweep: 5, push: 14 },
  { n: 'Elf archer', hp: 75, reach: .95, hurt: [15, 25], cool: [1, 1.6], block: 0, arm: [0, 0], pace: 1.15, door: 2, shot: { range: 18, hurt: [24, 38], cool: [2.5, 3.6], fast: 19, slow: 10, off: [.06, .024] } },
  { n: 'Elf swordsman', hp: 112, reach: 1.1, hurt: [25, 39], cool: [.75, 1.15], block: .36, arm: [.08, .18], pace: 1.18, door: 6 },
  { n: 'Dwarf', hp: 165, reach: 1, hurt: [36, 60], cool: [1.4, 2], block: .36, arm: [.32, .52], pace: .78, door: 11, push: 4 },
  // the Celtic fighters. brace: his spear stops a chariot he faces. low: stays on the ground, like the big ones, but is no bigger than a man. door 0: does nothing to a gate.
  // aid: heals and calls up mist (DRUID). charge: runs people down (RUSH). gait, jab: how much he rocks from side to side as he goes and leans forward when he strikes.
  { n: 'Painted warrior', hp: 92, reach: 1.1, hurt: [27, 45], cool: [.9, 1.4], block: .16, arm: [0, 0], pace: 1.2, door: 7 },
  { n: 'Shield warrior', brace: 1, hp: 102, reach: 1.25, hurt: [21, 35], cool: [1.35, 1.95], block: .38, arm: [0, .05], pace: 1, door: 5 },
  { n: 'Javelin thrower', hp: 72, reach: 1, hurt: [15, 25], cool: [1.2, 1.8], block: .1, arm: [0, 0], pace: 1.15, door: 3, shot: { range: 8.5, hurt: [32, 50], cool: [3.8, 5.4], fast: 14, slow: 8, off: [.08, .035], size: 1.7 } },
  { n: 'Druid', aid: 1, hp: 85, reach: 1.1, hurt: [14, 24], cool: [1.4, 2], block: 0, arm: [0, 0], pace: .98, door: 0 },
  { n: 'War chariot', charge: 'chariot', hp: 430, reach: 1.7, hurt: [32, 54], cool: [1, 1.5], block: 0, arm: [.1, .15], pace: 2, door: 0, big: .66, tall: 1.4, push: 12, gait: .02, jab: .04 },
  { n: 'Antlered giant', hp: 1400, reach: 2, hurt: [60, 105], cool: [2, 2.8], block: 0, arm: [.15, .2], pace: 1, door: 60, big: .6, tall: 2.6, sweep: 5, push: 13 },
  { n: 'Wolf', hp: 46, reach: .85, hurt: [15, 25], cool: [.65, 1.05], block: 0, arm: [0, 0], pace: 1.8, door: 0, low: 1, tall: .6, gait: .05 },
  // the second lot, 19 to 30. torch: may go along on a ride-out though he cannot climb. sap: digs walls down, boom: carries powder, claws: climbs walls without a ladder (breach.js). aid: 'banner' and 'horn' in lead.js, 'mason' in mason.js. fire: he throws fireballs (SPELL). blunt: armour counts this much more against his shots.
  { n: 'Horseman', charge: 'horse', torch: 1, hp: 175, reach: 1.4, hurt: [26, 44], cool: [1.1, 1.6], block: .25, arm: [.15, .25], pace: 2.1, door: 0, big: .34, tall: 1.6, push: 6, gait: .02, jab: .05 },
  { n: 'Pikeman', brace: 2, pike: 1.8, hp: 98, reach: 2.1, hurt: [27, 45], cool: [1.7, 2.4], block: 0, arm: [.1, 0], pace: .95, door: 4 },
  { n: 'Sapper', sap: 1, hp: 90, reach: .95, hurt: [16, 27], cool: [1.3, 2], block: 0, arm: [0, .5], pace: 1.05, door: 14 },
  { n: 'Banner bearer', aid: 'banner', hp: 130, reach: 1, hurt: [14, 24], cool: [1.4, 2], block: .3, arm: [.1, .2], pace: 1, door: 0 },
  { n: 'Goblin', claws: 1, hp: 46, reach: .85, hurt: [14, 24], cool: [.8, 1.3], block: .05, arm: [0, 0], pace: 1.25, door: 3, push: .6 },
  { n: 'Orc archer', hp: 75, reach: 1, hurt: [13, 22], cool: [1.2, 1.9], block: 0, arm: [0, 0], pace: 1.05, door: 3, shot: { range: 11, hurt: [20, 33], cool: [3, 4.5], fast: 14, slow: 8, off: [.14, .055] } },
  { n: 'Wolf rider', charge: 'wolf', hp: 140, reach: 1.25, hurt: [22, 37], cool: [.9, 1.4], block: .15, arm: [.05, .1], pace: 2.15, door: 0, big: .3, tall: 1.4, push: 4, gait: .04, jab: .06 },
  { n: 'Wizard', hp: 80, reach: 1, hurt: [14, 24], cool: [1.4, 2], block: 0, arm: [0, 0], pace: .95, door: 0, shot: { fire: 1, range: 14, hurt: [0, 0], cool: [6.5, 8.5], fast: 13, slow: 13, off: [.2, .05] } },
  { n: 'Powder orc', boom: 1, hp: 62, reach: .9, hurt: [10, 18], cool: [1.3, 2], block: 0, arm: [0, 0], pace: 1.2, door: 0 },
  { n: 'Slinger', hp: 62, reach: .9, hurt: [10, 17], cool: [1.2, 1.8], block: 0, arm: [0, 0], pace: 1.2, door: 2, shot: { blunt: 1.5, range: 12, hurt: [17, 27], cool: [1.9, 2.7], fast: 18, slow: 10, off: [.12, .045], size: .22 } },
  { n: 'Horn blower', aid: 'horn', hp: 95, reach: 1, hurt: [14, 24], cool: [1.3, 2], block: .1, arm: [0, 0], pace: 1.05, door: 0 },
  { n: 'War boar', charge: 'boar', low: 1, hp: 150, reach: .95, hurt: [22, 38], cool: [1, 1.5], block: 0, arm: [.1, .1], pace: 1.75, door: 0, tall: .7, push: 3, gait: .05, jab: .1 },
  { n: 'Mason', aid: 'mason', hp: 85, reach: .95, hurt: [15, 25], cool: [1.3, 2], block: 0, arm: [0, .05], pace: 1.05, door: 0 },   // mends gates, walls and towers (mason.js)
  { n: 'Shield bearer', pavise: 1, hp: 130, reach: .95, hurt: [14, 24], cool: [1.5, 2.2], block: .55, arm: [.1, .3], pace: .95, door: 4, push: 2.5 },   // keeps arrows off those behind him (cover.js)
  // the third lot, 33 to 41: more dwarves and elves, and the king's men (models in kin.js)
  { n: 'Dwarf pikeman', brace: 2, pike: 1.8, hp: 150, reach: 1.9, hurt: [28, 46], cool: [1.8, 2.5], block: 0, arm: [.32, .42], pace: .78, door: 6, push: 3 },
  { n: 'Dwarf crossbowman', hp: 120, reach: .9, hurt: [20, 34], cool: [1.4, 2], block: 0, arm: [.3, .5], pace: .76, door: 5, push: 2.5, shot: { range: 11.5, hurt: [44, 66], cool: [7, 9.2], fast: 24, slow: 13, off: [.1, .036], pierce: 1.6 } },
  { n: 'Boar rider', charge: 'tusker', torch: 1, hp: 240, reach: 1.35, hurt: [32, 52], cool: [1.2, 1.7], block: .2, arm: [.28, .4], pace: 1.75, door: 0, big: .36, tall: 1.5, push: 8, gait: .03, jab: .07 },
  { n: 'Elf spearman', brace: 1, hp: 108, reach: 1.45, hurt: [25, 40], cool: [1, 1.5], block: .38, arm: [.08, .18], pace: 1.15, door: 5 },
  { n: 'Elk rider', charge: 'elk', torch: 1, hp: 195, reach: 1.5, hurt: [28, 44], cool: [.95, 1.4], block: .15, arm: [.12, .2], pace: 2.25, door: 0, big: .36, tall: 1.9, push: 7, gait: .02, jab: .05 },
  { n: 'Royal guard', hp: 135, reach: 1.05, hurt: [26, 42], cool: [1, 1.5], block: .42, arm: [.2, .35], pace: .95, door: 8, push: 2 },
  { n: 'Royal spearman', brace: 1, hp: 128, reach: 1.35, hurt: [26, 44], cool: [1.3, 1.9], block: .38, arm: [.18, .3], pace: .95, door: 6, push: 1.5 },
  { n: 'Royal archer', hp: 82, reach: .95, hurt: [14, 24], cool: [1.1, 1.7], block: 0, arm: [.05, .15], pace: 1.05, door: 3, shot: { range: 15, hurt: [23, 37], cool: [2.9, 4.1], fast: 17, slow: 9, off: [.08, .032] } },
  { n: 'Royal rider', charge: 'horse', torch: 1, hp: 205, reach: 1.5, hurt: [30, 48], cool: [1.1, 1.6], block: .28, arm: [.22, .32], pace: 2.05, door: 0, big: .34, tall: 1.7, push: 7, gait: .02, jab: .05 },
  // heroes, 42 to 49. hero: the power he has (POWERS, heroes.js). The engineer also works as a mason; aid 'healer' heals like a druid, aid 'seer' only keeps him behind the others.
  { n: 'Dwarf king', hero: 'hammer', hp: 950, reach: 1.25, hurt: [70, 110], cool: [1.3, 1.8], block: .3, arm: [.4, .6], pace: .86, door: 40, push: 10, sweep: 3, jab: .3 },
  { n: 'Dwarf engineer', hero: 'keg', aid: 'mason', hp: 420, reach: 1, hurt: [34, 56], cool: [1.2, 1.7], block: .1, arm: [.3, .45], pace: .9, door: 12, push: 4 },
  { n: 'Elf queen', she: 1, hero: 'rain', hp: 480, reach: 1.1, hurt: [34, 52], cool: [.7, 1.1], block: .1, arm: [.15, .3], pace: 1.2, door: 5, push: 3, shot: { range: 20, hurt: [42, 62], cool: [1.4, 2], fast: 21, slow: 11, off: [.05, .018] } },
  { n: 'Elf healer', she: 1, hero: 'light', aid: 'healer', hp: 360, reach: 1.1, hurt: [18, 30], cool: [1.2, 1.8], block: 0, arm: [.05, .15], pace: 1.1, door: 0, push: 2 },
  { n: 'King', hero: 'cry', hp: 860, reach: 1.25, hurt: [55, 85], cool: [.9, 1.3], block: .4, arm: [.35, .5], pace: 1, door: 20, push: 8, sweep: 2, jab: .3 },
  { n: 'Marshal', hero: 'wall', hp: 860, reach: 1.15, hurt: [48, 76], cool: [1, 1.5], block: .6, arm: [.45, .65], pace: .9, door: 18, push: 10 },
  { n: 'Orc warlord', hero: 'rage', hp: 1000, reach: 1.45, hurt: [65, 105], cool: [1.2, 1.7], block: .1, arm: [.3, .4], pace: 1.02, door: 35, push: 10, sweep: 3, jab: .3 },
  { n: 'Orc shaman', hero: 'curse', aid: 'seer', hp: 330, reach: 1.1, hurt: [20, 34], cool: [1.2, 1.8], block: 0, arm: [0, .1], pace: 1, door: 0, push: 2 },
  // those who shoot with fire, 50 to 52 (flame.js, models of these and the next in elite.js). burn: how much one hit heats up what it lands on.
  { n: 'Fire archer', hp: 65, reach: .9, hurt: [10, 17], cool: [1.3, 2], block: 0, arm: [0, 0], pace: 1, door: 2, shot: { burn: 1, range: 12.5, hurt: [17, 29], cool: [3.8, 5.3], fast: 14, slow: 8, off: [.1, .04] } },
  { n: 'Orc fire archer', hp: 75, reach: 1, hurt: [13, 22], cool: [1.2, 1.9], block: 0, arm: [0, 0], pace: 1.05, door: 3, shot: { burn: 1, range: 11, hurt: [17, 28], cool: [3.8, 5.5], fast: 13, slow: 7.5, off: [.13, .05] } },
  { n: 'Torch thrower', hp: 80, reach: 1, hurt: [17, 29], cool: [1.1, 1.7], block: .1, arm: [0, 0], pace: 1.18, door: 4, shot: { burn: 2, range: 8, hurt: [20, 33], cool: [4.2, 6], fast: 11, slow: 7, off: [.09, .035], size: .8 } },
  // heroes of the medieval and the Celtic army, 53 to 56. she: for what is said about her.
  { n: 'Black knight', hero: 'dare', hp: 980, reach: 1.35, hurt: [62, 98], cool: [1.2, 1.7], block: .25, arm: [.45, .65], pace: .92, door: 24, push: 10, sweep: 2, jab: .3 },
  { n: 'Archer captain', hero: 'hail', hp: 430, reach: 1.1, hurt: [30, 48], cool: [.9, 1.4], block: .1, arm: [.1, .25], pace: 1.08, door: 5, push: 3, shot: { range: 17, hurt: [38, 58], cool: [1.7, 2.4], fast: 19, slow: 10, off: [.05, .02] } },
  { n: 'War queen', she: 1, hero: 'leap', hp: 820, reach: 1.45, hurt: [48, 78], cool: [.8, 1.2], block: .25, arm: [.2, .3], pace: 1.2, door: 18, push: 7, sweep: 2, jab: .3 },
  { n: 'High druid', hero: 'roots', aid: 'healer', hp: 340, reach: 1.1, hurt: [18, 30], cool: [1.2, 1.8], block: 0, arm: [0, .1], pace: 1, door: 0, push: 2 },
];
/* "100 at once", from the front rank to the back: [kind, how many of a hundred]. */
export const HOST = [[3, 10], [5, 16], [20, 12], [0, 16], [32, 6], [22, 2], [1, 20], [50, 4], [4, 14]], ORCS = [[7, 22], [6, 58], [51, 4], [24, 16]], FAIR = [[11, 35], [10, 29], [26, 1], [9, 35]], WARBAND = [[13, 30], [12, 32], [29, 2], [14, 21], [52, 4], [28, 8], [15, 3]], PACK = [[18, 100]], SWARM = [[23, 100]],
  DWARVES = [[33, 24], [11, 46], [34, 30]], ELVES = [[36, 30], [10, 32], [9, 38]], ROYALS = [[39, 28], [38, 36], [40, 36]];
/* Heroes (heroes.js). Men of his side within r of a hero hit this much harder and lose this much of what a blow takes (two heroes do not add up). When he falls, those within fall.r hit only fall.hit
   as hard for fall.last seconds. first: no power before this many seconds of a battle. */
export const HERO = { r: 6.5, hit: 1.12, take: .9, first: 3, fall: { r: 9, hit: .75, last: 15 } };
/* The medieval and Celtic heroes have these four as well: dare = a challenge: whoever is within r has to fight him (archers up to `far`), and only `take` of each blow gets through to him, hail = archers near him shoot faster (load: time between shots) and straighter (aim),
   leap = she jumps up to `far` away, also onto a wall, and throws down whoever stands there, roots = they come out of the ground and hold a crowd in place, engines too. */
/* What each hero can do. rest: seconds until he can do it again. foes, friends: on his own he waits until there are this many around him, or where it lands (cry, wall, rage: until so many of the friends have somebody to fight). far: how far away it lands, r: how wide it works, last: for how long.
   hammer: throws people down and cracks gates. keg: a powder keg. rain: n arrows on one spot. light: gives back `part` of everybody's health (big: of a troll's). cry: hit harder, run faster. wall: what is left of a blow.
   rage: the same as cry, and they strike faster. curse: enemies hit this much less hard and walk this much slower. load: how much faster engines near an engineer are loaded. */
export const POWERS = {
  dare: { n: 'Challenge', r: 6, far: 11, take: .35, hit: 1.25, last: 9, rest: 22, foes: 5 },
  hail: { n: 'Quick shooting', r: 8, load: .42, aim: .65, last: 9, rest: 22, friends: 5 },
  leap: { n: 'Leap', far: 8.5, up: 7, r: 2.5, hurt: [50, 85], down: 1.5, rest: 15, foes: 4 },
  roots: { n: 'Roots', far: 13, r: 3.4, hurt: [8, 18], last: 6, rest: 20, foes: 6 },
  hammer: { n: 'Hammer blow', r: 3.1, hurt: [65, 110], gate: 240, down: 1.8, rest: 17, foes: 4 },
  keg: { n: 'Powder keg', far: 10, r: 2, hurt: 82, wall: .35, tower: .2, gate: 260, rest: 20, foes: 4, load: 1.6, near: 7 },
  rain: { n: 'Rain of arrows', far: 18, r: 2.6, lot: 48, last: 2.4, hurt: [26, 42], rest: 20, foes: 6 },
  light: { n: 'Healing light', r: 7, part: .6, big: .25, rest: 24, friends: 5 },
  cry: { n: 'Battle cry', r: 8, hit: 1.3, pace: 1.35, last: 9, rest: 22, foes: 3, friends: 5 },
  wall: { n: 'Shield wall', r: 6.5, take: .45, last: 10, rest: 24, foes: 3, friends: 5 },
  rage: { n: 'Rage', r: 8, hit: 1.2, pace: 1.3, cool: .7, last: 9, rest: 22, foes: 3, friends: 5 },
  curse: { n: 'Curse', far: 12, r: 3.6, hit: .65, pace: .6, last: 10, rest: 22, foes: 5 },
};
/* Druids. near: how far his healing reaches, heal: health a second for each man there (four times that for a giant); two druids do not
   heal the same man twice as fast. Mist: he calls it up when at least `foes` enemy shooters can reach him and `friends` of his own stand
   close by. It lies `r` wide around him for `last` seconds, then he needs `rest`. An enemy shot at anyone in it goes wide by `wide`
   times as much, and `lost` of those that would still have hit do nothing. His own side sees through it. */
export const DRUID = { near: 4.5, heal: 3, foes: 3, friends: 4, r: 5.5, last: 15, rest: 26, wide: 2, lost: .6 };
/* Trees (woods.js). near: how close a tree has to be to count, stop: share of the arrows each of them stops, and all of them together at most. thick: with so many trees around him a man who waits is not seen.
   spring, bows: he comes out when an enemy is this close, or when at least `many` are within the second distance and no more are coming (or after `wait` seconds); the same for archers. far: nobody hides with an enemy this close.
   last: for how long surprise helps, hit, haste: how much harder he hits and faster he runs then. shock: enemies this close hit less hard for so many seconds (HERO.fall.hit).
   long: after this many seconds they stop waiting (battle in the open, castle). */
export const WOODS = { near: 2.2, stop: [.2, .6], thick: 3, spring: [3.6, 8], bows: [5, 10], many: 4, wait: 5, far: 9, last: 10, hit: 1.6, shock: [5, 7], haste: 1.3, long: [75, 150] };
/* Marsh. pace: how fast men wade, ride: how much slower still those who ride or run people down. Rams, catapults, siege towers and rolling shields cannot go in; a ladder is carried through. */
export const MARSH = { pace: .4, ride: .6 };
/* Fire archers (flame.js). share: how many of their shots go at things and not at men. engine: hits until each kind of engine burns (1 ram, 2 and 3 catapults, 4 scorpion, 5 small catapult, 6 oil, 7 siege tower, 8 rolling shield).
   need: the same for parts of a castle, as far as they burn at all (timber, thatch, galleries). cool: how many hits wear off per second. */
export const FLAME = { share: .5, cool: .08, engine: { 1: 15, 2: 9, 3: 9, 4: 9, 5: 9, 6: 6, 7: 20, 8: 13 },
  need: { gallery: 5, turret: 6, stakes: 3, cottage: 4, roundhouse: 4, townhouse: 6, roundhall: 6, infirmary: 6, barracks: 7, belltower: 8, roof: 5, battle: 7, stairs: 8, wall: 10, gate: 13, round: 11, square: 11, keep: 15, bridge: 8 } };
/* Those who run people down (chariot.js). hurt: damage of being run down at full speed, slow: below this speed they only push. keep: how much speed is left after
   each man, spear: damage to the chariot from a man who faces it with a spear (and it loses most of its speed). out: how far they drive
   on before they turn, stuck: seconds they put up with standing still. turn: how fast they turn (a full circle is 6.3).
   front, side: how far ahead and aside they hit. likes: how much farther they go for somebody who shoots or works an engine. */
export const RUSH = {
  chariot: { hurt: [32, 60], slow: 1.3, keep: .84, spear: [20, 34], out: [6, 9], stuck: 1.6, turn: 2.6, front: 1.75, side: .62, likes: 2.5 },
  horse: { hurt: [28, 48], slow: 1.5, keep: .66, spear: [42, 68], out: [5, 8], stuck: 1, turn: 3.6, front: 1.3, side: .42, likes: 2.5 },
  wolf: { hurt: [16, 30], slow: 1.4, keep: .72, spear: [27, 44], out: [4, 6], stuck: .8, turn: 5, front: 1.05, side: .36, likes: 7 },
  tusker: { hurt: [34, 56], slow: 1.2, keep: .8, spear: [32, 54], out: [5, 8], stuck: 1.1, turn: 3, front: 1.25, side: .44, likes: 1 },
  elk: { hurt: [28, 46], slow: 1.5, keep: .7, spear: [40, 64], out: [6, 9], stuck: .9, turn: 4.4, front: 1.35, side: .44, likes: 4 },
  boar: { hurt: [22, 38], slow: 1.2, keep: .9, spear: [26, 42], out: [5, 8], stuck: .8, turn: 3.4, front: .85, side: .36, likes: 0 },
};
/* Banners and horns. near: how far a banner works, hit: how much harder men hit there, hold: a side with a banner runs only when this share
   of it is left (without: .13). A horn sounds when at least `foes` enemies are close; men within `r` walk (haste) and hit harder for `last` seconds, then he needs `rest`. */
export const LEAD = { near: 5.5, hit: 1.12, hold: .06 }, HORN = { r: 9, foes: 4, last: 10, rest: 20, haste: 1.3, hit: 1.15 };
/* A fireball: how far it reaches, what it does to a man in the middle of it, and to a wall (a boulder does 1). */
export const SPELL = { r: 1.35, hurt: 64, wall: .12 };
/* Sappers: seconds of work for one man to bring a section of stone wall down (half of it for timber), and how many fit at one place.
   Powder: how far it reaches, what it does to a man next to it, to a wall (a section stands 2) and to a gate (900). fuse: how far before the end he lights it; from then on he blows up when he is hit as well. */
export const SAP = { time: 75, men: 6 }, POWDER = { r: 2.3, hurt: 190, wall: .7, tower: .4, gate: 320, fuse: 8 };
/* The scorpion's bolt goes through up to `through` men; the small catapult throws light stones. */
/* Hot oil on a gate, wall or tower. heat: seconds of fire for two men before it can be poured, reach: how far from the cauldron it lands, drop: how much lower the men must be,
   r: how wide it spreads, hurt: what one gush does to a man in the middle (there are three), least: it waits for this many, or for `bored` seconds. */
export const OIL = { heat: 15, reach: 3.9, drop: 1.8, r: 1.3, hurt: [30, 52], least: 3, bored: 5 };
/* A drawbridge that is up. hp: how much pulling with hooks and ropes it stands (men pull as hard as they hit a gate), ropes: from how many steps away they pull. */
export const LIFT = { hp: 1400, ropes: 3 };
/* A siege tower. hp: how much it takes (a boulder does about 130, a small stone about 75), cover: how many of the arrows and how much of the oil its walls
   keep off the men who push it, off: how far from the face of a wall its middle stops, out: how fast men climb inside it, next to a ladder,
   most: how uneven the ground under it may be (the crew evens it out with logs), logs: seconds of work per unit of height, far: waves bring one only if a wall is this close, slam: what the gangway does to those on the wall where it lands, and how close they have to be,
   rush: for how long those who step off it come on behind their shields, and how much of a hit gets through then.
   torch: how long defenders need at the gangway, with no enemy there, to set it on fire (seconds for one man, twice as fast with two or more). */
export const TOWER = { rush: [2.5, .45], slam: [60, 120, 1.15], torch: [20, 9], hp: 320, cover: .8, off: 1.95, out: 1.35, most: 1.05, logs: 1.8, far: 70 };

/* Big shields. stop: share of the arrows that they stop for who stands behind them (bolts a little less), wide: how far that reaches to each side, back: and behind them, high: how high they are
   (steep arrows come down closer behind them). far: how far a shield bearer walks to an archer without cover, look: how far he looks for enemies. */
export const PAVISE = { stop: .7, wide: .72, back: 2.1, high: 1.15, far: 16, look: 34 };
/* The same for a shield wall on wheels. */
export const SCREEN = { stop: .88, wide: 1.85, back: 3.4, high: 3 };
/* Sharpened stakes. hurt: what they do to somebody who rides or runs into them (everyone in RUSH), pace: how fast men get through, detour: how much cost those who run people down and siege engines put on each square of them.
   blind: how often a rider only sees them when it is too late, snap: how often a piece breaks when somebody runs into it. */
/* A tower outside the walls with a high bridge. door: blows before the door at its foot gives (a gate takes 900), raid: how many attackers go for it: so many, this many more for each man in it, and at most,
   part: never more than this share of those who fight hand to hand. cut: seconds of work for one man to cut the bridge, axes: how many do it, far: from how far away they come. */
/* The keep. door: blows before its door gives (a gate takes 900), room: men inside a floor, next to those at its windows, top: on an open top, storm: attackers at once on a floor, help: how many more than the enemies there come down to fight,
   hit: how much harder the castle's men hit while it stands, near: how close to the door one can hack at it, out: how long the reserve takes to come out, calm: weaker than this much of the castle's men, and those come out again, or after
   this long without a fight (quiet), rest: seconds until they may go in once more, end: how long the battle goes on when the keep is lost, far: who is farther away does not come, gone: a side that runs is off the table after this long, dy: the floor. */
export const KEEP = { door: 900, room: 25, top: 8, storm: 16, help: 4, hit: 1.1, near: 1.7, out: 2, calm: .45, quiet: 35, rest: 25, end: 12, far: 90, gone: 90, dy: .3 };
export const OUTER = { door: 400, raid: [6, 2, 18], part: .35, cut: 14, axes: 3, far: 22 };
/* A back door through a wall. hp: how much it takes (a gate takes 900), wide: half the way through, toll: how much longer the way through it counts, so that most attackers still go for the gate. */
export const POSTERN = { hp: 330, wide: .62, toll: 12 };
/* Hidden pits. rider, big, man: how much the fall hurts, foot: how often a man on foot breaks through, hold, long, cart: seconds until a man or rider, a troll, a siege engine is out again,
   pace: how fast men get through an open one. */
export const PIT = { rider: [95, 165], big: [170, 260], man: [30, 65], foot: .2, hold: [2.5, 4], long: [4, 6], cart: 9, pace: .4 };
export const STAKES = { hurt: [75, 125], pace: .4, detour: 60, blind: .45, snap: .3 };
/* A ram: damage to a gate per blow, and how much of the arrows its roof keeps off the crew. A gate takes 900, a timber one 540. */
/* Masons. brace: how much of every blow on a gate each of them takes away while he works behind it, gate: how much of it he mends in a second (it has 900), wall: the same for a wall or a tower (a boulder does 0.16 to 0.42),
   men: how many work at one place, least: damage to a gate and to a wall worth walking to, shy: how near an enemy inside the walls may be. */
export const MASON = { brace: .18, gate: 5, wall: .014, men: 3, least: [30, .12], shy: 5 };
/* A covered gallery on a wall. cover: share of the arrows from outside that miss the men in it, both rows of them, every: seconds between two stones from one man (most: as many as `most` men help), reach: how far from the wall they fall, far: and with a sloped
   foot under it, where they bounce outwards, r: how wide they hurt, hook: seconds for four men to tear a piece down, shy: how many steps farther attackers go for a ladder place without one, climb, round: the same for goblins, who break up through the floor: their speed, and how far they go round. */
export const GALLERY = { cover: .7, every: 5, most: 2, reach: 2.2, far: 3.4, r: .9, hurt: [34, 58], hook: 8, shy: 12, climb: .25, round: 40 }, TURRETS = { cover: .5 };
/* A sloped foot. stop: what is left of damage low on the wall, raise: how much longer a ladder takes, push: how much sooner it is pushed over, shy: see above, climb: speed of goblins. */
export const FOOTING = { stop: .5, raise: 2.5, push: 2.2, shy: 6, climb: .45 };
/* An infirmary. Men with less than `hurt` of their health go there from up to `far` steps away (haste: how much faster than they march), get `heal` of it back each second, and leave with `well`. Nobody goes while an enemy is within `shy`. */
export const BED = { hurt: .5, well: .9, heal: .04, far: 45, haste: 1.25, shy: 5.5 };
/* The bell. time: how long it rings, rest: until it can ring again, haste: how much faster the men run, men: so many enemies inside or on the walls, or an open gate, and it rings, shy: not with an enemy this close. */
export const RING = { idle: [1, 1, 30], time: 20, rest: 50, haste: 1.2, men: 3, shy: 3.5 };
export const RAMS = { blow: 150, roof: .6 };
/* Attackers at a gate. party: share of the men on foot who go for the gate and leave the ladders alone (without, with a troll or a ram), least: smaller sides do not split up.
   guess: damage a second that a crowd does to a gate (a troll does 26 more), to guess when it gives. stick: seconds a man keeps to what he chose, ladder or gate.
   aside: how much closer than the gate an enemy has to be before a troll turns aside for him: outside the walls, at a window of a house, at a window of a tower. hold: longest time he waits in the gateway for the others.
   wait: seconds the gate party stays out of the archers' reach for somebody who can break the gate (a ram, a troll) or for a ladder that is up, hacked: damage to the gate from which on they go anyway, crowd: with more men than this for every way in they make more ladders, though there is a gate.
   band: so many men walk with a ladder to the wall and go up it together. */
export const GATES = { party: [.25, .4], least: 12, guess: 18, stick: 9, aside: [30, 45, 200], hold: 6, wait: 40, hacked: 120, crowd: 20, band: 12 };
/* Shields against arrows. shut: on top of what the shield stops anyway, up: as much more while he is not in a fight: then he holds it up. */
export const SHIELDS = { shut: .1, up: .2 };
/* How long battles last. tough: every blow, arrow and hit on a gate counts for this much less, quick, normal and long; what you do yourself counts in full, and so do blows on you, arrows on you do not; arrow: the same for arrows and bolts (less, otherwise men would walk up to the walls unharmed), gate: for what hits a gate. Powder counts in full, and mending and healing go slower to match.
   patience: for so much longer (times the wait of GATES) they do not all run at a gate while a ram or a troll is at work on it, late: so much longer until the last few give up. */
/* The castle's weapons in your own hands (weapons.js). reach: how close he has to stand, winch and rope: the same for the drawbridge and the bell, run: steps per second on his way to a weapon, and the shortest and longest time for it, turn: how fast a weapon turns, haste: how much faster it is loaded when he helps.
   bolt: fast times a scorpion's own, wide how close to a man, through how many men, less what each one takes out of it, engine the damage to a siege engine. stone: miss how far off, r how wide, k how hard on walls. oil: times the crew's. bridge: fall seconds until it is down, down until it is wound up, every until it can fall again, hurt, over and side how far beyond its planks, free the share of its chains' strength that comes back. eye: where you look from: back, up. */
export const ARMS = { reach: 2.1, winch: 3.8, rope: 2.9, run: [16, .8, 2.4], turn: 2.6, haste: 1.45, bolt: { fast: 1.4, wide: .42, through: 4, less: .9, engine: 90 }, stone: { miss: .3, r: 1.15, k: .3 }, oil: 1.3, bridge: { fall: 1.15, down: 4, every: 14, hurt: [90, 150], over: 1.1, side: 1.35, free: .2 }, eye: { 4: [1.15, 1.78], 5: [2, 2.9], 6: [-.55, 2.05] } };
/* Your own man (own.js). take: how much of all harm he feels. Points: down for each man he brings down (only the part tool of it with a weapon of the castle), chief for a hero or a big one, goal for a goal, lived for a battle he comes out of (if you played him for least seconds), won if his side won too. need: points for each rank.
   wrap: how much health a bandage gives back, over bind seconds. list: how many of the fallen are remembered. */
export const OWN = { take: .5, down: 1, tool: .4, chief: 4, goal: 3, lived: 7, won: 5, least: 20, need: [0, 12, 30, 54, 84, 120, 165, 220], wrap: .5, bind: 3, list: 12 };
export const LENGTH = { tough: [1, 3, 6], arrow: [1, 1.9, 3.1], gate: [1, 5, 9], patience: [1.4, 3, 5], late: [1, 1.6, 2.5] };
/* Ladders that attackers make when there is no way in: seconds of work for four men, and how many a side makes in one battle. */
/* The march on the gate (siege.js). gap: how far behind the ram the first ones walk, and over how many steps the ranks behind them spread; near, escort, slow: if fewer than `escort` men are this near,
   the ram goes at this part of its speed; safe: without a ram in front they stop this far out of the archers' reach; shield: with a shield at least this good a man walks right behind the ram, the others stay out of reach until the gate is cracked that far (crack), or until the ram has worked for press seconds (times as long as gates hold out).
   shoot, thin: a careful side only shoots at first, at least and at most this many seconds, or until this part of the archers up there is left, or this part of its own (lose). */
export const MARCH = { gap: [2.6, 6], near: 11, escort: 24, slow: .55, safe: 1, press: 9, shield: .3, crack: .5, shoot: [12, 45], thin: .5, lose: .7 };
export const MAKE = { time: 13, most: 10 };
export const SCORPION = { range: 22, hurt: [95, 140], reload: 6, through: 3, fast: 27, slow: 16 };
/* Stone throwers. range: on the level; every step the target is higher takes one off, every step lower adds one, so a tower is a
   good place and a hill is hard to hit. miss: how far off the first stone lands [always, more per unit of distance], mostly too long
   or too short (aside: how much of that goes sideways). Each throw at the same spot from the same place is better (learn) until it
   is as good as it gets (best). slip: how often a throw goes badly wrong. power: a wall takes 2 of these in one place, a tower 3;
   lucky: how often a stone hits a weak spot. */
export const CATAPULT = { near: 7, range: 20, reload: 8.5, miss: [.6, .13], aside: .35, learn: .72, best: .3, same: 3, slip: .05, power: [.16, .42], lucky: .07 };
export const SMALLCAT = { near: 5, range: 20, reload: 6.5, miss: [.3, .07], aside: .5, learn: .75, best: .4, same: 5, slip: .04, power: [.15, .3], lucky: .03 };
/* Ride-outs: defenders run out of a gate to burn engines that stand there shooting. first: not before this many seconds. men: fewest and
   most in a party, share: how much of the men who can fight hand to hand may go. far: how long the way may be. dare: they go when the
   enemies on the way and at the engine are worth less than this times their own strength (1.1 = a slightly stronger enemy is fine).
   torch: seconds of work for one man to set an engine alight, burn: how long it then burns. stay: longest time outside. alarm: how far away
   attackers notice them. hold: the gate stays shut if the enemies in front of it are this much stronger than the men who want in,
   wait: how long they try to get back in. every: rest before the next one, from-to. */
export const RIDE = { first: 10, men: [5, 14], share: .6, far: 48, dare: 1.1, torch: 5, burn: 8, stay: 60, alarm: 10, hold: 1.6, wait: 45, every: [25, 45] };
/* What the castle's men do by themselves (guard.js). Archers: dry: seconds without a shot before one looks for a better place, ward: how many fighters go up to protect the archers on each top at a gate that breaks, watch: how many stay as lookouts on a quiet
   tower or stretch of wall (plan careful, normal, all-out), far: how far they walk, pick: how much farther they go for a good place than for a poor one, scan: places looked at each time,
   key, roof: how much better a place at a gate under attack or in a gallery or corner turret is, open: how many steps farther they walk for one of those than for a place in the open.
   Cut off: see: how near enemies are (inside, outside the walls), few: with more friends than this around him nobody runs (inside, outside), late: outposts leave when the enemy could be on their way home this much after them,
   lost: and stay where they are when he would be there this much earlier, odds: how much stronger the enemy
   must be, group: this many together are worth running to, haste: how fast they run, calm: seconds before one runs again, rally: seconds he then stays with them.
   stray: after this many seconds with nobody to shoot at, men on the far side go into the castle. */
/* The castle's men before the attack (ranks.js). roam: the part that walks its rounds, at least and at most how many; home: the part of those near the banner that stays there; gap: how far
   behind a gate the front rank stands; few: how many go to a gate nobody is heading for;
   arc: once this part of a gate is broken they stand in a half circle behind it, at least and at most that far from the way out; leash: how far from his place a man there goes for an enemy;
   wait: seconds without a fight before one of them goes looking for the enemy, when nobody is near and when they are at the gate;
   back: a careful side falls back when those inside are worth this much more than its own fighters, or those inside and at the gate once only this part of its fighters is left (lost);
   pull: how many steps farther a strong man walks to stand in front; lanes: with so many men there are gaps between the files. */
export const RANKS = { roam: [.12, 2, 8], home: .2, gap: 2.6, few: 3, arc: [.5, 1.5, 2.8], leash: 1.5, wait: [6, 14], back: [1.1, 1.4], lost: [.7, .4], pull: 4, lanes: 16 };
export const GUARD = { key: .3, roof: .08, open: 14, idle: [6, 15, 8],  dry: 4, watch: [2, 2, 0], ward: 6, far: 70, pick: 26, scan: 90, see: [8, 13], few: [3, 16], late: 5, lost: 7, odds: [3.5, 2.2], group: 6, haste: 1.2, calm: 12, rally: 5, stray: 4 };
/* The archer you play yourself (eyes.js). take: how much of every blow or arrow he feels, hero: the same for a hero, hit: how much harder his arrows hit; draw, nock: seconds to pull the bow and to lay on the next arrow, as a part of the time an archer of his kind takes for a shot, click: the same for a crossbow, all of it;
   fast: how much faster his arrows fly, weak: speed and damage of a bow that is hardly pulled, head: a head shot, pace: how quickly he walks; push: seconds he walks against a tower before he goes through it, and against the battlement on top of one before he walks on to the next wall, door: how near a door has to be, stairs: seconds on the stairs of a tower, and for every unit up or down; high, low: how high his eyes are behind a battlement and on the ground, lean: how far he leans out over it, sky: with nothing under the cross the arrow goes through the point this far away; zoom: how narrow you look with the right button, mouse: how far the view turns.
   hurt: below this part of his health the edge of the picture turns red; rest: out of harm for so many seconds he recovers this part of his health a second, up to the last number. */
export const PLAYER = { take: .25, hero: .5, hit: 2.2, draw: .2, nock: .14, click: .42, fast: 1.25, weak: .45, head: 1.6, pace: 1.4, push: [.22, .5], door: 1.1, stairs: [.15, .05], high: 1.42, low: 1, lean: .6, sky: 12, zoom: 26, mouse: .0021, hurt: .35, rest: [6, .045, .6] };
/* More for the archer you play (archer.js). duck: time: seconds to get down, high, low, post: how high his eyes are then, on a wall, on the ground and at a window, walk: how quickly he goes bent, open: share of the arrows that go over him out in the open, above: the same behind stone for arrows from more than steep higher up.
   notice: shots: after so many from one place they aim at him, spot: how far he has to go to be somewhere else, cool, hide, move: how fast they forget him, while he stands there, ducks, is elsewhere; share: how many of their archers aim at him then, off: when they stop, far: how much farther they try to shoot at him, most: arrows on their way to him at once.
   quiver: special arrows he starts with, warm: a fire arrow counts for so many, heavy: an arrow that goes through armour: hit: how much harder, fast: how much slower it flies, shield: what is left of the chance that a shield stops it. stone: every: seconds, reach: how far from him, drop: how much lower, marks: how many at once get a mark when you look closer. */
export const ARCHER = { duck: { time: .16, high: .55, low: .5, post: .5, walk: .45, open: .45, steep: 2.5, above: .5 }, notice: { shots: 6, spot: 3.5, cool: .035, hide: .28, move: .4, share: .5, off: .35, far: 6, most: 5 }, quiver: { fire: 8, heavy: 8 }, warm: 3, heavy: { hit: 1.35, fast: .88, shield: .45 }, stone: { every: 2.4, reach: 3.3, drop: 1.6 }, marks: 22 };
/* Short goals for the man you play (goals.js). first, rest: seconds before the first one and between two, most: seconds before he gets another, hold: how long a wall has to be held, near: how far he may go from a place he holds, heal: the share of his health he gets back, arrows: special arrows of each kind. */
export const GOALS = { first: 7, rest: 7, most: 45, hold: 30, near: 6, heal: .3, arrows: 3 };
/* The fighter you play yourself (blade.js). take: how much of a blow he feels, a man and a hero; man, hero: how much harder than usual a quick and a heavy blow hit; quick, slow: the time until the next one, as a part of what his kind needs;
   far: reaches this much farther, run: how quickly he goes; shield: what comes through a raised shield, through a weapon held up by someone without one, and of a really heavy blow. hold: seconds the button is held before a blow becomes a heavy one, and until it is as heavy as it gets.
   warn: seconds between lifting the weapon and the blow, a man and a big one. timed: a block raised this short before the blow throws him back: seconds, how long a man and a big one reel, and how long the shield has to be down first; open: how much harder the next blow hits him. dodge: time, pace: how long and how quick the step is, safe: seconds no blow gets him, every: until the next. kick: every, reach, hurt, push: how far he goes, down: seconds on the ground, ladder: how much it pushes a ladder (10 = over).
   behind, side, up: where the camera is: that far behind him, to the right of him and over his feet. */
export const FIGHT = { take: [.25, .5], man: [1.6, 3.4], hero: [1, 2.3], quick: .48, slow: .8, far: .35, run: 1.4, shield: [.06, .4, .35], hold: [.22, .6], warn: [.5, .75], timed: [.34, 1.5, .8, .45], open: 2.2, dodge: { time: .24, pace: 4.2, safe: .32, every: .9 }, kick: { every: 1.1, reach: 1.15, hurt: [6, 12], push: 1.3, down: 1.1, ladder: 3.4 }, behind: 3.1, side: .72, up: 1.02 };
