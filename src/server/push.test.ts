import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "./league";
import { dueNow, handlePush, localParts, PUSH_SCHEMA, type SubRow } from "./push";

function memoryDb(): { db: Db; raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:");
  raw.exec(PUSH_SCHEMA);
  const db: Db = {
    prepare(sql) {
      const stmt = raw.prepare(sql);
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
  return { db, raw };
}

const P256 = "B".repeat(87);
const AUTH = "a".repeat(22);
const sub = { endpoint: "https://push.example.net/abc123", keys: { p256dh: P256, auth: AUTH } };
let ctx: ReturnType<typeof memoryDb>;
beforeEach(() => {
  ctx = memoryDb();
});
const call = (body: Record<string, unknown> | null) => handlePush(ctx.db, body, () => "2027-01-05T10:00:00Z");

describe("handlePush", () => {
  it("stores and updates a subscription", async () => {
    expect((await call({ action: "subscribe", subscription: sub, tz: "Europe/Warsaw" })).status).toBe(201);
    expect((await call({ action: "subscribe", subscription: sub, tz: "America/New_York" })).status).toBe(201);
    const rows = ctx.raw.prepare("SELECT tz FROM push_subs").all();
    expect(rows).toEqual([{ tz: "America/New_York" }]);
  });
  it("rejects bad endpoints, keys and zones", async () => {
    expect((await call({ action: "subscribe", subscription: { ...sub, endpoint: "http://x.org/a" }, tz: "UTC" })).status).toBe(400);
    expect((await call({ action: "subscribe", subscription: { ...sub, keys: { p256dh: "short", auth: AUTH } }, tz: "UTC" })).status).toBe(400);
    expect((await call({ action: "subscribe", subscription: sub, tz: "Mars/Base" })).status).toBe(400);
    expect((await call(null)).status).toBe(400);
  });
  it("records a played day and removes on unsubscribe", async () => {
    await call({ action: "subscribe", subscription: sub, tz: "UTC" });
    await call({ action: "played", endpoint: sub.endpoint, day: "2027-01-05" });
    expect(ctx.raw.prepare("SELECT last_played FROM push_subs").get()).toEqual({ last_played: "2027-01-05" });
    await call({ action: "unsubscribe", endpoint: sub.endpoint });
    expect(ctx.raw.prepare("SELECT COUNT(*) AS c FROM push_subs").get()).toEqual({ c: 0 });
  });
});

describe("dueNow", () => {
  const row = (over: Partial<SubRow>): SubRow => ({ endpoint: "e", p256dh: "p", auth: "a", tz: "Europe/Warsaw", last_played: null, last_sent: null, ...over });
  // 17:00 UTC is 18:00 in Warsaw in January and 12:00 in New York.
  const at = new Date("2027-01-05T17:00:00Z");

  it("reads the local date and hour in a zone", () => {
    expect(localParts("Europe/Warsaw", at)).toEqual({ date: "2027-01-05", hour: 18 });
    expect(localParts("America/New_York", at)).toEqual({ date: "2027-01-05", hour: 12 });
  });
  it("picks only subscribers whose local hour is the send hour", () => {
    const due = dueNow([row({ endpoint: "pl" }), row({ endpoint: "ny", tz: "America/New_York" })], at);
    expect(due.map((r) => r.endpoint)).toEqual(["pl"]);
  });
  it("sends at most once a day", () => {
    expect(dueNow([row({ last_sent: "2027-01-05" })], at)).toEqual([]);
    expect(dueNow([row({ last_sent: "2027-01-04" })], at)).toHaveLength(1);
  });
  it("skips people who already finished today's puzzle", () => {
    expect(dueNow([row({ last_played: "2027-01-05" })], at)).toEqual([]);
  });
});
