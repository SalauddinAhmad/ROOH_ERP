import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // PGlite migrations take several seconds per file; full parallel runs on a 4-core machine exceed the 10 s default.
    hookTimeout: 60_000,
  },
});
