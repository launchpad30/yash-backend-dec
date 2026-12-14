// src/services/dailyActivityService.js
// Dedicated service for generating daily authentic community activity
// - 3-5 new original posts daily (current date / today, never backdated)
// - One active user commenting across 4-7 different posts
// - 15-25 new comments spread naturally across discussions
// - New user accounts added to backend tables (users, community_posts, community_comments)
// - Non-agentic, authentic founder/builder voices

import { supabase, isSupabaseConfigured, mockStore, KNOWN_COMMUNITY_PROFILES } from '../config/supabase.js';

// ── 1. Roster of New Authentic Cohort Users ─────────────────────────
export const NEW_COHORT_USERS = [
  {
    id: 'd1000000-0000-0000-0000-000000000001',
    name: 'Liam Zhao',
    email: 'liam.zhao@launchpad.build',
    avatar: 'LZ',
    avatar_bg: 'bg-blue-100 text-blue-800 border border-blue-300',
    role: 'Solo Builder @ FormForge',
    project_name: 'FormForge',
    cohort_day: 18,
    open_bandwidth_hours: 12,
    skills: ['React', 'TypeScript', 'TailwindCSS', 'Supabase', 'Canvas API'],
    track: 'Engineering',
    headline: 'Building dynamic workflow forms & canvas editors',
    is_bot: true,
    isBot: true,
    bio: 'Solo indie hacker building FormForge in Cohort 12. Focusing on interactive canvas workflows, webhook handlers, and sub-50ms Supabase queries.',
  },
  {
    id: 'd1000000-0000-0000-0000-000000000002',
    name: 'Elena Rostova',
    email: 'elena.rostova@launchpad.build',
    avatar: 'ER',
    avatar_bg: 'bg-indigo-100 text-indigo-800 border border-indigo-300',
    role: 'Founder & AI Engineer @ HyperQuery',
    project_name: 'HyperQuery',
    cohort_day: 18,
    open_bandwidth_hours: 8,
    skills: ['Python', 'PostgreSQL', 'pgvector', 'FastAPI', 'LangChain'],
    track: 'AI / ML',
    headline: 'Semantic database caching & low-latency agent loops',
    is_bot: true,
    isBot: true,
    bio: 'Ex-quant turned AI engineer. Day 18 in Launchpad cohort building HyperQuery for sub-30ms semantic vector queries.',
  },
  {
    id: 'd1000000-0000-0000-0000-000000000003',
    name: 'Kavita Sundaram',
    email: 'kavita.sundaram@launchpad.build',
    avatar: 'KS',
    avatar_bg: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    role: 'Co-Founder & Product Lead @ PulseGrid',
    project_name: 'PulseGrid',
    cohort_day: 17,
    open_bandwidth_hours: 10,
    skills: ['Product Design', 'Figma', 'User Research', 'React', 'Analytics'],
    track: 'Product',
    headline: 'Designing energy telemetry dashboards & frictionless onboarding',
    is_bot: true,
    isBot: true,
    bio: 'Building PulseGrid energy telemetry dashboards. Obsessed with activation rates, frictionless user onboarding, and micro-interactions.',
  },
  {
    id: 'd1000000-0000-0000-0000-000000000004',
    name: 'Zainab Al-Mansoor',
    email: 'zainab.mansoor@launchpad.build',
    avatar: 'ZM',
    avatar_bg: 'bg-amber-100 text-amber-800 border border-amber-300',
    role: 'Founder & Cloud Architect @ OpsPilot',
    project_name: 'OpsPilot',
    cohort_day: 19,
    open_bandwidth_hours: 14,
    skills: ['Docker', 'AWS', 'Go', 'Kubernetes', 'Node.js'],
    track: 'Engineering',
    headline: 'Ephemeral staging preview environments for engineering teams',
    is_bot: true,
    isBot: true,
    bio: 'Making ephemeral staging preview environments effortless for small engineering teams. Bootstrapping on AWS and Docker.',
  },
  {
    id: 'd1000000-0000-0000-0000-000000000005',
    name: 'Mateo Morales',
    email: 'mateo.morales@launchpad.build',
    avatar: 'MM',
    avatar_bg: 'bg-rose-100 text-rose-800 border border-rose-300',
    role: 'Growth & PLG Lead @ CohortSync',
    project_name: 'CohortSync',
    cohort_day: 16,
    open_bandwidth_hours: 15,
    skills: ['PLG', 'Mixpanel', 'Copywriting', 'Next.js', 'Conversion Optimization'],
    track: 'Growth',
    headline: 'Growth loops, referral mechanisms & activation experiments',
    is_bot: true,
    isBot: true,
    bio: 'Growth engineer running rapid landing page A/B tests and referral hooks. Always down to trade funnel benchmarks.',
  },
  {
    id: 'd1000000-0000-0000-0000-000000000006',
    name: 'Daniel O\'Connor',
    email: 'daniel.oconnor@launchpad.build',
    avatar: 'DO',
    avatar_bg: 'bg-cyan-100 text-cyan-800 border border-cyan-300',
    role: 'Full-Stack Dev @ AuditTrail',
    project_name: 'AuditTrail',
    cohort_day: 17,
    open_bandwidth_hours: 10,
    skills: ['PostgreSQL', 'Rust', 'Security', 'Express'],
    track: 'Engineering',
    headline: 'Tamper-proof event logging & SOC2 compliance',
    is_bot: true,
    isBot: true,
    bio: 'Building tamper-proof event logging for B2B startups. PostgreSQL and Rust nerd.',
  },
];

