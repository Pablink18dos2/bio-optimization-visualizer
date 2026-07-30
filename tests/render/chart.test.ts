import { describe, expect, it } from "vitest";

import { convergenceBounds } from "../../src/render/chart";

const finite = (bounds: { low: number; high: number }): boolean =>
  Number.isFinite(bounds.low) && Number.isFinite(bounds.high);

describe("convergenceBounds, linear", () => {
  it("anchors at zero, because the gap to the optimum cannot be negative", () => {
    expect(convergenceBounds([5, 2, 0.5], false).low).toBe(0);
  });

  it("reaches the largest gap", () => {
    expect(convergenceBounds([5, 2, 0.5], false).high).toBe(5);
  });

  it("keeps a usable range when everything is zero", () => {
    const bounds = convergenceBounds([0, 0, 0], false);
    expect(finite(bounds)).toBe(true);
    expect(bounds.high).toBeGreaterThan(bounds.low);
  });

  it("survives an empty run", () => {
    expect(finite(convergenceBounds([], false))).toBe(true);
  });
});

describe("convergenceBounds, log", () => {
  it("snaps to whole decades, so the labels read as powers of ten", () => {
    const bounds = convergenceBounds([3.7, 0.02], true);
    expect(Number.isInteger(bounds.low)).toBe(true);
    expect(Number.isInteger(bounds.high)).toBe(true);
  });

  it("contains every point it was given", () => {
    const gaps = [42, 3.7, 0.02, 1e-5];
    const bounds = convergenceBounds(gaps, true);
    for (const gap of gaps) {
      expect(bounds.project(gap)).toBeGreaterThanOrEqual(bounds.low);
      expect(bounds.project(gap)).toBeLessThanOrEqual(bounds.high);
    }
  });

  it("does not fall off the bottom when a run reaches the optimum exactly", () => {
    // The case that matters: every function in the catalogue bottoms out at exactly zero, and
    // log10(0) is negative infinity. Without the floor this takes the axis, the gridlines and
    // the line itself with it.
    const bounds = convergenceBounds([9, 0.5, 0], true);
    expect(finite(bounds)).toBe(true);
    expect(Number.isFinite(bounds.project(0))).toBe(true);
    expect(bounds.project(0)).toBeGreaterThanOrEqual(bounds.low);
  });

  it("stays finite when every point is exactly on the optimum", () => {
    const bounds = convergenceBounds([0, 0], true);
    expect(finite(bounds)).toBe(true);
    expect(bounds.high).toBeGreaterThan(bounds.low);
  });

  it("survives an empty run", () => {
    const bounds = convergenceBounds([], true);
    expect(finite(bounds)).toBe(true);
    expect(bounds.high).toBeGreaterThan(bounds.low);
  });

  it("always leaves at least one decade of height", () => {
    // A run that never improves would otherwise collapse the axis to a single line.
    for (const gaps of [[1], [1e-9], [0.5, 0.5, 0.5]]) {
      const bounds = convergenceBounds(gaps, true);
      expect(bounds.high - bounds.low).toBeGreaterThanOrEqual(1);
    }
  });

  it("is monotone, so a better value never plots higher", () => {
    const bounds = convergenceBounds([100, 1e-6], true);
    expect(bounds.project(1e-6)).toBeLessThan(bounds.project(1));
    expect(bounds.project(1)).toBeLessThan(bounds.project(100));
  });
});
