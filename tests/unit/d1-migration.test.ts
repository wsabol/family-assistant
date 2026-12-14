import { readFileSync } from "node:fs";

import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

const d1SchemaPaths = [
  new URL("../../d1/migrations/0001_initial.sql", import.meta.url),
  new URL("../../d1/migrations/0002_oauth_sessions.sql", import.meta.url),
  new URL("../../d1/migrations/0003_family_workspace.sql", import.meta.url),
];

function applyD1Schema(db: Database.Database) {
  for (const path of d1SchemaPaths) db.exec(readFileSync(path, "utf8"));
}

describe("D1 migration", () => {
  it("preserves existing family data while invalidating unbound OAuth requests", () => {
    const db = new Database(":memory:");
    try {
      for (const path of d1SchemaPaths.slice(0, 2)) db.exec(readFileSync(path, "utf8"));
      db.exec(`
        INSERT INTO family_config (id, config_json) VALUES (1, '{"existing":true}');
        INSERT INTO integration_credentials (provider, encrypted_payload, initialization_vector)
          VALUES ('gmail', 'existing-encrypted-token', 'iv');
        INSERT INTO oauth_sessions (state_hash, service, code_verifier, redirect_uri, expires_at)
          VALUES ('old-state', 'gmail', 'verifier', 'https://app.example/callback', datetime('now', '+10 minutes'));
      `);
      db.exec(readFileSync(d1SchemaPaths[2], "utf8"));
      expect(db.prepare("SELECT config_json FROM family_config").get()).toEqual({ config_json: '{"existing":true}' });
      expect(db.prepare("SELECT encrypted_payload FROM integration_credentials").get())
        .toEqual({ encrypted_payload: "existing-encrypted-token" });
      expect(db.prepare("SELECT * FROM oauth_sessions").all()).toEqual([]);
      expect(db.prepare("SELECT * FROM family_workspace").all()).toEqual([]);
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("removes Gmail authorization and preserves Calendar authorization and message history", () => {
    const db = new Database(":memory:");
    try {
      applyD1Schema(db);
      db.exec(`
        INSERT INTO integration_credentials (provider, encrypted_payload, initialization_vector)
          VALUES ('gmail', 'old-gmail-token', 'iv'), ('calendar', 'calendar-token', 'iv');
        INSERT INTO oauth_sessions
          (state_hash, service, code_verifier, redirect_uri, expires_at, browser_session_hash)
          VALUES
            ('gmail-state', 'gmail', 'verifier', 'https://app.example/callback', datetime('now', '+10 minutes'), 'browser'),
            ('calendar-state', 'calendar', 'verifier', 'https://app.example/callback', datetime('now', '+10 minutes'), 'browser');
        INSERT INTO messages (gmail_message_id, subject, sender_email, received_at, body_text, source_label, status)
          VALUES ('message-1', 'School post', 'teacher@example.com', datetime('now'), 'Archived content', 'School', 'processed');
      `);
      db.exec(readFileSync(new URL("../../d1/migrations/0005_remove_gmail_oauth.sql", import.meta.url), "utf8"));
      expect(db.prepare("SELECT provider FROM integration_credentials").all()).toEqual([{ provider: "calendar" }]);
      expect(db.prepare("SELECT service FROM oauth_sessions").all()).toEqual([{ service: "calendar" }]);
      expect(db.prepare("SELECT gmail_message_id FROM messages").all()).toEqual([{ gmail_message_id: "message-1" }]);
    } finally {
      db.close();
    }
  });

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
        "family_workspace",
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

  it("adds ParentSquare frontend state without coupling it to imported event rows", () => {
    const db = new Database(":memory:");
    try {
      applyD1Schema(db);
      db.exec(readFileSync(new URL("../../d1/migrations/0004_parentsquare.sql", import.meta.url), "utf8"));
      db.exec("INSERT INTO ps_students VALUES (1, '{\"id\":1,\"name\":\"Avery\"}'); INSERT INTO ps_posts VALUES ('post-1', 'hash', NULL, 'general', '{}')");
      db.exec(readFileSync(new URL("../../d1/migrations/0006_frontend_experience.sql", import.meta.url), "utf8"));
      db.exec(`
        INSERT INTO ps_child_settings (student_id, display_name, short_label, color) VALUES (1, 'Ave', 'A', '#123456');
        INSERT INTO ps_task_state (post_id, event_ordinal, status) VALUES ('post-1', 7, 'dismissed');
      `);
      expect(db.prepare("SELECT display_name, short_label, color FROM ps_child_settings").get())
        .toEqual({ display_name: "Ave", short_label: "A", color: "#123456" });
      expect(db.prepare("SELECT event_ordinal, status FROM ps_task_state").get())
        .toEqual({ event_ordinal: 7, status: "dismissed" });
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    } finally {
      db.close();
    }
  });
});
