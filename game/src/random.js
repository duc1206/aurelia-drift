// A small seeded generator (mulberry32) so one seed always builds the same sector:
// the same planets in the same places, the same asteroids, the same starfield.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one entry of `list` with the seeded generator. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** An integer in [min, max] from the seeded generator. */
export function intIn(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** A float in [min, max) from the seeded generator. */
export function floatIn(random, min, max) {
  return min + random() * (max - min);
}
