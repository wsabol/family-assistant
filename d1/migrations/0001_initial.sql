PRAGMA foreign_keys = ON;

CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gmail_message_id TEXT NOT NULL UNIQUE,
  gmail_thread_id TEXT,
  subject TEXT NOT NULL,
  sender_name TEXT,
  sender_email TEXT NOT NULL,
  received_at TEXT NOT NULL,
  body_text TEXT NOT NULL,
  raw_body_text TEXT,
  source_label TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'processed', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  model_name TEXT,
  prompt_version TEXT,
  interpretation_instructions TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_messages_status ON messages (status);
CREATE INDEX idx_messages_received_at ON messages (received_at DESC);

CREATE TABLE proposed_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (
    action_type IN (
      'calendar_event', 'deadline', 'bring_item', 'school_closure',
      'volunteer_opportunity', 'informational', 'needs_review'
    )
  ),
  child_name TEXT,
  title TEXT NOT NULL,
  start_at TEXT,
  end_at TEXT,
  all_day INTEGER NOT NULL DEFAULT 0 CHECK (all_day IN (0, 1)),
  location TEXT,
  description TEXT,
  reminder_offsets_minutes TEXT NOT NULL DEFAULT '[]',
  confidence REAL NOT NULL DEFAULT 0,
  ambiguity_reason TEXT,
  interpretation_summary TEXT,
  source_excerpt TEXT,
  matched_action_id INTEGER REFERENCES proposed_actions (id),
  event_relationship TEXT CHECK (
    event_relationship IN ('same_event', 'event_update', 'related_event', 'distinct_event')
  ),
  dedupe_reasoning TEXT,
  dedupe_confidence REAL,
  original_payload_json TEXT NOT NULL,
  approved_payload_json TEXT,
  status TEXT NOT NULL CHECK (
    status IN (
      'awaiting_review', 'approved', 'rejected', 'writing',
      'completed', 'failed', 'superseded'
    )
  ),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  completed_at TEXT
);

CREATE INDEX idx_proposed_actions_status ON proposed_actions (status);
CREATE INDEX idx_proposed_actions_message_id ON proposed_actions (message_id);
CREATE INDEX idx_proposed_actions_matched_action_id ON proposed_actions (matched_action_id);

CREATE TABLE calendar_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proposed_action_id INTEGER NOT NULL UNIQUE REFERENCES proposed_actions (id) ON DELETE CASCADE,
  google_calendar_id TEXT NOT NULL,
  google_event_id TEXT NOT NULL,
  event_html_link TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_calendar_links_created_at ON calendar_links (created_at DESC);

CREATE TABLE health_incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  incident_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'resolved')),
  message TEXT NOT NULL,
  details_json TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  resolved_at TEXT,
  alert_sent_at TEXT
);

CREATE UNIQUE INDEX idx_health_incidents_open_type
  ON health_incidents (incident_type)
  WHERE status = 'open';

CREATE TABLE family_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  config_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE email_filter_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('sender_email', 'sender_domain')),
  pattern TEXT NOT NULL COLLATE NOCASE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (rule_type, pattern)
);

CREATE INDEX idx_email_filter_rules_enabled ON email_filter_rules (enabled);

CREATE TABLE integration_credentials (
  provider TEXT PRIMARY KEY,
  encrypted_payload TEXT NOT NULL,
  initialization_vector TEXT NOT NULL,
  expires_at TEXT,
  scopes_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE gmail_sync_state (
  email_address TEXT PRIMARY KEY COLLATE NOCASE,
  last_history_id TEXT,
  watch_expiration TEXT,
  last_notification_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ingestion_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'gmail',
  provider_event_id TEXT NOT NULL,
  email_address TEXT NOT NULL COLLATE NOCASE,
  history_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'processed', 'failed', 'ignored')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  processed_at TEXT,
  UNIQUE (provider, provider_event_id)
);

CREATE INDEX idx_ingestion_events_status ON ingestion_events (status, received_at);
