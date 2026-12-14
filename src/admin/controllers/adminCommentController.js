// src/admin/controllers/adminCommentController.js
// Admin controller for Community Comments Moderation & Official Replies

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/comments
export const getComments = asyncHandler(async (req, res) => {
  const { postId, search } = req.query;
  const comments = await adminService.getComments({ postId, search });
  res.status(200).json({
    success: true,
    total: comments.length,
    comments,
  });
});

// POST /api/admin/comments
export const createComment = asyncHandler(async (req, res) => {
  const { postId, post_id, text, authorName, author_name } = req.body;
  const targetPostId = postId || post_id;
  if (!targetPostId || !text?.trim()) {
    return res.status(400).json({ success: false, message: 'postId and comment text are required' });
  }

  const comment = await adminService.createComment(targetPostId, {
    text: text.trim(),
    authorName: authorName || author_name || req.user?.name || 'Launchpad Moderator',
    authorId: req.user?.id || null,
  });

  res.status(201).json({
    success: true,
    message: 'Official moderator comment posted',
    comment,
  });
});

// DELETE /api/admin/comments/:id
export const deleteComment = asyncHandler(async (req, res) => {
  const result = await adminService.deleteComment(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Comment deleted successfully by moderator',
    ...result,
  });
});

