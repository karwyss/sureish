import { describe, expect, it } from "vitest";
import { pickQuestions } from "./party-pick";
import type { Question } from "./types";

const q = (id: string, difficulty: Question["difficulty"]) => ({ id, difficulty }) as Question;
const pool = [q("a", "easy"), q("b", "easy"), q("c", "medium"), q("d", "hard"), q("e", "easy"), q("f", "medium")];

describe("pickQuestions", () => {
  it("gives the same questions for the same seed, whatever the input order", () => {
    const one = pickQuestions([...pool], 42, 4, "mixed").map((x) => x.id);
    const two = pickQuestions([...pool].reverse(), 42, 4, "mixed").map((x) => x.id);
    expect(one).toEqual(two);
    expect(one).toHaveLength(4);
  });
  it("changes with the seed", () => {
    const a = pickQuestions(pool, 1, 6, "mixed").map((x) => x.id).join();
    const b = pickQuestions(pool, 2, 6, "mixed").map((x) => x.id).join();
    expect(a).not.toBe(b);
  });
  it("filters by difficulty and never asks for more than exists", () => {
    expect(pickQuestions(pool, 5, 10, "easy").every((x) => x.difficulty === "easy")).toBe(true);
    expect(pickQuestions(pool, 5, 10, "hard").every((x) => x.difficulty !== "easy")).toBe(true);
    expect(pickQuestions(pool, 5, 10, "mixed")).toHaveLength(6);
  });
});
