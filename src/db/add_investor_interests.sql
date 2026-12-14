-- F2: Investor Interests table (T2.8)
-- Safe to run idempotently in Supabase Postgres SQL Editor.

CREATE TABLE IF NOT EXISTS investor_interests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  user_name TEXT DEFAULT '',
  user_email TEXT DEFAULT '',
  org_id TEXT NOT NULL,
  org_handle TEXT DEFAULT '',
  org_name TEXT DEFAULT '',
  org_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  management_note TEXT DEFAULT '',
  reviewed_by TEXT NULL,
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, org_id)
);

CREATE INDEX IF NOT EXISTS idx_investor_interests_user
  ON investor_interests (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_investor_interests_org
  ON investor_interests (org_id);

CREATE INDEX IF NOT EXISTS idx_investor_interests_status
  ON investor_interests (status);
