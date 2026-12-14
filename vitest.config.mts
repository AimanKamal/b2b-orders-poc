import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    // Integration files share the dedicated PostgreSQL database.
    fileParallelism: false,
    environment: "node",
    include: ["tests/{unit,integration}/**/*.test.{ts,tsx}"],
  },
});
