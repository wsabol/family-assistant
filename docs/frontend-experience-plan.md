# Pilot frontend experience

## Purpose

The pilot frontend helps a parent answer two questions quickly on a phone:

1. What important school information needs my attention now?
2. Where can I find the complete calendar, task, announcement, and family context when I need it?

ParentSquare remains the source of school records. The frontend reorganizes those records around the family's needs instead of recreating ParentSquare's post feed.

## What stays the same

The new experience changes the app's information architecture, not its established platform and access model. Retain:

- Firebase Authentication with Google sign-in for the parent account
- The existing authenticated family session and family-scoped access controls
- React Router running on Cloudflare Workers
- D1 as the household data store, including explicit family ownership
- The separate household-scoped token used by the Mac ParentSquare importer
- ParentSquare as the sole inbound school-data source
- Google Calendar as an optional, separately authorized delivery connection in a later phase
- Existing account sign-out and public About, Privacy, and Terms pages

The current email-oriented dashboard, review queue, message details, health presentation, and desktop-first sidebar are transitional. Reuse their underlying authentication, calendar, and infrastructure code where it still fits, but do not preserve their information architecture merely to avoid changing routes or screens.

## Product model

A source post can produce more than one user-facing object:

- An **announcement** resurfaces meaningful school information in a concise, feed-style history.
- An **event** places dated information on the calendar.
- A **task** captures something the family needs to do.
- An **important timeline item** brings a timely event, task, change, or announcement onto Home.

Every derived object keeps a link to its original ParentSquare post. A source post can appear in several forms without duplicating the underlying record.

For example, a post announcing that a teacher's resignation is effective December 18 can remain an announcement and produce a possible December 17 last-day reminder. Because the last day is inferred rather than explicit, the reminder must say so and show a warning.

## Navigation

Use a mobile-first bottom navigation with five destinations:

| Destination | Purpose |
| --- | --- |
| Home | Important items for the current day and near future |
| Calendar | Complete dated school-event history and schedule |
| Tasks | ParentSquare-derived checklist and reminders |
| Announcements | Meaningful school information, newest first |
| More | Settings, sync details, and account controls |

The current desktop sidebar can become a responsive secondary treatment, but the phone experience is the design baseline.

## Home

### Family timeline

Home uses one combined chronological timeline for the family. It does not create a separate lane for each child. Each item includes:

- Title and date or time
- A short explanation of why it matters
- Child label and color; use multiple labels when an item applies to multiple children
- School name
- Warning state when applicable
- Link to the underlying detail and ParentSquare source

Only items judged important belong on Home. Examples include deadlines, closures, schedule changes, required actions, things to bring, and other high-impact updates. Complete event and task collections live on their dedicated pages.

### Calendar-week behavior

Weeks run Monday through Sunday.

- Monday through Wednesday: **Today**, **Tomorrow**, and **Later This Week**
- Thursday and Friday: **Today**, **Tomorrow**, remaining weekend items, and **Next Week**
- Saturday and Sunday: **Today**, remaining weekend items, and **Next Week**

When Next Week is present, show every important item; do not truncate it behind a “View all” control.

Hide empty time sections. When the entire timeline is empty, explain that there are no important upcoming items and provide links to Calendar and Announcements.

### Uncertainty

- Show an uncertain item with a date in the relevant timeline position with a visible warning.
- Keep an uncertain item without a date in a separate Needs Review area.
- Explain the uncertainty in plain language, such as “Date inferred from the effective resignation date.”
- Do not write inferred items to an external calendar automatically.

The interaction for resolving a warning or review item is intentionally deferred. The pilot plan must not assume inline resolution or a dedicated review workflow yet.

### Sync status

Show a compact status line near the top of Home when syncing is healthy. Make it a prominent alert only when data is stale, an import failed, or ParentSquare requires reconnection.

The status should distinguish:

- Up to date, including the latest successful sync time
- Stale, retaining and dating the last known good data
- Failed, with a useful recovery message
- Reconnect required, directing the parent to complete authentication on the Mac

Detailed run information belongs under More.

## Announcements

Announcements use a feed-style, newest-first presentation, but they are not a copy of the ParentSquare feed. Include posts judged to contain meaningful school information or updates; omit low-value feed noise.

Each announcement includes:

- Generated title when the source has no useful title
- Concise summary
- Publication date
- Child labels and colors
- School and group context when relevant
- Unread indicator
- Link to the original ParentSquare post

Opening an announcement marks it read automatically. Allow the parent to mark it unread again. Show an unread count in navigation.

Older announcements remain available through pagination and search. Search should cover announcement titles and summaries at minimum. The detail view may include the fuller imported content and extracted images when useful, while keeping the original source link prominent.

## Calendar

Use a standard month grid as the default mobile view. Represent events with child-colored markers. Selecting a date opens that day's events beneath the grid or in a mobile sheet.

Calendar contains the complete set of dated school events, not only items important enough for Home. Event details include:

- Date and time or all-day state
- Title, description, and location
- Child, school, and group context
- ParentSquare source link
- Warning and explanation for uncertain or inferred details

Uncertain dated events remain visible with a warning. Calendar display does not mean that an item has been approved for an external Google Calendar write.

