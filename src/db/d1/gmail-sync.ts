import {
  changedRows,
  insertedId,
  type D1DatabaseLike,
} from "./client.js";

export interface GmailSyncState {
  emailAddress: string;
  lastHistoryId: string | null;
  watchExpiration: string | null;
  lastNotificationAt: string | null;
  updatedAt: string;
}

interface GmailSyncStateRow {
  email_address: string;
  last_history_id: string | null;
  watch_expiration: string | null;
  last_notification_at: string | null;
  updated_at: string;
}

function mapSyncState(row: GmailSyncStateRow): GmailSyncState {
  return {
    emailAddress: row.email_address,
    lastHistoryId: row.last_history_id,
    watchExpiration: row.watch_expiration,
    lastNotificationAt: row.last_notification_at,
    updatedAt: row.updated_at,
  };
}

export class D1GmailSyncRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async getState(emailAddress: string): Promise<GmailSyncState | null> {
    const row = await this.db.prepare(
      "SELECT * FROM gmail_sync_state WHERE email_address = ? COLLATE NOCASE",
    ).bind(emailAddress).first<GmailSyncStateRow>();
    return row ? mapSyncState(row) : null;
  }

  async saveWatch(
    emailAddress: string,
    lastHistoryId: string,
    watchExpiration: string,
  ): Promise<void> {
    await this.db.prepare(`
      INSERT INTO gmail_sync_state (
        email_address, last_history_id, watch_expiration, updated_at
      ) VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(email_address) DO UPDATE SET
        last_history_id = excluded.last_history_id,
        watch_expiration = excluded.watch_expiration,
        updated_at = excluded.updated_at
    `).bind(emailAddress, lastHistoryId, watchExpiration).run();
  }

  async recordNotification(
    providerEventId: string,
    emailAddress: string,
    historyId: string | null,
  ): Promise<number | null> {
    const result = await this.db.prepare(`
      INSERT OR IGNORE INTO ingestion_events (
        provider, provider_event_id, email_address, history_id, status
      ) VALUES ('gmail', ?, ?, ?, 'pending')
    `).bind(providerEventId, emailAddress, historyId).run();
    if (changedRows(result) === 0) return null;

    await this.db.prepare(`
      INSERT INTO gmail_sync_state (
        email_address, last_history_id, last_notification_at, updated_at
      ) VALUES (?, ?, datetime('now'), datetime('now'))
      ON CONFLICT(email_address) DO UPDATE SET
        last_notification_at = excluded.last_notification_at,
        updated_at = excluded.updated_at
    `).bind(emailAddress, historyId).run();
    return insertedId(result);
  }

  async markEventProcessed(id: number, historyId: string | null): Promise<void> {
    await this.db.prepare(`
      UPDATE ingestion_events
      SET status = 'processed', history_id = COALESCE(?, history_id),
          processed_at = datetime('now'), last_error = NULL
      WHERE id = ?
    `).bind(historyId, id).run();
  }

  async markEventFailed(id: number, error: string): Promise<void> {
    await this.db.prepare(`
      UPDATE ingestion_events
      SET status = 'failed', attempt_count = attempt_count + 1, last_error = ?
      WHERE id = ?
    `).bind(error, id).run();
  }
}
