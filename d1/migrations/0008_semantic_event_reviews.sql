ALTER TABLE ps_event_sources ADD COLUMN review_hash TEXT;

-- Moving a mention must update both events, including their children and links.
CREATE TRIGGER ps_source_matched AFTER UPDATE OF event_key ON ps_event_sources
WHEN NEW.event_key <> OLD.event_key BEGIN
  DELETE FROM ps_interpreted_events WHERE event_key IN (OLD.event_key, NEW.event_key);
  INSERT INTO ps_interpreted_events SELECT * FROM ps_event_rollup
    WHERE event_key IN (OLD.event_key, NEW.event_key);
END;
