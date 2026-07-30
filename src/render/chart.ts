/**
 * The convergence chart: how far from the answer the best-so-far is, against what it cost.
 *
 * **The x axis is evaluations, not iterations**, and that is the one decision worth arguing
 * about. One swarm iteration costs a whole population of function calls; one simplex iteration
 * costs one or two. Plotted against iterations the three algorithms would be drawn on three
 * different scales wearing the same label, and Nelder-Mead would appear to lose a race it had
 * already won. Evaluations are the currency everywhere else in this app, so they are the currency
 * here.
 *
 * One y axis, always. A second scale is the most common way a chart misleads, and the evaluation
 * count already has a readout of its own.
 */

import { CANVAS_COLORS } from "./palette";

const PAD_LEFT = 56;
const PAD_RIGHT = 10;
const PAD_TOP = 10;
const PAD_BOTTOM = 26;

/** Below this the gap is indistinguishable from having arrived, and log10 stops being useful. */
const LOG_FLOOR = 1e-12;

export interface ConvergencePoint {
  /** Evaluations spent. */
  readonly x: number;
  /** Best value found so far. */
  readonly y: number;
}

export interface ConvergenceChartOptions {
  readonly points: readonly ConvergencePoint[];
  /** The line wears the colour of whatever produced it. */
  readonly color: string;
  /** Evaluation counts where a local search handed something back, ticked on the line. */
  readonly marks?: readonly number[];
  readonly markColor?: string;
  readonly optimalValue: number;
  readonly logScale: boolean;
  readonly width: number;
  readonly height: number;
  readonly dpr?: number;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("This browser did not give us a 2D canvas context");
  }
  return ctx;
}

function formatTick(value: number): string {
  const magnitude = Math.abs(value);
  if (magnitude === 0) return "0";
  if (magnitude >= 10000 || magnitude < 0.01) return value.toExponential(0);
  if (magnitude >= 100) return value.toFixed(0);
  if (magnitude >= 1) return value.toFixed(1);
  return value.toFixed(2);
}

function formatCount(value: number): string {
  return value >= 10000 ? `${Math.round(value / 1000)}k` : String(Math.round(value));
}

/** Evenly spaced tick values across a range, endpoints included. */
function ticksAcross(min: number, max: number, count: number): number[] {
  if (max <= min) return [min];
  return Array.from({ length: count }, (_, i) => min + ((max - min) * i) / (count - 1));
}

export interface ConvergenceBounds {
  readonly low: number;
  readonly high: number;
  /** Maps a gap into the space `low` and `high` are measured in. */
  project(gap: number): number;
}

/**
 * The vertical range of the chart, in whichever space it is being drawn.
 *
 * Extracted because it is the one place with real arithmetic risk. Every function in the
 * catalogue bottoms out at exactly zero, so a converged run hands this `log10(0)` — negative
 * infinity — which would take the axis, the gridlines and the polyline with it. The floor is
 * what stops that, and it deserves a test rather than trust.
 */
export function convergenceBounds(
  gaps: readonly number[],
  logScale: boolean,
): ConvergenceBounds {
  if (!logScale) {
    return {
      low: 0,
      high: Math.max(...gaps, 1e-9),
      project: (gap) => gap,
    };
  }

  const project = (gap: number): number => Math.log10(Math.max(gap, LOG_FLOOR));
  const logs = gaps.map(project);
  const high = Math.ceil(Math.max(...logs, -1));

  return { low: Math.floor(Math.min(...logs, high - 1)), high, project };
}

