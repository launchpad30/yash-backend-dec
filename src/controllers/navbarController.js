// src/controllers/navbarController.js
// Dedicated controller for Navbar.jsx

import { userNotifications } from './userController.js';
import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { extractBearerToken, revokeToken } from '../utils/tokenBlacklist.js';

// GET /api/navbar/me
export const getCurrentUser = asyncHandler(async (req, res) => {
  const user = await db.getCurrentUser();
  res.status(200).json({ success: true, user });
});

// GET /api/navbar/notifications
export const getNotifications = asyncHandler(async (req, res) => {
  const base = [
    { id: 1, title: 'New applicant for Python Whisper Chunking', time: '10m ago', read: false },
    { id: 2, title: 'Kenji accepted the 4-Day micro-sprint', time: '1h ago', read: false },
    { id: 3, title: 'Founder idea application under cohort review', time: '2h ago', read: false },
  ];
  const notifications = [...(userNotifications || []), ...base];
  res.status(200).json({
    success: true,
    notifications,
    unreadCount: notifications.filter(n => !n.read).length,
  });
});

// GET /api/navbar/counts
export const getNavCounts = asyncHandler(async (req, res) => {
  const currentUser = {
    id: req.user?.id || req.user?._id || req.query.userId || null,
    name: req.user?.name || req.user?.fullName || req.query.userName || null,
    email: req.user?.email || req.query.userEmail || req.query.email || null,
  };
  const opps = await db.getOpportunities();
  const msgs = await db.getConversations(currentUser);
  const ideas = await db.getIdeas();

  const countData = {
    opportunities: opps?.length || 0,
    messages: msgs?.length || 0,
    ideas: ideas?.length || 0,
  };

  res.status(200).json({
    success: true,
    counts: countData,
    badges: {
      opportunities: String(countData.opportunities),
      messages: String(countData.messages),
      ideas: String(countData.ideas),
    },
  });
});

// POST /api/navbar/signout
export const signOut = asyncHandler(async (req, res) => {
  const rawToken = extractBearerToken(req);
  if (rawToken) {
    revokeToken(rawToken);
  }
  res.status(200).json({ success: true, message: 'Signed out successfully' });
});
