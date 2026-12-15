import type { Question } from "./types";

export type PartyDifficulty = "easy" | "mixed" | "hard";

/** Small seeded generator, so every player in a party gets the same questions from the same seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Same pool, same seed, same questions in the same order, whatever language the player reads. */
export function pickQuestions(pool: Question[], seed: number, count: number, difficulty: PartyDifficulty): Question[] {
  const allowed = pool
    .filter((q) => (difficulty === "easy" ? q.difficulty === "easy" : difficulty === "hard" ? q.difficulty !== "easy" : true))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const random = mulberry32(seed);
  for (let i = allowed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [allowed[i], allowed[j]] = [allowed[j], allowed[i]];
  }
  return allowed.slice(0, Math.min(count, allowed.length));
}
