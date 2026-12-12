# ParentSquare pilot architecture

The Mac reads ParentSquare. Cloudflare stores and interprets school records and serves the dashboard, chat, and read-only MCP. The existing React Router Worker, D1, family authentication, and event extraction and review logic are starting points. The current ingestion endpoint accepts ParentSquare batches with interpretation fields already populated. The importer, cloud interpretation job, revision history, new dashboard, and MCP are planned work. The flow below describes the pilot design.

```mermaid
flowchart TD
    PS[ParentSquare] --> Mac[Mac importer]
    Mac --> Ingest[Cloudflare ingestion]
    Ingest --> DB[(D1 school records)]
    DB --> Job[Interpretation job]
    Job --> Memory[(D1 events and actions)]
    Memory --> App[Dashboard and chat]
    Memory --> MCP[Read-only MCP]
    Memory --> Delivery[Calendar and email]
```

## Import and ingestion

Run the read-only Python `parentsquare-client` on the Mac. Discover parent-visible students, schools, and classroom groups, then fetch recent school and group posts and upcoming events. Include source IDs, URLs, timestamps, and child or group links when available. Re-read a recent window each run to capture edits. Record the coverage and time of the latest successful sync.

The ingestion endpoint verifies a dedicated household-scoped importer token and uses the configured family database. It validates and upserts source records by household and ParentSquare identity and compares normalized content hashes. An identical copy leaves interpretation state unchanged. A changed post creates a revision, which can be processed again. Preserve source memberships when the same post appears in multiple feeds. ParentSquare credentials and cookies stay on the Mac.

## Interpretation

A scheduled Worker claims pending source revisions from D1. It extracts events, dates, deadlines, instructions, and child scope, then compares each item with likely matches using school, group, child, and date. Keep the source record and the interpretation separately so a rule change or retry can reprocess a revision without changing its evidence.

| Result | Interpretation |
| --- | --- |
| Repeat | Link the source to the existing event. Create no additional event. |
| Reminder | Link to the existing event and capture any new instruction. |
| Update or cancellation | Record the change and link the evidence. Hold ambiguous matches for review before any external write. |
| New event or action | Create a source-linked item. A single post can yield several items. |
| Informational | Keep it available for search. Exclude it from reminders and calendar writes. |

School or group membership can suggest who a post applies to. Keep uncertain child assignments open. Preserve links from every interpreted item to the source revisions that support it. Treat missing posts from a bounded fetch as inconclusive. A missing post alone does not establish cancellation.

## Reads and delivery

The dashboard, chat, and MCP read the same household data, including source links and sync freshness. MCP exposes parent-facing reads only. A separate delivery job handles approved Calendar changes and outbound email. Record external event IDs and delivery attempts so retries remain safe. Review uncertain decisions before changing an external event or sending a reminder.

See [product vision](product-vision.md) and [pilot scheduling](scheduling.md).
