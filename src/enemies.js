// enemies.js — enemy instances and their intent planning. An enemy plans
// one intent per turn (attack / block / buff / hex / big attack), shows it
// above its head, then acts on it when its turn comes.

import { ENEMIES } from './config.js';
import { weighted } from './random.js';

/** A fresh enemy of this kind, with full HP and no intent yet. */
export function makeEnemy(id) {
  const def = ENEMIES[id];
  return {
    id: def.id, name: def.name, art: def.art, elite: !!def.elite, boss: !!def.boss,
    hp: def.hp, maxHp: def.hp, block: 0, burn: 0, strength: 0,
    intent: null, dead: false, hitFlash: 0, blurb: def.blurb,
  };
}

/** Roll a new intent for `enemy`, avoiding a repeat of a big attack. */
export function planIntent(rng, enemy) {
  const def = ENEMIES[enemy.id];
  let intent = weighted(rng, def.intents);
  if (intent.type === 'big' && enemy.intent && enemy.intent.type === 'big') {
    intent = def.intents.find((i) => i.type === 'attack') ?? intent;
  }
  enemy.intent = { type: intent.type, value: intent.value };
  return enemy.intent;
}

/** Human words for an intent, drawn next to its icon. */
export function intentLabel(intent) {
  if (!intent) return '';
  switch (intent.type) {
    case 'attack': return `Attack ${intent.value}`;
    case 'big': return `Heavy ${intent.value}`;
    case 'block': return `Guard ${intent.value}`;
    case 'buff': return `Kindle +${intent.value}`;
    case 'hex': return `Gloom Hex`;
    default: return '';
  }
}

/** The icon glyph render.js draws for an intent type. */
export function intentGlyph(intent) {
  if (!intent) return '?';
  switch (intent.type) {
    case 'attack': return '⚔';
    case 'big': return '💥';
    case 'block': return '🛡';
    case 'buff': return '🔥';
    case 'hex': return '☠';
    default: return '?';
  }
}
