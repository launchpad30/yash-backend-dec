// src/utils/tokenBlacklist.js
// Lightweight persisted JWT revocation list so signed-out tokens cannot be reused.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const STORE_FILE = path.join(process.cwd(), 'data', 'revoked_tokens.json');
const revokedMap = new Map(); // tokenHash -> expMs

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function pruneExpired() {
  const now = Date.now();
  let changed = false;
  for (const [hash, expMs] of revokedMap.entries()) {
    if (expMs <= now) {
      revokedMap.delete(hash);
      changed = true;
    }
  }
  return changed;
}

function loadFromDisk() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const now = Date.now();
      for (const [hash, expMs] of Object.entries(parsed)) {
        if (typeof expMs === 'number' && expMs > now) {
          revokedMap.set(hash, expMs);
        }
      }
    }
  } catch (err) {
    console.warn('[TokenBlacklist] Load notice:', err.message);
  }
}

function persistToDisk() {
  try {
    pruneExpired();
    if (!fs.existsSync(path.dirname(STORE_FILE))) {
      fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(Object.fromEntries(revokedMap), null, 2), 'utf8');
  } catch (err) {
    console.warn('[TokenBlacklist] Persist notice:', err.message);
  }
}

loadFromDisk();

export function extractBearerToken(req) {
  const authHeader = req?.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1]?.trim();
    if (token && token !== 'null' && token !== 'undefined') {
      return token;
    }
  }
  return null;
}

export function revokeToken(token) {
  if (!token || token === 'null' || token === 'undefined') return false;
  let expMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
  try {
    const decoded = jwt.decode(token);
    if (decoded && typeof decoded === 'object' && typeof decoded.exp === 'number') {
      expMs = decoded.exp * 1000;
    }
  } catch {
    // Use default TTL
  }
  revokedMap.set(hashToken(token), expMs);
  persistToDisk();
  return true;
}

export function isTokenRevoked(token) {
  if (!token) return false;
  pruneExpired();
  return revokedMap.has(hashToken(token));
}
