import { describe, expect, it } from "vitest";

import { insetWindowFits, insetWindowFor } from "../../src/render/inset";
import type { ViewWindow } from "../../src/render/viewport";

const FLOOR = 1e-6;

const triangle = (cx: number, cy: number, reach: number) => [
  { x: cx - reach, y: cy - reach },
  { x: cx + reach, y: cy - reach },
  { x: cx, y: cy + reach },
];

const widthOf = (view: ViewWindow): number => view.maxX - view.minX;

describe("insetWindowFor", () => {
  it("returns a square window, so the contours are not bent", () => {
    const view = insetWindowFor(triangle(1, -2, 0.05), FLOOR);
    expect(view.maxX - view.minX).toBeCloseTo(view.maxY - view.minY, 12);
  });

  it("centres on the simplex", () => {
    // Two vertices sit at cy - reach and one at cy + reach, so the centroid is cy - reach/3.
    const view = insetWindowFor(triangle(1, -2, 0.05), FLOOR);
    expect((view.minX + view.maxX) / 2).toBeCloseTo(1, 10);
    expect((view.minY + view.maxY) / 2).toBeCloseTo(-2 - 0.05 / 3, 10);
  });

  it("leaves room around the triangle instead of cropping it", () => {
    const points = triangle(0, 0, 0.05);
    const view = insetWindowFor(points, FLOOR);
    for (const point of points) {
      expect(point.x).toBeGreaterThan(view.minX);
      expect(point.x).toBeLessThan(view.maxX);
      expect(point.y).toBeGreaterThan(view.minY);
      expect(point.y).toBeLessThan(view.maxY);
    }
  });

  it("tracks the simplex as it shrinks", () => {
    const big = widthOf(insetWindowFor(triangle(0, 0, 0.1), FLOOR));
    const small = widthOf(insetWindowFor(triangle(0, 0, 0.001), FLOOR));
    expect(small).toBeLessThan(big / 10);
  });

  it("refuses to zoom past the floor, whatever the simplex does", () => {
    // A collapsed simplex would otherwise drive the window to zero width and take the
    // floating point arithmetic with it.
    const view = insetWindowFor(triangle(2, 2, 0), FLOOR);
    expect(widthOf(view)).toBeGreaterThanOrEqual(FLOOR);
    expect(Number.isFinite(widthOf(view))).toBe(true);
  });

  it("refuses an empty simplex rather than producing a NaN window", () => {
    expect(() => insetWindowFor([], FLOOR)).toThrow(/empty simplex/);
  });
});

describe("insetWindowFits", () => {
  it("keeps a window that still frames the simplex", () => {
    const points = triangle(0, 0, 0.05);
    expect(insetWindowFits(insetWindowFor(points, FLOOR), points, FLOOR)).toBe(true);
  });

  it("gives up a window the simplex has walked out of", () => {
    const view = insetWindowFor(triangle(0, 0, 0.05), FLOOR);
    expect(insetWindowFits(view, triangle(5, 5, 0.05), FLOOR)).toBe(false);
  });

  it("gives up a window the simplex has shrunk inside", () => {
    // The whole point of re-framing: once the triangle is a speck in the middle of the inset,
    // the inset has stopped doing its job.
    const view = insetWindowFor(triangle(0, 0, 0.05), FLOOR);
    expect(insetWindowFits(view, triangle(0, 0, 0.05), FLOOR)).toBe(true);
    expect(insetWindowFits(view, triangle(0, 0, 0.001), FLOOR)).toBe(false);
  });

  it("stops re-framing once it is already as tight as allowed", () => {
    // Otherwise a collapsed simplex would ask for a new render on every single frame.
    const view = insetWindowFor(triangle(0, 0, 0), FLOOR);
    expect(insetWindowFits(view, triangle(0, 0, 0), FLOOR)).toBe(true);
  });

  it("rejects an empty simplex", () => {
    expect(insetWindowFits(insetWindowFor(triangle(0, 0, 1), FLOOR), [], FLOOR)).toBe(false);
  });

  it("re-frames only occasionally as a simplex contracts", () => {
    // Each re-frame costs a grid of function samples, so this counts them over a realistic
    // contraction: from a tenth of a unit down to the floor, halving every step.
    let view = insetWindowFor(triangle(0, 0, 0.05), FLOOR);
    let reframes = 0;

    for (let reach = 0.05; reach > FLOOR; reach /= 2) {
      const points = triangle(0, 0, reach);
      if (!insetWindowFits(view, points, FLOOR)) {
        view = insetWindowFor(points, FLOOR);
        reframes += 1;
      }
    }

    expect(reframes).toBeGreaterThan(0);
    expect(reframes).toBeLessThan(10);
  });
});
