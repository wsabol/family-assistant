import type { Message, MessageStatus } from "../../domain/message.js";
import {
  mapMessageRow,
  type InsertMessageInput,
  type MessageRow,
} from "../repositories/messages.js";
import {
  changedRows,
  insertedId,
  type D1DatabaseLike,
} from "./client.js";

export interface ReviewInboxItem {
  message: Message;
  actionCount: number;
  awaitingCount: number;
  lowestConfidence: number;
  hasAmbiguity: boolean;
}

export class D1MessagesRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async existsByGmailId(gmailMessageId: string): Promise<boolean> {
    return (await this.db.prepare(
      "SELECT 1 AS found FROM messages WHERE gmail_message_id = ? LIMIT 1",
    ).bind(gmailMessageId).first<{ found: number }>()) !== null;
  }

  async insert(input: InsertMessageInput): Promise<number> {
    const result = await this.db.prepare(`
      INSERT INTO messages (
        gmail_message_id, gmail_thread_id, subject, sender_name, sender_email,
        received_at, body_text, raw_body_text, source_label, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')
    `).bind(
      input.gmailMessageId,
      input.gmailThreadId,
      input.subject,
      input.senderName,
      input.senderEmail,
      input.receivedAt,
      input.bodyText,
      input.rawBodyText,
      input.sourceLabel,
    ).run();
    return insertedId(result);
  }

  async findById(id: number): Promise<Message | null> {
    const row = await this.db.prepare("SELECT * FROM messages WHERE id = ?")
      .bind(id).first<MessageRow>();
    return row ? mapMessageRow(row) : null;
  }

  async listRecent(limit = 50): Promise<Message[]> {
    const { results } = await this.db.prepare(
      "SELECT * FROM messages ORDER BY received_at DESC LIMIT ?",
    ).bind(limit).all<MessageRow>();
    return results.map(mapMessageRow);
  }

  async listReviewInbox(limit = 100): Promise<ReviewInboxItem[]> {
    const { results } = await this.db.prepare(`
      SELECT m.*,
        COUNT(pa.id) AS action_count,
        SUM(CASE WHEN pa.status = 'awaiting_review' THEN 1 ELSE 0 END) AS awaiting_count,
        MIN(CASE WHEN pa.status = 'awaiting_review' THEN pa.confidence END) AS lowest_confidence,
        MAX(CASE WHEN pa.status = 'awaiting_review' AND (
          pa.action_type = 'needs_review' OR pa.ambiguity_reason IS NOT NULL
        ) THEN 1 ELSE 0 END) AS has_ambiguity
      FROM messages m
      JOIN proposed_actions pa ON pa.message_id = m.id
      GROUP BY m.id
      HAVING awaiting_count > 0
      ORDER BY m.received_at DESC
      LIMIT ?
    `).bind(limit).all<MessageRow & {
      action_count: number;
      awaiting_count: number;
      lowest_confidence: number;
      has_ambiguity: number;
    }>();
    return results.map((row) => ({
      message: mapMessageRow(row),
      actionCount: row.action_count,
      awaitingCount: row.awaiting_count,
      lowestConfidence: row.lowest_confidence,
      hasAmbiguity: row.has_ambiguity === 1,
    }));
  }

  async countByStatus(): Promise<Record<MessageStatus, number>> {
    const { results } = await this.db.prepare(
      "SELECT status, COUNT(*) AS count FROM messages GROUP BY status",
    ).all<{ status: MessageStatus; count: number }>();
    const counts: Record<MessageStatus, number> = {
      queued: 0,
      processing: 0,
      processed: 0,
      failed: 0,
    };
    for (const row of results) counts[row.status] = row.count;
    return counts;
  }

  async recoverStaleProcessing(staleMinutes: number): Promise<number> {
    const result = await this.db.prepare(`
      UPDATE messages
      SET status = 'queued', updated_at = datetime('now')
      WHERE status = 'processing'
        AND updated_at < datetime('now', '-' || ? || ' minutes')
    `).bind(staleMinutes).run();
    return changedRows(result);
  }

  async claimNextQueued(): Promise<Message | null> {
    const row = await this.db.prepare(`
      UPDATE messages
      SET status = 'processing',
          attempt_count = attempt_count + 1,
          updated_at = datetime('now')
      WHERE id = (
        SELECT id FROM messages WHERE status = 'queued'
        ORDER BY received_at ASC LIMIT 1
      ) AND status = 'queued'
      RETURNING *
    `).first<MessageRow>();
    return row ? mapMessageRow(row) : null;
  }

  async markProcessed(id: number, modelName: string, promptVersion: string): Promise<void> {
    await this.db.prepare(`
      UPDATE messages
      SET status = 'processed', model_name = ?, prompt_version = ?,
          last_error = NULL, updated_at = datetime('now')
      WHERE id = ?
    `).bind(modelName, promptVersion, id).run();
  }

  async markFailed(id: number, error: string): Promise<void> {
    await this.db.prepare(`
      UPDATE messages
      SET status = 'failed', last_error = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(error, id).run();
  }

  async resetForReprocess(id: number): Promise<void> {
    await this.db.prepare(`
      UPDATE messages
      SET status = 'queued', last_error = NULL, model_name = NULL,
          prompt_version = NULL, updated_at = datetime('now')
      WHERE id = ?
    `).bind(id).run();
  }

  async setInterpretationInstructions(id: number, instructions: string | null): Promise<void> {
    await this.db.prepare(`
      UPDATE messages
      SET interpretation_instructions = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(instructions, id).run();
  }
}
