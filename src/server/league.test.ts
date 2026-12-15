import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { handleLeague, MAX_MEMBERS, SCHEMA, type Db } from "./league";

function memoryDb(): Db {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(SCHEMA);
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        bind(...values) {
          const v = values as never[];
          return {
            run: async () => stmt.run(...v),
            all: async <T,>() => ({ results: stmt.all(...v) as T[] }),
            first: async <T,>() => (stmt.get(...v) as T | undefined) ?? null,
          };
        },
      };
    },
  };
}

let db: Db;
let counter = 0;
const call = (method: string, id: string, body: Record<string, unknown> | null = null) =>
  handleLeague(db, method, id, body, () => `player-${++counter}-xxxxxxxx`, () => "2027-01-05T10:00:00Z");

beforeEach(() => {
  db = memoryDb();
  counter = 0;
});

describe("league", () => {
  it("rejects bad league ids", async () => {
    expect((await call("GET", "BAD ID")).status).toBe(400);
  });

  it("joins, scores and lists a member", async () => {
    const joined = await call("POST", "abcd1234", { action: "join", name: "Ola" });
    expect(joined.status).toBe(201);
    const { playerId } = joined.json as { playerId: string };
    const scored = await call("POST", "abcd1234", { action: "score", playerId, day: "2027-01-05", dayScore: 320, hits30: 12, n30: 15 });
    expect(scored.status).toBe(200);
    const list = await call("GET", "abcd1234");
    expect((list.json as { members: unknown }).members).toEqual([{ name: "Ola", day: "2027-01-05", dayScore: 320, hits30: 12, n30: 15 }]);
  });

  it("keeps leagues apart", async () => {
    await call("POST", "aaaaaaaa", { action: "join", name: "Ola" });
    expect(((await call("GET", "bbbbbbbb")).json as { members: unknown }).members).toEqual([]);
  });

  it("refuses a duplicate name in one league", async () => {
    await call("POST", "abcd1234", { action: "join", name: "Ola" });
    expect((await call("POST", "abcd1234", { action: "join", name: "Ola" })).status).toBe(409);
  });

  it("validates names", async () => {
    expect((await call("POST", "abcd1234", { action: "join", name: "" })).status).toBe(400);
    expect((await call("POST", "abcd1234", { action: "join", name: "x".repeat(21) })).status).toBe(400);
    expect((await call("POST", "abcd1234", { action: "join", name: "<b>" })).status).toBe(400);
  });

  it("caps the league size", async () => {
    for (let i = 0; i < MAX_MEMBERS; i++) await call("POST", "abcd1234", { action: "join", name: `p${i}` });
    expect((await call("POST", "abcd1234", { action: "join", name: "late" })).status).toBe(409);
  });

  it("rejects impossible scores and unknown players", async () => {
    const { playerId } = (await call("POST", "abcd1234", { action: "join", name: "Ola" })).json as { playerId: string };
    const bad = { action: "score", playerId, day: "2027-01-05", dayScore: 501, hits30: 1, n30: 2 };
    expect((await call("POST", "abcd1234", bad)).status).toBe(400);
    expect((await call("POST", "abcd1234", { ...bad, dayScore: 100, hits30: 3 })).status).toBe(400);
    expect((await call("POST", "abcd1234", { ...bad, dayScore: 100, playerId: "unknown-player" })).status).toBe(404);
  });
});

describe("party game", () => {
  const join = async (id: string, name: string) =>
    ((await call("POST", id, { action: "join", name })).json as { playerId: string }).playerId;
  const state = async (id: string) =>
    (await call("GET", id)).json as { game: { status: string; settings: Record<string, unknown>; round: number; seed: number; hostName: string }; scores: { name: string; score: number }[] };

  it("makes the first player the host and starts in the lobby", async () => {
    await join("party0001", "Ola");
    await join("party0001", "Kuba");
    const s = await state("party0001");
    expect(s.game.hostName).toBe("Ola");
    expect(s.game.status).toBe("lobby");
    expect(s.game.settings).toEqual({ questions: 5, seconds: 30, hints: true, difficulty: "mixed" });
  });

  it("lets only the host change settings and start", async () => {
    const host = await join("party0002", "Ola");
    const guest = await join("party0002", "Kuba");
    const settings = { questions: 8, seconds: 20, hints: false, difficulty: "easy" };
    expect((await call("POST", "party0002", { action: "settings", playerId: guest, settings })).status).toBe(403);
    expect((await call("POST", "party0002", { action: "settings", playerId: host, settings })).status).toBe(200);
    expect((await call("POST", "party0002", { action: "settings", playerId: host, settings: { ...settings, questions: 99 } })).status).toBe(400);
    expect((await call("POST", "party0002", { action: "start", playerId: guest })).status).toBe(403);
    expect((await call("POST", "party0002", { action: "start", playerId: host })).status).toBe(200);
    const s = await state("party0002");
    expect(s.game.status).toBe("playing");
    expect(s.game.round).toBe(1);
    expect(s.game.settings).toEqual(settings);
    expect(s.game.seed).toBeGreaterThan(0);
    expect((await call("POST", "party0002", { action: "settings", playerId: host, settings })).status).toBe(409);
  });

  it("accepts scores only for the running round and ranks them", async () => {
    const host = await join("party0003", "Ola");
    const guest = await join("party0003", "Kuba");
    await call("POST", "party0003", { action: "start", playerId: host });
    const bad = await call("POST", "party0003", { action: "submit", playerId: guest, round: 1, score: 999, hits: 1, n: 5 });
    expect(bad.status).toBe(400);
    expect((await call("POST", "party0003", { action: "submit", playerId: guest, round: 2, score: 100, hits: 1, n: 5 })).status).toBe(409);
    await call("POST", "party0003", { action: "submit", playerId: host, round: 1, score: 210, hits: 3, n: 5 });
    await call("POST", "party0003", { action: "submit", playerId: guest, round: 1, score: 340, hits: 4, n: 5 });
    const s = await state("party0003");
    expect(s.scores.map((x) => x.name)).toEqual(["Kuba", "Ola"]);
    await call("POST", "party0003", { action: "lobby", playerId: host });
    expect((await state("party0003")).game.status).toBe("lobby");
    await call("POST", "party0003", { action: "start", playerId: host });
    expect((await state("party0003")).scores).toEqual([]);
  });
});
