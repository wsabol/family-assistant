import { redirect } from "react-router";

import type { Route } from "./+types/auth-google-start";
import type { GoogleService } from "../../src/db/d1/oauth-sessions";
import { createGoogleAuthorizationUrl } from "../../src/cloudflare/oauth/google";
import { cloudflareContext } from "../context";
import { getRepositories } from "../lib/db.server";

function serviceFromParam(value: string | undefined): GoogleService {
  if (value === "gmail" || value === "calendar") return value;
  throw new Response("Unknown Google service", { status: 404 });
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const service = serviceFromParam(params.service);
  const env = context.get(cloudflareContext).env;
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
    throw new Response("Google authorization is not configured", { status: 503 });
  }
  const redirectUri = new URL(`/auth/google/${service}/callback`, request.url).toString();
  const { oauthSessions } = getRepositories(context);
  return redirect(await createGoogleAuthorizationUrl({
    service,
    clientId: env.GOOGLE_CLIENT_ID,
    redirectUri,
    sessions: oauthSessions,
  }));
}
