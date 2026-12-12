import type {
  EventRelationship,
  ProposedAction,
  ProposedActionStatus,
  ProposedActionType,
} from "../../domain/proposed-action.js";

export interface ProposedActionRow {
  id: number;
  message_id: number;
  action_type: ProposedActionType;
  child_name: string | null;
  title: string;
  start_at: string | null;
  end_at: string | null;
  all_day: number;
  location: string | null;
  description: string | null;
  reminder_offsets_minutes: string;
  confidence: number;
  ambiguity_reason: string | null;
  interpretation_summary: string | null;
  source_excerpt: string | null;
  matched_action_id: number | null;
  event_relationship: EventRelationship | null;
  dedupe_reasoning: string | null;
  dedupe_confidence: number | null;
  original_payload_json: string;
  approved_payload_json: string | null;
  status: ProposedActionStatus;
  created_at: string;
  reviewed_at: string | null;
  completed_at: string | null;
}

export function mapProposedActionRow(row: ProposedActionRow): ProposedAction {
  return {
    id: row.id,
    messageId: row.message_id,
    actionType: row.action_type,
    childName: row.child_name,
    title: row.title,
    startAt: row.start_at,
    endAt: row.end_at,
    allDay: row.all_day === 1,
    location: row.location,
    description: row.description,
    reminderOffsetsMinutes: JSON.parse(row.reminder_offsets_minutes) as number[],
    confidence: row.confidence,
    ambiguityReason: row.ambiguity_reason,
    interpretationSummary: row.interpretation_summary,
    sourceExcerpt: row.source_excerpt,
    matchedActionId: row.matched_action_id,
    eventRelationship: row.event_relationship,
    dedupeReasoning: row.dedupe_reasoning,
    dedupeConfidence: row.dedupe_confidence,
    originalPayloadJson: row.original_payload_json,
    approvedPayloadJson: row.approved_payload_json,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    completedAt: row.completed_at,
  };
}

export interface CreateProposedActionInput {
  messageId: number;
  actionType: ProposedActionType;
  childName: string | null;
  title: string;
  startAt: string | null;
  endAt: string | null;
  allDay: boolean;
  location: string | null;
  description: string | null;
  reminderOffsetsMinutes: number[];
  confidence: number;
  ambiguityReason: string | null;
  interpretationSummary: string | null;
  sourceExcerpt: string | null;
  originalPayloadJson: string;
  matchedActionId?: number | null;
  eventRelationship?: EventRelationship | null;
  dedupeReasoning?: string | null;
  dedupeConfidence?: number | null;
  status?: "awaiting_review" | "approved";
}

export interface CalendarMemoryCandidate {
  action: ProposedAction;
  sourceSubject: string;
  googleCalendarId: string;
  googleEventId: string;
  eventHtmlLink: string | null;
}

export interface ApprovedActionPayload {
  actionType: ProposedActionType;
  childName: string | null;
  title: string;
  startAt: string | null;
  endAt: string | null;
  allDay: boolean;
  location: string | null;
  description: string | null;
  reminderOffsetsMinutes: number[];
}
