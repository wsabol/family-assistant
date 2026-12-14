ALTER TABLE ps_sync_runs ADD COLUMN completed_at TEXT;
ALTER TABLE ps_sync_runs ADD COLUMN last_success_at TEXT;
ALTER TABLE ps_sync_runs ADD COLUMN status TEXT NOT NULL DEFAULT 'succeeded'
  CHECK (status IN ('running', 'succeeded', 'failed', 'reconnect_required'));
ALTER TABLE ps_sync_runs ADD COLUMN coverage_json TEXT;
ALTER TABLE ps_sync_runs ADD COLUMN error_category TEXT;
ALTER TABLE ps_sync_runs ADD COLUMN error_message TEXT;

CREATE TABLE ps_child_settings (
  student_id INTEGER PRIMARY KEY REFERENCES ps_students(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  short_label TEXT NOT NULL,
  color TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ps_announcement_state (
  post_id TEXT PRIMARY KEY REFERENCES ps_posts(id) ON DELETE CASCADE,
  eligible INTEGER NOT NULL DEFAULT 1 CHECK (eligible IN (0, 1)),
  generated_title TEXT,
  read_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ps_task_state (
  post_id TEXT NOT NULL REFERENCES ps_posts(id) ON DELETE CASCADE,
  event_ordinal INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'dismissed')),
  changed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (post_id, event_ordinal)
);

CREATE TABLE ps_important_state (
  post_id TEXT NOT NULL REFERENCES ps_posts(id) ON DELETE CASCADE,
  event_ordinal INTEGER NOT NULL,
  important INTEGER NOT NULL CHECK (important IN (0, 1)),
  explanation TEXT NOT NULL,
  provenance TEXT NOT NULL CHECK (provenance IN ('explicit', 'inferred')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (post_id, event_ordinal)
);

CREATE INDEX ps_announcement_read ON ps_announcement_state (read_at);
CREATE INDEX ps_task_status ON ps_task_state (status, changed_at DESC);
CREATE INDEX ps_sync_status ON ps_sync_runs (updated_at DESC, status);
