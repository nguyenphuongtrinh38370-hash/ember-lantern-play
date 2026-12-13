// combat.js — the fight itself: turns, energy, the hand, the draw and
// discard piles, card effects, enemy intents and statuses (Burn, Weak).
// It knows nothing about the canvas; it reports events and floating numbers
// and the renderer paints them.

import { COMBAT, PLAYER } from './config.js';
import { makeEnemy, planIntent } from './enemies.js';
import { shuffle } from './random.js';

export const PHASE_PLAYER = 'player';
export const PHASE_ENEMY = 'enemy';
export const PHASE_WON = 'won';
export const PHASE_LOST = 'lost';

/** Begin a fight. `deck` is the run's deck (copied); `enemyIds` name the foes. */
export function createCombat(rng, deck, enemyIds, hp, maxHp) {
  const combat = {
    rng,
    enemies: enemyIds.map(makeEnemy),
    drawPile: shuffle(rng, [...deck]),
    discardPile: [],
    hand: [],
    energy: 0,
    maxEnergy: PLAYER.startEnergy,
    nextEnergyBonus: 0,
    block: 0,
    hp,
    maxHp,
    weakTurns: 0,
    turn: 0,
    phase: PHASE_PLAYER,
    floats: [],
    events: [],
    damageDealt: 0,
    cardsPlayed: 0,
    log: [],
  };
  for (const enemy of combat.enemies) planIntent(rng, enemy);
  startTurn(combat);
  return combat;
}

/** Floating combat text, read by the renderer. */
function float(combat, target, text, color) {
  combat.floats.push({ target, text, color, life: 1 });
}

function log(combat, message) {
  combat.log.push(message);
  if (combat.log.length > 5) combat.log.shift();
}

/** Deal damage to an enemy, through its block. Returns damage dealt to HP. */
function hurtEnemy(combat, enemy, raw) {
  if (enemy.dead) return 0;
  let amount = Math.max(0, Math.floor(raw));
  const blocked = Math.min(enemy.block, amount);
  enemy.block -= blocked;
  amount -= blocked;
  if (blocked > 0) float(combat, enemy, `-${blocked} block`, '#6fb7ff');
  enemy.hp -= amount;
  enemy.hitFlash = 1;
  if (amount > 0) {
    float(combat, enemy, `-${amount}`, '#ffb347');
    combat.damageDealt += amount;
  }
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    enemy.dead = true;
    float(combat, enemy, 'Defeated!', '#ffc46b');
    log(combat, `${enemy.name} is defeated.`);
  }
  return amount;
}

/** Deal damage to the player, through block. */
function hurtPlayer(combat, raw) {
  let amount = Math.max(0, Math.floor(raw));
  const blocked = Math.min(combat.block, amount);
  combat.block -= blocked;
  amount -= blocked;
  if (blocked > 0) float(combat, 'player', `-${blocked} block`, '#6fb7ff');
  combat.hp -= amount;
  if (amount > 0) float(combat, 'player', `-${amount}`, '#ff5d5d');
  if (combat.hp <= 0) {
    combat.hp = 0;
    combat.phase = PHASE_LOST;
  }
  return amount;
}

/** Draw `n` cards, reshuffling the discard pile when the draw pile runs out. */
export function drawCards(combat, n) {
  for (let i = 0; i < n; i += 1) {
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) return;
      combat.drawPile = shuffle(combat.rng, combat.discardPile.splice(0));
      log(combat, 'The discard pile is shuffled back into the deck.');
    }
    combat.hand.push(combat.drawPile.pop());
  }
}

/** Open a player turn: fresh block, fresh energy, a fresh hand. */
export function startTurn(combat) {
  combat.turn += 1;
  combat.block = 0;
  combat.energy = combat.maxEnergy + combat.nextEnergyBonus;
  combat.nextEnergyBonus = 0;
  if (combat.weakTurns > 0) combat.weakTurns -= 1;
  drawCards(combat, PLAYER.drawPerTurn);
  combat.events.push({ type: 'turn' });
  log(combat, `Turn ${combat.turn}: ${combat.energy} energy, draw ${PLAYER.drawPerTurn}.`);
}

/** The first living enemy, the default target of single-target cards. */
export function firstAlive(combat) {
  return combat.enemies.find((e) => !e.dead) ?? null;
}

/**
 * Play the hand card at `handIndex` on `target` (an enemy, or null for the
 * first living one). Returns { ok, reason } and records events.
 */
