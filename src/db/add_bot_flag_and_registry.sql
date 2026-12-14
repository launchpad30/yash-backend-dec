-- ============================================================================
-- Launchpad 2.0 — Supabase Migration: Add Bot Flag & Bot Users Registry Table
-- Run this script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/_/sql/new
--
-- PURPOSE:
-- 1. Adds `is_bot` BOOLEAN flag (DEFAULT FALSE) to `users`, `community_posts`, and `community_comments`.
-- 2. Creates a dedicated `bot_users` registry table in the DB for internal tracking.
-- 3. Marks ALL existing users, community posts, and comments created to date as `is_bot = TRUE`.
-- 4. Automatically ensures all newly registered users and posts from now onward default to `is_bot = FALSE` (real users).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADD `is_bot` COLUMNS TO EXISTING TABLES
-- ----------------------------------------------------------------------------

-- Add is_bot flag to users (DEFAULT FALSE ensures new sign-ups are real users)
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_bot BOOLEAN DEFAULT FALSE;

-- Add is_bot flag to community_posts
ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS is_bot BOOLEAN DEFAULT FALSE;

-- Add is_bot flag to community_comments
ALTER TABLE community_comments ADD COLUMN IF NOT EXISTS is_bot BOOLEAN DEFAULT FALSE;

-- ----------------------------------------------------------------------------
-- 2. CREATE `bot_users` REGISTRY TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bot_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    name TEXT NOT NULL,
    email TEXT,
    bot_type TEXT DEFAULT 'community_bot', -- 'community_bot', 'cohort_bot', 'mentor_bot', 'demo_founder'
    description TEXT DEFAULT 'Pre-launch seeded community founder/contributor account',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. CREATE INDEXES FOR FAST FILTERING IN ADMIN DASHBOARD
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_users_is_bot ON users(is_bot);
CREATE INDEX IF NOT EXISTS idx_posts_is_bot ON community_posts(is_bot);
CREATE INDEX IF NOT EXISTS idx_comments_is_bot ON community_comments(is_bot);
CREATE INDEX IF NOT EXISTS idx_bot_users_user_id ON bot_users(user_id);
CREATE INDEX IF NOT EXISTS idx_bot_users_bot_type ON bot_users(bot_type);

-- ----------------------------------------------------------------------------
-- 4. MIGRATE EXISTING DATA: FLAG ALL EXISTING USERS & POSTS AS BOTS
-- ----------------------------------------------------------------------------

-- A. Mark all existing users as bots
UPDATE users
SET is_bot = TRUE
WHERE is_bot IS NOT TRUE;

-- B. Mark all existing community posts as bot posts
UPDATE community_posts
SET is_bot = TRUE
WHERE is_bot IS NOT TRUE;

-- C. Mark all existing community comments as bot comments
UPDATE community_comments
SET is_bot = TRUE
WHERE is_bot IS NOT TRUE;

-- D. Populate `bot_users` registry from existing users
INSERT INTO bot_users (user_id, name, email, bot_type, description)
SELECT
    id,
    name,
    email,
    CASE
        WHEN role ILIKE '%mentor%' THEN 'mentor_bot'
        WHEN role ILIKE '%angel%' THEN 'angel_bot'
        ELSE 'community_bot'
    END,
    'Seeded community member created prior to public user launch'
FROM users
WHERE is_bot = TRUE
ON CONFLICT (user_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) FOR bot_users TABLE
-- ----------------------------------------------------------------------------
ALTER TABLE bot_users ENABLE ROW LEVEL SECURITY;

-- Allow public read access to bot registry (or internal use)
DROP POLICY IF EXISTS "Public read access for bot_users" ON bot_users;
CREATE POLICY "Public read access for bot_users"
ON bot_users FOR SELECT
TO anon, authenticated
USING (true);

-- Allow service role full management access
DROP POLICY IF EXISTS "Service role full access for bot_users" ON bot_users;
CREATE POLICY "Service role full access for bot_users"
ON bot_users FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Grant permissions to public roles
GRANT SELECT ON bot_users TO anon, authenticated;
GRANT ALL ON bot_users TO service_role;
