import { DateTime } from "luxon";
import type { D1DatabaseLike } from "./client.js";

const childColors = ["#2f6f62", "#b25d42", "#8a5a9f", "#3f6fa3", "#9a742f", "#9b4d64"];

type StudentPayload = { id: number; name: string; school_id: number | null; school_name: string | null; grade_level: string | null };
type SchoolPayload = { id: number; name: string };
type GroupPayload = { id: number; name: string; school_id: number; student_ids: number[] };
type Evidence = { confidence: number; ambiguity_reason: string | null };
type PostEventPayload = Evidence & {
  title: string;
  type: "event" | "reminder" | "deadline" | "closure" | "update" | "cancellation";
  student_ids: number[];
  start: string | null;
  end: string | null;
  all_day: boolean;
  location: string | null;
  description: string | null;
  source_excerpt: string;
};
type PostPayload = Evidence & {
  id: string;
  title: string;
  author: string | null;
  published_at: string | null;
  source_url: string | null;
  school_ids: number[];
  group_ids: number[];
  student_ids: number[];
  body: string;
  summary: string;
  classification: string;
  images?: Array<{ source_url: string; text: string }>;
};
type CalendarPayload = {
  id: string;
  title: string;
  start: string;
  end: string;
  all_day: boolean;
  source_url: string | null;
  school_id: number;
  school_name: string | null;
  location: string | null;
  description: string | null;
};

export interface ChildPresentation {
  id: number;
  originalName: string;
  displayName: string;
  shortLabel: string;
  color: string;
  schoolId: number | null;
  schoolName: string | null;
  gradeLevel: string | null;
}

export interface SchoolContext {
  id: number;
  name: string;
  children: ChildPresentation[];
  groups: Array<{ id: number; name: string; children: ChildPresentation[] }>;
}

export interface SourceContext {
  children: ChildPresentation[];
  schools: string[];
  groups: string[];
}

export interface Announcement {
  id: string;
  title: string;
  summary: string;
  body: string;
  author: string | null;
  publishedAt: string | null;
  sourceUrl: string | null;
  readAt: string | null;
  context: SourceContext;
  images: Array<{ sourceUrl: string; text: string }>;
}

export type EventSource = { id: string; title: string; url: string | null };
type ScheduleRow = { post_id: string; ordinal: number; payload: string; post_payload: string; sources: string };

export interface SchoolEvent {
  id: string;
  postId: string | null;
  sources: EventSource[];
  title: string;
  startAt: string;
  endAt: string | null;
  allDay: boolean;
  location: string | null;
  description: string | null;
  sourceUrl: string | null;
  context: SourceContext;
  warning: string | null;
}

export interface SchoolTask {
  sources: EventSource[];
  id: string;
  postId: string;
  ordinal: number;
  title: string;
  dueAt: string | null;
  description: string | null;
  status: "open" | "completed" | "dismissed";
  changedAt: string | null;
  sourceUrl: string | null;
  context: SourceContext;
  warning: string | null;
}

export interface ImportantItem {
  sources: EventSource[];
  id: string;
  postId: string;
  title: string;
  at: string | null;
  explanation: string;
  sourceUrl: string | null;
  context: SourceContext;
  warning: string | null;
}

export interface SyncRun {
  id: string;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  lastSuccessAt: string | null;
  status: "running" | "succeeded" | "failed" | "reconnect_required";
  coverage: Record<string, number> | null;
  errorCategory: string | null;
  errorMessage: string | null;
}

type ContextMaps = {
  children: Map<number, ChildPresentation>;
  schools: Map<number, string>;
  groups: Map<number, string>;
};

function parse<T>(value: string): T {
  return JSON.parse(value) as T;
}

function fallbackTitle(post: PostPayload): string {
  const title = post.title.trim();
  if (title) return title;
  const sentence = post.summary.trim().split(/(?<=[.!?])\s/)[0]?.replace(/[.!?]+$/, "");
  return sentence?.slice(0, 90) || "School update";
}

// Older extractions turned standalone no-homework notices into dated updates or reminders.
// Filter the individual item so other events and their stored ordinals stay intact.
function isScheduleItem({ title }: { title: string }): boolean {
  return !/^no homework(?: (?:this week|next week|(?:the )?week of [a-z]+ \d{1,2}(?:,? \d{4})?))?[.!]?$/i.test(title.trim());
}

