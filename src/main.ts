/** Entry point. Everything it does is find the mount point and hand off to the app. */

import { mountApp } from "./ui/app";

const root = document.querySelector<HTMLElement>("#app");

if (!root) {
  throw new Error("#app is missing from index.html");
}

mountApp(root);
