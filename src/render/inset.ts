/**
 * Framing for the refinement inset.
 *
 * The refinement simplex is around a tenth of a unit across and shrinks from there — six pixels
 * on the main canvas, then less. This decides which patch of the world to magnify so the triangle
 * stays watchable while it works.
 *
 * Pure geometry: no canvas, no state, no evaluation of anything.
 */

import type { ViewWindow } from "./viewport";

/** How much room to leave around the simplex, as a multiple of its own reach. */
const PADDING = 3;

/** Re-frame once the simplex has shrunk past this fraction of the window. */
const TOO_SMALL = 1 / 6;

interface Point {
  readonly x: number;
  readonly y: number;
}

function centroidOf(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/** Half the side of the smallest square, centred on `centre`, that contains every point. */
function reachFrom(points: readonly Point[], centre: Point): number {
  let reach = 0;
  for (const point of points) {
    reach = Math.max(reach, Math.abs(point.x - centre.x), Math.abs(point.y - centre.y));
  }
  return reach;
}

/**
 * A square window framing `points`, never smaller than `floor` across so a collapsed simplex
 * cannot zoom to infinity and take the floating point arithmetic with it.
 */
export function insetWindowFor(points: readonly Point[], floor: number): ViewWindow {
  if (points.length === 0) {
    throw new Error("Cannot frame an empty simplex");
  }

  const centre = centroidOf(points);
  const halfWidth = Math.max(reachFrom(points, centre) * PADDING, floor / 2);

  return {
    minX: centre.x - halfWidth,
    maxX: centre.x + halfWidth,
    minY: centre.y - halfWidth,
    maxY: centre.y + halfWidth,
  };
}

/**
 * Whether an existing window still frames the simplex usefully — everything inside it, and not
 * so much empty space that the triangle has become a speck again.
 *
 * Re-rendering the magnified landscape costs a grid of function evaluations, so the window is
 * kept until it stops working rather than recomputed every frame. It also means the zoom moves in
 * visible jumps instead of creeping, which reads better than a continuously sliding frame.
 */
export function insetWindowFits(view: ViewWindow, points: readonly Point[], floor: number): boolean {
  if (points.length === 0) {
    return false;
  }

  for (const point of points) {
    if (point.x < view.minX || point.x > view.maxX || point.y < view.minY || point.y > view.maxY) {
      return false;
    }
  }

  const halfWidth = (view.maxX - view.minX) / 2;
  if (halfWidth <= floor / 2) {
    // Already as tight as we allow; nothing to gain by re-framing.
    return true;
  }

  const centre = { x: (view.minX + view.maxX) / 2, y: (view.minY + view.maxY) / 2 };
  return reachFrom(points, centre) >= halfWidth * TOO_SMALL;
}
