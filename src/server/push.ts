import type { Db } from "./league";

export const PUSH_SCHEMA = `CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  tz TEXT NOT NULL,
  last_played TEXT,
  last_sent TEXT,
  created_at TEXT NOT NULL
)`;

/** Local hour at which the reminder goes out. */
export const SEND_HOUR = 18;

const B64U = /^[A-Za-z0-9_-]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface Reply {
  status: number;
  json: unknown;
}

const fail = (status: number, error: string): Reply => ({ status, json: { error } });

function validZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function handlePush(db: Db, body: Record<string, unknown> | null, now: () => string): Promise<Reply> {
  if (!body) return fail(400, "Body must be JSON.");

  if (body.action === "subscribe") {
    const sub = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const auth = sub?.keys?.auth;
    if (typeof endpoint !== "string" || !/^https:\/\/[^\s]{8,480}$/.test(endpoint)) return fail(400, "Invalid subscription endpoint.");
    if (typeof p256dh !== "string" || !B64U.test(p256dh) || p256dh.length !== 87) return fail(400, "Invalid p256dh key.");
    if (typeof auth !== "string" || !B64U.test(auth) || auth.length !== 22) return fail(400, "Invalid auth secret.");
    if (!validZone(body.tz)) return fail(400, "Invalid time zone.");
    await db
      .prepare(
        "INSERT INTO push_subs (endpoint, p256dh, auth, tz, created_at) VALUES (?, ?, ?, ?, ?) " +
          "ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, tz = excluded.tz",
      )
      .bind(endpoint, p256dh, auth, body.tz, now())
      .run();
    return { status: 201, json: { ok: true } };
  }

  if (body.action === "played") {
    if (typeof body.endpoint !== "string" || typeof body.day !== "string" || !DAY.test(body.day)) return fail(400, "Invalid request.");
    await db.prepare("UPDATE push_subs SET last_played = ? WHERE endpoint = ?").bind(body.day, body.endpoint).run();
    return { status: 200, json: { ok: true } };
  }

  if (body.action === "unsubscribe") {
    if (typeof body.endpoint !== "string") return fail(400, "Invalid request.");
    await db.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(body.endpoint).run();
    return { status: 200, json: { ok: true } };
  }

  return fail(400, "Unknown action.");
}

export interface SubRow {
  endpoint: string;
  p256dh: string;
  auth: string;
  tz: string;
  last_played: string | null;
  last_sent: string | null;
}

export function localParts(tz: string, at: Date): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

/** At most one reminder per subscriber per local day, only at SEND_HOUR, never after a finished puzzle. */
export function dueNow(rows: SubRow[], at: Date): SubRow[] {
  return rows.filter((row) => {
    const local = localParts(row.tz, at);
    return local.hour === SEND_HOUR && row.last_sent !== local.date && row.last_played !== local.date;
  });
}
