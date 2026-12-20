import 'dotenv/config';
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

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Jai Kishan Trader Backend (MongoDB)', time: new Date().toISOString() });
});

// Public endpoint: Demo / Contact Us form on Jai Kishan Trader homepage -> sends directly to Admin, Manager & Accountant Notifications!
app.post('/api/public/inquiries', async (req, res) => {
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

    const logCount = await AuditLog.countDocuments();
    await AuditLog.create({
      id: `LOG-${String(logCount + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
      ts,
      role: 'Customer Inquiry',
      branch: 'HQ',
      module: 'Demo / Contact Form',
      action: `New Demo/Inquiry from ${inquiry.name} (${inquiry.phone}, ${inquiry.place}) for ${inquiry.model}: "${inquiry.message || 'Demo requested'}"`,
      severity: 'info',
    });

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
      console.log(`[Server] Jai Kishan Trader Backend listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[MongoDB] Connection failed:', err);
    process.exit(1);
  });
