import 'dotenv/config';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import { AuditLog, Inquiry } from './models/index.js';
import authRoutes from './routes/auth.js';
import dataRoutes from './routes/data.js';
import { nowTimestamp } from './utils/fraudEngine.js';
import { startDailyCashScheduler } from './utils/cashScheduler.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.disable('x-powered-by');

// Strict HTTP Security Headers (no third-party middleware dependencies)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  next();
});

// Recursive NoSQL operator sanitizer (strips keys beginning with '$' or containing '.')
function sanitizeValue(val) {
  if (Array.isArray(val)) return val.map(sanitizeValue);
  if (val && typeof val === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = sanitizeValue(v);
    }
    return clean;
  }
  return val;
}

const allowedOrigins = new Set([
  'http://localhost:5173',
  'https://jai-kishan-tau.vercel.app',
  'https://jaikisantraders.in',
  'https://www.jaikisantraders.in',
  ...(process.env.CLIENT_ORIGIN
    ? process.env.CLIENT_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
    : []),
]);

app.use(
  cors({
    origin: (origin, callback) => {
      console.log('[CORS DEBUG]', {
        receivedOrigin: origin,
        isAllowed: allowedOrigins.has(origin),
        allowedOrigins: [...allowedOrigins],
      });
      if (
        !origin ||
        allowedOrigins.has(origin) ||
        origin.endsWith('.vercel.app') ||
        origin === 'https://jaikisantraders.in' ||
        origin.endsWith('.jaikisantraders.in')
      ) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));

// Lightweight Gzip compression for JSON payloads (>1 KB) to speed up bootstrap & data loads
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip')) return next();
  const origJson = res.json.bind(res);
  res.json = (body) => {
    const jsonStr = JSON.stringify(body);
    if (jsonStr.length < 1024) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.send(jsonStr);
    }
    return zlib.gzip(Buffer.from(jsonStr, 'utf8'), (err, compressed) => {
      if (err) return origJson(body);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      return res.send(compressed);
    });
  };
  next();
});

app.use((req, _res, next) => {
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
  if (req.params && typeof req.params === 'object') req.params = sanitizeValue(req.params);
  next();
});

// Sliding-window rate limiter for auth & OTP routes
const rateBuckets = new Map();
function createRateLimiter(maxRequests, windowMs) {
  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const entries = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (entries.length >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    }
    entries.push(now);
    rateBuckets.set(key, entries);
    next();
  };
}

app.use('/api/auth/owner/forgot-password', createRateLimiter(8, 10 * 60 * 1000));
app.use('/api/auth/owner/verify-otp', createRateLimiter(10, 10 * 60 * 1000));
app.use('/api/auth/owner/reset-password', createRateLimiter(8, 10 * 60 * 1000));
app.use('/api/auth', createRateLimiter(60, 15 * 60 * 1000));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Jai Kishan Traders Backend', time: new Date().toISOString() });
});

// Public endpoint: Demo / Contact Us form on Jai Kishan Traders homepage
app.post('/api/public/inquiries', createRateLimiter(15, 10 * 60 * 1000), async (req, res) => {
  try {
    const { name, phone, place, model, message } = req.body || {};
    if (!name || !phone || !place) {
      return res.status(400).json({ error: 'Name, Phone Number, and Place are required.' });
    }
    const count = await Inquiry.countDocuments();
    const id = `INQ-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;
    const ts = nowTimestamp();

    const inquiry = await Inquiry.create({
      id,
      name: String(name).trim(),
      phone: String(phone).trim(),
      place: String(place).trim(),
      model: model || 'John Deere 5050D',
      message: String(message || '').trim(),
      ts,
      readBy: [],
    });

    void AuditLog.create({
      id: `LOG-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`,
      ts,
      role: 'Customer Inquiry',
      branch: 'HQ',
      module: 'Demo / Contact Form',
      action: `New Demo/Inquiry from ${inquiry.name} (${inquiry.phone}, ${inquiry.place}) for ${inquiry.model}: "${inquiry.message || 'Demo requested'}"`,
      severity: 'info',
    }).catch(() => {});

    return res.status(201).json({ inquiry, ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api', dataRoutes);

// Generic error handler
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

connectDB()
  .then(() => {
    startDailyCashScheduler();
    app.listen(PORT, () => {
      console.log(`[Server] Jai Kishan Traders Backend listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[MongoDB] Connection failed:', err);
    process.exit(1);
  });
