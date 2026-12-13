// world.js — the run itself: title, map, fights, rewards, rest, treasure,
// victory and defeat. It owns the run's state (HP, deck, map, statistics)
// and hands combat.js each fight; the renderer paints whatever screen it is
// on, and main.js feeds it input.

import { COMBAT, PLAYER, REWARD_POOL, STARTER_DECK } from './config.js';
import { makeCard, makeDeck } from './cards.js';
import { createCombat, endTurn, playCard, stepFloats, takeEvents, PHASE_WON, PHASE_LOST } from './combat.js';
import { enemiesFor } from './config.js';
import { currentNode, makeMap, openExits, roomsCleared } from './map.js';
import { pick } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_MAP = 'map';
export const SCREEN_COMBAT = 'combat';
export const SCREEN_REWARD = 'reward';
export const SCREEN_REST = 'rest';
export const SCREEN_TREASURE = 'treasure';
export const SCREEN_VICTORY = 'victory';
export const SCREEN_DEFEAT = 'defeat';
export const SCREEN_DECK = 'deck';

export function createWorld(rng, seed) {
  return {
    rng, seed,
    screen: SCREEN_TITLE,
    run: null,
    combat: null,
    rewardChoices: [],
    treasureCard: null,
    deckMode: 'view',
    returnScreen: SCREEN_MAP,
    shake: 0,
    message: '',
    messageLife: 0,
    targetIndex: null,
    bestDepth: 0,
  };
}

/** Begin a fresh run: a new map, a starter deck, full HP. */
export function startRun(world) {
  world.run = {
    hp: PLAYER.maxHp,
    maxHp: PLAYER.maxHp,
    deck: makeDeck(STARTER_DECK),
    map: makeMap(world.rng),
    nodeId: null,
    rooms: 0,
    cardsPlayed: 0,
    damageDealt: 0,
    turns: 0,
    rewardsTaken: 0,
    bossBeaten: false,
  };
  world.combat = null;
  world.screen = SCREEN_MAP;
  setMessage(world, 'The Sunken Stair waits. Choose your first room.');
  return world.run;
}

/** A short toast message, shown at the top of the screen. */
export function setMessage(world, text) {
  world.message = text;
  world.messageLife = 3;
}

function openCombat(world, node) {
  const run = world.run;
  const ids = enemiesFor(node.row, node.kind, world.rng);
  world.combat = createCombat(world.rng, run.deck, ids, run.hp, run.maxHp);
  world.screen = SCREEN_COMBAT;
  setMessage(world, `${node.kind === 'boss' ? 'The Sunken Choir rises.' : node.kind === 'elite' ? 'An elite bars the stair.' : 'Enemies block the way!'}`);
}

/** Walk into the map node `node` (it must be available). */
export function chooseNode(world, node) {
  const run = world.run;
  if (!run || !node || !node.available || node.visited) return false;
  run.nodeId = node.id;
  // One room per row: the other rooms on this row are left behind.
  for (const other of run.map.nodes) {
    if (other.row === node.row && other.id !== node.id) other.available = false;
  }
  if (node.kind === 'fight' || node.kind === 'elite' || node.kind === 'boss') {
    openCombat(world, node);
  } else if (node.kind === 'rest') {
    world.screen = SCREEN_REST;
    setMessage(world, 'A small fire burns in a stairwell niche. Rest a while.');
  } else if (node.kind === 'treasure') {
    const id = pick(world.rng, REWARD_POOL);
    world.treasureCard = makeCard(id);
    run.deck.push(world.treasureCard);
    run.hp = Math.min(run.maxHp, run.hp + COMBAT.treasureHeal);
    world.screen = SCREEN_TREASURE;
    setMessage(world, `You found ${world.treasureCard.name}!`);
  }
  return true;
}

/** The fight is over: collect the spoils, or end the run. */
function finishCombat(world) {
  const run = world.run;
  const combat = world.combat;
  run.hp = combat.hp;
  run.cardsPlayed += combat.cardsPlayed;
  run.damageDealt += combat.damageDealt;
  run.turns += combat.turn;
  const node = currentNode(run.map, run.nodeId);
  if (combat.phase === PHASE_LOST) {
    endRun(world, false);
    return;
  }
  run.rooms += 1;
  run.hp = Math.min(run.maxHp, run.hp + COMBAT.postFightHeal);
  openExits(run.map, run.nodeId);
  if (node && node.kind === 'boss') {
    run.bossBeaten = true;
    endRun(world, true);
    return;
  }
  // Offer three reward cards, none already offered this time.
  const pool = [...REWARD_POOL];
  world.rewardChoices = [];
  for (let i = 0; i < 3 && pool.length > 0; i += 1) {
    const index = Math.floor(world.rng() * pool.length);
    world.rewardChoices.push(makeCard(pool.splice(index, 1)[0]));
  }
  world.screen = SCREEN_REWARD;
  setMessage(world, `Room cleared. Catch your breath (+${COMBAT.postFightHeal} HP) and take a card.`);
}

