import express from 'express';
import {
  getCommunityPosts,
  getMyCommunityPosts,
  getCommunityMediaFile,
  createCommunityPost,
  updateCommunityPost,
  approveOrgPost,
  rejectOrgPost,
  uploadMedia,
  toggleLike,
  addComment,
  deletePost,
  triggerBotPost,
  seedBots,
  triggerDailyActivity,
  checkDailyActivityStatus,
  calibrateUserPreferences,
} from '../controllers/communityController.js';
import { uploadCommunityMedia } from '../middleware/upload.js';
import { protect, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/media/:filename', getCommunityMediaFile);
router.get('/me',              protect, getMyCommunityPosts);
router.get('/',                optionalAuth, getCommunityPosts);
router.post('/',              protect, createCommunityPost);
router.patch('/:id/approve',  protect, approveOrgPost);
router.patch('/:id/reject',   protect, rejectOrgPost);
router.patch('/:id',          protect, updateCommunityPost);
router.post('/upload',        protect, uploadCommunityMedia, uploadMedia);
router.post('/calibrate-preferences', optionalAuth, calibrateUserPreferences);
router.post('/telemetry/calibrate',   optionalAuth, calibrateUserPreferences);
router.post('/:id/like',      protect, toggleLike);
router.patch('/:id/like',     protect, toggleLike);
router.post('/:id/comments',  protect, addComment);
router.delete('/:id',         optionalAuth, deletePost);

// Bot automation endpoints
router.post('/bot/post',      triggerBotPost);
router.post('/bot/seed',      seedBots);
router.post('/daily-activity', triggerDailyActivity);
router.get('/daily-activity/status', checkDailyActivityStatus);

export default router;
