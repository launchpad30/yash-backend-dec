// src/routes/orgRoutes.js
// Organization profile lookup (D3: handle slug / id) and invest-interest routes (F2)

import express from 'express';
import {
  getOrgByKey,
  expressOrgInterest,
  getOrgInterestStatus,
} from '../controllers/investorController.js';
import { protect, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/:orgKey', getOrgByKey);
router.get('/:orgId/invest-interest', optionalAuth, getOrgInterestStatus);
router.post('/:orgId/invest-interest', protect, expressOrgInterest);

export default router;
