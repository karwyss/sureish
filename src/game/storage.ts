import type { AnswerRecord } from "./stats";
import { initialStreak, type StreakState } from "./streak";

export interface Guess {
  id: string;
  lower: number;
  upper: number;
}

export interface DayState {
  guesses: Guess[];
  hintQuestionId: string | null;
  done: boolean;
  total: number;
}

export interface Store {
  v: 1;
  days: Record<string, DayState>;
  records: AnswerRecord[];
  streak: StreakState;
  visitDates: string[];
  training?: { records: AnswerRecord[] };
  endless?: { records: AnswerRecord[] };
  leagues?: Record<string, { playerId: string; name: string }>;
  profile?: { name: string; avatar: string };
  pushEndpoint?: string;
  installDismissedOn?: string;
}

const KEY = "sureish:v1";

export function emptyStore(): Store {
  return { v: 1, days: {}, records: [], streak: initialStreak, visitDates: [] };
}

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Store;
    return parsed.v === 1 ? parsed : emptyStore();
  } catch {
    return emptyStore();
  }
}

export function saveStore(store: Store): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}
