import { describe, expect, it } from "vitest";
import { practicePool, SPOILER_BUFFER_DAYS, weightedOrder } from "./pool";
import type { Question } from "./types";

const q = (id: string, difficulty: Question["difficulty"]) => ({ id, difficulty }) as Question;

describe("practicePool", () => {
  const questions = Array.from({ length: 100 }, (_, i) => q(`q${i}`, "easy"));
  const schedule = Array.from({ length: 20 }, (_, d) => [0, 1, 2, 3, 4].map((k) => `q${d * 5 + k}`));

  it("holds back today and the next days of the schedule", () => {
    const ids = new Set(practicePool(questions, schedule, 1).map((x) => x.id));
    expect(ids.has("q0")).toBe(false);
    expect(ids.has(`q${SPOILER_BUFFER_DAYS * 5 - 1}`)).toBe(false);
    expect(ids.has(`q${SPOILER_BUFFER_DAYS * 5}`)).toBe(true);
  });
  it("opens past days as the date moves on", () => {
    const ids = new Set(practicePool(questions, schedule, 6).map((x) => x.id));
    expect(ids.has("q0")).toBe(true);
    expect(ids.has("q25")).toBe(false);
  });
  it("keeps questions that are not scheduled at all", () => {
    expect(practicePool(questions, schedule, 1).some((x) => x.id === "q99")).toBe(true);
  });
});

describe("weightedOrder", () => {
  it("returns every question once", () => {
    const pool = [q("a", "easy"), q("b", "hard"), q("c", "medium")];
    expect(weightedOrder(pool).map((x) => x.id).sort()).toEqual(["a", "b", "c"]);
  });
  it("tends to put easy questions first", () => {
    const pool = [...Array.from({ length: 50 }, (_, i) => q(`e${i}`, "easy")), ...Array.from({ length: 50 }, (_, i) => q(`h${i}`, "hard"))];
    let easyInFirst20 = 0;
    for (let run = 0; run < 50; run++) easyInFirst20 += weightedOrder(pool).slice(0, 20).filter((x) => x.difficulty === "easy").length;
    expect(easyInFirst20 / 50).toBeGreaterThan(13);
  });
});
