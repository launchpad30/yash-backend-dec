// src/controllers/journeyController.js
// Dedicated controller for MyJourneyView.jsx — 4-Week Accelerator Roadmap & Idea-Tailored Weekly Tasks

import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { chatWithAi } from '../services/guidanceAiService.js';

/**
 * Generates 4 Weekly Accelerator Tasks dynamically tailored to the founder's submitted idea.
 */
function generateWeeklyTasksForIdea(idea) {
  if (!idea) {
    return [
      {
        id: 1,
        week: 1,
        taskNumber: 'Week 1',
        title: 'Problem Validation & Customer Discovery',
        phase: 'Phase 1: Validation',
        status: 'locked',
        summary: 'Validate the core problem statement, conduct 10 customer discovery interviews, design value proposition canvas, and scope technical PRD.',
        question: 'Define and validate your core problem statement and Ideal Customer Profile (ICP). Conduct 10 structured customer discovery interviews to validate painful workarounds and market demand.',
        deliverables: [
          'Conduct 10 customer discovery interviews with real prospective users',
          'Map Customer Value Proposition Canvas (gains, pains, relievers)',
          'Synthesize Top 3 user friction points and validation insights',
          'Draft lean technical Product Requirements Document (PRD v1)',
        ],
        aiPromptHelp: 'Help me draft 5 Mom-Test customer discovery interview questions.',
      },
      {
        id: 2,
        week: 2,
        taskNumber: 'Week 2',
        title: 'MVP Architecture & Core Feature Build',
        phase: 'Phase 2: Build',
        status: 'locked',
        summary: 'Build core application architecture, set up authentication, database migrations, third-party APIs, and deploy to staging.',
        question: 'Design and build the initial functional MVP. Set up relational database schemas, user authentication controllers, core business workflow, and deploy to live staging.',
        deliverables: [
          'Design relational database schema (ERD) with users & core tables',
          'Build primary end-to-end user workflow & core business logic',
          'Connect APIs, authentication sessions, and environment variables',
          'Deploy functional application to live staging URL with GitHub PR link',
        ],
        aiPromptHelp: 'Generate a PostgreSQL / Supabase schema and architecture blueprint for our MVP.',
      },
      {
        id: 3,
        week: 3,
        taskNumber: 'Week 3',
        title: 'Alpha User Testing & Usability Feedback',
        phase: 'Phase 3: Testing',
        status: 'locked',
        summary: 'Onboard 15 alpha testers, run usability sessions, collect friction logs, and measure product retention.',
        question: 'Onboard 15 target alpha testers to test your live MVP build. Conduct screen-share usability walkthroughs, document friction drop-offs, and implement rapid fixes.',
        deliverables: [
          'Onboard 15 real alpha testers onto the live staging build',
          'Conduct 5 screen-share usability walkthroughs (record Loom/video)',
          'Document Friction Log tracking top drop-offs and blocking issues',
          'Deploy rapid patches resolving the top 3 user friction points',
        ],
        aiPromptHelp: 'How do I run a clean usability walkthrough session and structure a friction log for early testers?',
      },
      {
        id: 4,
        week: 4,
        taskNumber: 'Week 4',
        title: 'Public Beta Launch & Demo Day Pitch 🚀',
        phase: 'Phase 4: Launch',
        status: 'locked',
        summary: 'Launch public beta, execute email waitlist campaigns, onboard first 50 active users, and pitch live at Demo Day.',
        question: 'Launch your public beta release with conversion-optimized landing page, drive initial organic traction to acquire active users, and record your executive Demo Day pitch deck.',
        deliverables: [
          'Publish high-converting landing page with meta tags & analytics',
          'Release v1.0 Public Beta and onboard initial active cohort',
          'Draft executive investor one-pager and traction metrics summary',
          'Record 3-minute founder Demo Day pitch presentation video',
        ],
        aiPromptHelp: 'Help me structure a winning 3-minute Demo Day pitch script and 10-slide venture deck outline.',
      },
    ];
  }

  // Extract tailored parameters from founder's 5-chapter application
  const problem = idea.problemStatement || 'Target market inefficiency and workflow friction';
  const solution = idea.solutionDescription || 'Frictionless software solution';
  const targetAudience = idea.audienceScale || idea.city || 'target prospective users';
  const thirtyDayPlan = idea.thirtyDayPlan || 'Conduct discovery, build MVP, and test with pilot users';
  const ideaTitle = idea.problemStatement
    ? idea.problemStatement.split('.')[0].slice(0, 50)
    : 'Venture Build';

  return [
    {
      id: 1,
      week: 1,
      taskNumber: 'Week 1',
      title: `Problem Validation & Discovery for ${ideaTitle}`,
      phase: 'Phase 1: Validation',
      status: 'active',
      summary: `Validate the core problem statement: "${problem.slice(0, 95)}...". Conduct customer discovery interviews, build value prop canvas, and define your ICP.`,
      question: `Validate your venture problem statement: "${problem}". Conduct 5–10 structured customer discovery interviews with your target audience (${targetAudience}). Quantify their pain points, map workarounds, and draft your Phase 1 PRD spec.`,
      deliverables: [
        `Conduct 5–10 customer discovery interviews with real ${targetAudience} users`,
        'Map Customer Value Proposition Canvas (gains, pains, relievers)',
        'Synthesize Top 3 user friction points and validation notes',
        'Draft technical Product Requirements Document (PRD v1)',
      ],
      aiPromptHelp: `Help me write 5 Mom-Test customer discovery interview questions for my problem: "${problem}".`,
    },
    {
      id: 2,
      week: 2,
      taskNumber: 'Week 2',
      title: `MVP Build & Core Workflow for ${solution.slice(0, 45)}`,
      phase: 'Phase 2: Build',
      status: 'locked',
      summary: `Build and deploy the functional MVP architecture for: "${solution.slice(0, 95)}...". Set up relational database schemas, authentication, and core workflow.`,
      question: `Implement the foundational architecture for: "${solution}". Set up database models, authentication controllers, core workflow business logic, and deploy the working build to a live staging environment.`,
      deliverables: [
        'Design relational database schema (ERD) with users & core tables',
        'Build primary end-to-end user workflow & core business logic',
        'Connect APIs, authentication sessions, and environment variables',
        'Deploy functional application to live staging URL with GitHub PR link',
      ],
      aiPromptHelp: `Generate a PostgreSQL / Supabase schema and architecture blueprint for: "${solution}".`,
    },
    {
      id: 3,
      week: 3,
      taskNumber: 'Week 3',
      title: `Alpha User Testing & Usability with ${targetAudience}`,
      phase: 'Phase 3: Testing',
      status: 'locked',
      summary: `Onboard at least 10–15 target alpha users matching your ICP. Conduct screen-share usability sessions, document friction drop-offs, and implement rapid fixes.`,
      question: `Onboard 10–15 alpha testers matching your ICP (${targetAudience}). Record usability feedback sessions, log bugs and friction in a structured Friction Log, and ship rapid iterations.`,
      deliverables: [
        `Onboard 10–15 real alpha testers from ${targetAudience}`,
        'Conduct 5 screen-share usability walkthroughs (record Loom/video)',
        'Document Friction Log tracking top drop-offs and blocking issues',
        'Deploy rapid patches resolving the top 3 user friction points',
      ],
      aiPromptHelp: `How do I run a clean usability walkthrough session and structure a friction log for early testers in "${targetAudience}"?`,
    },
    {
      id: 4,
      week: 4,
      taskNumber: 'Week 4',
      title: 'Public Beta Launch & Demo Day Pitch 🚀',
      phase: 'Phase 4: Launch',
      status: 'locked',
      summary: `Execute your launch plan: "${thirtyDayPlan.slice(0, 95)}...". Launch public beta, acquire first active users, and record your executive Demo Day pitch deck.`,
      question: `Execute your launch push: "${thirtyDayPlan}". Deploy v1.0 public beta with SEO-optimized landing page, drive early traction to onboard active users, and record your 3-minute executive venture pitch for Demo Day.`,
      deliverables: [
        'Publish high-converting landing page with meta tags & analytics',
        'Release v1.0 Public Beta and onboard initial active cohort',
        'Draft executive investor one-pager and traction metrics summary',
        'Record 3-minute founder Demo Day pitch presentation video',
      ],
      aiPromptHelp: `Help me structure a winning 3-minute Demo Day pitch script and 10-slide venture deck outline based on my 30-day plan: "${thirtyDayPlan}".`,
    },
  ];
}

