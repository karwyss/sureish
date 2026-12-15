import { isIntegerQuestion, roundSignificant } from "./slider-math";
import type { Interval, Question } from "./types";

export const ALPHA = 0.2;
export const MAX_POINTS = 100;
export const HINT_COST = 0.2;
/**
 * Error margin. A miss smaller than this share of the whole slider counts as inside,
 * so a guess that is one or two years off a date does not score zero. Set 0 to turn it off.
 */
export const NEAR_MISS = 0.02;
/** A range wider than this share of the whole slider says nothing, so it scores 0 and never counts as a hit. */
export const MAX_WIDTH = 0.5;

export function isTooWide(q: Pick<Question, "scale" | "min" | "max">, guess: Interval): boolean {
  const width = transform(q, q.max) - transform(q, q.min);
  return (transform(q, guess.upper) - transform(q, guess.lower)) / width > MAX_WIDTH + 1e-9;
}

export function intervalScore(l: number, u: number, x: number, alpha = ALPHA): number {
  const k = 2 / alpha;
  return u - l + k * Math.max(l - x, 0) + k * Math.max(x - u, 0);
}

function transform(q: Pick<Question, "scale">, v: number): number {
  return q.scale === "log" ? Math.log10(v) : v;
}

/** The truth on the grid the slider can reach: whole numbers stay exact, others use 3 digits. */
function truthOf(q: Pick<Question, "scale" | "min" | "max" | "value">): number {
  return isIntegerQuestion(q) ? q.value : roundSignificant(q.value);
}

/** Pulls a value that sits just outside [l, u] onto the nearest bound when it is within the margin. */
function clampToMargin(x: number, l: number, u: number, margin: number): number {
  if (x < l && l - x <= margin) return l;
  if (x > u && x - u <= margin) return u;
  return x;
}

export function questionPoints(
  q: Pick<Question, "scale" | "min" | "max" | "value">,
  guess: Interval,
  hintUsed = false,
): number {
  if (isTooWide(q, guess)) return 0;
  const l = transform(q, guess.lower);
  const u = transform(q, guess.upper);
  const truth = truthOf(q);
  const width = transform(q, q.max) - transform(q, q.min);
  const x = clampToMargin(transform(q, truth), l, u, width * NEAR_MISS);
  const raw = MAX_POINTS * Math.max(0, 1 - intervalScore(l, u, x) / width);
  const points = hintUsed ? raw * (1 - HINT_COST) : raw;
  return Math.round(points);
}

/** The slider works on 3 significant digits, so the truth is compared on the same grid. */
export function isHit(value: number, guess: Interval): boolean {
  const v = roundSignificant(value);
  return guess.lower <= v && v <= guess.upper;
}

/** Hit for a question: inside the range, or missing it by less than the error margin. */
export function hitFor(q: Pick<Question, "scale" | "min" | "max" | "value">, guess: Interval): boolean {
  if (isTooWide(q, guess)) return false;
  const l = transform(q, guess.lower);
  const u = transform(q, guess.upper);
  const x = transform(q, truthOf(q));
  const width = transform(q, q.max) - transform(q, q.min);
  return x >= l - width * NEAR_MISS - 1e-12 && x <= u + width * NEAR_MISS + 1e-12;
}
