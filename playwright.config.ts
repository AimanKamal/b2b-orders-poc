import { randomBytes } from "node:crypto";
import { config } from "dotenv";
import { defineConfig } from "@playwright/test";
import { databaseURL } from "./playwright/database";

const baseURL = "http://localhost:3100";
const root = "build/.playwright";
const sources = ["app", "components", "contracts", "data", "lib", "public", "server", "generated"];

export default defineConfig({
  workers: 1,
  globalSetup: "./playwright/setup.ts",
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    browserName: "chromium",
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    // Separate Next's dev lock, cache and generated types from the owner server.
    command: [
      `mkdir -p ${root}`,
      // Refresh only generated source copies so removed routes cannot survive a rerun.
      `rm -rf ${sources.map((dir) => `${root}/${dir}`).join(" ")}`,
      `cp -R ${sources.join(" ")} tsconfig.json playwright/server/next.config.ts ${root}/`,
      `npm run dev -- ${root} --hostname localhost --port 3100`,
    ].join(" && "),
    env: {
      DEMO_ACCOUNTS: process.env.DEMO_ACCOUNTS ?? config({
        path: ".env", processEnv: {}, quiet: true,
      }).parsed?.DEMO_ACCOUNTS ?? "",
      DATABASE_URL: databaseURL,
      APP_ORIGIN: baseURL,
      SESSION_SECRET: randomBytes(32).toString("hex"),
    },
    url: baseURL,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
