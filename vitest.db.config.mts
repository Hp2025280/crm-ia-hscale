import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Database tests (RLS, constraints) against the LOCAL Supabase. Requires `npm run db:start`.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
