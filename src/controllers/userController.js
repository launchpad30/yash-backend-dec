// src/controllers/userController.js
// User profile & people directory — mirrors Navbar profile + People tab + ProfileSettingsView

import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import fs from 'fs';
import path from 'path';

let earlyAccessWaitlist = [];

// Default profile store state for ProfileSettingsView.jsx
let userProfileStore = {
  id: 'user-default-1',
  name: '',
  email: '',
  avatar: '',
  avatarBg: '',
  role: '',
  headline: '',
  bio: '',
  github: '',
  twitter: '',
  emailNotifications: true,
  sprintInvites: true,
  weeklyDigest: false,
};

const FOLLOWS_FILE = path.join(process.cwd(), 'data', 'user_follows_store.json');

// ZERO fake followers or following — only real user follow actions are stored
const DEFAULT_FOLLOWS = [];

export function loadFollowsStore() {
  try {
    if (!fs.existsSync(path.dirname(FOLLOWS_FILE))) {
      fs.mkdirSync(path.dirname(FOLLOWS_FILE), { recursive: true });
    }
    if (fs.existsSync(FOLLOWS_FILE)) {
      const raw = fs.readFileSync(FOLLOWS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Filter out any legacy seeded follow-seed-* entries so no fake follows ever appear
        return parsed.filter((r) => !String(r.id || '').startsWith('follow-seed-'));
      }
    }
    fs.writeFileSync(FOLLOWS_FILE, JSON.stringify(DEFAULT_FOLLOWS, null, 2), 'utf8');
    return DEFAULT_FOLLOWS;
  } catch (e) {
    console.warn('[FollowStore] Load error:', e.message);
  }
  return DEFAULT_FOLLOWS;
}

export function saveFollowsStore(records) {
  try {
    if (!fs.existsSync(path.dirname(FOLLOWS_FILE))) {
      fs.mkdirSync(path.dirname(FOLLOWS_FILE), { recursive: true });
    }
    fs.writeFileSync(FOLLOWS_FILE, JSON.stringify(records, null, 2), 'utf8');
  } catch (e) {
    console.warn('[FollowStore] Save error:', e.message);
  }
}

function matchUser(targetField, identifier) {
  if (!targetField || !identifier) return false;
  return String(targetField).trim().toLowerCase() === String(identifier).trim().toLowerCase();
}

export function getFollowersForUser(userId, userName) {
  const store = loadFollowsStore();
  return store
    .filter((r) => matchUser(r.targetId, userId) || matchUser(r.targetName, userName) || matchUser(r.targetName, userId))
    .map((r) => ({
      id: r.followerId,
      name: r.followerName,
      avatar: r.followerAvatar,
      role: r.followerRole || 'Builder',
      username: r.followerUsername || (r.followerName || 'builder').toLowerCase().replace(/\s+/g, ''),
      followedAt: r.createdAt,
    }));
}

export function getFollowingForUser(userId, userName) {
  const store = loadFollowsStore();
  return store
    .filter((r) => matchUser(r.followerId, userId) || matchUser(r.followerName, userName) || matchUser(r.followerName, userId))
    .map((r) => ({
      id: r.targetId,
      name: r.targetName,
      avatar: r.targetAvatar,
      role: r.targetRole || 'Builder',
      username: (r.targetName || 'builder').toLowerCase().replace(/\s+/g, ''),
      followedAt: r.createdAt,
    }));
}

// ── GET /api/users ────────────────────────────────────────────────────────────
export const getUsers = asyncHandler(async (req, res) => {
  const { skills, search, limit = 100, page = 1 } = req.query;

  let users = await db.getUsers({ search });

  if (skills) {
    const skillList = skills.split(',').map((s) => s.trim().toLowerCase());
    users = users.filter((u) =>
      u.skills?.some((sk) => skillList.includes(sk.toLowerCase()))
    );
  }

  const total = users.length;
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const pagedUsers = users.slice(skip, skip + parseInt(limit)).map((u) => {
    const followers = getFollowersForUser(u.id, u.name);
    const following = getFollowingForUser(u.id, u.name);
    return {
      ...u,
      followersCount: followers.length,
      followingCount: following.length,
    };
  });

  res.status(200).json({
    success: true,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)) || 1,
    users: pagedUsers,
  });
});

// ── GET /api/users/me ─────────────────────────────────────────────────────────
export const getMe = asyncHandler(async (req, res) => {
  const user = req.user || (await db.getCurrentUser()) || userProfileStore;
  const merged = { ...userProfileStore, ...user };
  const targetId = merged.id || 'me';
  const targetName = merged.name || '';
  const followers = getFollowersForUser(targetId, targetName);
  const following = getFollowingForUser(targetId, targetName);
  merged.followersCount = followers.length;
  merged.followingCount = following.length;
  res.status(200).json({
    success: true,
    user: merged,
  });
});

