// src/admin/routes/adminDashboardRoutes.js
// Admin routes for Aggregated Platform Overview & Analytics

import express from 'express';
import { getDashboardOverview } from '../controllers/adminDashboardController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/overview', getDashboardOverview);

export default router;

