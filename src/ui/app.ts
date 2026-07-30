/**
 * Assembles the three layers into the running app.
 *
 * Task 5 wires one hardcoded function and one hardcoded algorithm. The selectors, the parameter
 * panel and the editable seed arrive in task 8; the convergence chart in task 9; the narrator
 * panel and the run summary in task 10. What exists here is the vertical slice: press play and
 * watch a bat swarm work.
 *
 * The page never auto-plays — it loads paused at iteration 0 — which is also what satisfies
 * `prefers-reduced-motion`: the animation is the content, so it is put under the user's finger
 * rather than removed.
 */

import { RASTRIGIN } from "../core/functions";
import { createObjective } from "../core/objective";
import { createRng } from "../core/rng";
import type { Optimizer, OptimizerId } from "../core/types";
import { drawAgents } from "../render/agents";
import { drawColorBar, renderLandscape } from "../render/landscape";
import { ALGORITHMS, getAlgorithm } from "./algorithms";
import { button, panel, readout, select, slider } from "./controls";
import { createRefinementInset } from "./inset";
import { createAnimationLoop } from "./loop";

/** Task 8 turns these two into real controls, alongside the parameter panel. */
const FUNCTION = RASTRIGIN;
const SEED = 1337;

const CANVAS_SIZE = 600;
const INSET_SIZE = 280;
const DEFAULT_RATE = 8;

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("This browser did not give us a 2D canvas context");
  }
  return ctx;
}

function formatValue(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  return Math.abs(value) < 0.001 ? value.toExponential(3) : value.toFixed(6);
}

export function mountApp(root: HTMLElement): void {
  const dpr = window.devicePixelRatio || 1;

  // The landscape depends only on the function, so it is painted once and blitted every frame.
  const layer = renderLandscape(FUNCTION, CANVAS_SIZE, dpr);

  const canvas = document.createElement("canvas");
  canvas.className = "stage__canvas";
  canvas.width = Math.round(CANVAS_SIZE * dpr);
  canvas.height = Math.round(CANVAS_SIZE * dpr);
  canvas.style.width = `${CANVAS_SIZE}px`;
  canvas.style.height = `${CANVAS_SIZE}px`;
  canvas.setAttribute("role", "img");
  const ctx = context2d(canvas);

  const colorBar = document.createElement("canvas");
  colorBar.className = "stage__colorbar";
  drawColorBar(colorBar, layer, CANVAS_SIZE, dpr);

  let algorithm = getAlgorithm("bat");

  const startRun = (): Optimizer =>
    algorithm.create(createObjective(FUNCTION), createRng(SEED));

  let optimizer = startRun();

  const iterationOut = readout("Iteration");
  const evaluationsOut = readout("Evaluations");
  const bestOut = readout("Best value");
  const gapOut = readout("Gap to optimum");

  const phaseLabel = document.createElement("p");
  phaseLabel.className = "phase__label";
  const phaseDetail = document.createElement("p");
  phaseDetail.className = "phase__detail";

  const status = document.createElement("p");
  status.className = "status";

  const inset = createRefinementInset(INSET_SIZE, dpr);

  function paint(): void {
    // The landscape is already at device resolution: blit it 1:1, then draw the agents in CSS
    // units so the mark sizes from the design system mean pixels.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAgents(ctx, optimizer.state, layer.viewport);

    inset.update(optimizer.state, FUNCTION, layer.scale);
  }

  const TERMINATION_MESSAGE: Record<string, string> = {
    tolerance: "Converged — the best value reached the tolerance.",
    "max-iterations": "Finished — the iteration budget ran out.",
    "simplex-collapsed":
      "Stopped — the simplex squeezed itself onto a point and can no longer move.",
  };

  function sync(): void {
    const state = optimizer.state;

    iterationOut.set(`${state.iteration} / ${algorithm.maxIterations}`);
    evaluationsOut.set(String(state.evaluations));
    bestOut.set(formatValue(state.best.value));
    gapOut.set(formatValue(state.best.value - FUNCTION.optimalValue));

    phaseLabel.textContent = state.phase.label;
    phaseDetail.textContent = state.phase.detail;

    canvas.setAttribute(
      "aria-label",
      `${FUNCTION.name} contour map under ${algorithm.name}. Iteration ${state.iteration}, ` +
        `best value ${formatValue(state.best.value)}.`,
    );

    status.textContent = state.reason ? (TERMINATION_MESSAGE[state.reason] ?? "Finished.") : "";

    playButton.disabled = state.done;
    stepButton.disabled = state.done;
  }

  function draw(): void {
    paint();
    sync();
  }

  const loop = createAnimationLoop({
    // The single place `step()` is called. Play and Step share it by construction.
    advance: () => !optimizer.step().done,
    draw,
    iterationsPerSecond: DEFAULT_RATE,
    onPlayingChange: (playing) => {
      playButton.textContent = playing ? "Pause" : "Play";
    },
  });

  const playButton = button("Play", "primary", () => {
    if (loop.playing) {
      loop.pause();
    } else {
      loop.play();
    }
  });

  const stepButton = button("Step", "secondary", () => {
    loop.pause();
    loop.stepOnce();
  });

  const resetButton = button("Reset", "secondary", () => {
    loop.pause();
    // Same seed, so this replays the identical run rather than a new one.
    optimizer = startRun();
    draw();
  });

  const transport = document.createElement("div");
  transport.className = "transport";
  transport.append(playButton, stepButton, resetButton);

  const algorithmField = select<OptimizerId>({
    label: "Algorithm",
    value: algorithm.id,
    options: ALGORITHMS.map((entry) => ({ value: entry.id, label: entry.name })),
    onChange: (id) => {
      loop.pause();
      algorithm = getAlgorithm(id);
      optimizer = startRun();
      subtitle.textContent = algorithm.summary;
      draw();
    },
  });

  const speed = slider({
    label: "Speed",
    min: 1,
    max: 60,
    step: 1,
    value: DEFAULT_RATE,
    format: (value) => `${value}/s`,
    description: "Iterations per second while playing. Stepping ignores it.",
    onInput: (value) => loop.setIterationsPerSecond(value),
  });

  const controls = panel("Run");
  const readouts = document.createElement("div");
  readouts.className = "readouts";
  readouts.append(iterationOut.root, evaluationsOut.root, bestOut.root, gapOut.root);

  const phase = document.createElement("div");
  phase.className = "phase";
  phase.append(phaseLabel, phaseDetail);

  controls.body.append(algorithmField, transport, speed, readouts, status, phase);

  const heading = document.createElement("h1");
  heading.className = "masthead__title";
  heading.textContent = `${FUNCTION.name} — seed ${SEED}`;

  const subtitle = document.createElement("p");
  subtitle.className = "masthead__subtitle";
  subtitle.textContent = algorithm.summary;

  const masthead = document.createElement("header");
  masthead.className = "masthead";
  masthead.append(heading, subtitle);

  const stage = document.createElement("div");
  stage.className = "stage";
  stage.append(canvas, colorBar);

  const sidebar = document.createElement("div");
  sidebar.className = "sidebar";
  sidebar.append(controls.root, inset.root);

  const layout = document.createElement("div");
  layout.className = "layout";
  layout.append(stage, sidebar);

  root.append(masthead, layout);

  draw();
}
