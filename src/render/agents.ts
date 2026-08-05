/**
 * Draws the agents of a state on top of an already-painted landscape.
 *
 * Reads a state; never advances one. Mark sizes and colours come from `_docs/design-system.md`:
 * no agent is blue, because the landscape is blue, and every mark carries a dark hairline so it
 * survives both the bright basin and the dark ridges underneath it.
 */

import type { OptimizerId, OptimizerState } from "../core/types";
import { CANVAS_COLORS } from "./palette";
import type { Viewport } from "./viewport";

const TAU = Math.PI * 2;

// A silhouette needs width to be a silhouette. At 15 across it was a lump; at 21 the wings and
// the pointed tips survive, and twenty-five of them still read as individuals on a 600px map.
const BAT_WIDTH = 21;
const BEST_BAT_WIDTH = 32;
// A bee is built from parts rather than one outline, so it survives being a little smaller than
// the bat — the banding is legible before the silhouette is.
const BEE_WIDTH = 19;
const BEST_BEE_WIDTH = 29;
const HIVE_WIDTH = 22;
const BEST_RADIUS = 7;
const VERTEX_RADIUS = 5;
const OUTLINE_WIDTH = 1.5;

/**
 * A bat silhouette, drawn nose-up around the origin, spanning `width` across the wings.
 *
 * Traced rather than stamped from an image so it stays crisp at any device pixel ratio and
 * inherits the same fill and dark hairline as every other mark. The scalloped trailing edge is
 * what makes it read as a bat rather than a moth at fifteen pixels — the wing outline alone is
 * just a triangle.
 */
function traceBat(ctx: CanvasRenderingContext2D, width: number): void {
  const r = width / 2;

  // Wide and flat: the whole glyph is about 0.4 of its width tall. A bat is recognised by its
  // outline, and the outline that survives being twenty pixels across is a long shallow wing
  // with a pointed tip, not a tall body. The first attempt at this was a third as wide again in
  // the vertical and read as an orange lump.
  ctx.beginPath();
  ctx.moveTo(0, -0.3 * r);

  // Right ear — a bump, not a spike. At this size a tall ear is indistinguishable from noise.
  ctx.lineTo(0.1 * r, -0.46 * r);
  ctx.lineTo(0.19 * r, -0.2 * r);

  // Leading edge sweeping out to a pointed wingtip.
  ctx.quadraticCurveTo(0.56 * r, -0.4 * r, 1 * r, -0.32 * r);

  // Trailing edge coming back, with two shallow scallops.
  ctx.quadraticCurveTo(0.8 * r, -0.02 * r, 0.66 * r, 0.12 * r);
  ctx.quadraticCurveTo(0.6 * r, -0.06 * r, 0.44 * r, 0.07 * r);
  ctx.quadraticCurveTo(0.37 * r, -0.08 * r, 0.21 * r, 0.03 * r);
  ctx.quadraticCurveTo(0.15 * r, 0.2 * r, 0, 0.28 * r);

  // The same again, mirrored.
  ctx.quadraticCurveTo(-0.15 * r, 0.2 * r, -0.21 * r, 0.03 * r);
  ctx.quadraticCurveTo(-0.37 * r, -0.08 * r, -0.44 * r, 0.07 * r);
  ctx.quadraticCurveTo(-0.6 * r, -0.06 * r, -0.66 * r, 0.12 * r);
  ctx.quadraticCurveTo(-0.8 * r, -0.02 * r, -1 * r, -0.32 * r);
  ctx.quadraticCurveTo(-0.56 * r, -0.4 * r, -0.19 * r, -0.2 * r);
  ctx.lineTo(-0.1 * r, -0.46 * r);
  ctx.closePath();
}

/**
 * A bee, drawn nose-up around the origin, `width` across the wingspan.
 *
 * Built from parts rather than one outline, because a bee's silhouette alone is an oval and
 * reads as nothing. What identifies it is the **banding** — and that banding is also the second
 * channel the design system asks for, since it survives greyscale, colour blindness and a bad
 * projector, none of which the amber does on its own.
 */
