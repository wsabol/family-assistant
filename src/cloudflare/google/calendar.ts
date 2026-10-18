import { GoogleApiClient } from "./http.js";

const CALENDAR_API = "https://www.googleapis.com/calendar/v3";

export interface CalendarEventResource {
  id?: string;
  htmlLink?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  reminders?: { useDefault?: boolean; overrides?: Array<{ method: "popup" | "email"; minutes: number }> };
}

export class CalendarRestClient {
  constructor(private readonly api: GoogleApiClient) {}

  getEvent(calendarId: string, eventId: string): Promise<CalendarEventResource> {
    return this.api.request("calendar", this.eventUrl(calendarId, eventId));
  }

  createEvent(calendarId: string, event: CalendarEventResource): Promise<CalendarEventResource> {
    return this.api.request("calendar", `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
  }

  updateEvent(
    calendarId: string,
    eventId: string,
    event: CalendarEventResource,
  ): Promise<CalendarEventResource> {
    return this.api.request("calendar", this.eventUrl(calendarId, eventId), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
  }

  private eventUrl(calendarId: string, eventId: string): string {
    return `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
  }
}
