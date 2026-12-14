import { Form, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/children";
import { getRepositories } from "../lib/db.server";

export function meta() {
  return [{ title: "Children · Chaos Coordinator" }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  return {
    children: await getRepositories(context).parentSquare.listChildren(),
    saved: new URL(request.url).searchParams.has("saved"),
  };
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function action({ context, request }: Route.ActionArgs) {
  const formData = await request.formData();
  const id = Number(field(formData, "id"));
  const displayName = field(formData, "displayName");
  const shortLabel = field(formData, "shortLabel");
  const color = field(formData, "color");
  if (!Number.isInteger(id) || !displayName || displayName.length > 100 || !shortLabel || shortLabel.length > 20 || !/^#[0-9a-f]{6}$/i.test(color)) {
    throw new Response("Invalid child settings", { status: 400 });
  }
  await getRepositories(context).parentSquare.saveChild({ id, displayName, shortLabel, color });
  return redirect("/settings/children?saved");
}

export default function Children({ loaderData }: Route.ComponentProps) {
  const navigation = useNavigation();
  return <main className="page school-page settings-subpage">
    <header className="page-header compact-page-header"><div><p className="eyebrow">Local presentation</p><h1>Children</h1><p className="page-intro">ParentSquare names and IDs stay unchanged. These fields only control how each child appears here.</p></div></header>
    {loaderData.saved && <p className="notice success">Child presentation updated.</p>}
    {loaderData.children.length ? <div className="child-settings-list">{loaderData.children.map((child) => <Form method="post" className="panel child-settings-card" key={child.id}>
      <input type="hidden" name="id" value={child.id} />
      <div className="child-source"><span style={{ backgroundColor: child.color }} aria-hidden="true" /><div><strong>{child.originalName}</strong><small>ParentSquare ID {child.id}{child.schoolName ? ` · ${child.schoolName}` : ""}</small></div></div>
      <div className="form-grid">
        <label>Display name<input name="displayName" defaultValue={child.displayName} maxLength={100} required /></label>
        <label>Short label<input name="shortLabel" defaultValue={child.shortLabel} maxLength={20} required /></label>
        <label>Color<input type="color" name="color" defaultValue={child.color} required /></label>
      </div>
      <button className="button primary" disabled={navigation.state !== "idle"}>{navigation.state !== "idle" ? "Saving…" : "Save"}</button>
    </Form>)}</div> : <section className="panel empty-state"><strong>No children discovered</strong><p>Run the ParentSquare importer before editing child presentation.</p></section>}
  </main>;
}
