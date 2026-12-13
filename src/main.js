// main.js — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there.
// The game moves between title, map, combat, reward, rest, treasure,
// victory and defeat screens, with a deck overlay on top of most of them.
//
// ?seed=N fixes the run's randomness. ?shot=start|map|combat|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, SCREEN_COMBAT, SCREEN_DECK, SCREEN_DEFEAT, SCREEN_MAP, SCREEN_REST, SCREEN_TITLE, SCREEN_TREASURE, SCREEN_VICTORY, chooseNode, closeDeck, leaveTreasure, openDeck, pickReward, removeDeckCard, restHeal, restRemove, startRun, stepWorld, worldEndTurn, worldPlayCard } from './world.js';
import { ACTION_CONFIRM, ACTION_DECK, ACTION_END_TURN, ACTION_ESCAPE, ACTION_MUTE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
world.targetIndex = null;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best depth then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.best, { x: -1, y: -1 }, scene.time);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let layout = { buttons: [], cards: [], enemies: [], nodes: [] };
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  function announce(message) {
    status.textContent = message;
  }

  function buttonAt(click) {
    if (!click) return null;
    for (const button of layout.buttons ?? []) {
      if (click.x >= button.rect.x && click.x <= button.rect.x + button.rect.w
        && click.y >= button.rect.y && click.y <= button.rect.y + button.rect.h) return button.id;
    }
    return null;
  }

  function cardAt(click) {
    if (!click) return -1;
    for (const card of layout.cards ?? []) {
      if (click.x >= card.rect.x && click.x <= card.rect.x + card.rect.w
        && click.y >= card.rect.y && click.y <= card.rect.y + card.rect.h) return card.index;
    }
    return -1;
  }

  function enemyAt(click) {
    if (!click) return -1;
    for (const enemy of layout.enemies ?? []) {
      if (click.x >= enemy.rect.x && click.x <= enemy.rect.x + enemy.rect.w
        && click.y >= enemy.rect.y && click.y <= enemy.rect.y + enemy.rect.h) return enemy.index;
    }
    return -1;
  }

  function nodeAt(click) {
    if (!click) return null;
    for (const node of layout.nodes ?? []) {
      if (click.x >= node.rect.x && click.x <= node.rect.x + node.rect.w
        && click.y >= node.rect.y && click.y <= node.rect.y + node.rect.h) return node.id;
    }
    return null;
  }

  function beginRun() {
    startRun(world);
    world.targetIndex = null;
    audio.unlock();
    audio.turn();
    announce('A new descent. Choose a room on the map.');
  }

  function backToTitle() {
    if (world.run && world.run.rooms > best) {
      best = world.run.rooms;
      saveBest(best);
    }
    world.screen = SCREEN_TITLE;
    world.run = null;
    world.combat = null;
    announce('Ember Lantern. Press Enter or click to begin.');
  }

  function handleClick(click) {
    if (!click) return;
    audio.unlock();
    const button = buttonAt(click);
    if (button === 'start' && world.screen === SCREEN_TITLE) {
      beginRun();
      return;
    }
    if (button === 'again' && (world.screen === SCREEN_VICTORY || world.screen === SCREEN_DEFEAT)) {
      beginRun();
      return;
    }
    if (button === 'deck') {
      if (world.screen === SCREEN_MAP || world.screen === SCREEN_COMBAT) openDeck(world, world.screen);
      return;
    }
    if (button === 'closeDeck' && world.screen === SCREEN_DECK) {
      closeDeck(world);
      return;
    }
    if (button === 'endTurn' && world.screen === SCREEN_COMBAT) {
      worldEndTurn(world);
      audio.turn();
      return;
    }
    if (button === 'skip' && world.screen === 'reward') {
      pickReward(world, -1);
      audio.reward();
      return;
    }
    if (button === 'restHeal' && world.screen === SCREEN_REST) {
      restHeal(world);
      audio.reward();
      return;
    }
    if (button === 'restRemove' && world.screen === SCREEN_REST) {
      restRemove(world);
      return;
    }
    if (button === 'continue' && world.screen === SCREEN_TREASURE) {
      leaveTreasure(world);
      audio.reward();
      return;
    }
    if (world.screen === SCREEN_MAP) {
      const nodeId = nodeAt(click);
      if (nodeId !== null) {
        const node = world.run.map.nodes.find((n) => n.id === nodeId);
        if (node && chooseNode(world, node)) {
          audio.click();
          world.targetIndex = null;
        }
      }
      return;
    }
    if (world.screen === SCREEN_COMBAT && world.combat) {
      const enemyIndex = enemyAt(click);
      if (enemyIndex >= 0) {
        world.targetIndex = enemyIndex;
        audio.click();
        return;
      }
      const cardIndex = cardAt(click);
      if (cardIndex >= 0) {
        const target = world.targetIndex !== null ? world.combat.enemies[world.targetIndex] : null;
        const result = worldPlayCard(world, cardIndex, target);
        if (result.ok) audio.playCard();
        else announce(result.reason);
      }
      return;
    }
    if (world.screen === 'reward') {
      const cardIndex = cardAt(click);
      if (cardIndex >= 0) {
        pickReward(world, cardIndex);
        audio.reward();
      }
      return;
    }
    if (world.screen === SCREEN_DECK) {
      if (world.deckMode === 'remove') {
        const cardIndex = cardAt(click);
        if (cardIndex >= 0 && removeDeckCard(world, cardIndex)) audio.burn();
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const cardKey = input.takeCardKey();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      if (world.screen === SCREEN_TITLE) beginRun();
      else if (world.screen === SCREEN_VICTORY || world.screen === SCREEN_DEFEAT) beginRun();
    }
    if (actions & ACTION_END_TURN && world.screen === SCREEN_COMBAT) {
      worldEndTurn(world);
      audio.turn();
    }
    if (actions & ACTION_DECK) {
      if (world.screen === SCREEN_DECK) closeDeck(world);
      else if (world.screen === SCREEN_MAP || world.screen === SCREEN_COMBAT) openDeck(world, world.screen);
    }
    if (actions & ACTION_ESCAPE) {
      if (world.screen === SCREEN_DECK) closeDeck(world);
    }
    if (cardKey >= 0 && world.screen === SCREEN_COMBAT && world.combat) {
      const target = world.targetIndex !== null ? world.combat.enemies[world.targetIndex] : null;
      const result = worldPlayCard(world, cardKey, target);
      if (result.ok) audio.playCard();
      else announce(result.reason);
    }
    const click = input.takeClick();
    if (click) handleClick(click);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      stepWorld(world, STEP);
      time += STEP;
      accumulator -= STEP;
    }
    layout = renderer.draw(world, best, input.mouse(), time);
    if ((world.screen === SCREEN_VICTORY || world.screen === SCREEN_DEFEAT) && world.run && world.run.rooms > best) {
      best = world.run.rooms;
      saveBest(best);
    }
  }

  // Leaving the tab pauses nothing (turn-based), but the toast still fades.
  announce('Ember Lantern. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