// Query neighboring UTC dates, then group and trim by the household's local day.
function localStart(event: PostEventPayload | CalendarPayload, timeZone: string) {
  if (!event.start) return null;
  if (event.all_day || event.start.length === 10) return event.start.slice(0, 10);
  return DateTime.fromISO(event.start, { zone: timeZone }).toISO() ?? event.start;
}

function inRange(start: string, from: string, through: string) {
  const day = start.slice(0, 10);
  return day >= from && day <= through;
}

function warningFor(evidence: Evidence): string | null {
  if (evidence.ambiguity_reason) return evidence.ambiguity_reason;
  return evidence.confidence < 0.8 ? "Some details were inferred from the ParentSquare post." : null;
}

function contextFor(post: PostPayload, maps: ContextMaps, eventStudentIds?: number[]): SourceContext {
  const studentIds = eventStudentIds?.length ? eventStudentIds : post.student_ids;
  return {
    children: studentIds.map((id) => maps.children.get(id)).filter((child): child is ChildPresentation => Boolean(child)),
    schools: post.school_ids.map((id) => maps.schools.get(id)).filter((name): name is string => Boolean(name)),
    groups: post.group_ids.map((id) => maps.groups.get(id)).filter((name): name is string => Boolean(name)),
  };
}

export class D1ParentSquareRepository {
  constructor(private readonly db: D1DatabaseLike) {}

  async listChildren(): Promise<ChildPresentation[]> {
    const { results } = await this.db.prepare(`
      SELECT p.payload, s.display_name, s.short_label, s.color
      FROM ps_students p LEFT JOIN ps_child_settings s ON s.student_id = p.id
      ORDER BY lower(COALESCE(s.display_name, json_extract(p.payload, '$.name')))
    `).all<{ payload: string; display_name: string | null; short_label: string | null; color: string | null }>();
    return results.map((row) => {
      const student = parse<StudentPayload>(row.payload);
      const defaultLabel = student.name.trim().split(/\s+/)[0] || `Child ${student.id}`;
      return {
        id: student.id,
        originalName: student.name,
        displayName: row.display_name ?? student.name,
        shortLabel: row.short_label ?? defaultLabel,
        color: row.color ?? childColors[Math.abs(student.id) % childColors.length],
        schoolId: student.school_id,
        schoolName: student.school_name,
        gradeLevel: student.grade_level,
      };
    });
  }

  async saveChild(input: { id: number; displayName: string; shortLabel: string; color: string }): Promise<void> {
    await this.db.prepare(`
      INSERT INTO ps_child_settings (student_id, display_name, short_label, color, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(student_id) DO UPDATE SET display_name=excluded.display_name,
        short_label=excluded.short_label, color=excluded.color, updated_at=excluded.updated_at
    `).bind(input.id, input.displayName, input.shortLabel, input.color).run();
  }

  async listSchoolContext(): Promise<SchoolContext[]> {
    const [children, schoolRows, groupRows] = await Promise.all([
      this.listChildren(),
      this.db.prepare("SELECT payload FROM ps_schools ORDER BY lower(json_extract(payload, '$.name'))").all<{ payload: string }>(),
      this.db.prepare("SELECT payload FROM ps_groups ORDER BY lower(json_extract(payload, '$.name'))").all<{ payload: string }>(),
    ]);
    const groups = groupRows.results.map((row) => parse<GroupPayload>(row.payload));
    return schoolRows.results.map((row) => {
      const school = parse<SchoolPayload>(row.payload);
      return {
        id: school.id,
        name: school.name,
        children: children.filter((child) => child.schoolId === school.id),
        groups: groups.filter((group) => group.school_id === school.id).map((group) => ({
          id: group.id,
          name: group.name,
          children: group.student_ids.map((id) => children.find((child) => child.id === id))
            .filter((child): child is ChildPresentation => Boolean(child)),
        })),
      };
    });
  }

  async countUnreadAnnouncements(): Promise<number> {
    const row = await this.db.prepare(`
      SELECT count(*) AS count FROM ps_posts p
      LEFT JOIN ps_announcement_state s ON s.post_id = p.id
      WHERE COALESCE(s.eligible, p.classification <> 'general') = 1 AND s.read_at IS NULL
    `).first<{ count: number }>();
    return row?.count ?? 0;
  }

