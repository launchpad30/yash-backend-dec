// src/services/feedRankingService.js
// Production Feed Recommendation & Ranking Engine v2.2 for Launchpad 30
// 100% Deterministic • Mathematical Signal Bounds [0, 1] • Closed-Loop Telemetry Ready

/**
 * Calculates hours elapsed since a post date
 */
export function getHoursAgo(dateStr) {
  if (!dateStr) return 999;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 999;
  const diffMs = Math.max(0, Date.now() - d.getTime());
  return diffMs / (1000 * 60 * 60);
}

/**
 * Normalizes tags for a post, supporting both array and string tag formats,
 * with keyword extraction fallback for legacy posts.
 */
export function extractPostTags(post) {
  const isGeneric = (t) => !t || /^(field\s*learning|milestone|proof|collab|help|general|announcement)$/i.test(String(t).trim());
  let tags = [];

  if (Array.isArray(post.tags) && post.tags.length > 0) {
    tags = post.tags.map((t) => String(t).trim()).filter((t) => !isGeneric(t));
    if (tags.length > 0) return tags;
  }
  if (post.category && typeof post.category === 'string') {
    const cleanCat = post.category.trim();
    if (!isGeneric(cleanCat)) tags.push(cleanCat);
  }
  if (post.tag && typeof post.tag === 'string') {
    const clean = post.tag.replace(/^(field\s*learning|milestone|proof|collab|help)\s*:?\s*/i, '').trim();
    if (clean && !isGeneric(clean) && !tags.includes(clean)) tags.push(clean);
  }
  if (tags.length > 0) return tags;

  // Include title, content, author role, author name, and track to extract rich domain topics
  const authorRoleStr = post.author_role || post.authorRole || post.author?.role || '';
  const authorNameStr = post.author_name || post.authorName || post.author?.name || '';
  const authorTrackStr = post.author_track || post.authorTrack || post.track || '';
  const text = `${post.title || ''} ${post.content || ''} ${authorRoleStr} ${authorNameStr} ${authorTrackStr} ${post.type || ''}`;

  // Word-boundary aware topic matching across real founder domains
  const topicPatterns = [
    {
      name: 'E-commerce',
      regex: /\b(e-commerce|ecommerce|shopify|d2c|store|retail|checkout|cart|inventory|catalog|orders?|dispatch(ed)?|hampers?|packaging|shipped|selling|pre-orders?|batches|batch|stock|tasting|bottles?|jars?|pickles?|coffee|curd|apparel|jackets?|sleeves?|textiles?|handloom|garments?|terracotta|urulis?|craft|skincare|bakery|tea|mordants?|dying|weaving|weavers?|looms?|cotton|silk|chutney|spices?|ghee|food|beverages?|baskets?|pottery|ceramic|lacquer|idols?|runners?|produce|orchards?|fruit|quickcart|fmcg)\b/i,
    },
    {
      name: 'SaaS',
      regex: /\b(saas|software as a service|b2b|subscription|mrr|arr|churn|tenant|dashboard|workflow|crm|analytics|portal|platform|cloudsync|saasify|metrics|api|webhooks?|escrow|protocol|app|saasmetrics)\b/i,
    },
    {
      name: 'AI',
      regex: /\b(ai|artificial intelligence|llm|gpt|genai|prompt|machine learning|deep learning|neural|vision|automation|embeddings?|agents?|nlp|langchain|openai|neuroflow|voice|smart|predictive|bot|promptflow|vector)\b/i,
    },
    {
      name: 'Growth',
      regex: /\b(growth|plg|acquisition|retention|funnel|conversion|viral|marketing|seo|families|customers?|traction|sales|tasting|showcase|festive|diwali|preview|exhibition|launch|reigns|onboarding|signups?|community|organic|referrals?|subscribers?)\b/i,
    },
    {
      name: 'Developer Tools',
      regex: /\b(developer tools|devtools|sdk|api|apis|cli|dev tools|open source|code|architecture|database|test|integration|sprint|deploy|git|node\.?js|react|python|postgresql|supabase|pgvector|fastapi|redis|websockets?|crdt|sqlite|devops|docker|kubernetes|typescript|backend|frontend)\b/i,
    },
    {
      name: 'Hardware',
      regex: /\b(hardware|iot|firmware|embedded|sensors?|robotics?|cast-iron|drum|roaster|lathe|granite|brass|water testing|looms?|pottery|silt|terracotta|alloy|machining|chola|bronze|copper|zinc|bidriware|metal|surfboards?|foam|resins?|aquasense)\b/i,
    },
    {
      name: 'Fintech',
      regex: /\b(fintech|payment|payments|stripe|banking|billing|invoicing|pos|escrow|settlement|gateway|credit|wallet|crypto|finances?)\b/i,
    },
    {
      name: 'Mobile',
      regex: /\b(mobile|react native|flutter|ios|android|app store|play store|handheld|screen)\b/i,
    },
    { name: 'Node.js', regex: /\b(node\.?js|express|nest\.?js|npm)\b/i },
    { name: 'PostgreSQL', regex: /\b(postgresql|postgres|pgvector|sql|supabase)\b/i },
    { name: 'React', regex: /\b(react|react\.?js|next\.?js|vite)\b/i },
    { name: 'Python', regex: /\b(python|django|fastapi|flask|pandas|numpy)\b/i },
    { name: 'Crypto', regex: /\b(crypto|web3|blockchain|solana|ethereum|wallet)\b/i },
    { name: 'Stripe', regex: /\b(stripe|payment gateway|billing|invoicing)\b/i },
    { name: 'CustomerSupport', regex: /\b(customer support|helpdesk|tickets|zendesk|intercom)\b/i },
  ];

  for (const { name, regex } of topicPatterns) {
    if (regex.test(text) && !tags.includes(name)) {
      tags.push(name);
    }
  }

  return tags.length > 0 ? tags : ['General'];
}

