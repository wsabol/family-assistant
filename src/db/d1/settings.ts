import {
  cloudFamilyConfigSchema,
  type CloudFamilyConfig,
} from "../../domain/family-config.js";
import { insertedId, type D1DatabaseLike } from "./client.js";

export type EmailFilterRuleType = "sender_email" | "sender_domain";

export interface EmailFilterRule {
  id: number;
  ruleType: EmailFilterRuleType;
  pattern: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface EmailFilterRuleRow {
  id: number;
  rule_type: EmailFilterRuleType;
  pattern: string;
  enabled: number;
  created_at: string;
  updated_at: string;
}

function mapFilterRule(row: EmailFilterRuleRow): EmailFilterRule {
  return {
    id: row.id,
    ruleType: row.rule_type,
    pattern: row.pattern,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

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

  async listEmailFilters(): Promise<EmailFilterRule[]> {
    const { results } = await this.db.prepare(
      "SELECT * FROM email_filter_rules ORDER BY rule_type, pattern",
    ).all<EmailFilterRuleRow>();
    return results.map(mapFilterRule);
  }

  async createEmailFilter(ruleType: EmailFilterRuleType, pattern: string): Promise<number> {
    const normalized = pattern.trim().toLowerCase().replace(/^@/, "");
    if (!normalized) throw new Error("Email filter pattern is required");
    const result = await this.db.prepare(`
      INSERT INTO email_filter_rules (rule_type, pattern) VALUES (?, ?)
    `).bind(ruleType, normalized).run();
    return insertedId(result);
  }

  async setEmailFilterEnabled(id: number, enabled: boolean): Promise<void> {
    await this.db.prepare(`
      UPDATE email_filter_rules
      SET enabled = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(enabled ? 1 : 0, id).run();
  }

  async deleteEmailFilter(id: number): Promise<void> {
    await this.db.prepare("DELETE FROM email_filter_rules WHERE id = ?")
      .bind(id).run();
  }

  async senderMatches(senderEmail: string): Promise<boolean> {
    const normalized = senderEmail.trim().toLowerCase();
    const domain = normalized.split("@").at(-1) ?? "";
    const row = await this.db.prepare(`
      SELECT 1 AS found FROM email_filter_rules
      WHERE enabled = 1 AND (
        (rule_type = 'sender_email' AND pattern = ? COLLATE NOCASE) OR
        (rule_type = 'sender_domain' AND pattern = ? COLLATE NOCASE)
      ) LIMIT 1
    `).bind(normalized, domain).first<{ found: number }>();
    return row !== null;
  }
}
