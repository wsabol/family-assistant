import { defineConfig } from "vitest/config";
import { cityZoneDefines } from "./config/city-zones.ts";

export default defineConfig({
  define: cityZoneDefines,
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
