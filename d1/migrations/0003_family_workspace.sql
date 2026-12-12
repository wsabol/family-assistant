-- Each deployment has its own D1 database. Provision its owner explicitly;
-- requests must never claim an unowned database automatically.
CREATE TABLE family_workspace (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  family_id TEXT NOT NULL UNIQUE CHECK (length(trim(family_id)) > 0),
  owner_email TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(owner_email)) > 0)
);

ALTER TABLE oauth_sessions ADD COLUMN browser_session_hash TEXT NOT NULL DEFAULT '';
-- Previous in-flight grants were not bound to a parent/browser session.
DELETE FROM oauth_sessions;
