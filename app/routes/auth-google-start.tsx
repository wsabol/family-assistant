import { redirect } from "react-router";

import type { Route } from "./+types/auth-google-start";
import { createGoogleAuthorizationUrl } from "../../src/cloudflare/oauth/google";
import { cloudflareContext } from "../context";
import { getRepositories } from "../lib/db.server";

export async function loader({ context, request }: Route.LoaderArgs) {
  const env = context.get(cloudflareContext).env;
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
    throw new Response("Google authorization is not configured", { status: 503 });
  }
  const redirectUri = new URL("/auth/google/calendar/callback", request.url).toString();
  const { oauthSessions } = getRepositories(context);
  return redirect(await createGoogleAuthorizationUrl({
    service: "calendar",
    clientId: env.GOOGLE_CLIENT_ID,
    redirectUri,
    sessions: oauthSessions,
  }));
}
