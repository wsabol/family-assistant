import type { Route } from "./+types/locations";
import { resolveHomeLocation } from "../../src/db/d1/settings";
import { getRepositories } from "../lib/db.server";

type Feature = { properties: { countrycode: string; type: string; name: string; city?: string; state?: string } };

export async function action({ request, context }: Route.ActionArgs) {
  getRepositories(context);
  const form = await request.formData();
  const query = String(form.get("query") ?? "").trim();
  const url = new URL(query ? "/api/" : "/reverse", "https://photon.komoot.io");
  url.searchParams.set("lang", "en");
  if (query) {
    if (!/^[\p{L} .’',-]{3,100}$/u.test(query)) return Response.json([], { status: 400 });
    url.searchParams.set("q", query);
    url.searchParams.set("countrycode", "US");
    url.searchParams.set("layer", "city");
    url.searchParams.set("limit", "8");
  } else {
    for (const key of ["lat", "lon"]) {
      const value = String(form.get(key) ?? "").trim();
      if (!value || !Number.isFinite(Number(value)) || Math.abs(Number(value)) > (key === "lat" ? 90 : 180)) {
        return Response.json([], { status: 400 });
      }
      url.searchParams.set(key, Number(value).toFixed(2));
    }
    url.searchParams.set("limit", "1");
  }

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: "error" });
    if (!response.ok) return Response.json([], { status: 502 });
    const { features } = await response.json() as { features: Feature[] };
    const places = new Set<string>();
    for (const { properties } of features) {
      const city = properties.type === "city" ? properties.name : properties.city;
      if (properties.countrycode !== "US" || !city || !properties.state) continue;
      const location = resolveHomeLocation(city, properties.state);
      if (location) places.add(`${location.city}, ${location.state}`);
    }
    return Response.json([...places]);
  } catch {
    return Response.json([], { status: 502 });
  }
}
