# Family identity and database isolation

The pilot uses Firebase Authentication with Google sign-in at `https://chaoscoordinator.ai`, retaining a separate Worker deployment and D1 database per family for the initial pilot. The Worker verifies Firebase ID tokens with `jose`, including signature, project issuer/audience, expiry, subject, verified email, authentication time, and Google sign-in provider. Optional Google Calendar authorization uses a separate connection flow.

This fits the one-household launch without rewriting every repository or moving existing history. Settings and credentials remain singleton/provider-keyed **within one family's database**. Adding a second family requires its own deployment, hostname, D1 database, and token-encryption key. Self-service account provisioning is outside the household pilot. Firebase Authentication does not move application data into Firebase.

## Provision the household

1. Apply D1 migrations, including `0003_family_workspace.sql`, to the intended family database. The migration preserves existing settings, tokens, messages, actions, and Calendar links. It expires unfinished Google authorization requests; restart those requests after rollout.
2. Choose a stable, nonempty family ID and the parent's Google sign-in email. Provision exactly one `family_workspace` row with an administrative database operation. Prepare a private SQL file using the actual values:

   ```sql
   INSERT INTO family_workspace (id, family_id, owner_email)
   VALUES (1, '<family-id>', '<parent-sign-in-email>');
   ```

   Run that reviewed file against the intended database using `wrangler d1 execute <database-name> --local --file <private-sql-file>` for rehearsal, then `--remote` only for the intended deployment. The placeholders are not production values. Do not commit the file containing the parent's email.
3. Create or select a Firebase project and register a web app. Enable Google under Authentication's sign-in methods. Add `chaoscoordinator.ai` to its authorized domains; add a development hostname separately when needed. Use the web app's Firebase auth domain (normally `<project-id>.firebaseapp.com`); hosting the app on Cloudflare does not itself configure a custom Firebase auth handler.
4. Configure `FAMILY_ID` to match the owner row, plus `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, and `FIREBASE_AUTH_DOMAIN` from the Firebase web app configuration. Use `.dev.vars` for development and Worker environment configuration for production. These Firebase web configuration fields are public browser configuration, not Admin credentials. Do not put a service-account private key in browser configuration. No real Firebase project values or parent identity have been supplied or provisioned by this change.
5. Configure `chaoscoordinator.ai` for the Worker and update the separate Google Calendar OAuth client's redirect URL to the new domain, as described in the OAuth verification guide. Complete any provider/domain setup before testing live sign-in. Cloudflare Access is not required for application authentication.
6. Keep a backup before migration. Follow the [D1 setup](cloudflare-data-migration.md) for new ParentSquare records. Existing records belong to the explicitly provisioned family.

An empty ownership table or a mismatched `FAMILY_ID` fails closed. Requests never claim an unprovisioned database. Do not change the stored family ID to hide a mistaken binding; correct the deployment binding instead. Database replacement/restoration must preserve the ownership row. Provision a fresh pilot database explicitly before the first import.

See Firebase's [Google sign-in instructions](https://firebase.google.com/docs/auth/web/google-signin) and [ID-token verification requirements](https://firebase.google.com/docs/auth/admin/verify-id-tokens).

## Browser sessions and Google connections

`/login` signs the parent into Firebase with Google. The browser sends its Firebase ID token to the same-origin `/auth/session` endpoint. After verifying the token and family ownership, the Worker sets a Secure, HttpOnly, SameSite=Lax authentication cookie. Private requests reverify the token; the cookie never extends the token's signed expiry. The Firebase browser SDK refreshes the cookie as it refreshes the signed-in parent's ID token. When returning after an idle period, the sign-in page can resume an existing Firebase browser sign-in. Sign-out clears both the Firebase browser state and the app's cookies.

The separate opaque `__Host-family-session` cookie binds Google integration authorization to the browser, verified Firebase UID, and family ID. Another browser, parent, wrong Google service, or expired/replayed state cannot exchange a code or overwrite integration credentials. The browser binding remains stable across Firebase token refreshes.

Public `/login`, `/about`, `/privacy`, and `/terms` pages remain available without sign-in. Private HTML requests without valid authentication redirect to sign-in; private data requests are rejected. Private responses are marked `private, no-store`; mutations and session creation/deletion require the application's own Origin. A Firebase sign-in with another Google account does not grant access to the provisioned household.

This slice verifies ID-token signatures and expiry, not Firebase administrative revocation/disablement on every request. Already-issued ID tokens may remain usable until expiry (normally about an hour). Removing/changing the database owner immediately prevents that email from accessing the family. A copied token can remain valid until expiry even after browser sign-out; account-wide revocation checks are separate work if needed.

Use HTTPS for browser development because the app uses Secure cookies. There is no authentication bypass; automated tests use synthetic signed tokens, not live family credentials.

The ParentSquare endpoint uses a separate `PARENTSQUARE_INGEST_TOKEN` for the configured family. Browser sign-in protects the dashboard. A future MCP client uses a separate read-only household grant.

Future background jobs must call `requireFamilyDatabase(db, familyId)` before constructing family repositories. They must use the intended deployment's binding; there is no request-supplied database selector. The scheduled interpretation job is planned.

## Verification

Tests cover forged/expired/wrong-project tokens, unverified emails, wrong sign-in providers, another parent's identity, public/private request boundaries, cross-origin mutations, cookie-backed sessions and logout, browser-bound OAuth, overlapping record IDs in two databases, wrong-family bindings, and migration preservation. Actual Firebase configuration, the real owner row, domain setup, and a live sign-in/OAuth walkthrough remain deployment setup work.
