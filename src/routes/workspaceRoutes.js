// src/routes/workspaceRoutes.js
// Dedicated route for MyWorkspaceView.jsx

import express from 'express';
import {
  getWorkspaceData,
  publishOpportunity,
  updateWorkspaceApplicantStatus,
  withdrawApplication,
  toggleSavedJob,
} from '../controllers/workspaceController.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/',                                             optionalAuth, getWorkspaceData);
router.post('/opportunities',                               optionalAuth, publishOpportunity);
router.patch('/opportunities/:id/applicants/:appId/status', optionalAuth, updateWorkspaceApplicantStatus);
router.delete('/applications/:id',                          optionalAuth, withdrawApplication);
router.post('/saved/:id',                                   optionalAuth, toggleSavedJob);

export default router;