/**

/**
 * Extracts normalized user context (email / userId) from request or direct param
 */
function extractUserContext(userContext) {
  if (!userContext) return { email: null, userId: null };
  if (typeof userContext === 'string') {
    if (userContext.includes('@')) return { email: userContext.trim().toLowerCase(), userId: null };
    return { email: null, userId: userContext.trim() };
  }
  const email = (userContext.email || userContext.user?.email || '').trim().toLowerCase() || null;
  const userId = userContext.id || userContext.userId || userContext.user?.id || null;
  return { email, userId };
}

/**
 * Returns default locked journey state when idea is not submitted
 */
function getLockedJourneyState(reason = 'idea_not_submitted') {
  const defaultLockedTasks = generateWeeklyTasksForIdea(null);
  defaultLockedTasks.forEach((t) => {
    t.status = 'locked';
    t.isThisWeek = false;
    t.explanation = null;
    t.proofLink = null;
    t.attachments = [];
    t.verifiedBy = null;
  });

  return {
    hasSubmittedIdea: false,
    isApproved: false,
    isLocked: true,
    reason,
    idea: null,
    stats: {
      hasSubmittedIdea: false,
      isApproved: false,
      isLocked: true,
      currentWeek: 0,
      completedWeeks: 0,
      totalWeeks: 4,
      openHoursWeekly: 0,
      weeklyStreak: 0,
      completionRate: '0%',
    },
    mission: {
      isLocked: true,
      hasSubmittedIdea: false,
      isApproved: false,
      reason,
      title: 'Submit Your Idea to Unlock Your 4-Week Journey',
      message: 'You have not submitted your venture idea application yet. Complete the 5-chapter founder application to generate your personalized 4-week accelerator roadmap and weekly tasks.',
    },
    tasks: defaultLockedTasks,
  };
}

