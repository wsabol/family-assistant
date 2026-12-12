import type { D1DatabaseLike } from "./client.js";

export interface EncryptedIntegrationCredential {
  provider: string;
  encryptedPayload: string;
  initializationVector: string;
  expiresAt: string | null;
  scopes: string[];
  createdAt: string;
  updatedAt: string;
}

interface CredentialRow {
  provider: string;
  encrypted_payload: string;
  initialization_vector: string;
  expires_at: string | null;
  scopes_json: string;
  created_at: string;
  updated_at: string;
}

export class D1IntegrationCredentialsRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async get(provider: string): Promise<EncryptedIntegrationCredential | null> {
    const row = await this.db.prepare(
      "SELECT * FROM integration_credentials WHERE provider = ?",
    ).bind(provider).first<CredentialRow>();
    return row ? {
      provider: row.provider,
      encryptedPayload: row.encrypted_payload,
      initializationVector: row.initialization_vector,
      expiresAt: row.expires_at,
      scopes: JSON.parse(row.scopes_json) as string[],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    } : null;
  }

  async save(input: {
    provider: string;
    encryptedPayload: string;
    initializationVector: string;
    expiresAt: string | null;
    scopes: string[];
  }): Promise<void> {
    await this.db.prepare(`
      INSERT INTO integration_credentials (
        provider, encrypted_payload, initialization_vector, expires_at,
        scopes_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      ON CONFLICT(provider) DO UPDATE SET
        encrypted_payload = excluded.encrypted_payload,
        initialization_vector = excluded.initialization_vector,
        expires_at = excluded.expires_at,
        scopes_json = excluded.scopes_json,
        updated_at = excluded.updated_at
    `).bind(
      input.provider,
      input.encryptedPayload,
      input.initializationVector,
      input.expiresAt,
      JSON.stringify(input.scopes),
    ).run();
  }

  async delete(provider: string): Promise<void> {
    await this.db.prepare("DELETE FROM integration_credentials WHERE provider = ?")
      .bind(provider).run();
  }
}
