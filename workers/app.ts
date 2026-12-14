import { createRequestHandler, RouterContextProvider } from "react-router";

import { cloudflareContext } from "../app/context";
import { withFamilyAccess } from "../src/cloudflare/auth";
import { handleParentSquare } from "./parentsquare";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request, env, ctx) {
    const ingestion = await handleParentSquare(request, env);
    if (ingestion) return ingestion;
    return withFamilyAccess(request, env, async (family) => {
      const context = new RouterContextProvider();
      const cf = request.cf;
      const detectedLocation = family && !import.meta.env.DEV && cf?.country === "US" && cf.city && cf.regionCode && cf.timezone
        ? { city: cf.city, state: cf.regionCode, timezone: cf.timezone }
        : undefined;
      context.set(cloudflareContext, { env, ctx, family, detectedLocation });
      return requestHandler(request, context);
    });
  },
} satisfies ExportedHandler<Env>;
