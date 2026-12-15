import type { Question } from "./types";

/** Days of upcoming daily questions that practice and endless leave out, so they cannot spoil the puzzle. */
export const SPOILER_BUFFER_DAYS = 14;

const WEIGHT = { easy: 3, medium: 2, hard: 1 } as const;

/** Every question except the ones scheduled for today and the next SPOILER_BUFFER_DAYS - 1 days. */
export function practicePool(questions: Question[], schedule: string[][], todayNumber: number): Question[] {
  const start = Math.max(0, todayNumber - 1);
  const held = new Set(schedule.slice(start, start + SPOILER_BUFFER_DAYS).flat());
  return questions.filter((q) => !held.has(q.id));
}

/** A random order without repeats in which easier questions tend to come first. */
export function weightedOrder(pool: Question[], random: () => number = Math.random): Question[] {
  return pool
    .map((q) => ({ q, key: -Math.log(1 - random()) / WEIGHT[q.difficulty] }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.q);
}
