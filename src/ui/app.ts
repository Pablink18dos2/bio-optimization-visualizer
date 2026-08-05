/**
 * Assembles the three layers into the running app.
 *
 * The page never auto-plays — it loads paused at iteration 0 — which is also what satisfies
 * `prefers-reduced-motion`: the animation is the content, so it is put under the user's finger
 * rather than removed.
 *
 * Every control that changes what is being computed resets the run to iteration 0. A run whose
 * first half used one population size and whose second half used another would be a picture of
 * nothing.
 */

import { BENCHMARKS, getBenchmark } from "../core/functions";
import type { BenchmarkFunction, BenchmarkId } from "../core/functions";
import { createObjective } from "../core/objective";
import { createRng } from "../core/rng";
import type { Optimizer, OptimizerId } from "../core/types";
import { accentFor, drawAgents } from "../render/agents";
import { drawConvergenceChart } from "../render/chart";
import type { ConvergencePoint } from "../render/chart";
import { drawColorBar, renderLandscape } from "../render/landscape";
import type { LandscapeLayer } from "../render/landscape";
import { CANVAS_COLORS } from "../render/palette";
import { createAlgorithms } from "./algorithms";
import type { AlgorithmController } from "./algorithms";
import { button, checkbox, numberField, panel, readout, select, slider } from "./controls";
import { createRefinementInset } from "./inset";
import { createAnimationLoop } from "./loop";

const CANVAS_SIZE = 600;
const INSET_SIZE = 280;
const CHART_HEIGHT = 190;
const DEFAULT_RATE = 8;
const DEFAULT_SEED = 1337;

