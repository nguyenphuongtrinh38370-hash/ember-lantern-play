// random.js — a small seeded generator and helpers. The same seed always
// deals the same run, which is what the screenshot staging relies on.

/** Mulberry32: a tiny, fast seeded PRNG. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max). */
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min));
}

/** One element of `items`, uniformly. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** A weighted pick from [{ value, weight }] (or any objects with `weight`). */
export function weighted(rng, items) {
  let total = 0;
  for (const item of items) total += item.weight;
  let roll = rng() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

/** Fisher-Yates shuffle, in place, driven by `rng`. */
export function shuffle(rng, array) {
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = array[i];
    array[i] = array[j];
    array[j] = tmp;
  }
  return array;
}
