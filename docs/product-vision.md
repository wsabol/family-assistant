# Chaos Coordinator for ParentSquare

Chaos Coordinator helps parents keep up with school announcements, changes, and deadlines from ParentSquare. The first pilot is the founder's household. The longer-term product is a consumer service families can use directly or through an assistant they already use.

## How families use it

| Experience | What it provides |
| --- | --- |
| Dashboard | Upcoming events, deadlines, things to bring or complete, recent changes, and the latest successful sync. |
| School chat | Answers grounded in imported school records, with links back to ParentSquare. |
| Read-only MCP | Access to the same household data from compatible assistants. Families can use MCP as their main interface. |
| Calendar and email | Optional Google Calendar updates, email digests, reminders, and reconnect notices. |

## Scope

ParentSquare is the sole school data source. The pilot reads through the parent account and discovers the children, schools, and available groups already linked to it. Parents confirm the imported details and can correct a child's assignment. The assistant keeps school-specific memory, including which children an item applies to, what changed, and what still needs doing.

SMS, phone-number onboarding, Gmail and other mailbox ingestion, school-admin tools, and writes to ParentSquare are outside the product scope. Email is an outbound delivery channel. Hosted ParentSquare onboarding is a future consumer release decision. The pilot uses a Mac importer because the client relies on ParentSquare's unofficial web interface and may require human reauthentication.

## Build order

1. **Import and show school records.** Run the Mac importer manually, send records to Cloudflare, and show recent posts, upcoming events, original links, and sync status. Verify that all three children are discovered without retyping profiles and that edited posts update on reimport.
2. **Interpret posts and validate event matching.** Store actionable items and source-linked revisions. Review repeats, changed times, cancellations, ambiguous child assignments, and informational posts using a real school week.
3. **Expose read-only MCP and add school chat.** Use the same household data and source links. Surface freshness when sync is interrupted.
4. **Enable calendar writes and email delivery.** Start after matching is reliable. Verify that repeat imports and retries cannot create duplicate calendar events or reminders.

Related docs include [architecture](architecture.md), [pilot scheduling](scheduling.md), [family access](family-access.md), and [notifications](alerts.md).
