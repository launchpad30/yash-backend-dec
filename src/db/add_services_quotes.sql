-- ProDesk Services Catalog & Quote Enquiries schema (F1 - WF-10)
-- Safe to run idempotently on Supabase Postgres.

ALTER TABLE IF EXISTS users
  ADD COLUMN IF NOT EXISTS phone_e164 TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS services_catalog (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'All Services',
  short_desc TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  starting_price INTEGER NOT NULL DEFAULT 0,
  price_label TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'INR',
  timeline_label TEXT NOT NULL DEFAULT '',
  turnaround_days INTEGER DEFAULT 7,
  deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  popular BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT DEFAULT '',
  user_email TEXT DEFAULT '',
  org_id TEXT,
  org_name TEXT DEFAULT '',
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'org')),
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'In Review', 'Quoted', 'Closed')),
  service_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  selected_services JSONB NOT NULL DEFAULT '[]'::jsonb,
  service_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  contact_channel TEXT NOT NULL DEFAULT 'email' CHECK (contact_channel IN ('whatsapp', 'phone', 'email')),
  phone_e164 TEXT DEFAULT '',
  timeline TEXT DEFAULT '',
  budget_comfort TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  quoted_amount INTEGER,
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_enquiries_user_created
  ON service_enquiries (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_enquiries_org_id
  ON service_enquiries (org_id);

CREATE INDEX IF NOT EXISTS idx_service_enquiries_status
  ON service_enquiries (status);
