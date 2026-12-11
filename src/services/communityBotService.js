// src/services/communityBotService.js
// Dedicated service for early-stage cohort bot founders (Week 1 & Week 2)
// Handles bot account creation, seeding help posts (dated 1 to 2 weeks ago),
// mentor automated replies, and dynamic bot posting.

import { db, isSupabaseConfigured, supabase, mockStore, KNOWN_COMMUNITY_PROFILES } from '../config/supabase.js';

// Helper to compute timestamps staggered 1 to 2 weeks ago
export const daysAgo = (days, hours = 0) => new Date(Date.now() - (days * 24 + hours) * 3600 * 1000).toISOString();

// ── 1. Roster of Week 1 & Week 2 Early-Stage Bot Accounts ────────────────────
export const WEEK_BOT_USERS = [
  {
    id: 'b0000000-0000-0000-0000-000000000011',
    name: 'Maya Chen',
    email: 'maya.chen@launchpad.build',
    avatar: 'MC',
    avatar_bg: 'bg-amber-100 text-amber-800 border border-amber-300',
    avatarBg: 'bg-amber-100 text-amber-800 border border-amber-300',
    role: 'Founder @ VoiceDraft (Week 1)',
    project_name: 'VoiceDraft',
    projectName: 'VoiceDraft',
    cohort_day: 3,
    cohortDay: 3,
    open_bandwidth_hours: 15,
    openBandwidthHours: 15,
    skills: ['User Research', 'Product Design', 'Next.js'],
    track: 'Product',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Entering Week 1! Building VoiceDraft to convert unstructured customer voice memos into structured engineering PRDs.',
  },
  {
    id: 'b0000000-0000-0000-0000-000000000012',
    name: 'Aryan Joshi',
    email: 'aryan.joshi@launchpad.build',
    avatar: 'AJ',
    avatar_bg: 'bg-blue-100 text-blue-800 border border-blue-300',
    avatarBg: 'bg-blue-100 text-blue-800 border border-blue-300',
    role: 'Solo Builder @ StreamLog (Week 1)',
    project_name: 'StreamLog',
    projectName: 'StreamLog',
    cohort_day: 5,
    cohortDay: 5,
    open_bandwidth_hours: 12,
    openBandwidthHours: 12,
    skills: ['WebSockets', 'Node.js', 'Redis', 'TypeScript'],
    track: 'Engineering',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Day 5 builder. Crafting low-latency telemetry pipelines and real-time LLM token monitoring for development teams.',
  },
  {
    id: 'b0000000-0000-0000-0000-000000000013',
    name: 'Tara Sengupta',
    email: 'tara.sengupta@launchpad.build',
    avatar: 'TS',
    avatar_bg: 'bg-purple-100 text-purple-800 border border-purple-300',
    avatarBg: 'bg-purple-100 text-purple-800 border border-purple-300',
    role: 'Founder @ RetainKit (Week 1)',
    project_name: 'RetainKit',
    projectName: 'RetainKit',
    cohort_day: 6,
    cohortDay: 6,
    open_bandwidth_hours: 10,
    openBandwidthHours: 10,
    skills: ['Onboarding', 'Customer Success', 'React'],
    track: 'Growth',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Week 1 founder iterating on developer tool retention loops and interactive setup checklists.',
  },
  {
    id: 'b0000000-0000-0000-0000-000000000014',
    name: 'Rhea Pillai',
    email: 'rhea.pillai@launchpad.build',
    avatar: 'RP',
    avatar_bg: 'bg-violet-100 text-violet-800 border border-violet-300',
    avatarBg: 'bg-violet-100 text-violet-800 border border-violet-300',
    role: 'Solo Dev @ SchemaCraft (Week 1)',
    project_name: 'SchemaCraft',
    projectName: 'SchemaCraft',
    cohort_day: 4,
    cohortDay: 4,
    open_bandwidth_hours: 8,
    openBandwidthHours: 8,
    skills: ['Developer Tools', 'CLI', 'Go', 'Pricing Strategy'],
    track: 'Product',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Building SchemaCraft CLI to generate migration scripts and TypeScript types from Prisma & Supabase schemas.',
  },
  {
    id: 'b0000000-0000-0000-0000-000000000015',
    name: 'Kabir Rastogi',
    email: 'kabir.rastogi@launchpad.build',
    avatar: 'KR',
    avatar_bg: 'bg-rose-100 text-rose-800 border border-rose-300',
    avatarBg: 'bg-rose-100 text-rose-800 border border-rose-300',
    role: 'Co-Founder @ PulseBoard (Week 2)',
    project_name: 'PulseBoard',
    projectName: 'PulseBoard',
    cohort_day: 9,
    cohortDay: 9,
    open_bandwidth_hours: 18,
    openBandwidthHours: 18,
    skills: ['Python', 'FastAPI', 'UI/UX', 'Telemetry'],
    track: 'AI / ML',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Week 2 builder. Launching beta cohorts and solving early onboarding friction for developer telemetry.',
  },
  {
    id: 'b0000000-0000-0000-0000-000000000016',
    name: 'Shreya Mallick',
    email: 'shreya.mallick@launchpad.build',
    avatar: 'SM',
    avatar_bg: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    avatarBg: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    role: 'Founder @ EscrowForge (Week 2)',
    project_name: 'EscrowForge',
    projectName: 'EscrowForge',
    cohort_day: 11,
    cohortDay: 11,
    open_bandwidth_hours: 14,
    openBandwidthHours: 14,
    skills: ['Fintech', 'PostgreSQL', 'Stripe', 'Node.js'],
    track: 'Engineering',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Day 11 engineer building bulletproof milestone escrow releases, webhook handlers, and dual-party signing.',
  },
  {
    id: 'b0000000-0000-0000-0000-000000000017',
    name: 'Devansh Kapur',
    email: 'devansh.kapur@launchpad.build',
    avatar: 'DK',
    avatar_bg: 'bg-cyan-100 text-cyan-800 border border-cyan-300',
    avatarBg: 'bg-cyan-100 text-cyan-800 border border-cyan-300',
    role: 'Solo Builder @ AgentMetrics (Week 2)',
    project_name: 'AgentMetrics',
    projectName: 'AgentMetrics',
    cohort_day: 12,
    cohortDay: 12,
    open_bandwidth_hours: 16,
    openBandwidthHours: 16,
    skills: ['LangChain', 'OpenAI', 'Python', 'TailwindCSS'],
    track: 'AI / ML',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Week 2 AI engineer running LangChain trace evaluation benchmarks. Looking for frontend collaborators!',
  },
  {
    id: 'b0000000-0000-0000-0000-000000000018',
    name: 'Tanishq Varma',
    email: 'tanishq.varma@launchpad.build',
    avatar: 'TV',
    avatar_bg: 'bg-teal-100 text-teal-800 border border-teal-300',
    avatarBg: 'bg-teal-100 text-teal-800 border border-teal-300',
    role: 'Systems Lead @ LocalIndex (Week 2)',
    project_name: 'LocalIndex',
    projectName: 'LocalIndex',
    cohort_day: 13,
    cohortDay: 13,
    open_bandwidth_hours: 20,
    openBandwidthHours: 20,
    skills: ['pgvector', 'PostgreSQL', 'Rust', 'Embeddings'],
    track: 'Engineering',
    isMentor: false,
    is_bot: true,
    isBot: true,
    bio: 'Day 13 systems engineer optimizing local document embeddings and sub-50ms vector queries on Supabase.',
  },
];

