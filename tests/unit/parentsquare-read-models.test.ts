import { readFileSync } from "node:fs";

import Database from "better-sqlite3";
import { expect, it } from "vitest";

import type { D1DatabaseLike, D1PreparedStatementLike, D1Value } from "../../src/db/d1/client.js";
import { D1ParentSquareRepository } from "../../src/db/d1/parentsquare.js";

class Statement implements D1PreparedStatementLike {
  private values: D1Value[] = [];
  constructor(private readonly db: Database.Database, private readonly sql: string) {}
  bind(...values: D1Value[]) { this.values = values; return this; }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[] }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: result.changes, last_row_id: Number(result.lastInsertRowid) } };
  }
}

class TestD1 implements D1DatabaseLike {
  constructor(private readonly db: Database.Database) {}
  prepare(sql: string) { return new Statement(this.db, sql); }
}

const interpretation = readFileSync(new URL("../../d1/migrations/0007_interpret_school_events.sql", import.meta.url), "utf8");

it("backfills one calendar event with all sibling and source links while keeping separate activities", async () => {
  const sqlite = new Database(":memory:");
  try {
    for (const name of ["0004_parentsquare", "0006_frontend_experience"]) {
      sqlite.exec(readFileSync(new URL(`../../d1/migrations/${name}.sql`, import.meta.url), "utf8"));
    }
    const day = "2026-12-14";
    function add(id: string, description: string, changes = {}, school = 2) {
      const post = { id, title: `Post ${id}`, source_url: `https://www.parentsquare.com/feeds/${id}`, school_ids: [school], group_ids: [], student_ids: [11] };
      const event = {
        title: "Candy Cane Day", type: "event", start: day, end: null, all_day: true,
        student_ids: [11], description, location: null, confidence: 1, ...changes,
      };
      sqlite.prepare("INSERT INTO ps_posts VALUES (?, ?, ?, ?, ?)").run(id, id, `2026-12-0${id}`, "event", JSON.stringify(post));
      sqlite.prepare("INSERT INTO ps_post_events VALUES (?, 0, ?, ?)").run(id, event.start, JSON.stringify(event));
    }
    add("1", "Dress-up day: wear red and white.");
    add("2", "Wear red and white.", { title: "Candy  Cane day", student_ids: [] });
    add("3", "Spirit day: wear red and white.", { end: day });
    add("4", "Wear red and white.", { student_ids: [12] });
    add("5", "Different school", {}, 3);
    add("6", "Different day", { start: "2026-12-15" });
    add("7", "Different location", { location: "Gym" });
    add("8", "Canceled", { type: "cancellation" });
    add("9", "Afternoon", { all_day: false, start: "2026-12-14T14:00:00-06:00" });
    for (const id of [11, 12]) sqlite.prepare("INSERT INTO ps_students VALUES (?,?)").run(id, JSON.stringify({ id, name: `Child ${id}`, school_id: 2 }));
    sqlite.exec(interpretation);
    const repository = new D1ParentSquareRepository(new TestD1(sqlite));
    const events = await repository.listCalendarEvents(day, "2026-12-15", "America/Chicago");
    expect(events).toHaveLength(6);
    const shared = events.find(event => event.postId === "4")!;
    expect(shared.context.children.map(child => child.id).sort()).toEqual([11, 12]);
    expect(shared.sources.map(post => post.id).sort()).toEqual(["1", "2", "3", "4"]);
    const timeline = await repository.listImportantItems("2026-12-13", "2026-12-20", "America/Chicago");
    expect(timeline.dated.filter(item => item.postId === "4")).toMatchObject([
      { title: "Candy Cane Day", at: day, explanation: "Wear red and white.", sources: shared.sources },
    ]);
    sqlite.exec("INSERT INTO ps_important_state(post_id,event_ordinal,important,explanation,provenance) VALUES ('1',0,1,'Bring supplies','explicit')");
    const important = await repository.listImportantItems(day, day, "America/Chicago");
    expect(important.dated.filter(item => item.explanation === "Bring supplies")).toMatchObject([
      { context: shared.context, sources: shared.sources },
    ]);
    sqlite.exec("UPDATE ps_important_state SET important=0 WHERE post_id='1'");
    expect((await repository.listImportantItems(day, day, "America/Chicago")).dated.some(item => item.postId === "4")).toBe(false);
  } finally {
    sqlite.close();
  }
});

