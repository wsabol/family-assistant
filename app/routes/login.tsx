import { useEffect, useState } from "react";
import { Link } from "react-router";

import type { Route } from "./+types/login";
import { cloudflareContext } from "../context";

export function meta() {
  return [{ title: "Sign in · Chaos Coordinator" }];
}

export function loader({ context, request }: Route.LoaderArgs) {
  const env = context.get(cloudflareContext).env;
  const next = new URL(request.url).searchParams.get("next") ?? "/";
  return {
    config: { apiKey: env.FIREBASE_API_KEY, authDomain: env.FIREBASE_AUTH_DOMAIN, projectId: env.FIREBASE_PROJECT_ID },
    next: next.startsWith("/") && !next.startsWith("//") && !/[\\\r\n]/.test(next) &&
      !next.startsWith("/login") && !next.startsWith("/auth/session") ? next : "/",
  };
}

export default function Login({ loaderData }: Route.ComponentProps) {
  const { config, next } = loaderData;
  const ready = Boolean(config.apiKey && config.authDomain && config.projectId);
  const [busy, setBusy] = useState(ready);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void import("../lib/firebase.client").then(async ({ resumeParentSession }) => {
      if (await resumeParentSession(config) && active) window.location.replace(next);
    }).catch(() => {
      if (active) setError("Please sign in with your family's Google account.");
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [config, next, ready]);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      const { signInParent } = await import("../lib/firebase.client");
      await signInParent(config);
      window.location.replace(next);
    } catch {
      setError("We couldn't complete sign-in. Please try again with your family's Google account.");
      setBusy(false);
    }
  }

  return <main className="page">
    <header className="page-header"><div><p className="eyebrow">Chaos Coordinator</p><h1>A little less to remember.</h1><p className="page-intro">Sign in to your family workspace.</p></div></header>
    <section className="panel settings-panel">
      {error && <p role="alert" className="notice error">{error}</p>}
      {ready
        ? <button className="button primary" disabled={busy} onClick={signIn}>{busy ? "Signing in…" : "Sign in with Google"}</button>
        : <p>Sign-in is being set up. Please check back soon.</p>}
      <p className="page-intro">You'll connect Gmail and Calendar separately when you're ready.</p>
    </section>
    <p><Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link></p>
  </main>;
}
