// config.js — every tuning number, card, enemy and colour of Ember Lantern
// in one place. Nothing here knows about the canvas or the loop.

// Canvas and layout.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const BEST_KEY = 'ember-lantern-best-depth';

// The player: Wren, a lamplighter climbing down the Sunken Stair.
export const PLAYER = {
  maxHp: 64,
  startEnergy: 3,
  handSize: 5,
  drawPerTurn: 5,
};

// A run: rows of map nodes, then the boss. Column count is fixed so the map
// always reads the same way; rows pick their node kinds from ROW_KINDS.
export const MAP = { columns: 4, rows: 8 };
export const ROW_KINDS = [
  ['fight', 'fight', 'fight', 'fight'],
  ['fight', 'fight', 'fight', 'fight'],
  ['fight', 'rest', 'fight', 'treasure'],
  ['elite', 'fight', 'fight', 'elite'],
  ['fight', 'fight', 'rest', 'fight'],
  ['fight', 'treasure', 'fight', 'fight'],
  ['fight', 'fight', 'fight', 'fight'],
  ['elite', 'fight', 'elite', 'fight'],
];

// Palette: cold indigo night, warm ember light.
export const PALETTE = {
  bg: '#171224',
  bgDeep: '#100c1a',
  panel: '#221a33',
  panelEdge: '#3a2d55',
  ink: '#f4ead8',
  inkDim: '#b8a98f',
  ember: '#ff9a3c',
  emberHot: '#ffc46b',
  flame: '#ff6b35',
  gold: '#e8b64c',
  teal: '#5ec8c0',
  block: '#6fb7ff',
  hp: '#ff5d5d',
  hpBack: '#3d2430',
  danger: '#ff4d6d',
  poison: '#9be15d',
  cardBack: '#2b2140',
  cardEdge: '#57447e',
};

// Cards. `kind` is attack | skill | power-ish (kept to attack/skill here).
// `effect` is read by combat.js: { damage, hits, block, energy, draw, burn,
// weak, vulnerable, heal, all }.
export const CARDS = {
  emberFlick: {
    id: 'emberFlick', name: 'Ember Flick', cost: 1, kind: 'attack',
    text: 'Deal 6 damage.', art: 'flick',
    effect: { damage: 6, hits: 1 },
  },
  guardGlow: {
    id: 'guardGlow', name: 'Guard Glow', cost: 1, kind: 'skill',
    text: 'Gain 5 Block.', art: 'shield',
    effect: { block: 5 },
  },
  kindle: {
    id: 'kindle', name: 'Kindle', cost: 1, kind: 'attack',
    text: 'Deal 3 damage. Apply 2 Burn.', art: 'kindle',
    effect: { damage: 3, hits: 1, burn: 2 },
  },
  lanternSurge: {
    id: 'lanternSurge', name: 'Lantern Surge', cost: 0, kind: 'skill',
    text: 'Gain 2 Energy. Draw 1 card.', art: 'surge',
    effect: { energy: 2, draw: 1 },
  },
  cinderBurst: {
    id: 'cinderBurst', name: 'Cinder Burst', cost: 2, kind: 'attack',
    text: 'Deal 5 damage to ALL enemies.', art: 'burst',
    effect: { damage: 5, hits: 1, all: true },
  },
  ashenWall: {
    id: 'ashenWall', name: 'Ashen Wall', cost: 2, kind: 'skill',
    text: 'Gain 11 Block.', art: 'wall',
    effect: { block: 11 },
  },
  wispLure: {
    id: 'wispLure', name: 'Wisp Lure', cost: 1, kind: 'attack',
    text: 'Deal 8 damage. Draw 1 card.', art: 'lure',
    effect: { damage: 8, hits: 1, draw: 1 },
  },
  oilSplash: {
    id: 'oilSplash', name: 'Oil Splash', cost: 1, kind: 'attack',
    text: 'Apply 4 Burn.', art: 'oil',
    effect: { burn: 4 },
  },
  bankedFlame: {
    id: 'bankedFlame', name: 'Banked Flame', cost: 1, kind: 'skill',
    text: 'Gain 6 Block. Next turn, +1 Energy.', art: 'bank',
    effect: { block: 6, nextEnergy: 1 },
  },
  twinSparks: {
    id: 'twinSparks', name: 'Twin Sparks', cost: 1, kind: 'attack',
    text: 'Deal 4 damage twice.', art: 'twin',
    effect: { damage: 4, hits: 2 },
  },
  smokeVeil: {
    id: 'smokeVeil', name: 'Smoke Veil', cost: 1, kind: 'skill',
    text: 'Gain 7 Block. Draw 1 card.', art: 'veil',
    effect: { block: 7, draw: 1 },
  },
  stoke: {
    id: 'stoke', name: 'Stoke', cost: 0, kind: 'attack',
    text: 'Deal 2 damage. Apply 1 Burn.', art: 'stoke',
    effect: { damage: 2, hits: 1, burn: 1 },
  },
};

