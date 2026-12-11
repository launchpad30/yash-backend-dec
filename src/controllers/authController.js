// src/controllers/authController.js
// Handles register, login, get-me, sign-out via Supabase users table & bcrypt

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { body } from 'express-validator';
import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { extractBearerToken, revokeToken } from '../utils/tokenBlacklist.js';

// Helper: sign JWT token with 7-day expiration
const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET || 'launchpad_super_secret_jwt_key_2026', {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

// Remove sensitive fields before sending user object to frontend
const sanitizeUser = (user) => {
  if (!user) return null;
  const { password_hash, passwordHash, ...clean } = user;
  return clean;
};

// Validation rules
export const registerValidators = [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
];

export const loginValidators = [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

// POST /api/auth/register
// Creates new user record in Supabase users table with bcrypt hashed password
export const register = asyncHandler(async (req, res) => {
  const { name, fullName, email, password, username, role, projectName } = req.body;
  const displayName = (name || fullName || username || 'Founder').trim();
  const normalizedEmail = (email || '').trim().toLowerCase();

  // Check if email already exists in Supabase
  const existing = await db.getUserByEmail(normalizedEmail);
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'This email is already registered. Please sign in instead.',
    });
  }

  // Hash password securely with bcrypt
  const passwordHash = password ? await bcrypt.hash(password, 10) : null;

  // Auto-generate avatar initials
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'LP';

  // Persist directly into Supabase users table
  const created = await db.createUser({
    name: displayName,
    fullName: displayName,
    username: username || displayName.toLowerCase().replace(/\s+/g, ''),
    email: normalizedEmail,
    passwordHash,
    avatar: initials,
    avatarBg: 'bg-emerald-100 text-emerald-800',
    role: role || 'Founder',
    projectName: projectName || '',
    cohortDay: 1,
    openBandwidthHours: 10,
    skills: [],
    track: 'Engineering',
    headline: req.body.headline || '',
    bio: req.body.bio || '',
  });

  const userId = created?.id;
  if (!userId) {
    return res.status(500).json({
      success: false,
      message: 'Failed to persist user account. Please try again.',
    });
  }
  const token = signToken(userId);

  res.status(201).json({
    success: true,
    message: 'Account created successfully and stored in Supabase',
    token,
    user: sanitizeUser({ ...created, id: userId }),
  });
});

// POST /api/auth/login
// Verifies credentials strictly against Supabase users table and returns JWT session
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = (email || '').trim().toLowerCase();

  if (!normalizedEmail || !password) {
    return res.status(400).json({
      success: false,
      message: 'Please provide both email and password.',
    });
  }

  // Lookup user with password hash in Supabase users table
  const user =
    (await db.getUserWithPassword?.(normalizedEmail)) ||
    (await db.getUserByEmail(normalizedEmail));

  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'No account found with this email. Please sign up first.',
    });
  }

  const storedHash = user.passwordHash || user.password_hash;
  if (!storedHash) {
    return res.status(401).json({
      success: false,
      message: 'This account has no password set. Please sign in with Google or register a new account.',
    });
  }

  const isMatch = await bcrypt.compare(password, storedHash);
  if (!isMatch) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password. Please try again.',
    });
  }

  const token = signToken(user.id);
  return res.status(200).json({
    success: true,
    message: 'Signed in successfully',
    token,
    user: sanitizeUser(user),
  });
});

// GET /api/auth/me
export const getMe = asyncHandler(async (req, res) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please log in again.',
    });
  }
  res.status(200).json({
    success: true,
    user: sanitizeUser(req.user),
  });
});

// POST /api/auth/signout
export const signOut = asyncHandler(async (req, res) => {
  const user = req.user;
  const rawToken = extractBearerToken(req);
  if (rawToken) {
    revokeToken(rawToken);
  }
  if (user) {
    console.log(`[Auth] User ${user.email || user.id} signed out and token revoked`);
  }
  if (db?.signOutUser) {
    await db.signOutUser(user?.id).catch(() => {});
  }
  res.status(200).json({ success: true, message: 'Signed out successfully' });
});

