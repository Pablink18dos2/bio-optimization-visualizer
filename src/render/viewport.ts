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

export interface Viewport {
  /** Side of the square canvas, in CSS pixels. */
  readonly size: number;
  readonly domain: Domain;
  /** Screen pixels per world unit. */
  readonly scale: number;
  toScreenX(x: number): number;
  toScreenY(y: number): number;
  toWorldX(px: number): number;
  toWorldY(py: number): number;
}

export function createViewport(domain: Domain, size: number): Viewport {
  const span = domain.max - domain.min;
  if (span <= 0) {
    throw new Error(`Domain must have min < max, got [${domain.min}, ${domain.max}]`);
  }
  if (size <= 0) {
    throw new Error(`Viewport size must be positive, got ${size}`);
  }

  const scale = size / span;

  return {
    size,
    domain,
    scale,
    toScreenX: (x) => (x - domain.min) * scale,
    // World y points up, screen y points down.
    toScreenY: (y) => (domain.max - y) * scale,
    toWorldX: (px) => domain.min + px / scale,
    toWorldY: (py) => domain.max - py / scale,
  };
}
