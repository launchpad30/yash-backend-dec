// src/admin/controllers/adminCommunityController.js
// Admin controller for Community Posts Moderation & Announcements

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/community/posts
export const getCommunityPosts = asyncHandler(async (req, res) => {
  const { type, isActive, search, is_bot, isBot } = req.query;
  const isBotFilter = is_bot !== undefined ? is_bot : isBot;
  const posts = await adminService.getCommunityPosts({ type, isActive, search, is_bot: isBotFilter });
  res.status(200).json({
    success: true,
    total: posts.length,
    posts,
  });
});

// GET /api/admin/community/posts/:id
export const getCommunityPostById = asyncHandler(async (req, res) => {
  const post = await adminService.getCommunityPostById(req.params.id);
  if (!post) {
    return res.status(404).json({ success: false, message: 'Community post not found' });
  }
  res.status(200).json({ success: true, post });
});

// POST /api/admin/community/posts
export const createCommunityPost = asyncHandler(async (req, res) => {
  const { title, content } = req.body;
  if (!title || !content) {
    return res.status(400).json({ success: false, message: 'Title and content are required' });
  }

  const post = await adminService.createCommunityPost({
    ...req.body,
    author_id: req.user?.id || req.body.author_id || null,
    author_name: req.user?.name || req.body.author_name || 'Launchpad Team',
    author_role: req.user?.role || req.body.author_role || 'Venture Operations',
  });

  res.status(201).json({
    success: true,
    message: 'Admin community post / announcement published',
    post,
  });
});

// PUT /api/admin/community/posts/:id
export const updateCommunityPost = asyncHandler(async (req, res) => {
  const updated = await adminService.updateCommunityPost(req.params.id, req.body);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Community post not found' });
  }
  res.status(200).json({
    success: true,
    message: 'Community post updated successfully',
    post: updated,
  });
});

// PATCH /api/admin/community/posts/:id/moderate
export const togglePostStatus = asyncHandler(async (req, res) => {
  const { is_active, isActive } = req.body;
  const targetStatus = is_active !== undefined ? is_active : isActive;
  const updated = await adminService.togglePostActiveStatus(req.params.id, targetStatus);
  res.status(200).json({
    success: true,
    message: `Post ${targetStatus ? 'activated/unhidden' : 'moderated/hidden'} successfully`,
    post: updated,
  });
});

// DELETE /api/admin/community/posts/:id
export const deleteCommunityPost = asyncHandler(async (req, res) => {
  const result = await adminService.deleteCommunityPost(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Post and linked comments deleted successfully',
    ...result,
  });
});

