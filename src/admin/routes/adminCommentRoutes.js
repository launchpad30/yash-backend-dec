// src/admin/routes/adminCommentRoutes.js
// Admin routes for Community Comments Moderation & Official Replies

import express from 'express';
import {
  getComments,
  createComment,
  deleteComment,
} from '../controllers/adminCommentController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/', getComments);
router.post('/', createComment);
router.delete('/:id', deleteComment);

export default router;

