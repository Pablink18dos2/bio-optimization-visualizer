import { describe, expect, it } from "vitest";

import { createValueScale, rampCss, sampleRamp } from "../../src/render/palette";

/** Rough perceived lightness — enough to assert the ramp only ever gets darker. */
const luminance = ([r, g, b]: readonly [number, number, number]): number =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

describe("sampleRamp", () => {
  it("starts on the lightest step, because the lightest step is the minimum", () => {
    expect(sampleRamp(0)).toEqual([205, 226, 251]);
  });

  it("ends on the darkest step", () => {
    expect(sampleRamp(1)).toEqual([13, 54, 107]);
  });

  it("never gets lighter as the value climbs", () => {
    let previous = luminance(sampleRamp(0));
    for (let i = 1; i <= 200; i += 1) {
      const current = luminance(sampleRamp(i / 200));
      expect(current).toBeLessThanOrEqual(previous);
      previous = current;
    }
  });

  it("stays on one hue — blue is always the strongest channel", () => {
    // The moment a second hue appears the scale starts inventing boundaries the function
    // does not have.
    for (let i = 0; i <= 100; i += 1) {
      const [r, g, b] = sampleRamp(i / 100);
      expect(b).toBeGreaterThan(r);
      expect(b).toBeGreaterThan(g);
    }
  });

  it("clamps instead of running off either end", () => {
    expect(sampleRamp(-3)).toEqual(sampleRamp(0));
    expect(sampleRamp(42)).toEqual(sampleRamp(1));
    expect(sampleRamp(Number.NaN)).toEqual(sampleRamp(0));
  });

  it("returns whole numbers a canvas can use directly", () => {
    for (let i = 0; i <= 50; i += 1) {
      for (const channel of sampleRamp(i / 50)) {
        expect(Number.isInteger(channel)).toBe(true);
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThanOrEqual(255);
      }
    }
  });
});

describe("rampCss", () => {
  it("formats a stop as a CSS colour", () => {
    expect(rampCss(0)).toBe("rgb(205, 226, 251)");
  });
});

describe("createValueScale", () => {
  const scale = createValueScale(0, 2500);

  it("anchors the minimum at 0 and the maximum at 1", () => {
    expect(scale.normalize(0)).toBe(0);
    expect(scale.normalize(2500)).toBe(1);
  });

  it("never decreases as the value grows", () => {
    let previous = -1;
    for (let value = 0; value <= 2500; value += 5) {
      const current = scale.normalize(value);
      expect(current).toBeGreaterThanOrEqual(previous);
      previous = current;
    }
  });

  it("spends most of its range on the small values, which is the point", () => {
    // A linear scale would put 1% of the range below 25, painting the whole map dark. The log
    // compression is what keeps the interesting neighbourhood of the optimum readable.
    expect(scale.normalize(25)).toBeGreaterThan(0.3);
    expect(scale.normalize(250)).toBeGreaterThan(0.6);
  });

  it("clamps values from outside the sampled range", () => {
    expect(scale.normalize(-10)).toBe(0);
    expect(scale.normalize(9999)).toBe(1);
  });

  it("survives a flat function without dividing by zero", () => {
    const flat = createValueScale(3, 3);
    expect(flat.normalize(3)).toBe(0);
    expect(Number.isNaN(flat.normalize(5))).toBe(false);
  });

  it("keeps a non-zero minimum meaningful", () => {
    const offset = createValueScale(10, 110);
    expect(offset.normalize(10)).toBe(0);
    expect(offset.normalize(110)).toBe(1);
    expect(offset.normalize(60)).toBeGreaterThan(0);
    expect(offset.normalize(60)).toBeLessThan(1);
  });
});
