// src/admin/controllers/adminIdeaController.js
// Admin controller for 5-Chapter Founder Idea Applications, Evaluation & Founder Access Management

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/ideas
export const getIdeas = asyncHandler(async (req, res) => {
  const { status, search, painLevel } = req.query;
  const ideas = await adminService.getIdeas({ status, search, painLevel });
  res.status(200).json({
    success: true,
    total: ideas.length,
    ideas,
  });
});

// GET /api/admin/ideas/:id
export const getIdeaById = asyncHandler(async (req, res) => {
  const idea = await adminService.getIdeaById(req.params.id);
  if (!idea) {
    return res.status(404).json({ success: false, message: 'Founder application not found' });
  }
  res.status(200).json({ success: true, idea });
});

// PATCH /api/admin/ideas/:id/status
export const updateIdeaStatus = asyncHandler(async (req, res) => {
  const { status, recruiter_note, recruiterNotes, evaluation_notes } = req.body;
  if (!status) {
    return res.status(400).json({ success: false, message: 'Status is required (e.g. under-review, interviewing, accepted, rejected)' });
  }

  const result = await adminService.updateIdeaStatus(req.params.id, {
    status,
    recruiter_note: recruiter_note || recruiterNotes || evaluation_notes,
  });

  res.status(200).json({
    success: true,
    message: `Idea application status updated to ${status}`,
    ...result,
  });
});

// POST /api/admin/ideas/:id/grant-founder-access
export const grantFounderAccess = asyncHandler(async (req, res) => {
  const { projectName, cohortDay, track } = req.body || {};
  const result = await adminService.grantFounderAccess(req.params.id, {
    projectName,
    cohortDay,
    track,
  });

  res.status(200).json({
    success: true,
    message: 'Founder access granted successfully. User profile updated/created with Founder role.',
    ...result,
  });
});

// DELETE /api/admin/ideas/:id
export const deleteIdea = asyncHandler(async (req, res) => {
  const result = await adminService.deleteIdea(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Founder application deleted successfully',
    ...result,
  });
});

