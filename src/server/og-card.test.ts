import { describe, expect, it } from "vitest";
import { cardQuery, cardTree, parseCard } from "./og-card";

const q = (s: string) => new URLSearchParams(s);

describe("parseCard", () => {
  it("accepts a valid card", () => {
    expect(parseCard(q("n=12&s=350&m=10110"))).toEqual({ n: 12, s: 350, m: "10110" });
  });
  it("rejects bad numbers and marks", () => {
    expect(parseCard(q("n=0&s=1&m=10110"))).toBeNull();
    expect(parseCard(q("n=1&s=501&m=10110"))).toBeNull();
    expect(parseCard(q("n=1&s=1&m=1011"))).toBeNull();
    expect(parseCard(q("n=1&s=1&m=1011x"))).toBeNull();
    expect(parseCard(q(""))).toBeNull();
  });
  it("round trips through cardQuery", () => {
    const card = { n: 7, s: 410, m: "11101" };
    expect(parseCard(q(cardQuery(card)))).toEqual(card);
  });
});

describe("cardTree", () => {
  it("never mentions answers, only the score and marks", () => {
    const json = JSON.stringify(cardTree({ n: 3, s: 200, m: "10100" }));
    expect(json).toContain("2 of 5 ranges held");
    expect(json).toContain("200");
  });
  it("has a default card", () => {
    expect(JSON.stringify(cardTree(null))).toContain("How sure are you?");
  });
});