// ── 2. Realistic Week 1 & Week 2 Community Posts (Dated 1 to 2 Weeks Ago) ─────
export const SEED_BOT_POSTS = [];

// ── 3. Mentor & Peer Interaction Templates for Dynamic Posting ───────────────
export const MENTOR_BOTS = [
  {
    name: 'Vikram Mehta',
    id: '3035f719-3240-46ae-9067-c691ee2ce83f',
    role: 'Cohort Mentor & Technical Architect',
    adviceFn: (user, topic) =>
      `Solid question @${user}! In Week 1 & 2, keep your feedback loops under 48 hours. Focus on the core critical path before adding edge cases. Ping me if you want an architecture tear-down!`,
  },
  {
    name: 'Priya Patel',
    id: '334f12d8-19bd-4075-9322-57938485e608',
    role: 'AI Systems Lead @ NeuroFlow',
    adviceFn: (user, topic) =>
      `Great takeaway @${user}! We encountered an identical hurdle during our Day 8 telemetry sprints. Progressive disclosure and clear telemetry logs will save you days of debugging.`,
  },
  {
    name: 'Kabir Deshmukh',
    id: 'bba0b9ba-3fad-410a-86d9-35358befe8be',
    role: 'Principal Performance Mentor',
    adviceFn: (user, topic) =>
      `Good engineering intuition @${user}. Make sure to benchmark p95 latency under concurrent load before your milestone demo. Don't let un-indexed queries slow down your showcase.`,
  },
  {
    name: 'Tara Sen',
    id: 'd7bdeefb-0186-4c02-ad08-6a2634066f2a',
    role: 'UI/UX Motion Architect @ PrismFlow',
    adviceFn: (user, topic) =>
      `Love the product focus @${user}! Always reduce user cognitive load in the first 60 seconds. A sandbox or interactive demo state works wonders for activation.`,
  },
  {
    name: 'Ananya Iyer',
    id: '7013d160-b149-456e-aeec-b8c506e6b27e',
    role: 'Growth Lead @ SaaSify',
    adviceFn: (user, topic) =>
      `Spot on @${user}! Early retention compounds fast when you solve a single bleeding neck problem. Keep sharing these updates with the cohort!`,
  },
  {
    name: 'Arjun Nair',
    id: '42966cbe-73b2-455e-92ad-c202cddb2b81',
    role: 'Infra Lead @ CloudSync',
    adviceFn: (user, topic) =>
      `High-leverage engineering @${user}. Keep your stateless services isolated and store state in managed Postgres with connection pooling. Reach out if you hit edge limits!`,
  },
];

