import { Form, Link, redirect } from "react-router";

import type { Route } from "./+types/settings";
import { LocationField } from "../components/location-field";
import { GoogleTokenManager } from "../../src/cloudflare/oauth/google";
import { resolveHomeLocation } from "../../src/db/d1/settings";
import { cloudflareContext } from "../context";
import { getRepositories } from "../lib/db.server";

export function meta() {
  return [{ title: "Settings · Chaos Coordinator" }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const { env, family } = context.get(cloudflareContext);
  const { credentials, settings } = getRepositories(context);
  const [{ location, name }, calendar] = await Promise.all([
    settings.getProfile(),
    credentials.get("calendar"),
  ]);
  return {
    location,
    name: name ?? { fullName: family?.name ?? "", nickname: "" },
    calendarConnected: Boolean(calendar),
    notice: new URL(request.url).searchParams.get("updated"),
    connected: new URL(request.url).searchParams.get("connected") === "calendar",
    oauthError: new URL(request.url).searchParams.get("oauth_error"),
    oauthReady: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.TOKEN_ENCRYPTION_KEY),
  };
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function action({ context, request }: Route.ActionArgs) {
  const formData = await request.formData();
  const intent = field(formData, "intent");
  const { credentials, settings } = getRepositories(context);
  try {
    if (intent === "disconnect-calendar") {
      const env = context.get(cloudflareContext).env;
      await new GoogleTokenManager(env, credentials).disconnect("calendar");
    } else if (intent === "save-profile") {
      const fullName = field(formData, "fullName");
      const nickname = field(formData, "nickname");
      if (fullName.length > 100 || nickname.length > 50) return { error: "Use up to 100 characters for your name and 50 for your nickname." };
      const place = field(formData, "place");
      const [city, state, extra] = place.split(",");
      const location = resolveHomeLocation(city, state ?? "");
      if (place && (!location || extra !== undefined)) return { error: "Enter a US city and state with a single time zone, like Portland, OR." };
      await settings.saveProfile({ fullName, nickname }, location ?? undefined);
    } else {
      throw new Error("Unknown settings action");
    }
    return redirect(`/settings?updated=${intent}`);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export default function Settings({ loaderData, actionData }: Route.ComponentProps) {
  const { location } = loaderData;
  return (
    <main className="page settings-page">
      <header className="page-header">
        <div><p className="eyebrow">Workspace controls</p><h1>Settings</h1><p className="page-intro">Manage your profile and Google Calendar connection.</p></div>
      </header>
      {!actionData?.error && loaderData.notice === "save-profile" && <div className="notice success" role="status">Profile saved.</div>}
      {loaderData.notice === "disconnect-calendar" && <div className="notice success" role="status">Calendar disconnected.</div>}
      {loaderData.connected && <div className="notice success">Google Calendar connected.</div>}
      {loaderData.oauthError && <div className="notice error">Google authorization failed: {loaderData.oauthError}</div>}
      {actionData?.error && <div className="notice error" role="alert">{actionData.error}</div>}

      <section className="settings-section">
        <div className="section-copy">
          <h2>Name and Location</h2>
          <p>Your nickname appears on your account. Your home city sets the time zone for school dates, even when you travel.</p>
        </div>
        <Form method="post" className="panel settings-panel">
          <div className="form-grid">
            <label>Full name<input name="fullName" autoComplete="name" defaultValue={loaderData.name.fullName} maxLength={100} /></label>
            <label>Nickname (optional)<input name="nickname" autoComplete="nickname" defaultValue={loaderData.name.nickname} maxLength={50} /></label>
            <LocationField key={`${location.city},${location.state},${location.saved}`} location={location} />
          </div>
          <div className="form-actions"><button className="button primary" name="intent" value="save-profile">Save profile</button></div>
        </Form>
      </section>

      <section className="settings-section">
        <div className="section-copy"><h2>Connections</h2><p>Connect a calendar you own to receive approved school events.</p></div>
        <div className="connection-grid">
          <CalendarConnection connected={loaderData.calendarConnected} oauthReady={loaderData.oauthReady} />
        </div>
      </section>
    </main>
  );
}

function CalendarConnection({ connected, oauthReady }: { connected: boolean; oauthReady: boolean }) {
  return (
    <article className="panel connection-card">
      <div><span className="connection-logo calendar">G</span><div><h3>Google Calendar</h3><p>Creates approved events on calendars you own.</p></div></div>
      <div className="connection-actions">
        <span className={`status-badge ${connected ? "resolved" : "neutral"}`}>{connected ? "Connected" : "Not connected"}</span>
        {connected ? (
          <Form method="post"><button className="text-action danger-text" name="intent" value="disconnect-calendar">Disconnect</button></Form>
        ) : oauthReady ? (
          <Link className="button secondary" to="/auth/google/calendar/start">Connect</Link>
        ) : <small>Calendar authorization is unavailable.</small>}
      </div>
    </article>
  );
}
