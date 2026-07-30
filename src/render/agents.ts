/**
 * Draws the agents of a state on top of an already-painted landscape.
 *
 * Reads a state; never advances one. Mark sizes and colours come from `_docs/design-system.md`:
 * no agent is blue, because the landscape is blue, and every mark carries a dark hairline so it
 * survives both the bright basin and the dark ridges underneath it.
 *
 * The simplex renderer arrives with Nelder-Mead in task 6.
 */

import type { OptimizerState } from "../core/types";
import { CANVAS_COLORS } from "./palette";
import type { Viewport } from "./viewport";

const TAU = Math.PI * 2;

const BAT_RADIUS = 4;
const BEST_RADIUS = 7;
const OUTLINE_WIDTH = 1.5;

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

  // The best-so-far is the same entity emphasised, so it keeps its colour and gains size and a
  // ring. A new hue here would claim it is a different kind of thing.
  const bestX = viewport.toScreenX(state.best.x);
  const bestY = viewport.toScreenY(state.best.y);

  outlinedCircle(ctx, bestX, bestY, BEST_RADIUS, CANVAS_COLORS.bats);

  ctx.beginPath();
  ctx.arc(bestX, bestY, BEST_RADIUS + 3.5, 0, TAU);
  ctx.lineWidth = 2;
  ctx.strokeStyle = CANVAS_COLORS.bats;
  ctx.stroke();
}