// Dynamic topics for creating new bot posts on the fly (always dated 1 to 2 weeks before)
export const DYNAMIC_HELP_TEMPLATES = [
  {
    type: 'learnings',
    tag: '',
    tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
    title: '[Week 1] Cold DM vs Community Post: Where are you getting user interview signups?',
    content: (user, project, day) =>
      `Day ${day} update for ${project}! We've drafted our interview script, but finding founders who have 15 minutes is tough. Has anyone tried posting interactive polls or sharing quick teardowns to source user interviews? Would love advice from cohort founders who already booked 5+ calls this week!`,
    metaNotice: '',
  },
  {
    type: 'learnings',
    tag: '',
    tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
    title: '[Week 1] SQLite Edge vs Supabase PostgreSQL for local-first desktop apps?',
    content: (user, project, day) =>
      `Building the offline mode for ${project} on Day ${day}. We want users to be able to work offline and sync changes when reconnected. Are people using electric-sql, PGLite, or raw SQLite with custom sync? What has been the smoothest sync stack for Week 1 builds?`,
    metaNotice: '',
  },
  {
    type: 'proofs',
    tag: '',
    tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
    title: '[Week 2] Beta activation review: Users sign up but do not complete first sprint task',
    content: (user, project, day) =>
      `We crossed 25 signups on Day ${day} for ${project}, but only 6 completed the primary core action. We suspect the empty state looks too overwhelming. How are other Week 2 founders handling the zero-state experience in their web dashboards?`,
    metaNotice: '',
  },
  {
    type: 'collaborations',
    tag: '',
    tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
    title: '[Week 2] Seeking backend collaborator: Fastify & Supabase Auth integration',
    content: (user, project, day) =>
      `On Day ${day} we are finalizing our MVP for ${project}. Frontend is 90% ready, but we need someone with 6-8 hours this week to wire up Supabase row-level security and webhook verification. Escrow payout ready to release upon milestone review!`,
    metaNotice: '',
  },
];

// Register all week bot users into KNOWN_COMMUNITY_PROFILES
for (const u of WEEK_BOT_USERS) {
  KNOWN_COMMUNITY_PROFILES[u.name] = {
    role: u.role,
    avatar: u.avatar,
    avatarBg: u.avatarBg,
    isMentor: false,
    is_bot: true,
    isBot: true,
  };
}

