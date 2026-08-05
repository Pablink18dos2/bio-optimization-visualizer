/**
 * The refinement inset: a magnifier that opens while a local search is running.
 *
 * Without it the hybrid's central move is invisible. The simplex is about a tenth of a unit
 * across — six pixels on the main canvas — and it shrinks from there, so the thing the whole
 * algorithm is named after happens below the resolution of the picture.
 *
 * The inset reads the same state as the main canvas and never advances anything. It does
 * re-sample the function to draw its magnified background, which costs nothing that matters: the
 * renderer calls the raw function, never the counted objective, so the run's evaluation total is
 * untouched. It re-renders only when the frame stops fitting, which is a handful of times a run.
 */

import type { BenchmarkFunction } from "../core/functions";
import type { OptimizerState } from "../core/types";
import { drawOptima, drawSimplex } from "../render/agents";
import { insetWindowFits, insetWindowFor } from "../render/inset";
import { renderLandscape } from "../render/landscape";
import type { LandscapeLayer } from "../render/landscape";
import type { ValueScale } from "../render/palette";

export interface RefinementInset {
  readonly root: HTMLElement;
  /** Shows, hides and redraws the magnifier for the state it is given. */
  update(state: OptimizerState, fn: BenchmarkFunction, scale: ValueScale): void;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("This browser did not give us a 2D canvas context");
  }
  return ctx;
}

function formatWidth(width: number): string {
  if (width >= 0.01) return width.toFixed(3);
  return width.toExponential(1);
}

export function createRefinementInset(size: number, dpr: number): RefinementInset {
  const root = document.createElement("figure");
  root.className = "inset";
  root.hidden = true;

  const title = document.createElement("figcaption");
  title.className = "inset__title";
  title.textContent = "Local search";

  const canvas = document.createElement("canvas");
  canvas.className = "inset__canvas";
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  canvas.setAttribute("role", "img");
  const ctx = context2d(canvas);

  const caption = document.createElement("p");
  caption.className = "inset__caption tabular";

  root.append(title, canvas, caption);

  let layer: LandscapeLayer | null = null;

  return {
    root,

    update(state: OptimizerState, fn: BenchmarkFunction, scale: ValueScale): void {
      const simplex = state.simplex;

      if (!simplex || simplex.length < 3) {
        root.hidden = true;
        layer = null;
        return;
      }

      root.hidden = false;

      // The floor stops a collapsed simplex from zooming until the arithmetic falls apart.
      const floor = (fn.domain.max - fn.domain.min) * 1e-7;

      if (!layer || !insetWindowFits(layer.viewport.view, simplex, floor)) {
        layer = renderLandscape(fn, size, dpr, {
          view: insetWindowFor(simplex, floor),
          // The same colour scale as the main map, so a colour means the same value in both.
          scale,
          // But contours spaced over this patch's own range, because in global terms the patch
          // is one flat colour and flat colour teaches nothing.
          localContours: true,
        });
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(layer.canvas, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Worth marking here too: when a refinement lands next to the real answer, the magnifier is
      // the only place you can see how close it got.
      drawOptima(ctx, fn.optima, layer.viewport, "ring");
      drawSimplex(ctx, simplex, layer.viewport);

      const width = layer.viewport.view.maxX - layer.viewport.view.minX;
      const magnification = (fn.domain.max - fn.domain.min) / width;
      caption.textContent = `${formatWidth(width)} units across · ${Math.round(magnification)}×`;

      canvas.setAttribute(
        "aria-label",
        `Magnified view of the local search, ${formatWidth(width)} units across, ` +
          `best vertex at ${state.best.value.toPrecision(4)}.`,
      );
    },
  };
}