export function playCard(combat, handIndex, target) {
  const card = combat.hand[handIndex];
  if (!card) return { ok: false, reason: 'No such card.' };
  if (combat.phase !== PHASE_PLAYER) return { ok: false, reason: 'Not your turn.' };
  if (card.cost > combat.energy) return { ok: false, reason: 'Not enough energy.' };
  const effect = card.effect;
  const needsTarget = (effect.damage > 0 || effect.burn > 0) && !effect.all;
  const foe = target && !target.dead ? target : firstAlive(combat);
  if (needsTarget && !foe) return { ok: false, reason: 'No enemy left.' };

  combat.energy -= card.cost;
  combat.hand.splice(handIndex, 1);
  combat.discardPile.push(card);
  combat.cardsPlayed += 1;
  combat.events.push({ type: 'play', card });
  log(combat, `Played ${card.name}.`);

  const weak = combat.weakTurns > 0;
  const damageOf = (base) => Math.max(0, Math.floor(base * (weak ? COMBAT.weakFactor : 1)));

  if (effect.damage > 0) {
    const targets = effect.all ? combat.enemies.filter((e) => !e.dead) : [foe];
    for (let hit = 0; hit < (effect.hits ?? 1); hit += 1) {
      for (const enemy of targets) hurtEnemy(combat, enemy, damageOf(effect.damage));
    }
    combat.events.push({ type: 'hit' });
  }
  if (effect.burn > 0) {
    const targets = effect.all ? combat.enemies.filter((e) => !e.dead) : [foe];
    for (const enemy of targets) {
      enemy.burn += effect.burn;
      float(combat, enemy, `Burn ${enemy.burn}`, '#ff6b35');
    }
    combat.events.push({ type: 'burn' });
  }
  if (effect.block > 0) {
    combat.block += effect.block;
    float(combat, 'player', `+${effect.block} Block`, '#6fb7ff');
    combat.events.push({ type: 'block' });
  }
  if (effect.energy > 0) combat.energy += effect.energy;
  if (effect.draw > 0) drawCards(combat, effect.draw);
  if (effect.nextEnergy > 0) combat.nextEnergyBonus += effect.nextEnergy;
  if (effect.heal > 0) {
    combat.hp = Math.min(combat.maxHp, combat.hp + effect.heal);
    float(combat, 'player', `+${effect.heal} HP`, '#9be15d');
  }

  if (combat.enemies.every((e) => e.dead)) {
    combat.phase = PHASE_WON;
    combat.events.push({ type: 'win' });
    log(combat, 'Victory! The room is quiet again.');
  }
  return { ok: true };
}

/** Burn ticks, then each living enemy acts on its intent. */
function enemiesAct(combat) {
  for (const enemy of combat.enemies) {
    if (enemy.dead) continue;
    if (enemy.burn > 0) {
      const burnDamage = enemy.burn * COMBAT.burnDamage;
      float(combat, enemy, `Burn -${burnDamage}`, '#ff6b35');
      hurtEnemy(combat, enemy, burnDamage);
      enemy.burn = Math.max(0, enemy.burn - 1);
      if (enemy.dead) continue;
    }
    const intent = enemy.intent;
    if (!intent) continue;
    if (intent.type === 'attack' || intent.type === 'big') {
      const amount = intent.value + enemy.strength;
      hurtPlayer(combat, amount);
      combat.events.push({ type: 'enemyHit', big: intent.type === 'big' });
      log(combat, `${enemy.name} strikes for ${amount}.`);
    } else if (intent.type === 'block') {
      enemy.block += intent.value;
      float(combat, enemy, `+${intent.value} Block`, '#6fb7ff');
      log(combat, `${enemy.name} guards itself.`);
    } else if (intent.type === 'buff') {
      enemy.strength += intent.value;
      float(combat, enemy, `+${intent.value} Strength`, '#ffc46b');
      log(combat, `${enemy.name} kindles itself (+${intent.value} strength).`);
    } else if (intent.type === 'hex') {
      combat.weakTurns = Math.max(combat.weakTurns, intent.value);
      float(combat, 'player', 'Weakened!', '#c98cff');
      log(combat, `${enemy.name} hums the Gloom Hex. You are Weak.`);
    }
    if (combat.phase === PHASE_LOST) return;
  }
  if (combat.enemies.every((e) => e.dead)) {
    combat.phase = PHASE_WON;
    combat.events.push({ type: 'win' });
    return;
  }
  for (const enemy of combat.enemies) {
    if (!enemy.dead) planIntent(combat.rng, enemy);
  }
}

/** End the player's turn: enemies act, then a new turn opens. */
export function endTurn(combat) {
  if (combat.phase !== PHASE_PLAYER) return;
  combat.phase = PHASE_ENEMY;
  combat.events.push({ type: 'endTurn' });
  // The unplayed hand is discarded.
  combat.discardPile.push(...combat.hand.splice(0));
  enemiesAct(combat);
  if (combat.phase === PHASE_ENEMY) {
    combat.phase = PHASE_PLAYER;
    startTurn(combat);
  }
}

/** Age the floating numbers by `dt` seconds. */
export function stepFloats(combat, dt) {
  for (const f of combat.floats) f.life -= dt * 0.9;
  combat.floats = combat.floats.filter((f) => f.life > 0);
  for (const enemy of combat.enemies) {
    if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 4);
  }
}

/** Take and clear the events recorded since the last call. */
export function takeEvents(combat) {
  const events = combat.events;
  combat.events = [];
  return events;
}
