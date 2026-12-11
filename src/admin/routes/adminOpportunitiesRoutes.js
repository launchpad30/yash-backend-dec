// src/admin/routes/adminOpportunitiesRoutes.js
// Admin routes for Opportunities Tracking & Applicants Management

import express from 'express';
import {
  getOpportunities,
  getOpportunityById,
  createOpportunity,
  updateOpportunity,
  deleteOpportunity,
  getApplicants,
  getApplicantById,
  updateApplicantStatus,
} from '../controllers/adminOpportunitiesController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

// Applicants (declared before /:id so they are not shadowed)
router.get('/applicants/all', getApplicants);
router.get('/applicants/:id', getApplicantById);
router.patch('/applicants/:id/status', updateApplicantStatus);

// Opportunities
router.get('/', getOpportunities);
router.post('/', createOpportunity);
router.get('/:id', getOpportunityById);
router.put('/:id', updateOpportunity);
router.delete('/:id', deleteOpportunity);

export default router;

