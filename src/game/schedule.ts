import { isSunday } from "./daily";
import type { Difficulty, Question } from "./types";

export type Mix = Record<Difficulty, number>;

export const WEEKDAY_MIX: Mix = { easy: 3, medium: 2, hard: 0 };
export const SUNDAY_MIX: Mix = { easy: 2, medium: 2, hard: 1 };

export function mixFor(date: string): Mix {
  return isSunday(date) ? SUNDAY_MIX : WEEKDAY_MIX;
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Assigns question ids to consecutive days from launchDate. Pools are consumed in file order. */
export function buildSchedule(questions: Question[], launchDate: string, days: number): string[][] {
  const pools: Record<Difficulty, string[]> = { easy: [], medium: [], hard: [] };
  for (const q of questions) pools[q.difficulty].push(q.id);

  const used: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  const schedule: string[][] = [];

  for (let i = 0; i < days; i++) {
    const mix = mixFor(addDays(launchDate, i));
    const day: string[] = [];
    for (const level of ["easy", "medium", "hard"] as const) {
      for (let k = 0; k < mix[level]; k++) {
        const pool = pools[level];
        if (used[level] >= pool.length) {
          throw new Error(`Not enough ${level} questions for day ${i + 1}`);
        }
        day.push(pool[used[level]++]);
      }
    }
    schedule.push(day);
  }
  return schedule;
}

/** The longest run of full days the question pool can fill, starting at launchDate. */
export function maxSchedule(questions: Question[], launchDate: string): string[][] {
  let schedule: string[][] = [];
  try {
    for (let days = 1; ; days++) schedule = buildSchedule(questions, launchDate, days);
  } catch {
    return schedule;
  }
}
