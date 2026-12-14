import { Link } from "react-router";

import type { Route } from "./+types/more";
import { AccountSession } from "../components/account-session";
import { cloudflareContext } from "../context";
import { getRepositories } from "../lib/db.server";
import { formatSchoolDate } from "../lib/school-format";

export function meta() {
  return [{ title: "More · Chaos Coordinator" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { env, family } = context.get(cloudflareContext);
  const { credentials, parentSquare, settings } = getRepositories(context);
  const [calendar, sync, { location, name }] = await Promise.all([credentials.get("calendar"), parentSquare.getSyncSummary(), settings.getProfile()]);
  return {
    displayName: name?.nickname || name?.fullName || "Parent account",
    calendarConnected: Boolean(calendar),
    sync,
    timeZone: location.timezone,
    subject: family!.subject,
    firebaseConfig: { apiKey: env.FIREBASE_API_KEY, authDomain: env.FIREBASE_AUTH_DOMAIN, projectId: env.FIREBASE_PROJECT_ID },
  };
}

export default function More({ loaderData }: Route.ComponentProps) {
  const syncDate = loaderData.sync.lastSuccessAt
    ? formatSchoolDate(loaderData.sync.lastSuccessAt, loaderData.timeZone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "No successful import";
  return <main className="page school-page more-page">
    <header className="page-header compact-page-header"><div><p className="eyebrow">Family workspace</p><h1>More</h1><p className="page-intro">Presentation settings, imported school context, connections, and account controls.</p></div></header>
    <div className="more-list panel">
      <MoreLink to="/settings/children" title="Children" detail="Names, short labels, and colors" />
      <MoreLink to="/settings/schools" title="Schools & groups" detail="Read-only ParentSquare assignments" />
      <MoreLink to="/sync" title="Import status" detail={`${syncDate} · ${loaderData.sync.state.replaceAll("_", " ")}`} />
      <MoreLink to="/settings" title="Name, location & calendar" detail={`${loaderData.timeZone} · Google Calendar ${loaderData.calendarConnected ? "connected" : "not connected"}`} />
    </div>
    <section className="more-section panel">
      <div><p className="eyebrow">Account</p><h2>{loaderData.displayName}</h2><p>Signed in to this family’s private workspace.</p></div>
      <AccountSession config={loaderData.firebaseConfig} subject={loaderData.subject} />
    </section>
    <nav className="more-legal" aria-label="About and legal"><Link to="/about">About</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></nav>
  </main>;
}

function MoreLink({ to, title, detail }: { to: string; title: string; detail: string }) {
  return <Link className="more-link" to={to}><span><strong>{title}</strong><small>{detail}</small></span><span aria-hidden="true">→</span></Link>;
}
