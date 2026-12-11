import fs from 'fs';
import path from 'path';
import { db, supabase, isSupabaseConfigured } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  generateDynamicBotPost,
  seedCommunityBots,
} from '../services/communityBotService.js';
import {
  generateDailyActivity,
  getDailyActivityStatus,
} from '../services/dailyActivityService.js';
import {
  resolveOrgContext,
  isOrgAdminRole,
  normalizePostStatus,
  toDbPostStatus,
  isOriginalPoster,
} from '../services/orgRbacService.js';

function filterCommunityPosts(posts, req, currentUserId) {
  const { authorName, orgId, postedAs, status, includeDrafts } = req.query;
  const allowDrafts = String(includeDrafts || '').toLowerCase() === 'true';

  return posts.filter((p) => {
    const pStatus = normalizePostStatus(p.status);
    const pPostedAs = String(p.postedAs || p.posted_as || 'personal').toLowerCase();
    const pOrgId = p.orgId || p.org_id || null;

    if (orgId && String(pOrgId || '') !== String(orgId)) return false;
    if (postedAs && pPostedAs !== String(postedAs).toLowerCase()) return false;
    if (status && pStatus !== normalizePostStatus(status)) return false;

    if (authorName) {
      const q = authorName.toLowerCase().trim();
      if ((p.author?.name || p.authorName || '').toLowerCase().trim() !== q) return false;
    }

    if (pStatus !== 'published') {
      if (!allowDrafts) return false;
      const callerIsAuthor = req.user ? isOriginalPoster(p, req.user) : (currentUserId && String(p.authorId) === String(currentUserId));
      const callerSameOrg = Boolean(orgId && pOrgId && String(orgId) === String(pOrgId) && req.user);
      if (!callerIsAuthor && !callerSameOrg) return false;
    }

    return true;
  });
}

// GET /api/community
export const getCommunityPosts = asyncHandler(async (req, res) => {
  const {
    type,
    search,
    userId,
    page,
    limit,
    sortBy,
    userName,
    userTrack,
    userRole,
    authorName,
    stage,
    skills,
    topicPreferences,
    sessionBoosts,
  } = req.query;

  const currentUserId = req.user?.id || req.user?.email || userId || null;
  const resolvedName = userName || req.user?.name || null;
  const resolvedTrack = userTrack || req.user?.track || null;
  const resolvedRole = userRole || req.user?.role || null;
  const parsedPage = page !== undefined ? Math.max(1, parseInt(page, 10) || 1) : null;
  const parsedLimit = limit !== undefined ? Math.max(1, parseInt(limit, 10) || 15) : (parsedPage ? 15 : null);

  // Parse viewer skills
  let resolvedSkills = [];
  if (skills) {
    resolvedSkills = Array.isArray(skills) ? skills : String(skills).split(',').map((s) => s.trim());
  } else if (Array.isArray(req.user?.skills) && req.user.skills.length > 0) {
    resolvedSkills = req.user.skills;
  }

  // Parse viewer topic preferences (from query parameter or user record)
  let resolvedTopicPrefs = {};
  if (topicPreferences) {
    try {
      resolvedTopicPrefs = typeof topicPreferences === 'string' ? JSON.parse(topicPreferences) : topicPreferences;
    } catch {}
  }
  if (!resolvedTopicPrefs || Object.keys(resolvedTopicPrefs).length === 0) {
    if (req.user?.topic_preferences || req.user?.topicPreferences) {
      resolvedTopicPrefs = req.user.topic_preferences || req.user.topicPreferences;
    }
  }

  // Parse session intent boosts (from active frontend interactions)
  let resolvedSessionBoosts = {};
  if (sessionBoosts) {
    try {
      resolvedSessionBoosts = typeof sessionBoosts === 'string' ? JSON.parse(sessionBoosts) : sessionBoosts;
    } catch {}
  }

  // Build structured user context pipeline
  const userContext = {
    id: currentUserId,
    name: resolvedName,
    stage: req.user?.stage ? parseInt(req.user.stage, 10) : (stage ? parseInt(stage, 10) : (req.user?.cohortDay <= 7 ? 1 : req.user?.cohortDay <= 14 ? 2 : req.user?.cohortDay <= 21 ? 3 : 2)),
    track: resolvedTrack || 'General',
    role: resolvedRole || 'Founder',
    skills: resolvedSkills,
    topic_preferences: resolvedTopicPrefs,
  };

  let result = await db.getCommunityPosts({
    type,
    search,
    userId: currentUserId,
    sortBy: sortBy || 'algorithm',
    userName: resolvedName,
    userTrack: resolvedTrack,
    userRole: resolvedRole,
    userContext,
    sessionBoosts: resolvedSessionBoosts,
    page: parsedPage,
    limit: parsedLimit,
  });

  if (Array.isArray(result)) {
    const posts = filterCommunityPosts(result, req, currentUserId);
    const total = posts.length;
    if (parsedPage && parsedLimit) {
      const startIndex = (parsedPage - 1) * parsedLimit;
      const paginatedPosts = posts.slice(startIndex, startIndex + parsedLimit);
      const hasMore = startIndex + parsedLimit < total;
      return res.status(200).json({
        success: true,
        page: parsedPage,
        limit: parsedLimit,
        total,
        hasMore,
        sortBy: sortBy || 'algorithm',
        userContextSummary: {
          id: userContext.id,
          stage: userContext.stage,
          track: userContext.track,
          role: userContext.role,
        },
        posts: paginatedPosts,
      });
    }
    return res.status(200).json({
      success: true,
      total,
      hasMore: false,
      sortBy: sortBy || 'algorithm',
      userContextSummary: {
        id: userContext.id,
        stage: userContext.stage,
        track: userContext.track,
        role: userContext.role,
      },
      posts,
    });
  }

  if (Array.isArray(result.posts)) {
    result.posts = filterCommunityPosts(result.posts, req, currentUserId);
    result.total = result.posts.length;
  }
  res.status(200).json({
    success: true,
    page: result.page,
    limit: result.limit,
    total: result.total,
    hasMore: result.hasMore,
    sortBy: sortBy || 'algorithm',
    userContextSummary: {
      id: userContext.id,
      stage: userContext.stage,
      track: userContext.track,
      role: userContext.role,
    },
    posts: result.posts,
  });
});

