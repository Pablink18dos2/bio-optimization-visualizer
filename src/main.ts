/**
 * Entry point. Wires core, render and ui together.
 *
 * This is a task-3 preview, not the layout: all five landscapes side by side, which is the
 * fastest way to check that the renderer handles every function in the catalogue. Task 5
 * replaces it with one landscape, the swarm and the transport controls.
 */

import { BENCHMARKS } from "./core/functions";
import type { BenchmarkFunction } from "./core/functions";
import { drawColorBar, renderLandscape } from "./render/landscape";

const PREVIEW_SIZE = 300;

const app = document.querySelector<HTMLElement>("#app");

if (!app) {
  throw new Error("#app is missing from index.html");
}

function previewCard(fn: BenchmarkFunction, dpr: number): HTMLElement {
  const layer = renderLandscape(fn, PREVIEW_SIZE, dpr);

  layer.canvas.style.width = `${PREVIEW_SIZE}px`;
  layer.canvas.style.height = `${PREVIEW_SIZE}px`;
  layer.canvas.setAttribute("role", "img");
  layer.canvas.setAttribute(
    "aria-label",
    `${fn.name}: a contour map of the function over its domain, with its global ` +
      `${fn.optima.length > 1 ? "minima" : "minimum"} marked.`,
  );

  const card = document.createElement("figure");
  card.className = "preview-card";

  const title = document.createElement("figcaption");
  title.className = "preview-title";
  title.textContent = fn.name;

  const bar = document.createElement("canvas");
  drawColorBar(bar, layer, PREVIEW_SIZE, dpr);

  const description = document.createElement("p");
  description.className = "preview-description";
  description.textContent = fn.description;

  card.append(title, layer.canvas, bar, description);
  return card;
}

const dpr = window.devicePixelRatio || 1;

const section = document.createElement("section");
section.className = "scaffold";

const heading = document.createElement("h1");
heading.textContent = "Bio-Inspired Optimization Visualizer";

const status = document.createElement("p");
status.textContent =
  "Task 3 preview — the landscape renderer across the whole catalogue. The lightest colour is " +
  "the minimum, the ring marks the known optimum. The Bat Algorithm arrives in task 4.";

const grid = document.createElement("div");
grid.className = "preview-grid";
for (const fn of BENCHMARKS) {
  grid.append(previewCard(fn, dpr));
}

section.append(heading, status, grid);
app.append(section);
