import { useState } from "react";
import { Form, Link, redirect } from "react-router";
import { DateTime } from "luxon";

import type { Route } from "./+types/message";
import type { ProposedAction } from "../../src/domain/proposed-action";
import { proposedActionTypeSchema } from "../../src/domain/proposed-action";
import type { ApprovedActionPayload } from "../../src/db/repositories/proposed-actions";
import { ArrowIcon, MailIcon } from "../components/icons";
import { getRepositories } from "../lib/db.server";
import { actionLabel, confidenceTone, formatDate } from "../lib/format";

const actionTypes = [
  "calendar_event",
  "deadline",
  "bring_item",
  "school_closure",
  "volunteer_opportunity",
  "informational",
  "needs_review",
] as const;

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData?.message ? `${loaderData.message.subject} · Chaos Coordinator` : "Message · Chaos Coordinator" }];
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const messageId = Number(params.messageId);
  if (!Number.isInteger(messageId)) throw new Response("Message not found", { status: 404 });
  const { actions, messages, settings } = getRepositories(context);
  const [message, config] = await Promise.all([messages.findById(messageId), settings.getFamilyConfig()]);
  if (!message) throw new Response("Message not found", { status: 404 });
  const notice = new URL(request.url).searchParams.get("updated");
  return {
    message,
    actions: await actions.listByMessageId(messageId),
    threshold: config?.reviewHints?.lowConfidenceThreshold ?? 0.8,
    timeZone: config?.timezone ?? "UTC",
    notice,
  };
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function parseDate(value: string, allDay: boolean, timeZone: string): string | null {
  if (!value) return null;
  if (allDay) return value;
  const parsed = DateTime.fromISO(value, { zone: timeZone });
  if (!parsed.isValid) throw new Error(`Invalid date or time: ${value}`);
  return parsed.toISO();
}

