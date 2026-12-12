# Google setup for the pilot

Google serves two separate purposes in the ParentSquare pilot. Firebase Authentication uses Google sign-in for the parent account. A separate, optional Google Calendar connection authorizes writing school events to a calendar the parent owns.

1. Follow [family access](family-access.md) to configure Firebase Google sign-in and provision the household.
2. When Calendar delivery is ready, enable the Google Calendar API and configure the web OAuth client using [Cloudflare OAuth and Google verification](cloudflare-oauth-verification.md).
3. Connect Calendar from the signed-in workspace and select an owned calendar, preferably a dedicated school calendar for the pilot.
4. Verify one approved event creates one calendar entry. Verify a subsequent change updates the same entry and that disconnecting Calendar leaves ParentSquare imports and dashboard access available.

ParentSquare account discovery occurs on the Mac and needs no Google grant.
