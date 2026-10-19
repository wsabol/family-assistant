# Cloudflare OAuth and Google verification

The Worker uses separate Google grants for Gmail and Calendar. Gmail is read-only; Calendar access is limited to events on calendars the user owns. OAuth tokens are encrypted before they are stored in D1.

## Required deployment configuration

Set these Worker secrets instead of committing them:

```sh
npx wrangler secret put AI_API_KEY
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put TOKEN_ENCRYPTION_KEY
```

Generate `TOKEN_ENCRYPTION_KEY` with `openssl rand -base64 32`. Keep the same key for the life of stored OAuth credentials; changing it requires reconnecting Google accounts.

`LEGAL_OPERATOR_NAME` and `PRIVACY_CONTACT_EMAIL` are public configuration and are set to `Will Sabol` and `wsabol39@gmail.com` in `wrangler.jsonc`.

Apply D1 migrations before connecting either service:

```sh
npm run d1:migrate:local
npx wrangler d1 migrations apply family-assistant --remote
```

Protect the workspace routes with Cloudflare Access or equivalent authentication before deployment. Keep `/about`, `/privacy`, and `/terms` publicly reachable so Google can review them. Do not treat the Google integration grant as application login.

## Google Cloud configuration

Enable the Gmail API and Google Calendar API. Create a Web application OAuth client and add both production callback URLs exactly:

- `https://familyceo.com/auth/google/gmail/callback`
- `https://familyceo.com/auth/google/calendar/callback`

Configure the consent screen with these scopes:

- `https://www.googleapis.com/auth/gmail.readonly`
- `https://www.googleapis.com/auth/calendar.events.owned`

Use the production domain for the application homepage, privacy policy, and terms:

- `https://familyceo.com/about`
- `https://familyceo.com/privacy`
- `https://familyceo.com/terms`

Before submission, set `LEGAL_OPERATOR_NAME` and `PRIVACY_CONTACT_EMAIL`, verify the domain in Google Search Console, and confirm the consent-screen app name matches the public homepage.

## Verification package

The Gmail read-only scope is restricted. A public app must complete Google's OAuth verification, and storing or transmitting restricted Gmail data on a server can require an independent security assessment. Prepare:

1. A demonstration video showing the complete Gmail and Calendar authorization flows, sender filtering, review, calendar creation, and disconnection.
2. A written explanation that Gmail content is retrieved only after a push notification, checked against user-managed sender rules, and used to propose family actions.
3. A written explanation that Calendar access creates or updates only user-approved events on calendars the user owns.
4. Screenshots of the consent screen and the public homepage, privacy policy, and terms.
5. Test credentials or reviewer instructions if Google requests them.

Do not submit the app for verification while either legal page displays its missing-configuration warning.
