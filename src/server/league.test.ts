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
    expect(list.json).toEqual({ members: [{ name: "Ola", day: "2027-01-05", dayScore: 320, hits30: 12, n30: 15 }] });
  });

  it("keeps leagues apart", async () => {
    await call("POST", "aaaaaaaa", { action: "join", name: "Ola" });
    expect((await call("GET", "bbbbbbbb")).json).toEqual({ members: [] });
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