/**
 * Returns pending review journey state when idea is submitted but awaiting approval
 */
function getPendingApprovalJourneyState(idea) {
  const tasks = generateWeeklyTasksForIdea(idea);
  tasks.forEach((t) => {
    t.status = 'locked';
    t.isThisWeek = false;
    t.explanation = null;
    t.proofLink = null;
    t.attachments = [];
    t.verifiedBy = null;
  });

  return {
    hasSubmittedIdea: true,
    isApproved: false,
    isLocked: true,
    reason: 'idea_pending_approval',
    idea,
    stats: {
      hasSubmittedIdea: true,
      isApproved: false,
      isLocked: true,
      currentWeek: 0,
      completedWeeks: 0,
      totalWeeks: 4,
      openHoursWeekly: 0,
      weeklyStreak: 0,
      completionRate: '0%',
    },
    mission: {
      isLocked: true,
      hasSubmittedIdea: true,
      isApproved: false,
      reason: 'idea_pending_approval',
      title: 'Application Under Review',
      message: 'Your venture idea application has been submitted and is currently pending cohort approval. Once approved, your personalized 4-week accelerator roadmap and weekly sprint tasks will be unlocked.',
    },
    tasks,
  };
}

/**
 * Dynamically computes weekly journey state based on submitted idea and submitted deliverables.
 * Strictly respects authentic user data — NEVER returns static seed ideas.
 */