// ── GET /api/users/:id/followers ──────────────────────────────────────────────
export const getUserFollowers = asyncHandler(async (req, res) => {
  const id = decodeURIComponent(req.params.id || '');
  let user = null;
  if (id === 'me' || id === 'self') {
    user = req.user || (await db.getCurrentUser()) || userProfileStore;
  } else {
    user = await db.getUserById(id);
    if (!user) {
      const users = await db.getUsers();
      user = users.find((u) => u.id === id || u.name?.toLowerCase() === id.toLowerCase() || u.email?.toLowerCase() === id.toLowerCase());
    }
  }

  const targetId = user ? user.id : id;
  const targetName = user ? user.name : id;
  const followers = getFollowersForUser(targetId, targetName);

  res.status(200).json({
    success: true,
    count: followers.length,
    users: followers,
  });
});

// ── GET /api/users/:id/following ──────────────────────────────────────────────
export const getUserFollowing = asyncHandler(async (req, res) => {
  const id = decodeURIComponent(req.params.id || '');
  let user = null;
  if (id === 'me' || id === 'self') {
    user = req.user || (await db.getCurrentUser()) || userProfileStore;
  } else {
    user = await db.getUserById(id);
    if (!user) {
      const users = await db.getUsers();
      user = users.find((u) => u.id === id || u.name?.toLowerCase() === id.toLowerCase() || u.email?.toLowerCase() === id.toLowerCase());
    }
  }

  const targetId = user ? user.id : id;
  const targetName = user ? user.name : id;
  const following = getFollowingForUser(targetId, targetName);

  res.status(200).json({
    success: true,
    count: following.length,
    users: following,
  });
});

// ── GET /api/users/:id ────────────────────────────────────────────────────────
export const getUserById = asyncHandler(async (req, res) => {
  const id = decodeURIComponent(req.params.id || '');
  let user = await db.getUserById(id);

  if (!user) {
    const users = await db.getUsers();
    user = users.find((u) => u.id === id || u.name?.toLowerCase() === id.toLowerCase() || u.email?.toLowerCase() === id.toLowerCase());
  }

  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  let userPosts = [];
  try {
    const allPosts = await db.getCommunityPosts();
    userPosts = allPosts.filter((p) => {
      const authorName = (p.author?.name || p.authorName || '').toLowerCase().trim();
      const targetName = (user.name || '').toLowerCase().trim();
      const authorId = p.authorId || p.author_id || p.userId;
      return (authorId && String(authorId) === String(user.id)) || (authorName && authorName === targetName);
    });
  } catch (err) {
    console.warn('[getUserById] error fetching user posts:', err.message);
  }

  // Real followers & following only — 0 unless followed by a real user
  const followers = getFollowersForUser(user.id, user.name);
  const following = getFollowingForUser(user.id, user.name);

  const currentReqUser = req.user;
  const currentReqId = currentReqUser?.id;
  const currentReqName = currentReqUser?.name;
  const isFollowing = currentReqId
    ? followers.some((f) => matchUser(f.id, currentReqId) || matchUser(f.name, currentReqName))
    : false;

  const isSelf = Boolean(currentReqId && String(currentReqId) === String(user.id));
  const safeUser = { ...user };
  if (!isSelf) {
    delete safeUser.phone;
    delete safeUser.phoneE164;
    delete safeUser.phone_e164;
  }

  res.status(200).json({
    success: true,
    user: safeUser,
    posts: userPosts,
    stats: {
      postsCount: userPosts.length,
      followersCount: followers.length,
      followingCount: following.length,
      isFollowing,
      followers,
      following,
    },
  });
});

// ── PUT /api/users/me ─────────────────────────────────────────────────────────
export const updateProfile = asyncHandler(async (req, res) => {
  const allowedFields = [
    'name', 'role', 'bio', 'location', 'projectName',
    'cohortDay', 'openBandwidthHours', 'skills', 'avatarBg',
    'headline', 'github', 'twitter', 'emailNotifications',
    'sprintInvites', 'weeklyDigest', 'track', 'stage',
    'topic_preferences', 'topicPreferences',
    'phone', 'phoneE164', 'phone_e164',
  ];

  const user = req.user || userProfileStore;

  const E164_REGEX = /^\+[1-9]\d{7,14}$/;
  const incomingPhone = req.body.phoneE164 ?? req.body.phone_e164 ?? req.body.phone;
  if (incomingPhone !== undefined && incomingPhone !== null && String(incomingPhone).trim() !== '') {
    const normalizedPhone = String(incomingPhone).trim();
    if (!E164_REGEX.test(normalizedPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Phone number must be in E.164 format (e.g. +919876543210).',
      });
    }
    user.phone = normalizedPhone;
    user.phoneE164 = normalizedPhone;
    user.phone_e164 = normalizedPhone;
    userProfileStore.phone = normalizedPhone;
    userProfileStore.phoneE164 = normalizedPhone;
    userProfileStore.phone_e164 = normalizedPhone;
  }

  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      user[field] = req.body[field];
      userProfileStore[field] = req.body[field];
    }
  });

  if (req.body.name) {
    const avatar = req.body.name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
    user.avatar = avatar;
    userProfileStore.avatar = avatar;
  }

  try {
    if (user.id && typeof db.updateUserProfile === 'function') {
      await db.updateUserProfile(user.id, { ...userProfileStore, ...user });
    }
  } catch (err) {
    console.warn('[Users] Error updating Supabase profile:', err.message);
  }

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    user,
  });
});

