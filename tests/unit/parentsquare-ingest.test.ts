import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { expect, it } from "vitest";
import { handleParentSquare } from "../../workers/parentsquare";

function setup() {
  const sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const filename of ["0001_initial", "0002_oauth_sessions", "0003_family_workspace", "0004_parentsquare", "0006_frontend_experience", "0007_interpret_school_events", "0008_semantic_event_reviews"]) {
    sqlite.exec(readFileSync(new URL(`../../d1/migrations/${filename}.sql`, import.meta.url), "utf8"));
  }
  sqlite.exec("INSERT INTO family_workspace VALUES (1,'test-family','parent@example.test')");
  const db = {
    prepare(sql: string) {
      const statement = sqlite.prepare(sql);
      return {
        first: () => statement.get() ?? null,
        bind(...args: unknown[]) {
          return {
            all: () => ({ results: statement.all(...args) }),
            first: () => statement.get(...args) ?? null,
            run: () => statement.run(...args),
            execute: () => ({
              results: statement.reader ? statement.all(...args) : (statement.run(...args), []),
            }),
          };
        },
      };
    },
    batch(statements: Array<{ execute: () => unknown }>) {
      return sqlite.transaction(() => statements.map((statement) => statement.execute()))();
    },
  };
  const env = { FAMILY_ID: "test-family", PARENTSQUARE_INGEST_TOKEN: "synthetic-token", DB: db } as unknown as Env;
  const request = (route: string, body: unknown, token = "synthetic-token") => handleParentSquare(
    new Request(`https://example.test/api/parentsquare/v1/${route}`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }), env,
  );
  return { sqlite, request };
}

const post = {
  id: "post-1", source_hash: "a".repeat(64), title: "Classroom", author: null, published_at: null,
  source_url: "https://www.parentsquare.com/feeds/1", school_ids: [1], group_ids: [], student_ids: [],
  body: "School news", classification: "general", summary: "News", confidence: 1, ambiguity_reason: null,
  model: "fixture", prompt_version: "v1", events: [{
    title: "Return permission slip", type: "deadline", student_ids: [], start: "2026-12-15", end: null,
    all_day: true, location: null, description: null, source_excerpt: "Return by December 15",
    confidence: 1, ambiguity_reason: null,
  }],
  images: [{ source_url: "https://www.parentsquare.com/flyer.png", sha256: "b".repeat(64), text: "Flyer" }],
};
const batch = { run_id: "369793be-481f-4891-a750-3900ea99d38b", schools: [], students: [], groups: [],
  calendar_events: [], posts: [post] };

it("interprets sibling posts across imports, retries and corrections before any frontend read", async () => {
  const { sqlite, request } = setup();
  try {
    const first = { ...post, student_ids: [11], group_ids: [7] };
    const second = { ...post, id: "post-2", group_ids: [8], student_ids: [12],
      source_url: "https://www.parentsquare.com/feeds/2", published_at: "2026-12-11" };
    const rows = () => sqlite.prepare("SELECT start_at, student_ids, sources FROM ps_interpreted_events ORDER BY start_at")
      .all() as { start_at: string; student_ids: string; sources: string }[];
    for (const item of [first, second, second]) {
      expect((await request("import", { ...batch, posts: [item] }))?.status).toBe(200);
    }
    expect(rows()).toHaveLength(1);
    expect(JSON.parse(rows()[0].student_ids).sort()).toEqual([11, 12]);
    expect(JSON.parse(rows()[0].sources).map((s: { url: string }) => s.url).sort()).toEqual([first.source_url, second.source_url]);
    const corrected = { ...second, source_hash: "d".repeat(64), events: [{ ...post.events[0], start: "2026-12-16" }] };
    expect((await request("import", { ...batch, posts: [corrected] }))?.status).toBe(200);
    expect(rows().map(row => [row.start_at, JSON.parse(row.student_ids)])).toEqual([["2026-12-15", [11]], ["2026-12-16", [12]]]);
    expect(rows().map(row => JSON.parse(row.sources).length)).toEqual([1, 1]);
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    sqlite.close();
  }
});

