/**
 * World-to-screen mapping.
 *
 * One place, shared by every renderer. If the landscape and the agents each did their own
 * arithmetic they would drift apart by a pixel and the swarm would float off the contours.
 *
 * The canvas is square because the domains are square: stretching it would bend the contours
 * into a shape the function does not have.
 */

import type { Domain } from "../core/functions";

/**
 * A square patch of the world. The whole domain is one of these; so is the magnified
 * neighbourhood the refinement inset looks at.
 */
export interface ViewWindow {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface Viewport {
  /** Side of the square canvas, in CSS pixels. */
  readonly size: number;
  readonly view: ViewWindow;
  /** Screen pixels per world unit. */
  readonly scale: number;
  toScreenX(x: number): number;
  toScreenY(y: number): number;
  toWorldX(px: number): number;
  toWorldY(py: number): number;
}

export function windowOfDomain(domain: Domain): ViewWindow {
  return { minX: domain.min, maxX: domain.max, minY: domain.min, maxY: domain.max };
}

export function createWindowViewport(view: ViewWindow, size: number): Viewport {
  const spanX = view.maxX - view.minX;
  const spanY = view.maxY - view.minY;

  if (spanX <= 0 || spanY <= 0) {
    throw new Error(`Window must have min < max, got x [${view.minX}, ${view.maxX}]`);
  }
  if (Math.abs(spanX - spanY) > spanX * 1e-9) {
    // One scale for both axes or the contours bend into a shape the function does not have.
    throw new Error(`Window must be square, got ${spanX} by ${spanY}`);
  }
  if (size <= 0) {
    throw new Error(`Viewport size must be positive, got ${size}`);
  }

  const scale = size / spanX;

  return {
    size,
    view,
    scale,
    toScreenX: (x) => (x - view.minX) * scale,
    // World y points up, screen y points down.
    toScreenY: (y) => (view.maxY - y) * scale,
    toWorldX: (px) => view.minX + px / scale,
    toWorldY: (py) => view.maxY - py / scale,
  };
}

export function createViewport(domain: Domain, size: number): Viewport {
  if (domain.max - domain.min <= 0) {
    throw new Error(`Domain must have min < max, got [${domain.min}, ${domain.max}]`);
  }
  return createWindowViewport(windowOfDomain(domain), size);
}
