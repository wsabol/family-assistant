import type { Route } from "./+types/schools";
import { ChildLabel, SchoolEmptyState } from "../components/school-ui";
import { getRepositories } from "../lib/db.server";

export function meta() {
  return [{ title: "Schools & groups · Chaos Coordinator" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  return { schools: await getRepositories(context).parentSquare.listSchoolContext() };
}

export default function Schools({ loaderData }: Route.ComponentProps) {
  return <main className="page school-page settings-subpage">
    <header className="page-header compact-page-header"><div><p className="eyebrow">Imported context</p><h1>Schools & groups</h1><p className="page-intro">ParentSquare manages these assignments. Each import refreshes them automatically.</p></div></header>
    {loaderData.schools.length ? <div className="school-context-list">{loaderData.schools.map((school) => <section className="panel school-context-card" key={school.id}>
      <header><div><h2>{school.name}</h2><small>ParentSquare school ID {school.id}</small></div><div className="context-labels">{school.children.map((child) => <ChildLabel child={child} key={child.id} />)}</div></header>
      <div className="group-list">{school.groups.length ? school.groups.map((group) => <div key={group.id}><span><strong>{group.name}</strong><small>Group ID {group.id}</small></span><span className="context-labels">{group.children.map((child) => <ChildLabel child={child} key={child.id} />)}</span></div>) : <p>No groups were discovered for this school.</p>}</div>
    </section>)}</div> : <section className="panel"><SchoolEmptyState title="No schools discovered" body="Schools and groups will appear after the ParentSquare importer completes discovery." /></section>}
  </main>;
}
