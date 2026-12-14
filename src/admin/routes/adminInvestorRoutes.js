// src/admin/routes/adminInvestorRoutes.js
// Admin routes for Investor Interest approvals (pending -> approved | rejected)

import express from 'express';
import {
  listAdminInvestorInterests,
  updateAdminInvestorInterestStatus,
} from '../controllers/adminInvestorController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/', listAdminInvestorInterests);
router.patch('/:id/status', updateAdminInvestorInterestStatus);

export default router;
