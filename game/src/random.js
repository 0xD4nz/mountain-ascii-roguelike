// A small seeded random number generator (mulberry32): the same seed gives the
// same mountain, which is what makes the screenshot scenes repeatable. A string
// seed is hashed to a number first, so ?seed=3 and ?seed=araleth both work.

export function hashSeed(value) {
  let h = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    h ^= text.charCodeAt(index);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