const TERMINATION_MESSAGE: Record<string, string> = {
  tolerance: "Converged — the best value reached the tolerance.",
  "max-iterations": "Finished — the iteration budget ran out.",
  "simplex-collapsed": "Stopped — the simplex squeezed onto a point and can no longer move.",
};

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
  const algorithms = createAlgorithms();

  const firstAlgorithm = algorithms[0];
  if (!firstAlgorithm) {
    throw new Error("The algorithm registry is empty");
  }

  let benchmark: BenchmarkFunction = getBenchmark("rastrigin");
  let algorithm: AlgorithmController = firstAlgorithm;
  let seed = DEFAULT_SEED;

  // The landscape depends only on the function, so it is repainted only when that changes.
  let layer: LandscapeLayer = renderLandscape(benchmark, CANVAS_SIZE, dpr);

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

  const inset = createRefinementInset(INSET_SIZE, dpr);

  let optimizer: Optimizer = algorithm.create(createObjective(benchmark), createRng(seed));

  // The optimizers do not keep history — they are step generators — so the chart's memory lives
  // here and is thrown away whenever the run restarts.
  let history: ConvergencePoint[] = [];
  let refinementMarks: number[] = [];
  let logScale = true;

  const chartCanvas = document.createElement("canvas");
  chartCanvas.className = "chart__canvas";
  chartCanvas.setAttribute("role", "img");

  function recordPoint(): void {
    const state = optimizer.state;
    history.push({ x: state.evaluations, y: state.best.value });
    // A refinement handing something back is worth a tick on the line, not a second series.
    if (state.phase.id === "hybrid-adopted") {
      refinementMarks.push(state.evaluations);
    }
  }

  function drawChart(): void {
    const state = optimizer.state;
    drawConvergenceChart(chartCanvas, {
      points: history,
      color: accentFor(state.optimizer),
      marks: refinementMarks,
      markColor: CANVAS_COLORS.simplex,
      optimalValue: benchmark.optimalValue,
      logScale,
      width: CANVAS_SIZE,
      height: CHART_HEIGHT,
      dpr,
    });

    chartCanvas.setAttribute(
      "aria-label",
      `Convergence of ${algorithm.name} on ${benchmark.name}: gap to the optimum against ` +
        `evaluations spent, currently ${formatValue(state.best.value - benchmark.optimalValue)} ` +
        `after ${state.evaluations} evaluations.`,
    );
  }

  const iterationOut = readout("Step");
  const evaluationsOut = readout("Evaluations");
  const bestOut = readout("Best value");
  const gapOut = readout("Gap to optimum");

  const phaseLabel = document.createElement("p");
  phaseLabel.className = "phase__label";
  const phaseDetail = document.createElement("p");
  phaseDetail.className = "phase__detail";

  const status = document.createElement("p");
  status.className = "status";

  // The end-of-run summary. Hidden until there is a run to summarise, because an empty panel of
  // dashes is worse than no panel.
  const summary = document.createElement("dl");
  summary.className = "summary";
  summary.hidden = true;

  function renderSummary(): void {
    const state = optimizer.state;
    if (!state.done) {
      summary.hidden = true;
      return;
    }

    const rows: Array<[string, string]> = [
      ["Outcome", TERMINATION_MESSAGE[state.reason ?? ""] ?? "Finished."],
      ["Steps", `${state.iteration} of ${algorithm.stepBudget()}`],
      ["Evaluations", String(state.evaluations)],
      ["Best value", formatValue(state.best.value)],
      ["Gap to optimum", formatValue(state.best.value - benchmark.optimalValue)],
      ["Best position", `(${state.best.x.toFixed(5)}, ${state.best.y.toFixed(5)})`],
      [
        "Nearest known optimum",
        (() => {
          let nearest = benchmark.optima[0];
          let distance = Number.POSITIVE_INFINITY;
          for (const candidate of benchmark.optima) {
            const d = Math.hypot(candidate.x - state.best.x, candidate.y - state.best.y);
            if (d < distance) {
              distance = d;
              nearest = candidate;
            }
          }
          return nearest
            ? `(${nearest.x.toFixed(3)}, ${nearest.y.toFixed(3)}) — ${distance.toFixed(5)} away`
            : "—";
        })(),
      ],
    ];

    summary.replaceChildren();
    for (const [term, value] of rows) {
      const dt = document.createElement("dt");
      dt.textContent = term;
      const dd = document.createElement("dd");
      dd.className = "tabular";
      dd.textContent = value;
      summary.append(dt, dd);
    }
    summary.hidden = false;
  }

  // The algorithm's one-liner lives next to the control that chooses it, not in the masthead.
  // The masthead's job is to say what the page is to someone who just arrived.
  const algorithmNote = document.createElement("p");
  algorithmNote.className = "field__description";

  function paint(): void {
    // The landscape is already at device resolution: blit it 1:1, then draw the agents in CSS
    // units so the mark sizes from the design system mean pixels.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAgents(ctx, optimizer.state, layer.viewport, { optima: benchmark.optima });

    inset.update(optimizer.state, benchmark, layer.scale);
  }

  function sync(): void {
    const state = optimizer.state;

    iterationOut.set(`${state.iteration} / ${algorithm.stepBudget()}`);
    evaluationsOut.set(String(state.evaluations));
    bestOut.set(formatValue(state.best.value));
    gapOut.set(formatValue(state.best.value - benchmark.optimalValue));

    phaseLabel.textContent = state.phase.label;
    phaseDetail.textContent = state.phase.detail;
    algorithmNote.textContent = algorithm.summary;

    canvas.setAttribute(
      "aria-label",
      `${benchmark.name} contour map under ${algorithm.name}. Step ${state.iteration}, ` +
        `best value ${formatValue(state.best.value)}.`,
    );

    status.textContent = state.reason ? (TERMINATION_MESSAGE[state.reason] ?? "Finished.") : "";
    playButton.disabled = state.done;
    stepButton.disabled = state.done;

    renderSummary();
  }

  function draw(): void {
    paint();
    drawChart();
    sync();
  }

  /** Back to step 0 with the current function, algorithm, parameters and seed. */
  function restart(): void {
    loop.pause();
    optimizer = algorithm.create(createObjective(benchmark), createRng(seed));
    history = [];
    refinementMarks = [];
    recordPoint();
    draw();
  }

  function repaintLandscape(): void {
    layer = renderLandscape(benchmark, CANVAS_SIZE, dpr);
    drawColorBar(colorBar, layer, CANVAS_SIZE, dpr);
  }

  const loop = createAnimationLoop({
    // The single place `step()` is called. Play and Step share it by construction.
    advance: () => {
      const state = optimizer.step();
      recordPoint();
      return !state.done;
    },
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
    restart();
  });

  const transport = document.createElement("div");
  transport.className = "transport";
  transport.append(playButton, stepButton, resetButton);

  // --- Setup panel --------------------------------------------------------

  const parameterBody = document.createElement("div");
  parameterBody.className = "parameters__list";

  function buildParameters(): void {
    parameterBody.replaceChildren();

    let openGroup: string | undefined;
    for (const spec of algorithm.fields) {
      // A heading whenever the group changes. The hybrid drives two whole algorithms, so its
      // seventeen sliders need telling apart; the other two have one flat list and no headings.
      if (spec.group && spec.group !== openGroup) {
        const heading = document.createElement("h3");
        heading.className = "parameters__group";
        heading.textContent = spec.group;
        parameterBody.append(heading);
      }
      openGroup = spec.group;

      parameterBody.append(
        slider({
          label: spec.label,
          min: spec.min,
          max: spec.max,
          step: spec.step,
          value: spec.read(),
          format: spec.format,
          description: spec.description,
          onInput: (value) => {
            spec.write(value);
            restart();
          },
        }),
      );
    }
  }

  const functionField = select<BenchmarkId>({
    label: "Function",
    value: benchmark.id,
    options: BENCHMARKS.map((entry) => ({ value: entry.id, label: entry.name })),
    onChange: (id) => {
      benchmark = getBenchmark(id);
      repaintLandscape();
      functionNote.textContent = benchmark.description;
      restart();
    },
  });

  const functionNote = document.createElement("p");
  functionNote.className = "field__description";
  functionNote.textContent = benchmark.description;

  // A native <details>: collapsible, keyboard-reachable and screen-reader-correct with no
  // JavaScript, and it remembers nothing between algorithms, which is what we want — a reader
  // who opened it for the bees is probably curious about the bats too.
  const howItWorks = document.createElement("details");
  howItWorks.className = "explainer";
  const howItWorksSummary = document.createElement("summary");
  howItWorksSummary.className = "explainer__summary";
  howItWorks.append(howItWorksSummary);

  function buildExplanation(): void {
    const { explanation } = algorithm;
    howItWorksSummary.textContent = `How ${algorithm.name} works`;
    howItWorks.replaceChildren(howItWorksSummary);

    const premise = document.createElement("p");
    premise.className = "explainer__premise";
    premise.textContent = explanation.premise;

    const steps = document.createElement("ol");
    steps.className = "explainer__steps";
    for (const step of explanation.steps) {
      const item = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = step.title;
      const body = document.createElement("span");
      body.textContent = ` — ${step.body}`;
      item.append(title, body);
      steps.append(item);
    }

    const weakness = document.createElement("p");
    weakness.className = "explainer__weakness";
    const weaknessLabel = document.createElement("strong");
    weaknessLabel.textContent = "Where it falls down. ";
    weakness.append(weaknessLabel, document.createTextNode(explanation.weakness));

    howItWorks.append(premise, steps, weakness);
  }

  const algorithmField = select<OptimizerId>({
    label: "Algorithm",
    value: algorithm.id,
    options: algorithms.map((entry) => ({ value: entry.id, label: entry.name })),
    onChange: (id) => {
      algorithm = algorithms.find((entry) => entry.id === id) ?? algorithm;
      buildParameters();
      buildExplanation();
      restart();
    },
  });

  const newSeedButton = button("New seed", "secondary", () => {
    // Math.random is fine here — picking a seed is a user action, not part of any algorithm.
    seed = Math.floor(Math.random() * 2 ** 31);
    seedInput.set(seed);
    restart();
  });

  const seedInput = numberField({
    label: "Seed",
    value: seed,
    step: 1,
    description: "The same seed replays the identical run. Change it to see a different one.",
    trailing: newSeedButton,
    onCommit: (value) => {
      seed = Math.round(value);
      restart();
    },
  });

  const defaultsButton = button("Restore defaults", "secondary", () => {
    algorithm.restoreDefaults();
    buildParameters();
    restart();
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

  const setup = panel("Setup");
  setup.body.append(
    functionField,
    functionNote,
    algorithmField,
    algorithmNote,
    howItWorks,
    seedInput.root,
  );

  const run = panel("Run");
  const readouts = document.createElement("div");
  readouts.className = "readouts";
  readouts.append(iterationOut.root, evaluationsOut.root, bestOut.root, gapOut.root);

  const phase = document.createElement("div");
  phase.className = "phase";

  const phaseHint = document.createElement("p");
  phaseHint.className = "phase__hint";
  phaseHint.textContent = "The dashed ring on the map marks what this is about.";

  phase.append(phaseLabel, phaseDetail, phaseHint);

  run.body.append(transport, speed, readouts, status, phase, summary);

  const parameters = panel("Parameters");
  parameters.body.append(parameterBody, defaultsButton);

  // --- Page ---------------------------------------------------------------

  const heading = document.createElement("h1");
  heading.className = "masthead__title";
  heading.textContent = "Bio-Inspired Optimization Visualizer";

  const lede = document.createElement("p");
  lede.className = "masthead__lede";
  lede.textContent =
    "A swarm that explores but cannot refine, a colony that abandons dead ends, a simplex that " +
    "refines but cannot explore, and a hybrid of the first and third. Four ways to search, and " +
    "four different ways to fail. On the map, the lightest colour is the lowest value, and the " +
    "marker shows where the true minimum actually is.";

  const masthead = document.createElement("header");
  masthead.className = "masthead";
  masthead.append(heading, lede);

  const chart = panel("Convergence");
  chart.root.classList.add("chart");

  const chartCaption = document.createElement("p");
  chartCaption.className = "chart__caption";
  // The axis names, in HTML rather than painted on the canvas where they would collide with the
  // ticks. One series, so there is no legend either — this sentence is the legend.
  chartCaption.textContent = "Gap to the optimum against evaluations spent.";

  const chartFooter = document.createElement("div");
  chartFooter.className = "chart__footer";
  chartFooter.append(
    chartCaption,
    checkbox("Log scale", logScale, (next) => {
      logScale = next;
      drawChart();
    }),
  );

  chart.body.append(chartCanvas, chartFooter);

  const stage = document.createElement("div");
  stage.className = "stage";
  stage.append(canvas, colorBar, chart.root);

  // Three columns on a wide screen — what you watch, what you drive, and the detail. Two
  // columns fold the last pair together; one column stacks the lot.
  const controlsColumn = document.createElement("div");
  controlsColumn.className = "column column--controls";
  controlsColumn.append(setup.root, run.root);

  const detailColumn = document.createElement("div");
  detailColumn.className = "column column--detail";
  detailColumn.append(inset.root, parameters.root);

  const layout = document.createElement("div");
  layout.className = "layout";
  layout.append(stage, controlsColumn, detailColumn);

  root.append(masthead, layout);

  buildParameters();
  buildExplanation();
  repaintLandscape();
  recordPoint();
  draw();
}
