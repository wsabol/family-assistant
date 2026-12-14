import type { Route } from "./+types/sync";
import { SchoolEmptyState, SyncStatus } from "../components/school-ui";
import { getRepositories } from "../lib/db.server";
import { formatSchoolDate } from "../lib/school-format";

export function meta() {
  return [{ title: "Import status · Chaos Coordinator" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { parentSquare, settings } = getRepositories(context);
  const [runs, summary, location] = await Promise.all([parentSquare.listSyncRuns(), parentSquare.getSyncSummary(), settings.getLocation()]);
  return { runs, summary, timeZone: location.timezone };
}

export default function Sync({ loaderData }: Route.ComponentProps) {
  const format = (value: string) => formatSchoolDate(value, loaderData.timeZone, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  return <main className="page school-page sync-page">
    <header className="page-header compact-page-header"><div><p className="eyebrow">ParentSquare importer</p><h1>Import status</h1><p className="page-intro">Recent Mac importer runs and the age of the school data shown in this workspace.</p></div></header>
    <SyncStatus state={loaderData.summary.state} lastSuccess={loaderData.summary.lastSuccessAt ? format(loaderData.summary.lastSuccessAt) : null} error={loaderData.summary.latest?.errorMessage} />
    {loaderData.runs.length ? <section className="panel sync-run-list">
      {loaderData.runs.map((run) => <article key={run.id}>
        <span className={`run-status ${run.status}`} aria-hidden="true" />
        <div><strong>{run.status.replaceAll("_", " ")}</strong><small>Started {format(run.startedAt)}</small>{run.errorMessage && <p>{run.errorMessage}</p>}</div>
        <div className="run-meta"><span>{run.completedAt ? `Finished ${format(run.completedAt)}` : `Updated ${format(run.updatedAt)}`}</span>{run.coverage && <small>{run.coverage.posts ?? 0} posts · {run.coverage.calendarEvents ?? 0} calendar events</small>}</div>
      </article>)}
    </section> : <section className="panel"><SchoolEmptyState title="No import runs yet" body="Run the ParentSquare importer on the family Mac to load school data." /></section>}
    <p className="sync-help">If ParentSquare requires reconnection, complete sign-in or MFA on the Mac where the importer runs.</p>
  </main>;
}
