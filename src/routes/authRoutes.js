// src/routes/authRoutes.js

import express from 'express';
import {
  register, login, getMe, signOut,
  googleAuth, getGoogleAuthUrl, googleCallback,
  registerValidators, loginValidators,
} from '../controllers/authController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = express.Router();

// Public routes
router.post('/register', registerValidators, validate, register);
router.post('/login',    loginValidators,    validate, login);

// Direct Google OAuth 2.0 routes (without Supabase Auth)
router.post('/google',            googleAuth);
router.get('/google/url',         getGoogleAuthUrl);
router.get('/google/callback',    googleCallback);

// Protected routes
router.get('/me',      protect, getMe);
router.post('/signout', optionalAuth, signOut);

export default router;
