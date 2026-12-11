// src/admin/routes/adminJourneyRoutes.js
// Admin routes for Journey Management, 30-Day Task Breakdown, Submissions Evaluation & Stats

import express from 'express';
import {
  // 4 Sprint Roadmap Tasks
  getJourneyTasks,
  getJourneyTaskById,
  createJourneyTask,
  updateJourneyTask,
  deleteJourneyTask,
  // 30 Daily Subtasks
  getJourneySubtasks,
  getJourneySubtaskById,
  createJourneySubtask,
  updateJourneySubtask,
  deleteJourneySubtask,
  // Proof of Work Submissions
  getJourneySubmissions,
  getJourneySubmissionById,
  evaluateJourneySubmission,
  deleteJourneySubmission,
  // Stats
  getJourneyStatsList,
  updateJourneyStats,
} from '../controllers/adminJourneyController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

// Roadmap Sprint Tasks
router.get('/tasks', getJourneyTasks);
router.post('/tasks', createJourneyTask);
router.get('/tasks/:id', getJourneyTaskById);
router.put('/tasks/:id', updateJourneyTask);
router.delete('/tasks/:id', deleteJourneyTask);

// Daily Missions / 30-Day Task Breakdown
router.get('/subtasks', getJourneySubtasks);
router.post('/subtasks', createJourneySubtask);
router.get('/subtasks/:id', getJourneySubtaskById);
router.put('/subtasks/:id', updateJourneySubtask);
router.delete('/subtasks/:id', deleteJourneySubtask);

// Founder Submissions Evaluation
router.get('/submissions', getJourneySubmissions);
router.get('/submissions/:id', getJourneySubmissionById);
router.patch('/submissions/:id/evaluate', evaluateJourneySubmission);
router.delete('/submissions/:id', deleteJourneySubmission);

// Cohort Journey Stats
router.get('/stats', getJourneyStatsList);
router.put('/stats/:userId', updateJourneyStats);

export default router;