  async listAnnouncements(query: string, page: number, perPage = 10): Promise<{ items: Announcement[]; total: number }> {
    const search = query.trim();
    const where = `COALESCE(s.eligible, p.classification <> 'general') = 1 AND (
      ? = '' OR lower(COALESCE(NULLIF(s.generated_title, ''), NULLIF(json_extract(p.payload, '$.title'), ''), 'school update')) LIKE '%' || lower(?) || '%'
      OR lower(COALESCE(json_extract(p.payload, '$.summary'), '')) LIKE '%' || lower(?) || '%'
    )`;
    const [rows, count, maps] = await Promise.all([
      this.db.prepare(`
        SELECT p.payload, s.generated_title, s.read_at FROM ps_posts p
        LEFT JOIN ps_announcement_state s ON s.post_id = p.id
        WHERE ${where}
        ORDER BY COALESCE(p.published_at, '') DESC, p.id DESC LIMIT ? OFFSET ?
      `).bind(search, search, search, perPage, (page - 1) * perPage)
        .all<{ payload: string; generated_title: string | null; read_at: string | null }>(),
      this.db.prepare(`SELECT count(*) AS count FROM ps_posts p LEFT JOIN ps_announcement_state s ON s.post_id=p.id WHERE ${where}`)
        .bind(search, search, search).first<{ count: number }>(),
      this.contextMaps(),
    ]);
    return {
      items: rows.results.map((row) => this.mapAnnouncement(row, maps)),
      total: count?.count ?? 0,
    };
  }

  async getAnnouncement(id: string): Promise<Announcement | null> {
    const [row, maps] = await Promise.all([
      this.db.prepare(`
        SELECT p.payload, s.generated_title, s.read_at FROM ps_posts p
        LEFT JOIN ps_announcement_state s ON s.post_id=p.id
        WHERE p.id=?
      `).bind(id).first<{ payload: string; generated_title: string | null; read_at: string | null }>(),
      this.contextMaps(),
    ]);
    return row ? this.mapAnnouncement(row, maps) : null;
  }

  async setAnnouncementRead(id: string, read: boolean): Promise<void> {
    await this.db.prepare(`
      INSERT INTO ps_announcement_state (post_id, eligible, read_at, updated_at)
      SELECT id, classification <> 'general', ${read ? "datetime('now')" : "NULL"}, datetime('now')
      FROM ps_posts WHERE id=?
      ON CONFLICT(post_id) DO UPDATE SET read_at=excluded.read_at, updated_at=excluded.updated_at
    `).bind(id).run();
  }

  async listCalendarEvents(fromDate: string, throughDate: string, timeZone: string): Promise<SchoolEvent[]> {
    const [postRows, calendarRows, maps] = await Promise.all([
      this.db.prepare(`
        SELECT * FROM ps_schedule
        WHERE date(start_at) BETWEEN date(?, '-1 day') AND date(?, '+1 day')
        ORDER BY start_at, post_id, ordinal
      `).bind(fromDate, throughDate).all<ScheduleRow>(),
      this.db.prepare(`
        SELECT school_id, id, payload FROM ps_calendar_events
        WHERE date(start_at) BETWEEN date(?, '-1 day') AND date(?, '+1 day') ORDER BY start_at, id
      `).bind(fromDate, throughDate).all<{ school_id: number; id: string; payload: string }>(),
      this.contextMaps(),
    ]);
    const postEvents = postRows.results.map((row): SchoolEvent => {
      const event = parse<PostEventPayload>(row.payload);
      const post = parse<PostPayload>(row.post_payload);
      return {
        id: `post:${row.post_id}:${row.ordinal}`,
        postId: row.post_id,
        sources: parse<EventSource[]>(row.sources),
        title: event.title,
        startAt: localStart(event, timeZone)!,
        endAt: event.end,
        allDay: event.all_day,
        location: event.location,
        description: event.description,
        sourceUrl: post.source_url,
        context: contextFor(post, maps, event.student_ids),
        warning: warningFor(event),
      };
    });
    const calendarEvents = calendarRows.results.map((row): SchoolEvent => {
      const event = parse<CalendarPayload>(row.payload);
      return {
        id: `calendar:${row.school_id}:${row.id}`,
        postId: null,
        sources: [],
        title: event.title,
        startAt: localStart(event, timeZone)!,
        endAt: event.end,
        allDay: event.all_day,
        location: event.location,
        description: event.description,
        sourceUrl: event.source_url,
        context: { children: [], schools: [event.school_name ?? maps.schools.get(event.school_id) ?? "School"], groups: [] },
        warning: null,
      };
    });
    return [...postEvents.filter(isScheduleItem), ...calendarEvents]
      .filter(item => inRange(item.startAt, fromDate, throughDate))
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }

