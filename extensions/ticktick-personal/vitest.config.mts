import { defineConfig } from "vitest/config";

// Pin the timezone so date tests are deterministic on any machine.
process.env.TZ = "America/New_York";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
