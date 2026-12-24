// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
// Random cases that are the same on each run, for tests. Each case has its own seed: the base seed plus its number.
// To repeat one failed case: AIKIT_SEED=<its seed> AIKIT_CASES=1. For a longer search by hand: give another
// AIKIT_SEED and a larger AIKIT_CASES, which replaces each count. No test uses the date or Math.random.

const BASE = Number(process.env.AIKIT_SEED || 1000);
const COUNT = Number(process.env.AIKIT_CASES || 0);

/** A small seeded generator (mulberry32): next() in [0, 1), int(n) in [0, n), pick(list), chance(p). */
export function random(seed) {
  let state = seed | 0;
  const next = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n);
  return { next, int, pick: (list) => list[int(list.length)], chance: (p) => next() < p };
}

/** Make all cases first, for a test that runs them in one batch. Returns [{ seed, value }]. */
export function makeCases(count, make) {
  return Array.from({ length: COUNT || count }, (_, i) => ({ seed: BASE + i, value: make(random(BASE + i)) }));
}

/** Run check(value, number) for each case. A failure names the property, the seed and the case. */
export function checkCases(name, made, check) {
  made.forEach(({ seed, value }, i) => {
    try {
      check(value, i);
    } catch (error) {
      throw new Error(`${name}: seed ${seed}, case ${JSON.stringify(value)}\n${error.message}`, { cause: error });
    }
  });
}

/** Make and check `count` cases. */
export function cases(name, count, make, check) {
  checkCases(name, makeCases(count, make), check);
}
