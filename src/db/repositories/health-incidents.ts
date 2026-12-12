import type {
  HealthIncidentStatus,
  HealthIncidentType,
} from "../../domain/health-incident.js";

export interface HealthIncidentRow {
  id: number;
  incident_type: HealthIncidentType;
  status: HealthIncidentStatus;
  message: string;
  details_json: string | null;
  first_seen_at: string;
  last_seen_at: string;
  resolved_at: string | null;
  alert_sent_at: string | null;
}
