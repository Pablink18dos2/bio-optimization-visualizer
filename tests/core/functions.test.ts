import { describe, expect, it } from "vitest";

import { SPHERE_BOUND, sphere } from "../../src/core/functions";

describe("sphere", () => {
  it("is zero at its global minimum", () => {
    expect(sphere(0, 0)).toBe(0);
  });

  it("grows with distance from the origin", () => {
    expect(sphere(1, 0)).toBeLessThan(sphere(2, 0));
    expect(sphere(0, 3)).toBeLessThan(sphere(0, 4));
  });

  it("is symmetric about both axes", () => {
    expect(sphere(-1.5, 2.5)).toBeCloseTo(sphere(1.5, -2.5), 12);
  });

  it("peaks at the corners of its domain", () => {
    const corner = sphere(SPHERE_BOUND, SPHERE_BOUND);
    expect(sphere(0, 0)).toBeLessThan(corner);
    expect(sphere(-SPHERE_BOUND, -SPHERE_BOUND)).toBeCloseTo(corner, 12);
  });
});
