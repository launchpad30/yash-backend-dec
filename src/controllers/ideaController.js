// src/controllers/ideaController.js
// Dedicated controller for SubmitIdeaView.jsx — 5-Chapter Founder Application Journey

import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';

/**
 * POST /api/ideas
 * Submit a complete 5-chapter founder application
 */
export const submitIdea = asyncHandler(async (req, res) => {
  const {
    startupName,
    fullName,
    email,
    userId,
    phone,
    city,
    roleDescription,
    skills,
    hasBuiltBefore,
    pastBuildNote,
    originStory,
    originSource,
    actionsTaken,
    problemStatement,
    painLevel,
    hasSpokenToUsers,
    spokenToUsersNote,
    solutionDescription,
    needsMost,
    biggestWorry,
    audienceScale,
    wouldPay,
    thirtyDayPlan,
  } = req.body;

  // Basic validation on required items across the 5 chapters
  if (!fullName || !email) {
    return res.status(400).json({
      success: false,
      message: 'Full name and email are required for founder application.',
    });
  }

  if (!solutionDescription && !problemStatement) {
    return res.status(400).json({
      success: false,
      message: 'Please provide at least a problem statement or solution description.',
    });
  }

  const idea = await db.createIdea({
    userId: userId || req.body.user_id || req.user?.id || null,
    startupName: startupName || req.body.startup_name || '',
    fullName,
    email,
    phone: phone || '',
    city: city || '',
    roleDescription: roleDescription || 'Founder',
    skills: Array.isArray(skills) ? skills : [],
    hasBuiltBefore: hasBuiltBefore || 'First time founder',
    pastBuildNote: pastBuildNote || '',
    originStory: originStory || '',
    originSource: originSource || '',
    actionsTaken: Array.isArray(actionsTaken) ? actionsTaken : [],
    problemStatement: problemStatement || '',
    painLevel: Number(painLevel) || 3,
    hasSpokenToUsers: hasSpokenToUsers || 'Not yet',
    spokenToUsersNote: spokenToUsersNote || '',
    solutionDescription: solutionDescription || '',
    needsMost: Array.isArray(needsMost) ? needsMost : [],
    biggestWorry: biggestWorry || '',
    audienceScale: audienceScale || 'Regional',
    wouldPay: wouldPay || 'Yes',
    thirtyDayPlan: thirtyDayPlan || '',
    status: req.body.status || 'under-review',
  });

  res.status(201).json({
    success: true,
    message: 'Founder application successfully submitted to Launchpad 2.0 cohort',
    idea,
  });
});

/**
 * POST /api/ideas/draft
 * Save an in-progress draft of the 5-chapter application
 */
export const saveDraft = asyncHandler(async (req, res) => {
  const draft = await db.saveIdeaDraft(req.body);
  res.status(200).json({
    success: true,
    message: 'Founder application draft saved',
    draft,
  });
});

/**
 * GET /api/ideas
 * Fetch all founder idea applications (with optional email / status filters)
 */
export const getIdeas = asyncHandler(async (req, res) => {
  const { email, status } = req.query;
  const ideas = await db.getIdeas({ email, status });
  res.status(200).json({
    success: true,
    total: ideas.length,
    ideas,
  });
});

/**
 * GET /api/ideas/:id
 * Fetch a single founder application by ID
 */
export const getIdeaById = asyncHandler(async (req, res) => {
  const idea = await db.getIdeaById(req.params.id);
  if (!idea) {
    return res.status(404).json({
      success: false,
      message: 'Founder application not found',
    });
  }
  res.status(200).json({
    success: true,
    idea,
  });
});

/**
 * PATCH /api/ideas/:id/status
 * Update review status of a founder application
 */
export const updateIdeaStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) {
    return res.status(400).json({
      success: false,
      message: 'Status is required (e.g. reviewing, accepted, rejected)',
    });
  }
  const result = await db.updateIdeaStatus(req.params.id, status);
  res.status(200).json({
    success: true,
    message: 'Idea application status updated',
    ...result,
  });
});
