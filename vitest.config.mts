import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Database tests need the local Supabase running: npm run test:db
    exclude: ["tests/db/**", "**/node_modules/**"],
    // "server-only" throws outside a React Server environment; stub it in tests.
    alias: { "server-only": new URL("./tests/stubs/server-only.ts", import.meta.url).pathname },
    restoreMocks: true,
  },
});