function drawBee(ctx: CanvasRenderingContext2D, width: number): void {
  const r = width / 2;
  const bodyHalfLength = 0.62 * r;
  const bodyHalfWidth = 0.3 * r;

  // Wings first, so the body sits on top of them.
  ctx.fillStyle = CANVAS_COLORS.beeWing;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 0.5 * r, -0.12 * r, 0.52 * r, 0.24 * r, side * -0.5, 0, TAU);
    ctx.fill();
  }

  // Body: an oval along the direction of flight.
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyHalfWidth, bodyHalfLength, 0, 0, TAU);
  ctx.fillStyle = CANVAS_COLORS.bees;
  ctx.fill();
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.strokeStyle = CANVAS_COLORS.markOutline;
  ctx.stroke();

  // Stripes, clipped to the body so they cannot spill over the edge.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyHalfWidth, bodyHalfLength, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = CANVAS_COLORS.beeStripe;
  for (const offset of [0.02, 0.34]) {
    ctx.fillRect(-bodyHalfWidth, offset * r, bodyHalfWidth * 2, 0.18 * r);
  }
  // The head, at the front.
  ctx.fillRect(-bodyHalfWidth, -bodyHalfLength, bodyHalfWidth * 2, 0.3 * r);
  ctx.restore();
}

/**
 * A skep hive, marking where the answer actually is while the colony is out looking for it.
 *
 * Ground truth, so it wears ink rather than a series colour — the same rule the plain ring
 * follows. Only the shape changes, and only for the bees.
 */
