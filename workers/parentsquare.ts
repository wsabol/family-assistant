import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { requireFamilyDatabase } from "../src/db/d1/family-workspace.js";
import { D1SettingsRepository } from "../src/db/d1/settings.js";

const base = "/api/parentsquare/v1/";
const maxBytes = 512 * 1024;
const id = z.string().min(1).max(256);
const numberId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const short = z.string().max(2048);
const body = z.string().max(32768);
const date = z.string().refine((value) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(value);
    return !isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  }
  return z.string().datetime({ offset: true }).safeParse(value).success;
});
const url = z.string().url().max(2048).refine((value) => {
  const parsed = new URL(value);
  return parsed.protocol === "https:" && !parsed.username && !parsed.password && !parsed.search && !parsed.hash;
});
const school = z.object({ id: numberId, name: short }).strict();
const student = school.extend({ school_id: numberId.nullable(), school_name: short.nullable(), grade_level: short.nullable() });
const group = school.extend({ school_id: numberId, student_ids: z.array(numberId).max(50) });
const evidence = z.object({
  confidence: z.number().min(0).max(1),
  ambiguity_reason: short.nullable(),
}).strict();
const event = evidence.extend({
  title: short, type: z.enum(["event", "reminder", "deadline", "closure", "update", "cancellation"]),
  student_ids: z.array(numberId).max(50), start: date.nullable(), end: date.nullable(),
  all_day: z.boolean(), location: short.nullable(), description: body.nullable(), source_excerpt: short,
});
const marker = z.object({ id, source_hash: hash }).strict();
const post = marker.merge(evidence).extend({
  title: short, author: short.nullable(), published_at: date.nullable(), source_url: url,
  school_ids: z.array(numberId).max(50), group_ids: z.array(numberId).max(50),
  student_ids: z.array(numberId).max(50), body,
  classification: z.enum(["general", "informational", "event_reminder", "event_information", "multiple_events"]),
  summary: body, model: short, prompt_version: short,
  images: z.array(z.object({ source_url: url, sha256: hash, text: body }).strict()).max(20),
  events: z.array(event).max(100),
});
const calendar = z.object({
  id, title: short, start: date, end: date, all_day: z.boolean(), source_url: url,
  school_id: numberId, school_name: short.nullable(), location: short.nullable(), description: body.nullable(),
}).strict();
const check = z.object({ posts: z.array(marker).max(100), include_events: z.boolean().optional() }).strict();
const review = z.object({
  review_hash: hash,
  members: z.array(z.object({
    post_id: id, source_hash: hash, ordinal: z.number().int().min(0).max(99), leader: z.number().int().min(0),
  }).strict()).min(2).max(100),
}).strict();
const batch = z.object({
  run_id: z.string().uuid(), schools: z.array(school).max(50), students: z.array(student).max(50),
  groups: z.array(group).max(50), posts: z.array(post).max(1), calendar_events: z.array(calendar).max(50),
}).strict();

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(request: Request) {
  if (Number(request.headers.get("Content-Length")) > maxBytes) throw reply({ error: "payload_too_large" }, 413);
  const reader = request.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let raw = "";
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw reply({ error: "payload_too_large" }, 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode()) as unknown;
  } catch (error) {
    if (error instanceof Response) throw error;
    throw reply({ error: "invalid_json" }, 400);
  } finally {
    reader?.releaseLock();
  }
}

