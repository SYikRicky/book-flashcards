import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const tmp = join(__dirname, "e2e", ".tmp");
const port = 3100;
// One database file per run, chosen here in the runner (workers inherit it): the web server starts before
// globalSetup, so setup must never delete a file the server already has open.
process.env.E2E_DB ??= join(tmp, `flashcards-${Date.now()}.sqlite`);

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  globalSetup: "./e2e/global-setup.ts",
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${port}`, screenshot: "only-on-failure" },
  webServer: {
    command: `pnpm build && pnpm start -p ${port}`,
    url: `http://127.0.0.1:${port}`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      FLASHCARDS_DB: process.env.E2E_DB,
      EXTRACTED_DIR: join(tmp, "extracted"),
      GENERATOR: "fake",
    },
  },
});