export function drawConvergenceChart(
  canvas: HTMLCanvasElement,
  options: ConvergenceChartOptions,
): void {
  const { width, height, points, optimalValue, logScale } = options;
  const dpr = options.dpr ?? 1;

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = context2d(canvas);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const plotWidth = width - PAD_LEFT - PAD_RIGHT;
  const plotHeight = height - PAD_TOP - PAD_BOTTOM;
  if (plotWidth <= 0 || plotHeight <= 0) {
    return;
  }

  // The gap to the known optimum, which is what the reader actually cares about and what makes
  // a log scale meaningful when every function in the catalogue bottoms out at zero.
  const gaps = points.map((point) => Math.max(point.y - optimalValue, 0));

  const xMax = Math.max(points[points.length - 1]?.x ?? 1, 1);
  const toScreenX = (x: number): number => PAD_LEFT + (x / xMax) * plotWidth;

  const { low: yLow, high: yHigh, project } = convergenceBounds(gaps, logScale);

  const toScreenY = (gap: number): number => {
    const span = yHigh - yLow || 1;
    return PAD_TOP + plotHeight - ((project(gap) - yLow) / span) * plotHeight;
  };

  ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = CANVAS_COLORS.textMuted;

  // --- Grid and axes: quieter than the data, always ---

  // Log ticks land on whole decades, evenly spaced. Asking for a fixed number of ticks across
  // an odd span and rounding them gives 1e-1, 1e-2, 1e-4 — a ladder with rungs missing.
  const yTicks: number[] = [];
  if (logScale) {
    const decadeStep = Math.max(1, Math.ceil((yHigh - yLow) / 6));
    for (let tick = yLow; tick <= yHigh + 1e-9; tick += decadeStep) {
      yTicks.push(tick);
    }
  } else {
    yTicks.push(...ticksAcross(yLow, yHigh, 5));
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (const tick of new Set(yTicks)) {
    const value = logScale ? 10 ** tick : tick;
    const y = toScreenY(value);
    if (!Number.isFinite(y)) continue;

    ctx.strokeStyle = CANVAS_COLORS.gridline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_LEFT, y);
    ctx.lineTo(PAD_LEFT + plotWidth, y);
    ctx.stroke();

    ctx.fillText(logScale ? `1e${tick}` : formatTick(value), PAD_LEFT - 8, y);
  }

  ctx.strokeStyle = CANVAS_COLORS.axis;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_LEFT, PAD_TOP);
  ctx.lineTo(PAD_LEFT, PAD_TOP + plotHeight);
  ctx.lineTo(PAD_LEFT + plotWidth, PAD_TOP + plotHeight);
  ctx.stroke();

  // The axis names live in the HTML caption under the canvas, not here: a title drawn on the
  // baseline fights the rightmost tick for the same pixels and loses.
  ctx.textBaseline = "top";
  const xTicks = ticksAcross(0, xMax, 4);
  xTicks.forEach((tick, index) => {
    ctx.textAlign = index === 0 ? "left" : index === xTicks.length - 1 ? "right" : "center";
    ctx.fillText(formatCount(tick), toScreenX(tick), PAD_TOP + plotHeight + 7);
  });

  if (points.length === 0) {
    return;
  }

  // --- The data ---

  ctx.strokeStyle = options.color;
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.beginPath();
  points.forEach((point, index) => {
    const x = toScreenX(point.x);
    const y = toScreenY(Math.max(point.y - optimalValue, 0));
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();

  // Refinement episodes, ticked on the line rather than given a second series.
  if (options.marks?.length) {
    ctx.strokeStyle = options.markColor ?? CANVAS_COLORS.simplex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const at of options.marks) {
      const x = toScreenX(at);
      ctx.moveTo(x, PAD_TOP + plotHeight);
      ctx.lineTo(x, PAD_TOP + plotHeight - 7);
    }
    ctx.stroke();
  }

  // One direct label, on the point the reader is actually watching. Never one per sample.
  const last = points[points.length - 1];
  if (last) {
    const x = toScreenX(last.x);
    const y = toScreenY(Math.max(last.y - optimalValue, 0));

    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = options.color;
    ctx.fill();

    ctx.fillStyle = CANVAS_COLORS.text;
    ctx.textBaseline = "bottom";
    ctx.textAlign = x > PAD_LEFT + plotWidth * 0.7 ? "right" : "left";
    const offset = ctx.textAlign === "right" ? -6 : 6;
    ctx.fillText(formatTick(last.y - optimalValue), x + offset, y - 6);
  }
}
