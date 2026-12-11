-- Migration: Add Recommendation Engine & Personalization Columns
-- Preserves existing table data, adds default values, and prevents breaking changes.

-- 1. Add Founder Stage & Topic Preferences to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS stage INT DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS topic_preferences JSONB DEFAULT '{"SaaS": 0.50, "AI": 0.50, "E-commerce": 0.50, "Growth": 0.50}'::jsonb;

-- 2. Add Tags array to community_posts table for topic categorization
ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';

-- 3. Composite Index for 2-Tier Candidate Retrieval performance
CREATE INDEX IF NOT EXISTS idx_community_posts_created_at_desc ON community_posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_posts_likes_comments ON community_posts (likes DESC);
