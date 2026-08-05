/**
 * Canvas colour tokens.
 *
 * A canvas cannot read CSS custom properties per pixel, so the values the canvas needs live
 * here and the values the DOM needs live in `src/ui/styles.css`. **`_docs/design-system.md` is
 * the source of truth for both** — change it there first, then mirror. The sequential ramp is
 * only ever used by the canvas, so it exists here and nowhere else.
 */

interface RampStop {
  /** Position in [0, 1]. Spaced by the design system's step numbers, not evenly. */
  readonly at: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Sequential ramp for the landscape: one hue, and the lightest step is the minimum. */
const RAMP: readonly RampStop[] = [
  { at: 0 / 6, r: 205, g: 226, b: 251 }, // step 100 — the minimum, where everything is heading
  { at: 1 / 6, r: 158, g: 197, b: 244 }, // step 200
  { at: 2 / 6, r: 109, g: 167, b: 236 }, // step 300
  { at: 3 / 6, r: 57, g: 135, b: 229 }, // step 400
  { at: 3.5 / 6, r: 42, g: 120, b: 214 }, // step 450
  { at: 4.5 / 6, r: 28, g: 92, b: 171 }, // step 550
  { at: 5.5 / 6, r: 16, g: 66, b: 129 }, // step 650
  { at: 6 / 6, r: 13, g: 54, b: 107 }, // step 700 — the maximum
];

export const CANVAS_COLORS = {
  /** Ground truth annotation, not data — hence ink rather than a series colour. */
  optimum: "#ffffff",
  /** Every mark gets this hairline so it survives both ends of the ramp underneath it. */
  markOutline: "rgba(13, 13, 13, 0.65)",
  contour: "rgba(13, 13, 13, 0.32)",
  bats: "#d95926",
  /** The same hue at low alpha, for velocity vectors — a supporting cue, not a second series. */
  batsFaint: "rgba(217, 89, 38, 0.3)",
  simplex: "#199e70",
  /** The triangle's interior. Faint enough that the landscape reads straight through it. */
  simplexFill: "rgba(25, 158, 112, 0.12)",
  /**
   * The bee colony. Honey amber, and a documented exception to the lightness band — see the
   * "Agent marks" section of `_docs/design-system.md`.
   */
  bees: "#e8b53a",
  /** The dark banding on a bee's body: a second channel that survives any colour vision. */
  beeStripe: "#2a1e08",
  /** Wings, translucent so the landscape shows through them. */
  beeWing: "rgba(255, 255, 255, 0.55)",
  surface: "#1a1a19",
  text: "#ffffff",
  textMuted: "#898781",
  /** Chart chrome. Both are quieter than any mark that carries data. */
  gridline: "#2c2c2a",
  axis: "#383835",
} as const;

/** Samples the ramp at `t` in [0, 1] and returns `[r, g, b]`, each 0-255. */
export function sampleRamp(t: number): readonly [number, number, number] {
  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : Number.isNaN(t) ? 0 : t;

  let upper = 1;
  while (upper < RAMP.length - 1) {
    const stop = RAMP[upper];
    if (!stop || stop.at >= clamped) {
      break;
    }
    upper += 1;
  }

  const low = RAMP[upper - 1];
  const high = RAMP[upper];
  if (!low || !high) {
    throw new Error("The colour ramp needs at least two stops");
  }

  const span = high.at - low.at;
  const k = span === 0 ? 0 : (clamped - low.at) / span;

  return [
    Math.round(low.r + (high.r - low.r) * k),
    Math.round(low.g + (high.g - low.g) * k),
    Math.round(low.b + (high.b - low.b) * k),
  ];
}

export function rampCss(t: number): string {
  const [r, g, b] = sampleRamp(t);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Maps a function value onto [0, 1] for the ramp.
 *
 * Compressed through `log1p`, and not only for the functions that need it most: Rosenbrock
 * spans roughly 0 to 2500 and Rastrigin runs to 80, so a linear scale would paint both almost
 * entirely dark with a pinprick of light. Applying the same compression everywhere keeps the
 * colours meaning the same thing when the user switches function, which matters more than
 * giving Sphere its prettiest possible render.
 */
export interface ValueScale {
  readonly min: number;
  readonly max: number;
  normalize(value: number): number;
}

export function createValueScale(min: number, max: number): ValueScale {
  const span = max - min;
  const denominator = span > 0 ? Math.log1p(span) : 0;

  return {
    min,
    max,
    normalize(value: number): number {
      if (denominator === 0) {
        return 0;
      }
      const offset = value - min;
      if (offset <= 0) {
        return 0;
      }
      if (offset >= span) {
        return 1;
      }
      return Math.log1p(offset) / denominator;
    },
  };
}
