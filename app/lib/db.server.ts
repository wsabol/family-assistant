import type { RouterContextProvider } from "react-router";

import { cloudflareContext } from "../context";
import { D1CalendarLinksRepository } from "../../src/db/d1/calendar-links";
import { D1HealthIncidentsRepository } from "../../src/db/d1/health-incidents";
import { D1IntegrationCredentialsRepository } from "../../src/db/d1/integration-credentials";
import { D1MessagesRepository } from "../../src/db/d1/messages";
import { D1OAuthSessionsRepository } from "../../src/db/d1/oauth-sessions";
import { D1ProposedActionsRepository } from "../../src/db/d1/proposed-actions";
import { D1SettingsRepository } from "../../src/db/d1/settings";
import { D1ParentSquareRepository } from "../../src/db/d1/parentsquare";

export function getRepositories(context: Readonly<RouterContextProvider>) {
  const { env, family, detectedLocation } = context.get(cloudflareContext);
  if (!family || family.id !== env.FAMILY_ID) {
    throw new Response("Please sign in to access your family", { status: 401 });
  }
  const db = env.DB;
  return {
    actions: new D1ProposedActionsRepository(db),
    calendarLinks: new D1CalendarLinksRepository(db),
    credentials: new D1IntegrationCredentialsRepository(db),
    health: new D1HealthIncidentsRepository(db),
    messages: new D1MessagesRepository(db),
    oauthSessions: new D1OAuthSessionsRepository(db, family.browserSessionHash),
    parentSquare: new D1ParentSquareRepository(db),
    settings: new D1SettingsRepository(db, detectedLocation),
  };
}
