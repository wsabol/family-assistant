import { Link } from "react-router";

import type { ChildPresentation, EventSource, SourceContext } from "../../src/db/d1/parentsquare";
import { ArrowIcon, CalendarIcon } from "./icons";

export function ChildLabel({ child }: { child: ChildPresentation }) {
  return <span className="child-label" style={{ "--child-color": child.color } as React.CSSProperties}>
    <span aria-hidden="true" />{child.shortLabel}
  </span>;
}

export function ContextLabels({ context }: { context: SourceContext }) {
  return <div className="context-labels">
    {context.children.map((child) => <ChildLabel child={child} key={child.id} />)}
    {!context.children.length && <span className="context-chip">Whole family</span>}
    {context.schools.map((school) => <span className="context-chip" key={school}>{school}</span>)}
    {context.groups.map((group) => <span className="context-chip" key={group}>{group}</span>)}
  </div>;
}

export function WarningNote({ children }: { children: string }) {
  return <p className="warning-note"><span aria-hidden="true">!</span>{children}</p>;
}

export function SourceLink({ href }: { href: string | null }) {
  return href
    ? <a className="source-link" href={href} target="_blank" rel="noreferrer">Open in ParentSquare <span aria-hidden="true">↗</span></a>
    : <span className="source-unavailable">Original ParentSquare link unavailable</span>;
}

export function EventDetails({ sources, children }: { sources: EventSource[]; children: React.ReactNode }) {
  if (sources.length < 2) return <>{children}</>;
  return <details className="event-posts">
    <summary className="text-link">View details ({sources.length} posts)</summary>
    {sources.map((post, index) => post.url
      ? <a className="source-link" key={post.id} href={post.url} target="_blank" rel="noreferrer">
          {index + 1}. {post.title.trim() || "ParentSquare post"} ↗
        </a>
      : <Link className="source-link" key={post.id} to={`/announcements/${encodeURIComponent(post.id)}`}>{post.title || "View announcement"}</Link>)}
  </details>;
}

export function SchoolEmptyState({
  title,
  body,
  links = [],
}: {
  title: string;
  body: string;
  links?: Array<{ to: string; label: string }>;
}) {
  return <div className="empty-state school-empty">
    <span className="empty-icon"><CalendarIcon /></span>
    <strong>{title}</strong>
    <p>{body}</p>
    {!!links.length && <div className="empty-actions">{links.map((link) =>
      <Link className="button secondary" to={link.to} key={link.to}>{link.label} <ArrowIcon /></Link>)}</div>}
  </div>;
}

export function SyncStatus({
  state,
  lastSuccess,
  error,
}: {
  state: "up_to_date" | "stale" | "failed" | "reconnect_required";
  lastSuccess: string | null;
  error?: string | null;
}) {
  const content = {
    up_to_date: ["Up to date", lastSuccess ? `Last synced ${lastSuccess}` : "Sync is current"],
    stale: ["School data may be stale", lastSuccess ? `Last successful sync ${lastSuccess}` : "No successful import has been recorded"],
    failed: ["Latest import failed", error || (lastSuccess ? `Showing data from ${lastSuccess}` : "The last known data is still available")],
    reconnect_required: ["ParentSquare needs attention", "Complete ParentSquare authentication on the Mac to resume imports"],
  } as const;
  return <div className={`sync-status ${state}`} role={state === "up_to_date" ? undefined : "status"}>
    <span className="sync-dot" aria-hidden="true" />
    <div><strong>{content[state][0]}</strong><span>{content[state][1]}</span></div>
    {state !== "up_to_date" && <Link to="/sync">View sync details</Link>}
  </div>;
}
