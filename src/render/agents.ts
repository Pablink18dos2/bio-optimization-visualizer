/**
 * Draws the agents of a state on top of an already-painted landscape.
 *
 * Reads a state; never advances one. Mark sizes and colours come from `_docs/design-system.md`:
 * no agent is blue, because the landscape is blue, and every mark carries a dark hairline so it
 * survives both the bright basin and the dark ridges underneath it.
 *
 * The simplex renderer arrives with Nelder-Mead in task 6.
 */

import type { OptimizerId, OptimizerState } from "../core/types";
import { CANVAS_COLORS } from "./palette";
import type { Viewport } from "./viewport";

const TAU = Math.PI * 2;

const BAT_RADIUS = 4;
const BEST_RADIUS = 7;
const VERTEX_RADIUS = 5;
const OUTLINE_WIDTH = 1.5;

/**
 * The best-so-far marker wears the colour of whatever produced it — the swarm's orange under the
 * Bat Algorithm and the hybrid, the simplex's green under Nelder-Mead. Colour follows the entity.
 */
export function accentFor(optimizer: OptimizerId): string {
  return optimizer === "nelder-mead" ? CANVAS_COLORS.simplex : CANVAS_COLORS.bats;
}

export interface AgentDrawOptions {
  /** Velocity vectors are informative but busy; the caller decides. */
  readonly showVelocity?: boolean;
}

function outlinedCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  fill: string,
): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = CANVAS_COLORS.markOutline;
  ctx.stroke();
}

function drawVelocities(
  ctx: CanvasRenderingContext2D,
  state: OptimizerState,
  viewport: Viewport,
): void {
  // Velocity is a supporting cue, so it stays quieter than the marks. Drawn at full loudness it
  // reads as a starburst that dominates the swarm it is annotating.
  ctx.strokeStyle = CANVAS_COLORS.batsFaint;
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  ctx.beginPath();

  for (const agent of state.agents) {
    if (agent.vx === 0 && agent.vy === 0) {
      continue;
    }
    const x = viewport.toScreenX(agent.x);
    const y = viewport.toScreenY(agent.y);
    // World velocity into screen pixels. Screen y is flipped, so the vertical term is negated.
    ctx.moveTo(x, y);
    ctx.lineTo(x + agent.vx * viewport.scale, y - agent.vy * viewport.scale);
  }

  ctx.stroke();
}

/**
 * The simplex. In 2D it is a triangle, and watching it reflect, stretch and collapse is the
 * whole of what Nelder-Mead does — so the fill stays faint and the edges carry the shape.
 */
export function drawSimplex(
  ctx: CanvasRenderingContext2D,
  vertices: readonly { x: number; y: number }[],
  viewport: Viewport,
): void {
  if (vertices.length < 3) {
    return;
  }

  ctx.beginPath();
  vertices.forEach((point, index) => {
    const x = viewport.toScreenX(point.x);
    const y = viewport.toScreenY(point.y);
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.closePath();

  ctx.fillStyle = CANVAS_COLORS.simplexFill;
  ctx.fill();

  // Dark hairline under the edge, so it survives the bright floor of a basin.
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = CANVAS_COLORS.markOutline;
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.strokeStyle = CANVAS_COLORS.simplex;
  ctx.stroke();

  for (const point of vertices) {
    outlinedCircle(
      ctx,
      viewport.toScreenX(point.x),
      viewport.toScreenY(point.y),
      VERTEX_RADIUS,
      CANVAS_COLORS.simplex,
    );
  }
}

export function drawAgents(
  ctx: CanvasRenderingContext2D,
  state: OptimizerState,
  viewport: Viewport,
  options: AgentDrawOptions = {},
): void {
  if (options.showVelocity ?? true) {
    drawVelocities(ctx, state, viewport);
  }

  for (const agent of state.agents) {
    outlinedCircle(
      ctx,
      viewport.toScreenX(agent.x),
      viewport.toScreenY(agent.y),
      BAT_RADIUS,
      CANVAS_COLORS.bats,
    );
  }

  if (state.simplex) {
    drawSimplex(ctx, state.simplex, viewport);
  }

  // The best-so-far is the same entity emphasised, so it keeps its colour and gains size and a
  // ring. A new hue here would claim it is a different kind of thing.
  const accent = accentFor(state.optimizer);
  const bestX = viewport.toScreenX(state.best.x);
  const bestY = viewport.toScreenY(state.best.y);

  outlinedCircle(ctx, bestX, bestY, BEST_RADIUS, accent);

  ctx.beginPath();
  ctx.arc(bestX, bestY, BEST_RADIUS + 3.5, 0, TAU);
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.stroke();
}
