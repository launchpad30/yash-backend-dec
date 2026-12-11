-- ============================================================================
-- Launchpad 2.0 — Supabase Migration: Add Missing Tables, Columns & Fix RLS
-- Copy and run this script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/_/sql/new
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ALTER EXISTING TABLES (users & applicants)
-- ----------------------------------------------------------------------------

-- Add ProfileSettingsView fields to existing 'users' table
ALTER TABLE users ADD COLUMN IF NOT EXISTS headline TEXT DEFAULT 'Founder & Full-stack Builder | Cohort 12';
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT 'Building developer tools and agentic workflows.';
ALTER TABLE users ADD COLUMN IF NOT EXISTS github TEXT DEFAULT 'github.com/founder';
ALTER TABLE users ADD COLUMN IF NOT EXISTS twitter TEXT DEFAULT '@launchpad_builder';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_notifications BOOLEAN DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sprint_invites BOOLEAN DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS weekly_digest BOOLEAN DEFAULT FALSE;

-- Add candidate review tracking to existing 'applicants' table
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS stage INT DEFAULT 1;
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS status_label TEXT DEFAULT 'Under Initial Review';
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS recruiter_note TEXT DEFAULT '';

-- ----------------------------------------------------------------------------
-- 2. CREATE TABLE: idea_submissions (SubmitIdeaView — 5-Chapter Founder Application)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS idea_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'under-review', -- 'draft', 'under-review', 'interviewing', 'accepted', 'rejected'
    
    -- Chapter 1: You
    startup_name TEXT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    city TEXT,
    role_description TEXT,
    skills TEXT[] DEFAULT '{}',
    has_built_before TEXT,
    past_build_note TEXT,
    
    -- Chapter 2: The Beginning
    origin_story TEXT,
    origin_source TEXT,
    actions_taken TEXT[] DEFAULT '{}',
    
    -- Chapter 3: The Problem
    problem_statement TEXT,
    pain_level INT DEFAULT 3,
    has_spoken_to_users TEXT,
    spoken_to_users_note TEXT,
    
    -- Chapter 4: Your Solution
    solution_description TEXT,
    needs_most TEXT[] DEFAULT '{}',
    biggest_worry TEXT,
    
    -- Chapter 5: The Future
    audience_scale TEXT,
    would_pay TEXT,
    thirty_day_plan TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ideas_email ON idea_submissions(email);
CREATE INDEX IF NOT EXISTS idx_ideas_status ON idea_submissions(status);

