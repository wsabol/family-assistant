import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { RouterContextProvider } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { cloudflareContext } from "../../app/context";
import { getRepositories } from "../../app/lib/db.server";
import {
  authenticateFamilyRequest,
  withFamilyAccess,
  type FamilyAccessEnvironment,
} from "../../src/cloudflare/auth.js";

const projectId = "family-test";
const issuer = `https://securetoken.google.com/${projectId}`;
let signingKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let keys: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  signingKey = pair.privateKey;
  keys = createLocalJWKSet({ keys: [{ ...await exportJWK(pair.publicKey), kid: "test" }] });
});

function environment(familyId = "family-a") {
  const first = vi.fn().mockResolvedValue({ family_id: "family-a", owner_email: "parent@example.com" });
  return {
    FAMILY_ID: familyId,
    FIREBASE_PROJECT_ID: projectId,
    DB: { prepare: vi.fn().mockReturnValue({ first }) },
  } as unknown as FamilyAccessEnvironment;
}

function token(claims: Record<string, unknown> = {}, key = signingKey) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    email: "parent@example.com", email_verified: true, firebase: { sign_in_provider: "google.com" },
    iss: issuer, aud: projectId, sub: "parent-subject", iat: now, auth_time: now, exp: now + 3600,
    ...claims,
  }).setProtectedHeader({ alg: "RS256", kid: "test" }).sign(key);
}

async function request(claims: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return new Request("https://app.example/settings", {
    headers: { Authorization: `Bearer ${await token(claims)}`, ...headers },
  });
}

