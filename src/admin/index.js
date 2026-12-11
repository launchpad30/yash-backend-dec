// src/admin/index.js
// Main entry point for the Launchpad 2.0 Admin Module

import adminRoutes from './routes/index.js';
export { adminService } from './services/adminService.js';
export { requireAdmin, optionalAdmin } from './middleware/adminAuth.js';

export default adminRoutes;

