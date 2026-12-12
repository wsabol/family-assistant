import type { Route } from "./+types/health";
import { HealthIcon } from "../components/icons";
import { getRepositories } from "../lib/db.server";
import { actionLabel, formatDate } from "../lib/format";

export function meta() {
  return [{ title: "Health · Chaos Coordinator" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { health, settings } = getRepositories(context);
  const [open, recent, config] = await Promise.all([
    health.listOpen(),
    health.listRecent(50),
    settings.getFamilyConfig(),
  ]);
  return { open, recent, timeZone: config?.timezone ?? "UTC" };
}

export default function Health({ loaderData }: Route.ComponentProps) {
  const healthy = loaderData.open.length === 0;
  return (
    <main className="page">
      <header className="page-header">
        <div><p className="eyebrow">System status</p><h1>Health</h1><p className="page-intro">A plain-language view of connection and processing issues.</p></div>
        <span className={`health-summary ${healthy ? "healthy" : "warning"}`}><span className="status-orb" />{healthy ? "All systems clear" : `${loaderData.open.length} open`}</span>
      </header>
      {loaderData.open.length > 0 && (
        <section className="incident-grid">{loaderData.open.map((incident) => (
          <article className="panel incident-card open" key={incident.id}><span className="metric-icon warn"><HealthIcon /></span><div><span className="type-chip">Open incident</span><h2>{actionLabel(incident.incidentType)}</h2><p>{incident.message}</p><small>Last seen {formatDate(incident.lastSeenAt, loaderData.timeZone)}</small></div></article>
        ))}</section>
      )}
      <section className="panel table-panel">
        <div className="panel-heading"><div><p className="eyebrow">History</p><h2>Recent incidents</h2></div></div>
        {loaderData.recent.length ? (
          <div className="responsive-table"><table><thead><tr><th>Area</th><th>Status</th><th>Message</th><th>Last seen</th></tr></thead><tbody>{loaderData.recent.map((incident) => (
            <tr key={incident.id}><td><strong>{actionLabel(incident.incidentType)}</strong></td><td><span className={`status-badge ${incident.status}`}>{incident.status}</span></td><td>{incident.message}</td><td>{formatDate(incident.lastSeenAt, loaderData.timeZone)}</td></tr>
          ))}</tbody></table></div>
        ) : (
          <div className="empty-state"><span className="empty-icon"><HealthIcon /></span><strong>No incidents recorded</strong><p>Connection or processing problems will appear here.</p></div>
        )}
      </section>
    </main>
  );
}