  async listTasks(status: SchoolTask["status"]): Promise<SchoolTask[]> {
    const [rows, maps] = await Promise.all([
      this.db.prepare(`
        SELECT e.*,
          COALESCE(s.status, 'open') AS status, s.changed_at
        FROM ps_schedule e
        LEFT JOIN ps_task_state s ON s.rowid=(
          SELECT t.rowid FROM ps_event_sources a JOIN ps_task_state t ON t.post_id=a.post_id AND t.event_ordinal=a.ordinal
          WHERE a.event_key=e.event_key ORDER BY t.changed_at DESC, t.rowid DESC LIMIT 1
        )
        WHERE json_extract(e.payload, '$.type') IN ('deadline', 'reminder')
          AND COALESCE(s.status, 'open')=?
        ORDER BY e.start_at IS NULL, e.start_at, e.post_id, e.ordinal
      `).bind(status).all<ScheduleRow & { status: SchoolTask["status"]; changed_at: string | null }>(),
      this.contextMaps(),
    ]);
    return rows.results.map((row) => {
      const event = parse<PostEventPayload>(row.payload);
      const post = parse<PostPayload>(row.post_payload);
      return {
        id: `${row.post_id}:${row.ordinal}`,
        postId: row.post_id,
        sources: parse<EventSource[]>(row.sources),
        ordinal: row.ordinal,
        title: event.title,
        dueAt: event.start,
        description: event.description,
        status: row.status,
        changedAt: row.changed_at,
        sourceUrl: post.source_url,
        context: contextFor(post, maps, event.student_ids),
        warning: warningFor(event),
      };
    }).filter(isScheduleItem);
  }

  async setTaskStatus(postId: string, ordinal: number, status: SchoolTask["status"]): Promise<void> {
    await this.db.prepare(`
      INSERT INTO ps_task_state (post_id, event_ordinal, status, changed_at)
      SELECT post_id, ordinal, ?, datetime('now') FROM ps_event_sources WHERE event_key=(
        SELECT event_key FROM ps_event_sources WHERE post_id=? AND ordinal=?
      )
      ON CONFLICT(post_id, event_ordinal) DO UPDATE SET status=excluded.status, changed_at=excluded.changed_at
    `).bind(status, postId, ordinal).run();
  }

  async listImportantItems(fromDate: string, throughDate: string, timeZone: string): Promise<{ dated: ImportantItem[]; needsReview: ImportantItem[] }> {
    const [rows, maps] = await Promise.all([
      this.db.prepare(`
        SELECT e.*, i.explanation FROM ps_schedule e
        LEFT JOIN ps_important_state i ON i.rowid=(
          SELECT t.rowid FROM ps_event_sources a JOIN ps_important_state t ON t.post_id=a.post_id AND t.event_ordinal=a.ordinal
          WHERE a.event_key=e.event_key ORDER BY t.updated_at DESC, t.rowid DESC LIMIT 1
        )
        WHERE COALESCE(i.important, e.start_at IS NOT NULL OR json_extract(e.payload, '$.type') <> 'event') = 1
          AND (e.start_at IS NULL OR date(e.start_at) BETWEEN date(?, '-1 day') AND date(?, '+1 day'))
        ORDER BY e.start_at IS NULL, e.start_at, e.post_id, e.ordinal
      `).bind(fromDate, throughDate).all<ScheduleRow & { explanation: string | null }>(),
      this.contextMaps(),
    ]);
    const items = rows.results.map((row): ImportantItem => {
      const event = parse<PostEventPayload>(row.payload);
      const post = parse<PostPayload>(row.post_payload);
      const explanation = row.explanation ?? ({
        deadline: "A school deadline may need your attention.",
        reminder: "A school reminder may require preparation.",
        closure: "This changes the normal school schedule.",
        update: "This is a change to previously shared school information.",
        cancellation: "A previously planned school item was canceled.",
        event: event.description?.trim() || "See the school post for details.",
      } satisfies Record<PostEventPayload["type"], string>)[event.type];
      return {
        id: `${row.post_id}:${row.ordinal}`,
        postId: row.post_id,
        sources: parse<EventSource[]>(row.sources),
        title: event.title,
        at: localStart(event, timeZone),
        explanation,
        sourceUrl: post.source_url,
        context: contextFor(post, maps, event.student_ids),
        warning: warningFor(event),
      };
    }).filter(isScheduleItem);
    const dated = items.filter(item => item.at && inRange(item.at, fromDate, throughDate));
    return { dated: dated.sort((a, b) => a.at!.localeCompare(b.at!)), needsReview: items.filter(item => !item.at) };
  }

