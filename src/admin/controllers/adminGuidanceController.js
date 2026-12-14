// src/admin/controllers/adminGuidanceController.js
// Admin controller for Founder Guidance & Build Co-Pilot Sessions Management

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/guidance/sessions
export const getGuidanceSessions = asyncHandler(async (req, res) => {
  const { userId, sprintDay, topic } = req.query;
  const sessions = await adminService.getGuidanceSessions({ userId, sprintDay, topic });
  res.status(200).json({
    success: true,
    total: sessions.length,
    sessions,
  });
});

// GET /api/admin/guidance/sessions/:id
export const getGuidanceSessionById = asyncHandler(async (req, res) => {
  const session = await adminService.getGuidanceSessionById(req.params.id);
  if (!session) {
    return res.status(404).json({ success: false, message: 'Guidance session not found' });
  }
  res.status(200).json({ success: true, session });
});

// POST /api/admin/guidance/sessions
export const createGuidanceSession = asyncHandler(async (req, res) => {
  const { userId, title, sprintDay, sprintPhase, topic } = req.body;
  const session = await adminService.createGuidanceSession({
    userId,
    title,
    sprintDay,
    sprintPhase,
    topic,
  });
  res.status(201).json({
    success: true,
    message: 'Guidance session created successfully',
    session,
  });
});

// POST /api/admin/guidance/sessions/:id/messages
export const sendGuidanceMessage = asyncHandler(async (req, res) => {
  const { content, role, metadata } = req.body;
  if (!content?.trim()) {
    return res.status(400).json({ success: false, message: 'Message content is required' });
  }

  const message = await adminService.sendGuidanceMessage(req.params.id, {
    content: content.trim(),
    role: role || 'assistant',
    userId: req.user?.id || null,
    metadata: metadata || { author: req.user?.name || 'Venture Mentor' },
  });

  res.status(201).json({
    success: true,
    message: 'Guidance advice sent into session',
    guidanceMessage: message,
  });
});

// DELETE /api/admin/guidance/sessions/:id
export const deleteGuidanceSession = asyncHandler(async (req, res) => {
  const result = await adminService.deleteGuidanceSession(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Guidance session deleted successfully',
    ...result,
  });
});

// GET /api/admin/guidance/templates
export const getGuidanceTemplates = asyncHandler(async (_req, res) => {
  const templates = adminService.getGuidanceTemplates();
  res.status(200).json({
    success: true,
    total: templates.length,
    templates,
  });
});

