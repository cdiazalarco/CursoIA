-- =============================================================
-- Starken Flow — Migración inicial Supabase / Postgres
-- Ejecutar en Supabase > SQL Editor (o supabase db push)
-- =============================================================

-- 0. Extensión UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. BOARDS
CREATE TABLE IF NOT EXISTS boards (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  code        TEXT NOT NULL DEFAULT 'FLW',
  subtitle    TEXT DEFAULT '',
  sle_days    INT NOT NULL DEFAULT 5,
  sle_pctile  INT NOT NULL DEFAULT 85,
  icon        TEXT DEFAULT 'layers',
  columns     JSONB NOT NULL DEFAULT '[]'::jsonb,
  owner_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- 2. CARDS
CREATE TABLE IF NOT EXISTS cards (
  id               TEXT PRIMARY KEY,
  board_id         TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  column_id        TEXT NOT NULL,
  rank             TEXT NOT NULL,
  title            TEXT NOT NULL,
  description      TEXT DEFAULT '',
  of_number        TEXT DEFAULT '',
  zone             TEXT DEFAULT 'RM / Central',
  service          TEXT DEFAULT 'Normal',
  priority         TEXT DEFAULT 'media',
  assignee_id      TEXT DEFAULT NULL,
  delegated_agent  TEXT DEFAULT NULL,
  agent_status     TEXT DEFAULT NULL,
  tags             TEXT[] DEFAULT '{}',
  blocked          BOOLEAN DEFAULT FALSE,
  blocked_reason   TEXT DEFAULT '',
  created_at       TIMESTAMPTZ DEFAULT now(),
  started_at       TIMESTAMPTZ DEFAULT NULL,
  completed_at     TIMESTAMPTZ DEFAULT NULL,
  entered_col_at   TIMESTAMPTZ DEFAULT now(),
  checklist        JSONB DEFAULT '[]'::jsonb,
  owner_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

-- 3. AUTOMATION RULES
CREATE TABLE IF NOT EXISTS automation_rules (
  id               TEXT PRIMARY KEY,
  board_id         TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  enabled          BOOLEAN DEFAULT TRUE,
  trigger_event    TEXT NOT NULL,
  condition_field  TEXT DEFAULT 'any',
  condition_value  TEXT DEFAULT 'any',
  action_type      TEXT NOT NULL,
  action_value     TEXT DEFAULT '',
  executions       INT DEFAULT 0,
  owner_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at       TIMESTAMPTZ DEFAULT now()
);

-- 4. BOARD EVENTS (audit log)
CREATE TABLE IF NOT EXISTS board_events (
  event_id     TEXT PRIMARY KEY,
  sequence_no  BIGINT NOT NULL,
  board_id     TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  card_id      TEXT DEFAULT NULL,
  event_type   TEXT NOT NULL,
  actor        TEXT NOT NULL,
  payload      JSONB DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ DEFAULT now(),
  owner_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

-- 5. HISTORICAL COMPLETIONS (for Monte Carlo / Cycle Time)
CREATE TABLE IF NOT EXISTS historical_completions (
  id               TEXT PRIMARY KEY,
  board_id         TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  cycle_time_days  INT NOT NULL,
  completed_at     TIMESTAMPTZ NOT NULL,
  zone             TEXT DEFAULT '',
  service          TEXT DEFAULT '',
  owner_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

-- 6. USERS PROFILE (team members per workspace)
CREATE TABLE IF NOT EXISTS team_members (
  id        TEXT PRIMARY KEY,
  user_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  role      TEXT DEFAULT '',
  initials  TEXT DEFAULT '',
  color     TEXT DEFAULT '#008B45',
  email     TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================================
-- ROW LEVEL SECURITY (RLS)
-- Cada usuario solo ve/edita sus propios datos
-- =============================================================

ALTER TABLE boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE board_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE historical_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;

-- Policies: el owner puede SELECT, INSERT, UPDATE, DELETE
CREATE POLICY "boards_owner" ON boards FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "cards_owner" ON cards FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "rules_owner" ON automation_rules FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "events_owner" ON board_events FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "completions_owner" ON historical_completions FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "team_owner" ON team_members FOR ALL USING (user_id = auth.uid());

-- =============================================================
-- INDEXES
-- =============================================================

CREATE INDEX IF NOT EXISTS idx_cards_board_col ON cards (board_id, column_id);
CREATE INDEX IF NOT EXISTS idx_cards_rank ON cards (board_id, column_id, rank);
CREATE INDEX IF NOT EXISTS idx_events_board ON board_events (board_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_completions_board ON historical_completions (board_id, completed_at DESC);
