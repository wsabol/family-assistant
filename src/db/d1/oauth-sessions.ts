import type { D1DatabaseLike } from "./client.js";

export type GoogleService = "gmail" | "calendar";

export interface OAuthSession {
  service: GoogleService;
  codeVerifier: string;
  redirectUri: string;
  returnTo: string;
}

interface OAuthSessionRow {
  service: GoogleService;
  code_verifier: string;
  redirect_uri: string;
  return_to: string;
}

export class D1OAuthSessionsRepository {
  constructor(
    private readonly db: D1DatabaseLike,
    private readonly browserSessionHash: string,
  ) {
    if (!browserSessionHash) throw new Error("OAuth requires an authenticated browser session");
  }

  async create(input: OAuthSession & { stateHash: string }): Promise<void> {
    await this.db.prepare(`
      INSERT INTO oauth_sessions (
        state_hash, service, code_verifier, redirect_uri, return_to, browser_session_hash, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+10 minutes'))
    `).bind(
      input.stateHash,
      input.service,
      input.codeVerifier,
      input.redirectUri,
      input.returnTo,
      this.browserSessionHash,
    ).run();
  }

  async consume(stateHash: string, service: GoogleService): Promise<OAuthSession | null> {
    const row = await this.db.prepare(`
      DELETE FROM oauth_sessions
      WHERE state_hash = ? AND browser_session_hash = ? AND service = ?
        AND expires_at > datetime('now')
      RETURNING service, code_verifier, redirect_uri, return_to
    `).bind(stateHash, this.browserSessionHash, service).first<OAuthSessionRow>();
    return row ? {
      service: row.service,
      codeVerifier: row.code_verifier,
      redirectUri: row.redirect_uri,
      returnTo: row.return_to,
    } : null;
  }

  async deleteExpired(): Promise<void> {
    await this.db.prepare(
      "DELETE FROM oauth_sessions WHERE expires_at <= datetime('now')",
    ).run();
  }
}
