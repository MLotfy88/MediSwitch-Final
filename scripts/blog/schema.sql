-- D1 schema for the MediSwitch blog (migrated from the old Sanity-hosted blog).
-- Import with:
--   wrangler d1 execute mediswitsh-db --remote --file=scripts/blog/schema.sql
-- then seed with the SQL file produced by scripts/blog/clean_articles.py.

CREATE TABLE IF NOT EXISTS blog_articles (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  article_type TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  content_html TEXT NOT NULL,
  content_text TEXT NOT NULL DEFAULT '',
  cta TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  seo_keywords TEXT NOT NULL DEFAULT '[]',
  image_url TEXT NOT NULL DEFAULT '',
  image_alt TEXT NOT NULL DEFAULT '',
  external_links TEXT NOT NULL DEFAULT '[]',
  published_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'mediswitch'
);

CREATE INDEX IF NOT EXISTS idx_blog_articles_published
  ON blog_articles (published_at DESC);

CREATE INDEX IF NOT EXISTS idx_blog_articles_category
  ON blog_articles (category);
