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
      context.set(cloudflareContext, { env, ctx, family });
      return requestHandler(request, context);
    });
  },
} satisfies ExportedHandler<Env>;
