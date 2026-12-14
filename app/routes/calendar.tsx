import { Link } from "react-router";

import type { Route } from "./+types/calendar";
import type { SchoolEvent } from "../../src/db/d1/parentsquare";
import { ContextLabels, EventDetails, SchoolEmptyState, SourceLink, WarningNote } from "../components/school-ui";
import { getRepositories } from "../lib/db.server";
import { datePart, formatSchoolDate, monthBounds, moveMonth, todayInTimeZone } from "../lib/school-format";

export function meta() {
  return [{ title: "Calendar · Chaos Coordinator" }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const { parentSquare, settings } = getRepositories(context);
  const { timezone: timeZone } = await settings.getLocation();
  const today = todayInTimeZone(timeZone);
  const url = new URL(request.url);
  const requestedMonth = url.searchParams.get("month") ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : today.slice(0, 7);
  const bounds = monthBounds(month);
  const requestedDay = url.searchParams.get("day") ?? "";
  const selectedDay = requestedDay >= bounds.start && requestedDay <= bounds.end
    ? requestedDay
    : (today >= bounds.start && today <= bounds.end ? today : bounds.start);
  const events = await parentSquare.listCalendarEvents(bounds.start, bounds.end, timeZone);
  return { events, month, selectedDay, today, timeZone };
}

function calendarDays(month: string): Array<{ date: string; inMonth: boolean }> {
  const { start, end } = monthBounds(month);
  const first = new Date(`${start}T12:00:00Z`);
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const cursor = new Date(first);
  cursor.setUTCDate(cursor.getUTCDate() - mondayOffset);
  const last = new Date(`${end}T12:00:00Z`);
  const result: Array<{ date: string; inMonth: boolean }> = [];
  while (result.length < 42) {
    const date = cursor.toISOString().slice(0, 10);
    result.push({ date, inMonth: date >= start && date <= end });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (cursor > last && cursor.getUTCDay() === 1 && result.length >= 35) break;
  }
  return result;
}

export default function Calendar({ loaderData }: Route.ComponentProps) {
  const byDay = new Map<string, SchoolEvent[]>();
  for (const event of loaderData.events) {
    const day = datePart(event.startAt);
    byDay.set(day, [...(byDay.get(day) ?? []), event]);
  }
  const selected = byDay.get(loaderData.selectedDay) ?? [];
  const title = formatSchoolDate(`${loaderData.month}-01`, loaderData.timeZone, { month: "long", year: "numeric" });
  return <main className="page school-page calendar-page">
    <header className="page-header compact-page-header">
      <div><p className="eyebrow">Complete schedule</p><h1>Calendar</h1><p className="page-intro">Every dated ParentSquare event, including details that still need confirmation.</p></div>
    </header>
    <section className="month-calendar panel" aria-label={title}>
      <div className="month-toolbar">
        <Link className="month-button" to={`/calendar?month=${moveMonth(loaderData.month, -1)}`} aria-label="Previous month">←</Link>
        <h2>{title}</h2>
        <Link className="month-button" to={`/calendar?month=${moveMonth(loaderData.month, 1)}`} aria-label="Next month">→</Link>
      </div>
      <div className="weekday-row" aria-hidden="true">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day}>{day}</span>)}</div>
      <div className="month-grid">{calendarDays(loaderData.month).map((day) => {
        const events = byDay.get(day.date) ?? [];
        const selectedDay = day.date === loaderData.selectedDay;
        return <Link
          className={`calendar-day ${day.inMonth ? "" : "outside"} ${selectedDay ? "selected" : ""} ${day.date === loaderData.today ? "today" : ""}`}
          to={`/calendar?month=${loaderData.month}&day=${day.date}#day-events`}
          key={day.date}
          aria-label={`${formatSchoolDate(day.date, loaderData.timeZone)}, ${events.length} events`}
        >
          <span>{Number(day.date.slice(-2))}</span>
          {!!events.length && <span className="event-markers" aria-hidden="true">{events.slice(0, 4).map((event) => {
            const color = event.context.children[0]?.color ?? "#6d7b76";
            return <i style={{ backgroundColor: color }} key={event.id} />;
          })}</span>}
        </Link>;
      })}</div>
    </section>

    <section className="day-section" id="day-events">
      <div className="section-title"><h2>{formatSchoolDate(loaderData.selectedDay, loaderData.timeZone, { weekday: "long", month: "long", day: "numeric" })}</h2><span>{selected.length}</span></div>
      {selected.length ? <div className="school-card-list">{selected.map((event) =>
        <EventCard event={event} timeZone={loaderData.timeZone} returnTo={`/calendar?month=${loaderData.month}&day=${loaderData.selectedDay}#day-events`} key={event.id} />)}</div>
        : <section className="panel"><SchoolEmptyState title="No events this day" body="Choose another date to see its school schedule." /></section>}
    </section>
    {!loaderData.events.length && <p className="month-empty-note">There are no events in this month.</p>}
  </main>;
}

function EventCard({ event, timeZone, returnTo }: { event: SchoolEvent; timeZone: string; returnTo: string }) {
  const details = (postId: string) => `/announcements/${encodeURIComponent(postId)}?from=${encodeURIComponent(returnTo)}`;
  return <article className={`school-card event-card ${event.warning ? "warned" : ""}`}>
    <div className="event-time">
      <strong>{event.allDay ? "All day" : formatSchoolDate(event.startAt, timeZone, { hour: "numeric", minute: "2-digit" })}</strong>
      {event.endAt && !event.allDay && <span>to {formatSchoolDate(event.endAt, timeZone, { hour: "numeric", minute: "2-digit" })}</span>}
    </div>
    <div className="school-card-main">
      <h3>{event.title}</h3>
      {event.description && <p>{event.description}</p>}
      {event.location && <p className="event-location">{event.location}</p>}
      <ContextLabels context={event.context} />
      {event.warning && <WarningNote>{event.warning}</WarningNote>}
    </div>
    <div className="school-card-actions">
      <EventDetails sources={event.sources}>
        {event.postId && <Link className="text-link" to={details(event.postId)}>View details</Link>}
        <SourceLink href={event.sourceUrl} />
      </EventDetails>
    </div>
  </article>;
}
