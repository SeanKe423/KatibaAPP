#!/usr/bin/env node
// scripts/setup-db.js
// Run once to create the database schema.
// Usage: node scripts/setup-db.js

require("dotenv").config({ path: ".env.local" });
const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const schema = `
CREATE TABLE IF NOT EXISTS articles (
  id              SERIAL PRIMARY KEY,
  frbr_uri        TEXT NOT NULL,
  expression_date DATE NOT NULL,
  chapter_num     INTEGER,
  chapter_title   TEXT,
  article_num     INTEGER,
  article_title   TEXT NOT NULL,
  content_html    TEXT NOT NULL,
  content_text    TEXT NOT NULL,
  hash            TEXT NOT NULL,
  is_current      BOOLEAN DEFAULT TRUE,
  fetched_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (frbr_uri, expression_date, chapter_num, article_num)
);

CREATE TABLE IF NOT EXISTS amendment_history (
  id                SERIAL PRIMARY KEY,
  frbr_uri          TEXT NOT NULL,
  chapter_num       INTEGER,
  article_num       INTEGER,
  article_title     TEXT NOT NULL,
  previous_date     DATE NOT NULL,
  new_date          DATE NOT NULL,
  previous_hash     TEXT NOT NULL,
  new_hash          TEXT NOT NULL,
  previous_content  TEXT NOT NULL,
  new_content       TEXT NOT NULL,
  detected_at       TIMESTAMPTZ DEFAULT NOW(),
  notified          BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS sync_log (
  id              SERIAL PRIMARY KEY,
  frbr_uri        TEXT NOT NULL,
  expression_date DATE NOT NULL,
  articles_synced INTEGER NOT NULL,
  amendments_found INTEGER NOT NULL DEFAULT 0,
  synced_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_articles_current ON articles (frbr_uri, is_current) WHERE is_current = TRUE;
CREATE INDEX IF NOT EXISTS idx_articles_lookup ON articles (chapter_num, article_num) WHERE is_current = TRUE;
CREATE INDEX IF NOT EXISTS idx_amendments_unnotified ON amendment_history (notified) WHERE notified = FALSE;

-- Quiz / Play mode
CREATE TABLE IF NOT EXISTS quiz_questions (
  id              SERIAL PRIMARY KEY,
  format          TEXT NOT NULL CHECK (format IN ('mcq', 'tf', 'fill')),
  prompt          TEXT NOT NULL,
  options         JSONB,
  correct_answer  TEXT NOT NULL,
  explanation     TEXT NOT NULL,
  article_num     INTEGER NOT NULL,
  chapter_num     INTEGER NOT NULL,
  article_hash    TEXT NOT NULL DEFAULT '',
  difficulty      SMALLINT DEFAULT 2,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'rejected')),
  prompt_hash     TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_challenges (
  challenge_date  DATE PRIMARY KEY,
  question_ids    INTEGER[] NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS players (
  id              UUID PRIMARY KEY,
  display_name    TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_sessions (
  id              UUID PRIMARY KEY,
  mode            TEXT NOT NULL CHECK (mode IN ('daily', 'friend')),
  challenge_code  CHAR(6),
  challenge_date  DATE,
  question_ids    INTEGER[] NOT NULL,
  host_player_id  UUID REFERENCES players(id),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired')),
  expires_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_session_players (
  session_id      UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  player_id       UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  score           SMALLINT,
  started_at      TIMESTAMPTZ DEFAULT NOW(),
  completed_at    TIMESTAMPTZ,
  PRIMARY KEY (session_id, player_id)
);

CREATE TABLE IF NOT EXISTS quiz_answers (
  id              SERIAL PRIMARY KEY,
  session_id      UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  player_id       UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  question_id     INTEGER NOT NULL REFERENCES quiz_questions(id),
  chosen_answer   TEXT NOT NULL,
  is_correct      BOOLEAN NOT NULL,
  answered_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (session_id, player_id, question_id)
);

CREATE TABLE IF NOT EXISTS player_play_log (
  player_id       UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  played_date     DATE NOT NULL,
  session_id      UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  PRIMARY KEY (player_id, played_date)
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_status ON quiz_questions (status, format);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_article ON quiz_questions (article_num);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_approved ON quiz_questions (id) WHERE status = 'approved';
CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_sessions_active_code ON quiz_sessions (challenge_code) WHERE status = 'active' AND challenge_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_quiz_sessions_code ON quiz_sessions (challenge_code);
CREATE INDEX IF NOT EXISTS idx_player_play_log_player ON player_play_log (player_id, played_date DESC);
`;

async function setup() {
  console.log("Setting up database schema...");
  try {
    await pool.query(schema);
    console.log("✓ Schema created successfully.");
    console.log("\nNext steps:");
    console.log("  1. npm run dev     ← start the app (works immediately with hardcoded data)");
    console.log("  2. npm run seed-quiz-bank  ← load quiz questions (optional)");
    console.log("  3. Add LAWS_AFRICA_TOKEN to .env.local to enable live syncing");
  } catch (err) {
    console.error("Error:", err.message);
    console.log("\nNote: The app works without a database using hardcoded constitution data.");
    console.log("Set DATABASE_URL in .env.local to enable persistent storage and amendment tracking.");
  } finally {
    await pool.end();
  }
}

setup();