// The starter deck: ten cards, one lantern, one hope.
export const STARTER_DECK = [
  'emberFlick', 'emberFlick', 'emberFlick', 'emberFlick',
  'guardGlow', 'guardGlow', 'guardGlow',
  'kindle', 'kindle',
  'lanternSurge',
];

// Cards offered as combat rewards (never the starter-only ones).
export const REWARD_POOL = [
  'cinderBurst', 'ashenWall', 'wispLure', 'oilSplash', 'bankedFlame',
  'twinSparks', 'smokeVeil', 'stoke', 'kindle', 'emberFlick', 'guardGlow',
];

// Enemies. `intents` is a weighted table of what the enemy may plan next;
// each entry: { type: 'attack'|'block'|'buff'|'hex'|'big', value, weight }.
// `art` picks the canvas creature render.js draws.
export const ENEMIES = {
  cinderMoth: {
    id: 'cinderMoth', name: 'Cinder Moth', hp: 18, art: 'moth',
    intents: [
      { type: 'attack', value: 5, weight: 3 },
      { type: 'attack', value: 7, weight: 2 },
      { type: 'buff', value: 3, weight: 1 },
    ],
    blurb: 'Drawn to your lantern. It sheds burning scales.',
  },
  rustHound: {
    id: 'rustHound', name: 'Rust Hound', hp: 26, art: 'hound',
    intents: [
      { type: 'attack', value: 7, weight: 3 },
      { type: 'attack', value: 4, weight: 1 },
      { type: 'block', value: 8, weight: 1 },
    ],
    blurb: 'A stair-watchdog, all rivets and teeth.',
  },
  drownedBell: {
    id: 'drownedBell', name: 'Drowned Bell', hp: 32, art: 'bell',
    intents: [
      { type: 'attack', value: 9, weight: 2 },
      { type: 'hex', value: 2, weight: 2 },
      { type: 'block', value: 10, weight: 1 },
    ],
    blurb: 'It rings with drowned voices. The sound weakens you.',
  },
  ashenWarden: {
    id: 'ashenWarden', name: 'Ashen Warden', hp: 52, art: 'warden', elite: true,
    intents: [
      { type: 'attack', value: 10, weight: 2 },
      { type: 'block', value: 9, weight: 1 },
      { type: 'big', value: 16, weight: 1 },
    ],
    blurb: 'Elite. Keeper of the middle stair. Its hammer is a fallen beam.',
  },
  sunkenChoir: {
    id: 'sunkenChoir', name: 'The Sunken Choir', hp: 84, art: 'choir', boss: true,
    intents: [
      { type: 'attack', value: 12, weight: 3 },
      { type: 'block', value: 12, weight: 1 },
      { type: 'big', value: 18, weight: 2 },
      { type: 'hex', value: 2, weight: 1 },
    ],
    blurb: 'Boss. Every drowned candle sings at once. End the song.',
  },
};

// Which enemies a room may hold, by depth (row index).
export function enemiesFor(row, kind, rng) {
  const pool = [];
  if (kind === 'boss') return ['sunkenChoir'];
  if (kind === 'elite') return ['ashenWarden'];
  const singles = ['cinderMoth', 'rustHound', 'drownedBell'];
  const pick = () => singles[Math.floor(rng() * singles.length)];
  if (row <= 1) return [pick()];
  if (row <= 3) return rng() < 0.5 ? [pick()] : [pick(), pick()];
  return rng() < 0.4 ? [pick(), pick()] : [pick(), pick(), 'cinderMoth'];
}

// Combat tuning.
export const COMBAT = {
  burnDamage: 3,        // damage per Burn stack at turn start
  weakFactor: 0.75,     // Weak: attacker deals 25% less
  vulnerableFactor: 1.5, // Vulnerable: target takes 50% more
  restHeal: 0.3,        // rest site heals 30% of max HP
  postFightHeal: 6,     // HP regained after every won fight
  treasureHeal: 10,     // HP regained at a treasure room
};
