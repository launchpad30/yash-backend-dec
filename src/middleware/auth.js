import jwt from 'jsonwebtoken';
import { db, supabase } from '../config/supabase.js';
import { isTokenRevoked } from '../utils/tokenBlacklist.js';

/**
 * Helper to resolve user from token (either custom JWT or Supabase Auth access token)
 */
export async function resolveUserFromToken(token) {
  if (!token || token === 'null' || token === 'undefined') return null;
  if (isTokenRevoked(token)) return null;

  // 1. Try custom local JWT verify
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'launchpad_super_secret_jwt_key_2026');
    if (decoded?.id) {
      const user = await db.getUserById(decoded.id);
      if (user) return user;
    }
  } catch {
    // Fall through to Supabase token verify
  }

  // 2. Try Supabase Auth token verify
  if (supabase) {
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user) {
        const suUser = data.user;
        let user = await db.getUserById(suUser.id);
        if (!user && suUser.email) {
          user = await db.getUserByEmail(suUser.email);
        }
        if (!user) {
          const name = suUser.user_metadata?.full_name || suUser.user_metadata?.name || suUser.email?.split('@')[0] || 'Builder';
          user = {
            id: suUser.id,
            name,
            email: suUser.email,
            avatar: name.slice(0, 2).toUpperCase(),
            role: 'Builder',
          };
          try {
            await supabase.from('users').upsert({
              id: suUser.id,
              name,
              email: suUser.email,
              avatar: name.slice(0, 2).toUpperCase(),
              role: 'Builder',
              cohort_day: 1,
              skills: [],
              track: 'Engineering',
              is_bot: false,
            }, { onConflict: 'id' });
          } catch (upsertErr) {
            console.warn('[Auth] Public users upsert notice:', upsertErr.message);
          }
        }
        return user;
      }
    } catch (err) {
      console.warn('[Auth] Supabase token check exception:', err.message);
    }
  }

  return null;
}

/**
 * protect
 * Verifies Bearer JWT or Supabase Auth token. Rejects unauthenticated requests with 401 Unauthorized.
 */
export const protect = async (req, res, next) => {
  try {
    let token;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (token) {
      const user = await resolveUserFromToken(token);
      if (user) {
        req.user = user;
        return next();
      }
      return res.status(401).json({
        success: false,
        message: 'Session expired or invalid. Please log in again.',
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please log in to perform this action.',
    });
  } catch (err) {
    console.error('[Auth Middleware Error]', err.message);
    res.status(500).json({ success: false, message: 'Server error during authentication' });
  }
};

/**
 * optionalAuth
 * Attaches authenticated user if valid Bearer token is present, otherwise sets req.user = null.
 */
export const optionalAuth = async (req, res, next) => {
  try {
    let token;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (token) {
      const user = await resolveUserFromToken(token);
      req.user = user || null;
      return next();
    }

    req.user = null;
    next();
  } catch {
    req.user = null;
    next();
  }
};