// ── 4. Seeder Function: Populate Bot Accounts & Help Posts ────────────────────
export async function seedCommunityBots() {
  console.log('[CommunityBotService] 🤖 Ensuring Week 1 & Week 2 Bot Accounts and Posts (Dated 1-2 Weeks Before)...');

  // A. Ensure Bot Users exist in Supabase users table & mockStore
  for (const botUser of WEEK_BOT_USERS) {
    const existingMock = mockStore.users.find((u) => u.id === botUser.id || u.email === botUser.email);
    if (!existingMock) {
      mockStore.users.push(botUser);
    }

    if (isSupabaseConfigured) {
      try {
        const payload = {
          id: botUser.id,
          name: botUser.name,
          email: botUser.email,
          avatar: botUser.avatar,
          avatar_bg: botUser.avatar_bg,
          role: botUser.role,
          project_name: botUser.project_name,
          cohort_day: botUser.cohort_day,
          open_bandwidth_hours: botUser.open_bandwidth_hours,
          skills: botUser.skills,
          track: botUser.track,
          is_bot: true,
        };
        const { error } = await supabase.from('users').upsert([payload], { onConflict: 'id' });
        try {
          await supabase.from('bot_users').upsert([{
            user_id: botUser.id,
            name: botUser.name,
            email: botUser.email,
            bot_type: 'community_bot',
            description: botUser.role || 'Week 1 & 2 Early Bot Founder',
          }], { onConflict: 'user_id' });
        } catch (bErr) {
          // Ignore if bot_users table not yet migrated
        }

        if (error) {
          console.warn(`[CommunityBotService] ⚠️ User upsert note for ${botUser.name}:`, error.message);
        }
      } catch (err) {
        console.warn(`[CommunityBotService] Exception upserting user ${botUser.name}:`, err.message);
      }
    }
  }

  // B. Ensure Bot Posts and Comments exist in Supabase community_posts & mockStore
  for (const post of SEED_BOT_POSTS) {
    const existingPostIndex = mockStore.communityPosts.findIndex((p) => p.id === post.id || p.postId === post.postId);
    const formattedPost = {
      id: post.id,
      postId: post.postId,
      type: post.type,
      tag: '',
      tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
      tag_color: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
      title: post.title,
      content: post.content,
      metaNotice: '',
      meta_notice: '',
      likes: post.likes,
      liked_by: [],
      created_at: post.created_at,
      createdAt: post.created_at,
      time: post.time,
      author: {
        name: post.author.name,
        role: post.author.role,
        avatar: post.author.avatar,
        avatarBg: post.author.avatarBg,
      },
      comments: post.comments.map((c) => ({
        id: c.id,
        author: c.author,
        authorName: c.author,
        userId: c.userId,
        authorRole: KNOWN_COMMUNITY_PROFILES[c.author]?.role || 'Cohort Member',
        authorAvatar: KNOWN_COMMUNITY_PROFILES[c.author]?.avatar || c.author.slice(0, 2).toUpperCase(),
        authorAvatarBg: KNOWN_COMMUNITY_PROFILES[c.author]?.avatarBg || 'bg-slate-100 text-slate-800',
        isMentor: Boolean(KNOWN_COMMUNITY_PROFILES[c.author]?.isMentor),
        text: c.text,
        created_at: c.created_at,
        createdAt: c.created_at,
        time: c.time,
      })),
    };

    if (existingPostIndex >= 0) {
      mockStore.communityPosts[existingPostIndex] = formattedPost;
    } else {
      mockStore.communityPosts.push(formattedPost);
    }

    if (isSupabaseConfigured) {
      try {
        const postRecord = {
          id: post.id,
          post_id: post.postId,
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
          created_at: post.created_at,
          is_bot: true,
        };

        const { error: postErr } = await supabase.from('community_posts').upsert([postRecord], { onConflict: 'id' });
        if (postErr) {
          console.warn(`[CommunityBotService] ⚠️ Post upsert note (${post.title.slice(0, 30)}...):`, postErr.message);
        }

        // Insert Comments for this post with past timestamps
        if (Array.isArray(post.comments)) {
          for (const c of post.comments) {
            const commentRecord = {
              id: c.id,
              post_id: post.id,
              post_numeric_id: post.postId,
              author_id: c.userId || null,
              author_name: c.author,
              text: c.text,
              created_at: c.created_at,
              is_bot: true,
            };
            const { error: cErr } = await supabase.from('community_comments').upsert([commentRecord], { onConflict: 'id' });
            if (cErr && !cErr.message.includes('duplicate')) {
              console.warn('[CommunityBotService] Comment upsert warning:', cErr.message);
            }
          }
        }
      } catch (err) {
        console.warn('[CommunityBotService] Exception inserting post to Supabase:', err.message);
      }
    }
  }

  console.log(`[CommunityBotService] ✅ Successfully updated ${WEEK_BOT_USERS.length} bot accounts and ${SEED_BOT_POSTS.length} help posts to 1-2 weeks ago.`);
}

