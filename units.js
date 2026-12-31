// Castle sandbox: what each kind of soldier and each fixed engine is good at. New kinds and styles start with a row here.
/* hp: health. reach: how close he has to be. hurt: damage of one blow, from-to. cool: seconds between blows.
   block: chance that his shield stops a blow from the front (arrows a bit more). arm: share of a blow and of an arrow his armour takes away.
   pace: walking speed. push: how hard he is to shove aside (1 = a man). door: damage to a gate per blow. shot: his arrows (range, damage, seconds between them, speed, spread; pierce: goes through armour, and hurts a man in heavy armour this much more). */
export const MEN = [
  { n: 'Spearman', hp: 100, reach: 1.2, hurt: [24, 42], cool: [1.3, 2], block: .3, arm: [0, 0], pace: 1, door: 5 },
  { n: 'Archer', hp: 65, reach: .9, hurt: [10, 17], cool: [1.3, 2], block: 0, arm: [0, 0], pace: 1, door: 2, shot: { range: 13, hurt: [20, 34], cool: [3, 4.4], fast: 15, slow: 8, off: [.1, .04] } },
  { n: 'Crewman', hp: 70, reach: .9, hurt: [13, 22], cool: [1.3, 2], block: 0, arm: [0, 0], pace: 1, door: 5 },
  { n: 'Knight', hp: 160, reach: 1.05, hurt: [36, 58], cool: [1.5, 2.2], block: .35, arm: [.3, .55], pace: .84, door: 9 },
  { n: 'Crossbowman', hp: 70, reach: .9, hurt: [12, 20], cool: [1.3, 2], block: 0, arm: [0, .1], pace: .95, door: 2, shot: { range: 12, hurt: [42, 62], cool: [6.8, 8.8], fast: 24, slow: 13, off: [.09, .034], pierce: 1.6 } },
  { n: 'Swordsman', hp: 110, reach: .95, hurt: [17, 29], cool: [.9, 1.4], block: .4, arm: [0, .1], pace: 1.04, door: 6 },
  // the fantasy fighters. big: how much wider than a man, tall: how high; big ones stay on the ground (no ladders, stairs or towers). sweep: how many one blow can hit.
  { n: 'Orc', hp: 82, reach: 1, hurt: [19, 32], cool: [1.1, 1.8], block: .12, arm: [0, 0], pace: 1.08, door: 5 },
  { n: 'Armoured orc', hp: 140, reach: 1.1, hurt: [27, 45], cool: [1.3, 1.9], block: .33, arm: [.2, .35], pace: .94, door: 9, push: 1.6 },
  { n: 'Troll', hp: 1500, reach: 1.9, hurt: [60, 110], cool: [2.3, 3.1], block: 0, arm: [.25, .28], pace: .8, door: 45, big: .62, tall: 2.5, sweep: 5, push: 14 },
  { n: 'Elf archer', hp: 75, reach: .95, hurt: [15, 25], cool: [1, 1.6], block: 0, arm: [0, 0], pace: 1.15, door: 2, shot: { range: 18, hurt: [24, 38], cool: [2.5, 3.6], fast: 19, slow: 10, off: [.06, .024] } },
  { n: 'Elf swordsman', hp: 112, reach: 1.1, hurt: [25, 39], cool: [.75, 1.15], block: .36, arm: [.08, .18], pace: 1.18, door: 6 },
  { n: 'Dwarf', hp: 165, reach: 1, hurt: [36, 60], cool: [1.4, 2], block: .36, arm: [.32, .52], pace: .78, door: 11, push: 4 },
];
/* "100 at once", from the front rank to the back: [kind, how many of a hundred]. */
export const HOST = [[3, 10], [5, 20], [0, 30], [1, 25], [4, 15]], ORCS = [[7, 25], [6, 75]], FAIR = [[11, 35], [10, 30], [9, 35]];
/* The scorpion's bolt goes through up to `through` men; the small catapult throws light stones. */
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