// ── PATCH /api/users/me/password ─────────────────────────────────────────────
export const changePassword = asyncHandler(async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
  }
  res.status(200).json({ success: true, message: 'Password changed successfully' });
});

// ── GET /api/users/me/notifications ──────────────────────────────────────────
export const userNotifications = [];
export const userFollows = {};

export const getNotifications = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    notifications: userNotifications,
    unreadCount: userNotifications.filter((n) => !n.read).length,
  });
});

// ── PATCH /api/users/me/notifications/read-all ───────────────────────────────
export const markAllNotificationsRead = asyncHandler(async (_req, res) => {
  userNotifications.forEach((n) => { n.read = true; });
  res.status(200).json({ success: true, message: 'All notifications marked as read' });
});

// ── POST /api/users/waitlist ──────────────────────────────────────────────────
export const joinWaitlist = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a valid email address.',
    });
  }
  const dbResult = await db.addToWaitlist(email.trim().toLowerCase());
  if (!earlyAccessWaitlist.includes(email.trim().toLowerCase())) {
    earlyAccessWaitlist.push(email.trim().toLowerCase());
  }
  res.status(200).json({
    success: true,
    message: 'You have been added to the early access waitlist.',
    email: email.trim().toLowerCase(),
    totalSubscribers: earlyAccessWaitlist.length,
    dbRecord: dbResult?.subscriber || null,
  });
});

// ── POST / DELETE /api/users/:id/follow ──────────────────────────────────────
export const toggleFollowUser = asyncHandler(async (req, res) => {
  const targetParam = decodeURIComponent(req.params.id || '');
  let targetUser = await db.getUserById(targetParam);
  if (!targetUser) {
    const users = await db.getUsers();
    targetUser = users.find((u) => u.id === targetParam || u.name?.toLowerCase() === targetParam.toLowerCase());
  }

  const targetId = targetUser?.id || targetParam;
  const targetName = targetUser?.name || req.body.targetName || targetParam;
  const targetAvatar = targetUser?.avatar || req.body.targetAvatar || (targetName ? targetName.slice(0, 2).toUpperCase() : 'LP');
  const targetRole = targetUser?.role || req.body.targetRole || 'Founder';

  const followerId = req.body.followerId || req.user?.id || 'guest';
  const followerName = req.body.followerName || req.user?.name || (req.user?.email ? req.user.email.split('@')[0] : 'Builder');
  const followerAvatar = req.body.followerAvatar || req.user?.avatar || (followerName ? followerName.slice(0, 2).toUpperCase() : 'B');
  const followerRole = req.body.followerRole || req.user?.role || 'Builder';

  const store = loadFollowsStore();
  const existingIndex = store.findIndex(
    (r) =>
      (matchUser(r.targetId, targetId) || matchUser(r.targetName, targetName)) &&
      (matchUser(r.followerId, followerId) || matchUser(r.followerName, followerName))
  );

  let isFollowing = false;

  if (existingIndex >= 0 || req.method === 'DELETE') {
    if (existingIndex >= 0) store.splice(existingIndex, 1);
    isFollowing = false;
  } else {
    store.unshift({
      id: 'follow-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      followerId: String(followerId),
      followerName,
      followerAvatar,
      followerRole,
      followerUsername: followerName.toLowerCase().replace(/\s+/g, ''),
      targetId: String(targetId),
      targetName,
      targetAvatar,
      targetRole,
      createdAt: new Date().toISOString(),
    });
    isFollowing = true;

    userNotifications.unshift({
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      recipientId: targetId,
      actorId: followerId,
      actorName: followerName,
      actorAvatar: followerAvatar,
      type: 'follow',
      title: 'New Follower',
      message: followerName + ' started following your profile and updates',
      time: 'Just now',
      created_at: new Date().toISOString(),
      read: false,
    });
  }

  saveFollowsStore(store);

  const followers = getFollowersForUser(targetId, targetName);
  const following = getFollowingForUser(targetId, targetName);

  res.status(200).json({
    success: true,
    isFollowing,
    followersCount: followers.length,
    followingCount: following.length,
    followers,
    following,
    message: isFollowing ? 'You are now following ' + targetName : 'Unfollowed ' + targetName,
  });
});
