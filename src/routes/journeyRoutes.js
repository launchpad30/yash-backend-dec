// src/routes/journeyRoutes.js
// Dedicated route for MyJourneyView.jsx — 4-Week Accelerator Roadmap & Weekly Tasks & AI Founder Guidance

import express from 'express';
import {
  getJourneyTasks,
  getCurrentMission,
  getJourneyStats,
  submitMission,
  loadNextTask,
  getGuidanceHistory,
  askGuidanceAI,
  clearGuidanceHistory,
  getGuidanceTemplates,
  saveGuidanceMessageRoute,
  uploadJourneyAttachment,
  getJourneySubmissionsRoute,
} from '../controllers/journeyController.js';
import { optionalAuth } from '../middleware/auth.js';
import { uploadJourneyMedia } from '../middleware/upload.js';

const router = express.Router();

// 4-Week Accelerator Roadmap & Deliverables (with optionalAuth to identify founder session)
router.get('/tasks',       optionalAuth, getJourneyTasks);
router.get('/mission',     optionalAuth, getCurrentMission);
router.get('/stats',       optionalAuth, getJourneyStats);
router.get('/submissions', optionalAuth, getJourneySubmissionsRoute);
router.post('/upload',     optionalAuth, uploadJourneyMedia.single('file'), uploadJourneyAttachment);
router.post('/submit',     optionalAuth, submitMission);
router.post('/next-task',  optionalAuth, loadNextTask);

// AI Founder Guidance & Build Co-Pilot (ChatGPT-style)
router.get('/guidance/history',   optionalAuth, getGuidanceHistory);
router.post('/guidance/chat',     optionalAuth, askGuidanceAI);
router.post('/guidance/ask',      optionalAuth, askGuidanceAI);
router.post('/guidance/clear',    optionalAuth, clearGuidanceHistory);
router.get('/guidance/templates', getGuidanceTemplates);
router.post('/guidance/save-message', optionalAuth, saveGuidanceMessageRoute);
router.post('/guidance/save-search',  optionalAuth, saveGuidanceMessageRoute);

export default router;
