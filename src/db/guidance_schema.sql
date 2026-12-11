-- ============================================================================
-- Launchpad 2.0 — Founder AI Guidance & Build Mentor Schema
-- Run this script in your Supabase SQL Editor: https://supabase.com/dashboard/project/_/sql/new
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Table for Guidance Sessions / Threads
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journey_guidance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'Founder Build Guidance Session',
    sprint_day INT DEFAULT 8,
    sprint_phase TEXT DEFAULT 'Phase 2: MVP Sprint & Architecture Build',
    topic TEXT DEFAULT 'architecture',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Table for Guidance Chat Messages (ChatGPT-Style Conversation History)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journey_guidance_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES journey_guidance_sessions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. High-Performance Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_guidance_sessions_user ON journey_guidance_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_guidance_sessions_updated ON journey_guidance_sessions(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_guidance_messages_session ON journey_guidance_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_guidance_messages_created ON journey_guidance_messages(created_at ASC);

-- ----------------------------------------------------------------------------
-- 4. Enable Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE journey_guidance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_guidance_messages ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 5. RLS Policies: Allow Read & Write for Active Development & Authenticated Users
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'journey_guidance_sessions' 
          AND policyname = 'Allow all access to journey_guidance_sessions'
    ) THEN
        CREATE POLICY "Allow all access to journey_guidance_sessions"
        ON journey_guidance_sessions
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'journey_guidance_messages' 
          AND policyname = 'Allow all access to journey_guidance_messages'
    ) THEN
        CREATE POLICY "Allow all access to journey_guidance_messages"
        ON journey_guidance_messages
        FOR ALL
        USING (true)
        WITH CHECK (true);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. Initial Seed Conversation (Pre-Populated Founder Guidance Context)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    seed_session_id UUID;
    first_user_id UUID;
BEGIN
    -- Check if any session already exists
    IF NOT EXISTS (SELECT 1 FROM journey_guidance_sessions LIMIT 1) THEN
        -- Find existing user or fallback to NULL
        SELECT id INTO first_user_id FROM users LIMIT 1;

        INSERT INTO journey_guidance_sessions (id, user_id, title, sprint_day, sprint_phase, topic)
        VALUES (
            'f0000000-0000-0000-0000-000000000001'::uuid,
            first_user_id,
            'Day 8: MVP Architecture & Relational Schema',
            8,
            'Phase 2: MVP Sprint & Architecture Build',
            'database'
        )
        RETURNING id INTO seed_session_id;

        -- Insert Welcome User Prompt
        INSERT INTO journey_guidance_messages (session_id, user_id, role, content, metadata)
        VALUES (
            seed_session_id,
            first_user_id,
            'user',
            'How should I architect the database schema and authentication pipeline for our Day 8 sprint mission?',
            '{"sprintDay": 8, "mission": "2.1"}'::jsonb
        );

        -- Insert Comprehensive AI Co-Founder Guidance
        INSERT INTO journey_guidance_messages (session_id, user_id, role, content, metadata)
        VALUES (
            seed_session_id,
            first_user_id,
            'assistant',
            '### 🚀 Founder Guidance: Day 8 Database Architecture & Auth Pipeline

Welcome to Day 8! You are entering **Phase 2: MVP Sprint & Architecture Build**. For an early-stage venture sprint, here is the exact architectural blueprint to build velocity without accumulating technical debt:

#### 1. Core Schema Principles
* **Single source of truth:** Normalize users, organizations/workspaces, and sprint deliverables with clear foreign keys.
* **UUID Primary Keys:** Use `gen_random_uuid()` to prevent ID enumeration vulnerabilities.
* **Audit timestamps:** Always include `created_at TIMESTAMPTZ DEFAULT NOW()` and `updated_at`.

```sql
-- Core User & Auth Schema
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    name TEXT NOT NULL,
    role TEXT DEFAULT ''Founder'',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Workspace Tenancy
CREATE TABLE IF NOT EXISTS workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### 2. Key Action Items for Today
1. **Password Hashing:** Use `bcryptjs` with salt round `10` — never store plaintext secrets.
2. **JWT Payload:** Sign only lightweight claims (`{ userId: user.id, email: user.email }`) with a 7-day expiration.
3. **Session Verification Middleware:** Extract `Bearer <token>` on all `/api/journey/*` routes.

What specific subsystem or data entity would you like to model next for your build?',
            '{"author": "Launchpad AI Founder Mentor", "tags": ["schema", "auth", "day-8"]}'::jsonb
        );
    END IF;
END $$;
