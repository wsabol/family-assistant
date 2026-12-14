import { Link } from "react-router";

import type { Route } from "./+types/home";
import type { ImportantItem } from "../../src/db/d1/parentsquare";
import { ContextLabels, EventDetails, SchoolEmptyState, SourceLink, SyncStatus, WarningNote } from "../components/school-ui";
import { getRepositories } from "../lib/db.server";
import { addDays, datePart, dayOfWeek, formatSchoolDate, todayInTimeZone } from "../lib/school-format";

export function meta() {
  return [
    { title: "Home · Chaos Coordinator" },
    { name: "description", content: "Important school information for your family." },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { parentSquare, settings } = getRepositories(context);
  const { timezone: timeZone } = await settings.getLocation();
  const today = todayInTimeZone(timeZone);
  const weekday = dayOfWeek(today);
  const currentSunday = addDays(today, 7 - weekday);
  const through = weekday <= 3 ? currentSunday : addDays(currentSunday, 7);
  const [important, sync] = await Promise.all([
    parentSquare.listImportantItems(today, through, timeZone),
    parentSquare.getSyncSummary(),
  ]);
  return { important, sync, today, timeZone };
}

type TimelineSection = { title: string; items: ImportantItem[] };

function timelineSections(items: ImportantItem[], today: string): TimelineSection[] {
  const weekday = dayOfWeek(today);
  const tomorrow = addDays(today, 1);
  const currentSunday = addDays(today, 7 - weekday);
  const nextMonday = addDays(currentSunday, 1);
  const nextSunday = addDays(currentSunday, 7);
  const between = (item: ImportantItem, from: string, through: string) => {
    const date = item.at ? datePart(item.at) : "";
    return date >= from && date <= through;
  };
  if (weekday <= 3) {
    return [
      { title: "Today", items: items.filter((item) => item.at && datePart(item.at) === today) },
      { title: "Tomorrow", items: items.filter((item) => item.at && datePart(item.at) === tomorrow) },
      { title: "Later This Week", items: items.filter((item) => between(item, addDays(today, 2), currentSunday)) },
    ];
  }
  if (weekday <= 5) {
    return [
      { title: "Today", items: items.filter((item) => item.at && datePart(item.at) === today) },
      { title: "Tomorrow", items: items.filter((item) => item.at && datePart(item.at) === tomorrow) },
      { title: "This Weekend", items: items.filter((item) => between(item, addDays(today, 2), currentSunday)) },
      { title: "Next Week", items: items.filter((item) => between(item, nextMonday, nextSunday)) },
    ];
  }
  return [
    { title: "Today", items: items.filter((item) => item.at && datePart(item.at) === today) },
    { title: "This Weekend", items: items.filter((item) => between(item, addDays(today, 1), currentSunday)) },
    { title: "Next Week", items: items.filter((item) => between(item, nextMonday, nextSunday)) },
  ];
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const sections = timelineSections(loaderData.important.dated, loaderData.today).filter((section) => section.items.length);
  const hasItems = sections.length || loaderData.important.needsReview.length;
  const lastSuccess = loaderData.sync.lastSuccessAt
    ? formatSchoolDate(loaderData.sync.lastSuccessAt, loaderData.timeZone, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : null;

  return <main className="page school-page home-page">
    <header className="page-header compact-page-header">
      <div>
        <p className="eyebrow">Family timeline</p>
        <h1>What needs attention</h1>
        <p className="page-intro">Important school dates, changes, and actions for the days ahead.</p>
      </div>
    </header>
    <SyncStatus
      state={loaderData.sync.state}
      lastSuccess={lastSuccess}
      error={loaderData.sync.latest?.errorMessage}
    />

    {hasItems ? <div className="timeline-sections">
      {sections.map((section) => <section className="timeline-section" key={section.title}>
        <div className="section-title"><h2>{section.title}</h2><span>{section.items.length}</span></div>
        <div className="school-card-list">{section.items.map((item) =>
          <ImportantCard item={item} timeZone={loaderData.timeZone} key={item.id} />)}</div>
      </section>)}
      {!!loaderData.important.needsReview.length && <section className="timeline-section review-section">
        <div className="section-title"><div><p className="eyebrow">No confirmed date</p><h2>Needs Review</h2></div><span>{loaderData.important.needsReview.length}</span></div>
        <div className="school-card-list">{loaderData.important.needsReview.map((item) =>
          <ImportantCard item={item} timeZone={loaderData.timeZone} key={item.id} />)}</div>
      </section>}
    </div> : <section className="panel">
      <SchoolEmptyState
        title="No important upcoming items"
        body="You’re clear for now. The full school schedule and recent updates are still available."
        links={[{ to: "/calendar", label: "Open Calendar" }, { to: "/announcements", label: "View Announcements" }]}
      />
    </section>}
  </main>;
}

function ImportantCard({ item, timeZone }: { item: ImportantItem; timeZone: string }) {
  return <article className={`school-card important-card ${item.warning ? "warned" : ""}`}>
    <div className="school-card-main">
      <div className="card-heading-row">
        <div>
          {item.at && <time dateTime={item.at}>{formatSchoolDate(item.at, timeZone, {
            weekday: "short", month: "short", day: "numeric", ...(item.at.includes("T") ? { hour: "numeric", minute: "2-digit" } : {}),
          })}</time>}
          <h3><Link to={`/announcements/${encodeURIComponent(item.postId)}`}>{item.title}</Link></h3>
        </div>
      </div>
      <p>{item.explanation}</p>
      <ContextLabels context={item.context} />
      {item.warning && <WarningNote>{item.warning}</WarningNote>}
    </div>
    <div className="school-card-actions">
      <EventDetails sources={item.sources}>
        <Link className="text-link" to={`/announcements/${encodeURIComponent(item.postId)}`}>View details</Link>
        <SourceLink href={item.sourceUrl} />
      </EventDetails>
    </div>
  </article>;
}
