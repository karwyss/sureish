import type { Question } from "./types";

const DIFFICULTIES = ["easy", "medium", "hard"];
const SCALES = ["linear", "log"];

export function validateQuestions(list: unknown[], expectedCount: number): string[] {
  const errors: string[] = [];
  if (list.length !== expectedCount) {
    errors.push(`expected ${expectedCount} questions, found ${list.length}`);
  }
  const ids = new Set<string>();
  const texts = new Set<string>();

  list.forEach((raw, i) => {
    const q = raw as Partial<Question>;
    const at = `#${i + 1} (${q.id ?? "no id"})`;
    const fail = (msg: string) => errors.push(`${at}: ${msg}`);

    if (!q.id || !/^[a-z0-9-]+$/.test(q.id)) fail("id must be lowercase letters, digits, hyphens");
    else if (ids.has(q.id)) fail("duplicate id");
    else ids.add(q.id);

    if (!q.text || q.text.length < 10) fail("text missing or too short");
    else {
      const key = q.text.trim().toLowerCase();
      if (texts.has(key)) fail("duplicate text");
      texts.add(key);
    }

    if (!q.unit?.trim()) fail("unit missing");
    if (typeof q.value !== "number" || !Number.isFinite(q.value)) fail("value must be a finite number");
    if (!q.difficulty || !DIFFICULTIES.includes(q.difficulty)) fail("difficulty must be easy, medium or hard");
    if (!q.scale || !SCALES.includes(q.scale)) fail("scale must be linear or log");
    if (typeof q.verified !== "boolean") fail("verified must be true or false");

    if (!q.source || !/^https:\/\/[^\s]+$/.test(q.source)) fail("source must be an https URL");
    if (!q.checked || !/^\d{4}-\d{2}-\d{2}$/.test(q.checked) || Number.isNaN(Date.parse(q.checked))) {
      fail("checked must be a date as YYYY-MM-DD");
    }

    const sentences = (q.context ?? "").split(/[.!?](?:\s|$)/).filter(Boolean);
    if (!q.context || sentences.length !== 1) fail("context must be exactly one sentence");

    if (typeof q.min !== "number" || typeof q.max !== "number" || typeof q.value !== "number") {
      fail("min, max and value are required");
    } else {
      if (!(q.min < q.max)) fail("min must be below max");
      if (q.value < q.min || q.value > q.max) fail("value lies outside min and max");
      if (q.scale === "log" && q.min <= 0) fail("log scale needs min above 0");
    }
  });

  return errors;
}

const MIN_NOTE_WORDS = 60;

function numbersIn(text: string): Set<string> {
  const found = new Set<string>();
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    if (text[m.index + m[0].length] === "s") continue; // "1990s" names a decade, not a year
    found.add(m[0].replace(/,/g, ""));
  }
  return found;
}

/** Short or round answers such as 30, 50 or 2000 turn up in unrelated sentences, so only specific ones are guarded. */
function isSpecific(value: number): boolean {
  const digits = Math.abs(value).toPrecision(15).replace(/e.*$/, "").replace(".", "").replace(/^0+/, "").replace(/0+$/, "");
  return digits.length >= 3;
}

/** A note must not state the answer of another question, because that question may not have been played yet. */
export function validateNotes(list: Partial<Question>[]): string[] {
  const errors: string[] = [];
  for (const q of list) {
    const words = (q.note ?? "").trim().split(/\s+/).filter(Boolean).length;
    if (words < MIN_NOTE_WORDS) errors.push(`${q.id}: note has ${words} words, needs ${MIN_NOTE_WORDS}`);
    const used = numbersIn(`${q.note ?? ""} ${q.context ?? ""}`);
    for (const other of list) {
      if (other.id === q.id || typeof other.value !== "number" || !isSpecific(other.value)) continue;
      const key = String(Math.abs(other.value));
      if (used.has(key)) errors.push(`${q.id}: note or context states the answer of ${other.id} (${key})`);
    }
  }
  return errors;
}

export function unverified(list: { id?: string; verified?: boolean }[]): string[] {
  return list.filter((q) => q.verified === false).map((q) => q.id ?? "no id");
}
