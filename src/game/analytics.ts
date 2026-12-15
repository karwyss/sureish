type EventName =
  | "start"
  | "complete"
  | "share"
  | "return_next_day"
  | "hint_used"
  | "league_join";

declare global {
  interface Window {
    gtag?: (command: "event", name: string, params?: Record<string, string | number>) => void;
  }
}

export function track(name: EventName, params?: Record<string, string | number>): void {
  window.gtag?.("event", name, params);
}