function parsePayload(formData: FormData, timeZone: string): ApprovedActionPayload {
  const allDay = formData.get("allDay") === "on";
  const reminderOffsetsMinutes = field(formData, "reminderOffsetsMinutes")
    .split(",")
    .map((value) => Number(value.trim()))
    .filter(Number.isFinite);
  return {
    actionType: proposedActionTypeSchema.parse(field(formData, "actionType")),
    childName: field(formData, "childName") || null,
    title: field(formData, "title"),
    startAt: parseDate(field(formData, "startAt"), allDay, timeZone),
    endAt: parseDate(field(formData, "endAt"), allDay, timeZone),
    allDay,
    location: field(formData, "location") || null,
    description: field(formData, "description") || null,
    reminderOffsetsMinutes,
  };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const messageId = Number(params.messageId);
  if (!Number.isInteger(messageId)) throw new Response("Message not found", { status: 404 });
  const formData = await request.formData();
  const intent = field(formData, "intent");
  const { actions, messages, settings } = getRepositories(context);

  try {
    if (intent === "instructions" || intent === "reprocess") {
      const instructions = field(formData, "interpretationInstructions") || null;
      await messages.setInterpretationInstructions(messageId, instructions);
      if (intent === "reprocess") {
        await actions.supersedeForMessage(messageId);
        await messages.resetForReprocess(messageId);
      }
      return redirect(`/messages/${messageId}?updated=${intent}`);
    }

    const actionId = Number(field(formData, "actionId"));
    const proposedAction = await actions.findById(actionId);
    if (!proposedAction || proposedAction.messageId !== messageId) {
      throw new Response("Action not found", { status: 404 });
    }
    if (intent === "reject") {
      await actions.reject(actionId);
    } else {
      const config = await settings.getFamilyConfig();
      const payload = parsePayload(formData, config?.timezone ?? "UTC");
      if (!payload.title) throw new Error("Title is required");
      if (intent === "approve") await actions.approve(actionId, payload);
      else await actions.updateDraft(actionId, payload);
    }
    return redirect(`/messages/${messageId}?updated=${intent || "saved"}`);
  } catch (error) {
    if (error instanceof Response) throw error;
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export default function MessageDetail({ loaderData, actionData }: Route.ComponentProps) {
  const { message } = loaderData;
  return (
    <main className="page message-page">
      <Link className="back-link" to="/review">← Back to review</Link>
      <header className="page-header message-header">
        <div>
          <p className="eyebrow">Source message</p>
          <h1>{message.subject}</h1>
          <p className="page-intro">From {message.senderName || message.senderEmail} · {formatDate(message.receivedAt, loaderData.timeZone)}</p>
        </div>
        <span className={`status-badge ${message.status}`}>{actionLabel(message.status)}</span>
      </header>

      {loaderData.notice && <div className="notice success">Changes saved.</div>}
      {actionData?.error && <div className="notice error">{actionData.error}</div>}

      <div className="message-layout">
        <section className="panel source-panel">
          <div className="panel-heading compact-heading"><div><p className="eyebrow">Email</p><h2>Original message</h2></div><MailIcon /></div>
          <pre className="email-body">{message.bodyText}</pre>
          <Form method="post" className="instruction-form">
            <label htmlFor="interpretationInstructions">Notes for the assistant</label>
            <textarea id="interpretationInstructions" name="interpretationInstructions" rows={3} defaultValue={message.interpretationInstructions ?? ""} placeholder="For example: This only applies to first grade." />
            <div className="form-actions split-actions">
              <button className="button secondary" name="intent" value="instructions">Save note</button>
              <button className="button text-button" name="intent" value="reprocess">Queue for reprocessing <ArrowIcon /></button>
            </div>
          </Form>
        </section>

        <section className="actions-column">
          <div className="section-title"><div><p className="eyebrow">Assistant output</p><h2>Proposed actions</h2></div><span className="count-badge">{loaderData.actions.length}</span></div>
          {loaderData.actions.length ? loaderData.actions.map((action) => (
            <ActionCard action={action} threshold={loaderData.threshold} timeZone={loaderData.timeZone} key={action.id} />
          )) : <div className="panel empty-state"><strong>No actions found</strong><p>Queue this message for reprocessing after the AI worker is connected.</p></div>}
        </section>
      </div>
    </main>
  );
}

function toInputDate(value: string | null, allDay: boolean, timeZone: string): string {
  if (!value) return "";
  if (allDay) return value.slice(0, 10);
  const parsed = DateTime.fromISO(value, { zone: timeZone });
  return parsed.isValid ? parsed.toFormat("yyyy-MM-dd'T'HH:mm") : value;
}

function ActionCard({ action, threshold, timeZone }: { action: ProposedAction; threshold: number; timeZone: string }) {
  const [allDay, setAllDay] = useState(action.allDay);
  const editable = action.status === "awaiting_review";
  if (action.status === "superseded") {
    return <article className="panel action-card muted-action"><div className="action-title"><h3>{action.title}</h3><span className="status-badge">Superseded</span></div></article>;
  }
  return (
    <article className="panel action-card">
      <div className="action-title">
        <div><span className="type-chip">{actionLabel(action.actionType)}</span><h3>{action.title}</h3></div>
        <span className={`confidence-score inline ${confidenceTone(action.confidence, threshold)}`}><strong>{Math.round(action.confidence * 100)}%</strong></span>
      </div>
      {action.ambiguityReason && <div className="ambiguity-banner"><strong>Needs context</strong><span>{action.ambiguityReason}</span></div>}
      {(action.interpretationSummary || action.sourceExcerpt) && (
        <div className="reasoning-block">
          {action.interpretationSummary && <p><strong>How this was interpreted</strong>{action.interpretationSummary}</p>}
          {action.sourceExcerpt && <p><strong>From the email</strong>“{action.sourceExcerpt}”</p>}
        </div>
      )}
      <Form method="post" className="action-form">
        <input type="hidden" name="actionId" value={action.id} />
        <div className="form-grid">
          <label>Action type<select name="actionType" defaultValue={action.actionType} disabled={!editable}>{actionTypes.map((type) => <option value={type} key={type}>{actionLabel(type)}</option>)}</select></label>
          <label>Child<input name="childName" defaultValue={action.childName ?? ""} readOnly={!editable} /></label>
          <label className="wide-field">Title<input name="title" defaultValue={action.title} readOnly={!editable} required /></label>
          <label>{allDay ? "Start date" : "Starts"}<input type={allDay ? "date" : "datetime-local"} name="startAt" defaultValue={toInputDate(action.startAt, allDay, timeZone)} readOnly={!editable} /></label>
          <label>{allDay ? "End date" : "Ends"}<input type={allDay ? "date" : "datetime-local"} name="endAt" defaultValue={toInputDate(action.endAt, allDay, timeZone)} readOnly={!editable} /></label>
          <label className="wide-field">Location<input name="location" defaultValue={action.location ?? ""} readOnly={!editable} /></label>
          <label className="wide-field">Description<textarea name="description" rows={3} defaultValue={action.description ?? ""} readOnly={!editable} /></label>
          <label>Reminders in minutes<input name="reminderOffsetsMinutes" defaultValue={action.reminderOffsetsMinutes.join(", ")} readOnly={!editable} /></label>
          <label className="check-label"><input type="checkbox" name="allDay" checked={allDay} onChange={(event) => setAllDay(event.target.checked)} disabled={!editable} />All-day event</label>
        </div>
        {editable ? (
          <div className="form-actions">
            <button className="button secondary" name="intent" value="save">Save changes</button>
            <button className="button danger-button" name="intent" value="reject">Reject</button>
            <button className="button primary" name="intent" value="approve">Approve <ArrowIcon /></button>
          </div>
        ) : <div className="readonly-note">This action is {actionLabel(action.status)} and can no longer be edited.</div>}
      </Form>
    </article>
  );
}