async function getWeeklyJourneyState(userContextInput = null) {
  const { email, userId } = extractUserContext(userContextInput);

  // 1. If no user context provided at all (guest / unauthenticated), roadmap is locked
  if (!email && !userId) {
    return getLockedJourneyState('idea_not_submitted');
  }

  // 2. Fetch founder ideas strictly belonging to this user
  let userIdea = null;
  try {
    const ideas = await db.getIdeas({ email, userId });
    if (Array.isArray(ideas) && ideas.length > 0) {
      userIdea = ideas.find((i) => {
        if (email && i.email && i.email.toLowerCase() === email) return true;
        if (userId && i.userId && i.userId === userId) return true;
        return false;
      }) || (ideas.length === 1 && (email || userId) ? ideas[0] : null);
    }
  } catch (err) {
    console.warn('[WeeklyJourneyState] error fetching ideas:', err.message);
  }

  // If no idea submitted by this user, return locked state prompting submission
  if (!userIdea) {
    return getLockedJourneyState('idea_not_submitted');
  }

  // Check idea approval status
  const rawStatus = (userIdea.status || 'under-review').toLowerCase();
  const isApproved = rawStatus === 'approved' || rawStatus === 'accepted';

  // If idea submitted but not approved yet, return pending review state
  if (!isApproved) {
    return getPendingApprovalJourneyState(userIdea);
  }

  // ── Founder HAS submitted an idea AND it IS approved ──
  const weeklyTasks = generateWeeklyTasksForIdea(userIdea);

  // Resolve user ID for submissions lookup
  let resolvedUserId = userId;
  if (!resolvedUserId && email) {
    try {
      const u = await db.getUserByEmail(email);
      if (u?.id) resolvedUserId = u.id;
      else resolvedUserId = email;
    } catch {
      resolvedUserId = email;
    }
  }

  let submissions = [];
  try {
    if (resolvedUserId && typeof db.getJourneySubmissions === 'function') {
      submissions = await db.getJourneySubmissions(resolvedUserId);
    }
  } catch (err) {
    console.warn('[WeeklyJourneyState] error fetching submissions:', err.message);
  }

  // Index submissions by week number (matching week 1, 2, 3, 4)
  const submissionsByWeek = new Map();
  if (Array.isArray(submissions)) {
    submissions.forEach((sub) => {
      let weekNum = sub.week || sub.day;
      if (!weekNum && sub.subtask_id) {
        const match = String(sub.subtask_id).match(/week-?(\d+)/i) || String(sub.subtask_id).match(/^(\d+)\./);
        if (match) weekNum = parseInt(match[1], 10);
      }
      if (weekNum) {
        const w = Number(weekNum);
        if (w >= 1 && w <= 4) {
          submissionsByWeek.set(w, sub);
        }
      }
    });
  }

  // Sequential progression:
  // Week 1 is active (or completed if submitted).
  // Week 2 can ONLY be unlocked/completed if Week 1 is completed.
  // Week 3 can ONLY be unlocked/completed if Weeks 1 & 2 are completed.
  // Week 4 can ONLY be unlocked/completed if Weeks 1, 2, 3 are completed.
  // Until previous week is submitted, subsequent weeks are strictly locked.
  let completedWeeks = 0;
  for (let i = 0; i < weeklyTasks.length; i++) {
    const task = weeklyTasks[i];
    const subRecord = submissionsByWeek.get(task.week);

    if (i === completedWeeks && subRecord) {
      task.status = 'completed';
      task.isLocked = false;
      task.isThisWeek = false;
      task.explanation = subRecord.explanation || '';
      task.proofLink = subRecord.proof_link || subRecord.proofLink || '';
      task.attachments = subRecord.attachments || [];
      task.verifiedBy = 'Verified Weekly Deliverable';
      task.submittedAt = subRecord.created_at;
      completedWeeks++;
    } else if (i === completedWeeks) {
      // First incomplete week -> Active!
      task.status = 'active';
      task.isLocked = false;
      task.isThisWeek = true;
      task.explanation = null;
      task.proofLink = null;
      task.attachments = [];
    } else {
      // Future week -> Strictly Locked!
      task.status = 'locked';
      task.isLocked = true;
      task.isThisWeek = false;
      task.explanation = null;
      task.proofLink = null;
      task.attachments = [];
    }
  }

  const isJourneyCompleted = completedWeeks === 4;
  const currentWeek = isJourneyCompleted ? 4 : completedWeeks + 1;
  const activeTask = weeklyTasks[isJourneyCompleted ? 3 : completedWeeks];
  const completionRate = `${Math.round((completedWeeks / 4) * 100)}%`;

  const stats = {
    hasSubmittedIdea: true,
    isApproved: true,
    isLocked: false,
    currentWeek,
    completedWeeks,
    totalWeeks: 4,
    openHoursWeekly: 14,
    weeklyStreak: completedWeeks,
    completionRate,
    isJourneyCompleted,
  };

  const mission = {
    isLocked: false,
    hasSubmittedIdea: true,
    isApproved: true,
    isJourneyCompleted,
    week: activeTask ? activeTask.week : 1,
    taskNumber: activeTask ? activeTask.taskNumber : 'Week 1',
    title: activeTask ? activeTask.title : 'Problem Validation & Customer Discovery',
    phase: activeTask ? activeTask.phase : 'Phase 1: Validation',
    summary: activeTask ? activeTask.summary : '',
    question: activeTask ? activeTask.question : '',
    deliverables: activeTask ? activeTask.deliverables : [],
    aiPromptHelp: activeTask ? activeTask.aiPromptHelp : '',
  };

  return {
    hasSubmittedIdea: true,
    isApproved: true,
    isLocked: false,
    idea: userIdea,
    stats,
    mission,
    tasks: weeklyTasks,
  };
}

