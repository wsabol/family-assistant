import { Form, Link, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/tasks";
import type { SchoolTask } from "../../src/db/d1/parentsquare";
import { ContextLabels, EventDetails, SchoolEmptyState, SourceLink, WarningNote } from "../components/school-ui";
import { getRepositories } from "../lib/db.server";
import { formatSchoolDate } from "../lib/school-format";

const statuses = ["open", "completed", "dismissed"] as const;

export function meta() {
  return [{ title: "Tasks · Chaos Coordinator" }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const { parentSquare, settings } = getRepositories(context);
  const requested = new URL(request.url).searchParams.get("status");
  const status = statuses.includes(requested as SchoolTask["status"])
    ? requested as SchoolTask["status"]
    : "open";
  const [items, location] = await Promise.all([parentSquare.listTasks(status), settings.getLocation()]);
  return { items, status, timeZone: location.timezone };
}

function value(formData: FormData, key: string): string {
  const result = formData.get(key);
  return typeof result === "string" ? result : "";
}

export async function action({ context, request }: Route.ActionArgs) {
  const formData = await request.formData();
  const postId = value(formData, "postId");
  const ordinal = Number(value(formData, "ordinal"));
  const status = value(formData, "status");
  const returnStatus = value(formData, "returnStatus");
  if (!postId || !Number.isInteger(ordinal) || !statuses.includes(status as SchoolTask["status"])) {
    throw new Response("Invalid task update", { status: 400 });
  }
  await getRepositories(context).parentSquare.setTaskStatus(postId, ordinal, status as SchoolTask["status"]);
  return redirect(`/tasks?status=${statuses.includes(returnStatus as SchoolTask["status"]) ? returnStatus : "open"}`);
}

export default function Tasks({ loaderData }: Route.ComponentProps) {
  const navigation = useNavigation();
  return <main className="page school-page tasks-page">
    <header className="page-header compact-page-header">
      <div><p className="eyebrow">From ParentSquare</p><h1>Tasks</h1><p className="page-intro">School deadlines and reminders that may need a family action.</p></div>
    </header>
    <nav className="filter-tabs" aria-label="Task status">
      {statuses.map((status) => <Link className={loaderData.status === status ? "active" : ""} to={`/tasks?status=${status}`} key={status}>{status}</Link>)}
    </nav>
    {loaderData.items.length ? <div className="school-card-list task-list">
      {loaderData.items.map((task) => <TaskCard task={task} timeZone={loaderData.timeZone} busy={navigation.state !== "idle"} key={task.id} />)}
    </div> : <section className="panel">
      <SchoolEmptyState
        title={loaderData.status === "open" ? "No open tasks" : `No ${loaderData.status} tasks`}
        body={loaderData.status === "open" ? "Completed and dismissed task history remains available in the filters above." : "Items will remain here after their status changes."}
      />
    </section>}
  </main>;
}

function TaskCard({ task, timeZone, busy }: { task: SchoolTask; timeZone: string; busy: boolean }) {
  return <article className={`school-card task-card ${task.warning ? "warned" : ""}`}>
    <div className="task-check" aria-hidden="true">{task.status === "completed" ? "✓" : task.status === "dismissed" ? "–" : ""}</div>
    <div className="school-card-main">
      {task.dueAt && <time dateTime={task.dueAt}>Due {formatSchoolDate(task.dueAt, timeZone, { weekday: "short", month: "short", day: "numeric", ...(task.dueAt.includes("T") ? { hour: "numeric", minute: "2-digit" } : {}) })}</time>}
      <h3>{task.title}</h3>
      {task.description && <p>{task.description}</p>}
      <ContextLabels context={task.context} />
      {task.warning && <WarningNote>{task.warning}</WarningNote>}
    </div>
    <div className="school-card-actions task-actions">
      <EventDetails sources={task.sources}><SourceLink href={task.sourceUrl} /></EventDetails>
      <Form method="post">
        <input type="hidden" name="postId" value={task.postId} />
        <input type="hidden" name="ordinal" value={task.ordinal} />
        <input type="hidden" name="returnStatus" value={task.status} />
        {task.status === "open" ? <>
          <button className="button primary" name="status" value="completed" disabled={busy}>Complete</button>
          <button className="button secondary" name="status" value="dismissed" disabled={busy}>Dismiss</button>
        </> : <button className="button secondary" name="status" value="open" disabled={busy}>Undo</button>}
      </Form>
    </div>
  </article>;
}
