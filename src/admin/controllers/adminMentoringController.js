// src/admin/controllers/adminMentoringController.js
// Admin controller for 1:1 Mentoring Sessions, Conversations & Chat Management

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/mentoring/conversations
export const getMentoringConversations = asyncHandler(async (req, res) => {
  const { isActive, search } = req.query;
  const conversations = await adminService.getMentoringConversations({ isActive, search });
  res.status(200).json({
    success: true,
    total: conversations.length,
    conversations,
  });
});

// GET /api/admin/mentoring/conversations/:id/messages
export const getMentoringMessages = asyncHandler(async (req, res) => {
  const messages = await adminService.getMentoringMessages(req.params.id);
  res.status(200).json({
    success: true,
    total: messages.length,
    messages,
  });
});

// POST /api/admin/mentoring/conversations
export const createMentoringSession = asyncHandler(async (req, res) => {
  const { mentorId, menteeId, contextAnchor, subtitle, escrowRoom, initialMessage } = req.body;
  const session = await adminService.createMentoringSession({
    mentorId,
    menteeId,
    contextAnchor,
    subtitle,
    escrowRoom,
    initialMessage,
    adminName: req.user?.name || 'Venture Mentor',
  });

  res.status(201).json({
    success: true,
    message: '1:1 Mentoring session created successfully',
    session,
  });
});

// POST /api/admin/mentoring/conversations/:id/messages
export const sendMentoringMessage = asyncHandler(async (req, res) => {
  const { text, senderName, sender_name } = req.body;
  if (!text?.trim()) {
    return res.status(400).json({ success: false, message: 'Message text is required' });
  }

  const message = await adminService.sendMentoringMessage(req.params.id, {
    senderId: req.user?.id || null,
    senderName: senderName || sender_name || req.user?.name || 'Mentor Admin',
    text: text.trim(),
  });

  res.status(201).json({
    success: true,
    message: 'Message sent in 1:1 mentoring session',
    chatMessage: message,
  });
});

// PATCH /api/admin/mentoring/conversations/:id
export const updateMentoringSession = asyncHandler(async (req, res) => {
  const updated = await adminService.updateMentoringSession(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Mentoring session updated successfully',
    session: updated,
  });
});

// DELETE /api/admin/mentoring/conversations/:id
export const deleteMentoringSession = asyncHandler(async (req, res) => {
  const result = await adminService.deleteMentoringSession(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Mentoring session deleted successfully',
    ...result,
  });
});

