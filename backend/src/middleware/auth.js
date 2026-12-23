import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

const USER_CACHE_TTL_MS = 10 * 1000;
const authUserCache = new Map();

export function invalidateAuthCache(userId) {
  if (userId) authUserCache.delete(String(userId));
}

export function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role, branch: user.branch, email: user.email },
    process.env.JWT_SECRET || 'tractorops_dev_secret',
    { expiresIn: '12h' }
  );
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required. Please log in.' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'tractorops_dev_secret');
    const cacheKey = String(decoded.id);
    const cached = authUserCache.get(cacheKey);
    let user = cached && cached.expiresAt > Date.now() ? cached.user : null;

    if (!user) {
      user = await User.findById(decoded.id).select('-passwordHash');
      if (user && user.active) {
        authUserCache.set(cacheKey, { user, expiresAt: Date.now() + USER_CACHE_TTL_MS });
      }
    }
    if (!user || !user.active) {
      authUserCache.delete(cacheKey);
      return res.status(401).json({ error: 'Account inactive or not found.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired (12h limit). Please log in again.' });
  }
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Access denied for this action.',
      });
    }
    next();
  };
}