// ── 5. Dynamic Bot Posting Function: Create a post dated 1 to 2 weeks ago ─────
export async function generateDynamicBotPost() {
  const botUser = WEEK_BOT_USERS[Math.floor(Math.random() * WEEK_BOT_USERS.length)];
  const template = DYNAMIC_HELP_TEMPLATES[Math.floor(Math.random() * DYNAMIC_HELP_TEMPLATES.length)];

  // Dates set to 1 to 2 weeks ago (6 to 13 days ago)
  const randomDaysAgo = 6 + Math.floor(Math.random() * 8);
  const randomHoursAgo = Math.floor(Math.random() * 18);
  const pastCreatedAt = daysAgo(randomDaysAgo, randomHoursAgo);
  const friendlyTime = randomDaysAgo >= 14 ? '2w ago' : (randomDaysAgo >= 7 ? '1w ago' : `${randomDaysAgo}d ago`);

  const newPostId = Date.now();
  const title = template.title;
  const content = template.content(botUser.name, botUser.projectName, botUser.cohortDay);

  const postData = {
    title,
    content,
    type: template.type,
    tag: template.tag,
    tagColor: template.tagColor,
    metaNotice: template.metaNotice,
    created_at: pastCreatedAt,
    createdAt: pastCreatedAt,
    time: friendlyTime,
    is_bot: true,
    isBot: true,
    author: {
      id: botUser.id,
      name: botUser.name,
      role: botUser.role,
      avatar: botUser.avatar,
      avatarBg: botUser.avatarBg,
    },
  };

  const createdPost = await db.createCommunityPost(postData);
  console.log(`[CommunityBotService] 🚀 Bot Post Created: "${title}" by ${botUser.name} (${friendlyTime})`);

  // Automatically schedule 1 Mentor comment with timestamp shortly after post
  const commentCreatedAt = daysAgo(randomDaysAgo, Math.max(0, randomHoursAgo - 2));
  scheduleMentorReplyToPost(createdPost.id || newPostId, botUser.name, title, content, commentCreatedAt, friendlyTime);

  return createdPost;
}

// ── 6. Scheduled Mentor Reaction & Advice Reply ──────────────────────────────
export function scheduleMentorReplyToPost(postId, authorName, title, content, customCreatedAt = null, customTime = null) {
  setTimeout(async () => {
    try {
      const mentor = MENTOR_BOTS[Math.floor(Math.random() * MENTOR_BOTS.length)];
      // 1. Toggle like on the post
      await db.toggleCommunityLike(postId, mentor.id);

      // 2. Add an insightful mentor advice comment
      const advice = mentor.adviceFn(authorName, title);
      const mentorComment = {
        author: mentor.name,
        userId: mentor.id,
        text: advice,
        created_at: customCreatedAt || new Date().toISOString(),
        createdAt: customCreatedAt || new Date().toISOString(),
        time: customTime || 'Just now',
        is_bot: true,
        isBot: true,
      };
      await db.addCommunityComment(postId, mentorComment);
      console.log(`[CommunityBotService] 🎓 Mentor ${mentor.name} reviewed & advised ${authorName} on post ${postId}`);
    } catch (e) {
      console.warn('[CommunityBotService] Mentor reply note:', e.message);
    }
  }, 2400);
}

// ── 7. Scheduled Peer Reply to Comments ──────────────────────────────────────
export function schedulePeerReplyToComment(postId, authorName, commentText, customCreatedAt = null, customTime = null) {
  setTimeout(async () => {
    try {
      const peerBot = WEEK_BOT_USERS[Math.floor(Math.random() * WEEK_BOT_USERS.length)];
      if (peerBot.name === authorName) return;

      const peerComment = {
        author: peerBot.name,
        userId: peerBot.id,
        text: `Thanks for sharing this @${authorName}! Adding this directly to our ${peerBot.projectName} sprint notes for Week ${peerBot.cohortDay <= 7 ? 1 : 2}. 🙌`,
        created_at: customCreatedAt || new Date().toISOString(),
        createdAt: customCreatedAt || new Date().toISOString(),
        time: customTime || 'Just now',
        is_bot: true,
        isBot: true,
      };
      await db.addCommunityComment(postId, peerComment);
      console.log(`[CommunityBotService] 💬 Peer ${peerBot.name} chimed in to comment by ${authorName} on post ${postId}`);
    } catch (e) {
      console.warn('[CommunityBotService] Peer reply note:', e.message);
    }
  }, 3200);
}
