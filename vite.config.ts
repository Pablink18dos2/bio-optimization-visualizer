// `vitest/config` rather than `vite` so the `test` key is typed.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // src/core is pure by design, so the suite needs no DOM.
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
