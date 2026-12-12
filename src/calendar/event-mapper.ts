import type { Message } from "../domain/message.js";
import type { ProposedAction } from "../domain/proposed-action.js";
import type { ApprovedActionPayload } from "../db/repositories/proposed-actions.js";
import type { CloudFamilyConfig } from "../domain/family-config.js";

export function actionToApprovedPayload(
  action: ProposedAction,
): ApprovedActionPayload {
  if (action.approvedPayloadJson) {
    return JSON.parse(action.approvedPayloadJson) as ApprovedActionPayload;
  }

  return {
    actionType: action.actionType,
    childName: action.childName,
    title: action.title,
    startAt: action.startAt,
    endAt: action.endAt,
    allDay: action.allDay,
    location: action.location,
    description: action.description,
    reminderOffsetsMinutes: action.reminderOffsetsMinutes,
  };
}

export function mergeEventUpdatePayload(
  previous: ApprovedActionPayload,
  update: ApprovedActionPayload,
): ApprovedActionPayload {
  const startChanged =
    update.startAt !== null && update.startAt !== previous.startAt;

  return {
    actionType: update.actionType,
    childName: update.childName ?? previous.childName,
    title: update.title || previous.title,
    startAt: update.startAt ?? previous.startAt,
    endAt: update.endAt ?? (startChanged ? null : previous.endAt),
    allDay: update.startAt === null ? previous.allDay : update.allDay,
    location: update.location ?? previous.location,
    description: update.description ?? previous.description,
    reminderOffsetsMinutes:
      update.reminderOffsetsMinutes.length > 0
        ? update.reminderOffsetsMinutes
        : previous.reminderOffsetsMinutes,
  };
}

export function describeEventRevision(
  previous: ApprovedActionPayload,
  update: ApprovedActionPayload,
): string {
  const changes: string[] = [];

  if (previous.title !== update.title) {
    changes.push(`Title changed from "${previous.title}" to "${update.title}".`);
  }
  if (previous.startAt !== update.startAt) {
    changes.push(`Start changed from ${previous.startAt ?? "unspecified"} to ${update.startAt ?? "unspecified"}.`);
  }
  if (previous.endAt !== update.endAt) {
    changes.push(`End changed from ${previous.endAt ?? "unspecified"} to ${update.endAt ?? "unspecified"}.`);
  }
  if (previous.location !== update.location) {
    changes.push(`Location changed from ${previous.location ?? "unspecified"} to ${update.location ?? "unspecified"}.`);
  }
  if (previous.description !== update.description && update.description) {
    changes.push(`Details updated: ${update.description}`);
  }

  return changes.join(" ") || "Event details confirmed by a new source message.";
}

export function prependEventRevision(
  description: string,
  date: string,
  revision: string,
): string {
  return `UPDATE ${date}:\n${revision}\n\n${description}`;
}

export function formatEventTitle(
  payload: ApprovedActionPayload,
): string {
  const childPrefix = payload.childName ? `${payload.childName} ` : "";

  switch (payload.actionType) {
    case "school_closure":
      return payload.title;
    default:
      if (payload.title.toLowerCase().startsWith(payload.childName?.toLowerCase() ?? "")) {
        return payload.title;
      }
      return `${childPrefix}${payload.title}`.trim();
  }
}

export function buildEventDescription(
  payload: ApprovedActionPayload,
  message: Message,
): string {
  const detailLines = (payload.description ?? payload.title)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const headerLines = payload.childName ? [`For: ${payload.childName}`] : [];
  const footerLines = [
    `Gmail: ${buildGmailMessageUrl(message.gmailMessageId)}`,
    "Created by Chaos Coordinator.",
  ];

  return joinDescriptionSections(headerLines, detailLines, footerLines);
}

export function buildGmailMessageUrl(gmailMessageId: string): string {
  return `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(gmailMessageId)}`;
}

export function mergeEventDescriptions(
  existingDescription: string | null | undefined,
  incomingDescription: string,
): string {
  const existing = splitDescription(existingDescription ?? "");
  const incoming = splitDescription(incomingDescription);
  const detailLines = uniqueLines([...existing.details, ...incoming.details]);
  const gmailLines = uniqueLines([...existing.gmailLines, ...incoming.gmailLines]);

  return joinDescriptionSections(
    detailLines,
    [...gmailLines, "Created by Chaos Coordinator."],
  );
}

