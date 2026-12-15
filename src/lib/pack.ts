import raw from "../../data/questions.json";
import { SITE } from "../config/site";
import { archiveToday, puzzleNumber } from "../game/daily";
import { maxSchedule } from "../game/schedule";
import type { Question } from "../game/types";

export const questions = raw as Question[];
export const byId = new Map(questions.map((q) => [q.id, q]));
export const schedule = maxSchedule(questions, SITE.launchDate);

export function buildToday(): string {
  return process.env.SUREISH_TODAY ?? archiveToday(new Date());
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface PastPuzzle {
  number: number;
  date: string;
  questions: Question[];
}

/** Puzzles before today. Today's questions stay out of the archive so the HTML never spoils them. */
export function pastPuzzles(today = buildToday()): PastPuzzle[] {
  if (today < SITE.launchDate) return [];
  const current = puzzleNumber(SITE.launchDate, today);
  return schedule.slice(0, Math.min(current - 1, schedule.length)).map((ids, i) => ({
    number: i + 1,
    date: addDays(SITE.launchDate, i),
    questions: ids.map((id) => byId.get(id) as Question),
  }));
}

export function pageTitle(q: Question): string {
  return q.title ?? q.text.replace(/\?$/, "");
}

export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}