// GET /api/community/me — Return authenticated user's own DRAFT, PENDING_APPROVAL, PUBLISHED, and REJECTED posts
export const getMyCommunityPosts = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const { status, orgId, postedAs } = req.query;
  const all = await db.getCommunityPosts({
    userId: user.id || user.email,
    sortBy: 'recent',
    includeDrafts: true,
  });

  const rawList = Array.isArray(all) ? all : (Array.isArray(all?.posts) ? all.posts : []);
  const mine = rawList.filter((p) => {
    const isPoster = isOriginalPoster(p, user);
    const sameOrgRequested = Boolean(orgId && p.orgId && String(p.orgId) === String(orgId));
    if (!isPoster && !sameOrgRequested) return false;

    if (status && status !== 'all') {
      if (normalizePostStatus(p.status) !== normalizePostStatus(status)) return false;
    }
    if (postedAs && postedAs !== 'all') {
      if (String(p.postedAs || 'personal').toLowerCase() !== String(postedAs).toLowerCase()) return false;
    }
    return true;
  });

  return res.status(200).json({
    success: true,
    total: mine.length,
    posts: mine,
  });
});

// POST /api/community/upload
export const uploadMedia = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No media file provided' });
  }
  const result = await db.uploadCommunityMediaFile(req.file);
  res.status(200).json({
    success: true,
    message: 'Media uploaded successfully to Supabase Storage',
    ...result,
  });
});

