CREATE TABLE ps_sync_runs (
  id TEXT PRIMARY KEY, started_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE ps_schools (id INTEGER PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE ps_students (id INTEGER PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE ps_groups (
  school_id INTEGER NOT NULL, id INTEGER NOT NULL, payload TEXT NOT NULL,
  PRIMARY KEY (school_id, id)
);
CREATE TABLE ps_posts (
  id TEXT PRIMARY KEY, source_hash TEXT NOT NULL, published_at TEXT,
  classification TEXT NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE ps_post_images (
  post_id TEXT NOT NULL REFERENCES ps_posts(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  ordinal INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (post_id, ordinal)
);
CREATE TABLE ps_post_events (
  post_id TEXT NOT NULL REFERENCES ps_posts(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  ordinal INTEGER NOT NULL, start_at TEXT, payload TEXT NOT NULL,
  PRIMARY KEY (post_id, ordinal)
);
CREATE TABLE ps_calendar_events (
  school_id INTEGER NOT NULL, id TEXT NOT NULL, start_at TEXT NOT NULL,
  payload TEXT NOT NULL, PRIMARY KEY (school_id, id)
);
CREATE INDEX ps_calendar_start ON ps_calendar_events(start_at);
CREATE INDEX ps_post_event_start ON ps_post_events(start_at);
