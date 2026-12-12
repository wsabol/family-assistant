import { Link } from "react-router";

import type { Route } from "./+types/home";
import { ArrowIcon, CalendarIcon, MailIcon, ReviewIcon } from "../components/icons";
import { getRepositories } from "../lib/db.server";
import { confidenceTone, formatDate } from "../lib/format";

export function meta() {
  return [
    { title: "Overview · Chaos Coordinator" },
    { name: "description", content: "Review school emails and family calendar actions." },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { actions, calendarLinks, health, messages, settings } = getRepositories(context);
  const [inbox, messageCounts, actionCounts, recentLinks, openIncidents, config] = await Promise.all([
    messages.listReviewInbox(8),
    messages.countByStatus(),
    actions.countByStatus(),
    calendarLinks.listRecent(5),
    health.listOpen(),
    settings.getFamilyConfig(),
  ]);
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hourCycle: "h23",
    timeZone: config?.timezone ?? "UTC",
  }).format(new Date()));
  return {
    inbox,
    messageCounts,
    actionCounts,
    recentLinks,
    openIncidentCount: openIncidents.length,
    timeZone: config?.timezone ?? "UTC",
    greeting: hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.",
  };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const awaiting = loaderData.actionCounts.awaiting_review ?? 0;
  const completed = loaderData.actionCounts.completed ?? 0;
  const processed = loaderData.messageCounts.processed ?? 0;

  return (
    <main className="page dashboard-page">
      <header className="page-header dashboard-header">
        <div>
          <p className="eyebrow">Today’s workspace</p>
          <h1>{loaderData.greeting}</h1>
          <p className="page-intro">Here’s what needs your attention across school email and the family calendar.</p>
        </div>
        <div className="header-actions">
          <span className="quiet-status"><span className="connection-dot" /> Ready for review</span>
          <Link className="button primary" to="/review">Review queue <ArrowIcon /></Link>
        </div>
      </header>

      <section className="metric-grid" aria-label="Workspace summary">
        <article className="metric-card accent-card">
          <span className="metric-icon"><ReviewIcon /></span>
          <div><strong>{awaiting}</strong><span>Awaiting review</span></div>
          <Link to="/review" aria-label="Open review queue"><ArrowIcon /></Link>
        </article>
        <article className="metric-card">
          <span className="metric-icon"><MailIcon /></span>
          <div><strong>{processed}</strong><span>Emails processed</span></div>
        </article>
        <article className="metric-card">
          <span className="metric-icon"><CalendarIcon /></span>
          <div><strong>{completed}</strong><span>Calendar actions</span></div>
        </article>
        <article className="metric-card">
          <span className={`metric-icon ${loaderData.openIncidentCount ? "warn" : "healthy"}`}><span className="status-orb" /></span>
          <div><strong>{loaderData.openIncidentCount}</strong><span>Open incidents</span></div>
          <Link to="/health" aria-label="Open health page"><ArrowIcon /></Link>
        </article>
      </section>

      <section className="content-grid">
        <div className="panel inbox-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">Inbox</p><h2>Needs attention</h2></div>
            <Link className="text-link" to="/review">View all <ArrowIcon /></Link>
          </div>
          {loaderData.inbox.length ? (
            <div className="inbox-list">
              {loaderData.inbox.map((item) => (
                <Link className="inbox-row" to={`/messages/${item.message.id}`} key={item.message.id}>
                  <span className="sender-avatar">{(item.message.senderName ?? item.message.senderEmail).charAt(0).toUpperCase()}</span>
                  <span className="inbox-copy">
                    <strong>{item.message.subject}</strong>
                    <small>{item.message.senderName ?? item.message.senderEmail} · {formatDate(item.message.receivedAt, loaderData.timeZone)}</small>
                  </span>
                  <span className="inbox-meta">
                    <span className={`confidence-pill ${item.hasAmbiguity ? "warning" : confidenceTone(item.lowestConfidence)}`}>
                      {item.hasAmbiguity ? "Needs context" : `${Math.round(item.lowestConfidence * 100)}%`}
                    </span>
                    <small>{item.awaitingCount} {item.awaitingCount === 1 ? "action" : "actions"}</small>
                  </span>
                  <ArrowIcon className="row-arrow" />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="You’re caught up" body="New school messages that need a decision will appear here." />
          )}
        </div>

        <aside className="panel activity-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">Calendar</p><h2>Recent activity</h2></div>
          </div>
          {loaderData.recentLinks.length ? (
            <ol className="activity-list">
              {loaderData.recentLinks.map((link) => (
                <li key={link.id}>
                  <span className="timeline-mark"><CalendarIcon /></span>
                  <div><strong>Calendar event linked</strong><small>Action #{link.proposedActionId} · {formatDate(link.createdAt, loaderData.timeZone)}</small></div>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title="No calendar activity yet" body="Approved events will be recorded here." compact />
          )}
          <Link className="button secondary full-button" to="/calendar">Open calendar history</Link>
        </aside>
      </section>
    </main>
  );
}

function EmptyState({ title, body, compact = false }: { title: string; body: string; compact?: boolean }) {
  return (
    <div className={compact ? "empty-state compact" : "empty-state"}>
      <span className="empty-icon"><MailIcon /></span>
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}