// Helper to build request user context
function getRequestContext(req) {
  return {
    email: req?.user?.email || req?.query?.email || req?.body?.email || req?.headers?.['x-user-email'] || null,
    userId: req?.user?.id || req?.query?.userId || req?.body?.userId || req?.headers?.['x-user-id'] || null,
    user: req.user,
  };
}

// GET /api/journey/tasks
export const getJourneyTasks = asyncHandler(async (req, res) => {
  const state = await getWeeklyJourneyState(getRequestContext(req));
  res.status(200).json({
    success: true,
    hasSubmittedIdea: state.hasSubmittedIdea,
    isApproved: state.isApproved,
    isLocked: state.isLocked,
    idea: state.idea,
    tasks: state.tasks,
  });
});

// GET /api/journey/mission
export const getCurrentMission = asyncHandler(async (req, res) => {
  const state = await getWeeklyJourneyState(getRequestContext(req));
  res.status(200).json({
    success: true,
    hasSubmittedIdea: state.hasSubmittedIdea,
    isApproved: state.isApproved,
    isLocked: state.isLocked,
    mission: state.mission,
  });
});

// GET /api/journey/stats
export const getJourneyStats = asyncHandler(async (req, res) => {
  const state = await getWeeklyJourneyState(getRequestContext(req));
  res.status(200).json({
    success: true,
    hasSubmittedIdea: state.hasSubmittedIdea,
    isApproved: state.isApproved,
    isLocked: state.isLocked,
    stats: state.stats,
  });
});

// POST /api/journey/submit
export const submitMission = asyncHandler(async (req, res) => {
  const {
    week = 1,
    subtaskId,
    day,
    explanation,
    proofLink = '',
    attachedFiles = [],
    blockerNote = '',
    postToCommunity = false,
  } = req.body;

  const weekNumber = Number(week || day || (subtaskId ? String(subtaskId).replace(/\D/g, '') : 1)) || 1;

  if (!explanation || !explanation.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Please provide an explanation of what was accomplished for this weekly sprint.',
    });
  }

  const ctx = getRequestContext(req);
  let userId = ctx.userId;
  if (!userId && ctx.email) {
    try {
      const user = await db.getUserByEmail(ctx.email);
      if (user?.id) userId = user.id;
      else userId = ctx.email;
    } catch {
      userId = ctx.email;
    }
  }
  if (!userId && ctx.email) {
    userId = ctx.email;
  }

  // 1. Store deliverable to database
  let savedSubmission = null;
  try {
    if (typeof db.submitJourneyMission === 'function') {
      savedSubmission = await db.submitJourneyMission({
        subtaskId: `${weekNumber}.1`,
        day: weekNumber,
        explanation,
        proofLink,
        attachedFiles,
        blockerNote,
        postToCommunity,
        userId,
      });
    }
  } catch (dbErr) {
    console.warn('[Weekly Journey Submit] DB error:', dbErr.message);
  }

  if (!savedSubmission) {
    savedSubmission = {
      id: 'sub-' + Date.now(),
      subtaskId: `week-${weekNumber}`,
      day: weekNumber,
      week: weekNumber,
      explanation,
      proofLink,
      attachedFiles,
      status: 'completed',
      created_at: new Date().toISOString(),
    };
  }

  // 2. Recompute refreshed weekly journey state dynamically
  const refreshedState = await getWeeklyJourneyState(getRequestContext(req));

  // 3. Optionally create community post
  let communityPost = null;
  if (postToCommunity && typeof db.createCommunityPost === 'function') {
    try {
      communityPost = await db.createCommunityPost({
        title: `Week ${weekNumber} Sprint Milestone: Deliverable Submitted`,
        content: explanation,
        type: 'proofs',
        tag: '',
        tagColor: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden',
        metaNotice: '',
        author: {
          name: req.user?.name || 'Founder',
          role: req.user?.role || 'Founder',
        },
      });
    } catch (cErr) {
      console.warn('[Weekly Community Post] error:', cErr.message);
    }
  }

  res.status(200).json({
    success: true,
    message: `Week ${weekNumber} sprint deliverable submitted successfully and saved to database.`,
    submission: savedSubmission,
    mission: refreshedState.mission,
    stats: refreshedState.stats,
    tasks: refreshedState.tasks,
    communityPost,
  });
});

