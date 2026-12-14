// src/admin/routes/adminMentoringRoutes.js
// Admin routes for 1:1 Mentoring Sessions, Conversations & Chat Management

import express from 'express';
import {
  getMentoringConversations,
  getMentoringMessages,
  createMentoringSession,
  sendMentoringMessage,
  updateMentoringSession,
  deleteMentoringSession,
} from '../controllers/adminMentoringController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/conversations', getMentoringConversations);
router.post('/conversations', createMentoringSession);
router.get('/conversations/:id/messages', getMentoringMessages);
router.post('/conversations/:id/messages', sendMentoringMessage);
router.patch('/conversations/:id', updateMentoringSession);
router.delete('/conversations/:id', deleteMentoringSession);

export default router;

