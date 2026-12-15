import { describe, expect, it } from "vitest";
import { hitFor, intervalScore, isHit, isTooWide, questionPoints } from "./scoring";

const lin = { scale: "linear", min: 0, max: 100, value: 50 } as const;
const log = { scale: "log", min: 1, max: 10000, value: 100 } as const;

describe("intervalScore", () => {
  it("equals the width when the value is inside", () => {
    expect(intervalScore(40, 60, 50)).toBe(20);
  });
  it("adds 10x the miss below the interval (alpha 0.2)", () => {
    expect(intervalScore(60, 70, 50)).toBeCloseTo(10 + 10 * 10);
  });
  it("adds 10x the miss above the interval", () => {
    expect(intervalScore(30, 40, 50)).toBeCloseTo(10 + 10 * 10);
  });
  it("counts boundaries as inside", () => {
    expect(intervalScore(50, 70, 50)).toBe(20);
    expect(intervalScore(30, 50, 50)).toBe(20);
  });
});

describe("questionPoints", () => {
  it("gives 100 for a zero width interval on the value", () => {
    expect(questionPoints(lin, { lower: 50, upper: 50 })).toBe(100);
  });
  it("gives 0 for the full plausible range", () => {
    expect(questionPoints(lin, { lower: 0, upper: 100 })).toBe(0);
  });
  it("gives 0 and no hit for any range wider than half the slider", () => {
    expect(isTooWide(lin, { lower: 20, upper: 80 })).toBe(true);
    expect(questionPoints(lin, { lower: 20, upper: 80 })).toBe(0);
    expect(hitFor(lin, { lower: 20, upper: 80 })).toBe(false);
    expect(hitFor(lin, { lower: 25, upper: 75 })).toBe(true);
  });
  it("scores a narrow hit above a wide hit", () => {
    const narrow = questionPoints(lin, { lower: 45, upper: 55 });
    const wide = questionPoints(lin, { lower: 25, upper: 75 });
    expect(narrow).toBe(90);
    expect(wide).toBe(50);
  });
  it("never goes below 0 on a big miss", () => {
    expect(questionPoints(lin, { lower: 90, upper: 95 })).toBe(0);
  });
  it("measures width in decades for log questions", () => {
    expect(questionPoints(log, { lower: 10, upper: 1000 })).toBe(50);
    expect(questionPoints(log, { lower: 100, upper: 100 })).toBe(100);
  });
  it("takes 20% off when the hint was used", () => {
    expect(questionPoints(lin, { lower: 45, upper: 55 }, true)).toBe(72);
  });
  it("keeps the daily maximum at 500", () => {
    const total = Array.from({ length: 5 }, () =>
      questionPoints(lin, { lower: 50, upper: 50 }),
    ).reduce((a, b) => a + b, 0);
    expect(total).toBe(500);
  });
});

describe("isHit", () => {
  it("compares the truth at 3 significant digits, like the slider", () => {
    expect(isHit(6371, { lower: 6300, upper: 6370 })).toBe(true);
  });
  it("is inclusive on both ends", () => {
    expect(isHit(5, { lower: 5, upper: 9 })).toBe(true);
    expect(isHit(9, { lower: 5, upper: 9 })).toBe(true);
    expect(isHit(10, { lower: 5, upper: 9 })).toBe(false);
  });
});

describe("error margin", () => {
  const year = { scale: "linear", min: 1900, max: 2025, value: 2000 } as const;
  it("counts a miss of 2 years as a hit and does not zero the score", () => {
    expect(hitFor(year, { lower: 1990, upper: 1998 })).toBe(true);
    expect(questionPoints(year, { lower: 1990, upper: 1998 })).toBe(Math.round(100 * (1 - 8 / 125)));
  });
  it("still scores zero for a big miss", () => {
    expect(hitFor(year, { lower: 1920, upper: 1930 })).toBe(false);
    expect(questionPoints(year, { lower: 1920, upper: 1930 })).toBe(0);
  });
  it("keeps whole-number truths exact instead of rounding 1891 to 1890", () => {
    const naismith = { scale: "linear", min: 1700, max: 2025, value: 1891 } as const;
    expect(questionPoints(naismith, { lower: 1891, upper: 1891 })).toBe(100);
  });
});
