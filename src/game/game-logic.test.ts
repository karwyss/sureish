import { describe, expect, it } from "vitest";
import { archiveToday, daysBetween, isSunday, localDateString, puzzleNumber } from "./daily";
import { buildSchedule, mixFor } from "./schedule";
import { initialStreak, recordCompletion, type StreakState } from "./streak";
import { averageWidth, bestDay, calibration, playerType, type AnswerRecord } from "./stats";
import type { Difficulty, Question } from "./types";

const q = (id: string, difficulty: Difficulty): Question => ({
  id, text: id, unit: "m", value: 1, source: "https://x.org", checked: "2026-12-15",
  difficulty, context: "One.", note: "n", scale: "linear", min: 0, max: 2, verified: true,
});

describe("daily", () => {
  it("builds the local date, not the UTC one", () => {
    expect(localDateString(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
  });
  it("counts days across month and year ends", () => {
    expect(daysBetween("2026-12-31", "2027-01-02")).toBe(2);
  });
  it("numbers puzzles from 1 on launch day", () => {
    expect(puzzleNumber("2027-01-01", "2027-01-01")).toBe(1);
    expect(puzzleNumber("2027-01-01", "2027-01-10")).toBe(10);
  });
  it("detects Sunday", () => {
    expect(isSunday("2027-01-03")).toBe(true);
    expect(isSunday("2027-01-04")).toBe(false);
  });
});

describe("archiveToday", () => {
  it("keeps a puzzle out of the archive until it is over everywhere", () => {
    expect(archiveToday(new Date("2027-01-06T11:59:00Z"))).toBe("2027-01-05");
    expect(archiveToday(new Date("2027-01-06T12:00:00Z"))).toBe("2027-01-06");
  });
});

describe("schedule", () => {
  const pool = [
    ...Array.from({ length: 60 }, (_, i) => q(`e${i}`, "easy")),
    ...Array.from({ length: 40 }, (_, i) => q(`m${i}`, "medium")),
    ...Array.from({ length: 20 }, (_, i) => q(`h${i}`, "hard")),
  ];
  it("gives 3 easy and 2 medium on weekdays, and one hard question on Sunday", () => {
    expect(mixFor("2027-01-04")).toEqual({ easy: 3, medium: 2, hard: 0 });
    expect(mixFor("2027-01-03")).toEqual({ easy: 2, medium: 2, hard: 1 });
  });
  it("makes 5 unique questions a day", () => {
    const s = buildSchedule(pool, "2027-01-01", 14);
    expect(s.every((d) => d.length === 5)).toBe(true);
    expect(new Set(s.flat()).size).toBe(70);
    expect(s[2].filter((id) => id.startsWith("h"))).toHaveLength(1);
  });
  it("throws when a difficulty runs out", () => {
    expect(() => buildSchedule(pool, "2027-01-01", 60)).toThrow(/Not enough/);
  });
});

describe("streak", () => {
  const play = (s: StreakState, ...dates: string[]) => dates.reduce(recordCompletion, s);
  it("grows on consecutive days and ignores a repeat", () => {
    const s = play(initialStreak, "2027-01-01", "2027-01-02", "2027-01-02", "2027-01-03");
    expect(s.count).toBe(3);
  });
  it("uses the freeze for one missed day", () => {
    const s = play(initialStreak, "2027-01-01", "2027-01-03");
    expect(s.count).toBe(2);
    expect(s.freezeAvailable).toBe(false);
  });
  it("resets after a second miss while the freeze is spent", () => {
    const s = play(initialStreak, "2027-01-01", "2027-01-03", "2027-01-05");
    expect(s.count).toBe(1);
  });
  it("renews the freeze 7 days after use", () => {
    const s = play(initialStreak, "2027-01-01", "2027-01-03", "2027-01-04", "2027-01-05",
      "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-11");
    expect(s.count).toBe(9);
  });
  it("resets after a gap of 3 days or more", () => {
    expect(play(initialStreak, "2027-01-01", "2027-01-04").count).toBe(1);
  });
});

describe("stats", () => {
  const rec = (date: string, hit: boolean, points = 50, relativeWidth = 0.2): AnswerRecord =>
    ({ date, questionId: date + hit, hit, points, relativeWidth });
  const make = (hits: number, total: number) =>
    Array.from({ length: total }, (_, i) => rec("2027-02-01", i < hits));

  it("needs 20 questions before assigning a type", () => {
    expect(playerType(make(10, 19), "2027-02-01")).toBeNull();
  });
  it("classifies by hit rate with the 65% and 90% edges", () => {
    expect(playerType(make(12, 20), "2027-02-01")).toBe("Overconfident");
    expect(playerType(make(13, 20), "2027-02-01")).toBe("Calibrated");
    expect(playerType(make(18, 20), "2027-02-01")).toBe("Calibrated");
    expect(playerType(make(19, 20), "2027-02-01")).toBe("Cautious");
  });
  it("uses only the last 30 days", () => {
    const old = [rec("2026-12-01", false)];
    expect(calibration([...old, ...make(4, 5)], "2027-02-01").n).toBe(5);
  });
  it("averages width and finds the best day", () => {
    const r = [rec("2027-02-01", true, 90, 0.1), rec("2027-02-01", true, 80, 0.3), rec("2027-02-02", true, 40)];
    expect(averageWidth(r)).toBeCloseTo((0.1 + 0.3 + 0.2) / 3);
    expect(bestDay(r)).toEqual({ date: "2027-02-01", points: 170 });
  });
});
