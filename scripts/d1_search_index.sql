-- D1 search index for the public drug catalog.
--
-- Why: /api/web/search used to run `WHERE trade_name LIKE '%q%' OR ...`, which
-- scans the whole drugs table on every request and burns the 5M rows/day free
-- tier limit in ~150 searches. These FTS5 tables make lookups index-driven.
--
--   drugs_fts        trigram tokenizer -> substring search for queries >= 3 chars
--   drugs_fts_prefix unicode61 tokenizer -> token-prefix search for 1-2 char queries
--
-- Both are external-content FTS5 tables over `drugs` (columns trade_name,
-- arabic_name, active) kept in sync by triggers, so existing sync scripts need
-- no changes. Cancelled/placeholder rows stay indexed (triggers must mirror the
-- table exactly) and are filtered out by the worker's visibility predicate.
--
-- Idempotent. Run with: wrangler d1 execute mediswitsh-db --remote --file scripts/d1_search_index.sql
-- After creating the tables on an already-populated database, fill the index:
--   INSERT INTO drugs_fts(drugs_fts) VALUES('rebuild');
--   INSERT INTO drugs_fts_prefix(drugs_fts_prefix) VALUES('rebuild');

CREATE VIRTUAL TABLE IF NOT EXISTS drugs_fts USING fts5(
    trade_name,
    arabic_name,
    active,
    content='drugs',
    content_rowid='id',
    tokenize='trigram'
);

CREATE VIRTUAL TABLE IF NOT EXISTS drugs_fts_prefix USING fts5(
    trade_name,
    arabic_name,
    active,
    content='drugs',
    content_rowid='id',
    tokenize='unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS drugs_fts_ai AFTER INSERT ON drugs BEGIN
    INSERT INTO drugs_fts(rowid, trade_name, arabic_name, active)
    VALUES (new.id, new.trade_name, new.arabic_name, new.active);
    INSERT INTO drugs_fts_prefix(rowid, trade_name, arabic_name, active)
    VALUES (new.id, new.trade_name, new.arabic_name, new.active);
END;

CREATE TRIGGER IF NOT EXISTS drugs_fts_ad AFTER DELETE ON drugs BEGIN
    INSERT INTO drugs_fts(drugs_fts, rowid, trade_name, arabic_name, active)
    VALUES ('delete', old.id, old.trade_name, old.arabic_name, old.active);
    INSERT INTO drugs_fts_prefix(drugs_fts_prefix, rowid, trade_name, arabic_name, active)
    VALUES ('delete', old.id, old.trade_name, old.arabic_name, old.active);
END;

CREATE TRIGGER IF NOT EXISTS drugs_fts_au AFTER UPDATE OF trade_name, arabic_name, active ON drugs BEGIN
    INSERT INTO drugs_fts(drugs_fts, rowid, trade_name, arabic_name, active)
    VALUES ('delete', old.id, old.trade_name, old.arabic_name, old.active);
    INSERT INTO drugs_fts(rowid, trade_name, arabic_name, active)
    VALUES (new.id, new.trade_name, new.arabic_name, new.active);
    INSERT INTO drugs_fts_prefix(drugs_fts_prefix, rowid, trade_name, arabic_name, active)
    VALUES ('delete', old.id, old.trade_name, old.arabic_name, old.active);
    INSERT INTO drugs_fts_prefix(rowid, trade_name, arabic_name, active)
    VALUES (new.id, new.trade_name, new.arabic_name, new.active);
END;

-- Hot-path indexes for the other public endpoints:
--   /api/web/drug/:id alternatives  -> active = ?
--   /api/web/search?category=...    -> category IN (...) ORDER BY visits DESC
--   /api/web/popular                -> ORDER BY visits DESC LIMIT ?
--   /api/sync/drugs?since=...       -> updated_at > ?
CREATE INDEX IF NOT EXISTS idx_active ON drugs(active);
CREATE INDEX IF NOT EXISTS idx_drugs_category_visits ON drugs(category, visits DESC);
CREATE INDEX IF NOT EXISTS idx_drugs_visits ON drugs(visits DESC);
CREATE INDEX IF NOT EXISTS idx_updated_at ON drugs(updated_at);
