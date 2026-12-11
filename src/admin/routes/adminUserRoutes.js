// src/admin/routes/adminUserRoutes.js
// Admin routes for User Profile Management, Roles & Waitlist

import express from 'express';
import {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserRole,
  toggleUserBotStatus,
  deleteUser,
  getWaitlist,
  updateWaitlistStatus,
} from '../controllers/adminUserController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

// Waitlist (declared before /:id so it is not shadowed)
router.get('/waitlist/all', getWaitlist);
router.patch('/waitlist/:id/status', updateWaitlistStatus);

// Users
router.get('/', getUsers);
router.post('/', createUser);
router.get('/:id', getUserById);
router.put('/:id', updateUser);
router.patch('/:id/role', updateUserRole);
router.patch('/:id/bot-status', toggleUserBotStatus);
router.delete('/:id', deleteUser);

export default router;