export async function handleParentSquare(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith(base)) return null;
  if (!["check", "import", "match"].some(route => path === base + route)) return reply({ error: "not_found" }, 404);
  if (request.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  const expected = env.PARENTSQUARE_INGEST_TOKEN;
  if (!expected || !env.FAMILY_ID) return reply({ error: "not_configured" }, 503);
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(request.headers.get("Authorization") ?? ""), digest(`Bearer ${expected}`))) {
    return reply({ error: "unauthorized" }, 401);
  }
  if (request.headers.get("Content-Type")?.split(";")[0]?.trim() !== "application/json") {
    return reply({ error: "unsupported_content_type" }, 415);
  }
  try {
    await requireFamilyDatabase(env.DB, env.FAMILY_ID);
    const input = await readBody(request);
    if (path === base + "match") {
      const parsed = review.safeParse(input);
      if (!parsed.success) return reply({ error: "invalid_payload" }, 400);
      return await applyReview(env.DB, parsed.data);
    }
    if (path === base + "check") {
      const parsed = check.safeParse(input);
      if (!parsed.success) return reply({ error: "invalid_payload" }, 400);
      if (!parsed.data.posts.length) {
        const { timezone } = await new D1SettingsRepository(env.DB).getLocation();
        return reply({ unchanged: [], timezone });
      }
      if (parsed.data.include_events) {
        if (parsed.data.posts.length !== 1) return reply({ error: "invalid_payload" }, 400);
        const { id, source_hash } = parsed.data.posts[0];
        // Only return comparison evidence for a source the importer has independently fingerprinted.
        const { results } = await env.DB.prepare(`
          SELECT e.payload, s.review_hash FROM ps_posts p
          LEFT JOIN ps_post_events e ON e.post_id=p.id
          LEFT JOIN ps_event_sources s ON s.post_id=e.post_id AND s.ordinal=e.ordinal
          WHERE p.id=? AND p.source_hash=? ORDER BY e.ordinal
        `).bind(id, source_hash).all<{ payload: string | null; review_hash: string | null }>();
        return reply({ unchanged: results.length ? [id] : [], events: results.flatMap(row => {
          if (!row.payload) return [];
          const { title, type, start, end, all_day, location, description, source_excerpt } = JSON.parse(row.payload);
          return [{ title, type, start, end, all_day, location, description, source_excerpt, review_hash: row.review_hash }];
        }) });
      }
      const { results } = await env.DB.prepare(
        "SELECT p.id FROM ps_posts p JOIN json_each(?) j ON p.id = json_extract(j.value,'$.id') AND p.source_hash = json_extract(j.value,'$.source_hash')",
      ).bind(JSON.stringify(parsed.data.posts)).all<{ id: string }>();
      return reply({ unchanged: results.map(({ id }) => id) });
    }
    const parsed = batch.safeParse(input);
    if (!parsed.success) return reply({ error: "invalid_payload" }, 400);
    return reply(await importBatch(env.DB, parsed.data));
  } catch (error) {
    if (error instanceof Response) return reply({ error: "ingest_unavailable" }, error.status);
    return reply({ error: "database_error" }, 500);
  }
}

async function applyReview(db: D1Database, { members, review_hash }: z.infer<typeof review>) {
  if (members.some(m => members[m.leader]?.leader !== m.leader) ||
      new Set(members.map(m => JSON.stringify([m.post_id, m.ordinal]))).size !== members.length) {
    return reply({ error: "invalid_members" }, 400);
  }
  // Verify every revision and compare the original keys with only the title removed.
  // Materialize before updating so an old preview cannot partially apply a group.
  const { results } = await db.prepare(`
    WITH candidates AS MATERIALIZED (
      SELECT j.key AS idx, json_extract(j.value,'$.leader') AS leader, m.post_id, m.ordinal, m.event_key
      FROM json_each(?) j JOIN ps_event_matches m ON m.post_id=json_extract(j.value,'$.post_id')
        AND m.ordinal=json_extract(j.value,'$.ordinal')
      JOIN ps_posts p ON p.id=m.post_id AND p.source_hash=json_extract(j.value,'$.source_hash')
      JOIN ps_event_sources existing ON existing.post_id=m.post_id AND existing.ordinal=m.ordinal
      WHERE json_type(m.event_key,'$[0]')='integer'
    )
    UPDATE ps_event_sources AS s SET event_key=target.event_key, review_hash=?
    FROM candidates AS src JOIN candidates AS target ON target.idx=src.leader
    WHERE s.post_id=src.post_id AND s.ordinal=src.ordinal
      AND (SELECT count(*) FROM candidates)=?
      AND (SELECT count(DISTINCT json_remove(event_key,'$[1]')) FROM candidates)=1
    RETURNING post_id
  `).bind(JSON.stringify(members), review_hash, members.length).all();
  return results.length === members.length ? reply({ reviewed: results.length }) : reply({ error: "stale_or_incompatible_events" }, 409);
}

