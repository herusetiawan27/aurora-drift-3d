// random.js — a tiny seeded RNG (mulberry32) so scenery layout and the
// screenshot scenes are identical on every run for a given seed.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickRange(rng, low, high) {
  return low + rng() * (high - low);
}