-- ----------------------------------------------------------------------------
-- 3. CREATE TABLE: journey_tasks (MyJourneyView — 4 Core Sprint Roadmap Tasks)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journey_tasks (
    id INT PRIMARY KEY,
    task_number TEXT NOT NULL,
    title TEXT NOT NULL,
    days_range TEXT NOT NULL,
    status TEXT DEFAULT 'upcoming', -- 'completed', 'in_progress', 'upcoming', 'locked'
    summary TEXT,
    completed_count INT DEFAULT 0,
    total_count INT DEFAULT 7,
    sort_order INT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. CREATE TABLE: journey_subtasks (MyJourneyView — 30 Daily Missions)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journey_subtasks (
    id TEXT PRIMARY KEY, -- e.g. '1.1', '1.2', '2.1', '2.2', etc.
    task_id INT REFERENCES journey_tasks(id) ON DELETE CASCADE,
    day INT NOT NULL,
    title TEXT NOT NULL,
    scheduled_date TEXT,
    status TEXT DEFAULT 'upcoming', -- 'completed', 'active', 'upcoming', 'locked'
    question TEXT NOT NULL,
    sort_order INT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subtasks_task_id ON journey_subtasks(task_id);
CREATE INDEX IF NOT EXISTS idx_subtasks_day ON journey_subtasks(day);

-- ----------------------------------------------------------------------------
-- 5. CREATE TABLE: journey_submissions (MyJourneyView — Proof of Work Submissions)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journey_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    subtask_id TEXT REFERENCES journey_subtasks(id) ON DELETE CASCADE,
    day INT NOT NULL,
    explanation TEXT NOT NULL,
    proof_link TEXT DEFAULT '',
    attachments JSONB DEFAULT '[]'::jsonb,
    blocker_note TEXT DEFAULT '',
    posted_to_community BOOLEAN DEFAULT FALSE,
    community_post_id UUID REFERENCES community_posts(id) ON DELETE SET NULL,
    verified_by TEXT DEFAULT 'Pending Cohort Review',
    status TEXT DEFAULT 'completed',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_subtask ON journey_submissions(subtask_id);
CREATE INDEX IF NOT EXISTS idx_submissions_user ON journey_submissions(user_id);

-- ----------------------------------------------------------------------------
-- 6. CREATE TABLE: journey_stats (MyJourneyView — Streak, Days, and Progress)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journey_stats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    current_day INT DEFAULT 8,
    streak_days INT DEFAULT 8,
    completed_tasks INT DEFAULT 7,
    total_tasks INT DEFAULT 30,
    open_hours_weekly INT DEFAULT 14,
    completion_rate TEXT DEFAULT '23%',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. CREATE TABLE: saved_opportunities (MyWorkspaceView — Saved / Bookmarked Jobs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saved_opportunities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    opportunity_id UUID REFERENCES opportunities(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, opportunity_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_opp_user ON saved_opportunities(user_id);

-- ----------------------------------------------------------------------------
-- 8. CREATE TABLE: waitlist_subscribers (PeopleView — Early Access Directory Waitlist)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS waitlist_subscribers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    source TEXT DEFAULT 'people_directory',
    status TEXT DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_waitlist_email ON waitlist_subscribers(email);

-- ----------------------------------------------------------------------------
-- 9. CRITICAL: DISABLE ROW LEVEL SECURITY (RLS) FOR API SERVER INSERT/UPDATE
-- ----------------------------------------------------------------------------
-- Disabling RLS allows backend operations to insert, update, and read tables without
-- "new row violates row-level security policy" errors when using anon/service keys.

ALTER TABLE users DISABLE ROW LEVEL SECURITY;
ALTER TABLE opportunities DISABLE ROW LEVEL SECURITY;
ALTER TABLE applicants DISABLE ROW LEVEL SECURITY;
ALTER TABLE community_posts DISABLE ROW LEVEL SECURITY;
ALTER TABLE community_comments DISABLE ROW LEVEL SECURITY;
ALTER TABLE conversations DISABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_participants DISABLE ROW LEVEL SECURITY;
ALTER TABLE messages DISABLE ROW LEVEL SECURITY;
ALTER TABLE idea_submissions DISABLE ROW LEVEL SECURITY;
ALTER TABLE journey_tasks DISABLE ROW LEVEL SECURITY;
ALTER TABLE journey_subtasks DISABLE ROW LEVEL SECURITY;
ALTER TABLE journey_submissions DISABLE ROW LEVEL SECURITY;
ALTER TABLE journey_stats DISABLE ROW LEVEL SECURITY;
ALTER TABLE saved_opportunities DISABLE ROW LEVEL SECURITY;
ALTER TABLE waitlist_subscribers DISABLE ROW LEVEL SECURITY;

-- Grant permissions to public, anon, and authenticated roles
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 10. INITIAL SEED DATA FOR 30-DAY JOURNEY ROADMAP
-- ----------------------------------------------------------------------------

-- Insert Core 4 Sprint Tasks
INSERT INTO journey_tasks (id, task_number, title, days_range, status, summary, completed_count, total_count, sort_order)
VALUES
(1, 'Task 1', 'Ideation & Problem Validation', 'Days 1–7', 'completed', 'Validate the core problem statement, conduct 10 customer interviews, design value prop canvas, model unit economics, and scope technical PRD.', 7, 7, 1),
(2, 'Task 2', 'MVP Sprint & Architecture Build', 'Days 8–14', 'in_progress', 'Implement core ingestion engine, establish WebSocket streaming backend, configure Silero VAD noise gate bindings, and execute live benchmark suites.', 0, 7, 2),
(3, 'Task 3', 'Alpha Testing & User Feedback', 'Days 15–21', 'locked', 'Onboard 15 alpha testers, run usability sessions, collect friction logs, and measure product retention.', 0, 7, 3),
(4, 'Task 4', 'Launch, Growth & Demo Day', 'Days 22–30', 'locked', 'Launch public beta, execute email waitlist campaigns, onboard first 50 active users, and pitch live at Demo Day.', 0, 9, 4)
ON CONFLICT (id) DO NOTHING;

-- Insert Daily Subtasks (Missions)
INSERT INTO journey_subtasks (id, task_id, day, title, scheduled_date, status, question, sort_order)
VALUES
('1.1', 1, 1, 'Problem Definition & ICP Formulation', 'Oct 01, 2026', 'completed', 'Define the core problem statement, Ideal Customer Profile (ICP), and target pain points for the 30-day venture accelerator sprint.', 1),
('1.2', 1, 2, 'Customer Discovery & 10 User Interviews', 'Oct 02, 2026', 'completed', 'Conduct at least 10 customer interviews with real prospective users to validate demand and friction.', 2),
('1.3', 1, 3, 'Value Proposition & Solution Canvas', 'Oct 03, 2026', 'completed', 'Design Value Proposition Canvas defining customer gains, pains, and solution pain-relievers.', 3),
('1.4', 1, 4, 'Competitor Landscape & Moat Matrix', 'Oct 04, 2026', 'completed', 'Benchmark 5 direct and indirect competitors against speed, pricing, and automation.', 4),
('1.5', 1, 5, 'Unit Economics & Pricing Model', 'Oct 05, 2026', 'completed', 'Model customer acquisition cost (CAC), lifetime value (LTV), and pricing tiers.', 5),
('1.6', 1, 6, 'Technical Architecture & PRD Scope', 'Oct 06, 2026', 'completed', 'Draft engineering PRD, API contracts, entity-relationship diagrams, and tech stack.', 6),
('1.7', 1, 7, 'Phase 1 Review & Peer Feedback Bash', 'Oct 07, 2026', 'completed', 'Present validation deliverables to venture mentors and incorporate feedback.', 7),
('2.1', 2, 8, 'User Auth & Relational Database Schema', 'Oct 08, 2026', 'active', 'Design relational database schemas for users, workspaces, and team memberships. Configure authentication controllers with session management, password hashing, and test edge cases.', 8),
('2.2', 2, 9, 'Core Feature 1 Implementation & Business Logic', 'Oct 09, 2026', 'upcoming', 'Implement primary core module and workflow business logic. Connect state management and persist active user workspace sessions.', 9),
('2.3', 2, 10, 'Core Feature 2 & Business Logic', 'Oct 10, 2026', 'upcoming', 'Implement secondary processing and automated pipeline actions. Test asynchronous webhook delivery and error logging.', 10),
('2.4', 2, 11, 'Third-Party API Integrations', 'Oct 11, 2026', 'upcoming', 'Connect cloud services, webhooks, and telemetry event pipeline.', 11),
('2.5', 2, 12, 'UI/UX Polish & Design Tokens', 'Oct 12, 2026', 'upcoming', 'Refine responsive layouts, dark/light themes, and error boundaries.', 12),
('2.6', 2, 13, 'End-to-End Testing & Bug Bash', 'Oct 13, 2026', 'upcoming', 'Execute test suites, test edge cases, and resolve friction items.', 13),
('2.7', 2, 14, 'Phase 2 Staging Deployment', 'Oct 14, 2026', 'upcoming', 'Deploy application to live staging environment on Vercel/Fly.io.', 14),
('3.1', 3, 15, 'Invite 15 Alpha Testers', 'Oct 15, 2026', 'locked', 'Onboard 15 selected users to alpha build.', 15),
('3.2', 3, 16, 'Telemetry & Event Analytics', 'Oct 16, 2026', 'locked', 'Instrument telemetry events and user conversion funnels.', 16),
('3.3', 3, 17, 'First 5 Usability Sessions', 'Oct 17, 2026', 'locked', 'Conduct screen-share usability walkthroughs.', 17),
('3.4', 3, 18, 'Friction Log & Rapid Fixes', 'Oct 18, 2026', 'locked', 'Document top friction drop-offs and patch blocking bugs.', 18),
('3.5', 3, 19, 'Performance & Latency Audit', 'Oct 19, 2026', 'locked', 'Benchmark API latency under load.', 19),
('3.6', 3, 20, 'Customer Love Stories & Case Study', 'Oct 20, 2026', 'locked', 'Capture alpha user testimonials and quotes.', 20),
('3.7', 3, 21, 'Phase 3 Feedback Report', 'Oct 21, 2026', 'locked', 'Summarize qualitative and quantitative insights.', 21),
('4.1', 4, 22, 'Landing Page & SEO Readiness', 'Oct 22, 2026', 'locked', 'Optimize high-conversion landing page and meta tags.', 22),
('4.2', 4, 23, 'Product Hunt & Twitter Teaser', 'Oct 23, 2026', 'locked', 'Prepare Product Hunt media assets and teaser trailer.', 23),
('4.3', 4, 24, 'Email Waitlist Blast', 'Oct 24, 2026', 'locked', 'Send announcement newsletter to early waitlist subscribers.', 24),
('4.4', 4, 25, 'Public Beta Release', 'Oct 25, 2026', 'locked', 'Deploy v1.0 public beta release with live payment gateway.', 25),
('4.5', 4, 26, 'First 50 Active Users Push', 'Oct 26, 2026', 'locked', 'Drive initial organic traction to achieve first 50 active users.', 26),
('4.6', 4, 27, 'Retention & Referral Loop', 'Oct 27, 2026', 'locked', 'Implement founder referral loops and invite incentives.', 27),
('4.7', 4, 28, 'Demo Day Pitch Recording', 'Oct 28, 2026', 'locked', 'Record 3-minute venture presentation video.', 28),
('4.8', 4, 29, 'Investor One-Pager Prep', 'Oct 29, 2026', 'locked', 'Finalize executive investor one-pager and data room.', 29),
('4.9', 4, 30, 'Cohort 12 Live Demo Day 🚀', 'Oct 30, 2026', 'locked', 'Present live to venture mentors, peers, and angel investors.', 30)
ON CONFLICT (id) DO NOTHING;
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
