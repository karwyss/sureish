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
);

CREATE TABLE IF NOT EXISTS party_games (
  league_id TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  status TEXT NOT NULL,
  settings TEXT NOT NULL,
  round INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS party_scores (
  league_id TEXT NOT NULL,
  round INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  hits INTEGER NOT NULL,
  n INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (league_id, round, player_id)
);`;

export interface PartySettings {
  questions: number;
  /** Seconds per question, 0 for no limit. */
  seconds: number;
  hints: boolean;
  difficulty: "easy" | "mixed" | "hard";
}

export const DEFAULT_SETTINGS: PartySettings = { questions: 5, seconds: 30, hints: true, difficulty: "mixed" };
export const SECONDS_CHOICES = [0, 10, 20, 30, 60];

export function parseSettings(raw: unknown): PartySettings | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (!isInt(s.questions, 3, 20) || !isInt(s.seconds, 0, 60) || !SECONDS_CHOICES.includes(s.seconds as number)) return null;
  if (typeof s.hints !== "boolean") return null;
  if (s.difficulty !== "easy" && s.difficulty !== "mixed" && s.difficulty !== "hard") return null;
  return { questions: s.questions, seconds: s.seconds as number, hints: s.hints, difficulty: s.difficulty };
}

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
    const game = await db
      .prepare("SELECT g.status AS status, g.settings AS settings, g.round AS round, g.seed AS seed, m.name AS hostName FROM party_games g LEFT JOIN league_members m ON m.league_id = g.league_id AND m.player_id = g.host_id WHERE g.league_id = ?")
      .bind(leagueId)
      .first<{ status: string; settings: string; round: number; seed: number; hostName: string | null }>();
    const round = game?.round ?? 0;
    const scores = game
      ? (
          await db
            .prepare("SELECT m.name AS name, s.score AS score, s.hits AS hits, s.n AS n FROM party_scores s JOIN league_members m ON m.league_id = s.league_id AND m.player_id = s.player_id WHERE s.league_id = ? AND s.round = ? ORDER BY s.score DESC, m.name")
            .bind(leagueId, round)
            .all<Record<string, unknown>>()
        ).results
      : [];
    return {
      status: 200,
      json: {
        members: results,
        game: game
          ? { status: game.status, settings: JSON.parse(game.settings) as PartySettings, round, seed: game.seed, hostName: game.hostName }
          : { status: "lobby", settings: DEFAULT_SETTINGS, round: 0, seed: 0, hostName: null },
        scores,
      },
    };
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
    await db
      .prepare("INSERT OR IGNORE INTO party_games (league_id, host_id, status, settings, round, seed, updated_at) VALUES (?, ?, 'lobby', ?, 0, 0, ?)")
      .bind(leagueId, playerId, JSON.stringify(DEFAULT_SETTINGS), now())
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

  const playerId = body.playerId;
  if (typeof playerId !== "string" || playerId.length < 8 || playerId.length > 64) return fail(400, "Missing player id.");
  const member = await db
    .prepare("SELECT 1 AS x FROM league_members WHERE league_id = ? AND player_id = ?")
    .bind(leagueId, playerId)
    .first();
  if (!member) return fail(404, "This player is not in the party. Join again.");
  const game = await db
    .prepare("SELECT host_id AS hostId, status, settings, round FROM party_games WHERE league_id = ?")
    .bind(leagueId)
    .first<{ hostId: string; status: string; settings: string; round: number }>();
  if (!game) return fail(404, "This party has no game yet.");
  const host = game.hostId === playerId;

  if (body.action === "settings") {
    if (!host) return fail(403, "Only the host can change the settings.");
    if (game.status !== "lobby") return fail(409, "Settings can only change in the lobby.");
    const settings = parseSettings(body.settings);
    if (!settings) return fail(400, "Those settings are out of range.");
    await db
      .prepare("UPDATE party_games SET settings = ?, updated_at = ? WHERE league_id = ?")
      .bind(JSON.stringify(settings), now(), leagueId)
      .run();
    return { status: 200, json: { ok: true } };
  }

  if (body.action === "start") {
    if (!host) return fail(403, "Only the host can start a round.");
    if (game.status !== "lobby") return fail(409, "A round is already running.");
    const seed = Math.floor(Math.random() * 2147483646) + 1;
    await db
      .prepare("UPDATE party_games SET status = 'playing', round = round + 1, seed = ?, updated_at = ? WHERE league_id = ?")
      .bind(seed, now(), leagueId)
      .run();
    return { status: 200, json: { ok: true, round: game.round + 1 } };
  }

  if (body.action === "lobby") {
    if (!host) return fail(403, "Only the host can go back to the lobby.");
    await db
      .prepare("UPDATE party_games SET status = 'lobby', updated_at = ? WHERE league_id = ?")
      .bind(now(), leagueId)
      .run();
    return { status: 200, json: { ok: true } };
  }

  if (body.action === "submit") {
    const settings = JSON.parse(game.settings) as PartySettings;
    const { round, score, hits, n } = body;
    if (game.status !== "playing" || round !== game.round) return fail(409, "That round is not running.");
    if (n !== settings.questions || !isInt(hits, 0, settings.questions) || !isInt(score, 0, 100 * settings.questions)) {
      return fail(400, "Scores are out of range.");
    }
    await db
      .prepare("INSERT OR REPLACE INTO party_scores (league_id, round, player_id, score, hits, n, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(leagueId, game.round, playerId, score, hits, n, now())
      .run();
    return { status: 200, json: { ok: true } };
  }

  return fail(400, "Unknown action.");
}
