import { redirect } from "react-router";

import type { Route } from "./+types/auth-google-callback";
import { completeGoogleAuthorization } from "../../src/cloudflare/oauth/google";
import { cloudflareContext } from "../context";
import { getRepositories } from "../lib/db.server";

export async function loader({ context, request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) return redirect(`/settings?oauth_error=${encodeURIComponent(error)}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return redirect("/settings?oauth_error=missing_callback_values");

  const env = context.get(cloudflareContext).env;
  const { credentials, oauthSessions } = getRepositories(context);
  try {
    const returnTo = await completeGoogleAuthorization({
      service: "calendar",
      code,
      state,
      env,
      sessions: oauthSessions,
      credentials,
    });
    return redirect(`${returnTo}?connected=calendar`);
  } catch (callbackError) {
    const message = callbackError instanceof Error ? callbackError.message : String(callbackError);
    return redirect(`/settings?oauth_error=${encodeURIComponent(message)}`);
  }
}
