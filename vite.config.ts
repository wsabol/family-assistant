import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
import { cityZoneDefines } from "./config/city-zones.ts";

export default defineConfig({
  define: cityZoneDefines,
  resolve: { tsconfigPaths: true },
  server: { port: 5180, strictPort: true },
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    reactRouter(),
  ],
});