it("applies semantic matches atomically and rejects conflicting or stale evidence", async () => {
  const { sqlite, request } = setup();
  try {
    const mentions = ["Candy Cane Day", "Red and white spirit day", "Concert", "Other school"].map((title, i) => ({
      ...post, id: String(i), source_url: `https://www.parentsquare.com/feeds/${i}`, school_ids: [i === 3 ? 2 : 1],
      student_ids: [i + 1], events: [{ ...post.events[0], type: "event", title }],
    }));
    for (const item of mentions) expect((await request("import", { ...batch, posts: [item] }))?.status).toBe(200);
    const members = mentions.map((m, i) => ({ post_id: m.id, source_hash: m.source_hash, ordinal: 0, leader: i === 2 ? 2 : 0 }));
    const review = { members: members.slice(0, 3), review_hash: "f".repeat(64) };
    const count = () => sqlite.prepare("SELECT count(*) n FROM ps_interpreted_events").get();
    expect((await request("match", review, "invalid"))?.status).toBe(401);
    expect((await request("match", { ...review, members }))?.status).toBe(409);
    expect(count()).toEqual({ n: 4 });
    expect((await request("match", review))?.status).toBe(200);
    expect((await request("match", review))?.status).toBe(200);
    expect(count()).toEqual({ n: 3 });
    const combined = sqlite.prepare("SELECT * FROM ps_interpreted_events WHERE json_array_length(sources)=2").get() as { student_ids: string };
    expect(JSON.parse(combined.student_ids).sort()).toEqual([1, 2]);
    const check = (source_hash: string) => request("check", { posts: [{ id: "1", source_hash }], include_events: true });
    expect(await (await check(post.source_hash))?.json()).toMatchObject({
      unchanged: ["1"], events: [{ title: "Red and white spirit day", review_hash: review.review_hash }],
    });
    expect(await (await check("c".repeat(64)))?.json()).toEqual({ unchanged: [], events: [] });
    const edited = { ...mentions[1], source_hash: "b".repeat(64), events: [{ ...mentions[1].events[0], start: "2026-12-16" }] };
    expect((await request("import", { ...batch, posts: [edited] }))?.status).toBe(200);
    expect((await request("match", review))?.status).toBe(409);
    expect(count()).toEqual({ n: 4 });
  } finally {
    sqlite.close();
  }
});

it("rejects unauthenticated, oversized, and invalid uploads", async () => {
  const { sqlite, request } = setup();
  try {
    expect((await request("import", batch, "invalid"))?.status).toBe(401);
    expect((await request("import", "x".repeat(512 * 1024)))?.status).toBe(413);
    expect((await request("import", { ...batch, family_id: "other" }))?.status).toBe(400);
  } finally {
    sqlite.close();
  }
});

it("shares only the household time zone with an authenticated importer at sync start", async () => {
  const { sqlite, request } = setup();
  try {
    sqlite.exec(`INSERT INTO family_config(id, config_json) VALUES (1, '{"homeLocation":{"city":"El Paso","state":"TX","timezone":"America/Denver"}}')`);
    expect((await request("check", { posts: [] }, "invalid"))?.status).toBe(401);
    expect(await (await request("check", { posts: [] }))?.json()).toEqual({ unchanged: [], timezone: "America/Denver" });
  } finally {
    sqlite.close();
  }
});

it("replays safely, replaces changed children, and rolls back failed batches", async () => {
  const { sqlite, request } = setup();
  try {
    expect(await (await request("import", batch))?.json()).toMatchObject({ inserted: 1 });
    expect(sqlite.prepare("SELECT status, last_success_at FROM ps_sync_runs").get()).toMatchObject({ status: "succeeded" });
    sqlite.exec("INSERT INTO ps_announcement_state (post_id, read_at) VALUES ('post-1', datetime('now')); INSERT INTO ps_task_state VALUES ('post-1', 0, 'completed', datetime('now'));");
    expect(await (await request("check", { posts: [{ id: post.id, source_hash: post.source_hash }] }))?.json())
      .toEqual({ unchanged: [post.id] });
    expect(await (await request("import", batch))?.json()).toMatchObject({ unchanged: 1 });
    const changed = { ...batch, posts: [{ ...post, source_hash: "c".repeat(64), images: [] }] };
    sqlite.exec("CREATE TRIGGER reject_update BEFORE UPDATE ON ps_posts BEGIN SELECT RAISE(ABORT,'test'); END;");
    expect((await request("import", changed))?.status).toBe(500);
    expect(sqlite.prepare("SELECT count(*) AS n FROM ps_post_images").get()).toEqual({ n: 1 });
    sqlite.exec("DROP TRIGGER reject_update");
    expect(await (await request("import", changed))?.json()).toMatchObject({ updated: 1 });
    expect(sqlite.prepare("SELECT count(*) AS n FROM ps_post_images").get()).toEqual({ n: 0 });
    expect(sqlite.prepare("SELECT read_at IS NOT NULL AS read FROM ps_announcement_state").get()).toEqual({ read: 1 });
    expect(sqlite.prepare("SELECT status FROM ps_task_state").get()).toEqual({ status: "completed" });
  } finally {
    sqlite.close();
  }
});
