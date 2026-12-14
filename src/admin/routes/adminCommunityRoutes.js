// src/admin/routes/adminCommunityRoutes.js
// Admin routes for Community Posts Moderation & Announcements

import express from 'express';
import {
  getCommunityPosts,
  getCommunityPostById,
  createCommunityPost,
  updateCommunityPost,
  togglePostStatus,
  deleteCommunityPost,
} from '../controllers/adminCommunityController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/posts', getCommunityPosts);
router.post('/posts', createCommunityPost);
router.get('/posts/:id', getCommunityPostById);
router.put('/posts/:id', updateCommunityPost);
router.patch('/posts/:id/moderate', togglePostStatus);
router.delete('/posts/:id', deleteCommunityPost);

export default router;

