// src/routes/applicationRoutes.js
// Dedicated route for ApplicationModal.jsx

import express from 'express';
import {
  submitApplication,
  getApplicationStatus,
  updateApplicationStatus,
} from '../controllers/applicationController.js';
import { uploadResume } from '../middleware/upload.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.post('/:opportunityId', optionalAuth, uploadResume, submitApplication);
router.get('/:opportunityId/status', getApplicationStatus);
router.patch('/:appId/status', optionalAuth, updateApplicationStatus);

export default router;
