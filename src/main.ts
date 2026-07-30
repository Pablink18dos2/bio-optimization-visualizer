/**
 * Entry point. Wires core, render and ui together.
 *
 * Right now there is nothing to wire: task 1 only proves the toolchain. Task 5 replaces this
 * placeholder with the landscape, the swarm and the transport controls.
 */

import { SPHERE_BOUND, sphere } from "./core/functions";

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
  "Scaffold only. The Bat Algorithm, Nelder-Mead and the memetic hybrid arrive in tasks 4 to 7; " +
  "the landscape and the transport controls in tasks 3 and 5.";

const proof = document.createElement("p");
proof.className = "tabular";
proof.textContent =
  `Toolchain check — sphere(0, 0) = ${sphere(0, 0)}, ` +
  `sphere(${SPHERE_BOUND}, ${SPHERE_BOUND}) = ${sphere(SPHERE_BOUND, SPHERE_BOUND).toFixed(4)}`;

section.append(heading, status, proof);
app.append(section);
