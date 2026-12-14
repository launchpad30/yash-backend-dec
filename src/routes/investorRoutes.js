// src/routes/investorRoutes.js
// Authenticated investor portfolio / interest list & dropdown access gating (F2)

import express from 'express';
import { getMyInvestorInterests } from '../controllers/investorController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.get('/interests', protect, getMyInvestorInterests);

export default router;