/**
 * Computes individual v2.2 algorithmic signals for a single post relative to viewer context
 *
 * Formula: BaseScore = (0.35 * Q) + (0.40 * R) + (0.15 * E) + (0.10 * F) + SessionBoost
 */
export function computePostScore(post, viewer = {}, sessionBoosts = {}) {
  const hoursAgo = getHoursAgo(post.createdAt || post.created_at);
  const likesCount = typeof post.likes === 'number' ? post.likes : (post.likedBy?.length || 0);
  const comments = Array.isArray(post.comments) ? post.comments : [];
  const commentsCount = comments.length;
  const uniqueCommenters = new Set(
    comments.map((c) => (c.author || c.author_name || '').toLowerCase().trim()).filter(Boolean)
  ).size;

  // 1. Content Quality Signal (Q) -> Clamped [0.40, 1.00]
  let Q = 0.40; // baseline for submitting a post
  const textLength = (post.title || '').length + (post.content || '').length;
  if (textLength >= 200) Q += 0.25;
  if (post.mediaUrl || post.media_url) Q += 0.20;
  const tags = extractPostTags(post);
  if (tags.length > 0 && tags[0] !== 'General') Q += 0.15;
  Q = Math.min(1.0, parseFloat(Q.toFixed(2)));

  // 2. Viewer Relevance Signal (R) -> Clamped [0.20, 1.00]
  let R = 0.50; // default for neutral/unauthenticated viewer
  let dynamicAffinity = 0.50;
  let isTrackMatch = false;

  if (viewer && (viewer.id || viewer.stage || viewer.track || viewer.skills)) {
    const viewerStage = Number(viewer.stage || 1);
    const postStage = Number(post.authorStage || post.author_stage || 1);
    const stageDiff = Math.abs(viewerStage - postStage);
    const R_stage = stageDiff === 0 ? 1.0 : stageDiff === 1 ? 0.70 : 0.30;

    const lowerTags = tags.map((t) => t.toLowerCase());
    const cleanViewerTrack = (viewer.track || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    // Ingest dynamic behavioral topic preferences (from closed-loop telemetry & profile settings)
    const topicPrefs = viewer.topic_preferences || viewer.topicPreferences || {};
    const normalizedTopicPrefs = {};
    Object.keys(topicPrefs).forEach((k) => {
      normalizedTopicPrefs[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = topicPrefs[k];
    });

    const affinities = tags.map((t) => {
      if (typeof topicPrefs[t] === 'number') return topicPrefs[t];
      const normKey = t.toLowerCase().replace(/[^a-z0-9]/g, '');
      return normalizedTopicPrefs[normKey];
    }).filter((v) => typeof v === 'number');

    if (affinities.length > 0) {
      dynamicAffinity = Math.max(...affinities);
    }

    isTrackMatch = cleanViewerTrack
      ? lowerTags.some((t) => {
          const normTag = t.replace(/[^a-z0-9]/g, '');
          return normTag === cleanViewerTrack || cleanViewerTrack.includes(normTag) || normTag.includes(cleanViewerTrack);
        })
      : false;

    const R_track = isTrackMatch
      ? Math.max(0.70, dynamicAffinity)
      : Math.max(0.20, dynamicAffinity);

    const viewerSkills = Array.isArray(viewer.skills)
      ? new Set(viewer.skills.map((s) => String(s).toLowerCase().trim()))
      : new Set();
    const matchingSkills = lowerTags.filter((t) => viewerSkills.has(t));
    const skillUnion = new Set([...lowerTags, ...viewerSkills]).size;
    const jaccard = skillUnion > 0 ? matchingSkills.length / skillUnion : 0.20;
    const R_skills = (0.40 * jaccard) + (0.60 * dynamicAffinity);

    R = (0.35 * R_stage) + (0.40 * R_track) + (0.25 * R_skills);
    R = Math.min(1.0, Math.max(0.10, parseFloat(R.toFixed(3))));
  }

  // 3. Peer Engagement Signal (E) -> Clamped [0.00, 1.00]
  const L = Math.min(likesCount / 20.0, 1.0);
  const C = Math.min(Math.max(commentsCount, uniqueCommenters) / 10.0, 1.0);
  const E = parseFloat(((0.40 * L) + (0.60 * C)).toFixed(3));

  // 4. Freshness / Recency Signal (F) -> Clamped [0.00, 1.00]
  const F = parseFloat(Math.exp(-0.04 * hoursAgo).toFixed(3));

  // 5. Active Session Intent Boost (From real-time like/bookmark actions in session)
  let sessionBoost = 0;
  for (const t of tags) {
    if (sessionBoosts && typeof sessionBoosts[t] === 'number') {
      sessionBoost = Math.max(sessionBoost, sessionBoosts[t]);
    }
  }

  // Topic preference alignment bonus: when post directly matches user's active topic interest (>= 0.60)
  const topicMatchBonus = dynamicAffinity >= 0.60 ? parseFloat(((dynamicAffinity - 0.50) * 0.40).toFixed(3)) : 0;

  // Final Composite Base Score before diversity pass
  const baseScore = parseFloat(
    ((0.35 * Q) + (0.40 * R) + (0.15 * E) + (0.10 * F) + sessionBoost + topicMatchBonus).toFixed(3)
  );

  return {
    Q,
    R,
    E,
    F,
    quality: Q,
    relevance: R,
    engagement: E,
    freshness: F,
    sessionBoost,
    topicMatchBonus,
    baseScore,
    hoursAgo: parseFloat(hoursAgo.toFixed(1)),
    tags,
    isTrackMatch,
  };
}

/**
 * Resolves Priority Tier for official pinned announcements and hero milestones
 */
export function resolvePostTier(post) {
  if (typeof post.priority_tier === 'number' && post.priority_tier > 0) return post.priority_tier;
  if (typeof post.priorityTier === 'number' && post.priorityTier > 0) return post.priorityTier;
  const title = (post.title || '').toLowerCase();
  if (title.includes('mentor architecture checklist') || title.includes('demo day official guidelines')) {
    return 1; // Pinned Hero Banner
  }
  return 2; // Standard Candidate Pool
}

/**
 * Generates transparent plain-English explanation for why a post is ranked at its position
 */
export function generateRankReason(post, viewer, index, scores) {
  if (post.scores?.sessionBoost > 0 && index === 0) {
    const dominantTopic = scores.tags?.[0] || 'your active topic';
    return `Top Match: Real-time focus on #${dominantTopic} elevated this post to Rank #1 based on your session actions!`;
  }
  if (scores.isTrackMatch) {
    return `High Relevance: Matched your track (${viewer.track}) and verified deliverables.`;
  }
  if (scores.E >= 0.80) {
    return `High Cohort Engagement: Strong peer validation with active founder discussion.`;
  }
  if (scores.F >= 0.85) {
    return `Fresh Milestone: Recently posted by a cohort builder.`;
  }
  return `Community Update: Relevant knowledge sharing across the accelerator.`;
}

/**
 * Main feed ranking entrypoint
 *
 * Implements Pass 1 (Base Scoring) + Pass 2 (Anti-Flood Author Diversity) + Sorting
 */
export function rankCommunityPosts(posts, viewer = {}, sortBy = 'algorithm', sessionBoosts = {}) {
  if (!Array.isArray(posts) || posts.length === 0) return [];

  // Support both (posts, viewer, sortBy, sessionBoosts) and (posts, viewer, sessionBoosts)
  if (typeof sortBy === 'object' && sortBy !== null) {
    sessionBoosts = sortBy;
    sortBy = 'algorithm';
  }

  const mode = String(sortBy || 'algorithm').toLowerCase();

  // Mode: Latest (Strict reverse chronological)
  if (mode === 'latest' || mode === 'recent') {
    return [...posts].sort((a, b) => {
      const dateA = new Date(a.createdAt || a.created_at || 0).getTime();
      const dateB = new Date(b.createdAt || b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }

  // Mode: Trending (Velocity based)
  if (mode === 'trending') {
    return [...posts].sort((a, b) => {
      const commA = (a.comments?.length || 0);
      const commB = (b.comments?.length || 0);
      const hoursA = getHoursAgo(a.createdAt || a.created_at);
      const hoursB = getHoursAgo(b.createdAt || b.created_at);
      const velA = (commA * 4 + (a.likes || 0)) / Math.pow(hoursA + 1, 1.1);
      const velB = (commB * 4 + (b.likes || 0)) / Math.pow(hoursB + 1, 1.1);
      return velB - velA;
    });
  }

  // Mode: Algorithm / Personalized (v2.2 Core Engine)
  // Pass 1: Compute Base Scores
  const scoredPosts = posts.map((post) => {
    const scores = computePostScore(post, viewer, sessionBoosts);
    const priorityTier = resolvePostTier(post);
    return {
      ...post,
      priorityTier,
      priority_tier: priorityTier,
      tags: scores.tags,
      scores,
    };
  });

  // Initial sort descending by BaseScore
  scoredPosts.sort((a, b) => b.scores.baseScore - a.scores.baseScore);

  // Pass 2: Anti-Flood Diversity Pass
  // 1st post from author: 1.00x multiplier
  // 2nd post from author: 0.70x multiplier (gentle spacing)
  // 3rd+ post from author: 0.35x multiplier (strong spacing)
  const authorCounts = new Map();
  const assembled = scoredPosts.map((post) => {
    const authorKey = (post.author?.name || post.authorName || post.author_name || post.author_id || 'unknown').toLowerCase();
    const count = authorCounts.get(authorKey) || 0;
    let divMult = 1.00;
    if (count === 1) divMult = 0.70;
    else if (count >= 2) divMult = 0.35;

    authorCounts.set(authorKey, count + 1);
    const finalScore = parseFloat((post.scores.baseScore * divMult).toFixed(3));

    // Calibrated Match Percentage: Combines Relevance (50%), Quality (35%), Engagement (15%), and explicit topic alignment
    const matchRatio = (0.50 * post.scores.R) + (0.35 * post.scores.Q) + (0.15 * post.scores.E) + (post.scores.sessionBoost * 1.0) + (post.scores.topicMatchBonus * 0.4);
    const matchPercent = Math.min(99, Math.max(38, Math.round(matchRatio * divMult * 100)));

    return {
      ...post,
      scores: {
        ...post.scores,
        divMult,
        finalScore,
      },
      matchPercent,
      algorithmScore: finalScore,
    };
  });

  // Final sort descending by finalScore with deterministic tie-breaking (created_at DESC, id)
  assembled.sort((a, b) => {
    if (b.scores.finalScore !== a.scores.finalScore) {
      return b.scores.finalScore - a.scores.finalScore;
    }
    const dateA = new Date(a.createdAt || a.created_at || 0).getTime();
    const dateB = new Date(b.createdAt || b.created_at || 0).getTime();
    if (dateB !== dateA) return dateB - dateA;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  // Attach rank reasons
  return assembled.map((post, idx) => ({
    ...post,
    rank: idx + 1,
    rankReason: generateRankReason(post, viewer, idx, post.scores),
  }));
}

export default {
  computePostScore,
  rankCommunityPosts,
  resolvePostTier,
  generateRankReason,
  extractPostTags,
  getHoursAgo,
};
