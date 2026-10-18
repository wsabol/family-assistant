import { redirect } from "react-router";

import type { Route } from "./+types/auth-google-callback";
import type { GoogleService } from "../../src/db/d1/oauth-sessions";
import { completeGoogleAuthorization } from "../../src/cloudflare/oauth/google";
import { cloudflareContext } from "../context";
import { getRepositories } from "../lib/db.server";

function serviceFromParam(value: string | undefined): GoogleService {
  if (value === "gmail" || value === "calendar") return value;
  throw new Response("Unknown Google service", { status: 404 });
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const service = serviceFromParam(params.service);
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
      service,
      code,
      state,
      env,
      sessions: oauthSessions,
      credentials,
    });
    return redirect(`${returnTo}?connected=${service}`);
  } catch (callbackError) {
    const message = callbackError instanceof Error ? callbackError.message : String(callbackError);
    return redirect(`/settings?oauth_error=${encodeURIComponent(message)}`);
  }
}
