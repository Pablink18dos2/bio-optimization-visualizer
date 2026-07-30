/**
 * Entry point. Wires core, render and ui together.
 *
 * There is still nothing to wire: task 3 brings the landscape renderer and task 5 replaces this
 * placeholder with the real layout, the swarm and the transport controls. For now it lists the
 * catalogue, which is enough to prove the core module reaches the browser.
 */

import { BENCHMARKS } from "./core/functions";
import { createRng } from "./core/rng";

const app = document.querySelector<HTMLElement>("#app");

if (!app) {
  throw new Error("#app is missing from index.html");
}

const section = document.createElement("section");
section.className = "scaffold";

const heading = document.createElement("h1");
heading.textContent = "Bio-Inspired Optimization Visualizer";

const status = document.createElement("p");
status.textContent =
  "Scaffold. The landscape arrives in task 3, the Bat Algorithm in task 4, and the transport " +
  "controls in task 5.";

const catalogue = document.createElement("ul");
for (const fn of BENCHMARKS) {
  const item = document.createElement("li");
  const name = document.createElement("strong");
  name.textContent = fn.name;
  item.append(name, document.createTextNode(` — ${fn.description}`));
  catalogue.append(item);
}

const seedCheck = document.createElement("p");
seedCheck.className = "tabular";
const rng = createRng(42);
seedCheck.textContent = `Seed 42 always starts: ${[rng.next(), rng.next(), rng.next()]
  .map((value) => value.toFixed(6))
  .join(", ")}`;

section.append(heading, status, catalogue, seedCheck);
app.append(section);
