// src/controllers/exploreController.js
// Dedicated controller for ExploreView.jsx

import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// GET /api/explore
export const getExploreOpportunities = asyncHandler(async (req, res) => {
  const { role, type, search } = req.query;
  let opportunities = await db.getOpportunities({ search });

  if (role && role !== 'All') {
    opportunities = opportunities.filter((o) => o.roleCategory === role);
  }
  if (type && type !== 'All') {
    opportunities = opportunities.filter((o) => o.workType?.toLowerCase() === type.toLowerCase());
  }

  res.status(200).json({
    success: true,
    total: opportunities.length,
    opportunities,
  });
});

// GET /api/explore/specialists
export const getFeaturedSpecialists = asyncHandler(async (req, res) => {
  const users = await db.getUsers();
  const specialists = users.filter((u) => u.openBandwidthHours > 0);
  res.status(200).json({
    success: true,
    total: specialists.length,
    specialists,
  });
});