  async listSyncRuns(limit = 20): Promise<SyncRun[]> {
    const { results } = await this.db.prepare(`
      SELECT id, started_at, updated_at, completed_at, last_success_at, status,
        coverage_json, error_category, error_message
      FROM ps_sync_runs ORDER BY updated_at DESC LIMIT ?
    `).bind(limit).all<{
      id: string; started_at: string; updated_at: string; completed_at: string | null;
      last_success_at: string | null; status: SyncRun["status"]; coverage_json: string | null;
      error_category: string | null; error_message: string | null;
    }>();
    return results.map((row) => ({
      id: row.id,
      startedAt: row.started_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at,
      lastSuccessAt: row.last_success_at,
      status: row.status,
      coverage: row.coverage_json ? parse<Record<string, number>>(row.coverage_json) : null,
      errorCategory: row.error_category,
      errorMessage: row.error_message,
    }));
  }

  async getSyncSummary(now = new Date()): Promise<{
    state: "up_to_date" | "stale" | "failed" | "reconnect_required";
    lastSuccessAt: string | null;
    latest: SyncRun | null;
  }> {
    const runs = await this.listSyncRuns(50);
    const latest = runs[0] ?? null;
    const successful = runs.find((run) => run.lastSuccessAt || run.status === "succeeded");
    const lastSuccessAt = successful?.lastSuccessAt ?? successful?.completedAt ?? successful?.updatedAt ?? null;
    if (latest?.status === "reconnect_required") return { state: "reconnect_required", lastSuccessAt, latest };
    if (latest?.status === "failed") return { state: "failed", lastSuccessAt, latest };
    const age = lastSuccessAt ? now.valueOf() - new Date(lastSuccessAt).valueOf() : Number.POSITIVE_INFINITY;
    return { state: age <= 24 * 60 * 60 * 1000 ? "up_to_date" : "stale", lastSuccessAt, latest };
  }

  private mapAnnouncement(
    row: { payload: string; generated_title: string | null; read_at: string | null },
    maps: ContextMaps,
  ): Announcement {
    const post = parse<PostPayload>(row.payload);
    return {
      id: post.id,
      title: row.generated_title?.trim() || fallbackTitle(post),
      summary: post.summary,
      body: post.body,
      author: post.author,
      publishedAt: post.published_at,
      sourceUrl: post.source_url,
      readAt: row.read_at,
      context: contextFor(post, maps),
      images: (post.images ?? []).map((image) => ({ sourceUrl: image.source_url, text: image.text })),
    };
  }

  private async contextMaps(): Promise<ContextMaps> {
    const [children, schools, groups] = await Promise.all([
      this.listChildren(),
      this.db.prepare("SELECT id, payload FROM ps_schools").all<{ id: number; payload: string }>(),
      this.db.prepare("SELECT id, payload FROM ps_groups").all<{ id: number; payload: string }>(),
    ]);
    return {
      children: new Map(children.map((child) => [child.id, child])),
      schools: new Map(schools.results.map((row) => [row.id, parse<SchoolPayload>(row.payload).name])),
      groups: new Map(groups.results.map((row) => [row.id, parse<GroupPayload>(row.payload).name])),
    };
  }
}
