import { defineConfig, devices } from "@playwright/test";

const DEFAULT_PREVIEW_PORT = 4173;
// Parallel worktrees on one machine each pick their own port via E2E_PORT.
const PREVIEW_PORT = Number(process.env["E2E_PORT"] ?? DEFAULT_PREVIEW_PORT);
const BASE_URL = `http://localhost:${PREVIEW_PORT}`;
const SERVER_START_TIMEOUT_MS = 120_000;
const VIEWPORT = { width: 1366, height: 768 };

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: BASE_URL, viewport: VIEWPORT, trace: "off", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: VIEWPORT } }],
  webServer: {
    // Build first so the tests always drive the code in the working tree.
    command: `pnpm --filter @saarthi/desktop build && pnpm --filter @saarthi/desktop preview --port ${PREVIEW_PORT} --strictPort`,
    cwd: "..",
    url: BASE_URL,
    reuseExistingServer: !process.env["CI"],
    timeout: SERVER_START_TIMEOUT_MS,
  },
});
