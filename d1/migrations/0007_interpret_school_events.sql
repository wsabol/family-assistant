-- Interpret each extraction against the whole school, independent of which
-- classroom or sibling supplied the evidence. Unscoped or undated items stay separate.
CREATE VIEW ps_event_matches AS
SELECT e.post_id, e.ordinal,
  CASE WHEN e.start_at IS NULL OR json_array_length(p.payload, '$.school_ids') IS NOT 1
         OR trim(json_extract(e.payload, '$.title')) = ''
    THEN json_array('source', e.post_id, e.ordinal)
    ELSE json_array(
      json_extract(p.payload, '$.school_ids[0]'),
      lower(trim(replace(replace(replace(json_extract(e.payload, '$.title'), char(9), ' '), '  ', ' '), '  ', ' '))),
      json_extract(e.payload, '$.type'), json_extract(e.payload, '$.all_day'),
      CASE WHEN json_extract(e.payload, '$.all_day') THEN substr(e.start_at, 1, 10) ELSE datetime(e.start_at) END,
      CASE WHEN json_extract(e.payload, '$.all_day')
        THEN substr(coalesce(json_extract(e.payload, '$.end'), e.start_at), 1, 10)
        ELSE datetime(json_extract(e.payload, '$.end')) END,
      lower(trim(coalesce(json_extract(e.payload, '$.location'), '')))
    ) END AS event_key,
  CASE WHEN json_array_length(e.payload, '$.student_ids') > 0 THEN json_extract(e.payload, '$.student_ids')
       ELSE json_extract(p.payload, '$.student_ids') END AS student_ids,
  json_extract(p.payload, '$.group_ids') AS group_ids
FROM ps_post_events e JOIN ps_posts p ON p.id=e.post_id;

CREATE TABLE ps_event_sources (
  post_id TEXT NOT NULL, ordinal INTEGER NOT NULL, event_key TEXT NOT NULL,
  student_ids TEXT NOT NULL, group_ids TEXT NOT NULL,
  PRIMARY KEY (post_id, ordinal),
  FOREIGN KEY (post_id, ordinal) REFERENCES ps_post_events(post_id, ordinal) ON DELETE CASCADE
);
CREATE INDEX ps_event_key ON ps_event_sources(event_key);

-- Keep one interpreted record per event. A changed post can leave one event
-- and join another, so rebuild only the affected keys in the import transaction.
CREATE TABLE ps_interpreted_events (
  event_key TEXT PRIMARY KEY, post_id TEXT NOT NULL, ordinal INTEGER NOT NULL,
  start_at TEXT, student_ids TEXT NOT NULL, group_ids TEXT NOT NULL, sources TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX ps_interpreted_start ON ps_interpreted_events(start_at);

CREATE VIEW ps_event_rollup AS
SELECT s.event_key, s.post_id, s.ordinal, e.start_at,
  (SELECT json_group_array(DISTINCT j.value) FROM ps_event_sources a, json_each(a.student_ids) j
    WHERE a.event_key=s.event_key) AS student_ids,
  (SELECT json_group_array(DISTINCT j.value) FROM ps_event_sources a, json_each(a.group_ids) j
    WHERE a.event_key=s.event_key) AS group_ids,
  (SELECT json_group_array(DISTINCT json_object('id', p.id, 'title', json_extract(p.payload,'$.title'),
      'url', json_extract(p.payload,'$.source_url')))
    FROM ps_event_sources a JOIN ps_posts p ON p.id=a.post_id WHERE a.event_key=s.event_key) AS sources,
  (SELECT json_set(e.payload,
      '$.description', coalesce(nullif(json_extract(e.payload,'$.description'), ''), max(json_extract(b.payload,'$.description'))),
      '$.ambiguity_reason', max(json_extract(b.payload,'$.ambiguity_reason')),
      '$.confidence', min(json_extract(b.payload,'$.confidence')))
    FROM ps_event_sources a JOIN ps_post_events b USING(post_id, ordinal)
    WHERE a.event_key=s.event_key) AS payload
FROM ps_event_sources s JOIN ps_post_events e USING(post_id, ordinal)
WHERE (s.post_id, s.ordinal) = (
  SELECT a.post_id, a.ordinal FROM ps_event_sources a JOIN ps_posts p ON p.id=a.post_id
  WHERE a.event_key=s.event_key ORDER BY julianday(p.published_at) DESC, a.post_id, a.ordinal LIMIT 1
);

CREATE TRIGGER ps_source_added AFTER INSERT ON ps_event_sources BEGIN
  INSERT OR REPLACE INTO ps_interpreted_events SELECT * FROM ps_event_rollup WHERE event_key=NEW.event_key;
END;
CREATE TRIGGER ps_source_removed AFTER DELETE ON ps_event_sources BEGIN
  DELETE FROM ps_interpreted_events WHERE event_key=OLD.event_key;
  INSERT INTO ps_interpreted_events SELECT * FROM ps_event_rollup WHERE event_key=OLD.event_key;
END;

INSERT INTO ps_event_sources SELECT * FROM ps_event_matches;

CREATE VIEW ps_schedule AS
SELECT i.event_key, i.post_id, i.ordinal, i.start_at, i.sources,
  json_set(i.payload, '$.student_ids', json(i.student_ids)) AS payload,
  json_set(p.payload, '$.group_ids', json(i.group_ids)) AS post_payload
FROM ps_interpreted_events i JOIN ps_posts p ON p.id=i.post_id;