it("builds source-linked ParentSquare read models and stores only local state", async () => {
  const sqlite = new Database(":memory:");
  try {
    for (const name of ["0001_initial", "0002_oauth_sessions", "0003_family_workspace", "0004_parentsquare", "0005_remove_gmail_oauth", "0006_frontend_experience"]) {
      sqlite.exec(readFileSync(new URL(`../../d1/migrations/${name}.sql`, import.meta.url), "utf8"));
    }
    const student = { id: 11, name: "Avery Sabol", school_id: 2, school_name: "Oak School", grade_level: "4" };
    const school = { id: 2, name: "Oak School" };
    const group = { id: 3, name: "Ms. Green's Class", school_id: 2, student_ids: [11] };
    const event = {
      title: "Return permission slip", type: "deadline", student_ids: [11], start: "2026-12-15", end: null,
      all_day: true, location: null, description: "Sign and return the form.", source_excerpt: "Return by December 15",
      confidence: 0.72, ambiguity_reason: "Date inferred from the trip schedule.",
    };
    const post = {
      id: "post-1", title: "", author: "Oak School", published_at: "2026-12-10T15:00:00Z",
      source_url: "https://www.parentsquare.com/feeds/1", school_ids: [2], group_ids: [3], student_ids: [11],
      body: "Please return the permission slip. No homework this week.",
      summary: "Permission slips are due before the trip. No homework this week.",
      classification: "multiple_events", confidence: 1, ambiguity_reason: null, images: [],
    };
    const calendar = {
      id: "cal-1", title: "Winter concert", start: "2026-12-18T19:00:00-06:00", end: "2026-12-18T20:00:00-06:00",
      all_day: false, source_url: "https://www.parentsquare.com/events/1", school_id: 2, school_name: "Oak School",
      location: "Auditorium", description: null,
    };
    sqlite.prepare("INSERT INTO ps_students VALUES (?, ?)").run(student.id, JSON.stringify(student));
    sqlite.prepare("INSERT INTO ps_schools VALUES (?, ?)").run(school.id, JSON.stringify(school));
    sqlite.prepare("INSERT INTO ps_groups VALUES (?, ?, ?)").run(group.school_id, group.id, JSON.stringify(group));
    sqlite.prepare("INSERT INTO ps_posts VALUES (?, ?, ?, ?, ?)").run(post.id, "hash", post.published_at, post.classification, JSON.stringify(post));
    sqlite.prepare("INSERT INTO ps_posts VALUES (?, ?, ?, ?, ?)").run("noise-1", "hash-2", post.published_at, "general", JSON.stringify({ ...post, id: "noise-1", title: "Weekly photo likes" }));
    sqlite.prepare("INSERT INTO ps_post_events VALUES (?, ?, ?, ?)").run(post.id, 0, event.start, JSON.stringify(event));
    for (const [ordinal, type, title] of [[1, "update", "No homework week of December 14"], [2, "reminder", "No homework this week"]]) {
      sqlite.prepare("INSERT INTO ps_post_events VALUES (?, ?, ?, ?)").run(post.id, ordinal, "2026-12-14",
        JSON.stringify({ ...event, type, title, start: "2026-12-14", description: null, source_excerpt: title }));
    }
    sqlite.prepare("INSERT INTO ps_calendar_events VALUES (?, ?, ?, ?)").run(calendar.school_id, calendar.id, calendar.start, JSON.stringify(calendar));
    sqlite.exec("INSERT INTO ps_sync_runs (id, started_at, updated_at, status) VALUES ('run-1', datetime('now'), datetime('now'), 'succeeded')");

    const repository = new D1ParentSquareRepository(new TestD1(sqlite));
    expect(await repository.listChildren()).toMatchObject([{ id: 11, originalName: "Avery Sabol", shortLabel: "Avery" }]);
    await repository.saveChild({ id: 11, displayName: "Ave", shortLabel: "A", color: "#123456" });
    expect(await repository.listChildren()).toMatchObject([{ id: 11, displayName: "Ave", shortLabel: "A", color: "#123456" }]);

    const announcements = await repository.listAnnouncements("permission", 1);
    expect(announcements.items[0]).toMatchObject({ id: "post-1", title: "Permission slips are due before the trip", readAt: null });
    expect((await repository.listAnnouncements("", 1)).items.map((item) => item.id)).toEqual(["post-1"]);
    expect((await repository.listAnnouncements("no homework", 1)).total).toBe(1);
    await repository.setAnnouncementRead("post-1", true);
    expect(await repository.countUnreadAnnouncements()).toBe(0);

    sqlite.exec(interpretation);
    expect(await repository.listTasks("open")).toMatchObject([{ title: "Return permission slip", status: "open" }]);
    await repository.setTaskStatus("post-1", 0, "completed");
    expect(await repository.listTasks("completed")).toMatchObject([{ title: "Return permission slip", status: "completed" }]);
    // A later mention should keep the existing completion, even if it becomes the primary source.
    const followUp = { ...post, id: "follow-up", published_at: "2026-12-12", source_url: "https://www.parentsquare.com/feeds/2" };
    sqlite.prepare("INSERT INTO ps_posts VALUES (?, ?, ?, ?, ?)").run(followUp.id, "other", followUp.published_at, followUp.classification, JSON.stringify(followUp));
    sqlite.prepare("INSERT INTO ps_post_events VALUES (?, 0, ?, ?)").run(followUp.id, event.start, JSON.stringify(event));
    sqlite.exec("INSERT INTO ps_event_sources SELECT * FROM ps_event_matches WHERE post_id='follow-up'");
    expect(await repository.listTasks("open")).toEqual([]);
    expect(await repository.listTasks("completed")).toMatchObject([{ postId: followUp.id, status: "completed" }]);
    await repository.setTaskStatus(followUp.id, 0, "open");
    expect(await repository.listTasks("open")).toHaveLength(1);
    expect(await repository.listTasks("completed")).toEqual([]);

    const zone = "America/Los_Angeles";
    const important = await repository.listImportantItems("2026-12-12", "2026-12-20", zone);
    expect(important.dated).toHaveLength(1);
    expect(important.dated[0]).toMatchObject({ title: "Return permission slip", warning: "Date inferred from the trip schedule." });
    expect(await repository.listCalendarEvents("2026-12-01", "2026-12-31", zone)).toHaveLength(2);
    expect(important.dated[0].at).toBe("2026-12-15");
    const timed = { ...event, start: "2027-01-01T01:30:00Z", all_day: false };
    sqlite.prepare("INSERT INTO ps_post_events VALUES (?, ?, ?, ?)").run(post.id, 3, timed.start, JSON.stringify(timed));
    sqlite.exec("INSERT INTO ps_event_sources SELECT * FROM ps_event_matches WHERE ordinal=3");
    const lastDay = await repository.listCalendarEvents("2026-12-31", "2026-12-31", zone);
    expect(lastDay[0].startAt).toMatch(/^2026-12-31T17:30/);
    expect((await repository.listImportantItems("2026-12-31", "2026-12-31", zone)).dated[0].at).toBe(lastDay[0].startAt);
    expect(await repository.listCalendarEvents("2027-01-01", "2027-01-31", zone)).toHaveLength(0);
    expect((await repository.getSyncSummary()).state).toBe("up_to_date");
  } finally {
    sqlite.close();
  }
});
