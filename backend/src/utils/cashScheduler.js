import { AuditLog, Branch, DailyCashSnapshot, Expense, ManualBill } from '../models/index.js';
import { formatINR, nowTimestamp } from './fraudEngine.js';

function todayDateStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Live recalculation for a single branch whenever bills/expenses change
export async function recalcBranchClosing(branchId) {
  const b = await Branch.findOne({ id: branchId });
  if (!b) return null;

  const [cashBills, approvedExps] = await Promise.all([
    ManualBill.find({ branch: b.id, paymentMode: 'Cash' }),
    Expense.find({ branch: b.id, status: 'Approved' }),
  ]);

  const cashIn = cashBills.reduce((s, m) => s + Number(m.paidAmount ?? m.billedAmount ?? 0), 0);
  const cashOut = approvedExps.reduce((s, e) => s + Number(e.amount || 0), 0);
  const closingCash = Math.max(0, Number(b.openingCash || 0) + cashIn - cashOut);

  b.closingCash = closingCash;
  b.lastClosingSyncAt = nowTimestamp();
  await b.save();

  const dateStr = todayDateStr();
  const snapId = `CASH-${dateStr}-${b.id}`;
  await DailyCashSnapshot.findOneAndUpdate(
    { id: snapId },
    {
      id: snapId,
      date: dateStr,
      branch: b.id,
      openingCash: b.openingCash,
      closingCash,
      cashIn,
      cashOut,
      closingUpdatedAt: b.lastClosingSyncAt,
      status: 'Synced',
    },
    { upsert: true, new: true }
  );

  return closingCash;
}

// 8:00 PM Night Closing Balance Calculation & Snapshot
export async function runEveningClosingUpdate(actorName = 'System 8:00 PM Scheduler') {
  const dateStr = todayDateStr();
  const ts = nowTimestamp();
  const branches = await Branch.find();
  const results = [];

  for (const b of branches) {
    const [cashBills, approvedExps] = await Promise.all([
      ManualBill.find({ branch: b.id, paymentMode: 'Cash' }),
      Expense.find({ branch: b.id, status: 'Approved' }),
    ]);

    const cashIn = cashBills.reduce((s, m) => s + Number(m.paidAmount ?? m.billedAmount ?? 0), 0);
    const cashOut = approvedExps.reduce((s, e) => s + Number(e.amount || 0), 0);
    const closingCash = Math.max(0, Number(b.openingCash || 0) + cashIn - cashOut);

    b.closingCash = closingCash;
    b.lastClosingSyncAt = ts;
    await b.save();

    const snapId = `CASH-${dateStr}-${b.id}`;
    await DailyCashSnapshot.findOneAndUpdate(
      { id: snapId },
      {
        id: snapId,
        date: dateStr,
        branch: b.id,
        openingCash: b.openingCash,
        closingCash,
        cashIn,
        cashOut,
        closingUpdatedAt: ts,
        status: 'Closed (8:00 PM)',
      },
      { upsert: true, new: true }
    );

    results.push({ branch: b.id, openingCash: b.openingCash, closingCash });
  }

  const count = await AuditLog.countDocuments();
  await AuditLog.create({
    id: `LOG-${String(count + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
    ts,
    role: actorName,
    branch: 'HQ',
    module: 'Daily Cash Rollover',
    action: `8:00 PM Closing Balance Updated: ${results.map((r) => `${r.branch}=${formatINR(r.closingCash)}`).join(', ')}.`,
    severity: 'info',
  });

  return results;
}

// 8:00 AM Morning Opening Balance Rollover (Previous Closing becomes Today's Opening)
export async function runMorningOpeningUpdate(actorName = 'System 8:00 AM Scheduler') {
  const dateStr = todayDateStr();
  const ts = nowTimestamp();
  const branches = await Branch.find();
  const results = [];

  for (const b of branches) {
    const newOpening = Number(b.closingCash ?? b.openingCash ?? 0);
    b.openingCash = newOpening;
    b.lastOpeningSyncAt = ts;
    await b.save();

    const snapId = `CASH-${dateStr}-${b.id}`;
    await DailyCashSnapshot.findOneAndUpdate(
      { id: snapId },
      {
        id: snapId,
        date: dateStr,
        branch: b.id,
        openingCash: newOpening,
        closingCash: Number(b.closingCash ?? newOpening),
        openingUpdatedAt: ts,
        status: 'Open (8:00 AM)',
      },
      { upsert: true, new: true }
    );

    results.push({ branch: b.id, openingCash: newOpening });
  }

  const count = await AuditLog.countDocuments();
  await AuditLog.create({
    id: `LOG-${String(count + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
    ts,
    role: actorName,
    branch: 'HQ',
    module: 'Daily Cash Rollover',
    action: `8:00 AM Opening Balance Updated: ${results.map((r) => `${r.branch}=${formatINR(r.openingCash)}`).join(', ')}.`,
    severity: 'info',
  });

  return results;
}

let lastMorningRunDate = '';
let lastEveningRunDate = '';

export function startDailyCashScheduler() {
  setInterval(async () => {
    try {
      const now = new Date();
      const dateStr = todayDateStr();
      const hour = now.getHours();
      const min = now.getMinutes();

      // 8:00 AM Morning Opening Update
      if (hour === 8 && min === 0 && lastMorningRunDate !== dateStr) {
        lastMorningRunDate = dateStr;
        await runMorningOpeningUpdate();
      }
      // 8:00 PM Night Closing Update
      if (hour === 20 && min === 0 && lastEveningRunDate !== dateStr) {
        lastEveningRunDate = dateStr;
        await runEveningClosingUpdate();
      }
    } catch (err) {
      console.error('[CashScheduler] Error:', err.message);
    }
  }, 30 * 1000);
}
