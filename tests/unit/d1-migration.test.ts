import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

import { openDatabase } from "../../src/db/connection.js";
import { getMigrationsDirectory, runMigrations } from "../../src/db/migrations.js";
import { ProposedActionsRepository } from "../../src/db/repositories/proposed-actions.js";
import { exportSqliteToD1 } from "../../scripts/export-sqlite-to-d1.mjs";

const d1SchemaPaths = [
  new URL("../../d1/migrations/0001_initial.sql", import.meta.url),
  new URL("../../d1/migrations/0002_oauth_sessions.sql", import.meta.url),
];

function applyD1Schema(db: Database.Database) {
  for (const path of d1SchemaPaths) db.exec(readFileSync(path, "utf8"));
}

describe("D1 migration", () => {
  it("creates the consolidated history and push-model tables", () => {
    const db = new Database(":memory:");
    try {
      applyD1Schema(db);
      const tables = db.prepare(`
        SELECT name FROM sqlite_master
        WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
        ORDER BY name
      `).all() as Array<{ name: string }>;
      expect(tables.map((row) => row.name)).toEqual([
        "calendar_links",
        "email_filter_rules",
        "family_config",
        "gmail_sync_state",
        "health_incidents",
        "ingestion_events",
        "integration_credentials",
        "messages",
        "oauth_sessions",
        "proposed_actions",
      ]);
    } finally {
      db.close();
    }
  });

  it("exports SQLite history with IDs and relationships intact", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "family-assistant-d1-"));
    const sourcePath = join(tempDir, "source.db");
    const outputPath = join(tempDir, "history.sql");
    const source = openDatabase(sourcePath);

    try {
      runMigrations(source, getMigrationsDirectory());
      const messageResult = source.prepare(`
        INSERT INTO messages (
          gmail_message_id, gmail_thread_id, subject, sender_name, sender_email,
          received_at, body_text, raw_body_text, source_label, status,
          attempt_count, model_name, prompt_version, interpretation_instructions
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        "gmail-42",
        "thread-7",
        "O'Brien family — concert",
        "Teacher",
        "teacher@school.example",
        "2026-10-17T12:00:00Z",
        "First line\nSecond line",
        "Raw body",
        "School",
        "processed",
        1,
        "test-model",
        "v1",
        "Keep the apostrophe's meaning",
      );
      const actions = new ProposedActionsRepository(source);
      const originalId = actions.create({
        messageId: Number(messageResult.lastInsertRowid),
        actionType: "calendar_event",
        childName: "Harlee",
        title: "Choir Concert",
        startAt: "2026-10-20T18:00:00-05:00",
        endAt: null,
        allDay: false,
        location: "Auditorium",
        description: null,
        reminderOffsetsMinutes: [60],
        confidence: 1,
        ambiguityReason: null,
        interpretationSummary: null,
        sourceExcerpt: null,
        originalPayloadJson: "{}",
        status: "approved",
      });
      const updateId = actions.create({
        messageId: Number(messageResult.lastInsertRowid),
        actionType: "calendar_event",
        childName: "Harlee",
        title: "Choir Concert — updated",
        startAt: "2026-10-20T19:00:00-05:00",
        endAt: null,
        allDay: false,
        location: "Auditorium",
        description: "New time",
        reminderOffsetsMinutes: [60],
        confidence: 0.99,
        ambiguityReason: null,
        interpretationSummary: null,
        sourceExcerpt: null,
        originalPayloadJson: "{}",
        matchedActionId: originalId,
        eventRelationship: "event_update",
        status: "approved",
      });
      source.prepare(`
        INSERT INTO calendar_links (
          proposed_action_id, google_calendar_id, google_event_id, event_html_link
        ) VALUES (?, 'calendar-1', 'event-1', 'https://example.com/event/1')
      `).run(updateId);
      source.prepare(`
        INSERT INTO health_incidents (
          incident_type, status, message, first_seen_at, last_seen_at
        ) VALUES ('test', 'resolved', 'Recovered', datetime('now'), datetime('now'))
      `).run();
    } finally {
      source.close();
    }

    const exported = exportSqliteToD1(sourcePath, outputPath);
    expect(exported.counts).toEqual({
      messages: 1,
      proposed_actions: 2,
      calendar_links: 1,
      health_incidents: 1,
    });

    const destination = new Database(":memory:");
    try {
      applyD1Schema(destination);
      destination.exec(readFileSync(outputPath, "utf8"));
      expect(destination.prepare("SELECT id, subject FROM messages").get()).toEqual({
        id: 1,
        subject: "O'Brien family — concert",
      });
      expect(destination.prepare(
        "SELECT id, matched_action_id, event_relationship FROM proposed_actions WHERE id = 2",
      ).get()).toEqual({
        id: 2,
        matched_action_id: 1,
        event_relationship: "event_update",
      });
      expect(destination.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    } finally {
      destination.close();
    }

    writeFileSync(join(tempDir, "existing.sql"), "do not replace", "utf8");
    expect(() => exportSqliteToD1(sourcePath, join(tempDir, "existing.sql"))).toThrow();
    expect(readFileSync(join(tempDir, "existing.sql"), "utf8")).toBe("do not replace");
  });
});
