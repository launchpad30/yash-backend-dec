// src/admin/middleware/adminAuth.js
// Admin authentication and role verification middleware

import jwt from 'jsonwebtoken';
import { db, supabase } from '../../config/supabase.js';

const ADMIN_ROLES = ['admin', 'Admin', 'superadmin', 'Superadmin', 'Founder', 'founder'];
const ADMIN_SECRET = process.env.ADMIN_SECRET_KEY || 'launchpad-admin-secret-2026';

/**
 * Resolve user from token or API key
 */
async function resolveAdminUser(req) {
  // 1. Check API Key header
  const adminKey = req.headers['x-admin-key'] || req.headers['admin-api-key'];
  if (adminKey && adminKey === ADMIN_SECRET) {
    return {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'System Superadmin',
      email: 'admin@launchpad.build',
      role: 'Superadmin',
      isAdmin: true,
    };
  }

  // 2. Check Bearer Token
  let token;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }

  if (token && token !== 'null' && token !== 'undefined') {
    // Custom JWT
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'launchpad_super_secret_jwt_key_2026');
      if (decoded?.id) {
        const user = await db.getUserById(decoded.id);
        if (user) return user;
      }
    } catch {
      // Continue to Supabase Auth token check
    }

    // Supabase Auth token
    if (supabase) {
      try {
        const { data, error } = await supabase.auth.getUser(token);
        if (!error && data?.user) {
          const user = await db.getUserById(data.user.id);
          if (user) return user;
          return {
            id: data.user.id,
            name: data.user.user_metadata?.name || data.user.email?.split('@')[0] || 'Admin',
            email: data.user.email,
            role: data.user.user_metadata?.role || 'Admin',
          };
        }
      } catch (err) {
        console.warn('[AdminAuth] Supabase check notice:', err.message);
      }
    }
  }

  // 3. In development mode: allow graceful fallback admin session so testing and development flow smoothly
  if (process.env.NODE_ENV === 'development' || !process.env.NODE_ENV) {
    return {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Launchpad Admin',
      email: 'admin@launchpad.build',
      role: 'Admin',
      isAdmin: true,
      isDevFallback: true,
    };
  }

  return null;
}

/**
 * requireAdmin
 * Enforces admin or founder privileges
 */
export const requireAdmin = async (req, res, next) => {
  try {
    const user = await resolveAdminUser(req);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Admin authorization required. Please provide a valid admin token or x-admin-key header.',
      });
    }

    const role = (user.role || '').toLowerCase();
    const isAuthorized = ADMIN_ROLES.map((r) => r.toLowerCase()).includes(role) || user.isAdmin;

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: User role "${user.role}" does not have admin privileges.`,
      });
    }

    req.user = user;
    req.admin = user;
    next();
  } catch (err) {
    console.error('[AdminAuth Middleware Error]', err);
    res.status(500).json({ success: false, message: 'Server error during admin authentication' });
  }
};

/**
 * optionalAdmin
 * Attaches admin user if available, otherwise continues
 */
export const optionalAdmin = async (req, res, next) => {
  try {
    const user = await resolveAdminUser(req);
    req.user = user || null;
    req.admin = user || null;
    next();
  } catch {
    req.user = null;
    req.admin = null;
    next();
  }
};

