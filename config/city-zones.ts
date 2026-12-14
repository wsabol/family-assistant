import tzLookup from "@photostructure/tz-lookup";
import { find, getStates } from "zipcodes-us";

// Build a city index once. Keep the ZIP records and coordinates out of the Worker.
const zones: Record<string, string | null> = {};
for (let zip = 0; zip < 100000; zip++) {
  const place = find(String(zip).padStart(5, "0"));
  if (!place.isValid) continue;
  const key = `${place.city.toUpperCase()} ${place.stateCode}`;
  const zone = tzLookup(place.latitude, place.longitude);
  // Don't guess when ZIP codes within a city disagree.
  zones[key] = key in zones && zones[key] !== zone ? null : zone;
}

export const cityZoneDefines = {
  __US_CITY_ZONES__: JSON.stringify(zones),
  __US_STATE_CODES__: JSON.stringify(Object.fromEntries(getStates().map(({ name, code }) => [name.toUpperCase(), code]))),
};
