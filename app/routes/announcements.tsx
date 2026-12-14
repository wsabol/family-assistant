import { Form, Link } from "react-router";

import type { Route } from "./+types/announcements";
import { ContextLabels, SchoolEmptyState, SourceLink } from "../components/school-ui";
import { getRepositories } from "../lib/db.server";
import { formatSchoolDate } from "../lib/school-format";

const perPage = 10;

export function meta() {
  return [{ title: "Announcements · Chaos Coordinator" }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").slice(0, 120);
  const requestedPage = Number(url.searchParams.get("page") ?? "1");
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const { parentSquare, settings } = getRepositories(context);
  const [result, location] = await Promise.all([
    parentSquare.listAnnouncements(query, page, perPage),
    settings.getLocation(),
  ]);
  return { ...result, query, page, returnTo: url.pathname + url.search, pageCount: Math.max(1, Math.ceil(result.total / perPage)), timeZone: location.timezone };
}

export default function Announcements({ loaderData }: Route.ComponentProps) {
  const pageUrl = (page: number) => `/announcements?${new URLSearchParams({ ...(loaderData.query ? { q: loaderData.query } : {}), page: String(page) })}`;
  const detailUrl = (id: string) => `/announcements/${encodeURIComponent(id)}?from=${encodeURIComponent(loaderData.returnTo)}`;
  return <main className="page school-page announcements-page">
    <header className="page-header compact-page-header">
      <div><p className="eyebrow">School updates</p><h1>Announcements</h1><p className="page-intro">Meaningful ParentSquare information, newest first.</p></div>
      <span className="count-badge">{loaderData.total} updates</span>
    </header>
    <Form method="get" className="announcement-search" role="search">
      <label htmlFor="announcement-query">Search titles and summaries</label>
      <div><input id="announcement-query" type="search" name="q" defaultValue={loaderData.query} placeholder="Search announcements" /><button className="button primary">Search</button></div>
    </Form>
    {loaderData.items.length ? <>
      <div className="announcement-feed">{loaderData.items.map((item) => <article className={`announcement-card panel ${item.readAt ? "read" : "unread"}`} key={item.id}>
        <div className="announcement-card-top">
          <div>{!item.readAt && <span className="unread-dot" aria-label="Unread" />}<time dateTime={item.publishedAt ?? undefined}>{item.publishedAt ? formatSchoolDate(item.publishedAt, loaderData.timeZone, { month: "short", day: "numeric", year: "numeric" }) : "Publication date unavailable"}</time></div>
          {item.author && <span>{item.author}</span>}
        </div>
        <h2><Link to={detailUrl(item.id)}>{item.title}</Link></h2>
        <p>{item.summary}</p>
        <ContextLabels context={item.context} />
        <div className="announcement-card-actions"><Link className="text-link" to={detailUrl(item.id)}>Read announcement</Link><SourceLink href={item.sourceUrl} /></div>
      </article>)}</div>
      {loaderData.pageCount > 1 && <nav className="pagination" aria-label="Announcement pages">
        {loaderData.page > 1 ? <Link className="button secondary" to={pageUrl(loaderData.page - 1)}>Previous</Link> : <span />}
        <span>Page {loaderData.page} of {loaderData.pageCount}</span>
        {loaderData.page < loaderData.pageCount ? <Link className="button secondary" to={pageUrl(loaderData.page + 1)}>Next</Link> : <span />}
      </nav>}
    </> : <section className="panel">
      <SchoolEmptyState
        title={loaderData.query ? "No matching announcements" : "No announcements yet"}
        body={loaderData.query ? "Try a different search or clear the current search." : "Meaningful ParentSquare posts will appear after an import."}
        links={loaderData.query ? [{ to: "/announcements", label: "Clear search" }] : []}
      />
    </section>}
  </main>;
}