// POST /api/community
export const createCommunityPost = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'Please sign in to create a community post.' });
  }

  const {
    title,
    content,
    type,
    tag,
    category,
    tags,
    tagColor,
    metaNotice,
    mediaUrl,
    mediaType,
    mediaName,
    postedAs: rawPostedAs,
    orgId: rawOrgId,
    orgName: rawOrgName,
    orgRole: rawOrgRole,
    status: rawStatus,
  } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ success: false, message: 'Headline is mandatory for community posts.' });
  }
  if (!content || !content.trim()) {
    return res.status(400).json({ success: false, message: 'Post content is mandatory.' });
  }

  const postedAs = String(rawPostedAs || 'personal').trim().toLowerCase() === 'org' ? 'org' : 'personal';
  const requestedStatus = normalizePostStatus(rawStatus || 'published');

  let resolvedOrgId = null;
  let resolvedOrgName = '';
  let resolvedStatus = requestedStatus === 'draft' ? 'draft' : 'published';
  let approvedBy = null;
  let approvedAt = null;

  if (postedAs === 'org') {
    const orgCtx = await resolveOrgContext({
      user,
      orgId: rawOrgId,
      orgName: rawOrgName,
      payload: { orgRole: rawOrgRole },
    });

    if (!orgCtx.orgId && !orgCtx.orgName) {
      return res.status(400).json({
        success: false,
        message: 'Organization ID or name is required when posting on behalf of an organization.',
      });
    }

    resolvedOrgId = orgCtx.orgId;
    resolvedOrgName = orgCtx.orgName;
    const effectiveRole = orgCtx.orgRole || 'Member';
    const isAdmin = isOrgAdminRole(effectiveRole);

    if (isAdmin) {
      resolvedStatus = requestedStatus === 'draft' ? 'draft' : 'published';
      if (resolvedStatus === 'published') {
        approvedBy = user.id || user.email || null;
        approvedAt = new Date().toISOString();
      }
    } else {
      // Members cannot directly publish Org posts; always saved as pending_approval
      resolvedStatus = 'pending_approval';
    }
  }

  const authorName = user.name || (user.email ? user.email.split('@')[0] : 'Cohort Founder');
  const authorRole = postedAs === 'org' && resolvedOrgName
    ? `${resolvedOrgName} · ${authorName}`
    : (user.role || (user.projectName ? `Founder @ ${user.projectName}` : 'Cohort Builder'));
  const authorAvatar = user.avatar || (authorName ? authorName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) : 'CF');
  const authorAvatarBg = user.avatarBg || 'bg-primary/15 text-primary border border-primary/30';
  const authorId = user.id || user.sub || null;

  // Selected category / domain topic (e.g. 'SaaS', 'E-commerce', 'AI', 'Growth', 'Fintech', etc.)
  const rawCategory = category || tag || (Array.isArray(tags) && tags[0]) || '';
  const postCategory = typeof rawCategory === 'string' ? rawCategory.trim() : '';
  const resolvedTag = postCategory || 'General';
  const resolvedTags = Array.isArray(tags) && tags.length > 0 ? tags : [resolvedTag];

  const newPost = await db.createCommunityPost({
    title: title.trim(),
    content,
    type: (type || 'learnings').toLowerCase(),
    tag: resolvedTag,
    tags: resolvedTags,
    category: resolvedTag,
    tagColor: tagColor || 'text-primary bg-primary/10 border-primary/20',
    metaNotice: metaNotice || '',
    mediaUrl: mediaUrl || null,
    mediaType: mediaType || null,
    mediaName: mediaName || null,
    postedAs,
    posted_as: postedAs.toUpperCase(),
    orgId: resolvedOrgId,
    org_id: resolvedOrgId,
    orgName: resolvedOrgName,
    org_name: resolvedOrgName,
    status: toDbPostStatus(resolvedStatus),
    approvedBy,
    approved_by: approvedBy,
    approvedAt,
    approved_at: approvedAt,
    authorId,
    authorEmail: user.email || null,
    author: {
      id: authorId,
      email: user.email || null,
      name: authorName,
      role: authorRole,
      avatar: authorAvatar,
      avatarBg: authorAvatarBg,
      isVerified: postedAs === 'org' && resolvedStatus === 'published',
    },
  });

  const isLiveSupabase = Boolean(
    newPost.uuid &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(newPost.uuid))
  );

  res.status(201).json({
    success: true,
    message:
      resolvedStatus === 'pending_approval'
        ? 'Org post submitted for Owner / Co-Founder approval'
        : isLiveSupabase
          ? 'Post published successfully to Supabase'
          : 'Post published (offline/mock store fallback)',
    post: newPost,
    dbError: newPost.dbError || null,
  });
});

