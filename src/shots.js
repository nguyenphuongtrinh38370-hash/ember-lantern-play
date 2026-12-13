// shots.js — the screenshot scenes behind ?shot=start|map|combat|end.
// Each one plays the real rules forward from a fresh run with a fixed seed,
// steered by a simple autopilot (play the best card it can afford, end the
// turn, take the first reward, rest at fires), so every frame is what a
// real game looks like and the same seed always gives the same frame.

import { createRandom } from './random.js';
import {
  SCREEN_COMBAT, SCREEN_DECK, SCREEN_MAP, SCREEN_VICTORY,
  chooseNode, createWorld, leaveTreasure, pickReward, restHeal, startRun,
  worldEndTurn, worldPlayCard,
} from './world.js';

/** The lowest-HP living enemy: the autopilot's target. */
function lowestHpEnemy(combat) {
  let best = null;
  for (const enemy of combat.enemies) {
    if (enemy.dead) continue;
    if (!best || enemy.hp < best.hp) best = enemy;
  }
  return best;
}

/** Damage the living enemies plan to deal next turn, before block. */
function incomingDamage(combat) {
  let total = 0;
  for (const enemy of combat.enemies) {
    if (enemy.dead || !enemy.intent) continue;
    if (enemy.intent.type === 'attack' || enemy.intent.type === 'big') {
      total += enemy.intent.value + enemy.strength;
    }
  }
  return total;
}

/**
 * The hand index the autopilot plays next, or -1 to end the turn:
 * free energy and draw first, then attacks on the weakest enemy, then
 * block when the incoming hit outruns the block, then burn, then anything.
 */
function chooseCard(combat) {
  const hand = combat.hand;
  const energy = combat.energy;
  let best = -1;
  let bestScore = -1;
  hand.forEach((card, i) => {
    if (card.cost > energy) return;
    const e = card.effect;
    let score = 0;
    if (e.energy > 0 || e.draw > 0) score = 90 + (e.energy ?? 0) * 10 + (e.draw ?? 0) * 5;
    else if (e.damage > 0) score = 70 + e.damage * (e.hits ?? 1) + (e.all ? 15 : 0);
    else if (e.burn > 0) score = 55 + e.burn * 4;
    else if (e.block > 0) score = incomingDamage(combat) > combat.block ? 60 + e.block : 20;
    else score = 30;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** Play one combat to its end with the autopilot. Returns 'won' | 'lost'. */
function autopilotCombat(world) {
  let guard = 0;
  while (world.screen === SCREEN_COMBAT && world.combat && guard < 200) {
    guard += 1;
    for (let i = 0; i < 30; i += 1) {
      if (world.screen !== SCREEN_COMBAT || !world.combat) break;
      const index = chooseCard(world.combat);
      if (index < 0) break;
      const result = worldPlayCard(world, index, lowestHpEnemy(world.combat));
      if (!result.ok) break;
    }
    if (world.screen !== SCREEN_COMBAT || !world.combat) break;
    worldEndTurn(world);
  }
  return world.screen === SCREEN_COMBAT ? 'stuck' : (world.combat ? 'fighting' : 'done');
}

/** Walk the map with the autopilot until the run ends. Returns the screen. */
function autopilotRun(world) {
  let guard = 0;
  while (guard < 400) {
    guard += 1;
    if (world.screen === SCREEN_MAP) {
      const node = world.run.map.nodes.find((n) => n.available && !n.visited);
      if (!node) return world.screen;
      chooseNode(world, node);
    } else if (world.screen === SCREEN_COMBAT) {
      autopilotCombat(world);
    } else if (world.screen === 'reward') {
      pickReward(world, 0);
    } else if (world.screen === 'rest') {
      restHeal(world);
    } else if (world.screen === 'treasure') {
      leaveTreasure(world);
    } else if (world.screen === SCREEN_VICTORY || world.screen === 'defeat') {
      return world.screen;
    } else {
      return world.screen;
    }
  }
  return world.screen;
}

/** Reset `world` in place to a fresh run with this seed. */
function resetWorld(world, seed) {
  Object.assign(world, createWorld(createRandom(seed), seed));
}

/**
 * Set `world` to the named scene (start, map, combat or end; any other name
 * is start) and return the screen to draw over it and the best depth and
 * clock time to show.
 */
export function stageShot(name, world) {
  if (name === 'combat') {
    resetWorld(world, 1);
    startRun(world);
    const node = world.run.map.nodes.find((n) => n.available && !n.visited);
    chooseNode(world, node);
    // One full turn, then two cards into turn two: a hand, a discard pile,
    // intents on show, and energy spent.
    autopilotCombatTurn(world);
    return { screen: SCREEN_COMBAT, best: 0, time: 0.8 };
  }
  if (name === 'map') {
    resetWorld(world, 1);
    startRun(world);
    const node = world.run.map.nodes.find((n) => n.available && !n.visited);
    chooseNode(world, node);
    autopilotCombat(world);
    if (world.screen === 'reward') pickReward(world, 0);
    return { screen: SCREEN_MAP, best: 0, time: 1.2 };
  }
  if (name === 'end') {
    let bestRooms = -1;
    let bestSeed = 1;
    for (let seed = 1; seed <= 40; seed += 1) {
      resetWorld(world, seed);
      startRun(world);
      const screen = autopilotRun(world);
      if (screen === SCREEN_VICTORY) {
        return { screen: SCREEN_VICTORY, best: world.run.rooms, time: 1.5 };
      }
      const rooms = world.run ? world.run.rooms : 0;
      if (rooms > bestRooms) {
        bestRooms = rooms;
        bestSeed = seed;
      }
    }
    // No seed won: show the deepest defeat instead (still a real end screen).
    resetWorld(world, bestSeed);
    startRun(world);
    autopilotRun(world);
    return { screen: world.screen, best: bestRooms, time: 1.5 };
  }
  // start (and anything else): the title screen.
  resetWorld(world, 1);
  return { screen: 'title', best: 0, time: 2.5 };
}

/** Play one turn with the autopilot, then open the next turn and play two cards. */
function autopilotCombatTurn(world) {
  // Turn one: play everything useful, then end the turn.
  for (let i = 0; i < 30; i += 1) {
    if (world.screen !== SCREEN_COMBAT || !world.combat) return;
    const index = chooseCard(world.combat);
    if (index < 0) break;
    const result = worldPlayCard(world, index, lowestHpEnemy(world.combat));
    if (!result.ok) break;
  }
  if (world.screen !== SCREEN_COMBAT || !world.combat) return;
  worldEndTurn(world);
  // Turn two: play two cards and stop, mid-turn.
  let played = 0;
  for (let i = 0; i < 30 && played < 2; i += 1) {
    if (world.screen !== SCREEN_COMBAT || !world.combat) return;
    const index = chooseCard(world.combat);
    if (index < 0) break;
    const result = worldPlayCard(world, index, lowestHpEnemy(world.combat));
    if (!result.ok) break;
    played += 1;
  }
  if (world.combat) world.targetIndex = 0;
}
