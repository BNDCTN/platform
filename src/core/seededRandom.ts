/** Uniform in [0, 1). */
export type Random = () => number;

/**
 * Mulberry32. Seeded so the scenery lands in the same place on every load -
 * a layout that reshuffles itself cannot be tuned, or checked against a
 * screenshot.
 */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function between(random: Random, minimum: number, maximum: number): number {
  return minimum + (maximum - minimum) * random();
}