// PATCH /api/community/:id
export const updateCommunityPost = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const existing = await db.getCommunityPostById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Community post not found' });
  }

  const orgCtx = existing.orgId
    ? await resolveOrgContext({
        user,
        orgId: existing.orgId,
        orgName: existing.orgName,
        payload: { orgRole: req.body?.orgRole },
      })
    : { isAdmin: false };

  const canEdit = isOriginalPoster(existing, user) || (existing.postedAs === 'org' && orgCtx.isAdmin);
  if (!canEdit) {
    return res.status(403).json({ success: false, message: 'Forbidden: you do not have permission to edit this post' });
  }

  const updates = {};
  if (typeof req.body?.title === 'string' && req.body.title.trim()) updates.title = req.body.title.trim();
  if (typeof req.body?.content === 'string' && req.body.content.trim()) updates.content = req.body.content.trim();
  if (typeof req.body?.type === 'string' && req.body.type.trim()) updates.type = req.body.type.trim().toLowerCase();
  if (typeof req.body?.category === 'string' && req.body.category.trim()) {
    updates.category = req.body.category.trim();
    updates.tag = req.body.category.trim();
    updates.tags = [req.body.category.trim()];
  }
  if (req.body?.status) {
    const targetStatus = normalizePostStatus(req.body.status);
    if (existing.postedAs === 'org' && targetStatus === 'published' && !orgCtx.isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only Org Owners or Co-Founders can publish pending org posts.',
      });
    }
    updates.status = toDbPostStatus(targetStatus);
    if (targetStatus === 'published') {
      updates.approved_by = user.id || user.email || null;
      updates.approved_at = new Date().toISOString();
    }
  }

  const updated = await db.updateCommunityPost(req.params.id, updates);
  return res.status(200).json({ success: true, post: updated });
});

// PATCH /api/community/:id/approve
export const approveOrgPost = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const existing = await db.getCommunityPostById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Community post not found' });
  }

  const orgCtx = await resolveOrgContext({
    user,
    orgId: existing.orgId || req.body?.orgId,
    orgName: existing.orgName || req.body?.orgName,
    payload: { orgRole: req.body?.orgRole },
  });

  if (!orgCtx.isAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: only Organization Owners or Co-Founders can approve organization posts.',
    });
  }

  // Explicitly block a non-admin poster from self-approving (already caught above, kept clear for audit)
  if (isOriginalPoster(existing, user) && !orgCtx.isAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: members cannot self-approve organization drafts.',
    });
  }

  const nowIso = new Date().toISOString();
  const updated = await db.updateCommunityPost(req.params.id, {
    status: 'PUBLISHED',
    approved_by: user.id || user.email || null,
    approved_at: nowIso,
    rejection_reason: '',
  });

  return res.status(200).json({
    success: true,
    message: 'Organization post approved and published',
    post: updated,
  });
});

// PATCH /api/community/:id/reject
export const rejectOrgPost = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const existing = await db.getCommunityPostById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Community post not found' });
  }

  const orgCtx = await resolveOrgContext({
    user,
    orgId: existing.orgId || req.body?.orgId,
    orgName: existing.orgName || req.body?.orgName,
    payload: { orgRole: req.body?.orgRole },
  });

  if (!orgCtx.isAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: only Organization Owners or Co-Founders can reject organization drafts.',
    });
  }

  const updated = await db.updateCommunityPost(req.params.id, {
    status: 'REJECTED',
    rejection_reason: String(req.body?.reason || '').trim(),
  });

  return res.status(200).json({
    success: true,
    message: 'Organization post rejected',
    post: updated,
  });
});

// POST /api/community/:id/like
export const toggleLike = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'Please sign in to like community posts.' });
  }
  const currentUserId = user.id || user.email;
  const result = await db.toggleCommunityLike(req.params.id, currentUserId);
  res.status(200).json({ success: true, ...result });
});

