import type { D1DatabaseLike } from "./client.js";

export type HomeLocation = { city: string; state: string; timezone: string };
type ParentName = { fullName: string; nickname: string };
declare const __US_CITY_ZONES__: Record<string, string | null>;
declare const __US_STATE_CODES__: Record<string, string>;

export function resolveHomeLocation(city: string, state: string): HomeLocation | null {
  city = city.trim().replace(/\s+/g, " ");
  state = state.trim().toUpperCase();
  state = __US_STATE_CODES__[state] ?? state;
  if (!city || city.length > 100 || !/^[A-Z]{2}$/.test(state)) return null;
  const timezone = __US_CITY_ZONES__[`${city.toUpperCase()} ${state}`];
  return timezone ? { city, state, timezone } : null;
}

export class D1SettingsRepository {
  constructor(private readonly db: D1DatabaseLike, private readonly detected?: HomeLocation) {}

  async getLocation() {
    return (await this.getProfile()).location;
  }

  async getProfile() {
    const row = await this.db.prepare(
      "SELECT json_extract(config_json, '$.homeLocation') AS home, json_extract(config_json, '$.parentName') AS name FROM family_config WHERE id = 1",
    ).first<{ home: string | null; name: string | null }>();
    const home: HomeLocation | undefined = row?.home ? JSON.parse(row.home) : undefined;
    const name: ParentName | undefined = row?.name ? JSON.parse(row.name) : undefined;
    const location = home ?? this.detected ?? { city: "", state: "", timezone: "America/Chicago" };
    return { name, location: { ...location, saved: Boolean(home) } };
  }

  async saveProfile(parentName: ParentName, homeLocation?: HomeLocation): Promise<void> {
    await this.db.prepare(`
      INSERT INTO family_config (id, config_json, updated_at)
      VALUES (1, json(?), datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        config_json = json_patch(family_config.config_json, excluded.config_json),
        updated_at = excluded.updated_at
    `).bind(JSON.stringify({ parentName, homeLocation })).run();
  }
}
