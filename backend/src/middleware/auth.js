import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

export function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role, branch: user.branch, email: user.email },
    process.env.JWT_SECRET || 'tractorops_dev_secret',
    { expiresIn: '24h' }
  );
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required. Please log in.' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'tractorops_dev_secret');
    const user = await User.findById(decoded.id).select('-passwordHash');
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Account inactive or not found.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied for role '${req.user.role}'. Required: ${allowedRoles.join(', ')}`,
      });
    }
    next();
  };
}
