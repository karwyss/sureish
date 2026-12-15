import { daysBetween } from "./daily";

export interface AnswerRecord {
  date: string;
  questionId: string;
  hit: boolean;
  /** Interval width divided by the plausible range width, in the question's scale. */
  relativeWidth: number;
  points: number;
}

export type PlayerType = "Overconfident" | "Calibrated" | "Cautious";

export const MIN_QUESTIONS_FOR_TYPE = 20;
export const WINDOW_DAYS = 30;
export const TARGET_RATE = 0.8;

export function inWindow(records: AnswerRecord[], today: string): AnswerRecord[] {
  return records.filter((r) => {
    const age = daysBetween(r.date, today);
    return age >= 0 && age < WINDOW_DAYS;
  });
}

export function calibration(records: AnswerRecord[], today: string) {
  const recent = inWindow(records, today);
  const hits = recent.filter((r) => r.hit).length;
  return {
    n: recent.length,
    hits,
    declared: TARGET_RATE,
    actual: recent.length ? hits / recent.length : null,
  };
}

export function playerType(records: AnswerRecord[], today: string): PlayerType | null {
  const { n, actual } = calibration(records, today);
  if (n < MIN_QUESTIONS_FOR_TYPE || actual === null) return null;
  if (actual < 0.65) return "Overconfident";
  if (actual <= 0.9) return "Calibrated";
  return "Cautious";
}

export function averageWidth(records: AnswerRecord[]): number | null {
  if (!records.length) return null;
  return records.reduce((sum, r) => sum + r.relativeWidth, 0) / records.length;
}

export function bestDay(records: AnswerRecord[]): { date: string; points: number } | null {
  const totals = new Map<string, number>();
  for (const r of records) totals.set(r.date, (totals.get(r.date) ?? 0) + r.points);
  let best: { date: string; points: number } | null = null;
  for (const [date, points] of totals) {
    if (!best || points > best.points) best = { date, points };
  }
  return best;
}
