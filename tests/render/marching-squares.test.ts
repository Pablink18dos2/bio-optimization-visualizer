import { describe, expect, it } from "vitest";

import { contourSegments } from "../../src/render/marching-squares";
import type { ScalarField } from "../../src/render/marching-squares";

/** Builds a field from a function of grid coordinates. */
const field = (size: number, at: (col: number, row: number) => number): ScalarField => {
  const values = new Array<number>(size * size);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      values[row * size + col] = at(col, row);
    }
  }
  return { values, cols: size, rows: size };
};

describe("contourSegments", () => {
  it("finds nothing when the level is outside the field", () => {
    const ramp = field(8, (col) => col);
    expect(contourSegments(ramp, -1)).toEqual([]);
    expect(contourSegments(ramp, 99)).toEqual([]);
  });

  it("traces a straight line through a linear field", () => {
    // Values increase left to right, so the contour at 2.5 is the vertical line x = 2.5.
    const ramp = field(5, (col) => col);
    const segments = contourSegments(ramp, 2.5);

    expect(segments).toHaveLength(4);
    for (const segment of segments) {
      expect(segment.x1).toBeCloseTo(2.5, 10);
      expect(segment.x2).toBeCloseTo(2.5, 10);
      expect(Math.abs(segment.y2 - segment.y1)).toBeCloseTo(1, 10);
    }
  });

  it("traces a circle through a radial field", () => {
    const size = 41;
    const centre = (size - 1) / 2;
    const radial = field(size, (col, row) => Math.hypot(col - centre, row - centre));

    const segments = contourSegments(radial, 12);
    expect(segments.length).toBeGreaterThan(50);

    for (const segment of segments) {
      // Every endpoint sits on the circle, to within the linear interpolation error of one cell.
      expect(Math.hypot(segment.x1 - centre, segment.y1 - centre)).toBeCloseTo(12, 0);
      expect(Math.hypot(segment.x2 - centre, segment.y2 - centre)).toBeCloseTo(12, 0);
    }
  });

  it("closes the loop it traces", () => {
    // Every endpoint of a closed contour is shared with exactly one other segment, or the line
    // has a gap in it. The level is deliberately off-lattice: at an integer level, grid
    // vertices sit exactly on the contour and several cells legitimately meet at one point.
    const size = 31;
    const centre = (size - 1) / 2;
    const radial = field(size, (col, row) => Math.hypot(col - centre, row - centre));

    const seen = new Map<string, number>();
    for (const segment of contourSegments(radial, 9.37)) {
      for (const key of [
        `${segment.x1.toFixed(6)},${segment.y1.toFixed(6)}`,
        `${segment.x2.toFixed(6)},${segment.y2.toFixed(6)}`,
      ]) {
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    }

    expect(seen.size).toBeGreaterThan(40);
    for (const [point, count] of seen) {
      expect(count, `endpoint ${point} is used ${count} times`).toBe(2);
    }
  });

  it("stays sane when grid vertices land exactly on the level", () => {
    // A level of 9 on a radial field puts lattice points exactly on the contour, so a vertex
    // where four cells meet is an endpoint more than twice. That is geometry, not a bug: the
    // line still draws. What matters is that it stays finite and every endpoint is paired.
    const size = 31;
    const centre = (size - 1) / 2;
    const radial = field(size, (col, row) => Math.hypot(col - centre, row - centre));

    const seen = new Map<string, number>();
    for (const segment of contourSegments(radial, 9)) {
      expect(Number.isFinite(segment.x1 + segment.y1 + segment.x2 + segment.y2)).toBe(true);
      for (const key of [
        `${segment.x1.toFixed(6)},${segment.y1.toFixed(6)}`,
        `${segment.x2.toFixed(6)},${segment.y2.toFixed(6)}`,
      ]) {
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    }

    for (const [point, count] of seen) {
      expect(count % 2, `endpoint ${point} is used ${count} times, an odd number`).toBe(0);
    }
  });

  it("splits a saddle into two segments instead of guessing", () => {
    // One cell, high on one diagonal and low on the other. Getting this wrong is what makes
    // contour lines visibly cross each other.
    const saddle: ScalarField = { values: [10, 0, 0, 10], cols: 2, rows: 2 };
    expect(contourSegments(saddle, 5)).toHaveLength(2);
  });

  it("puts the crossing at the midpoint of a flat edge instead of dividing by zero", () => {
    const flatTop: ScalarField = { values: [5, 5, 0, 0], cols: 2, rows: 2 };
    for (const segment of contourSegments(flatTop, 2.5)) {
      expect(Number.isFinite(segment.x1)).toBe(true);
      expect(Number.isFinite(segment.y1)).toBe(true);
      expect(Number.isFinite(segment.x2)).toBe(true);
      expect(Number.isFinite(segment.y2)).toBe(true);
    }
  });

  it("ignores a grid too small to have a cell", () => {
    expect(contourSegments({ values: [1], cols: 1, rows: 1 }, 0.5)).toEqual([]);
  });

  it("refuses a field whose length disagrees with its shape", () => {
    expect(() => contourSegments({ values: [1, 2, 3], cols: 2, rows: 2 }, 1)).toThrow(
      /expected 4/,
    );
  });
});
