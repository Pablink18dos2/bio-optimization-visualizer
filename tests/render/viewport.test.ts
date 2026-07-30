import { describe, expect, it } from "vitest";

import { createViewport } from "../../src/render/viewport";

const DOMAIN = { min: -5.12, max: 5.12 };
const SIZE = 640;

describe("createViewport", () => {
  const viewport = createViewport(DOMAIN, SIZE);

  it("puts the domain corners on the canvas corners", () => {
    expect(viewport.toScreenX(DOMAIN.min)).toBeCloseTo(0, 10);
    expect(viewport.toScreenX(DOMAIN.max)).toBeCloseTo(SIZE, 10);
    expect(viewport.toScreenY(DOMAIN.max)).toBeCloseTo(0, 10);
    expect(viewport.toScreenY(DOMAIN.min)).toBeCloseTo(SIZE, 10);
  });

  it("puts the origin in the middle of a symmetric domain", () => {
    expect(viewport.toScreenX(0)).toBeCloseTo(SIZE / 2, 10);
    expect(viewport.toScreenY(0)).toBeCloseTo(SIZE / 2, 10);
  });

  it("flips y, because world y points up and screen y points down", () => {
    expect(viewport.toScreenY(4)).toBeLessThan(viewport.toScreenY(-4));
  });

  it("round-trips both axes", () => {
    for (const value of [-5.12, -3.3, -0.001, 0, 1.75, 5.12]) {
      expect(viewport.toWorldX(viewport.toScreenX(value))).toBeCloseTo(value, 10);
      expect(viewport.toWorldY(viewport.toScreenY(value))).toBeCloseTo(value, 10);
    }
  });

  it("reports the pixels-per-unit the agent renderer needs for its mark sizes", () => {
    expect(viewport.scale).toBeCloseTo(SIZE / (DOMAIN.max - DOMAIN.min), 10);
  });

  it("keeps both axes on the same scale", () => {
    // An asymmetric domain must not stretch: the contours would be a lie about the function.
    const shifted = createViewport({ min: 0, max: 10 }, 500);
    expect(shifted.toScreenX(5)).toBeCloseTo(250, 10);
    expect(shifted.toScreenY(5)).toBeCloseTo(250, 10);
  });

  it("refuses a degenerate domain or size", () => {
    expect(() => createViewport({ min: 1, max: 1 }, SIZE)).toThrow(/min < max/);
    expect(() => createViewport({ min: 5, max: -5 }, SIZE)).toThrow(/min < max/);
    expect(() => createViewport(DOMAIN, 0)).toThrow(/positive/);
  });
});
