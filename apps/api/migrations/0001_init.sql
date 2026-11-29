-- Truyện Tiên (truyen-vn) and Moonquill (novel-us) share one D1 database.
-- Every tenant-owned key and access index starts with app_id; clients never
-- supply table names, columns or SQL fragments.

CREATE TABLE IF NOT EXISTS stories (
  app_id TEXT NOT NULL,
  story_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  synopsis TEXT NOT NULL DEFAULT '',
  cover_hue INTEGER NOT NULL DEFAULT 0,
  genres_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL CHECK (status IN ('ongoing', 'completed')),
  audience TEXT NOT NULL CHECK (audience IN ('male', 'female', 'all')),
  free_chapters INTEGER NOT NULL DEFAULT 0,
  member_included INTEGER NOT NULL DEFAULT 0,
  ai_label TEXT NOT NULL DEFAULT '',
  heat_level INTEGER NOT NULL DEFAULT 0,
  content_warnings_json TEXT NOT NULL DEFAULT '[]',
  rights_note TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  chapter_count INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  rating_sum REAL NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, story_id),
  UNIQUE (app_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_stories_updated ON stories (app_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_stories_views ON stories (app_id, views);
CREATE INDEX IF NOT EXISTS idx_stories_created ON stories (app_id, created_at);
CREATE INDEX IF NOT EXISTS idx_stories_status ON stories (app_id, status, views);
CREATE INDEX IF NOT EXISTS idx_stories_rated ON stories (app_id, rating_count, updated_at);

-- Published chapters must carry a human reviewer (AdSense "manual review").
CREATE TABLE IF NOT EXISTS chapters (
  app_id TEXT NOT NULL,
  story_id TEXT NOT NULL,
  chapter_no INTEGER NOT NULL CHECK (chapter_no > 0),
  title TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
  reviewed_by TEXT,
  reviewed_at INTEGER,
  publish_at INTEGER,
  r2_key TEXT NOT NULL,
  preview_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, story_id, chapter_no),
  CHECK (status = 'draft' OR (reviewed_by IS NOT NULL AND length(trim(reviewed_by)) > 0))
);

CREATE INDEX IF NOT EXISTS idx_chapters_public ON chapters (app_id, story_id, status, chapter_no);

CREATE TABLE IF NOT EXISTS users (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  provider_sub TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'reader' CHECK (role IN ('reader', 'admin')),
  reading_seconds INTEGER NOT NULL DEFAULT 0,
  reading_updated_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  PRIMARY KEY (app_id, user_id),
  UNIQUE (app_id, provider, provider_sub)
);

-- Only SHA-256 hashes are stored. A rotated token presented again revokes
-- every session of that user (refresh-token reuse detection).
CREATE TABLE IF NOT EXISTS refresh_tokens (
  app_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  rotated_at INTEGER,
  revoked_at INTEGER,
  PRIMARY KEY (app_id, token_hash)
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (app_id, user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_cleanup ON refresh_tokens (expires_at);

-- Append-only ledger. Balance = SUM(amount) per (app_id, user_id, bucket).
CREATE TABLE IF NOT EXISTS wallet_ledger (
  app_id TEXT NOT NULL,
  entry_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  bucket TEXT NOT NULL CHECK (bucket IN ('paid', 'bonus')),
  amount INTEGER NOT NULL CHECK (amount <> 0),
  kind TEXT NOT NULL CHECK (kind IN ('topup', 'bonus', 'checkin', 'ad_reward', 'unlock', 'refund', 'adjust')),
  ref TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, entry_id),
  UNIQUE (app_id, user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_wallet_balance ON wallet_ledger (app_id, user_id, bucket, amount);
CREATE INDEX IF NOT EXISTS idx_wallet_kind ON wallet_ledger (app_id, user_id, kind, created_at);

-- Defence in depth: the Worker already debits with a conditional INSERT, but
-- the database itself refuses any debit that would make a bucket negative.
CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_overdraft
BEFORE INSERT ON wallet_ledger
WHEN NEW.amount < 0
  AND (SELECT COALESCE(SUM(amount), 0) FROM wallet_ledger
        WHERE app_id = NEW.app_id AND user_id = NEW.user_id AND bucket = NEW.bucket) + NEW.amount < 0
BEGIN
  SELECT RAISE(ABORT, 'INSUFFICIENT_BALANCE');
END;

CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_update
BEFORE UPDATE ON wallet_ledger
BEGIN
  SELECT RAISE(ABORT, 'LEDGER_APPEND_ONLY');
END;

CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_delete
BEFORE DELETE ON wallet_ledger
BEGIN
  SELECT RAISE(ABORT, 'LEDGER_APPEND_ONLY');
END;

CREATE TABLE IF NOT EXISTS unlocks (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  story_id TEXT NOT NULL,
  chapter_no INTEGER NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('coins', 'free_pass', 'member')),
  cost INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, user_id, story_id, chapter_no)
);

CREATE TABLE IF NOT EXISTS free_passes (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  story_id TEXT NOT NULL,
  last_used_at INTEGER NOT NULL,
  last_ref TEXT NOT NULL,
  PRIMARY KEY (app_id, user_id, story_id)
);

CREATE TABLE IF NOT EXISTS memberships (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'cancelled', 'expired')),
  current_period_end INTEGER NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, user_id)
);

CREATE TABLE IF NOT EXISTS library (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  story_id TEXT NOT NULL,
  last_chapter_no INTEGER NOT NULL DEFAULT 1,
  progress REAL NOT NULL DEFAULT 0,
  followed INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, user_id, story_id)
);

CREATE INDEX IF NOT EXISTS idx_library_recent ON library (app_id, user_id, updated_at);

CREATE TABLE IF NOT EXISTS comments (
  app_id TEXT NOT NULL,
  comment_id TEXT NOT NULL,
  story_id TEXT NOT NULL,
  chapter_no INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER,
  PRIMARY KEY (app_id, comment_id)
);

CREATE INDEX IF NOT EXISTS idx_comments_thread ON comments (app_id, story_id, chapter_no, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_story ON comments (app_id, story_id, created_at);

-- amount is stored in minor units (VND has none, USD cents).
CREATE TABLE IF NOT EXISTS orders (
  app_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_kind TEXT NOT NULL CHECK (product_kind IN ('topup', 'membership')),
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  provider TEXT NOT NULL CHECK (provider IN ('payos', 'lemonsqueezy', 'sandbox')),
  provider_ref TEXT,
  fulfill_nonce TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (app_id, user_id, created_at);

CREATE TABLE IF NOT EXISTS payment_events (
  app_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  processed_at INTEGER NOT NULL,
  PRIMARY KEY (app_id, provider, event_id)
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  scope TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  nonce TEXT NOT NULL,
  response_json TEXT,
  created_at INTEGER NOT NULL,
  completed_at INTEGER,
  PRIMARY KEY (app_id, user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_cleanup ON idempotency_keys (created_at);

-- Minute-window counter: the last-resort cost guard. scope_key embeds app_id.
CREATE TABLE IF NOT EXISTS budget_counters (
  scope_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  write_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (scope_key, window_start)
);

CREATE INDEX IF NOT EXISTS idx_budget_cleanup ON budget_counters (window_start);
