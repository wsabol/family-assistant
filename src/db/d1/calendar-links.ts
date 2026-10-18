import type { CalendarLink } from "../../domain/proposed-action.js";
import {
  mapCalendarLinkRow,
  type CalendarLinkRow,
} from "../repositories/calendar-links.js";
import { insertedId, type D1DatabaseLike } from "./client.js";

export interface CalendarHistoryItem extends CalendarLink {
  actionTitle: string;
  actionType: string;
  childName: string | null;
  startAt: string | null;
  sourceSubject: string;
}

export class D1CalendarLinksRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async existsForAction(proposedActionId: number): Promise<boolean> {
    return (await this.db.prepare(
      "SELECT 1 AS found FROM calendar_links WHERE proposed_action_id = ? LIMIT 1",
    ).bind(proposedActionId).first<{ found: number }>()) !== null;
  }

  async findByActionId(proposedActionId: number): Promise<CalendarLink | null> {
    const row = await this.db.prepare(
      "SELECT * FROM calendar_links WHERE proposed_action_id = ?",
    ).bind(proposedActionId).first<CalendarLinkRow>();
    return row ? mapCalendarLinkRow(row) : null;
  }

  async create(
    proposedActionId: number,
    googleCalendarId: string,
    googleEventId: string,
    eventHtmlLink: string | null,
  ): Promise<number> {
    const result = await this.db.prepare(`
      INSERT INTO calendar_links (
        proposed_action_id, google_calendar_id, google_event_id, event_html_link
      ) VALUES (?, ?, ?, ?)
    `).bind(
      proposedActionId,
      googleCalendarId,
      googleEventId,
      eventHtmlLink,
    ).run();
    return insertedId(result);
  }

  async listRecent(limit = 20): Promise<CalendarLink[]> {
    const { results } = await this.db.prepare(
      "SELECT * FROM calendar_links ORDER BY created_at DESC LIMIT ?",
    ).bind(limit).all<CalendarLinkRow>();
    return results.map(mapCalendarLinkRow);
  }

  async listHistory(limit = 100): Promise<CalendarHistoryItem[]> {
    const { results } = await this.db.prepare(`
      SELECT cl.*, pa.title AS action_title, pa.action_type, pa.child_name,
             pa.start_at, m.subject AS source_subject
      FROM calendar_links cl
      JOIN proposed_actions pa ON pa.id = cl.proposed_action_id
      JOIN messages m ON m.id = pa.message_id
      ORDER BY cl.created_at DESC
      LIMIT ?
    `).bind(limit).all<CalendarLinkRow & {
      action_title: string;
      action_type: string;
      child_name: string | null;
      start_at: string | null;
      source_subject: string;
    }>();
    return results.map((row) => ({
      ...mapCalendarLinkRow(row),
      actionTitle: row.action_title,
      actionType: row.action_type,
      childName: row.child_name,
      startAt: row.start_at,
      sourceSubject: row.source_subject,
    }));
  }
}
