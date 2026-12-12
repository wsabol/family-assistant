import type { Route } from "./+types/calendar";
import { CalendarIcon } from "../components/icons";
import { getRepositories } from "../lib/db.server";
import { actionLabel, formatDate } from "../lib/format";

export function meta() {
  return [{ title: "Calendar history · Chaos Coordinator" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { calendarLinks, settings } = getRepositories(context);
  const [items, config] = await Promise.all([calendarLinks.listHistory(), settings.getFamilyConfig()]);
  return { items, timeZone: config?.timezone ?? "UTC" };
}

export default function CalendarHistory({ loaderData }: Route.ComponentProps) {
  return (
    <main className="page">
      <header className="page-header">
        <div><p className="eyebrow">Audit trail</p><h1>Calendar history</h1><p className="page-intro">Every approved action linked to Google Calendar, with its original email context.</p></div>
        <span className="count-badge">{loaderData.items.length} linked</span>
      </header>
      <section className="panel table-panel">
        {loaderData.items.length ? (
          <div className="responsive-table">
            <table>
              <thead><tr><th>Event</th><th>Family member</th><th>When</th><th>Source</th><th>Google Calendar</th></tr></thead>
              <tbody>{loaderData.items.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.actionTitle}</strong><small>{actionLabel(item.actionType)}</small></td>
                  <td>{item.childName || "Whole family"}</td>
                  <td>{item.startAt ? formatDate(item.startAt, loaderData.timeZone) : "No date"}</td>
                  <td>{item.sourceSubject}</td>
                  <td>{item.eventHtmlLink ? <a className="text-link" href={item.eventHtmlLink} target="_blank" rel="noreferrer">Open event ↗</a> : <span className="muted">Linked</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state spacious"><span className="empty-icon"><CalendarIcon /></span><strong>No calendar history yet</strong><p>Approved events will appear here after the Calendar writer runs.</p></div>
        )}
      </section>
    </main>
  );
}
