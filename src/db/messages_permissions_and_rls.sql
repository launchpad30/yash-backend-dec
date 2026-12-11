-- ============================================================================
-- Launchpad 2.0 — Messages & Conversations Permissive RLS Policies
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/_/sql/new
-- ============================================================================

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'conversations' 
          AND policyname = 'Allow public access to conversations'
    ) THEN
        CREATE POLICY "Allow public access to conversations"
        ON conversations
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'messages' 
          AND policyname = 'Allow public access to messages'
    ) THEN
        CREATE POLICY "Allow public access to messages"
        ON messages
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;
END $$;
