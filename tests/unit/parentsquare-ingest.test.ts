import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { expect, it } from "vitest";
import { handleParentSquare } from "../../workers/parentsquare";

function setup() {
  const sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const filename of ["0001_initial", "0002_oauth_sessions", "0003_family_workspace", "0004_parentsquare"]) {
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
  model: "fixture", prompt_version: "v1", events: [],
  images: [{ source_url: "https://www.parentsquare.com/flyer.png", sha256: "b".repeat(64), text: "Flyer" }],
};
const batch = { run_id: "369793be-481f-4891-a750-3900ea99d38b", schools: [], students: [], groups: [],
  calendar_events: [], posts: [post] };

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

it("replays safely, replaces changed children, and rolls back failed batches", async () => {
  const { sqlite, request } = setup();
  try {
    expect(await (await request("import", batch))?.json()).toMatchObject({ inserted: 1 });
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
  } finally {
    sqlite.close();
  }
});