// POST /api/community/:id/comments
export const addComment = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: 'Please sign in to add comments.' });
  }
  const { text } = req.body;
  if (!text || !text.trim()) {
    return res.status(400).json({ success: false, message: 'Comment text is required.' });
  }

  const authorName = user.name || (user.email ? user.email.split('@')[0] : 'Contributor');
  const currentUserId = user.id || user.email;

  const newComment = {
    id: Date.now(),
    author: authorName,
    userId: currentUserId,
    text: text.trim(),
    time: 'Just now',
  };
  const created = await db.addCommunityComment(req.params.id, newComment);

  res.status(201).json({
    success: true,
    message: 'Comment added',
    comment: created || newComment,
  });
});

// DELETE /api/community/:id
export const deletePost = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ success: false, message: 'Post ID is required' });
  }

  if (req.user) {
    const existing = await db.getCommunityPostById(id);
    if (existing) {
      const orgCtx = existing.orgId
        ? await resolveOrgContext({
            user: req.user,
            orgId: existing.orgId,
            orgName: existing.orgName,
            payload: { orgRole: req.body?.orgRole || req.query?.orgRole },
          })
        : { isAdmin: false };
      const canDelete = isOriginalPoster(existing, req.user) || (existing.postedAs === 'org' && orgCtx.isAdmin);
      if (!canDelete) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: only the post author or an Org Owner/Co-Founder can delete this post.',
        });
      }
    }
  }

  const result = await db.deleteCommunityPost(id, req.user);

  res.status(200).json({
    success: true,
    message: 'Post deleted successfully from database',
    postId: id,
    ...result,
  });
});

// POST /api/community/bot/post — Trigger a dynamic Week 1 or Week 2 founder bot post
export const triggerBotPost = asyncHandler(async (_req, res) => {
  const post = await generateDynamicBotPost();
  res.status(201).json({
    success: true,
    message: 'Week 1/2 founder bot successfully posted to community feed',
    post,
  });
});

// POST /api/community/bot/seed — Ensure all Week 1 & 2 bot accounts & help posts exist
export const seedBots = asyncHandler(async (_req, res) => {
  await seedCommunityBots();
  res.status(200).json({
    success: true,
    message: 'Week 1 & 2 bot accounts and discussion posts verified and seeded',
  });
});

// POST /api/community/daily-activity — Trigger daily activity generation
export const triggerDailyActivity = asyncHandler(async (req, res) => {
  const { force } = req.body || {};
  const result = await generateDailyActivity({ force: Boolean(force) });
  res.status(200).json(result);
});

// GET /api/community/daily-activity/status — Get today's activity metrics
export const checkDailyActivityStatus = asyncHandler(async (_req, res) => {
  const status = await getDailyActivityStatus();
  res.status(200).json(status);
});

// GET /api/community/media/:filename
export const getCommunityMediaFile = asyncHandler(async (req, res) => {
  const filename = path.basename(req.params.filename);
  const ext = path.extname(filename).toLowerCase();

  const mimeMap = {
    '.svg': 'image/svg+xml; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
  };

  const contentType = mimeMap[ext] || 'application/octet-stream';

  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');

  // Check candidate local paths
  const localCandidates = [
    path.join(process.cwd(), 'uploads', filename),
    path.join(process.cwd(), '..', 'community_post_assets', filename),
    path.join(process.cwd(), 'community_post_assets', filename),
    path.join(process.cwd(), '..', 'launchpad-2.0-backend', 'uploads', filename),
    path.join(process.cwd(), '..', 'launchh-pad-backend', 'uploads', filename),
  ];

  for (const candidate of localCandidates) {
    if (fs.existsSync(candidate)) {
      return fs.createReadStream(candidate).pipe(res);
    }
  }

  // Fallback: proxy from Supabase Storage via backend (bypasses Indian ISP DNS block)
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.storage.from('community-media').download(`posts/${filename}`);
      if (!error && data) {
        const buffer = Buffer.from(await data.arrayBuffer());
        try {
          const savePath = path.join(process.cwd(), 'uploads', filename);
          fs.writeFileSync(savePath, buffer);
        } catch (_) {}
        return res.send(buffer);
      }
    } catch (proxyErr) {
      console.warn('[Media Proxy] Fallback error for', filename, proxyErr.message);
    }
  }

  res.status(404).json({ success: false, message: 'Media file not found' });
});

