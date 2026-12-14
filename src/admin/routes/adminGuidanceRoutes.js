// src/admin/routes/adminGuidanceRoutes.js
// Admin routes for Founder Guidance & Build Co-Pilot Sessions

import express from 'express';
import {
  getGuidanceSessions,
  getGuidanceSessionById,
  createGuidanceSession,
  sendGuidanceMessage,
  deleteGuidanceSession,
  getGuidanceTemplates,
} from '../controllers/adminGuidanceController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/sessions', getGuidanceSessions);
router.post('/sessions', createGuidanceSession);
router.get('/sessions/:id', getGuidanceSessionById);
router.post('/sessions/:id/messages', sendGuidanceMessage);
router.delete('/sessions/:id', deleteGuidanceSession);
router.get('/templates', getGuidanceTemplates);

export default router;

