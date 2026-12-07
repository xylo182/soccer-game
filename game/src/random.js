// A small seeded random number generator (mulberry32): the same seed gives the same
// match, which is what makes the screenshot scenes repeatable. Game logic never
// touches Math.random or the clock; everything random flows through this.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value between min (inclusive) and max (exclusive) from a seeded generator. */
export function randomInRange(random, min, max) {
  return min + random() * (max - min);
}
