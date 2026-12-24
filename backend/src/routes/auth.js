import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { User, AuditLog, OtpReset } from '../models/index.js';
import { requireAuth, requireRoles, signToken, invalidateAuthCache } from '../middleware/auth.js';
import { nowTimestamp } from '../utils/fraudEngine.js';
import { sendAdminOtpEmail } from '../utils/mailer.js';

const router = express.Router();

function publicUser(u, includeSecret = false) {
  const out = {
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
    branch: u.branch,
    phone: u.phone,
    active: u.active,
  };
  if (includeSecret && u.role !== 'owner') {
    out.visiblePassword = u.encryptedPassword || '';
  }
  return out;
}

function logAuthEvent(user, action, severity = 'info') {
  void AuditLog.create({
    id: `LOG-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`,
    ts: nowTimestamp(),
    role: user.role === 'owner' ? 'Owner (Admin)' : `${user.role.toUpperCase()} (${user.name})`,
    branch: user.branch,
    module: 'Authentication',
    action,
    severity,
  }).catch((err) => console.error('[AuthAudit]', err.message));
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

// Admin Forgot Password Step 1: Generate 6-digit OTP & send email via Nodemailer
router.post('/owner/forgot-password', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
    if (!cleanEmail) return res.status(400).json({ error: 'Admin email is required.' });

    const user = await User.findOne({ email: cleanEmail, role: 'owner', active: true });
    if (!user) {
      return res.status(404).json({ error: 'No active Owner/Admin account found with this email.' });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await OtpReset.deleteMany({ email: cleanEmail });
    await OtpReset.create({ email: cleanEmail, otpHash, expiresAt, verified: false, attempts: 0 });

    const mailResult = await sendAdminOtpEmail({ to: cleanEmail, name: user.name, otp });
    await logAuthEvent(user, `Admin password reset OTP dispatched to ${cleanEmail} via Nodemailer.`, 'warning');

    return res.json({
      ok: true,
      message: mailResult.isTest
        ? 'OTP email generated via Nodemailer test inbox (configure SMTP_USER/SMTP_PASS in .env for Gmail delivery).'
        : `6-digit verification OTP sent to ${cleanEmail}.`,
      previewUrl: mailResult.previewUrl || null,
    });
  } catch (err) {
    return res.status(500).json({ error: `Failed to send OTP email: ${err.message}` });
  }
});

