import type { GoogleService } from "../../db/d1/oauth-sessions.js";
import { GoogleTokenManager } from "../oauth/google.js";

export class GoogleApiClient {
  constructor(
    private readonly tokens: GoogleTokenManager,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async request<T>(service: GoogleService, url: string | URL, init: RequestInit = {}): Promise<T> {
    const response = await this.fetcher(url, {
      ...init,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${await this.tokens.getAccessToken(service)}`,
        ...init.headers,
      },
    });
    if (!response.ok) {
      const message = await response.text();
      throw new Error(`Google ${service} API failed (${response.status}): ${message.slice(0, 500)}`);
    }
    return response.status === 204 ? (undefined as T) : await response.json() as T;
  }
}
