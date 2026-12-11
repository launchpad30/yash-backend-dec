// src/admin/routes/adminIdeaRoutes.js
// Admin routes for Idea Evaluation & Founder Access Management

import express from 'express';
import {
  getIdeas,
  getIdeaById,
  updateIdeaStatus,
  grantFounderAccess,
  deleteIdea,
} from '../controllers/adminIdeaController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/', getIdeas);
router.get('/:id', getIdeaById);
router.patch('/:id/status', updateIdeaStatus);
router.post('/:id/grant-founder-access', grantFounderAccess);
router.delete('/:id', deleteIdea);

export default router;