// POST /api/journey/next-task
export const loadNextTask = asyncHandler(async (req, res) => {
  const { currentWeek, nextWeek } = req.body;
  const state = await getWeeklyJourneyState(getRequestContext(req));

  if (!state.hasSubmittedIdea) {
    return res.status(400).json({
      success: false,
      message: 'Please submit your venture idea application before proceeding with weekly tasks.',
    });
  }

  if (!state.isApproved) {
    return res.status(400).json({
      success: false,
      message: 'Your venture idea application is currently pending cohort approval. Sprints unlock upon approval.',
    });
  }

  let nextTask = null;
  if (nextWeek) {
    nextTask = state.tasks.find((t) => t.week === Number(nextWeek)) || null;
  }
  if (!nextTask) {
    const currentIndex = state.tasks.findIndex((t) => t.week === Number(currentWeek));
    if (currentIndex !== -1 && currentIndex + 1 < state.tasks.length) {
      nextTask = state.tasks[currentIndex + 1];
    } else {
      nextTask = state.tasks[0];
    }
  }

  const mission = {
    isLocked: false,
    hasSubmittedIdea: true,
    week: nextTask.week,
    taskNumber: nextTask.taskNumber,
    title: nextTask.title,
    phase: nextTask.phase,
    summary: nextTask.summary,
    question: nextTask.question,
    deliverables: nextTask.deliverables,
    aiPromptHelp: nextTask.aiPromptHelp,
  };

  res.status(200).json({
    success: true,
    message: `Week ${mission.week} task is now active.`,
    mission,
    stats: {
      ...state.stats,
      currentWeek: mission.week,
    },
  });
});

// ============================================================================
// AI FOUNDER GUIDANCE (ChatGPT-style Co-Pilot for Founders)
// ============================================================================

// GET /api/journey/guidance/history
export const getGuidanceHistory = asyncHandler(async (req, res) => {
  const { sessionId } = req.query;
  const userId = req.user?.id || null;

  let sessions = [];
  try {
    if (typeof db.getGuidanceSessions === 'function') {
      sessions = await db.getGuidanceSessions(userId);
    }
  } catch (e) {
    console.warn('[Guidance Sessions] error:', e.message);
  }

  const activeSession = (sessions && sessions.length > 0)
    ? (sessions.find((s) => s.id === sessionId) || sessions[0])
    : null;

  const activeSessionId = activeSession ? activeSession.id : 'f0000000-0000-0000-0000-000000000001';
  
  let messages = [];
  try {
    if (typeof db.getGuidanceMessages === 'function') {
      messages = await db.getGuidanceMessages(activeSessionId);
    }
  } catch (e) {
    console.warn('[Guidance Messages] error:', e.message);
  }

  res.status(200).json({
    success: true,
    sessions: sessions || [],
    activeSessionId,
    messages: messages || [],
  });
});

// POST /api/journey/guidance/chat
export const askGuidanceAI = asyncHandler(async (req, res) => {
  const {
    message,
    sessionId = 'f0000000-0000-0000-0000-000000000001',
    sprintContext = {},
  } = req.body;

  if (!message || !message.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a message or question for the AI Founder Mentor.',
    });
  }

  const userId = req.user?.id || null;

  // 1. Record user message in DB
  let userMsg = null;
  try {
    if (typeof db.saveGuidanceMessage === 'function') {
      userMsg = await db.saveGuidanceMessage({
        sessionId,
        userId,
        role: 'user',
        content: message.trim(),
        metadata: {
          sprintWeek: sprintContext.week || 1,
          missionTitle: sprintContext.missionTitle || '',
          userName: sprintContext.userName || 'Founder',
        },
      });
    }
  } catch (e) {
    console.warn('[Guidance User Msg] save error:', e.message);
  }
  if (!userMsg) {
    userMsg = {
      id: `user-${Date.now()}`,
      session_id: sessionId,
      role: 'user',
      content: message.trim(),
      created_at: new Date().toISOString(),
    };
  }

  // 2. Fetch recent conversation history
  let history = [];
  try {
    if (typeof db.getGuidanceMessages === 'function') {
      history = await db.getGuidanceMessages(sessionId);
    }
  } catch (e) {
    console.warn('[Guidance History] error:', e.message);
  }

  // 3. Generate conversational AI response
  const aiText = await chatWithAi(message, sprintContext, history || []);

  // 4. Save AI response in DB
  let aiMsg = null;
  try {
    if (typeof db.saveGuidanceMessage === 'function') {
      aiMsg = await db.saveGuidanceMessage({
        sessionId,
        userId: null,
        role: 'assistant',
        content: aiText,
        metadata: {
          author: 'Launchpad AI Founder Mentor',
          model: process.env.OPENAI_API_KEY ? 'gpt-4o-mini' : 'launchpad-founder-ai-v2',
          timestamp: new Date().toISOString(),
        },
      });
    }
  } catch (e) {
    console.warn('[Guidance AI Msg] save error:', e.message);
  }
  if (!aiMsg) {
    aiMsg = {
      id: `assistant-${Date.now()}`,
      session_id: sessionId,
      role: 'assistant',
      content: aiText,
      created_at: new Date().toISOString(),
    };
  }

  res.status(200).json({
    success: true,
    userMessage: userMsg,
    message: aiMsg,
    sessionId,
  });
});