/** Take reward card `index` (or -1 to skip), then return to the map. */
export function pickReward(world, index) {
  const run = world.run;
  if (index >= 0 && world.rewardChoices[index]) {
    run.deck.push(world.rewardChoices[index]);
    run.rewardsTaken += 1;
    setMessage(world, `Added ${world.rewardChoices[index].name} to your deck.`);
  } else {
    setMessage(world, 'You leave the cards where they lie.');
  }
  world.rewardChoices = [];
  world.screen = SCREEN_MAP;
}

/** Rest at the fire: heal 30% of max HP. */
export function restHeal(world) {
  const run = world.run;
  const healed = Math.floor(run.maxHp * COMBAT.restHeal);
  run.hp = Math.min(run.maxHp, run.hp + healed);
  openExits(run.map, run.nodeId);
  world.screen = SCREEN_MAP;
  setMessage(world, `You rest by the fire and recover ${healed} HP.`);
}

/** Burn a card at the fire: open the deck in remove mode. */
export function restRemove(world) {
  world.deckMode = 'remove';
  world.returnScreen = SCREEN_REST;
  world.screen = SCREEN_DECK;
}

/** Remove the deck card at `index` (rest site only), then return to the map. */
export function removeDeckCard(world, index) {
  const run = world.run;
  const card = run.deck[index];
  if (!card) return false;
  run.deck.splice(index, 1);
  openExits(run.map, run.nodeId);
  world.screen = SCREEN_MAP;
  setMessage(world, `You burn ${card.name} in the fire. The deck is lighter now.`);
  return true;
}

/** Leave the treasure room and carry on down the stair. */
export function leaveTreasure(world) {
  const run = world.run;
  openExits(run.map, run.nodeId);
  world.screen = SCREEN_MAP;
  setMessage(world, 'You pocket the find and walk on.');
}

/** End the run, win or lose, and record the best depth reached. */
export function endRun(world, won) {
  const run = world.run;
  if (!run) return;
  run.rooms = roomsCleared(run.map);
  if (run.rooms > world.bestDepth) world.bestDepth = run.rooms;
  world.screen = won ? SCREEN_VICTORY : SCREEN_DEFEAT;
  world.combat = null;
}

/** Play a card from the hand; returns the combat's answer. */
export function worldPlayCard(world, handIndex, target) {
  if (!world.combat) return { ok: false, reason: 'No fight.' };
  const result = playCard(world.combat, handIndex, target);
  if (result.ok && (world.combat.phase === PHASE_WON || world.combat.phase === PHASE_LOST)) {
    finishCombat(world);
  }
  return result;
}

/** End the player's turn in the current fight. */
export function worldEndTurn(world) {
  if (!world.combat) return;
  endTurn(world.combat);
  if (world.combat.phase === PHASE_WON || world.combat.phase === PHASE_LOST) {
    finishCombat(world);
  }
}

/** Open the deck overlay (view mode) from `returnScreen`. */
export function openDeck(world, returnScreen) {
  world.deckMode = 'view';
  world.returnScreen = returnScreen;
  world.screen = SCREEN_DECK;
}

/** Close the deck overlay back to where it was opened from. */
export function closeDeck(world) {
  world.screen = world.returnScreen;
}

/** Advance the world by `dt` seconds: floats, shake, messages. */
export function stepWorld(world, dt) {
  if (world.combat) stepFloats(world.combat, dt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 3);
  if (world.messageLife > 0) world.messageLife -= dt;
  // Drain combat events into shake for big hits.
  if (world.combat) {
    for (const event of takeEvents(world.combat)) {
      if (event.type === 'enemyHit' && event.big) world.shake = 1;
      if (event.type === 'win') world.shake = 0.4;
    }
  }
}

/** One-line summary of the run so far, for the map header. */
export function runSummary(world) {
  const run = world.run;
  if (!run) return '';
  return `Rooms ${run.rooms} · Deck ${run.deck.length} · Cards played ${run.cardsPlayed}`;
}
