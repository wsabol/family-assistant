import { readFileSync } from "node:fs";

import Database from "better-sqlite3";
import { RouterContextProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { cloudflareContext } from "../../app/context";
import { action as saveSettings } from "../../app/routes/settings";
import {
  completeGoogleAuthorization,
  createGoogleAuthorizationUrl,
  GoogleTokenManager,
} from "../../src/cloudflare/oauth/google.js";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1Value,
} from "../../src/db/d1/client.js";
import { D1CalendarLinksRepository } from "../../src/db/d1/calendar-links.js";
import { D1HealthIncidentsRepository } from "../../src/db/d1/health-incidents.js";
import { D1IntegrationCredentialsRepository } from "../../src/db/d1/integration-credentials.js";
import { D1MessagesRepository } from "../../src/db/d1/messages.js";
import { D1OAuthSessionsRepository } from "../../src/db/d1/oauth-sessions.js";
import { D1ProposedActionsRepository } from "../../src/db/d1/proposed-actions.js";
import { D1SettingsRepository, resolveHomeLocation } from "../../src/db/d1/settings.js";
import { requireFamilyDatabase } from "../../src/db/d1/family-workspace.js";

const d1SchemaPaths = [
  new URL("../../d1/migrations/0001_initial.sql", import.meta.url),
  new URL("../../d1/migrations/0002_oauth_sessions.sql", import.meta.url),
  new URL("../../d1/migrations/0003_family_workspace.sql", import.meta.url),
];

class TestStatement implements D1PreparedStatementLike {
  private values: D1Value[] = [];

  constructor(
    private readonly db: Database.Database,
    private readonly query: string,
  ) {}

  bind(...values: D1Value[]): D1PreparedStatementLike {
    this.values = values;
    return this;
  }

  async first<T>(): Promise<T | null> {
    return (this.db.prepare(this.query).get(...this.values) as T | undefined) ?? null;
  }

  async all<T>(): Promise<{ results: T[] }> {
    return { results: this.db.prepare(this.query).all(...this.values) as T[] };
  }

  async run() {
    const result = this.db.prepare(this.query).run(...this.values);
    return {
      success: true,
      meta: {
        changes: result.changes,
        last_row_id: Number(result.lastInsertRowid),
      },
    };
  }
}

class TestD1 implements D1DatabaseLike {
  constructor(private readonly db: Database.Database) {}

  prepare(query: string): D1PreparedStatementLike {
    return new TestStatement(this.db, query);
  }
}

function createDatabase() {
  const sqlite = new Database(":memory:");
  for (const path of d1SchemaPaths) sqlite.exec(readFileSync(path, "utf8"));
  return { sqlite, d1: new TestD1(sqlite) };
}

const home = { city: "New Braunfels", state: "TX", timezone: "America/Chicago" };

