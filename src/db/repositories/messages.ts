import type { Message, MessageStatus } from "../../domain/message.js";

export interface MessageRow {
  id: number;
  gmail_message_id: string;
  gmail_thread_id: string | null;
  subject: string;
  sender_name: string | null;
  sender_email: string;
  received_at: string;
  body_text: string;
  raw_body_text: string | null;
  source_label: string;
  status: MessageStatus;
  attempt_count: number;
  last_error: string | null;
  model_name: string | null;
  prompt_version: string | null;
  interpretation_instructions: string | null;
  created_at: string;
  updated_at: string;
}

export function mapMessageRow(row: MessageRow): Message {
  return {
    id: row.id,
    gmailMessageId: row.gmail_message_id,
    gmailThreadId: row.gmail_thread_id,
    subject: row.subject,
    senderName: row.sender_name,
    senderEmail: row.sender_email,
    receivedAt: row.received_at,
    bodyText: row.body_text,
    rawBodyText: row.raw_body_text,
    sourceLabel: row.source_label,
    status: row.status,
    attemptCount: row.attempt_count,
    lastError: row.last_error,
    modelName: row.model_name,
    promptVersion: row.prompt_version,
    interpretationInstructions: row.interpretation_instructions,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface InsertMessageInput {
  gmailMessageId: string;
  gmailThreadId: string | null;
  subject: string;
  senderName: string | null;
  senderEmail: string;
  receivedAt: string;
  bodyText: string;
  rawBodyText: string;
  sourceLabel: string;
}
