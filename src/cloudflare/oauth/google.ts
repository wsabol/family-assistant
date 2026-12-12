import { D1IntegrationCredentialsRepository } from "../../db/d1/integration-credentials.js";
import {
  D1OAuthSessionsRepository,
  type GoogleService,
} from "../../db/d1/oauth-sessions.js";
import { decryptJson, encryptJson, randomBase64Url, sha256Base64Url } from "./crypto.js";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";

const GOOGLE_SCOPES: Record<GoogleService, string[]> = {
  gmail: ["https://www.googleapis.com/auth/gmail.readonly"],
  calendar: ["https://www.googleapis.com/auth/calendar.events.owned"],
};

export interface GoogleOAuthEnvironment {
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  TOKEN_ENCRYPTION_KEY: string;
}

export interface GoogleTokenPayload {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

type Fetcher = typeof fetch;

async function googleError(response: Response): Promise<Error> {
  const body = await response.text();
  try {
    const parsed = JSON.parse(body) as { error?: string; error_description?: string };
    return new Error(parsed.error_description ?? parsed.error ?? `Google request failed (${response.status})`);
  } catch {
    return new Error(`Google request failed (${response.status})`);
  }
}

export function getGoogleScopes(service: GoogleService): string[] {
  return [...GOOGLE_SCOPES[service]];
}

export async function createGoogleAuthorizationUrl(input: {
  service: GoogleService;
  clientId: string;
  redirectUri: string;
  sessions: D1OAuthSessionsRepository;
  returnTo?: string;
}): Promise<string> {
  const state = randomBase64Url(32);
  const codeVerifier = randomBase64Url(64);
  const [stateHash, codeChallenge] = await Promise.all([
    sha256Base64Url(state),
    sha256Base64Url(codeVerifier),
  ]);
  await input.sessions.deleteExpired();
  await input.sessions.create({
    stateHash,
    service: input.service,
    codeVerifier,
    redirectUri: input.redirectUri,
    returnTo: input.returnTo ?? "/settings",
  });

  const url = new URL(GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES[input.service].join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

export async function completeGoogleAuthorization(input: {
  service: GoogleService;
  code: string;
  state: string;
  env: GoogleOAuthEnvironment;
  sessions: D1OAuthSessionsRepository;
  credentials: D1IntegrationCredentialsRepository;
  fetcher?: Fetcher;
}): Promise<string> {
  const session = await input.sessions.consume(await sha256Base64Url(input.state), input.service);
  if (!session || session.service !== input.service) {
    throw new Error("This authorization request is invalid or has expired. Please start again.");
  }
  const response = await (input.fetcher ?? fetch)(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: input.env.GOOGLE_CLIENT_ID,
      client_secret: input.env.GOOGLE_CLIENT_SECRET,
      code: input.code,
      code_verifier: session.codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: session.redirectUri,
    }),
  });
  if (!response.ok) throw await googleError(response);
  const tokens = await response.json() as GoogleTokenPayload;
  if (!tokens.access_token) throw new Error("Google did not return an access token");
  await saveGoogleTokens(input.service, tokens, input.env, input.credentials);
  return session.returnTo;
}

async function saveGoogleTokens(
  service: GoogleService,
  tokens: GoogleTokenPayload,
  env: GoogleOAuthEnvironment,
  credentials: D1IntegrationCredentialsRepository,
): Promise<void> {
  const encrypted = await encryptJson(tokens, env.TOKEN_ENCRYPTION_KEY, `google:${service}`);
  const expiresAt = tokens.expires_in
    ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
    : null;
  await credentials.save({
    provider: service,
    ...encrypted,
    expiresAt,
    scopes: tokens.scope?.split(" ").filter(Boolean) ?? GOOGLE_SCOPES[service],
  });
}

export class GoogleTokenManager {
  constructor(
    private readonly env: GoogleOAuthEnvironment,
    private readonly credentials: D1IntegrationCredentialsRepository,
    private readonly fetcher: Fetcher = fetch,
  ) {}

  async getAccessToken(service: GoogleService): Promise<string> {
    const credential = await this.credentials.get(service);
    if (!credential) throw new Error(`${service} is not connected`);
    const tokens = await decryptJson<GoogleTokenPayload>(
      credential.encryptedPayload,
      credential.initializationVector,
      this.env.TOKEN_ENCRYPTION_KEY,
      `google:${service}`,
    );
    const validUntil = credential.expiresAt ? Date.parse(credential.expiresAt) : 0;
    if (tokens.access_token && validUntil > Date.now() + 60_000) return tokens.access_token;
    if (!tokens.refresh_token) throw new Error(`${service} authorization has expired; reconnect it`);

    const response = await this.fetcher(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.env.GOOGLE_CLIENT_ID,
        client_secret: this.env.GOOGLE_CLIENT_SECRET,
        refresh_token: tokens.refresh_token,
        grant_type: "refresh_token",
      }),
    });
    if (!response.ok) throw await googleError(response);
    const refreshed = await response.json() as GoogleTokenPayload;
    if (!refreshed.access_token) throw new Error("Google did not return a refreshed access token");
    const merged = { ...tokens, ...refreshed, refresh_token: tokens.refresh_token };
    await saveGoogleTokens(service, merged, this.env, this.credentials);
    return merged.access_token;
  }

  async disconnect(service: GoogleService): Promise<void> {
    const credential = await this.credentials.get(service);
    if (!credential) return;
    const tokens = await decryptJson<GoogleTokenPayload>(
      credential.encryptedPayload,
      credential.initializationVector,
      this.env.TOKEN_ENCRYPTION_KEY,
      `google:${service}`,
    );
    const token = tokens.refresh_token ?? tokens.access_token;
    const response = await this.fetcher(GOOGLE_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
    if (!response.ok && response.status !== 400) throw await googleError(response);
    await this.credentials.delete(service);
  }
}