## Tasks

Tasks are derived only from ParentSquare posts. The pilot does not support parent-created tasks.

Provide views or filters for open, completed, and dismissed tasks. Each task includes its due date when known, child and school context, source link, and any uncertainty warning.

Supported actions are:

- Complete
- Dismiss as not applicable
- Undo either action

Dismissal changes the task's local state; it does not delete the source record.

## More and Settings

### Children

ParentSquare discovery creates the child records. A parent may edit only local presentation fields:

- Display name
- Short label
- Color

Preserve the original ParentSquare name and identifier for syncing and matching.

### Schools and groups

Show each child's discovered school and group memberships as read-only information. Imports update these assignments. Do not let the parent add, remove, or reassign schools or groups in the pilot.

### Other pages

More also provides:

- Detailed sync status and recent import runs
- Calendar connection settings when that phase is enabled
- Account and sign-out controls
- About, privacy, and terms links

## Shared interaction and visual rules

- Use the configured child color consistently across Home, Calendar, Tasks, Announcements, and Settings.
- Never rely on color alone; always include a readable child label.
- Prefer short stacked cards and touch targets suitable for one-handed phone use.
- Keep the ParentSquare source link available from every announcement, event, task, and important timeline item.
- Distinguish imported facts from system inference in both wording and visual treatment.
- Preserve scroll and filter state when returning from a detail view.
- Use skeletons for initial loading and local action feedback for read, complete, and dismiss changes.

## Empty, degraded, and error states

| Area | State |
| --- | --- |
| Home | No important upcoming items; link to the full Calendar and Announcements |
| Calendar | No events for the selected month or day |
| Tasks | No open tasks; completed and dismissed history remains accessible |
| Announcements | No matching announcements, with a way to clear search |
| Sync | Continue showing last known data with its age; never imply the data is current when stale |
| Source link | Explain when an original ParentSquare URL is missing or unavailable |

## Data and backend requirements

The current `ps_*` schema stores discovered schools, students, groups, posts, extracted post events, calendar events, and basic sync-run timestamps. The frontend needs additional durable state or read models for:

- Local child display name, short label, and color keyed by ParentSquare student ID
- Announcement eligibility, generated title, and read timestamp
- Task status: open, completed, or dismissed, with change timestamps
- Importance judgment and explanation for Home eligibility
- Explicit-versus-inferred provenance for derived fields
- Sync outcome, coverage, error category, and last successful completion
- Search and pagination over announcements

Do not store school or group assignment overrides. Those remain importer-owned.

Prefer source-linked derived records over adding UI state directly to imported post payloads. A reimport or changed source hash must not erase read state, task completion, dismissal, or local child presentation settings.

## Route transition

The existing routes are organized around the retired email workflow. Move toward this route structure as the underlying reads become available:

| Route | Experience |
| --- | --- |
| `/` | Home timeline and sync summary |
| `/calendar` | Month calendar and day details |
| `/tasks` | Open and historical tasks |
| `/announcements` | Searchable, paginated announcement history |
| `/announcements/:postId` | Announcement detail |
| `/more` | Secondary navigation and account controls |
| `/settings/children` | Editable child presentation settings |
| `/settings/schools` | Read-only schools and group memberships |
| `/sync` | Detailed sync state and import history |

Do not rename or remove old routes until their replacement read models and pages work. This prevents the frontend redesign from getting ahead of the ParentSquare data path.

## Implementation phases

### 1. ParentSquare read layer

- Add repositories or query services for schools, students, groups, posts, events, and sync runs.
- Add durable local child presentation settings.
- Define important-item, announcement, task, and uncertainty read models.
- Verify that repeat imports preserve local UI state.

### 2. Mobile shell and settings

- Replace the primary app navigation with the responsive bottom navigation.
- Add More, child settings, read-only school/group settings, and sync details.
- Establish the shared child-label, warning, source-link, empty-state, and loading components.

### 3. Useful read-only experience

- Build Home with calendar-week buckets and sync freshness.
- Build Announcements with details, read state, pagination, and search.
- Build the month Calendar and event day details.

### 4. Task actions and state

- Add Tasks with open, completed, and dismissed filters.
- Add complete, dismiss, and undo mutations.
- Confirm that imported revisions do not duplicate or reset tasks.

### 5. Later integrations

- Add the unresolved warning/review workflow after its interaction is decided.
- Add Google Calendar delivery only after matching and idempotency are reliable.
- Add school chat and read-only MCP after the pilot read experience is trustworthy.

## Pilot acceptance criteria

- A parent can identify every important item for today, tomorrow, and the applicable current- or next-week window from Home.
- All three children are represented consistently by their configured labels and colors.
- Meaningful posts appear as announcements without reproducing every ParentSquare feed item.
- Opening an announcement updates its read state, and older announcements remain searchable and paginated.
- The Calendar shows all dated school events in a month grid, including warned uncertain items.
- ParentSquare-derived tasks can be completed, dismissed, and restored.
- Child display fields are editable while school and group assignments remain read-only.
- Every derived item links back to its source, and inferred information is never presented as confirmed fact.
- Stale or failed syncs remain visible and never masquerade as current data.

