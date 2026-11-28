// Seeded generator for the rating sets. Pure: same seed, same sets.
export const SEED = 20240611;
export const SET_COUNT = 40;
export const AGENT_COUNT = 3;
export const TASK_COUNT = 9;

export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeSets(seed = SEED, count = SET_COUNT, agents = AGENT_COUNT, tasks = TASK_COUNT) {
  const rnd = mulberry32(seed);
  return Array.from({ length: count }, (_, k) => ({
    id: k + 1,
    costs: Array.from({ length: agents }, () =>
      Array.from({ length: tasks }, () => 1 + Math.floor(rnd() * 10))),
  }));
}
