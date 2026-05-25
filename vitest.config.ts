import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "path";

export default defineConfig(({ mode }) => ({
  test: {
    environment: "node",
    include: [
      "lib/**/*.test.ts",
      "app/**/*.test.ts",
      "scripts/**/*.test.ts",
      "prompts/**/*.test.ts",
      "tests/**/*.test.ts",
    ],
    globals: false,
    // Load all env vars (empty prefix = no filter) so .env.local credentials
    // reach integration tests without needing VITE_ prefix.
    env: loadEnv(mode, process.cwd(), ""),
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
}));
