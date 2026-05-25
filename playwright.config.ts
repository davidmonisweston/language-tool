import { defineConfig, devices } from "@playwright/test";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";
const AUTH_FILE = ".playwright/auth.json";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",

  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      use: { baseURL: BASE_URL },
    },
    {
      name: "e2e",
      testIgnore: /mobile\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        baseURL: BASE_URL,
        storageState: AUTH_FILE,
      },
      dependencies: ["setup"],
    },
    {
      name: "mobile-iphone",
      testMatch: /mobile\.spec\.ts/,
      use: {
        ...devices["iPhone 14"],
        baseURL: BASE_URL,
        storageState: AUTH_FILE,
      },
      dependencies: ["setup"],
    },
    {
      name: "mobile-android",
      testMatch: /mobile\.spec\.ts/,
      use: {
        ...devices["Pixel 7"],
        baseURL: BASE_URL,
        storageState: AUTH_FILE,
      },
      dependencies: ["setup"],
    },
  ],
});
