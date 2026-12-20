import express from 'express';
import bcrypt from 'bcryptjs';
import { User, AuditLog } from '../models/index.js';
import { requireAuth, requireRoles, signToken } from '../middleware/auth.js';
import { nowTimestamp } from '../utils/fraudEngine.js';

const router = express.Router();

function publicUser(u) {
  return {
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
    branch: u.branch,
    phone: u.phone,
    active: u.active,
  };
}

async function logAuthEvent(user, action, severity = 'info') {
  const count = await AuditLog.countDocuments();
  await AuditLog.create({
    id: `LOG-${String(count + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
    ts: nowTimestamp(),
    role: user.role === 'owner' ? 'Owner (Admin)' : `${user.role.toUpperCase()} (${user.name})`,
    branch: user.branch,
    module: 'Authentication',
    action,
    severity,
  });
}

// Separate OWNER / ADMIN login endpoint — strictly rejects non-owner accounts
router.post('/owner/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.active) return res.status(401).json({ error: 'Invalid credentials.' });

    if (user.role !== 'owner') {
      await logAuthEvent(user, `Blocked office staff (${user.email}) from Owner Admin login portal.`, 'warning');
      return res.status(403).json({
        error: 'Access denied! Ye sirf Owner/Admin login hai. Office staff please use Office Portal.',
      });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid password.' });

    await logAuthEvent(user, `Owner signed into Admin Command Center (${user.email}).`, 'info');
    return res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Separate OFFICE STAFF login endpoint — strictly rejects owner accounts
router.post('/office/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.active) return res.status(401).json({ error: 'Invalid credentials or deactivated account.' });

    if (user.role === 'owner') {
      return res.status(403).json({
        error: 'Owner account please use the Owner / Admin Portal login.',
      });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid password.' });

    await logAuthEvent(user, `Office staff logged in (${user.email} · Branch ${user.branch}).`, 'info');
    return res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Validate current JWT session
router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: publicUser(req.user) });
});

// Owner-only: List all users
router.get('/users', requireAuth, requireRoles('owner'), async (_req, res) => {
  const users = await User.find().sort({ role: 1, branch: 1 });
  return res.json({ users: users.map(publicUser) });
});

// Owner-only: Create a new Office staff account
router.post('/users', requireAuth, requireRoles('owner'), async (req, res) => {
  try {
    const { name, email, password, role, branch, phone } = req.body || {};
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Name, email, password, and role are required.' });
    }
    if (!['manager', 'accountant', 'storekeeper', 'mechanic'].includes(role)) {
      return res.status(400).json({ error: 'Office staff role must be manager, accountant, storekeeper, or mechanic.' });
    }
    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) return res.status(409).json({ error: 'Email already registered.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      name,
      email: String(email).toLowerCase().trim(),
      passwordHash,
      role,
      branch: branch || 'HQ',
      phone: phone || '',
      active: true,
    });

    await logAuthEvent(req.user, `Owner created office account: ${created.name} (${created.role}, ${created.branch}).`, 'info');
    return res.status(201).json({ user: publicUser(created) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Owner-only: Toggle staff account active/disabled (instant access revocation!)
router.patch('/users/:id/toggle', requireAuth, requireRoles('owner'), async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.role === 'owner') return res.status(400).json({ error: 'Cannot deactivate Owner account.' });

  target.active = !target.active;
  await target.save();
  await logAuthEvent(req.user, `Owner ${target.active ? 'REACTIVATED' : 'REVOKED ACCESS'} for ${target.name} (${target.email}).`, target.active ? 'info' : 'warning');
  return res.json({ user: publicUser(target) });
});

export default router;