function drawHive(ctx: CanvasRenderingContext2D, x: number, y: number, width: number): void {
  const r = width / 2;

  ctx.save();
  ctx.translate(x, y);

  ctx.beginPath();
  // Four stacked bands narrowing to a dome, the way a straw skep is coiled.
  ctx.moveTo(-r, 0.62 * r);
  ctx.lineTo(-0.94 * r, 0.2 * r);
  ctx.quadraticCurveTo(-0.9 * r, -0.28 * r, -0.56 * r, -0.62 * r);
  ctx.quadraticCurveTo(-0.24 * r, -0.92 * r, 0, -0.92 * r);
  ctx.quadraticCurveTo(0.24 * r, -0.92 * r, 0.56 * r, -0.62 * r);
  ctx.quadraticCurveTo(0.9 * r, -0.28 * r, 0.94 * r, 0.2 * r);
  ctx.lineTo(r, 0.62 * r);
  ctx.closePath();

  ctx.fillStyle = CANVAS_COLORS.optimum;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = CANVAS_COLORS.markOutline;
  ctx.stroke();

  // The coils, and the entrance at the bottom.
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = CANVAS_COLORS.markOutline;
  for (const level of [0.18, -0.16, -0.5]) {
    ctx.beginPath();
    ctx.moveTo(-0.95 * r + Math.abs(level) * 0.35 * r, level * r);
    ctx.lineTo(0.95 * r - Math.abs(level) * 0.35 * r, level * r);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(0, 0.62 * r, 0.22 * r, 0.3 * r, 0, Math.PI, TAU);
  ctx.fillStyle = CANVAS_COLORS.markOutline;
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a bat at a screen position, turned to face where it is going.
 *
 * The heading carries real information — with the paper's sign the swarm accelerates *away* from
 * the best bat, and seeing two dozen bats all pointing outward while the run stalls says more than
 * the velocity lines do. A bat at rest keeps its nose up rather than snapping to an arbitrary
 * angle, which is what `atan2(0, 0)` would give it.
 */
function drawBat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  heading: number | null,
  fill: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (heading !== null) {
    ctx.rotate(heading);
  }

  traceBat(ctx, width);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = OUTLINE_WIDTH;
  ctx.lineJoin = "round";
  ctx.strokeStyle = CANVAS_COLORS.markOutline;
  ctx.stroke();

  ctx.restore();
}

/** Screen-space heading of a velocity, or null when the bat is not going anywhere. */
export function headingOf(vx: number, vy: number): number | null {
  // Screen y points down, so the vertical component flips. The glyph is drawn nose-up, which is
  // a quarter turn from the +x axis atan2 measures against.
  if (vx === 0 && vy === 0) {
    return null;
  }
  return Math.atan2(-vy, vx) + Math.PI / 2;
}

/**
 * The best-so-far marker wears the colour of whatever produced it — the swarm's orange under the
 * Bat Algorithm and the hybrid, the simplex's green under Nelder-Mead, honey amber under the bee
 * colony. Colour follows the entity.
 */
export function accentFor(optimizer: OptimizerId): string {
  switch (optimizer) {
    case "nelder-mead":
      return CANVAS_COLORS.simplex;
    case "bee-colony":
      return CANVAS_COLORS.bees;
    default:
      return CANVAS_COLORS.bats;
  }
}

/** Which creature, if any, this optimizer's population is drawn as. */
export function glyphFor(optimizer: OptimizerId): "bat" | "bee" | null {
  if (optimizer === "bee-colony") return "bee";
  if (optimizer === "nelder-mead") return null;
  return "bat";
}

export interface AgentDrawOptions {
  /** Velocity vectors are informative but busy; the caller decides. */
  readonly showVelocity?: boolean;
  /** Ring the part of the picture the narrator is currently talking about. */
  readonly highlight?: boolean;
  /** The function's known minima, marked as ground truth. */
  readonly optima?: readonly { readonly x: number; readonly y: number }[];
}

/**
 * Marks the known optima — ground truth, so ink rather than a series colour.
 *
 * Under the bee colony it is a hive, which is the one place the app lets an annotation change
 * shape with the algorithm. The tension is real: the optimum is the same fact whichever search
 * is running, and drawing it differently could imply otherwise. It earns its place because the
 * hive reads instantly as *the place the colony is trying to get to*, and it is only ever a
 * change of shape — never of what is being marked, and never of colour.
 */
export function drawOptima(
  ctx: CanvasRenderingContext2D,
  optima: readonly { readonly x: number; readonly y: number }[],
  viewport: Viewport,
  style: "ring" | "hive",
): void {
  for (const optimum of optima) {
    const x = viewport.toScreenX(optimum.x);
    const y = viewport.toScreenY(optimum.y);

    if (style === "hive") {
      drawHive(ctx, x, y, HIVE_WIDTH);
      continue;
    }

    // Dark halo first, so a white ring still reads on the bright floor of a basin.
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

/** Which part of the picture a phase is about. */
export type PhaseFocus = "swarm" | "simplex" | "best" | "none";

export function focusForPhase(phaseId: string): PhaseFocus {
  if (phaseId.startsWith("nm-")) {
    return "simplex";
  }
  if (phaseId.startsWith("bat-") || phaseId.startsWith("bee-")) {
    return "swarm";
  }
  if (phaseId.startsWith("hybrid-")) {
    // The hybrid's own phases are all about the bat being refined; its swarm and simplex phases
    // arrive here already wearing the "bat-" and "nm-" prefixes of whichever produced them.
    return phaseId === "hybrid-init" ? "swarm" : "best";
  }
  return "none";
}

/**
 * A ring around whatever the narrator is describing.
 *
 * Redundant on purpose. The panel already says in words which part of the run this is, and the
 * design system's rule is that colour never carries meaning alone — so this is the second
 * channel, not the only one.
 */
function drawHighlight(
  ctx: CanvasRenderingContext2D,
  points: readonly { x: number; y: number }[],
  viewport: Viewport,
  accent: string,
): void {
  if (points.length === 0) {
    return;
  }

  let cx = 0;
  let cy = 0;
  for (const point of points) {
    cx += viewport.toScreenX(point.x);
    cy += viewport.toScreenY(point.y);
  }
  cx /= points.length;
  cy /= points.length;

  let radius = 0;
  for (const point of points) {
    radius = Math.max(
      radius,
      Math.hypot(viewport.toScreenX(point.x) - cx, viewport.toScreenY(point.y) - cy),
    );
  }
  // A collapsed swarm has no radius of its own, and a ring of zero pixels highlights nothing.
  radius = Math.max(radius + 14, 20);

  // Neither does a ring around the whole map. The bat swarm collapses within a few dozen
  // iterations so its ring stays useful, but a bee colony is scattered across the domain by
  // design and would be circled edge to edge for the whole run — which points at everything,
  // which is the same as pointing at nothing.
  if (radius > viewport.size * 0.42) {
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.lineWidth = 3;
  ctx.strokeStyle = CANVAS_COLORS.markOutline;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.75;
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.restore();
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
  if (options.highlight ?? true) {
    const focus = focusForPhase(state.phase.id);
    const points =
      focus === "simplex"
        ? (state.simplex ?? [])
        : focus === "swarm"
          ? state.agents
          : focus === "best"
            ? [state.best]
            : [];
    drawHighlight(ctx, points, viewport, accentFor(state.optimizer));
  }

  if (options.showVelocity ?? true) {
    drawVelocities(ctx, state, viewport);
  }

  const creature = glyphFor(state.optimizer);

  // Ground truth goes under the agents, so a bee crossing the hive is in front of it.
  if (options.optima) {
    drawOptima(ctx, options.optima, viewport, creature === "bee" ? "hive" : "ring");
  }

  for (const agent of state.agents) {
    const x = viewport.toScreenX(agent.x);
    const y = viewport.toScreenY(agent.y);
    const heading = headingOf(agent.vx, agent.vy);

    if (creature === "bee") {
      // A source running out of patience fades as its trial count climbs, so the moment a scout
      // abandons it reads as the end of something rather than a teleport out of nowhere.
      ctx.save();
      ctx.globalAlpha = 1 - 0.55 * (agent.exhaustion ?? 0);
      ctx.translate(x, y);
      if (heading !== null) {
        ctx.rotate(heading);
      }
      drawBee(ctx, BEE_WIDTH);
      ctx.restore();
    } else {
      drawBat(ctx, x, y, BAT_WIDTH, heading, CANVAS_COLORS.bats);
    }
  }

  if (state.simplex) {
    drawSimplex(ctx, state.simplex, viewport);
  }

  // The best-so-far is the same entity emphasised, so it keeps its colour and gains size and a
  // ring. A new hue here would claim it is a different kind of thing.
  const accent = accentFor(state.optimizer);
  const bestX = viewport.toScreenX(state.best.x);
  const bestY = viewport.toScreenY(state.best.y);

  // Under an optimizer with a population, the leader is one of them — a circle there would say
  // the best solution is a different kind of object from the thing that found it.
  const leader = state.agents.length > 0 ? findLeader(state) : null;
  let ringRadius = BEST_RADIUS;

  if (leader && creature === "bee") {
    ctx.save();
    ctx.translate(bestX, bestY);
    const heading = headingOf(leader.vx, leader.vy);
    if (heading !== null) {
      ctx.rotate(heading);
    }
    drawBee(ctx, BEST_BEE_WIDTH);
    ctx.restore();
    ringRadius = BEST_BEE_WIDTH / 2;
  } else if (leader) {
    drawBat(ctx, bestX, bestY, BEST_BAT_WIDTH, headingOf(leader.vx, leader.vy), accent);
    ringRadius = BEST_BAT_WIDTH / 2;
  } else {
    outlinedCircle(ctx, bestX, bestY, BEST_RADIUS, accent);
  }

  ctx.beginPath();
  ctx.arc(bestX, bestY, ringRadius + 4, 0, TAU);
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.stroke();
}

/** The agent standing where the best-so-far is, so the marker can borrow its heading. */
function findLeader(state: OptimizerState): { vx: number; vy: number } | null {
  for (const agent of state.agents) {
    if (agent.x === state.best.x && agent.y === state.best.y) {
      return agent;
    }
  }
  return null;
}
