// src/routes/opportunityRoutes.js
// Dedicated route for OpportunitiesView.jsx

import express from 'express';
import {
  getOpportunities,
  getOpportunityById,
  createOpportunity,
  updateOpportunity,
  deleteOpportunity,
  updateApplicantStatus,
} from '../controllers/opportunityController.js';
import { optionalAuth } from '../middleware/auth.js';
import { uploadResume } from '../middleware/upload.js';

const router = express.Router();

router.get('/', getOpportunities);
router.get('/:id', getOpportunityById);
router.post('/', optionalAuth, uploadResume, createOpportunity);
router.patch('/:id', optionalAuth, updateOpportunity);
router.delete('/:id', optionalAuth, deleteOpportunity);
router.patch('/:id/applicants/:appId/status', optionalAuth, updateApplicantStatus);

export default router;
