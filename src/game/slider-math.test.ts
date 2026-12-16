import { describe, expect, it } from "vitest";
import { formatterFor, formatValue, orderOfMagnitude, positionToValue, startBand, valueToPosition } from "./slider-math";

const lin = { min: 0, max: 100, scale: "linear" as const };
const log = { min: 1, max: 10000, scale: "log" as const };

describe("slider math", () => {
  it("maps linear positions", () => {
    expect(positionToValue(lin, 0.5)).toBe(50);
    expect(valueToPosition(lin, 25)).toBe(0.25);
  });
  it("maps log positions by decade", () => {
    expect(positionToValue(log, 0.5)).toBe(100);
    expect(valueToPosition(log, 10)).toBeCloseTo(0.25);
  });
  it("clamps outside the track", () => {
    expect(positionToValue(lin, 2)).toBe(100);
    expect(valueToPosition(log, 1e9)).toBe(1);
  });
  it("rounds to 3 significant digits", () => {
    expect(positionToValue(lin, 0.123456)).toBe(12.3);
  });
  it("finds the order of magnitude", () => {
    expect(orderOfMagnitude(4200)).toEqual([1000, 10000]);
    expect(orderOfMagnitude(0.05)).toEqual([0.01, 0.1]);
  });
  it("uses scientific notation for very large and small values", () => {
    expect(formatValue(5.97e24)).toBe("5.97 × 10²⁴");
    expect(formatValue(0.0002)).toBe("2 × 10⁻⁴");
  });
  it("formats with separators", () => {
    expect(formatValue(1234000)).toBe("1\u202f230\u202f000");
  });
});

describe("whole-number questions", () => {
  const year = { min: 1900, max: 2025, scale: "linear", value: 2000 } as const;
  it("lets the slider land on every year", () => {
    expect(positionToValue({ ...year, integer: true }, 0.8)).toBe(2000);
    expect(positionToValue({ ...year, integer: true }, 0.4)).toBe(1950);
    expect(positionToValue({ ...year, integer: true }, 0.416)).toBe(1952);
  });
  it("prints years without a thousands separator", () => {
    expect(formatterFor(year)(1999)).toBe("1999");
    expect(formatterFor({ min: 0, max: 1e6, scale: "linear", value: 1234 })(12345)).toBe("12\u202f300");
  });
});

describe("startBand", () => {
  it("never starts on the answer, wherever the answer sits", () => {
    for (let t = 0; t <= 1; t += 0.01) {
      for (let k = 0; k < 50; k++) {
        const [l, u] = startBand(t);
        expect(t < l - 0.02 || t > u + 0.02).toBe(true);
        expect(l).toBeGreaterThanOrEqual(0);
        expect(u).toBeLessThanOrEqual(1);
      }
    }
  });
});
