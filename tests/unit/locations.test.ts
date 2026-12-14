import { RouterContextProvider } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { cloudflareContext } from "../../app/context";
import { action } from "../../app/routes/locations";

function lookup(fields: Record<string, string>) {
  const context = new RouterContextProvider();
  context.set(cloudflareContext, {
    env: { FAMILY_ID: "test" } as Env, ctx: {} as ExecutionContext,
    family: { id: "test", subject: "owner", email: "owner@example.com", browserSessionHash: "session" },
  });
  return action({
    context, params: {}, request: new Request("https://example.com/api/locations", {
      method: "POST", body: new URLSearchParams(fields),
    }),
  } as Parameters<typeof action>[0]);
}

afterEach(() => { vi.unstubAllGlobals(); });

it("offers distinct US cities with known time zones", async () => {
  const features = ["Oregon", "Maine", "Maine", "Unknown"].map(state => ({
    properties: { type: "city", name: "Portland", countrycode: "US", state },
  }));
  const fetch = vi.fn().mockResolvedValue(Response.json({ features }));
  vi.stubGlobal("fetch", fetch);
  expect(await (await lookup({ query: "Portl" })).json()).toEqual(["Portland, OR", "Portland, ME"]);
  expect(fetch.mock.calls[0][0].searchParams.get("layer")).toBe("city");
});

it("rounds coordinates and returns only the city and state from a nearby address", async () => {
  const properties = { type: "house", name: "Museum", city: "Portland", state: "Oregon", countrycode: "US" };
  const fetch = vi.fn().mockResolvedValue(Response.json({ features: [{ properties }] }));
  vi.stubGlobal("fetch", fetch);
  expect((await lookup({ lat: "91", lon: "0" })).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
  expect(await (await lookup({ lat: "45.5212", lon: "-122.6712" })).json()).toEqual(["Portland, OR"]);
  expect(fetch.mock.calls[0][0].href).toContain("/reverse?lang=en&lat=45.52&lon=-122.67");
});