describe("family request boundary", () => {
  it("keeps public pages available while blocking private reads and writes before handlers run", async () => {
    for (const path of ["/about", "/privacy", "/terms", "/privacy.data", "/login", "/login.data", "/__manifest?p=/about"]) {
      const handle = vi.fn().mockResolvedValue(new Response("Public"));
      expect((await withFamilyAccess(new Request(`https://app.example${path}`), environment(), handle, keys)).status)
        .toBe(200);
      expect(handle).toHaveBeenCalledWith();
    }
    for (const method of ["GET", "POST"]) {
      const env = environment();
      const handle = vi.fn();
      const response = await withFamilyAccess(new Request("https://app.example/settings", { method }), env, handle, keys);
      expect(response.status).toBe(401);
      expect(handle).not.toHaveBeenCalled();
      expect(env.DB.prepare).not.toHaveBeenCalled();
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    }
  });

  it("verifies signatures and rejects expired tokens, other Firebase projects, unverified emails, and wrong providers", async () => {
    const otherKey = (await generateKeyPair("RS256")).privateKey;
    const invalid = [
      await token({}, otherKey),
      await token({ exp: 1 }),
      await token({ iss: "https://securetoken.google.com/another-project" }),
      await token({ aud: "another-project" }),
      await token({ email_verified: false }),
      await token({ firebase: { sign_in_provider: "password" } }),
      await token({ auth_time: Math.floor(Date.now() / 1000) + 3600 }),
      await token({ iat: Math.floor(Date.now() / 1000) + 3600 }),
      await token({ sub: "" }),
      "not-a-jwt",
    ];
    for (const value of invalid) {
      const env = environment();
      await expect(authenticateFamilyRequest(new Request("https://app.example/", {
        headers: { Authorization: `Bearer ${value}` },
      }), env, keys)).rejects.toMatchObject({ status: 401 });
      expect(env.DB.prepare).not.toHaveBeenCalled();
    }
  });

  it("fails closed on missing configuration, another parent, or a mismatched database", async () => {
    await expect(authenticateFamilyRequest(await request(), { ...environment(), FIREBASE_PROJECT_ID: "" }, keys))
      .rejects.toMatchObject({ status: 503 });
    await expect(authenticateFamilyRequest(await request(), { ...environment(), FIREBASE_PROJECT_ID: "https://evil.example" }, keys))
      .rejects.toMatchObject({ status: 503 });
    await expect(authenticateFamilyRequest(await request({ email: "other@example.com" }), environment(), keys))
      .rejects.toMatchObject({ status: 403 });
    await expect(authenticateFamilyRequest(await request(), environment("family-b"), keys))
      .rejects.toMatchObject({ status: 503 });
  });

  it("binds OAuth to a parent and browser, without requiring a token to stay byte-identical", async () => {
    const first = await authenticateFamilyRequest(await request(), environment(), keys);
    expect(first.setCookie).toContain("Secure; HttpOnly; SameSite=Lax");
    const cookie = first.setCookie!.split(";")[0];
    const resumed = await authenticateFamilyRequest(await request({}, { Cookie: cookie }), environment(), keys);
    const anotherBrowser = await authenticateFamilyRequest(await request(), environment(), keys);
    expect(resumed.family.browserSessionHash).toBe(first.family.browserSessionHash);
    expect(resumed.setCookie).toBeUndefined();
    expect(anotherBrowser.family.browserSessionHash).not.toBe(first.family.browserSessionHash);
    const handle = vi.fn().mockResolvedValue(new Response("Family", { headers: { "Cache-Control": "public" } }));
    const response = await withFamilyAccess(await request(), environment(), handle, keys);
    expect(handle).toHaveBeenCalledWith(expect.objectContaining({ id: "family-a", email: "parent@example.com" }));
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Set-Cookie")).toContain("__Host-family-session=");
  });

  it("rejects cross-origin mutations but accepts same-origin forms", async () => {
    const assertion = await token();
    for (const origin of [undefined, "https://evil.example", "null"]) {
      await expect(authenticateFamilyRequest(new Request("https://app.example/settings", {
        method: "POST",
        headers: { Authorization: `Bearer ${assertion}`, ...(origin ? { Origin: origin } : {}) },
      }), environment(), keys)).rejects.toMatchObject({ status: 403 });
    }
    await expect(authenticateFamilyRequest(new Request("https://app.example/settings", {
      method: "POST", headers: { Authorization: `Bearer ${assertion}`, Origin: "https://app.example" },
    }), environment(), keys)).resolves.toMatchObject({ family: { id: "family-a" } });
  });

  it("refuses repository access outside the verified family context", () => {
    const context = new RouterContextProvider();
    context.set(cloudflareContext, { env: environment() as Env, ctx: {} as ExecutionContext });
    expect(() => getRepositories(context)).toThrow();
  });

  it("creates a verified cookie session and clears cookies on same-origin sign-out", async () => {
    const handle = vi.fn();
    const signedIn = await withFamilyAccess(new Request("https://app.example/auth/session", {
      method: "POST", headers: { Authorization: `Bearer ${await token()}`, Origin: "https://app.example" },
    }), environment(), handle, keys);
    expect(signedIn.status).toBe(204);
    expect(handle).not.toHaveBeenCalled();
    const cookies = signedIn.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies.every((cookie) => cookie.includes("Secure; HttpOnly; SameSite=Lax"))).toBe(true);
    const authenticated = await authenticateFamilyRequest(new Request("https://app.example/settings", {
      headers: { Cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; ") },
    }), environment(), keys);
    expect(authenticated.family).toMatchObject({ id: "family-a", subject: "parent-subject" });
    expect(authenticated.setCookie).toBeUndefined();
    const signedOut = await withFamilyAccess(new Request("https://app.example/auth/session", {
      method: "DELETE", headers: { Origin: "https://app.example" },
    }), environment(), handle, keys);
    expect(signedOut.status).toBe(204);
    expect(signedOut.headers.getSetCookie().every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
    const blocked = await withFamilyAccess(new Request("https://app.example/auth/session", {
      method: "POST", headers: { Authorization: `Bearer ${await token()}`, Origin: "https://evil.example" },
    }), environment(), handle, keys);
    expect(blocked.status).toBe(403);
    expect(blocked.headers.get("Set-Cookie")).toBeNull();
  });

  it("redirects signed-out HTML requests to sign-in without exposing family data", async () => {
    const handle = vi.fn();
    const response = await withFamilyAccess(new Request("https://app.example/settings", {
      headers: { Accept: "text/html" },
    }), environment(), handle, keys);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/login?next=%2Fsettings");
    expect(handle).not.toHaveBeenCalled();
    const rejected = await withFamilyAccess(new Request("https://app.example/auth/session", {
      method: "POST", headers: { Origin: "https://app.example" },
    }), environment(), handle, keys);
    expect(rejected.status).toBe(401);
    expect(rejected.headers.get("Set-Cookie")).toBeNull();
  });
});
