// src/admin/routes/adminAuthRoutes.js
// Admin-specific login route — validates email+password and enforces admin role

import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from '../../config/supabase.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

const router = express.Router();

const ADMIN_ROLES = ['admin', 'superadmin', 'Admin', 'Superadmin'];
const JWT_SECRET = process.env.JWT_SECRET || 'launchpad_super_secret_jwt_key_2026';
const ADMIN_SECRET = process.env.ADMIN_SECRET_KEY || 'launchpad-admin-secret-2026';

const signToken = (id) =>
  jwt.sign({ id }, JWT_SECRET, { expiresIn: '7d' });

// POST /api/admin/auth/login
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required.' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Super-admin master credential (env-driven or hardcoded default)
  const masterEmail = (process.env.ADMIN_EMAIL || 'admin@launchpad.build').toLowerCase();
  const masterPassword = process.env.ADMIN_PASSWORD || 'Launchpad@2026';

  if (normalizedEmail === masterEmail && password === masterPassword) {
    const token = jwt.sign(
      { id: '00000000-0000-0000-0000-000000000001', role: 'Superadmin', isAdmin: true },
      JWT_SECRET,
      { expiresIn: '7d' },
    );
    return res.status(200).json({
      success: true,
      message: 'Admin signed in successfully',
      token,
      adminKey: ADMIN_SECRET,
      user: {
        id: '00000000-0000-0000-0000-000000000001',
        name: 'Super Admin',
        email: masterEmail,
        role: 'Superadmin',
        isAdmin: true,
      },
    });
  }

  // Look up user in DB
  const user = await db.getUserByEmail(normalizedEmail);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  }

  // Check role
  const role = (user.role || '').toLowerCase();
  if (!ADMIN_ROLES.map((r) => r.toLowerCase()).includes(role)) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. This account does not have admin privileges.',
    });
  }

  // Verify password
  const hash = user.password_hash || user.passwordHash;
  if (hash) {
    const isMatch = await bcrypt.compare(password, hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
  }

  const token = signToken(user.id);
  return res.status(200).json({
    success: true,
    message: 'Admin signed in successfully',
    token,
    adminKey: ADMIN_SECRET,
    user: {
      id: user.id,
      name: user.name || user.fullName || user.email,
      email: user.email,
      role: user.role,
      isAdmin: true,
    },
  });
}));

// POST /api/admin/auth/logout  (stateless — client just drops the token)
router.post('/logout', (req, res) => {
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});

export default router;