describe("D1 repositories", () => {
  it("resolves the city within the state, including states spanning time zones", () => {
    expect(resolveHomeLocation(" New  Braunfels ", "tx")).toEqual(home);
    expect(resolveHomeLocation("el paso", "TX")?.timezone).toBe("America/Denver");
    expect(resolveHomeLocation("Portland", "OR")?.timezone).toBe("America/Los_Angeles");
    expect(resolveHomeLocation("Portland", "ME")?.timezone).toBe("America/New_York");
    expect(resolveHomeLocation("Unknown City", "TX")).toBeNull();
    expect(resolveHomeLocation("Austin", "ZZ")).toBeNull();
  });

  it("prefers a saved home over the network estimate and preserves existing settings", async () => {
    const { sqlite, d1 } = createDatabase();
    try {
      const away = resolveHomeLocation("Portland", "OR")!;
      const settings = new D1SettingsRepository(d1, away);
      sqlite.exec(`INSERT INTO family_config (id, config_json) VALUES (1, '{"legacy":true}')`);
      expect(await settings.getLocation()).toEqual({ ...away, saved: false });
      const context = new RouterContextProvider();
      context.set(cloudflareContext, {
        env: { DB: d1, FAMILY_ID: "test" } as Env, ctx: {} as ExecutionContext,
        family: { id: "test", subject: "owner", email: "owner@example.com", browserSessionHash: "session" },
      });
      const submit = (place: string, nickname = " Alex ", intent = "save-profile") => saveSettings({
        context, params: {}, request: new Request("https://example.com/settings", {
          method: "POST", body: new URLSearchParams({ intent, fullName: " Alex Smith ", nickname, place, timezone: "UTC" }),
        }),
      } as Parameters<typeof saveSettings>[0]);
      expect(await submit("")).toMatchObject({ status: 302 });
      expect(await settings.getProfile()).toEqual({ name: { fullName: "Alex Smith", nickname: "Alex" }, location: { ...away, saved: false } });
      expect(await submit("New Braunfels, Texas")).toMatchObject({ status: 302 });
      expect(await submit("Unknown City, TX", "Wrong")).toHaveProperty("error");
      expect(await submit("El Paso, TX", "x".repeat(51))).toHaveProperty("error");
      expect(await submit("El Paso, TX", "", "save-family")).toHaveProperty("error");
      expect((await settings.getProfile()).name?.nickname).toBe("Alex");
      expect(await submit("", "")).toMatchObject({ status: 302 });
      expect((await settings.getProfile()).name?.nickname).toBe("");
      expect(await settings.getLocation()).toEqual({ ...home, saved: true });
      expect(sqlite.prepare("SELECT json_extract(config_json, '$.legacy') AS legacy FROM family_config").get()).toEqual({ legacy: 1 });
    } finally {
      sqlite.close();
    }
  });

  it("keeps overlapping family records and credentials in separate databases", async () => {
    const first = createDatabase();
    const second = createDatabase();
    try {
      for (const [database, familyId, owner] of [
        [first, "family-a", "first@example.com"],
        [second, "family-b", "second@example.com"],
      ] as const) {
        database.sqlite.prepare("INSERT INTO family_workspace VALUES (1, ?, ?)").run(familyId, owner);
        const family = await requireFamilyDatabase(database.d1, familyId);
        expect(family).toEqual({ id: familyId, ownerEmail: owner });
        await new D1SettingsRepository(database.d1).saveProfile({ fullName: familyId, nickname: "" }, { ...home, city: familyId });
        await new D1IntegrationCredentialsRepository(database.d1).save({
          provider: "gmail", encryptedPayload: familyId, initializationVector: "iv", expiresAt: null, scopes: [],
        });
        await new D1MessagesRepository(database.d1).insert({
          gmailMessageId: "same-gmail-id", gmailThreadId: "thread", subject: familyId,
          senderName: null, senderEmail: "teacher@example.com", receivedAt: "2026-11-01T12:00:00Z",
          bodyText: familyId, rawBodyText: null, sourceLabel: "app-filter",
        });
      }
      expect((await new D1MessagesRepository(first.d1).findById(1))?.subject).toBe("family-a");
      expect((await new D1MessagesRepository(second.d1).findById(1))?.subject).toBe("family-b");
      expect((await new D1SettingsRepository(first.d1).getLocation()).city).toBe("family-a");
      expect((await new D1SettingsRepository(second.d1).getLocation()).city).toBe("family-b");
      expect((await new D1IntegrationCredentialsRepository(first.d1).get("gmail"))?.encryptedPayload).toBe("family-a");
      expect((await new D1IntegrationCredentialsRepository(second.d1).get("gmail"))?.encryptedPayload).toBe("family-b");
      // A future background job must fail before operating on a mismatched binding.
      await expect(requireFamilyDatabase(first.d1, "family-b")).rejects.toMatchObject({ status: 503 });
      await expect(requireFamilyDatabase(second.d1, "family-a")).rejects.toMatchObject({ status: 503 });
    } finally {
      first.sqlite.close();
      second.sqlite.close();
    }
  });

  it("requires explicit database ownership and an authenticated OAuth browser", async () => {
    const { sqlite, d1 } = createDatabase();
    try {
      await expect(requireFamilyDatabase(d1, "family-a")).rejects.toMatchObject({ status: 503 });
      expect(() => new D1OAuthSessionsRepository(d1, "")).toThrow("authenticated browser");
      expect(sqlite.prepare("SELECT * FROM family_workspace").all()).toEqual([]);
    } finally {
      sqlite.close();
    }
  });

  it("preserves the message, action, and calendar workflow", async () => {
    const { sqlite, d1 } = createDatabase();
    try {
      const messages = new D1MessagesRepository(d1);
      const actions = new D1ProposedActionsRepository(d1);
      const links = new D1CalendarLinksRepository(d1);
      const messageId = await messages.insert({
        gmailMessageId: "gmail-1",
        gmailThreadId: "thread-1",
        subject: "Concert",
        senderName: "Teacher",
        senderEmail: "teacher@school.example",
        receivedAt: "2026-10-17T12:00:00Z",
        bodyText: "Concert at 7 PM",
        rawBodyText: "Concert at 7 PM",
        sourceLabel: "app-filter",
      });
      expect(await messages.existsByGmailId("gmail-1")).toBe(true);
      expect(await messages.claimNextQueued()).toMatchObject({
        id: messageId,
        status: "processing",
        attemptCount: 1,
      });
      await messages.markProcessed(messageId, "model", "prompt-v1");

      const actionId = await actions.create({
        messageId,
        actionType: "calendar_event",
        childName: "Harlee",
        title: "Choir Concert",
        startAt: "2026-10-20T19:00:00-05:00",
        endAt: null,
        allDay: false,
        location: "Auditorium",
        description: null,
        reminderOffsetsMinutes: [60],
        confidence: 0.95,
        ambiguityReason: null,
        interpretationSummary: null,
        sourceExcerpt: null,
        originalPayloadJson: "{}",
      });
      const payload = {
        actionType: "calendar_event" as const,
        childName: "Harlee",
        title: "Choir Concert",
        startAt: "2026-10-20T19:00:00-05:00",
        endAt: null,
        allDay: false,
        location: "Auditorium",
        description: null,
        reminderOffsetsMinutes: [60],
      };
      expect(await messages.listReviewInbox()).toMatchObject([
        { message: { id: messageId }, actionCount: 1, awaitingCount: 1 },
      ]);
      await actions.approve(actionId, payload);
      expect(await actions.claimApproved()).toMatchObject({ id: actionId, status: "writing" });
      await actions.setResolvedPayload(actionId, payload);
      await links.create(actionId, "calendar-1", "event-1", null);
      await actions.markCompleted(actionId);
      expect(await links.findByActionId(actionId)).toMatchObject({ googleEventId: "event-1" });
      expect(await actions.listCalendarMemoryCandidates(payload.startAt, "Harlee")).toHaveLength(1);
      expect(await links.listHistory()).toMatchObject([
        { actionTitle: "Choir Concert", sourceSubject: "Concert" },
      ]);
    } finally {
      sqlite.close();
    }
  });

  it("stores settings and health incidents", async () => {
    const { sqlite, d1 } = createDatabase();
    try {
      const settings = new D1SettingsRepository(d1);
      expect(await settings.getLocation()).toMatchObject({ saved: false });
      await settings.saveProfile({ fullName: "", nickname: "" }, home);
      expect(await settings.getLocation()).toEqual({ ...home, saved: true });
      const incidents = new D1HealthIncidentsRepository(d1);
      const first = await incidents.recordOpen("test", "First");
      const updated = await incidents.recordOpen("test", "Updated");
      expect(updated).toMatchObject({ id: first.id, message: "Updated", status: "open" });
      expect(await incidents.resolve("test")).toMatchObject({ status: "resolved" });
    } finally {
      sqlite.close();
    }
  });

  it("consumes each OAuth state session only once", async () => {
    const { sqlite, d1 } = createDatabase();
    try {
      const sessions = new D1OAuthSessionsRepository(d1, "parent-browser");
      await sessions.create({
        stateHash: "state-hash",
        service: "calendar",
        codeVerifier: "verifier",
        redirectUri: "https://app.example/auth/google/calendar/callback",
        returnTo: "/settings",
      });
      await expect(new D1OAuthSessionsRepository(d1, "other-browser")
        .consume("state-hash", "calendar")).resolves.toBeNull();
      await expect(sessions.consume("state-hash", "calendar")).resolves.toEqual({
        service: "calendar",
        codeVerifier: "verifier",
        redirectUri: "https://app.example/auth/google/calendar/callback",
        returnTo: "/settings",
      });
      await expect(sessions.consume("state-hash", "calendar")).resolves.toBeNull();
    } finally {
      sqlite.close();
    }
  });

  it("exchanges a PKCE authorization and reads back encrypted tokens", async () => {
    const { sqlite, d1 } = createDatabase();
    try {
      const sessions = new D1OAuthSessionsRepository(d1, "parent-browser");
      const credentials = new D1IntegrationCredentialsRepository(d1);
      const authorizationUrl = new URL(await createGoogleAuthorizationUrl({
        service: "calendar",
        clientId: "client-id",
        redirectUri: "https://app.example/auth/google/calendar/callback",
        sessions,
      }));
      expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe("S256");
      expect(authorizationUrl.searchParams.get("include_granted_scopes")).toBeNull();
      expect(authorizationUrl.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/calendar.events.owned");

      const env = {
        GOOGLE_CLIENT_ID: "client-id",
        GOOGLE_CLIENT_SECRET: "client-secret",
        TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
      };
      let exchanges = 0;
      await expect(completeGoogleAuthorization({
        service: "calendar", code: "authorization-code", state: authorizationUrl.searchParams.get("state")!,
        env, sessions: new D1OAuthSessionsRepository(d1, "another-browser"), credentials,
        fetcher: async () => { exchanges++; return new Response("{}"); },
      })).rejects.toThrow("invalid or has expired");
      expect(exchanges).toBe(0);
      expect(await credentials.get("calendar")).toBeNull();
      await expect(completeGoogleAuthorization({
        service: "calendar",
        code: "authorization-code",
        state: authorizationUrl.searchParams.get("state")!,
        env,
        sessions,
        credentials,
        fetcher: async () => new Response(JSON.stringify({
          access_token: "access-token",
          refresh_token: "refresh-token",
          expires_in: 3600,
          scope: "https://www.googleapis.com/auth/calendar.events.owned",
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      })).resolves.toBe("/settings");
      expect((await credentials.get("calendar"))?.encryptedPayload).not.toContain("access-token");
      await expect(new GoogleTokenManager(env, credentials).getAccessToken("calendar"))
        .resolves.toBe("access-token");
    } finally {
      sqlite.close();
    }
  });
});
