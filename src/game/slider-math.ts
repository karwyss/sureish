import type { Scale } from "./types";

export interface Range {
  min: number;
  max: number;
  scale: Scale;
  /** Whole-number answers (years, counts) move in steps of 1, not on the 3-digit grid. */
  integer?: boolean;
}

/** True for questions whose answer is a whole number on a linear scale, such as years or counts. */
export function isIntegerQuestion(q: { min: number; max: number; scale: Scale; value: number }): boolean {
  return q.scale === "linear" && Number.isInteger(q.value) && Number.isInteger(q.min) && Number.isInteger(q.max);
}

/** A calendar year: printed without a thousands separator. */
export function isYearQuestion(q: { min: number; max: number; scale: Scale; value: number }): boolean {
  return isIntegerQuestion(q) && q.min >= 1000 && q.max <= 2100;
}

export function rangeOf(q: { min: number; max: number; scale: Scale; value: number }): Range {
  return { min: q.min, max: q.max, scale: q.scale, integer: isIntegerQuestion(q) };
}

/** Formatter for one question: years print as 1999, other numbers get separators. */
export function formatterFor(q: { min: number; max: number; scale: Scale; value: number }): (v: number) => string {
  return isYearQuestion(q) ? (v) => String(v) : formatValue;
}

export function roundSignificant(v: number, digits = 3): number {
  return Number(v.toPrecision(digits));
}

export function positionToValue(range: Range, t: number): number {
  const c = Math.min(1, Math.max(0, t));
  const raw =
    range.scale === "log"
      ? range.min * Math.pow(range.max / range.min, c)
      : range.min + c * (range.max - range.min);
  return range.integer ? Math.round(raw) : roundSignificant(raw);
}

export function valueToPosition(range: Range, v: number): number {
  const t =
    range.scale === "log"
      ? Math.log(v / range.min) / Math.log(range.max / range.min)
      : (v - range.min) / (range.max - range.min);
  return Math.min(1, Math.max(0, t));
}

const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";

function superscript(n: number): string {
  const digits = [...String(Math.abs(n))].map((d) => SUPERSCRIPT[Number(d)]).join("");
  return (n < 0 ? "⁻" : "") + digits;
}

const START_WIDTH = 0.08;
/** Clear space kept between the start band and the answer: the near-miss margin plus a little more. */
const START_GAP = 0.03;

/**
 * Where the two handles start, as slider positions. Random, but never holding the answer,
 * so locking in without moving never scores a hit.
 */
export function startBand(truth: number, random: () => number = Math.random): [number, number] {
  for (let i = 0; i < 50; i++) {
    const l = random() * (1 - START_WIDTH);
    if (truth < l - START_GAP || truth > l + START_WIDTH + START_GAP) return [l, l + START_WIDTH];
  }
  return truth > 0.5 ? [0, START_WIDTH] : [1 - START_WIDTH, 1];
}

export function formatValue(v: number): string {
  if (v !== 0 && (Math.abs(v) >= 1e12 || Math.abs(v) < 1e-3)) {
    const [mantissa, exponent] = v.toExponential(2).split("e");
    return `${Number(mantissa)} × 10${superscript(Number(exponent))}`;
  }
  // Thousands get a narrow space, not a comma: in Polish and German "1,550" reads as one and a half.
  return v.toLocaleString("en-US", { maximumSignificantDigits: 3 }).replace(/,/g, "\u202f");
}

export function orderOfMagnitude(v: number): [number, number] {
  const k = Math.floor(Math.log10(Math.abs(v)));
  return [Math.pow(10, k), Math.pow(10, k + 1)];
}
