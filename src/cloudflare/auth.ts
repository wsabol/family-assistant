import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

import type { D1DatabaseLike } from "../db/d1/client.js";
import { requireFamilyDatabase } from "../db/d1/family-workspace.js";
import { randomBase64Url, sha256Base64Url } from "./oauth/crypto.js";

export interface FamilyAccessEnvironment {
  FAMILY_ID: string;
  FIREBASE_PROJECT_ID: string;
  DB: D1DatabaseLike;
}

export interface FamilySession {
  id: string;
  subject: string;
  email: string;
  name?: string;
  browserSessionHash: string;
}

const sessionCookie = "__Host-family-session";
const authCookie = "__Host-family-auth";
const firebaseKeys = createRemoteJWKSet(new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
));
const publicPaths = new Set(["/about", "/privacy", "/terms", "/favicon.svg", "/login"]);

export function isPublicRequest(request: Request): boolean {
  const path = new URL(request.url).pathname.replace(/\.data$/, "");
  return ["GET", "HEAD"].includes(request.method) && (publicPaths.has(path) || path === "/__manifest");
}

export async function withFamilyAccess(
  request: Request,
  env: FamilyAccessEnvironment,
  handle: (family?: FamilySession) => Promise<Response>,
  verificationKey?: JWTVerifyGetKey,
): Promise<Response> {
  if (isPublicRequest(request)) return handle();
  try {
    if (new URL(request.url).pathname === "/auth/session") {
      requireSameOrigin(request);
      if (request.method === "DELETE") {
        const response = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
        response.headers.append("Set-Cookie", cookieHeader(authCookie, "", 0));
        response.headers.append("Set-Cookie", cookieHeader(sessionCookie, "", 0));
        return response;
      }
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
      const token = bearerToken(request);
      if (!token) throw new Response("Please sign in", { status: 401 });
      const { setCookie } = await authenticateFamilyRequest(request, env, verificationKey);
      const response = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
      // Verification above establishes the expiry; the cookie cannot extend it.
      response.headers.append("Set-Cookie", cookieHeader(authCookie, token, 3600));
      if (setCookie) response.headers.append("Set-Cookie", setCookie);
      return response;
    }
    const { family, setCookie } = await authenticateFamilyRequest(request, env, verificationKey);
    const result = await handle(family);
    const response = new Response(result.body, result);
    response.headers.set("Cache-Control", "private, no-store");
    if (setCookie) response.headers.append("Set-Cookie", setCookie);
    return response;
  } catch (error) {
    if (!(error instanceof Response)) throw error;
    if (error.status === 401 && request.method === "GET" &&
        request.headers.get("Accept")?.includes("text/html")) {
      const url = new URL(request.url);
      return new Response(null, {
        status: 302,
        headers: { Location: `/login?next=${encodeURIComponent(url.pathname + url.search)}`, "Cache-Control": "no-store" },
      });
    }
    error.headers.set("Cache-Control", "private, no-store");
    return error;
  }
}

export async function authenticateFamilyRequest(
  request: Request,
  env: FamilyAccessEnvironment,
  verificationKey?: JWTVerifyGetKey,
): Promise<{ family: FamilySession; setCookie?: string }> {
  if (!env.FAMILY_ID || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(env.FIREBASE_PROJECT_ID)) {
    throw new Response("Family sign-in is not configured", { status: 503 });
  }
  const token = bearerToken(request) ?? readCookie(request, authCookie);
  if (!token) throw new Response("Please sign in to access your family", { status: 401 });
  let identity: Pick<FamilySession, "subject" | "email" | "name">;
  try {
    const { payload } = await jwtVerify(token, verificationKey ?? firebaseKeys, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
      requiredClaims: ["sub", "email", "exp", "iat", "auth_time"],
    });
    const now = Math.floor(Date.now() / 1000);
    const provider = (payload.firebase as { sign_in_provider?: unknown } | undefined)?.sign_in_provider;
    if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128 ||
        typeof payload.email !== "string" || !payload.email || payload.email_verified !== true ||
        typeof payload.iat !== "number" || payload.iat > now ||
        typeof payload.auth_time !== "number" || payload.auth_time > now ||
        provider !== "google.com") {
      throw new Error("A verified Google sign-in is required");
    }
    identity = { subject: payload.sub, email: payload.email.trim().toLowerCase() };
    if (typeof payload.name === "string") identity.name = payload.name.trim().slice(0, 100);
  } catch {
    throw new Response("Your sign-in is invalid or expired; please sign in again", { status: 401 });
  }

  const workspace = await requireFamilyDatabase(env.DB, env.FAMILY_ID);
  if (identity.email !== workspace.ownerEmail.trim().toLowerCase()) {
    throw new Response("This account does not have access to this family", { status: 403 });
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) requireSameOrigin(request);

  const cookie = readCookie(request, sessionCookie);
  const browserSession = cookie && /^[A-Za-z0-9_-]{43}$/.test(cookie) ? cookie : randomBase64Url();
  return {
    family: {
      id: workspace.id,
      ...identity,
      browserSessionHash: await sha256Base64Url(JSON.stringify([
        workspace.id, identity.subject, browserSession,
      ])),
    },
    setCookie: browserSession !== cookie
      ? cookieHeader(sessionCookie, browserSession, 86400)
      : undefined,
  };
}

function readCookie(request: Request, name: string): string | undefined {
  return request.headers.get("Cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

function bearerToken(request: Request): string | undefined {
  return request.headers.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];
}

function cookieHeader(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

function requireSameOrigin(request: Request): void {
  if (request.headers.get("Origin") !== new URL(request.url).origin) {
    throw new Response("Please submit changes from this application", { status: 403 });
  }
}
