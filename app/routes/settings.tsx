import { useState } from "react";
import { Form, redirect } from "react-router";

import type { Route } from "./+types/settings";
import { cloudFamilyConfigSchema } from "../../src/domain/family-config";
import { FilterIcon, SettingsIcon } from "../components/icons";
import { getRepositories } from "../lib/db.server";
import { actionLabel } from "../lib/format";

export function meta() {
  return [{ title: "Settings · Family Assistant" }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const { credentials, settings } = getRepositories(context);
  const [config, filters, gmail, calendar] = await Promise.all([
    settings.getFamilyConfig(),
    settings.listEmailFilters(),
    credentials.get("gmail"),
    credentials.get("calendar"),
  ]);
  return {
    config,
    filters,
    connections: { gmail: Boolean(gmail), calendar: Boolean(calendar) },
    notice: new URL(request.url).searchParams.get("updated"),
  };
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function numberList(value: string): number[] {
  return value.split(",").map((item) => Number(item.trim())).filter(Number.isFinite);
}

export async function action({ context, request }: Route.ActionArgs) {
  const formData = await request.formData();
  const intent = field(formData, "intent");
  const { settings } = getRepositories(context);
  try {
    if (intent === "add-filter") {
      const ruleType = field(formData, "ruleType");
      if (ruleType !== "sender_domain" && ruleType !== "sender_email") throw new Error("Choose a valid filter type");
      await settings.createEmailFilter(ruleType, field(formData, "pattern"));
    } else if (intent === "toggle-filter") {
      await settings.setEmailFilterEnabled(Number(field(formData, "filterId")), field(formData, "enabled") === "true");
    } else if (intent === "delete-filter") {
      await settings.deleteEmailFilter(Number(field(formData, "filterId")));
    } else if (intent === "save-family") {
      const childCount = Number(field(formData, "childCount"));
      const children = Array.from({ length: childCount }, (_, index) => ({
        name: field(formData, `child_${index}_name`),
        school: field(formData, `child_${index}_school`),
        startedKindergarten: Number(field(formData, `child_${index}_startedKindergarten`)),
        aliases: field(formData, `child_${index}_aliases`).split(",").map((item) => item.trim()).filter(Boolean),
      }));
      const config = cloudFamilyConfigSchema.parse({
        timezone: field(formData, "timezone"),
        schoolCalendarId: field(formData, "schoolCalendarId"),
        children,
        defaultEventDurationMinutes: Number(field(formData, "defaultEventDurationMinutes")),
        defaultAllDayReminderMinutes: numberList(field(formData, "defaultAllDayReminderMinutes")),
        defaultTimedEventReminderMinutes: numberList(field(formData, "defaultTimedEventReminderMinutes")),
        interpretationGuidelines: field(formData, "interpretationGuidelines").split("\n").map((item) => item.trim()).filter(Boolean),
        reviewHints: {
          lowConfidenceThreshold: Number(field(formData, "lowConfidenceThreshold")),
          priorityActionTypes: field(formData, "priorityActionTypes").split(",").map((item) => item.trim()).filter(Boolean),
        },
      });
      await settings.saveFamilyConfig(config);
    } else {
      throw new Error("Unknown settings action");
    }
    return redirect(`/settings?updated=${intent}`);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

type ChildDraft = { name: string; school: string; startedKindergarten: number; aliases: string[] };
const blankChild: ChildDraft = { name: "", school: "", startedKindergarten: 0, aliases: [] };

export default function Settings({ loaderData, actionData }: Route.ComponentProps) {
  const config = loaderData.config;
  const [children, setChildren] = useState<ChildDraft[]>(config?.children ?? [blankChild]);
  return (
    <main className="page settings-page">
      <header className="page-header">
        <div><p className="eyebrow">Workspace controls</p><h1>Settings</h1><p className="page-intro">Choose which senders matter and keep family context in one place.</p></div>
      </header>
      {loaderData.notice && <div className="notice success">Settings saved.</div>}
      {actionData?.error && <div className="notice error">{actionData.error}</div>}

      <section className="settings-section">
        <div className="section-copy"><span className="section-icon"><FilterIcon /></span><h2>Email filters</h2><p>Only messages from an allowed address or domain enter the assistant. Gmail labels are no longer required.</p></div>
        <div className="panel settings-panel">
          <Form method="post" className="filter-form">
            <label>Match by<select name="ruleType" defaultValue="sender_domain"><option value="sender_domain">Sender domain</option><option value="sender_email">Exact email address</option></select></label>
            <label>Address or domain<input name="pattern" required placeholder="school.example" /></label>
            <button className="button primary" name="intent" value="add-filter">Add filter</button>
          </Form>
          <div className="filter-list">
            {loaderData.filters.length ? loaderData.filters.map((filter) => (
              <div className="filter-row" key={filter.id}>
                <span className={`filter-state ${filter.enabled ? "enabled" : ""}`}><FilterIcon /></span>
                <div><strong>{filter.pattern}</strong><small>{actionLabel(filter.ruleType)}</small></div>
                <Form method="post"><input type="hidden" name="filterId" value={filter.id} /><input type="hidden" name="enabled" value={String(!filter.enabled)} /><button className="text-action" name="intent" value="toggle-filter">{filter.enabled ? "Pause" : "Enable"}</button></Form>
                <Form method="post"><input type="hidden" name="filterId" value={filter.id} /><button className="text-action danger-text" name="intent" value="delete-filter">Remove</button></Form>
              </div>
            )) : <div className="inline-empty"><strong>No sender filters yet</strong><span>Add a school domain or exact sender above.</span></div>}
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="section-copy"><span className="section-icon"><SettingsIcon /></span><h2>Family context</h2><p>This information helps interpret grade levels, dates, reminders, and whose calendar an email affects.</p></div>
        <Form method="post" className="panel settings-panel family-form">
          <input type="hidden" name="childCount" value={children.length} />
          <div className="form-grid">
            <label>Timezone<input name="timezone" defaultValue={config?.timezone ?? ""} placeholder="America/Chicago" required /></label>
            <label>School calendar ID<input name="schoolCalendarId" defaultValue={config?.schoolCalendarId ?? ""} required /></label>
            <label>Default event length<input type="number" name="defaultEventDurationMinutes" defaultValue={config?.defaultEventDurationMinutes ?? 60} min="1" required /></label>
            <label>Review below confidence<input type="number" name="lowConfidenceThreshold" defaultValue={config?.reviewHints?.lowConfidenceThreshold ?? 0.8} min="0" max="1" step="0.05" required /></label>
            <label>All-day reminders (minutes)<input name="defaultAllDayReminderMinutes" defaultValue={(config?.defaultAllDayReminderMinutes ?? [540]).join(", ")} /></label>
            <label>Timed reminders (minutes)<input name="defaultTimedEventReminderMinutes" defaultValue={(config?.defaultTimedEventReminderMinutes ?? [60]).join(", ")} /></label>
            <label className="wide-field">Priority action types<input name="priorityActionTypes" defaultValue={(config?.reviewHints?.priorityActionTypes ?? []).join(", ")} placeholder="deadline, school_closure" /></label>
            <label className="wide-field">Interpretation guidance<textarea name="interpretationGuidelines" rows={4} defaultValue={(config?.interpretationGuidelines ?? []).join("\n")} placeholder="One guideline per line" /></label>
          </div>
          <div className="children-heading"><div><h3>Children</h3><p>Add the school context used when interpreting messages.</p></div><button type="button" className="button secondary" onClick={() => setChildren((items) => [...items, { ...blankChild }])}>Add child</button></div>
          <div className="children-list">{children.map((child, index) => (
            <fieldset className="child-card" key={`${child.name}-${child.school}-${index}`}>
              <legend>Child {index + 1}</legend>
              {children.length > 1 && <button type="button" className="remove-child" onClick={() => setChildren((items) => items.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>}
              <div className="form-grid"><label>Name<input name={`child_${index}_name`} defaultValue={child.name} required /></label><label>School<input name={`child_${index}_school`} defaultValue={child.school} required /></label><label>Started kindergarten<input type="number" name={`child_${index}_startedKindergarten`} defaultValue={child.startedKindergarten || ""} min="1990" max="2100" required /></label><label>Nicknames<input name={`child_${index}_aliases`} defaultValue={child.aliases.join(", ")} /></label></div>
            </fieldset>
          ))}</div>
          <div className="form-actions"><button className="button primary" name="intent" value="save-family">Save family settings</button></div>
        </Form>
      </section>

      <section className="settings-section">
        <div className="section-copy"><h2>Connections</h2><p>Connection setup will become interactive in the OAuth milestone.</p></div>
        <div className="connection-grid">
          <ConnectionCard name="Gmail" connected={loaderData.connections.gmail} description="Receives new-message notifications." />
          <ConnectionCard name="Google Calendar" connected={loaderData.connections.calendar} description="Creates approved family events." />
        </div>
      </section>
    </main>
  );
}

function ConnectionCard({ name, connected, description }: { name: string; connected: boolean; description: string }) {
  return <article className="panel connection-card"><div><span className={`connection-logo ${name === "Gmail" ? "gmail" : "calendar"}`}>{name.charAt(0)}</span><div><h3>{name}</h3><p>{description}</p></div></div><span className={`status-badge ${connected ? "resolved" : "neutral"}`}>{connected ? "Connected" : "Not connected"}</span></article>;
}