// Admin Forgot Password Step 2: Verify 6-digit Email OTP
router.post('/owner/verify-otp', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
    const otp = String(req.body?.otp || '').trim();
    if (!cleanEmail || !otp) return res.status(400).json({ error: 'Email and 6-digit OTP are required.' });

    const record = await OtpReset.findOne({ email: cleanEmail }).sort({ createdAt: -1 });
    if (!record) return res.status(400).json({ error: 'No OTP request found. Please request a new OTP.' });
    if (record.expiresAt < new Date()) {
      await OtpReset.deleteMany({ email: cleanEmail });
      return res.status(400).json({ error: 'OTP expired. Please request a new OTP.' });
    }
    if (record.attempts >= 5) {
      await OtpReset.deleteMany({ email: cleanEmail });
      return res.status(429).json({ error: 'Too many invalid OTP attempts. Please request a new OTP.' });
    }

    const match = await bcrypt.compare(otp, record.otpHash);
    if (!match) {
      record.attempts += 1;
      await record.save();
      return res.status(400).json({ error: 'Invalid OTP. Please check your email and try again.' });
    }

    record.verified = true;
    await record.save();
    return res.json({ ok: true, message: 'Email OTP verified! Now enter your new password.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Admin Forgot Password Step 3: Update Admin Password after OTP Verification
router.post('/owner/reset-password', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
    const otp = String(req.body?.otp || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!cleanEmail || !otp || newPassword.length < 6) {
      return res.status(400).json({ error: 'Email, verified OTP, and a new password (min 6 chars) are required.' });
    }

    const record = await OtpReset.findOne({ email: cleanEmail }).sort({ createdAt: -1 });
    if (!record || !record.verified || record.expiresAt < new Date()) {
      return res.status(400).json({ error: 'OTP not verified or expired. Please verify OTP first.' });
    }

    const match = await bcrypt.compare(otp, record.otpHash);
    if (!match) return res.status(400).json({ error: 'Invalid OTP token.' });

    const user = await User.findOne({ email: cleanEmail, role: 'owner', active: true });
    if (!user) return res.status(404).json({ error: 'Owner account not found.' });

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();
    await OtpReset.deleteMany({ email: cleanEmail });

    await logAuthEvent(user, `Owner password successfully updated after Email OTP verification (${cleanEmail}).`, 'warning');
    return res.json({ ok: true, message: 'Password updated successfully! Please sign in with your new password.' });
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

// Owner-only: List all users (including decrypted staff password for Admin Staff & Access control)
router.get('/users', requireAuth, requireRoles('owner'), async (_req, res) => {
  const users = await User.find().sort({ role: 1, branch: 1 });
  return res.json({ users: users.map((u) => publicUser(u, true)) });
});

// Owner-only: Create a new Office staff account
router.post('/users', requireAuth, requireRoles('owner'), async (req, res) => {
  try {
    const { name, email, password, role, branch, phone } = req.body || {};
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Name, email, password, and role are required.' });
    }
    if (!['manager', 'accountant', 'storekeeper', 'parts_manager', 'customer_support'].includes(role)) {
      return res.status(400).json({ error: 'Office staff role must be manager, accountant, storekeeper, parts_manager, or customer_support.' });
    }
    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) return res.status(409).json({ error: 'Email already registered.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      name,
      email: String(email).toLowerCase().trim(),
      passwordHash,
      encryptedPassword: password,
      role,
      branch: branch || 'HQ',
      phone: phone || '',
      active: true,
    });

    await logAuthEvent(req.user, `Owner created office account: ${created.name} (${created.role}, ${created.branch}).`, 'info');
    return res.status(201).json({ user: publicUser(created, true) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Owner-only: Reset any staff member's password
router.patch('/users/:id/reset-password', requireAuth, requireRoles('owner'), async (req, res) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'Staff user not found.' });
    if (target.role === 'owner') return res.status(400).json({ error: 'Use Admin OTP reset for Owner password.' });

    const newPassword = String(req.body?.newPassword || '').trim();
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    target.passwordHash = await bcrypt.hash(newPassword, 10);
    target.encryptedPassword = newPassword;
    await target.save();
    invalidateAuthCache(target._id);

    logAuthEvent(req.user, `Admin reset login password for staff ${target.name} (${target.email}).`, 'warning');
    return res.json({ user: publicUser(target, true) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Owner-only: Edit a staff account's name, email, role, branch, or phone
router.patch('/users/:id', requireAuth, requireRoles('owner'), async (req, res) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    const { name, email, role, branch, phone } = req.body || {};
    if (name !== undefined && String(name).trim()) target.name = String(name).trim();
    if (phone !== undefined) target.phone = String(phone).trim();
    if (target.role !== 'owner') {
      if (email !== undefined && String(email).trim()) {
        const cleanEmail = String(email).toLowerCase().trim();
        const dup = await User.findOne({ email: cleanEmail, _id: { $ne: target._id } });
        if (dup) return res.status(409).json({ error: 'Email already registered to another user.' });
        target.email = cleanEmail;
      }
      if (role !== undefined && ['manager', 'accountant', 'storekeeper', 'parts_manager', 'customer_support'].includes(role)) {
        target.role = role;
      }
      if (branch !== undefined && ['ALL', 'HQ', 'B1', 'B2'].includes(branch)) {
        target.branch = branch;
      }
    }
    await target.save();
    invalidateAuthCache(target._id);
    logAuthEvent(req.user, `Owner updated user account: ${target.name} (${target.email}, ${target.role}).`, 'info');
    return res.json({ user: publicUser(target, target.role !== 'owner') });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Owner-only: Permanently delete a demo / old employee login account
router.delete('/users/:id', requireAuth, requireRoles('owner'), async (req, res) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'owner') {
      return res.status(400).json({ error: 'Cannot delete the Owner / Admin account.' });
    }
    await User.findByIdAndDelete(req.params.id);
    invalidateAuthCache(target._id);
    logAuthEvent(req.user, `Owner DELETED employee account: ${target.name} (${target.email}, ${target.role}).`, 'warning');
    return res.json({ deletedId: req.params.id });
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
  invalidateAuthCache(target._id);
  logAuthEvent(req.user, `Owner ${target.active ? 'REACTIVATED' : 'REVOKED ACCESS'} for ${target.name} (${target.email}).`, target.active ? 'info' : 'warning');
  return res.json({ user: publicUser(target, true) });
});

export default router;
