import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Server actions against a real Postgres. Needs DATABASE_URL (plain Postgres, schema pushed)
// and DATABASE_ADAPTER=pg. Tests share one database, so files run one at a time.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.int.test.ts"],
    setupFiles: ["test/integration-setup.ts"],
    fileParallelism: false,
  },
});
