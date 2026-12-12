// Deterministic seeded randomness. Every maze, patrol and spark in the
// game draws from one of these streams so a seed always replays the
// same archive, on every machine, every load.

// FNV-1a style hash folded through a final avalanche mix.
export function hashSeedString(text) {
  let hash = 0x811c9dc5;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  return hash >>> 0;
}

// A small fast generator (mulberry family) with handy helpers.
export function createSeededRandom(seedNumber) {
  let state = (seedNumber >>> 0) || 0x9e3779b9;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function nextInt(minInclusive, maxInclusive) {
    const span = maxInclusive - minInclusive + 1;
    return minInclusive + Math.floor(next() * span);
  }

  function range(min, max) {
    return min + next() * (max - min);
  }

  function chance(probability) {
    return next() < probability;
  }

  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  return { next, nextInt, range, chance, pick, shuffle };
}

// One archive per calendar day unless the player pins a seed in the URL.
export function dailySeedString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `emberwick-${year}-${month}-${day}`;
}

// Stable per-cell hash for decoration (tile sheen, stone speckle) so the
// art never shimmers between frames.
export function hashCell(x, y, salt = 0) {
  let h = Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(y + 1, 0x165667b1) ^ Math.imul(salt + 7, 0x9fb21c65);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
