# Cloudflare OAuth and Google verification

The ParentSquare pilot uses Firebase Google sign-in for the application account and a separate optional OAuth grant for Google Calendar. Calendar credentials are encrypted before storage in D1. Calendar setup can wait until the pilot is ready to write approved events.

## Deployment configuration

Complete [family access setup](family-access.md) and apply D1 migrations before connecting Calendar. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `TOKEN_ENCRYPTION_KEY` as Worker secrets. Generate the encryption key with `openssl rand -base64 32` and retain it for the life of the encrypted tokens. Changing it requires reconnecting Calendar.

## Calendar grant

Enable the Google Calendar API and register a Web application OAuth client. Configure the production callback and events scope:

- Callback `https://chaoscoordinator.ai/auth/google/calendar/callback`
- Scope `https://www.googleapis.com/auth/calendar.events.owned`

Use `https://chaoscoordinator.ai/about`, `/privacy`, and `/terms` for the public app information. Before any verification submission, check that the pages describe the actual deployed ParentSquare and Calendar behavior and that the public operator and privacy contact configuration are complete. Prepare a walkthrough that shows authorization, selection of the owned school calendar, an approved event write, and disconnection. Check Google's current verification requirements at that time.

The pilot requests only the Calendar events scope. The migration removes old Gmail tokens and pending Gmail sessions from D1. If you previously granted Gmail access, you can revoke the old grant in your Google Account and reconnect Calendar if needed. Remove the old Gmail callback and scope from the OAuth client configuration when updating the deployment.