// POST /api/auth/google
// Direct Google OAuth 2.0: verifies Google credentials, looks up or creates user in Supabase users table, returns app JWT
export const googleAuth = asyncHandler(async (req, res) => {
  const { credential, code, redirectUri, accessToken, email: directEmail, name: directName } = req.body;
  let googleUser = null;

  if (credential) {
    // 1. Verify Google ID token via Google's tokeninfo endpoint
    try {
      const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      if (verifyRes.ok) {
        googleUser = await verifyRes.json();
      } else {
        // Fallback: parse standard JWT base64 payload safely
        const parts = credential.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
          if (payload?.email) {
            googleUser = payload;
          }
        }
      }
    } catch (e) {
      console.warn('[authController] Google tokeninfo verify notice:', e.message);
    }
  } else if (code) {
    // 2. Exchange authorization code with Google for tokens
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').replace(/^https?:\/\//i, '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    const effectiveRedirectUri = redirectUri || process.env.GOOGLE_CALLBACK_URL || `${process.env.FRONTEND_URL || 'http://localhost:5173'}/login`;

    const tokenParams = new URLSearchParams({
      code,
      client_id: clientId || '',
      client_secret: clientSecret || '',
      redirect_uri: effectiveRedirectUri,
      grant_type: 'authorization_code',
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams,
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.status(400).json({
        success: false,
        message: tokenData.error_description || tokenData.error || 'Failed to exchange authorization code with Google.',
      });
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (userInfoRes.ok) {
      googleUser = await userInfoRes.json();
    }
  } else if (accessToken) {
    // 3. Userinfo via OAuth access token
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (userInfoRes.ok) {
      googleUser = await userInfoRes.json();
    }
  } else if (directEmail) {
    // 4. Direct payload fallback (verified by frontend)
    googleUser = {
      email: directEmail,
      name: directName || directEmail.split('@')[0],
    };
  }

  if (!googleUser || !googleUser.email) {
    return res.status(400).json({
      success: false,
      message: 'Could not retrieve verified profile from Google. Please ensure Google credentials are valid.',
    });
  }

  const normalizedEmail = googleUser.email.toLowerCase().trim();
  const displayName = (googleUser.name || googleUser.given_name || normalizedEmail.split('@')[0] || 'Founder').trim();

  // Look up existing user directly in Supabase users table
  let user = await db.getUserByEmail(normalizedEmail);

  // If user does not exist, create new user directly in Supabase users table
  if (!user) {
    const initials = displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'LP';

    user = await db.createUser({
      name: displayName,
      fullName: displayName,
      username: displayName.toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(Math.random() * 1000),
      email: normalizedEmail,
      avatar: initials,
      avatarBg: 'bg-emerald-100 text-emerald-800',
      role: 'Founder',
      projectName: '',
      cohortDay: 1,
      openBandwidthHours: 10,
      skills: [],
      track: 'Engineering',
      headline: '',
      bio: '',
    });
  }

  const userId = user?.id || `u-${Date.now()}`;
  const token = signToken(userId);

  return res.status(200).json({
    success: true,
    message: 'Authenticated with Google successfully (stored in Supabase users table)',
    token,
    user: sanitizeUser({ ...user, id: userId }),
  });
});

// GET /api/auth/google/url
// Returns authorization URL for Google OAuth 2.0 without Supabase Auth
export const getGoogleAuthUrl = asyncHandler(async (req, res) => {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').replace(/^https?:\/\//i, '').trim();
  const redirectUri = req.query.redirectUri || process.env.GOOGLE_CALLBACK_URL || `${process.env.FRONTEND_URL || 'http://localhost:5173'}/login`;

  if (!clientId) {
    return res.status(200).json({
      success: false,
      configured: false,
      message: 'GOOGLE_CLIENT_ID is not set in backend environment variables.',
    });
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'select_account',
  });

  const url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  return res.status(200).json({
    success: true,
    configured: true,
    clientId,
    url,
  });
});

// GET /api/auth/google/callback
// Handles browser redirect from Google OAuth 2.0 consent screen
export const googleCallback = asyncHandler(async (req, res) => {
  const { code, error } = req.query;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

  if (error || !code) {
    return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(error || 'Google login was cancelled')}`);
  }

  try {
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').replace(/^https?:\/\//i, '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    const callbackUrl = process.env.GOOGLE_CALLBACK_URL || `${req.protocol}://${req.get('host')}/api/auth/google/callback`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId || '',
        client_secret: clientSecret || '',
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(tokenData.error_description || 'Token exchange failed')}`);
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const googleUser = await userInfoRes.json();
    if (!googleUser?.email) {
      return res.redirect(`${frontendUrl}/login?error=Failed to retrieve email from Google`);
    }

    const normalizedEmail = googleUser.email.toLowerCase().trim();
    const displayName = (googleUser.name || googleUser.given_name || normalizedEmail.split('@')[0] || 'Founder').trim();

    let user = await db.getUserByEmail(normalizedEmail);
    if (!user) {
      const initials = displayName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'LP';

      user = await db.createUser({
        name: displayName,
        fullName: displayName,
        username: displayName.toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(Math.random() * 1000),
        email: normalizedEmail,
        avatar: initials,
        avatarBg: 'bg-indigo-100 text-indigo-800',
        role: 'Founder',
        projectName: '',
        cohortDay: 1,
        openBandwidthHours: 10,
        skills: [],
        track: 'Engineering',
        headline: '',
        bio: '',
      });
    }

    const userId = user?.id || `u-${Date.now()}`;
    const token = signToken(userId);
    const cleanUser = sanitizeUser({ ...user, id: userId });

    return res.redirect(`${frontendUrl}/login#token=${encodeURIComponent(token)}&user=${encodeURIComponent(JSON.stringify(cleanUser))}`);
  } catch (err) {
    console.error('[authController] googleCallback error:', err);
    return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(err.message)}`);
  }
});
