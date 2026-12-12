import type { CloudFamilyConfig } from "../../domain/family-config.js";
import type {
  ProposedAction,
  ProposedActionStatus,
} from "../../domain/proposed-action.js";
import {
  mapProposedActionRow,
  type ApprovedActionPayload,
  type CalendarMemoryCandidate,
  type CreateProposedActionInput,
  type ProposedActionRow,
} from "../repositories/proposed-actions.js";
import {
  changedRows,
  insertedId,
  type D1DatabaseLike,
} from "./client.js";

function payloadValues(payload: ApprovedActionPayload) {
  return [
    payload.actionType,
    payload.childName,
    payload.title,
    payload.startAt,
    payload.endAt,
    payload.allDay ? 1 : 0,
    payload.location,
    payload.description,
    JSON.stringify(payload.reminderOffsetsMinutes),
    JSON.stringify(payload),
  ] as const;
}

export class D1ProposedActionsRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async create(input: CreateProposedActionInput): Promise<number> {
    const status = input.status ?? "awaiting_review";
    const approvedPayload = status === "approved" ? JSON.stringify({
      actionType: input.actionType,
      childName: input.childName,
      title: input.title,
      startAt: input.startAt,
      endAt: input.endAt,
      allDay: input.allDay,
      location: input.location,
      description: input.description,
      reminderOffsetsMinutes: input.reminderOffsetsMinutes,
    }) : null;
    const result = await this.db.prepare(`
      INSERT INTO proposed_actions (
        message_id, action_type, child_name, title, start_at, end_at, all_day,
        location, description, reminder_offsets_minutes, confidence,
        ambiguity_reason, interpretation_summary, source_excerpt, matched_action_id,
        event_relationship, dedupe_reasoning, dedupe_confidence,
        original_payload_json, approved_payload_json, status, reviewed_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        CASE WHEN ? = 'approved' THEN datetime('now') ELSE NULL END
      )
    `).bind(
      input.messageId,
      input.actionType,
      input.childName,
      input.title,
      input.startAt,
      input.endAt,
      input.allDay ? 1 : 0,
      input.location,
      input.description,
      JSON.stringify(input.reminderOffsetsMinutes),
      input.confidence,
      input.ambiguityReason,
      input.interpretationSummary,
      input.sourceExcerpt,
      input.matchedActionId ?? null,
      input.eventRelationship ?? null,
      input.dedupeReasoning ?? null,
      input.dedupeConfidence ?? null,
      input.originalPayloadJson,
      approvedPayload,
      status,
      status,
    ).run();
    return insertedId(result);
  }

  async findById(id: number): Promise<ProposedAction | null> {
    const row = await this.db.prepare("SELECT * FROM proposed_actions WHERE id = ?")
      .bind(id).first<ProposedActionRow>();
    return row ? mapProposedActionRow(row) : null;
  }

  async listCalendarMemoryCandidates(
    startAt: string | null,
    childName: string | null,
    limit = 30,
  ): Promise<CalendarMemoryCandidate[]> {
    const { results } = await this.db.prepare(`
      SELECT pa.*, m.subject AS source_subject,
             cl.google_calendar_id, cl.google_event_id, cl.event_html_link
      FROM proposed_actions pa
      JOIN messages m ON m.id = pa.message_id
      JOIN calendar_links cl ON cl.proposed_action_id = pa.id
      WHERE pa.status = 'completed'
      ORDER BY
        CASE WHEN ? IS NOT NULL AND LOWER(pa.child_name) = LOWER(?) THEN 0 ELSE 1 END,
        CASE WHEN ? IS NOT NULL AND pa.start_at IS NOT NULL
          THEN ABS(julianday(pa.start_at) - julianday(?)) ELSE 999999 END,
        pa.completed_at DESC
      LIMIT ?
    `).bind(childName, childName, startAt, startAt, limit).all<ProposedActionRow & {
      source_subject: string;
      google_calendar_id: string;
      google_event_id: string;
      event_html_link: string | null;
    }>();

    const uniqueByEvent = new Map<string, CalendarMemoryCandidate>();
    for (const row of results) {
      if (!uniqueByEvent.has(row.google_event_id)) {
        uniqueByEvent.set(row.google_event_id, {
          action: mapProposedActionRow(row),
          sourceSubject: row.source_subject,
          googleCalendarId: row.google_calendar_id,
          googleEventId: row.google_event_id,
          eventHtmlLink: row.event_html_link,
        });
      }
    }
    return [...uniqueByEvent.values()];
  }

  async listByMessageId(messageId: number): Promise<ProposedAction[]> {
    const { results } = await this.db.prepare(
      "SELECT * FROM proposed_actions WHERE message_id = ? ORDER BY id ASC",
    ).bind(messageId).all<ProposedActionRow>();
    return results.map(mapProposedActionRow);
  }

  async listByStatus(status: ProposedActionStatus): Promise<ProposedAction[]> {
    const { results } = await this.db.prepare(
      "SELECT * FROM proposed_actions WHERE status = ? ORDER BY created_at ASC",
    ).bind(status).all<ProposedActionRow>();
    return results.map(mapProposedActionRow);
  }

  async listAwaitingReviewSorted(family?: CloudFamilyConfig): Promise<ProposedAction[]> {
    const actions = await this.listByStatus("awaiting_review");
    actions.sort((a, b) => a.confidence - b.confidence || a.createdAt.localeCompare(b.createdAt));
    const priorityTypes = family?.reviewHints?.priorityActionTypes ?? [];
    if (priorityTypes.length === 0) return actions;
    return actions.sort((a, b) => {
      const priority = Number(priorityTypes.includes(b.actionType)) - Number(priorityTypes.includes(a.actionType));
      return priority || a.confidence - b.confidence;
    });
  }

  async countByStatus(): Promise<Record<ProposedActionStatus, number>> {
    const { results } = await this.db.prepare(
      "SELECT status, COUNT(*) AS count FROM proposed_actions GROUP BY status",
    ).all<{ status: ProposedActionStatus; count: number }>();
    return Object.fromEntries(results.map((row) => [row.status, row.count])) as Record<ProposedActionStatus, number>;
  }

  async supersedeForMessage(messageId: number): Promise<number> {
    return changedRows(await this.db.prepare(`
      UPDATE proposed_actions SET status = 'superseded'
      WHERE message_id = ? AND status IN ('awaiting_review', 'approved')
    `).bind(messageId).run());
  }

  async updateDraft(id: number, payload: ApprovedActionPayload): Promise<void> {
    await this.updatePayload(id, payload, "awaiting_review", false);
  }

  async approve(id: number, payload: ApprovedActionPayload): Promise<void> {
    await this.updatePayload(id, payload, "awaiting_review", true);
  }

  async setResolvedPayload(id: number, payload: ApprovedActionPayload): Promise<void> {
    await this.updatePayload(id, payload, "writing", false);
  }

  private async updatePayload(
    id: number,
    payload: ApprovedActionPayload,
    currentStatus: "awaiting_review" | "writing",
    approve: boolean,
  ): Promise<void> {
    await this.db.prepare(`
      UPDATE proposed_actions
      SET action_type = ?, child_name = ?, title = ?, start_at = ?, end_at = ?,
          all_day = ?, location = ?, description = ?, reminder_offsets_minutes = ?,
          approved_payload_json = ?${approve ? ", status = 'approved', reviewed_at = datetime('now')" : ""}
      WHERE id = ? AND status = ?
    `).bind(...payloadValues(payload), id, currentStatus).run();
  }

  async reject(id: number): Promise<void> {
    await this.db.prepare(`
      UPDATE proposed_actions SET status = 'rejected', reviewed_at = datetime('now')
      WHERE id = ? AND status = 'awaiting_review'
    `).bind(id).run();
  }

  async claimApproved(): Promise<ProposedAction | null> {
    const row = await this.db.prepare(`
      UPDATE proposed_actions
      SET status = 'writing'
      WHERE id = (
        SELECT pa.id FROM proposed_actions pa
        LEFT JOIN calendar_links cl ON cl.proposed_action_id = pa.id
        WHERE pa.status = 'approved' AND cl.id IS NULL
        ORDER BY pa.reviewed_at ASC LIMIT 1
      ) AND status = 'approved'
      RETURNING *
    `).first<ProposedActionRow>();
    return row ? mapProposedActionRow(row) : null;
  }

  async markCompleted(id: number): Promise<void> {
    await this.db.prepare(`
      UPDATE proposed_actions SET status = 'completed', completed_at = datetime('now')
      WHERE id = ?
    `).bind(id).run();
  }

  async markFailed(id: number): Promise<void> {
    await this.db.prepare("UPDATE proposed_actions SET status = 'failed' WHERE id = ?")
      .bind(id).run();
  }

  async recoverStaleWriting(staleMinutes: number): Promise<number> {
    return changedRows(await this.db.prepare(`
      UPDATE proposed_actions SET status = 'approved'
      WHERE status = 'writing' AND reviewed_at IS NOT NULL
        AND reviewed_at < datetime('now', '-' || ? || ' minutes')
    `).bind(staleMinutes).run());
  }
}
