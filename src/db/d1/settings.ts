import {
  cloudFamilyConfigSchema,
  type CloudFamilyConfig,
} from "../../domain/family-config.js";
import type { D1DatabaseLike } from "./client.js";

export class D1SettingsRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async getFamilyConfig(): Promise<CloudFamilyConfig | null> {
    const row = await this.db.prepare(
      "SELECT config_json FROM family_config WHERE id = 1",
    ).first<{ config_json: string }>();
    return row ? cloudFamilyConfigSchema.parse(JSON.parse(row.config_json)) : null;
  }

  async saveFamilyConfig(config: CloudFamilyConfig): Promise<void> {
    const validated = cloudFamilyConfigSchema.parse(config);
    await this.db.prepare(`
      INSERT INTO family_config (id, config_json, updated_at)
      VALUES (1, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        config_json = excluded.config_json,
        updated_at = excluded.updated_at
    `).bind(JSON.stringify(validated)).run();
  }
}
