/**
 * The landscape: a top-down heatmap of a benchmark function, with contour lines and the known
 * optimum marked.
 *
 * Painted once per function and per size, into an offscreen canvas the animation loop blits
 * every frame before drawing the agents on top. Recomputing a few hundred thousand function
 * values sixty times a second would be absurd, and the landscape never changes during a run.
 *
 * Nothing here advances an optimizer, and none of these evaluations go through the run's
 * evaluation counter: they are the picture, not the search.
 */

import type { BenchmarkFunction } from "../core/functions";
import { contourSegments } from "./marching-squares";
import type { ScalarField } from "./marching-squares";
import { CANVAS_COLORS, createValueScale, rampCss, sampleRamp } from "./palette";
import type { ValueScale } from "./palette";
import { createWindowViewport, windowOfDomain } from "./viewport";
import type { ViewWindow, Viewport } from "./viewport";

const TAU = Math.PI * 2;

/** Grid the contours are traced on. Finer than this buys detail nobody can see. */
const CONTOUR_GRID = 192;

/** Nine evenly spaced levels in normalised space, so the bands read evenly. */
const CONTOUR_LEVELS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

/** Ramp lookup, so the per-pixel loop is an array index instead of a search. */
const RAMP_LUT_SIZE = 512;
const RAMP_LUT = ((): Uint8ClampedArray => {
  const lut = new Uint8ClampedArray(RAMP_LUT_SIZE * 3);
  for (let i = 0; i < RAMP_LUT_SIZE; i += 1) {
    const [r, g, b] = sampleRamp(i / (RAMP_LUT_SIZE - 1));
    lut[i * 3] = r;
    lut[i * 3 + 1] = g;
    lut[i * 3 + 2] = b;
  }
  return lut;
})();

export interface LandscapeLayer {
  readonly fn: BenchmarkFunction;
  readonly viewport: Viewport;
  readonly scale: ValueScale;
  /** Pre-painted at device resolution. Blit this, then draw agents over it. */
  readonly canvas: HTMLCanvasElement;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("This browser did not give us a 2D canvas context");
  }
  return ctx;
}

/** Samples the function on a regular grid over `view`, keeping raw values. */
function sampleField(fn: BenchmarkFunction, view: ViewWindow, resolution: number): ScalarField {
  const stepX = (view.maxX - view.minX) / (resolution - 1);
  const stepY = (view.maxY - view.minY) / (resolution - 1);
  const values = new Array<number>(resolution * resolution);

  for (let row = 0; row < resolution; row += 1) {
    // Row 0 is the top of the screen, which is the *high* end of world y.
    const y = view.maxY - row * stepY;
    for (let col = 0; col < resolution; col += 1) {
      values[row * resolution + col] = fn.evaluate(view.minX + col * stepX, y);
    }
  }

  return { values, cols: resolution, rows: resolution };
}

function rangeOf(field: ScalarField): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const value of field.values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { min, max };
}

/** Re-normalises a sampled field through a scale, ready for `contourSegments`. */
function normalized(field: ScalarField, scale: ValueScale): ScalarField {
  return {
    values: field.values.map((value) => scale.normalize(value)),
    cols: field.cols,
    rows: field.rows,
  };
}

