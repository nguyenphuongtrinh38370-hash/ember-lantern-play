// map.js — the run's map: rows of rooms down the Sunken Stair, ending in
// the boss. Nodes link to the next row's nearby nodes, so every run offers
// real route choices; the run ends when the boss room is cleared.

import { MAP, ROW_KINDS } from './config.js';
import { pick } from './random.js';

/** Build a fresh map. `rng` decides which columns hold which kinds. */
export function makeMap(rng) {
  const nodes = [];
  let id = 0;
  for (let row = 0; row < MAP.rows; row += 1) {
    const kinds = [...ROW_KINDS[row]];
    // Shuffle which column holds which kind, so the map differs each run.
    for (let i = kinds.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    for (let col = 0; col < MAP.columns; col += 1) {
      nodes.push({
        id: id++, row, col, kind: kinds[col],
        next: [], visited: false, available: row === 0,
      });
    }
  }
  // Boss node at the bottom.
  const boss = { id: id++, row: MAP.rows, col: 1.5, kind: 'boss', next: [], visited: false, available: false };
  nodes.push(boss);
  // Link each node to the next row's nodes within one column of it.
  for (const node of nodes) {
    if (node.kind === 'boss') continue;
    const nextRow = node.row + 1;
    for (const other of nodes) {
      if (other.row !== nextRow) continue;
      if (Math.abs(other.col - node.col) <= 1.2) node.next.push(other.id);
    }
    if (node.next.length === 0) {
      // Guarantee a way forward: link to the nearest node of the next row.
      let best = null;
      for (const other of nodes) {
        if (other.row !== nextRow) continue;
        if (!best || Math.abs(other.col - node.col) < Math.abs(best.col - node.col)) best = other;
      }
      if (best) node.next.push(best.id);
    }
  }
  return { nodes, bossId: boss.id };
}

/** The node the player stands on, or null before the first room. */
export function currentNode(map, nodeId) {
  return map.nodes.find((n) => n.id === nodeId) ?? null;
}

/** After clearing `nodeId`, mark its exits available and return them. */
export function openExits(map, nodeId) {
  const node = currentNode(map, nodeId);
  if (!node) return [];
  node.visited = true;
  const exits = [];
  for (const nextId of node.next) {
    const next = currentNode(map, nextId);
    if (next && !next.visited) {
      next.available = true;
      exits.push(next);
    }
  }
  return exits;
}

/** How many rooms the player has cleared so far. */
export function roomsCleared(map) {
  return map.nodes.filter((n) => n.visited).length;
}

/** A short label for a node kind, drawn on the map. */
export function kindLabel(kind) {
  switch (kind) {
    case 'fight': return 'Fight';
    case 'elite': return 'Elite';
    case 'rest': return 'Rest';
    case 'treasure': return 'Treasure';
    case 'boss': return 'Boss';
    default: return kind;
  }
}

/** The map glyph drawn inside a node. */
export function kindGlyph(kind) {
  switch (kind) {
    case 'fight': return '⚔';
    case 'elite': return '💀';
    case 'rest': return '🔥';
    case 'treasure': return '◆';
    case 'boss': return '♛';
    default: return '?';
  }
}

/** A random room flavour line, for the map header. */
export function flavourLine(rng) {
  return pick(rng, [
    'The stair winds down. Your lantern is the only warm thing here.',
    'Damp stone. Somewhere below, the Choir is tuning up.',
    'Embers drift upward, the wrong way, like the stair is breathing.',
    'A moth lands on your lantern and burns. You keep walking.',
    'The dark down here is old. Your light is newer, and stubborn.',
  ]);
}
