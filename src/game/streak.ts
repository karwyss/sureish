import { daysBetween } from "./daily";

export interface StreakState {
  count: number;
  lastDate: string | null;
  freezeAvailable: boolean;
  freezeUsedOn: string | null;
}

export const FREEZE_RENEWAL_DAYS = 7;

export const initialStreak: StreakState = {
  count: 0,
  lastDate: null,
  freezeAvailable: true,
  freezeUsedOn: null,
};

export function recordCompletion(state: StreakState, date: string): StreakState {
  if (state.lastDate === date) return state;

  let freezeAvailable = state.freezeAvailable;
  if (
    !freezeAvailable &&
    state.freezeUsedOn &&
    daysBetween(state.freezeUsedOn, date) >= FREEZE_RENEWAL_DAYS
  ) {
    freezeAvailable = true;
  }

  if (state.lastDate === null) {
    return { ...state, count: 1, lastDate: date, freezeAvailable };
  }

  const gap = daysBetween(state.lastDate, date);
  if (gap === 1) {
    return { ...state, count: state.count + 1, lastDate: date, freezeAvailable };
  }
  if (gap === 2 && freezeAvailable) {
    return { count: state.count + 1, lastDate: date, freezeAvailable: false, freezeUsedOn: date };
  }
  return { ...state, count: 1, lastDate: date, freezeAvailable };
}
