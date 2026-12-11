-- ============================================================================
-- Launchpad 30 — Service Purchases & Automated Email Tracking Schema
-- Run this script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/_/sql/new
-- ============================================================================

CREATE TABLE IF NOT EXISTS service_purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    user_email TEXT NOT NULL,
    selected_services JSONB NOT NULL DEFAULT '[]'::jsonb,
    service_names TEXT[] DEFAULT '{}',
    total_amount NUMERIC DEFAULT 0,
    currency TEXT DEFAULT 'INR',
    status TEXT DEFAULT 'confirmed', -- 'pending', 'confirmed', 'completed', 'cancelled'
    notes TEXT DEFAULT '',
    selected_by_admin TEXT DEFAULT '',
    email_sent BOOLEAN DEFAULT FALSE,
    email_sent_at TIMESTAMPTZ,
    email_message_id TEXT DEFAULT '',
    email_error TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_purchases_user_id ON service_purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_service_purchases_email ON service_purchases(user_email);
CREATE INDEX IF NOT EXISTS idx_service_purchases_status ON service_purchases(status);

-- Disable RLS so backend API server can read/write with anon or service key
ALTER TABLE service_purchases DISABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE service_purchases TO anon, authenticated, service_role;