function paintHeatmap(fn: BenchmarkFunction, viewport: Viewport, scale: ValueScale, size: number) {
  const field = document.createElement("canvas");
  field.width = size;
  field.height = size;

  const ctx = context2d(field);
  const image = ctx.createImageData(size, size);
  const pixels = image.data;

  for (let py = 0; py < size; py += 1) {
    const worldY = viewport.toWorldY(py + 0.5);
    for (let px = 0; px < size; px += 1) {
      const value = fn.evaluate(viewport.toWorldX(px + 0.5), worldY);
      const lut = Math.round(scale.normalize(value) * (RAMP_LUT_SIZE - 1)) * 3;
      const offset = (py * size + px) * 4;
      pixels[offset] = RAMP_LUT[lut] ?? 0;
      pixels[offset + 1] = RAMP_LUT[lut + 1] ?? 0;
      pixels[offset + 2] = RAMP_LUT[lut + 2] ?? 0;
      pixels[offset + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  return field;
}

function strokeContours(ctx: CanvasRenderingContext2D, field: ScalarField, size: number): void {
  const cellSize = size / (field.cols - 1);

  ctx.strokeStyle = CANVAS_COLORS.contour;
  ctx.lineWidth = 1;
  ctx.beginPath();

  for (const level of CONTOUR_LEVELS) {
    for (const segment of contourSegments(field, level)) {
      ctx.moveTo(segment.x1 * cellSize, segment.y1 * cellSize);
      ctx.lineTo(segment.x2 * cellSize, segment.y2 * cellSize);
    }
  }

  ctx.stroke();
}

function markOptima(ctx: CanvasRenderingContext2D, fn: BenchmarkFunction, viewport: Viewport) {
  for (const optimum of fn.optima) {
    const x = viewport.toScreenX(optimum.x);
    const y = viewport.toScreenY(optimum.y);

    // Dark halo first, so a white ring still reads on the bright floor of the basin.
    ctx.beginPath();
    ctx.arc(x, y, 5.75, 0, TAU);
    ctx.strokeStyle = CANVAS_COLORS.markOutline;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 5, 0, TAU);
    ctx.strokeStyle = CANVAS_COLORS.optimum;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export interface RenderLandscapeOptions {
  /** A sub-region to draw instead of the whole domain. Must be square. */
  readonly view?: ViewWindow;
  /**
   * Another layer's colour scale, reused so that a colour means the same value in both panels.
   * The refinement inset passes the main map's scale for exactly that reason.
   */
  readonly scale?: ValueScale;
  /**
   * Space the contour levels over the window's own range rather than the whole function's.
   *
   * Necessary for the inset and wrong for the main map. A patch a tenth of a unit wide is, in
   * global terms, one flat colour — which is true, and useless. The fill keeps saying that
   * truthfully while the contours, which are geometry rather than colour, reveal the local shape
   * the simplex is walking down.
   */
  readonly localContours?: boolean;
}

/**
 * Paints a function's landscape and returns it along with the mappings the agent renderer
 * needs, so the agents land on the same pixels as the contours.
 */
export function renderLandscape(
  fn: BenchmarkFunction,
  size: number,
  dpr: number = 1,
  options: RenderLandscapeOptions = {},
): LandscapeLayer {
  const view = options.view ?? windowOfDomain(fn.domain);
  const viewport = createWindowViewport(view, size);

  const field = sampleField(fn, view, CONTOUR_GRID);
  const range = rangeOf(field);

  const scale = options.scale ?? createValueScale(fn.optimalValue, range.max);
  const contourScale = options.localContours
    ? createValueScale(range.min, range.max)
    : createValueScale(fn.optimalValue, range.max);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);

  const ctx = context2d(canvas);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // The heatmap is sampled per CSS pixel and upscaled: the field is smooth, so bilinear
  // filtering is indistinguishable from sampling it four times over at 2x, and a quarter of
  // the work. Contours and markers are drawn at full device resolution, where crispness shows.
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(paintHeatmap(fn, viewport, scale, size), 0, 0, size, size);

  strokeContours(ctx, normalized(field, contourScale), size);
  markOptima(ctx, fn, viewport);

  return { fn, viewport, scale, canvas };
}

function formatValue(value: number): string {
  const magnitude = Math.abs(value);
  if (magnitude === 0) return "0";
  if (magnitude >= 1000 || magnitude < 0.01) return value.toExponential(1);
  if (magnitude >= 100) return value.toFixed(0);
  return value.toFixed(2);
}

/**
 * The colour bar. A sequential scale without a legend is decoration, and this one is
 * log-compressed, so it says so rather than letting the reader assume it is linear.
 */
export function drawColorBar(
  canvas: HTMLCanvasElement,
  layer: LandscapeLayer,
  width: number,
  dpr: number = 1,
): void {
  const height = 34;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = context2d(canvas);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const stripHeight = 10;
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  for (let i = 0; i <= 32; i += 1) {
    gradient.addColorStop(i / 32, rampCss(i / 32));
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, stripHeight);

  ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textBaseline = "top";
  ctx.fillStyle = CANVAS_COLORS.textMuted;

  ctx.textAlign = "left";
  ctx.fillText(formatValue(layer.scale.min), 0, stripHeight + 6);

  ctx.textAlign = "center";
  ctx.fillText("log scale", width / 2, stripHeight + 6);

  ctx.textAlign = "right";
  ctx.fillText(formatValue(layer.scale.max), width, stripHeight + 6);
}