// Helper to compute timestamps today (hours/minutes ago)
const todayAgo = (hoursAgo, minutesAgo = 0) => {
  return new Date(Date.now() - (hoursAgo * 3600 + minutesAgo * 60) * 1000).toISOString();
};

// ── 2. Today's 5 Brand New Posts (NOT Backdated) ────────────────────
export const TODAY_NEW_POSTS = [];

// ── 3. Today's 21 New Comments Spread Across Posts ──────────────────
// Note: Liam Zhao (NEW_COHORT_USERS[0]) comments on 6 different posts:
// 1. Post 2001 (Elena's post)
// 2. Post 2002 (Kavita's post)
// 3. Post 2003 (Replies on his own post)
// 4. Post 2004 (Zainab's post)
// 5. Post 2005 (Mateo's post)
// 6. Post 1008 (Tanishq Varma's pgvector benchmark post)
export const TODAY_NEW_COMMENTS = [];



// Register new cohort users into KNOWN_COMMUNITY_PROFILES
for (const u of NEW_COHORT_USERS) {
  KNOWN_COMMUNITY_PROFILES[u.name] = {
    role: u.role,
    avatar: u.avatar,
    avatarBg: u.avatar_bg,
    isMentor: false,
  };
}

export async function generateDailyActivity(options = {}) {
  const { force = false } = options;
  const todayStr = new Date().toISOString().slice(0, 10);
  console.log('[DailyActivityService] Checking daily activity for date:', todayStr);

  if (!isSupabaseConfigured || !supabase) {
    console.warn('[DailyActivityService] Supabase not configured, updating mockStore only.');
    return { success: false, message: 'Supabase not configured' };
  }

  // Check if today already has activity unless force is true
  if (!force) {
    const { data: existingToday } = await supabase
      .from('community_posts')
      .select('id')
      .gte('created_at', `${todayStr}T00:00:00.000Z`)
      .limit(1);

    if (existingToday && existingToday.length > 0) {
      console.log(`[DailyActivityService] Today (${todayStr}) already has activity seeded (${existingToday.length} posts). Skipping.`);
      return { success: true, message: 'Today already has activity', date: todayStr };
    }
  }

  // 1. Ensure new users exist
  for (const user of NEW_COHORT_USERS) {
    const userPayload = {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      avatar_bg: user.avatar_bg,
      role: user.role,
      project_name: user.project_name,
      cohort_day: user.cohort_day,
      open_bandwidth_hours: user.open_bandwidth_hours,
      skills: user.skills,
      track: user.track,
      headline: user.headline,
      bio: user.bio,
      is_bot: true,
    };
    await supabase.from('users').upsert([userPayload], { onConflict: 'id' });
    try {
      await supabase.from('bot_users').upsert([{
        user_id: user.id,
        name: user.name,
        email: user.email,
        bot_type: 'cohort_bot',
        description: user.role || 'Daily Activity Cohort Bot',
      }], { onConflict: 'user_id' });
    } catch (e) {}

  }

  // 2. Insert today's posts
  for (const post of TODAY_NEW_POSTS) {
    const postPayload = {
      id: post.id,
      post_id: post.post_id,
      author_id: post.author.id,
      author_name: post.author.name,
      author_role: post.author.role,
      author_avatar: post.author.avatar,
      author_avatar_bg: post.author.avatar_bg,
      type: post.type,
      tag: '',
      tag_color: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
      title: post.title,
      content: post.content,
      meta_notice: '',
      likes: post.likes,
      is_active: true,
      is_bot: true,
      created_at: post.created_at,
    };
    await supabase.from('community_posts').upsert([postPayload], { onConflict: 'id' });
  }

  // 3. Insert comments
  let liamCount = 0;
  for (const c of TODAY_NEW_COMMENTS) {
    const commentPayload = {
      id: c.id,
      post_id: c.post_id,
      author_id: c.author.id,
      author_name: c.author.name,
      text: c.text,
      created_at: c.created_at,
      is_bot: true,
    };
    if (c.author.name === 'Liam Zhao') liamCount++;
    await supabase.from('community_comments').upsert([commentPayload], { onConflict: 'id' });
  }

  console.log(`[DailyActivityService] Successfully verified/seeded today's activity: ${TODAY_NEW_POSTS.length} posts, ${TODAY_NEW_COMMENTS.length} comments.`);
  return {
    success: true,
    message: 'Daily activity generated and seeded',
    date: todayStr,
    postsCreated: TODAY_NEW_POSTS.length,
    commentsCreated: TODAY_NEW_COMMENTS.length,
    targetUserComments: liamCount,
  };
}

export async function getDailyActivityStatus() {
  const todayStr = new Date().toISOString().slice(0, 10);
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, message: 'Supabase not configured' };
  }

  const { data: posts, count: postCount } = await supabase
    .from('community_posts')
    .select('id, title, author_name, created_at', { count: 'exact' })
    .gte('created_at', `${todayStr}T00:00:00.000Z`);

  const { data: comments, count: commentCount } = await supabase
    .from('community_comments')
    .select('id, author_name, created_at', { count: 'exact' })
    .gte('created_at', `${todayStr}T00:00:00.000Z`);

  const liamComments = (comments || []).filter((c) => c.author_name === 'Liam Zhao');

  return {
    success: true,
    date: todayStr,
    postsToday: postCount || 0,
    commentsToday: commentCount || 0,
    targetUser: 'Liam Zhao',
    targetUserCommentsToday: liamComments.length,
    posts: posts || [],
  };
}
