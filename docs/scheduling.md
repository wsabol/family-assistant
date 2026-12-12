# Pilot scheduling

These are planned jobs for the ParentSquare pilot. Start with a manual import command and schedule it after sign-in, discovery, and repeat imports work on the household's Mac.

| Job | Location | Responsibility |
| --- | --- | --- |
| ParentSquare import | Mac under the parent's user account | Fetch a bounded window of records and upload new or changed data. |
| Interpretation | Scheduled Cloudflare Worker | Claim pending D1 revisions, interpret them, and reconcile related school events and actions. |
| Delivery | Cloudflare background job | Write approved Calendar changes and send due reminders, digests, or reconnect notices. |

## Mac authentication and recovery

Keep the importer running under the parent’s Mac user account so it can reuse its session between polls. Store ParentSquare credentials in macOS Keychain. Keep the authenticated session in memory between polls and use a separate Keychain entry for the household-scoped upload token. ParentSquare passwords, cookies, and MFA codes stay on the Mac. Use MFA codes only to complete the active challenge.

After a restart or session expiry, the importer can sign in again using Keychain credentials. If ParentSquare requires MFA, pause fetching and report **Reconnect required**. The parent completes the challenge locally. Retry transient failures with backoff. Keep the last successful sync time visible if the Mac sleeps or goes offline.

## Cloudflare retries

A committed source revision is the unit of interpretation. Claim pending work with a recoverable lease, requeue expired leases, and make results idempotent when a revision is processed again. Write the latest source status only after a successful import. Keep notification delivery separate from sync so a reconnect or replay does not resend old reminders.
