// src/admin/controllers/adminDashboardController.js
// Admin controller for Aggregated Platform Overview & Metrics

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/dashboard/overview
export const getDashboardOverview = asyncHandler(async (_req, res) => {
  const overview = await adminService.getDashboardOverview();
  res.status(200).json({
    success: true,
    overview,
  });
});