// POST /api/community/calibrate-preferences
// Ingests PostHog behavioral telemetry signals, calculates dynamic Intent Score,
// updates user.topic_preferences in PostgreSQL, and returns active session intent boosts.
export const calibrateUserPreferences = asyncHandler(async (req, res) => {
  const currentUserId = req.user?.id || req.body.userId || null;
  const { interactions, events } = req.body;

  const stats = {};
  if (Array.isArray(events)) {
    for (const e of events) {
      const topic = e.topic || (e.properties && e.properties.topic) || 'General';
      if (!stats[topic]) stats[topic] = { clicks: 0, likes: 0, saves: 0 };
      const eventName = e.name || e.event;
      if (eventName === 'post_clicked') stats[topic].clicks++;
      if (eventName === 'post_liked') stats[topic].likes++;
      if (eventName === 'post_saved') stats[topic].saves++;
    }
  } else if (interactions && typeof interactions === 'object') {
    for (const [topic, data] of Object.entries(interactions)) {
      stats[topic] = {
        clicks: Number(data.clicks || data.click || 0),
        likes: Number(data.likes || data.like || 0),
        saves: Number(data.saves || data.save || 0),
      };
    }
  }

  // Load existing user preferences
  let currentPrefs = {};
  if (req.user?.topic_preferences || req.user?.topicPreferences) {
    currentPrefs = { ...(req.user.topic_preferences || req.user.topicPreferences) };
  } else if (req.body.currentPreferences) {
    currentPrefs = { ...req.body.currentPreferences };
  } else if (currentUserId) {
    const dbUser = await db.getUserById(currentUserId);
    if (dbUser?.topic_preferences || dbUser?.topicPreferences) {
      currentPrefs = { ...(dbUser.topic_preferences || dbUser.topicPreferences) };
    }
  }

  // Ensure default cohort tracks exist in map
  const defaultTopics = ['SaaS', 'AI', 'E-commerce', 'Growth'];
  for (const t of defaultTopics) {
    if (currentPrefs[t] === undefined) currentPrefs[t] = 0.50;
  }

  const updatedPrefs = { ...currentPrefs };
  const sessionBoosts = {};
  const activeTopics = [];

  for (const [topic, data] of Object.entries(stats)) {
    const intentScore = (data.clicks * 1) + (data.likes * 2) + (data.saves * 3);
    if (intentScore > 0) {
      activeTopics.push(topic);
      const cur = currentPrefs[topic] !== undefined ? currentPrefs[topic] : 0.50;
      const boost = Math.min(0.65, 0.25 + (intentScore * 0.08));
      updatedPrefs[topic] = Math.min(0.98, parseFloat((cur + boost).toFixed(2)));

      // Real-time session intent boost for direct feed elevation
      sessionBoosts[topic] = Math.min(0.25, parseFloat((0.08 + (intentScore * 0.025)).toFixed(3)));
    }
  }

  // Attention shift decay on un-interacted topics to reflect current founder focus
  if (activeTopics.length > 0) {
    for (const t of Object.keys(updatedPrefs)) {
      if (!activeTopics.includes(t)) {
        updatedPrefs[t] = Math.max(0.30, parseFloat((updatedPrefs[t] - 0.20).toFixed(2)));
      }
    }
  }

  // Persist updated preferences to Supabase/Postgres if user is identified
  if (currentUserId) {
    try {
      await db.updateUserProfile(currentUserId, { topic_preferences: updatedPrefs });
    } catch (dbErr) {
      console.warn('[calibrateUserPreferences] Notice persisting preferences to DB:', dbErr.message);
    }
  }

  return res.status(200).json({
    success: true,
    message: 'Preferences calibrated successfully via behavioral telemetry',
    userId: currentUserId,
    previousPreferences: currentPrefs,
    calibratedPreferences: updatedPrefs,
    sessionBoosts,
    activeTopics,
  });
});

