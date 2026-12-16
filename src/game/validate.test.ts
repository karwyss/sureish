import { describe, expect, it } from "vitest";
import { unverified, validateNotes, validateQuestions } from "./validate";

const good = {
  id: "q-one",
  text: "How tall is the sample structure?",
  unit: "m",
  value: 50,
  source: "https://example.org/a",
  checked: "2026-12-15",
  difficulty: "easy",
  context: "It was finished in a past century.",
  note: "x",
  scale: "linear",
  min: 0,
  max: 100,
  verified: true,
};

describe("validateQuestions", () => {
  it("accepts a valid question", () => {
    expect(validateQuestions([good], 1)).toEqual([]);
  });
  it("flags a wrong count", () => {
    expect(validateQuestions([good], 2)[0]).toMatch(/expected 2/);
  });
  it("flags duplicate ids and texts", () => {
    const errors = validateQuestions([good, { ...good }], 2).join("\n");
    expect(errors).toMatch(/duplicate id/);
    expect(errors).toMatch(/duplicate text/);
  });
  it("requires an https source", () => {
    expect(validateQuestions([{ ...good, source: "http://x.org" }], 1).join()).toMatch(/source/);
  });
  it("requires a unit and a valid difficulty", () => {
    const errors = validateQuestions([{ ...good, unit: " ", difficulty: "x" }], 1).join();
    expect(errors).toMatch(/unit/);
    expect(errors).toMatch(/difficulty/);
  });
  it("keeps the value inside the range and log min above 0", () => {
    expect(validateQuestions([{ ...good, value: 500 }], 1).join()).toMatch(/outside/);
    expect(validateQuestions([{ ...good, scale: "log", min: 0 }], 1).join()).toMatch(/log/);
  });
  it("wants one sentence of context", () => {
    expect(validateQuestions([{ ...good, context: "One. Two." }], 1).join()).toMatch(/one sentence/);
  });
});

describe("validateNotes", () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
  it("wants at least 25 words", () => {
    expect(validateNotes([{ id: "a", note: words(24), context: "", value: 1 }]).join()).toMatch(/needs 25/);
    expect(validateNotes([{ id: "a", note: words(25), context: "", value: 1 }])).toEqual([]);
  });
  it("flags another question's answer inside a note", () => {
    const list = [
      { id: "a", note: `${words(60)} 8,849`, context: "", value: 1 },
      { id: "b", note: words(60), context: "", value: 8849 },
    ];
    expect(validateNotes(list).join()).toMatch(/answer of b/);
  });
  it("ignores decades and short round answers", () => {
    const list = [
      { id: "a", note: `${words(60)} the 1990s and about 30 of them`, context: "", value: 1 },
      { id: "b", note: words(60), context: "", value: 1990 },
      { id: "c", note: words(60), context: "", value: 30 },
    ];
    expect(validateNotes(list)).toEqual([]);
  });
  it("allows the question's own value", () => {
    expect(validateNotes([{ id: "b", note: `${words(60)} 8849`, context: "", value: 8849 }])).toEqual([]);
  });
});

describe("unverified", () => {
  it("lists ids with verified false", () => {
    expect(unverified([good, { ...good, id: "b", verified: false }])).toEqual(["b"]);
  });
});
