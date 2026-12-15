const DAY_MS = 86_400_000;

export function localDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function utcDay(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

export function daysBetween(from: string, to: string): number {
  return utcDay(to) - utcDay(from);
}

export function isSunday(date: string): boolean {
  return new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
}

export function puzzleNumber(launchDate: string, date: string): number {
  return Math.max(0, daysBetween(launchDate, date)) + 1;
}

/**
 * The date the archive treats as "today". It trails UTC by 12 hours so a puzzle only enters the
 * archive after it is over in every time zone, down to UTC-12.
 */
export function archiveToday(now: Date): string {
  return new Date(now.getTime() - 12 * 3_600_000).toISOString().slice(0, 10);
}