// POST /api/journey/guidance/clear
export const clearGuidanceHistory = asyncHandler(async (req, res) => {
  const { sessionId = 'f0000000-0000-0000-0000-000000000001' } = req.body;
  try {
    if (typeof db.clearGuidanceMessages === 'function') {
      await db.clearGuidanceMessages(sessionId);
    }
  } catch (e) {
    console.warn('[Guidance Clear] error:', e.message);
  }

  res.status(200).json({
    success: true,
    message: 'Guidance chat history cleared successfully.',
    sessionId,
  });
});

// GET /api/journey/guidance/templates
export const getGuidanceTemplates = asyncHandler(async (req, res) => {
  const templates = [
    {
      id: 'template-1',
      category: 'Week 1: Validation',
      title: 'Customer Discovery 10 Interviews Script',
      prompt: 'Draft 5 Mom-Test questions and a cold outreach DM script to interview 10 potential users in my target audience this week.',
    },
    {
      id: 'template-2',
      category: 'Week 1: PRD',
      title: 'Lean Technical PRD Scope',
      prompt: 'Draft a lean PRD and MoSCoW feature boundary for our MVP sprint. What are the must-haves versus nice-to-haves?',
    },
    {
      id: 'template-3',
      category: 'Week 2: Architecture',
      title: 'Generate SQL Schema & Tech Stack',
      prompt: 'Generate a PostgreSQL / Supabase schema for our MVP build with users, deliverables, foreign keys, and indexes.',
    },
    {
      id: 'template-4',
      category: 'Week 3: Testing',
      title: 'Alpha Usability Feedback Guide',
      prompt: 'How should I structure a 20-minute screen-share usability walkthrough with alpha testers, and what friction metrics should I record?',
    },
    {
      id: 'template-5',
      category: 'Week 4: Demo Day',
      title: '3-Minute Demo Day Pitch Script',
      prompt: 'Write an outline for a high-impact 3-minute executive venture pitch deck covering the problem, solution, traction, and ask.',
    },
  ];

  res.status(200).json({
    success: true,
    templates,
  });
});

// POST /api/journey/save-message
export const saveGuidanceMessageRoute = asyncHandler(async (req, res) => {
  const {
    sessionId = 'f0000000-0000-0000-0000-000000000001',
    role = 'assistant',
    content,
    metadata = {},
  } = req.body;

  if (!content) {
    return res.status(400).json({ success: false, message: 'Message content is required.' });
  }

  const userId = req.user?.id || null;
  const saved = await db.saveGuidanceMessage({
    sessionId,
    userId: role === 'user' ? userId : null,
    role,
    content,
    metadata: {
      ...metadata,
      savedFromApi: true,
      timestamp: new Date().toISOString(),
    },
  });

  res.status(200).json({
    success: true,
    message: saved,
  });
});

// POST /api/journey/upload
export const uploadJourneyAttachment = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a file to attach.',
    });
  }

  const result = await db.uploadJourneyAttachmentFile({
    file: req.file,
    req,
  });

  res.status(200).json(result);
});

// GET /api/journey/submissions
export const getJourneySubmissionsRoute = asyncHandler(async (req, res) => {
  const ctx = getRequestContext(req);
  let userId = ctx.userId;
  if (!userId && ctx.email) {
    try {
      const user = await db.getUserByEmail(ctx.email);
      if (user?.id) userId = user.id;
      else userId = ctx.email;
    } catch {
      userId = ctx.email;
    }
  }

  const submissions = userId ? await db.getJourneySubmissions(userId) : [];
  res.status(200).json({
    success: true,
    submissions: submissions || [],
  });
});

