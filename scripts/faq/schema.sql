-- D1 schema for the MediSwitch FAQ section (migrated from the old Sanity FAQ docs).
-- Import with:
--   wrangler d1 execute mediswitsh-db --remote --file=scripts/faq/schema.sql
-- then seed with the SQL file produced by scripts/faq/clean_faqs.py.

CREATE TABLE IF NOT EXISTS faqs (
  faq_id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  answer_html TEXT NOT NULL,
  answer_text TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  specialty_slug TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '[]',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  seo_keywords TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'elobour-hospital'
);

CREATE INDEX IF NOT EXISTS idx_faqs_category
  ON faqs (category);

CREATE INDEX IF NOT EXISTS idx_faqs_updated
  ON faqs (updated_at DESC);
