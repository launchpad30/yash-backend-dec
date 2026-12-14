// src/routes/ideaRoutes.js
// Dedicated route for SubmitIdeaView.jsx (5-Chapter Founder Application)

import express from 'express';
import {
  submitIdea,
  saveDraft,
  getIdeas,
  getIdeaById,
  updateIdeaStatus,
} from '../controllers/ideaController.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(optionalAuth);

router.get('/',            getIdeas);
router.post('/',           submitIdea);
router.post('/draft',      saveDraft);
router.get('/:id',         getIdeaById);
router.patch('/:id/status', updateIdeaStatus);

export default router;
