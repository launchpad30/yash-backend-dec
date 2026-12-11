-- F8: Org vs Personal Posting across Community & Two-Way Jobs (D5 + RBAC)
-- Safe to execute idempotently in Supabase Postgres SQL Editor.

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  stage_number INTEGER NOT NULL DEFAULT 1,
  validation_completed BOOLEAN NOT NULL DEFAULT FALSE,
  owner_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS org_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Member' CHECK (role IN ('Owner', 'Founder', 'Co-Founder', 'Member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, user_id)
);

-- T8.11: Community Posts Org identity & approval workflow columns
ALTER TABLE IF EXISTS community_posts
  ADD COLUMN IF NOT EXISTS org_id TEXT NULL REFERENCES organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS org_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS posted_as TEXT NOT NULL DEFAULT 'PERSONAL' CHECK (posted_as IN ('PERSONAL', 'ORG')),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS approved_by TEXT NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_community_posts_org_status
  ON community_posts (org_id, status);

CREATE INDEX IF NOT EXISTS idx_community_posts_posted_as
  ON community_posts (posted_as);

-- T8.12: Opportunities / Two-Way Jobs Org identity columns
ALTER TABLE IF EXISTS opportunities
  ADD COLUMN IF NOT EXISTS org_id TEXT NULL REFERENCES organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS org_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS posted_as TEXT NOT NULL DEFAULT 'PERSONAL' CHECK (posted_as IN ('PERSONAL', 'ORG'));

CREATE INDEX IF NOT EXISTS idx_opportunities_org_id
  ON opportunities (org_id);
