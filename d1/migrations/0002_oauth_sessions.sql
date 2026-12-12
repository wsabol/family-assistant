CREATE TABLE oauth_sessions (
  state_hash TEXT PRIMARY KEY,
  service TEXT NOT NULL CHECK (service IN ('gmail', 'calendar')),
  code_verifier TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  return_to TEXT NOT NULL DEFAULT '/settings',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_oauth_sessions_expires_at ON oauth_sessions (expires_at);