export async function importBatch(db: D1Database, input: z.infer<typeof batch>) {
  const statements: D1PreparedStatement[] = [];
  const counted: number[] = [];
  function upsert(table: string, keys: Record<string, string | number>, payload: unknown, extra: Record<string, string> = {}) {
    const values = { ...keys, ...extra, payload: JSON.stringify(payload) };
    const columns = Object.keys(values);
    const where = Object.keys(keys).map((key) => `${key} = ?`).join(" AND ");
    counted.push(statements.length);
    statements.push(db.prepare(`SELECT payload FROM ${table} WHERE ${where}`).bind(...Object.values(keys)));
    statements.push(db.prepare(
      `INSERT INTO ${table} (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})
       ON CONFLICT (${Object.keys(keys).join(",")}) DO UPDATE SET
       ${Object.keys({ ...extra, payload: "" }).map((key) => `${key} = excluded.${key}`).join(",")}
       WHERE ${table}.payload <> excluded.payload RETURNING id`,
    ).bind(...Object.values(values)));
  }
  statements.push(db.prepare(
    `INSERT INTO ps_sync_runs (id, started_at, updated_at, status)
     VALUES (?,datetime('now'),datetime('now'),'running')
     ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at, completed_at=NULL,
       status='running', coverage_json=NULL, error_category=NULL, error_message=NULL`,
  ).bind(input.run_id));
  for (const item of input.schools) upsert("ps_schools", { id: item.id }, item);
  for (const item of input.students) upsert("ps_students", { id: item.id }, item);
  for (const item of input.groups) upsert("ps_groups", { school_id: item.school_id, id: item.id }, item);
  for (const item of input.calendar_events) {
    upsert("ps_calendar_events", { school_id: item.school_id, id: item.id }, item, { start_at: item.start });
  }
  for (const { images, events, ...item } of input.posts) {
    for (const table of ["ps_post_images", "ps_post_events"]) {
      statements.push(db.prepare(
        `DELETE FROM ${table} WHERE post_id = ? AND EXISTS (SELECT 1 FROM ps_posts WHERE id = ? AND source_hash <> ?)`,
      ).bind(item.id, item.id, item.source_hash));
    }
    const changed = "NOT EXISTS (SELECT 1 FROM ps_posts WHERE id = ? AND source_hash = ?)";
    statements.push(db.prepare(
      `INSERT INTO ps_post_images SELECT ?, CAST(key AS INTEGER), value FROM json_each(?) WHERE ${changed}`,
    ).bind(item.id, JSON.stringify(images), item.id, item.source_hash));
    statements.push(db.prepare(
      `INSERT INTO ps_post_events SELECT ?, CAST(key AS INTEGER), json_extract(value,'$.start'), value FROM json_each(?) WHERE ${changed}`,
    ).bind(item.id, JSON.stringify(events), item.id, item.source_hash));
    const previous = db.prepare("SELECT source_hash FROM ps_posts WHERE id = ?").bind(item.id);
    counted.push(statements.length);
    statements.push(previous, db.prepare(
      `INSERT INTO ps_posts VALUES (?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET source_hash=excluded.source_hash, published_at=excluded.published_at,
       classification=excluded.classification, payload=excluded.payload
       WHERE ps_posts.source_hash <> excluded.source_hash RETURNING id`,
    ).bind(item.id, item.source_hash, item.published_at, item.classification, JSON.stringify(item)));
    // Interpret after both the post and its extractions exist, including on preview replay.
    statements.push(db.prepare(
      `INSERT INTO ps_event_sources (post_id, ordinal, event_key, student_ids, group_ids)
       SELECT * FROM ps_event_matches WHERE post_id=?
       ON CONFLICT(post_id, ordinal) DO NOTHING`,
    ).bind(item.id));
  }
  try {
    const results = await db.batch(statements);
    const counts = { inserted: 0, updated: 0, unchanged: 0, failed: 0 };
    for (const index of counted) {
      if (!results[index + 1]?.results.length) counts.unchanged++;
      else if (results[index]?.results.length) counts.updated++;
      else counts.inserted++;
    }
    await db.prepare(`
      UPDATE ps_sync_runs SET updated_at=datetime('now'), completed_at=datetime('now'),
        last_success_at=datetime('now'), status='succeeded', coverage_json=?
      WHERE id=?
    `).bind(JSON.stringify({
      schools: input.schools.length,
      students: input.students.length,
      groups: input.groups.length,
      posts: input.posts.length,
      calendarEvents: input.calendar_events.length,
    }), input.run_id).run();
    return counts;
  } catch (error) {
    try {
      await db.prepare(`
        INSERT INTO ps_sync_runs (id, started_at, updated_at, completed_at, status, error_category, error_message)
        VALUES (?,datetime('now'),datetime('now'),datetime('now'),'failed','database',?)
        ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at, completed_at=excluded.completed_at,
          status='failed', error_category=excluded.error_category, error_message=excluded.error_message
      `).bind(input.run_id, error instanceof Error ? error.message.slice(0, 500) : "Import failed").run();
    } catch {
      // Preserve the original import error when recording its outcome also fails.
    }
    throw error;
  }
}
