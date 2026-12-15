/** League logic, kept free of Cloudflare types so it can run under test. */

export interface Statement {
  bind(...values: unknown[]): {
    run(): Promise<unknown>;
    all<T>(): Promise<{ results: T[] }>;
    first<T>(): Promise<T | null>;
  };
}

export interface Db {
  prepare(sql: string): Statement;
}

export const SCHEMA = `CREATE TABLE IF NOT EXISTS league_members (
  league_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  day TEXT,
  day_score INTEGER,
  hits30 INTEGER,
  n30 INTEGER,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (league_id, player_id)
)`;

export const MAX_MEMBERS = 30;
const LEAGUE_ID = /^[a-z0-9]{8,16}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface Reply {
  status: number;
  json: unknown;
}

const fail = (status: number, error: string): Reply => ({ status, json: { error } });

function isInt(v: unknown, min: number, max: number): v is number {
  return Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
}

export async function handleLeague(
  db: Db,
  method: string,
  leagueId: string,
  body: Record<string, unknown> | null,
  newId: () => string,
  now: () => string,
): Promise<Reply> {
  if (!LEAGUE_ID.test(leagueId)) return fail(400, "League ids are 8 to 16 lowercase letters and digits.");

  if (method === "GET") {
    const { results } = await db
      .prepare("SELECT name, day, day_score AS dayScore, hits30, n30 FROM league_members WHERE league_id = ? ORDER BY name")
      .bind(leagueId)
      .all<Record<string, unknown>>();
    return { status: 200, json: { members: results } };
  }

  if (method !== "POST" || !body) return fail(405, "Use GET or POST.");

  if (body.action === "join") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > 20 || /[\u0000-\u001f<>]/.test(name)) {
      return fail(400, "Pick a name of 1 to 20 characters without angle brackets.");
    }
    const count = await db
      .prepare("SELECT COUNT(*) AS c FROM league_members WHERE league_id = ?")
      .bind(leagueId)
      .first<{ c: number }>();
    if ((count?.c ?? 0) >= MAX_MEMBERS) return fail(409, `This league is full (${MAX_MEMBERS} players).`);
    const taken = await db
      .prepare("SELECT 1 AS x FROM league_members WHERE league_id = ? AND name = ?")
      .bind(leagueId, name)
      .first();
    if (taken) return fail(409, "Someone in this league already uses that name. Pick another.");
    const playerId = newId();
    await db
      .prepare("INSERT INTO league_members (league_id, player_id, name, updated_at) VALUES (?, ?, ?, ?)")
      .bind(leagueId, playerId, name, now())
      .run();
    return { status: 201, json: { playerId } };
  }

  if (body.action === "score") {
    const { playerId, day, dayScore, hits30, n30 } = body;
    if (typeof playerId !== "string" || playerId.length < 8 || playerId.length > 64) return fail(400, "Missing player id.");
    if (typeof day !== "string" || !DAY.test(day)) return fail(400, "Day must look like 2027-01-31.");
    if (!isInt(dayScore, 0, 500) || !isInt(n30, 0, 150) || !isInt(hits30, 0, 150) || hits30 > n30) {
      return fail(400, "Scores are out of range.");
    }
    const existing = await db
      .prepare("SELECT 1 AS x FROM league_members WHERE league_id = ? AND player_id = ?")
      .bind(leagueId, playerId)
      .first();
    if (!existing) return fail(404, "This player is not in the league. Join again.");
    await db
      .prepare("UPDATE league_members SET day = ?, day_score = ?, hits30 = ?, n30 = ?, updated_at = ? WHERE league_id = ? AND player_id = ?")
      .bind(day, dayScore, hits30, n30, now(), leagueId, playerId)
      .run();
    return { status: 200, json: { ok: true } };
  }

  return fail(400, "Unknown action.");
}
