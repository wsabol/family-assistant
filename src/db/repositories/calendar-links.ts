import type { CalendarLink } from "../../domain/proposed-action.js";

export interface CalendarLinkRow {
  id: number;
  proposed_action_id: number;
  google_calendar_id: string;
  google_event_id: string;
  event_html_link: string | null;
  created_at: string;
}

export function mapCalendarLinkRow(row: CalendarLinkRow): CalendarLink {
  return {
    id: row.id,
    proposedActionId: row.proposed_action_id,
    googleCalendarId: row.google_calendar_id,
    googleEventId: row.google_event_id,
    eventHtmlLink: row.event_html_link,
    createdAt: row.created_at,
  };
}
