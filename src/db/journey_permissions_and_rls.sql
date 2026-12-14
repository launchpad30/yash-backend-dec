-- ============================================================================
-- Launchpad 2.0 — Journey Deliverables & Submissions SQL Migration
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/_/sql/new
-- ============================================================================

-- 1. Ensure table exists with all dynamic fields
CREATE TABLE IF NOT EXISTS journey_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    subtask_id TEXT NOT NULL,
    day INT NOT NULL,
    explanation TEXT NOT NULL,
    proof_link TEXT DEFAULT '',
    attachments JSONB DEFAULT '[]'::jsonb,
    blocker_note TEXT DEFAULT '',
    posted_to_community BOOLEAN DEFAULT FALSE,
    community_post_id UUID REFERENCES community_posts(id) ON DELETE SET NULL,
    verified_by TEXT DEFAULT 'Verified Deliverable',
    status TEXT DEFAULT 'completed',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Indexes for fast retrieval
CREATE INDEX IF NOT EXISTS idx_submissions_subtask ON journey_submissions(subtask_id);
CREATE INDEX IF NOT EXISTS idx_submissions_user ON journey_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_submissions_created ON journey_submissions(created_at DESC);

-- 3. RLS Permissive Policies for Development / Authenticated Users
ALTER TABLE journey_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_subtasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_stats ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'journey_submissions' 
          AND policyname = 'Allow all access to journey_submissions'
    ) THEN
        CREATE POLICY "Allow all access to journey_submissions"
        ON journey_submissions
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'journey_tasks' 
          AND policyname = 'Allow all access to journey_tasks'
    ) THEN
        CREATE POLICY "Allow all access to journey_tasks"
        ON journey_tasks
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'journey_subtasks' 
          AND policyname = 'Allow all access to journey_subtasks'
    ) THEN
        CREATE POLICY "Allow all access to journey_subtasks"
        ON journey_subtasks
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'journey_stats' 
          AND policyname = 'Allow all access to journey_stats'
    ) THEN
        CREATE POLICY "Allow all access to journey_stats"
        ON journey_stats
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;
END $$;
