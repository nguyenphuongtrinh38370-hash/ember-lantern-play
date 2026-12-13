// cards.js — card instances and the deck piles. A card is a fresh object
// copied from its definition in config.js, so one fight never mutates the
// definition another fight reads.

import { CARDS } from './config.js';

/** A fresh, playable copy of the card with this id. */
export function makeCard(id) {
  const def = CARDS[id];
  return { id: def.id, name: def.name, cost: def.cost, kind: def.kind, text: def.text, art: def.art, effect: { ...def.effect } };
}

/** A fresh deck (array of card objects) from a list of card ids. */
export function makeDeck(ids) {
  return ids.map(makeCard);
}

/** Count how many cards in `deck` have this id. */
export function countCard(deck, id) {
  let n = 0;
  for (const card of deck) if (card.id === id) n += 1;
  return n;
}

/** A one-line summary of a deck, e.g. "Ember Flick x4, Guard Glow x3". */
export function deckSummary(deck) {
  const seen = new Map();
  for (const card of deck) seen.set(card.id, (seen.get(card.id) ?? 0) + 1);
  return [...seen.entries()].map(([id, n]) => `${CARDS[id].name}${n > 1 ? ` x${n}` : ''}`).join(', ');
}
