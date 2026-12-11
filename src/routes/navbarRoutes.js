// src/routes/navbarRoutes.js
// Dedicated route for Navbar.jsx

import express from 'express';
import {
  getCurrentUser,
  getNotifications,
  getNavCounts,
  signOut,
} from '../controllers/navbarController.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(optionalAuth);

router.get('/me',            getCurrentUser);
router.get('/notifications', getNotifications);
router.get('/counts',        getNavCounts);
router.post('/signout',      signOut);

export default router;