function joinDescriptionSections(...sections: string[][]): string {
  return sections
    .filter((section) => section.length > 0)
    .map((section) => section.join("\n"))
    .join("\n\n");
}

function splitDescription(description: string): {
  details: string[];
  gmailLines: string[];
} {
  const details: string[] = [];
  const gmailLines: string[] = [];

  for (const line of description.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed === "Created by Chaos Coordinator.") {
      continue;
    }
    if (trimmed === "Created by Family Executive Assistant.") {
      continue;
    }
    if (trimmed.startsWith("Gmail: ")) {
      gmailLines.push(trimmed);
      continue;
    }
    if (trimmed.startsWith("Gmail message ID: ")) {
      gmailLines.push(
        `Gmail: ${buildGmailMessageUrl(trimmed.slice("Gmail message ID: ".length))}`,
      );
      continue;
    }
    details.push(trimmed);
  }

  return { details, gmailLines };
}

function uniqueLines(lines: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const line of lines) {
    const key = line.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(line);
  }

  return unique;
}

export function resolveReminderMinutes(
  payload: ApprovedActionPayload,
  family: CloudFamilyConfig,
): number[] {
  if (payload.reminderOffsetsMinutes.length > 0) {
    return payload.reminderOffsetsMinutes;
  }

  return payload.allDay
    ? family.defaultAllDayReminderMinutes
    : family.defaultTimedEventReminderMinutes;
}

export function computeEndAt(
  payload: ApprovedActionPayload,
  family: CloudFamilyConfig,
): string | null {
  if (payload.endAt) {
    return payload.endAt;
  }

  if (!payload.startAt || payload.allDay) {
    return payload.startAt;
  }

  const start = new Date(payload.startAt);
  start.setMinutes(
    start.getMinutes() + family.defaultEventDurationMinutes,
  );
  return start.toISOString();
}

export interface GoogleCalendarEventInput {
  summary: string;
  description: string;
  location?: string;
  attendees?: never;
  conferenceData?: never;
  hangoutLink?: never;
  start: { dateTime?: string; date?: string; timeZone?: string };
  end: { dateTime?: string; date?: string; timeZone?: string };
  reminders?: {
    useDefault: boolean;
    overrides?: Array<{ method: "popup" | "email"; minutes: number }>;
  };
}

export function mapToGoogleEvent(
  payload: ApprovedActionPayload,
  message: Message,
  family: CloudFamilyConfig,
): GoogleCalendarEventInput {
  const summary = formatEventTitle(payload);
  const description = buildEventDescription(payload, message);
  const endAt = computeEndAt(payload, family);
  const reminders = resolveReminderMinutes(payload, family);

  if (!payload.startAt) {
    throw new Error("Approved action is missing startAt");
  }

  const event: GoogleCalendarEventInput = {
    summary,
    description,
    reminders: {
      useDefault: false,
      overrides: reminders.map((minutes) => ({
        method: "popup" as const,
        minutes,
      })),
    },
    start: { dateTime: payload.startAt, timeZone: family.timezone },
    end: { dateTime: payload.startAt, timeZone: family.timezone },
  };

  if (payload.location) {
    event.location = payload.location;
  }

  if (payload.allDay) {
    const startDate = payload.startAt.slice(0, 10);
    let endDate = endAt ? endAt.slice(0, 10) : startDate;

    if (endDate <= startDate) {
      const nextDay = new Date(`${startDate}T00:00:00`);
      nextDay.setDate(nextDay.getDate() + 1);
      endDate = nextDay.toISOString().slice(0, 10);
    }

    event.start = { date: startDate, timeZone: family.timezone };
    event.end = { date: endDate, timeZone: family.timezone };
  } else {
    event.start = {
      dateTime: payload.startAt,
      timeZone: family.timezone,
    };
    event.end = {
      dateTime: endAt ?? payload.startAt,
      timeZone: family.timezone,
    };
  }

  return event;
}

export function isCalendarWritableAction(
  payload: ApprovedActionPayload,
): boolean {
  return (
    payload.actionType !== "informational" &&
    payload.actionType !== "needs_review" &&
    payload.startAt !== null
  );
}
