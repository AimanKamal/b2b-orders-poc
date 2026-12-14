import { test as base } from "@playwright/test";
import { resetDatabase } from "../../playwright/database";

export { expect, type Page } from "@playwright/test";

export const test = base.extend<{ database: void }>({
  database: [async ({}, use) => {
    await resetDatabase();
    await use();
  }, { auto: true }],
});
