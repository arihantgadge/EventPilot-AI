import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(process.cwd(), "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: { EP_DB_PATH: ":memory:", EP_DEMO_MODE: "1" },
    testTimeout: 20000,
    fileParallelism: false,
  },
});
