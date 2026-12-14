// src/routes/userRoutes.js
// User profile & people directory routes (Navbar profile + People tab + ProfileSettingsView)

import express from 'express';
import {
  getUsers,
  getUserById,
  getUserFollowers,
  getUserFollowing,
  getMe,
  updateProfile,
  changePassword,
  getNotifications,
  markAllNotificationsRead,
  joinWaitlist,
  toggleFollowUser,
} from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Waitlist subscription (PeopleView)
router.post('/waitlist', joinWaitlist);

// Own profile — protected with dev fallback
router.get('/me',                          protect, getMe);
router.put('/me',                          protect, updateProfile);
router.patch('/me',                        protect, updateProfile);
router.patch('/profile',                   protect, updateProfile);
router.patch('/me/password',               protect, changePassword);
router.get('/me/notifications',            protect, getNotifications);
router.patch('/me/notifications/read-all', protect, markAllNotificationsRead);

// People directory & Real Follow system — public
router.get('/',              getUsers);
router.get('/:id/followers', getUserFollowers);
router.get('/:id/following', getUserFollowing);
router.get('/:id',           getUserById);
router.post('/:id/follow',   toggleFollowUser);
router.delete('/:id/follow', toggleFollowUser);

export default router;
