import type { FullConfig } from "@playwright/test";
import { migrate, resetDatabase } from "./database";

export default async function setup(config: FullConfig) {
  if (config.workers !== 1) throw new Error("Playwright requires one database worker");
  await migrate();
  return resetDatabase;
}
