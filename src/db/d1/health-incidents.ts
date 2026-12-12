import type {
  HealthIncident,
  HealthIncidentType,
} from "../../domain/health-incident.js";
import type { HealthIncidentRow } from "../repositories/health-incidents.js";
import { type D1DatabaseLike } from "./client.js";

function mapRow(row: HealthIncidentRow): HealthIncident {
  return {
    id: row.id,
    incidentType: row.incident_type,
    status: row.status,
    message: row.message,
    detailsJson: row.details_json,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    resolvedAt: row.resolved_at,
    alertSentAt: row.alert_sent_at,
  };
}

export class D1HealthIncidentsRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async recordOpen(
    incidentType: HealthIncidentType,
    message: string,
    detailsJson?: string,
  ): Promise<HealthIncident> {
    await this.db.prepare(`
      INSERT INTO health_incidents (
        incident_type, status, message, details_json, first_seen_at, last_seen_at
      ) VALUES (?, 'open', ?, ?, datetime('now'), datetime('now'))
      ON CONFLICT(incident_type) WHERE status = 'open' DO UPDATE SET
        message = excluded.message,
        details_json = COALESCE(excluded.details_json, health_incidents.details_json),
        last_seen_at = datetime('now')
    `).bind(incidentType, message, detailsJson ?? null).run();

    const row = await this.db.prepare(
      "SELECT * FROM health_incidents WHERE incident_type = ? AND status = 'open'",
    ).bind(incidentType).first<HealthIncidentRow>();
    if (!row) throw new Error("Failed to record health incident");
    return mapRow(row);
  }

  async resolve(incidentType: HealthIncidentType): Promise<HealthIncident | null> {
    const row = await this.db.prepare(`
      UPDATE health_incidents
      SET status = 'resolved', resolved_at = datetime('now'), last_seen_at = datetime('now')
      WHERE id = (
        SELECT id FROM health_incidents
        WHERE incident_type = ? AND status = 'open' LIMIT 1
      )
      RETURNING *
    `).bind(incidentType).first<HealthIncidentRow>();
    return row ? mapRow(row) : null;
  }

  async markAlertSent(id: number): Promise<void> {
    await this.db.prepare(
      "UPDATE health_incidents SET alert_sent_at = datetime('now') WHERE id = ?",
    ).bind(id).run();
  }

  async listRecent(limit = 20): Promise<HealthIncident[]> {
    const { results } = await this.db.prepare(
      "SELECT * FROM health_incidents ORDER BY last_seen_at DESC LIMIT ?",
    ).bind(limit).all<HealthIncidentRow>();
    return results.map(mapRow);
  }

  async listOpen(): Promise<HealthIncident[]> {
    const { results } = await this.db.prepare(
      "SELECT * FROM health_incidents WHERE status = 'open' ORDER BY last_seen_at DESC",
    ).all<HealthIncidentRow>();
    return results.map(mapRow);
  }
}
