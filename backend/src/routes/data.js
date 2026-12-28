import express from 'express';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  Approval,
  AuditLog,
  BillBook,
  Branch,
  Broker,
  ChecklistItem,
  DailyCashSnapshot,
  DismissedAlert,
  Expense,
  FuelLog,
  Inquiry,
  InstallmentReminder,
  JobCard,
  ManualBill,
  OldTractorPurchase,
  Part,
  PartReturn,
  PartUploadBatch,
  Sale,
  ScrapItem,
  StaffProfile,
  Transfer,
  User,
} from '../models/index.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { recalcBranchClosing, runEveningClosingUpdate, runMorningOpeningUpdate } from '../utils/cashScheduler.js';
import {
  SHOWROOM_MISP_CODE,
  checkExpenseFraud,
  checkFuelFraud,
  checkManualBillFraud,
  formatINR,
  isInsuranceValid,
  nowTimestamp,
  todayISTDate,
  validateBroker,
} from '../utils/fraudEngine.js';

const router = express.Router();

// Helper: append immutable audit log entry (non-blocking for fast saves)
function logAudit(user, { branch, module, action, severity = 'info' }) {
  return AuditLog.create({
    id: `LOG-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`,
    ts: nowTimestamp(),
    role: user.role === 'owner' ? 'Owner (Admin)' : `${user.role} (${user.name})`,
    branch: branch || user.branch || 'HQ',
    module,
    action,
    severity,
  }).catch((err) => console.error('[AuditLog Error]', err.message));
}

// Helper: branch scope filter for office staff (Accountant & Owner always see all 3 offices)
function hasAllBranchAccess(user) {
  return user?.role === 'owner' || user?.role === 'accountant' || user?.branch === 'ALL';
}

function branchScopeQuery(user) {
  if (hasAllBranchAccess(user)) return {};
  return { branch: user.branch };
}

// Helper: strip sensitive financial fields server-side (RBAC!)
function sanitizeSale(s, role) {
  const obj = s.toObject ? s.toObject() : { ...s };
  if (role !== 'owner') {
    delete obj.purchaseCost;
  }
  if (role !== 'owner' && role !== 'accountant') {
    delete obj.expectedFinancePayoutPct;
    delete obj.financePayoutReceived;
    delete obj.oemSchemeExpected;
    delete obj.oemSchemeReceived;
  }
  return obj;
}

function sanitizePart(p, role) {
  const obj = p.toObject ? p.toObject() : { ...p };
  const hideCost = !['owner', 'accountant', 'parts_manager'].includes(role);
  const hideMinAndPh = ['storekeeper', 'parts_manager', 'mechanic'].includes(role);
  if (hideCost) {
    delete obj.purchaseCost;
    if (obj.branchDms) {
      ['HQ', 'B1', 'B2'].forEach((br) => {
        if (obj.branchDms[br]) {
          obj.branchDms[br] = { ...obj.branchDms[br] };
          delete obj.branchDms[br].totalAmountNdp;
        }
      });
    }
  }
  if (hideMinAndPh) {
    delete obj.minSellingPrice;
    delete obj.ph;
  } else {
    obj.ph = {
      HQ: Number(obj.ph?.HQ ?? obj.stock?.HQ ?? 0),
      B1: Number(obj.ph?.B1 ?? obj.stock?.B1 ?? 0),
      B2: Number(obj.ph?.B2 ?? obj.stock?.B2 ?? 0),
    };
  }
  return obj;
}

// Alerts/flags are strictly visible to Admin/Owner only
function sanitizeAlertFields(doc, role) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  if (role !== 'owner') {
    obj.flags = [];
  }
  return obj;
}

// Compute live red flags server-side (excluding Owner-dismissed alerts)
function computeRedFlags({ sales, brokers, transfers, manualBills, expenses, jobCards, fuelLogs, dismissedKeys = new Set() }) {
  const flags = [];
  const pushFlag = (item) => {
    const key = crypto.createHash('sha256').update(`${item.tab}:${item.branch}:${item.text}`).digest('hex').slice(0, 16);
    if (!dismissedKeys.has(key)) {
      flags.push({ ...item, key });
    }
  };
  sales.forEach((s) => {
    if (!isInsuranceValid(s.insuranceCode)) {
      pushFlag({ branch: s.branch, module: 'Sales & F&I', tab: 'sales', severity: 'critical', text: `${s.id}: Personal insurance code (${s.insuranceCode}) detected — Gate Pass locked.` });
    }
    const b = brokers.find((x) => x.id === s.brokerId);
    if (b && validateBroker(b, brokers).length > 0 && s.brokerPayoutStatus !== 'Rejected') {
      pushFlag({ branch: s.branch, module: 'Broker KYC', tab: 'sales', severity: 'critical', text: `${s.id}: ${b.name} failed PAN / duplicate phone-bank check.` });
    }
  });
  transfers.forEach((tr) => {
    if (tr.status === 'Shortage Flagged') {
      pushFlag({ branch: tr.toBranch, module: 'Stock Transfer', tab: 'parts', severity: 'warning', text: `${tr.id}: Shortage on ${tr.partName} (${tr.qtyReceived}/${tr.qtyDispatched} received).` });
    }
  });
  manualBills.forEach((mb) => {
    if (mb.flags?.length > 0 && mb.syncStatus === 'Synced') {
      pushFlag({ branch: mb.branch, module: 'Manual Bills', tab: 'bills', severity: 'critical', text: `${mb.bookId} #${mb.serialNo}: ${mb.flags.join(' | ')}` });
    }
  });
  expenses.forEach((e) => {
    if (e.flags?.length > 0 && e.status !== 'Rejected') {
      pushFlag({ branch: e.branch, module: 'Expenses', tab: 'expenses', severity: 'critical', text: `${e.id} (${formatINR(e.amount)}): ${e.flags.join(' | ')}` });
    }
  });
  jobCards.forEach((j) => {
    if (j.status === 'Open' && j.oldPartStatus === 'Pending Surrender') {
      pushFlag({ branch: j.branch, module: 'Workshop Scrap', tab: 'workshop', severity: 'warning', text: `${j.id}: Old ${j.partName} not surrendered yet (${j.mechanic}).` });
    }
  });
  fuelLogs.forEach((f) => {
    if (f.flags?.length > 0) {
      pushFlag({ branch: f.branch, module: 'Fleet & Fuel', tab: 'fuel', severity: 'warning', text: `${f.id} (${f.vehicle}): ${f.flags.join(' | ')}` });
    }
  });
  return flags;
}

// All routes require valid JWT
router.use(requireAuth);

// Single RBAC-scoped bootstrap snapshot for Owner or Office dashboards
router.get('/bootstrap', async (req, res) => {
  try {
    const user = req.user;
    const isOwner = user.role === 'owner';
    const isPartsManager = user.role === 'parts_manager';
    const isCustomerSupport = user.role === 'customer_support';
    const canSeeBilling = ['owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'].includes(user.role);
    const canSeeFuel = ['owner', 'accountant'].includes(user.role);
    const canSeeInquiries = ['owner', 'manager', 'accountant', 'customer_support'].includes(user.role);
    const canSeeInstallments = ['owner', 'manager', 'customer_support'].includes(user.role);
    const canSeeStaffDetails = ['owner', 'manager', 'accountant'].includes(user.role);
    const bQuery = branchScopeQuery(user);

    const [
      branchesRaw,
      brokers,
      salesRaw,
      partsRaw,
      transfers,
      billBooks,
      manualBills,
      expenses,
      jobCards,
      scrapVault,
      fuelLogs,
      approvals,
      auditLog,
      checklist,
      oldTractors,
      inquiries,
      cashSnapshots,
      installmentReminders,
      dismissedAlerts,
      staffProfiles,
      staffUsers,
      salesmenNamesRaw,
      lastPartUpload,
      partReturns,
    ] = await Promise.all([
      Branch.find().sort({ id: 1 }),
      isCustomerSupport ? Promise.resolve([]) : Broker.find().sort({ id: 1 }),
      isCustomerSupport ? Promise.resolve([]) : Sale.find(bQuery).sort({ createdAt: -1 }),
      isCustomerSupport ? Promise.resolve([]) : Part.find().sort({ sku: 1 }),
      isCustomerSupport ? Promise.resolve([]) : Transfer.find().sort({ createdAt: -1 }),
      canSeeBilling ? BillBook.find(bQuery).sort({ id: 1 }) : Promise.resolve([]),
      canSeeBilling ? ManualBill.find(bQuery).sort({ createdAt: -1 }) : Promise.resolve([]),
      isPartsManager || isCustomerSupport ? Promise.resolve([]) : Expense.find(bQuery).sort({ createdAt: -1 }),
      isCustomerSupport ? Promise.resolve([]) : JobCard.find(bQuery).sort({ createdAt: -1 }),
      isCustomerSupport ? Promise.resolve([]) : ScrapItem.find(bQuery).sort({ createdAt: -1 }),
      canSeeFuel ? FuelLog.find(bQuery).sort({ createdAt: -1 }) : Promise.resolve([]),
      isOwner ? Approval.find().sort({ createdAt: -1 }) : isPartsManager || isCustomerSupport ? Promise.resolve([]) : Approval.find(bQuery).sort({ createdAt: -1 }),
      isOwner ? AuditLog.find().sort({ createdAt: -1 }).limit(200) : Promise.resolve([]),
      isOwner ? ChecklistItem.find().sort({ id: 1 }) : Promise.resolve([]),
      isCustomerSupport ? Promise.resolve([]) : OldTractorPurchase.find(bQuery).sort({ createdAt: -1 }),
      canSeeInquiries
        ? Inquiry.find(user.role === 'accountant' ? { source: 'accountant' } : {}).sort({ createdAt: -1 }).limit(60)
        : Promise.resolve([]),
      ['owner', 'manager', 'accountant'].includes(user.role) ? DailyCashSnapshot.find().sort({ createdAt: -1 }).limit(30) : Promise.resolve([]),
      canSeeInstallments ? InstallmentReminder.find(bQuery).sort({ nextInstallmentDate: 1 }) : Promise.resolve([]),
      ['owner', 'manager'].includes(user.role) ? DismissedAlert.find() : Promise.resolve([]),
      canSeeStaffDetails ? StaffProfile.find().sort({ name: 1 }) : Promise.resolve([]),
      canSeeStaffDetails ? User.find({ role: { $ne: 'owner' } }).select('name email role branch phone active') : Promise.resolve([]),
      canSeeInquiries ? StaffProfile.find({ role: 'Salesman', hidden: { $ne: true } }).select('name').sort({ name: 1 }).lean() : Promise.resolve([]),
      isOwner || isPartsManager
        ? PartUploadBatch.findOne({ undone: false })
            .sort({ createdAt: -1 })
            .select('batchId fileName uploadedBy uploadedByRole targetBranch mode ts insertedCount updatedCount')
            .lean()
        : Promise.resolve(null),
      isCustomerSupport ? Promise.resolve([]) : PartReturn.find(bQuery).sort({ createdAt: -1 }),
    ]);

    const dismissedKeys = new Set(
      dismissedAlerts
        .filter((d) =>
          user.role === 'manager'
            ? String(d.alertKey || '').startsWith('mgr::')
            : !String(d.alertKey || '').startsWith('mgr::')
        )
        .map((d) => String(d.alertKey || '').replace(/^mgr::/, ''))
    );
    const allRedFlags = ['owner', 'manager'].includes(user.role)
      ? computeRedFlags({ sales: salesRaw, brokers, transfers, manualBills, expenses, jobCards, fuelLogs, dismissedKeys })
      : [];
    // Manager receives ONLY parts transit (Stock Transfer) alerts — no other alerts
    const redFlags = user.role === 'manager'
      ? allRedFlags.filter((f) => f.module === 'Stock Transfer')
      : allRedFlags;

    // Hide Opening, Closing, Cash & Transfer Balances from Parts Manager & Customer Support;
    // Branch Storekeeper (B1 / B2) ONLY sees their own branch's Opening & Closing balance!
    const isBranchStorekeeper = user.role === 'storekeeper' && user.branch !== 'ALL';
    const branches = isPartsManager || isCustomerSupport
      ? branchesRaw.map((b) => ({ id: b.id, name: b.name, short: b.short }))
      : isBranchStorekeeper
      ? branchesRaw.filter((b) => b.id === user.branch)
      : branchesRaw;

    // Only Owner gets MTD Profit calculation
    let mtdProfit = null;
    if (isOwner) {
      const tractorMargin = salesRaw.reduce(
        (s, x) =>
          s +
          (x.salePrice - x.purchaseCost) +
          x.oemSchemeExpected +
          Math.round((x.loanAmount * x.expectedFinancePayoutPct) / 100) -
          (x.brokerPayoutStatus === 'Approved' ? x.brokerClaimAmount : 0),
        0
      );
      const approvedExp = expenses.filter((e) => e.status === 'Approved').reduce((s, e) => s + e.amount, 0);
      const scrapBank = scrapVault.reduce((s, sc) => s + sc.soldAmount, 0);
      mtdProfit = tractorMargin + scrapBank - approvedExp;
    }

    return res.json({
      mispCode: SHOWROOM_MISP_CODE,
      branches,
      brokers,
      sales: salesRaw.map((s) => sanitizeSale(s, user.role)),
      parts: partsRaw.map((p) => sanitizePart(p, user.role)),
      transfers,
      billBooks,
      manualBills: manualBills.map((b) => sanitizeAlertFields(b, user.role)),
      expenses: expenses.map((e) => sanitizeAlertFields(e, user.role)),
      jobCards,
      scrapVault,
      fuelLogs: fuelLogs.map((f) => sanitizeAlertFields(f, user.role)),
      approvals,
      auditLog,
      checklist,
      oldTractors,
      inquiries,
      cashSnapshots,
      installmentReminders,
      staffProfiles,
      staffUsers,
      salesmanNames: (salesmenNamesRaw || []).map((s) => s.name).filter(Boolean),
      lastPartUpload: lastPartUpload || null,
      partReturns,
      redFlags,
      mtdProfit,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ================= NOTIFICATIONS (Customer Demo / Contact Inquiries) =================
router.post('/inquiries', requireRoles('accountant'), async (req, res) => {
  try {
    const { name, phone, place, model, message } = req.body || {};
    if (!name || !phone || !place) {
      return res.status(400).json({ error: 'Customer Name, Mobile Number, and Village/Place are required.' });
    }
    const count = await Inquiry.countDocuments();
    const id = `INQ-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;
    const ts = nowTimestamp();

    const inquiry = await Inquiry.create({
      id,
      name: String(name).trim(),
      phone: String(phone).trim(),
      place: String(place).trim(),
      model: String(model || 'John Deere 5050D (4WD / 2WD)').trim(),
      message: String(message || '').trim(),
      source: 'accountant',
      sentBy: req.user.name || 'Accountant',
      ts,
      // Pre-mark read only for sender Accountant so Customer Support receives it as NEW unread notification
      readBy: req.user.email ? [req.user.email] : [],
    });

    await logAudit(req.user, {
      branch: 'HQ',
      module: 'Enquiry Notifications',
      action: `ACCOUNTANT (${req.user.name}) forwarded customer enquiry ${id} to Customer Support: ${inquiry.name} (${inquiry.phone}, ${inquiry.place}) for ${inquiry.model}.`,
      severity: 'info',
    });

    return res.status(201).json({ inquiry });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

function syncInquiryFollowUpSummary(inq) {
  const list = inq.followUps || [];
  const withSalesman = list.find((f) => String(f.salesman || '').trim());
  const withDate = list.find((f) => String(f.date || '').trim());
  inq.forwardedToSalesman = withSalesman ? String(withSalesman.salesman).trim() : '';
  inq.followUpDate = withDate ? String(withDate.date).trim() : '';
}

router.post('/inquiries/:id/follow-ups', requireRoles('owner', 'manager', 'accountant', 'customer_support'), async (req, res) => {
  const inq = await Inquiry.findOne({ id: req.params.id });
  if (!inq) return res.status(404).json({ error: 'Enquiry notification not found.' });

  const comment = String(req.body?.comment || '').trim();
  const salesman = String(req.body?.salesman || '').trim();
  const date = String(req.body?.date || todayISTDate()).trim();
  if (!comment && !salesman) {
    return res.status(400).json({ error: 'Comment ya Salesman ka naam likhna zaroori hai.' });
  }

  const entry = {
    id: `FU-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`,
    date,
    salesman,
    comment,
    author: req.user.name || req.user.role,
    ts: nowTimestamp(),
  };
  inq.followUps = [entry, ...(inq.followUps || [])];
  syncInquiryFollowUpSummary(inq);
  if (req.user.email && !inq.readBy.includes(req.user.email)) {
    inq.readBy.push(req.user.email);
  }
  inq.markModified('followUps');
  await inq.save();

  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Enquiry Notifications',
    action: `${req.user.role.toUpperCase()} (${req.user.name}) added enquiry follow-up on ${inq.name} (${inq.id})${salesman ? ` · Forwarded to: ${salesman}` : ''} · Date: ${date}${comment ? ` · Note: "${comment}"` : ''}.`,
    severity: 'info',
  });
  return res.status(201).json({ inquiry: inq, followUp: entry });
});

router.patch('/inquiries/:id/follow-ups/:followUpId', requireRoles('owner', 'manager', 'accountant', 'customer_support'), async (req, res) => {
  const inq = await Inquiry.findOne({ id: req.params.id });
  if (!inq) return res.status(404).json({ error: 'Enquiry notification not found.' });
  const target = (inq.followUps || []).find((f) => f.id === req.params.followUpId);
  if (!target) return res.status(404).json({ error: 'Follow-up comment not found.' });

  const comment = req.body?.comment !== undefined ? String(req.body.comment).trim() : target.comment;
  const salesman = req.body?.salesman !== undefined ? String(req.body.salesman).trim() : target.salesman;
  const date = req.body?.date !== undefined ? String(req.body.date).trim() : target.date;
  if (!comment && !salesman) {
    return res.status(400).json({ error: 'Comment ya Salesman ka naam likhna zaroori hai.' });
  }

  target.comment = comment;
  target.salesman = salesman;
  target.date = date;
  target.ts = `${nowTimestamp()} (edited)`;
  syncInquiryFollowUpSummary(inq);
  inq.markModified('followUps');
  await inq.save();

  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Enquiry Notifications',
    action: `${req.user.role.toUpperCase()} EDITED enquiry follow-up ${target.id} on ${inq.name}${salesman ? ` · Forwarded: ${salesman}` : ''} (${date}).`,
    severity: 'warning',
  });
  return res.json({ inquiry: inq });
});

router.delete('/inquiries/:id/follow-ups/:followUpId', requireRoles('owner', 'manager', 'accountant', 'customer_support'), async (req, res) => {
  const inq = await Inquiry.findOne({ id: req.params.id });
  if (!inq) return res.status(404).json({ error: 'Enquiry notification not found.' });
  inq.followUps = (inq.followUps || []).filter((f) => f.id !== req.params.followUpId);
  syncInquiryFollowUpSummary(inq);
  inq.markModified('followUps');
  await inq.save();

  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Enquiry Notifications',
    action: `${req.user.role.toUpperCase()} DELETED enquiry follow-up ${req.params.followUpId} on ${inq.name}.`,
    severity: 'warning',
  });
  return res.json({ inquiry: inq });
});

router.patch('/inquiries/:id/read', requireRoles('owner', 'manager', 'accountant', 'customer_support'), async (req, res) => {
  const inq = await Inquiry.findOne({ id: req.params.id });
  if (!inq) return res.status(404).json({ error: 'Notification not found.' });
  if (!inq.readBy.includes(req.user.email)) {
    inq.readBy.push(req.user.email);
    await inq.save();
  }
  return res.json({ inquiry: inq });
});

router.delete('/inquiries/:id', requireRoles('owner', 'manager', 'accountant', 'customer_support'), async (req, res) => {
  const inq = await Inquiry.findOne({ id: req.params.id });
  if (!inq) return res.status(404).json({ error: 'Enquiry notification not found.' });
  await Inquiry.deleteOne({ id: inq.id });
  logAudit(req.user, {
    branch: 'HQ',
    module: 'Enquiry Notifications',
    action: `${req.user.role.toUpperCase()} deleted customer enquiry ${inq.id} (${inq.name} · ${inq.phone}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: inq.id });
});

// ================= DAILY 8 AM OPENING / 8 PM CLOSING CASH ROLLOVER =================
router.post('/cash/rollover', requireRoles('owner', 'accountant'), async (req, res) => {
  const { mode } = req.body || {};
  if (mode === 'opening_8am') {
    const results = await runMorningOpeningUpdate(req.user.name);
    return res.json({ mode, results });
  }
  const results = await runEveningClosingUpdate(req.user.name);
  return res.json({ mode: 'closing_8pm', results });
});

// ================= APPROVALS (Broker Payouts = Owner; Billing & Expenses = Accountant ONLY) =================
router.post('/approvals/:id/decision', requireRoles('owner', 'accountant'), async (req, res) => {
  const { decision } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
  }
  const apr = await Approval.findOne({ id: req.params.id });
  if (!apr) return res.status(404).json({ error: 'Approval request not found.' });

  if (apr.type === 'Broker Payout' && req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Access denied for this action.' });
  }
  if (apr.type !== 'Broker Payout' && req.user.role !== 'accountant') {
    return res.status(403).json({ error: 'Only Accountant can approve billing or expense entries.' });
  }

  apr.status = decision;
  await apr.save();

  const ts = nowTimestamp();
  await Expense.updateOne(
    { id: apr.refId },
    { $set: { status: decision, approvedBy: req.user.name, approvedAt: ts } }
  );
  await ManualBill.updateOne(
    { id: apr.refId },
    { $set: { approvalStatus: decision, approvedBy: req.user.name, approvedAt: ts } }
  );
  if (apr.type === 'Broker Payout') {
    await Sale.updateOne({ id: apr.refId }, { $set: { brokerPayoutStatus: decision } });
  }
  await recalcBranchClosing(apr.branch);

  await logAudit(req.user, {
    branch: apr.branch,
    module: apr.type,
    action: `${req.user.role.toUpperCase()} ${decision.toUpperCase()} ${apr.refId} (${formatINR(apr.amount)}) — ${apr.detail}`,
    severity: decision === 'Approved' ? 'info' : 'warning',
  });

  return res.json({ approval: apr });
});

// Admin delete Approval Queue item
router.delete('/approvals/:id', requireRoles('owner'), async (req, res) => {
  const apr = await Approval.findOne({ id: req.params.id });
  if (!apr) return res.status(404).json({ error: 'Approval item not found.' });
  await Approval.deleteOne({ id: apr.id });
  await logAudit(req.user, {
    branch: apr.branch,
    module: 'Approvals',
    action: `ADMIN DELETED Approval item ${apr.id} (${apr.type}, ${formatINR(apr.amount)} — ${apr.detail}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: apr.id });
});

// Admin & Manager dismiss / delete Alert feed item (Manager dismissals scoped to Manager inbox)
router.post('/alerts/dismiss', requireRoles('owner', 'manager'), async (req, res) => {
  const { alertKey, text, branch } = req.body || {};
  if (!alertKey) return res.status(400).json({ error: 'alertKey is required.' });
  const scopedKey = req.user.role === 'manager' ? `mgr::${alertKey}` : alertKey;
  const ts = nowTimestamp();
  await DismissedAlert.updateOne(
    { alertKey: scopedKey },
    { $set: { alertKey: scopedKey, dismissedBy: req.user.name, dismissedAt: ts } },
    { upsert: true }
  );
  await logAudit(req.user, {
    branch: branch || 'HQ',
    module: 'Fraud Alerts',
    action: `${req.user.role === 'owner' ? 'ADMIN' : 'MANAGER'} DELETED Alert: "${text || alertKey}".`,
    severity: 'warning',
  });
  return res.json({ dismissedKey: alertKey });
});

// ================= SALES, F&I & INSURANCE (Owner, Manager & Accountant can add sale) =================
router.post('/sales', requireRoles('owner', 'manager', 'accountant'), async (req, res) => {
  const form = req.body || {};
  const [count, brokers] = await Promise.all([Sale.countDocuments(), Broker.find()]);
  const id = `SL-${2401 + count}`;

  const customBrokerName = String(form.brokerName || '').trim();
  const isNewBroker = form.brokerId === '__NEW__' || (!form.brokerId && Boolean(customBrokerName));
  let broker = null;
  if (form.brokerId && form.brokerId !== '__NEW__') {
    broker = brokers.find((b) => b.id === form.brokerId) || null;
  } else if (customBrokerName) {
    broker = brokers.find((b) => b.name.toLowerCase().trim() === customBrokerName.toLowerCase()) || null;
    if (!broker) {
      const newBrkId = `BRK-${String(brokers.length + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;
      broker = await Broker.create({
        id: newBrkId,
        name: customBrokerName,
        phone: String(form.brokerPhone || '').trim(),
        place: String(form.brokerPlace || '').trim(),
        pan: '',
        bankLast4: '',
        kycApproved: false,
      });
    }
  }

  const effectiveBrokerId = broker?.id || (isNewBroker && customBrokerName ? customBrokerName : '');
  const hasBroker = Boolean(effectiveBrokerId || customBrokerName);
  const brokerIssues = hasBroker ? validateBroker(broker, brokers) : [];
  const insOk = isInsuranceValid(form.insuranceCode);
  const branch = hasAllBranchAccess(req.user) ? form.branch || 'HQ' : req.user.branch;

  const sale = await Sale.create({
    id,
    date: todayISTDate(),
    branch,
    customer: form.customer,
    phone: form.phone || '9800000000',
    customerAltPhone: form.customerAltPhone || '',
    customerFatherName: form.customerFatherName || '',
    customerVillage: form.customerVillage || '',
    customerAddress: form.customerAddress || '',
    customerAadhaarLast4: form.customerAadhaarLast4 || '',
    customerPan: form.customerPan || '',
    vehicleNo: String(form.vehicleNo || '').toUpperCase(),
    managerComment: form.managerComment || '',
    managerCommentBy: form.managerComment ? req.user.name : '',
    managerCommentAt: form.managerComment ? nowTimestamp() : '',
    comments: form.managerComment
      ? [{ id: `CMT-${Date.now().toString().slice(-4)}`, text: form.managerComment, by: req.user.name, role: req.user.role, ts: nowTimestamp() }]
      : [],
    model: form.model,
    chassisNo: String(form.chassisNo || '').toUpperCase(),
    engineNo: `EN${Math.floor(10000 + Math.random() * 89999)}`,
    hourMeter: 3,
    accessories: 'Standard Kit',
    salePrice: Number(form.salePrice),
    purchaseCost: Number(form.purchaseCost || Math.round(Number(form.salePrice) * 0.91)),
    downPayment: Math.max(0, Number(form.salePrice) - Number(form.loanAmount)),
    downPaymentMode: 'UPI / Bank',
    salesman: {
      name: form.salesmanName || '',
      empCode: form.salesmanEmpCode || '',
      phone: form.salesmanPhone || '',
      commissionAmount: Number(form.salesmanCommission || 0),
      commissionStatus: 'Pending',
      commissionPaidDate: '',
    },
    financer: form.financer,
    loanAmount: Number(form.loanAmount),
    expectedFinancePayoutPct: Number(form.expectedFinancePayoutPct || 1.75),
    financePayoutReceived: 0,
    oemSchemeExpected: Number(form.oemSchemeExpected || 18000),
    oemSchemeReceived: 0,
    insurer: form.insurer || 'IFFCO Tokio',
    insurancePremium: Number(form.insurancePremium || 16500),
    insuranceCode: form.insuranceCode,
    insuranceVerified: insOk,
    brokerId: effectiveBrokerId,
    brokerClaimAmount: hasBroker ? Number(form.brokerClaimAmount || 0) : 0,
    brokerCustomerConfirmed: brokerIssues.length === 0,
    brokerPayoutStatus: !hasBroker ? 'None' : brokerIssues.length > 0 ? 'Blocked' : 'Pending',
    brokerDetails: {
      name: customBrokerName || broker?.name || '',
      phone: String(form.brokerPhone || broker?.phone || '').trim(),
      place: String(form.brokerPlace || broker?.place || '').trim(),
      amount: hasBroker ? Number(form.brokerClaimAmount || 0) : 0,
      pan: broker?.pan || '',
      bankLast4: broker?.bankLast4 || '',
      paymentMode: 'Bank NEFT',
      notes: '',
    },
    payments: [],
    gatePassIssued: false,
    exchangeTractor: Boolean(form.exchangeTractor),
    exchangeNote: form.exchangeTractor && form.exchangeOldModel ? `Old ${form.exchangeOldModel}` : '',
    exchangeDetails: {
      oldBrand: form.exchangeOldBrand || '',
      oldModel: form.exchangeOldModel || '',
      oldYear: '',
      oldRegNo: '',
      oldChassisNo: '',
      oldEngineNo: '',
      oldCondition: 'Good',
      valuationAmount: Number(form.exchangeValuation || 0),
      resaleStatus: 'In Stock',
      resalePrice: 0,
      buyerName: '',
      notes: '',
    },
  });

  if (hasBroker && Number(form.brokerClaimAmount) > 0) {
    const aCount = await Approval.countDocuments();
    await Approval.create({
      id: `APR-${String(aCount + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`,
      type: 'Broker Payout',
      branch,
      requestedBy: req.user.name,
      amount: Number(form.brokerClaimAmount),
      detail: `${customBrokerName || broker?.name || 'Broker'} on ${id}${brokerIssues.length ? ' — ' + brokerIssues[0] : ''}`,
      status: 'Pending',
      refId: id,
      date: sale.date,
    });
  }

  await logAudit(req.user, {
    branch,
    module: 'Sales & F&I',
    action: insOk
      ? `Added deal ${id} (${sale.chassisNo}) — Showroom MISP verified.`
      : `FLAGGED ${id}: Personal insurance code ${sale.insuranceCode} ≠ ${SHOWROOM_MISP_CODE}!`,
    severity: insOk && brokerIssues.length === 0 ? 'info' : 'critical',
  });

  return res.status(201).json({
    sale: sanitizeSale(sale, req.user.role),
    alert: null,
  });
});

router.post('/sales/:id/gate-pass', requireRoles('owner', 'manager', 'accountant'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Sale not found.' });

  if (!isInsuranceValid(s.insuranceCode)) {
    await logAudit(req.user, {
      branch: s.branch,
      module: 'Sales & F&I',
      action: `GATE PASS BLOCKED on ${s.id}: Wrong insurance code (${s.insuranceCode}).`,
      severity: 'critical',
    });
    return res.status(400).json({
      error: `BLOCKED! Cannot issue Gate Pass until Insurance uses Showroom Code ${SHOWROOM_MISP_CODE}.`,
    });
  }

  s.gatePassIssued = true;
  await s.save();
  await logAudit(req.user, {
    branch: s.branch,
    module: 'Sales & F&I',
    action: `Delivery Gate Pass issued for ${s.id} (Chassis ${s.chassisNo}).`,
    severity: 'info',
  });
  return res.json({ sale: sanitizeSale(s, req.user.role) });
});

router.post('/sales/:id/fix-insurance', requireRoles('owner', 'accountant'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Sale not found.' });
  s.insuranceCode = SHOWROOM_MISP_CODE;
  s.insuranceVerified = true;
  await s.save();
  await logAudit(req.user, {
    branch: s.branch,
    module: 'Sales & F&I',
    action: `Switched ${s.id} insurance code to Showroom Master ${SHOWROOM_MISP_CODE}.`,
    severity: 'info',
  });
  return res.json({ sale: sanitizeSale(s, req.user.role) });
});

router.post('/sales/reconcile-bank', requireRoles('owner', 'accountant'), async (req, res) => {
  const sales = await Sale.find();
  for (const s of sales) {
    s.financePayoutReceived = Math.round((s.loanAmount * s.expectedFinancePayoutPct) / 100);
    s.oemSchemeReceived = s.oemSchemeExpected;
    await s.save();
  }
  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Bank Recon',
    action: 'Simulated bank CSV match: All pending Financer & OEM payouts marked received.',
    severity: 'info',
  });
  return res.json({ ok: true });
});

// Get single full Customer / Sale Detail Page record (RBAC sanitized)
router.get('/sales/:id', requireRoles('owner', 'manager', 'accountant', 'storekeeper'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });
  if (!hasAllBranchAccess(req.user) && s.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Access denied: Customer belongs to another branch.' });
  }
  const brokers = await Broker.find();
  const installmentReminders = ['owner', 'manager'].includes(req.user.role)
    ? await InstallmentReminder.find({ saleId: s.id }).sort({ nextInstallmentDate: 1 })
    : [];
  return res.json({
    sale: sanitizeSale(s, req.user.role),
    brokers,
    installmentReminders,
    mispCode: SHOWROOM_MISP_CODE,
  });
});

// STRICT RBAC: Only Owner & Manager can edit Customer, Salesman, Broker & Exchange Tractor details!
router.patch('/sales/:id/details', requireRoles('owner', 'manager'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });

  const {
    customerProfile,
    salesman,
    brokerDetails,
    exchangeTractor,
    exchangeDetails,
    managerComment,
  } = req.body || {};

  const changedSections = [];

  if (managerComment !== undefined) {
    const trimmed = String(managerComment).trim();
    s.managerComment = trimmed;
    s.managerCommentBy = req.user.name;
    s.managerCommentAt = nowTimestamp();
    if (trimmed) {
      s.comments = s.comments || [];
      s.comments.push({
        id: `CMT-${s.comments.length + 1}-${Date.now().toString().slice(-3)}`,
        text: trimmed,
        by: req.user.name,
        role: req.user.role,
        ts: nowTimestamp(),
      });
      s.markModified('comments');
    }
    changedSections.push('Manager Comment');
  }

  if (customerProfile) {
    s.customer = customerProfile.customer ?? s.customer;
    s.phone = customerProfile.phone ?? s.phone;
    s.customerAltPhone = customerProfile.customerAltPhone ?? s.customerAltPhone;
    s.customerFatherName = customerProfile.customerFatherName ?? s.customerFatherName;
    s.customerVillage = customerProfile.customerVillage ?? s.customerVillage;
    s.customerAddress = customerProfile.customerAddress ?? s.customerAddress;
    s.customerAadhaarLast4 = customerProfile.customerAadhaarLast4 ?? s.customerAadhaarLast4;
    s.customerPan = customerProfile.customerPan ?? s.customerPan;
    if (customerProfile.vehicleNo !== undefined) {
      s.vehicleNo = String(customerProfile.vehicleNo || '').toUpperCase();
    }
    changedSections.push('Customer Profile');
  }

  if (salesman) {
    s.salesman = {
      name: salesman.name ?? s.salesman?.name ?? '',
      empCode: salesman.empCode ?? s.salesman?.empCode ?? '',
      phone: salesman.phone ?? s.salesman?.phone ?? '',
      commissionAmount: Number(salesman.commissionAmount ?? s.salesman?.commissionAmount ?? 0),
      commissionStatus: salesman.commissionStatus ?? s.salesman?.commissionStatus ?? 'Pending',
      commissionPaidDate: salesman.commissionPaidDate ?? s.salesman?.commissionPaidDate ?? '',
    };
    s.markModified('salesman');
    changedSections.push(`Salesman (${s.salesman.name || 'Updated'}, Comm: ${formatINR(s.salesman.commissionAmount)})`);
  }

  if (brokerDetails) {
    s.brokerDetails = {
      name: brokerDetails.name ?? s.brokerDetails?.name ?? '',
      phone: brokerDetails.phone ?? s.brokerDetails?.phone ?? '',
      place: brokerDetails.place ?? s.brokerDetails?.place ?? '',
      amount: Number(brokerDetails.amount ?? s.brokerDetails?.amount ?? 0),
      pan: String(brokerDetails.pan ?? s.brokerDetails?.pan ?? '').toUpperCase(),
      bankLast4: brokerDetails.bankLast4 ?? s.brokerDetails?.bankLast4 ?? '',
      paymentMode: brokerDetails.paymentMode ?? s.brokerDetails?.paymentMode ?? 'Bank NEFT',
      notes: brokerDetails.notes ?? s.brokerDetails?.notes ?? '',
    };
    s.brokerClaimAmount = s.brokerDetails.amount;
    s.markModified('brokerDetails');
    changedSections.push(`Broker Details (${s.brokerDetails.name || 'Updated'}, ${formatINR(s.brokerDetails.amount)})`);
  }

  if (typeof exchangeTractor === 'boolean') {
    s.exchangeTractor = exchangeTractor;
  }

  if (exchangeDetails) {
    s.exchangeTractor = true;
    s.exchangeDetails = {
      oldBrand: exchangeDetails.oldBrand ?? s.exchangeDetails?.oldBrand ?? '',
      oldModel: exchangeDetails.oldModel ?? s.exchangeDetails?.oldModel ?? '',
      oldYear: exchangeDetails.oldYear ?? s.exchangeDetails?.oldYear ?? '',
      oldRegNo: String(exchangeDetails.oldRegNo ?? s.exchangeDetails?.oldRegNo ?? '').toUpperCase(),
      oldChassisNo: String(exchangeDetails.oldChassisNo ?? s.exchangeDetails?.oldChassisNo ?? '').toUpperCase(),
      oldEngineNo: String(exchangeDetails.oldEngineNo ?? s.exchangeDetails?.oldEngineNo ?? '').toUpperCase(),
      oldCondition: exchangeDetails.oldCondition ?? s.exchangeDetails?.oldCondition ?? 'Good',
      valuationAmount: Number(exchangeDetails.valuationAmount ?? s.exchangeDetails?.valuationAmount ?? 0),
      resaleStatus: exchangeDetails.resaleStatus ?? s.exchangeDetails?.resaleStatus ?? 'In Stock',
      resalePrice: Number(exchangeDetails.resalePrice ?? s.exchangeDetails?.resalePrice ?? 0),
      buyerName: exchangeDetails.buyerName ?? s.exchangeDetails?.buyerName ?? '',
      notes: exchangeDetails.notes ?? s.exchangeDetails?.notes ?? '',
    };
    s.exchangeNote = `Old ${s.exchangeDetails.oldBrand} ${s.exchangeDetails.oldModel} (${formatINR(s.exchangeDetails.valuationAmount)}) — ${s.exchangeDetails.resaleStatus}`;
    s.markModified('exchangeDetails');
    changedSections.push(`Exchange Tractor (${s.exchangeDetails.oldBrand} ${s.exchangeDetails.oldModel})`);
  }

  await s.save();
  await logAudit(req.user, {
    branch: s.branch,
    module: 'Customer Details',
    action: `Updated ${s.id} (${s.customer}): ${changedSections.join(', ') || 'Details updated'}.`,
    severity: 'info',
  });

  return res.json({ sale: sanitizeSale(s, req.user.role) });
});

// Append a new comment to Customer Deal (multiple saved comments supported!)
router.post('/sales/:id/comments', requireRoles('owner', 'manager'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Comment text is required.' });

  const ts = nowTimestamp();
  const comment = {
    id: `CMT-${(s.comments?.length || 0) + 1}-${Date.now().toString().slice(-3)}`,
    text,
    by: req.user.name,
    role: req.user.role,
    ts,
  };

  s.comments = s.comments || [];
  s.comments.push(comment);
  s.managerComment = text;
  s.managerCommentBy = req.user.name;
  s.managerCommentAt = ts;
  s.markModified('comments');
  await s.save();

  await logAudit(req.user, {
    branch: s.branch,
    module: 'Customer Comment',
    action: `Added comment on ${s.id} (${s.customer}): "${text}"`,
    severity: 'info',
  });
  return res.status(201).json({ sale: sanitizeSale(s, req.user.role), comment });
});

// Edit an existing comment on Customer Deal
router.patch('/sales/:id/comments/:commentId', requireRoles('owner', 'manager'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Comment text is required.' });

  const idx = (s.comments || []).findIndex((c) => c.id === req.params.commentId);
  const oldText = idx >= 0 ? s.comments[idx].text : s.managerComment || '';
  if (idx >= 0) {
    s.comments[idx].text = text;
    s.comments[idx].ts = nowTimestamp();
    s.markModified('comments');
  }
  if (idx < 0 || idx === s.comments.length - 1) {
    s.managerComment = text;
    s.managerCommentBy = req.user.name;
    s.managerCommentAt = nowTimestamp();
  }
  await s.save();

  await logAudit(req.user, {
    branch: s.branch,
    module: 'Customer Comment',
    action: `EDITED comment on ${s.id} (${s.customer}): "${oldText}" → "${text}".`,
    severity: 'info',
  });
  return res.json({ sale: sanitizeSale(s, req.user.role) });
});

// Delete a comment on Customer Deal
router.delete('/sales/:id/comments/:commentId', requireRoles('owner', 'manager'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });

  if (req.params.commentId === 'legacy') {
    const oldText = s.managerComment || '';
    s.managerComment = '';
    s.managerCommentBy = '';
    s.managerCommentAt = '';
    await s.save();
    await logAudit(req.user, {
      branch: s.branch,
      module: 'Customer Comment',
      action: `DELETED comment on ${s.id} (${s.customer}): "${oldText}".`,
      severity: 'warning',
    });
    return res.json({ sale: sanitizeSale(s, req.user.role) });
  }

  const target = (s.comments || []).find((c) => c.id === req.params.commentId);
  if (!target) return res.status(404).json({ error: 'Comment not found.' });
  s.comments = (s.comments || []).filter((c) => c.id !== req.params.commentId);
  const latest = s.comments[s.comments.length - 1];
  s.managerComment = latest ? latest.text : '';
  s.managerCommentBy = latest ? latest.by : '';
  s.managerCommentAt = latest ? latest.ts : '';
  s.markModified('comments');
  await s.save();

  await logAudit(req.user, {
    branch: s.branch,
    module: 'Customer Comment',
    action: `DELETED comment on ${s.id} (${s.customer}): "${target.text}".`,
    severity: 'warning',
  });
  return res.json({ sale: sanitizeSale(s, req.user.role) });
});

// Server-side 10-second duplicate lock for installment payments
const recentPaymentGuard = new Map();

// STRICT RBAC: Only Owner & Manager can record Customer Installment Payments!
router.post('/sales/:id/payments', requireRoles('owner', 'manager'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });

  const { date, amount, mode, referenceNo, note } = req.body || {};
  const amt = Number(amount);
  if (!date || !amt || amt <= 0 || !mode) {
    return res.status(400).json({ error: 'Date, positive Amount, and Payment Mode are required.' });
  }

  const guardKey = `${s.id}:${date}:${amt}:${mode}:${String(referenceNo || '').trim()}:${String(note || '').trim()}`;
  const lastSubmittedAt = recentPaymentGuard.get(guardKey);
  if (lastSubmittedAt && Date.now() - lastSubmittedAt < 10000) {
    return res.status(409).json({ error: 'Duplicate payment click detected! Yeh installment abhi-abhi save ho chuki hai.' });
  }
  recentPaymentGuard.set(guardKey, Date.now());
  setTimeout(() => recentPaymentGuard.delete(guardKey), 12000);

  const payment = {
    id: `PAY-${(s.payments?.length || 0) + 1}-${Date.now().toString().slice(-3)}`,
    date,
    amount: amt,
    mode,
    referenceNo: referenceNo || '',
    receivedBy: req.user.name,
    note: note || '',
    approvalStatus: 'Pending',
    approvedBy: '',
    approvedAt: '',
  };

  s.payments.push(payment);
  const approvedPaid = s.payments
    .filter((p) => p.mode !== 'Exchange Adjustment' && (p.approvalStatus || 'Approved') === 'Approved')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  await s.save();

  await logAudit(req.user, {
    branch: s.branch,
    module: 'Installment Payment',
    action: `Recorded payment ${formatINR(amt)} via ${mode} on ${s.id} (${s.customer}) [Pending Accountant Approval] · Ref: ${referenceNo || 'N/A'} · Approved Paid: ${formatINR(approvedPaid)}/${formatINR(s.salePrice)}.`,
    severity: mode === 'Cash' && amt >= 50000 ? 'warning' : 'info',
  });

  return res.status(201).json({ sale: sanitizeSale(s, req.user.role), payment });
});

// STRICT RBAC: Only Accountant can approve/reject Tractor Sale Installment Payments!
router.patch('/sales/:id/payments/:paymentId/approve', requireRoles('accountant'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });

  const idx = (s.payments || []).findIndex((p) => p.id === req.params.paymentId);
  if (idx < 0) return res.status(404).json({ error: 'Installment payment record not found.' });

  const decision = req.body?.decision === 'Rejected' ? 'Rejected' : 'Approved';
  const pay = s.payments[idx];
  pay.approvalStatus = decision;
  pay.approvedBy = req.user.name;
  pay.approvedAt = nowTimestamp();
  s.markModified('payments');
  await s.save();

  await logAudit(req.user, {
    branch: s.branch,
    module: 'Installment Payment',
    action: `Accountant ${decision.toUpperCase()} tractor installment ${pay.id} (${formatINR(pay.amount)} via ${pay.mode}) for ${s.id} (${s.customer}).`,
    severity: decision === 'Rejected' ? 'warning' : 'info',
  });

  return res.json({ sale: sanitizeSale(s, req.user.role) });
});

// ================= OLD TRACTOR DIRECT PURCHASE & COMBINED STOCK =================
router.get('/old-tractors', async (req, res) => {
  const bQuery = branchScopeQuery(req.user);
  const [purchases, exchangeSales] = await Promise.all([
    OldTractorPurchase.find(bQuery).sort({ createdAt: -1 }),
    Sale.find({ ...bQuery, exchangeTractor: true }).sort({ createdAt: -1 }),
  ]);
  return res.json({ purchases, exchangeSales: exchangeSales.map((s) => sanitizeSale(s, req.user.role)) });
});

router.post('/old-tractors', requireRoles('owner', 'manager'), async (req, res) => {
  const form = req.body || {};
  if (!form.sellerName || !form.brand || !form.model || !form.purchasePrice) {
    return res.status(400).json({ error: 'Seller Name, Brand, Model, and Purchase Price are required.' });
  }
  const branch = hasAllBranchAccess(req.user) ? form.branch || 'HQ' : req.user.branch;
  const count = await OldTractorPurchase.countDocuments();
  const id = `OTP-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-2)}`;

  const doc = await OldTractorPurchase.create({
    id,
    date: form.date || todayISTDate(),
    branch,
    sellerName: form.sellerName,
    sellerPhone: form.sellerPhone || '',
    sellerVillage: form.sellerVillage || '',
    brand: form.brand,
    model: form.model,
    year: form.year || '',
    regNo: String(form.regNo || '').toUpperCase(),
    chassisNo: String(form.chassisNo || '').toUpperCase(),
    engineNo: String(form.engineNo || '').toUpperCase(),
    condition: form.condition || 'Good',
    purchasePrice: Number(form.purchasePrice),
    resaleStatus: form.resaleStatus || 'In Stock',
    resalePrice: Number(form.resalePrice || 0),
    buyerName: form.buyerName || '',
    buyerPhone: form.buyerPhone || '',
    notes: form.notes || '',
    recordedBy: req.user.name,
  });

  await logAudit(req.user, {
    branch,
    module: 'Old Tractor Purchase',
    action: `Purchased old tractor ${id}: ${doc.brand} ${doc.model} (${doc.regNo || 'No Reg'}) from ${doc.sellerName} for ${formatINR(doc.purchasePrice)}.`,
    severity: 'info',
  });
  return res.status(201).json({ purchase: doc });
});

router.patch('/old-tractors/:id', requireRoles('owner', 'manager'), async (req, res) => {
  const doc = await OldTractorPurchase.findOne({ id: req.params.id });
  if (!doc) return res.status(404).json({ error: 'Old tractor purchase not found.' });

  const f = req.body || {};
  if (f.resaleStatus) doc.resaleStatus = f.resaleStatus;
  if (f.resalePrice !== undefined) doc.resalePrice = Number(f.resalePrice);
  if (f.buyerName !== undefined) doc.buyerName = f.buyerName;
  if (f.buyerPhone !== undefined) doc.buyerPhone = f.buyerPhone;
  if (f.condition !== undefined) doc.condition = f.condition;
  if (f.notes !== undefined) doc.notes = f.notes;
  await doc.save();

  await logAudit(req.user, {
    branch: doc.branch,
    module: 'Old Tractor Purchase',
    action: `Updated ${doc.id} (${doc.brand} ${doc.model}): Status=${doc.resaleStatus}, Resale=${formatINR(doc.resalePrice)}.`,
    severity: 'info',
  });
  return res.json({ purchase: doc });
});

router.delete('/old-tractors/:id', requireRoles('owner'), async (req, res) => {
  const doc = await OldTractorPurchase.findOne({ id: req.params.id });
  if (!doc) return res.status(404).json({ error: 'Old tractor record not found.' });
  await OldTractorPurchase.deleteOne({ id: doc.id });
  await logAudit(req.user, {
    branch: doc.branch,
    module: 'Old Tractor Purchase',
    action: `ADMIN DELETED Old Tractor Purchase ${doc.id} (${doc.brand} ${doc.model}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: doc.id });
});

// ================= PARTS ENTRY (Admin, Accountant & Parts Manager) + DELETE (Admin) =================
router.post('/parts', requireRoles('owner', 'accountant', 'parts_manager'), async (req, res) => {
  const f = req.body || {};
  const sku = String(f.sku || '').toUpperCase().trim();
  const hsnCode = String(f.hsnCode || '').toUpperCase().trim();
  if (!sku || !hsnCode || !f.name || !f.minSellingPrice || !f.mrp) {
    return res.status(400).json({ error: 'Parts Number, HSN Code, Part Name, Min Selling Price, and MRP are required.' });
  }
  const exists = await Part.findOne({ sku });
  if (exists) return res.status(409).json({ error: `Parts Number ${sku} already exists.` });

  const stockHQ = Math.max(0, Number(f.stockHQ || 0));
  const stockB1 = Math.max(0, Number(f.stockB1 || 0));
  const stockB2 = Math.max(0, Number(f.stockB2 || 0));

  const part = await Part.create({
    sku,
    hsnCode,
    name: f.name,
    category: f.category || 'General',
    purchaseCost: Number(f.purchaseCost || Math.round(Number(f.minSellingPrice) * 0.8)),
    minSellingPrice: Number(f.minSellingPrice),
    mrp: Number(f.mrp),
    fastMoving: Boolean(f.fastMoving ?? true),
    highValue: Boolean(f.highValue ?? false),
    stock: {
      HQ: stockHQ,
      B1: stockB1,
      B2: stockB2,
    },
    ph: {
      HQ: Math.max(0, Number(f.phHQ ?? stockHQ)),
      B1: Math.max(0, Number(f.phB1 ?? stockB1)),
      B2: Math.max(0, Number(f.phB2 ?? stockB2)),
    },
    inTransit: { HQ: 0, B1: 0, B2: 0 },
    location: f.location || '',
    supplier: f.supplier || '',
    partNotes: f.partNotes || '',
  });

  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Parts & Stock',
    action: `Added Part ${part.sku} (HSN: ${part.hsnCode || '—'}): ${part.name} (HQ:${part.stock.HQ}, B1:${part.stock.B1}, B2:${part.stock.B2}, MRP ${formatINR(part.mrp)}).`,
    severity: 'info',
  });
  return res.status(201).json({ part: sanitizePart(part, req.user.role) });
});

// ================= BULK PARTS IMPORT FROM EXCEL / CSV (STRICTLY PARTS MANAGER ONLY) =================
function round2(n) {
  const num = Number(n || 0);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

router.post('/parts/bulk', requireRoles('parts_manager'), async (req, res) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const rawMode = String(req.body?.mode || 'upsert').toLowerCase().trim();
    const mode = ['skip', 'add', 'upsert'].includes(rawMode) ? rawMode : 'upsert';
    const rawTarget = String(req.body?.targetBranch || 'MULTI').toUpperCase().trim();
    const targetBranch = ['HQ', 'B1', 'B2'].includes(rawTarget) ? rawTarget : 'MULTI';

    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'No valid spare parts rows provided for upload.' });
    }
    if (rawItems.length > 15000) {
      return res.status(400).json({ error: 'Maximum 15,000 parts allowed per bulk upload.' });
    }

    const dedup = new Map();
    let skippedInvalid = 0;
    let duplicatesMerged = 0;

    for (const row of rawItems) {
      const sku = String(row?.sku || '').toUpperCase().trim();
      const name = String(row?.name || '').trim();
      if (!sku || !name) {
        skippedInvalid += 1;
        continue;
      }

      const hsnCode = String(row?.hsnCode || '').toUpperCase().trim();
      const mrp = Math.max(0, round2(row?.mrp));
      const hasNdp = row?.purchaseCost !== undefined && row?.purchaseCost !== '' && row?.purchaseCost !== null;
      const ndpRate = hasNdp
        ? Math.max(0, round2(row.purchaseCost))
        : Math.max(0, round2(mrp * 0.8));
      const minSellRaw = Math.max(0, round2(row?.minSellingPrice));
      const minSellingPrice = minSellRaw > 0 ? minSellRaw : mrp;

      const stockHQ = Math.max(0, Math.round(Number(row?.stockHQ || 0) || 0));
      const stockB1 = Math.max(0, Math.round(Number(row?.stockB1 || 0) || 0));
      const stockB2 = Math.max(0, Math.round(Number(row?.stockB2 || 0) || 0));
      const hasExplicitBranchStock = row?.branchStock !== undefined && row?.branchStock !== '' && row?.branchStock !== null;
      const fallbackBranchStock = hasExplicitBranchStock ? Math.max(0, Math.round(Number(row.branchStock || 0) || 0)) : 0;
      const branchStock =
        targetBranch === 'HQ'
          ? (stockHQ > 0 ? stockHQ : fallbackBranchStock)
          : targetBranch === 'B1'
          ? (stockB1 > 0 ? stockB1 : fallbackBranchStock)
          : targetBranch === 'B2'
          ? (stockB2 > 0 ? stockB2 : fallbackBranchStock)
          : 0;
      const branchInTransit = Math.max(0, Math.round(Number(row?.inTransit || 0) || 0));

      const rawTotalNdp = row?.totalAmountNdp !== undefined && row?.totalAmountNdp !== '' && row?.totalAmountNdp !== null
        ? Math.max(0, round2(row.totalAmountNdp))
        : round2(branchStock * ndpRate);
      const rawTotalMrp = row?.totalAmountMrp !== undefined && row?.totalAmountMrp !== '' && row?.totalAmountMrp !== null
        ? Math.max(0, round2(row.totalAmountMrp))
        : round2(branchStock * mrp);

      const prev = dedup.get(sku);
      if (prev) {
        duplicatesMerged += 1;
        if (targetBranch !== 'MULTI') {
          const sumStock = prev.branchStock + branchStock;
          const sumTransit = prev.inTransit + branchInTransit;
          const maxMrp = Math.max(prev.mrp, mrp);
          const maxNdp = Math.max(prev.purchaseCost, ndpRate);
          const maxMinSell = Math.max(prev.minSellingPrice, minSellingPrice);
          prev.branchStock = sumStock;
          prev.inTransit = sumTransit;
          prev.mrp = maxMrp;
          prev.purchaseCost = maxNdp;
          prev.minSellingPrice = maxMinSell > 0 ? maxMinSell : maxMrp;
          prev.totalAmountMrp = round2(sumStock * maxMrp);
          prev.totalAmountNdp = round2(sumStock * maxNdp);
        } else {
          const sumHQ = prev.stockHQ + stockHQ;
          const sumB1 = prev.stockB1 + stockB1;
          const sumB2 = prev.stockB2 + stockB2;
          prev.stockHQ = sumHQ;
          prev.stockB1 = sumB1;
          prev.stockB2 = sumB2;
          prev.mrp = Math.max(prev.mrp, mrp);
          prev.purchaseCost = Math.max(prev.purchaseCost, ndpRate);
          prev.minSellingPrice = Math.max(prev.minSellingPrice, minSellingPrice) || prev.mrp;
        }
        if (hsnCode && !prev.hsnCode) prev.hsnCode = hsnCode;
        if (row?.productCategory && !prev.productCategory) prev.productCategory = String(row.productCategory).trim();
        if (row?.jdType && !prev.jdType) prev.jdType = String(row.jdType).trim();
        if (row?.consumable && !prev.consumable) prev.consumable = String(row.consumable).trim();
        if (row?.branchCode && !prev.branchCode) prev.branchCode = String(row.branchCode).trim();
        if (row?.branchName && !prev.branchName) prev.branchName = String(row.branchName).trim();
        if (row?.branchSapCode && !prev.branchSapCode) prev.branchSapCode = String(row.branchSapCode).trim();
      } else {
        dedup.set(sku, {
          sku,
          hsnCode,
          name,
          productCategory: String(row?.productCategory || '').trim(),
          category: String(row?.category || '').trim() || 'General',
          jdType: String(row?.jdType || '').trim(),
          consumable: String(row?.consumable || '').trim(),
          branchCode: String(row?.branchCode || '').trim(),
          branchName: String(row?.branchName || '').trim(),
          branchSapCode: String(row?.branchSapCode || '').trim(),
          purchaseCost: ndpRate,
          minSellingPrice,
          mrp,
          highValue: Boolean(row?.highValue),
          stockHQ,
          stockB1,
          stockB2,
          branchStock,
          inTransit: branchInTransit,
          totalAmountNdp: rawTotalNdp,
          totalAmountMrp: rawTotalMrp,
          location: String(row?.location || '').trim(),
          supplier: String(row?.supplier || '').trim(),
          partNotes: String(row?.partNotes || '').trim(),
        });
      }
    }

    const cleanItems = Array.from(dedup.values());
    if (cleanItems.length === 0) {
      return res.status(400).json({ error: 'All uploaded rows were invalid (Parts Number & Spare Part Name are required).' });
    }

    const existingDocs = await Part.find({ sku: { $in: cleanItems.map((i) => i.sku) } }).lean();
    const existingMap = new Map(existingDocs.map((d) => [d.sku, d]));

    let inserted = 0;
    let updated = 0;
    let stockChangedCount = 0;
    let skippedExisting = 0;
    const bulkOps = [];
    const insertedSkus = [];
    const previousDocs = [];

    for (const item of cleanItems) {
      const existing = existingMap.get(item.sku);
      if (existing) {
        if (mode === 'skip') {
          skippedExisting += 1;
          continue;
        }
        updated += 1;
        const { _id, __v, ...snapshot } = existing;
        previousDocs.push(snapshot);
        if (targetBranch !== 'MULTI') {
          const prevBranchStock = Number(existing.stock?.[targetBranch] || 0);
          const prevBranchTransit = Number(existing.inTransit?.[targetBranch] || 0);
          const newBranchStock = mode === 'add' ? prevBranchStock + item.branchStock : item.branchStock;
          const newBranchTransit = mode === 'add' ? prevBranchTransit + item.inTransit : item.inTransit;
          if (newBranchStock !== prevBranchStock || newBranchTransit !== prevBranchTransit) {
            stockChangedCount += 1;
          }

          const isMainHqAuthoritative =
            targetBranch === 'HQ' ||
            !(
              existing.stock?.HQ > 0 ||
              existing.branchDms?.HQ?.branchName ||
              Number(existing.mrp || 0) > 0
            );
          const finalMrp = isMainHqAuthoritative ? item.mrp : Number(existing.mrp ?? item.mrp);
          const finalNdp = isMainHqAuthoritative ? item.purchaseCost : Number(existing.purchaseCost ?? item.purchaseCost);
          const branchTotalMrp =
            mode === 'add'
              ? round2(newBranchStock * finalMrp)
              : targetBranch === 'HQ'
              ? item.totalAmountMrp
              : round2(newBranchStock * finalMrp);
          const branchTotalNdp =
            mode === 'add'
              ? round2(newBranchStock * finalNdp)
              : targetBranch === 'HQ'
              ? item.totalAmountNdp
              : round2(newBranchStock * finalNdp);

          const updateFields = {
            name: item.name,
            category: item.category,
            purchaseCost: finalNdp,
            mrp: finalMrp,
            [`stock.${targetBranch}`]: newBranchStock,
            [`ph.${targetBranch}`]: newBranchStock,
            [`inTransit.${targetBranch}`]: newBranchTransit,
            [`branchDms.${targetBranch}`]: {
              branchName: item.branchName,
              branchSapCode: item.branchSapCode,
              branchCode: item.branchCode,
              totalAmountNdp: branchTotalNdp,
              totalAmountMrp: branchTotalMrp,
            },
          };
          if (targetBranch === 'HQ') {
            ['B1', 'B2'].forEach((otherBr) => {
              const otherQty = Number(existing.stock?.[otherBr] || 0);
              if (existing.branchDms?.[otherBr]?.branchName || otherQty > 0) {
                updateFields[`branchDms.${otherBr}.totalAmountMrp`] = round2(otherQty * finalMrp);
                updateFields[`branchDms.${otherBr}.totalAmountNdp`] = round2(otherQty * finalNdp);
              }
            });
          }
          if (item.hsnCode) updateFields.hsnCode = item.hsnCode;
          if (item.productCategory) updateFields.productCategory = item.productCategory;
          if (item.jdType) updateFields.jdType = item.jdType;
          if (item.consumable) updateFields.consumable = item.consumable;
          if (item.branchCode) updateFields.branchCode = item.branchCode;
          if (item.location) updateFields.location = item.location;
          if (item.supplier) updateFields.supplier = item.supplier;
          if (!existing.minSellingPrice || existing.minSellingPrice <= 0) {
            updateFields.minSellingPrice = isMainHqAuthoritative ? item.minSellingPrice : finalMrp;
          }
          bulkOps.push({
            updateOne: {
              filter: { sku: item.sku },
              update: { $set: updateFields },
            },
          });
        } else {
          const prevHQ = Number(existing.stock?.HQ || 0);
          const prevB1 = Number(existing.stock?.B1 || 0);
          const prevB2 = Number(existing.stock?.B2 || 0);
          const newHQ = mode === 'add' ? prevHQ + item.stockHQ : item.stockHQ;
          const newB1 = mode === 'add' ? prevB1 + item.stockB1 : item.stockB1;
          const newB2 = mode === 'add' ? prevB2 + item.stockB2 : item.stockB2;
          if (newHQ !== prevHQ || newB1 !== prevB1 || newB2 !== prevB2) {
            stockChangedCount += 1;
          }
          const updateFields = {
            name: item.name,
            category: item.category,
            purchaseCost: item.purchaseCost,
            minSellingPrice: item.minSellingPrice,
            mrp: item.mrp,
            highValue: item.highValue,
            stock: { HQ: newHQ, B1: newB1, B2: newB2 },
            location: item.location,
            supplier: item.supplier,
          };
          if (item.hsnCode) updateFields.hsnCode = item.hsnCode;
          bulkOps.push({
            updateOne: {
              filter: { sku: item.sku },
              update: { $set: updateFields },
            },
          });
        }
      } else {
        inserted += 1;
        stockChangedCount += 1;
        insertedSkus.push(item.sku);
        const stockObj =
          targetBranch === 'HQ'
            ? { HQ: item.branchStock, B1: 0, B2: 0 }
            : targetBranch === 'B1'
            ? { HQ: 0, B1: item.branchStock, B2: 0 }
            : targetBranch === 'B2'
            ? { HQ: 0, B1: 0, B2: item.branchStock }
            : { HQ: item.stockHQ, B1: item.stockB1, B2: item.stockB2 };
        const transitObj =
          targetBranch === 'HQ'
            ? { HQ: item.inTransit, B1: 0, B2: 0 }
            : targetBranch === 'B1'
            ? { HQ: 0, B1: item.inTransit, B2: 0 }
            : targetBranch === 'B2'
            ? { HQ: 0, B1: 0, B2: item.inTransit }
            : { HQ: 0, B1: 0, B2: 0 };

        const emptyDms = { branchName: '', branchSapCode: '', branchCode: '', totalAmountNdp: 0, totalAmountMrp: 0 };
        const branchDms = {
          HQ: targetBranch === 'HQ' ? { branchName: item.branchName, branchSapCode: item.branchSapCode, branchCode: item.branchCode, totalAmountNdp: item.totalAmountNdp, totalAmountMrp: item.totalAmountMrp } : emptyDms,
          B1: targetBranch === 'B1' ? { branchName: item.branchName, branchSapCode: item.branchSapCode, branchCode: item.branchCode, totalAmountNdp: item.totalAmountNdp, totalAmountMrp: item.totalAmountMrp } : emptyDms,
          B2: targetBranch === 'B2' ? { branchName: item.branchName, branchSapCode: item.branchSapCode, branchCode: item.branchCode, totalAmountNdp: item.totalAmountNdp, totalAmountMrp: item.totalAmountMrp } : emptyDms,
        };

        bulkOps.push({
          insertOne: {
            document: {
              sku: item.sku,
              hsnCode: item.hsnCode || '',
              name: item.name,
              productCategory: item.productCategory,
              category: item.category,
              jdType: item.jdType,
              consumable: item.consumable,
              branchCode: item.branchCode,
              purchaseCost: item.purchaseCost,
              minSellingPrice: item.minSellingPrice,
              mrp: item.mrp,
              fastMoving: true,
              highValue: item.highValue,
              stock: stockObj,
              ph: { ...stockObj },
              inTransit: transitObj,
              branchDms,
              location: item.location,
              supplier: item.supplier || (item.jdType === 'JD' ? 'John Deere OEM' : ''),
              partNotes: item.partNotes,
            },
          },
        });
      }
    }

    for (let i = 0; i < bulkOps.length; i += 1000) {
      await Part.bulkWrite(bulkOps.slice(i, i + 1000), { ordered: false });
    }

    let uploadBatch = null;
    if (inserted > 0 || updated > 0) {
      const batchId = `PUB-${Date.now().toString(36).toUpperCase()}`;
      const fileName = String(req.body?.fileName || '').trim();
      const snapshotGzip = zlib.gzipSync(Buffer.from(JSON.stringify({ insertedSkus, previousDocs })));
      uploadBatch = await PartUploadBatch.create({
        batchId,
        fileName,
        uploadedBy: req.user.name || req.user.role,
        uploadedByRole: req.user.role,
        targetBranch,
        mode,
        ts: nowTimestamp(),
        insertedCount: inserted,
        updatedCount: updated,
        snapshotGzip,
        undone: false,
      });

      // Keep only latest 5 bulk upload snapshots so database stays compact
      const oldBatches = await PartUploadBatch.find().sort({ createdAt: -1 }).skip(5).select('_id').lean();
      if (oldBatches.length > 0) {
        await PartUploadBatch.deleteMany({ _id: { $in: oldBatches.map((b) => b._id) } });
      }
    }

    await logAudit(req.user, {
      branch: targetBranch === 'MULTI' ? 'HQ' : targetBranch,
      module: 'Parts & Stock',
      action: `PARTS MANAGER BULK UPLOAD (${targetBranch} · ${mode.toUpperCase()}): Inserted ${inserted}, Updated ${updated} (${stockChangedCount} stock values changed), Duplicates Merged ${duplicatesMerged}, Skipped ${skippedExisting}, Invalid ${skippedInvalid}.`,
      severity: 'info',
    });

    return res.status(201).json({
      batchId: uploadBatch?.batchId || null,
      targetBranch,
      mode,
      inserted,
      updated,
      stockChangedCount,
      duplicatesMerged,
      skippedExisting,
      skippedInvalid,
      totalProcessed: cleanItems.length,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// UNDO Last Bulk Upload — Available to BOTH Parts Manager & Owner (Admin)
// Restores every modified existing part back to exact pre-upload snapshot and deletes newly inserted mistake rows.
router.post('/parts/bulk/undo', requireRoles('owner', 'parts_manager'), async (req, res) => {
  try {
    const requestedBatchId = String(req.body?.batchId || '').trim();
    const batch = requestedBatchId
      ? await PartUploadBatch.findOne({ batchId: requestedBatchId, undone: false })
      : await PartUploadBatch.findOne({ undone: false }).sort({ createdAt: -1 });

    if (!batch) {
      return res.status(404).json({ error: 'Undo karne ke liye koi recent Bulk Upload batch nahi mila.' });
    }

    const rawJson = zlib.gunzipSync(batch.snapshotGzip).toString('utf8');
    const { insertedSkus = [], previousDocs = [] } = JSON.parse(rawJson);

    if (insertedSkus.length > 0) {
      for (let i = 0; i < insertedSkus.length; i += 2000) {
        await Part.deleteMany({ sku: { $in: insertedSkus.slice(i, i + 2000) } });
      }
    }

    if (previousDocs.length > 0) {
      const restoreOps = previousDocs.map((doc) => ({
        replaceOne: {
          filter: { sku: doc.sku },
          replacement: doc,
          upsert: true,
        },
      }));
      for (let i = 0; i < restoreOps.length; i += 1000) {
        await Part.bulkWrite(restoreOps.slice(i, i + 1000), { ordered: false });
      }
    }

    batch.undone = true;
    batch.undoneBy = req.user.name || req.user.role;
    batch.undoneAt = nowTimestamp();
    await batch.save();

    await logAudit(req.user, {
      branch: batch.targetBranch === 'MULTI' ? 'HQ' : batch.targetBranch,
      module: 'Parts & Stock',
      action: `${req.user.role.toUpperCase()} UNDID BULK UPLOAD ${batch.batchId}${batch.fileName ? ` (${batch.fileName})` : ''} (${batch.targetBranch}): Restored ${previousDocs.length} existing parts & removed ${insertedSkus.length} newly added parts.`,
      severity: 'warning',
    });

    return res.json({
      undone: true,
      batchId: batch.batchId,
      fileName: batch.fileName,
      targetBranch: batch.targetBranch,
      restoredCount: previousDocs.length,
      deletedCount: insertedSkus.length,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ================= PART DETAIL & EDIT (Admin & Parts Manager edit all; Accountant PH-only; Manager view-only) =================
router.get('/parts/:sku', requireRoles('owner', 'accountant', 'manager', 'parts_manager'), async (req, res) => {
  const sku = String(req.params.sku || '').toUpperCase().trim();
  const part = await Part.findOne({ sku });
  if (!part) return res.status(404).json({ error: `Spare part ${sku} not found.` });

  const [transfers, bills] = await Promise.all([
    Transfer.find({ $or: [{ sku }, { 'items.sku': sku }] }).sort({ createdAt: -1 }).limit(20),
    ManualBill.find({ $or: [{ sku }, { 'items.sku': sku }] }).sort({ createdAt: -1 }).limit(20),
  ]);

  return res.json({
    part: sanitizePart(part, req.user.role),
    transfers,
    bills: bills.map((b) => sanitizeAlertFields(b, req.user.role)),
  });
});

router.patch('/parts/:sku', requireRoles('owner', 'accountant', 'parts_manager'), async (req, res) => {
  const sku = String(req.params.sku || '').toUpperCase().trim();
  const part = await Part.findOne({ sku });
  if (!part) return res.status(404).json({ error: `Spare part ${sku} not found.` });

  const f = req.body || {};
  // Accountant can ONLY edit PH counts; all other stock & pricing details remain frozen
  if (req.user.role === 'accountant') {
    part.ph = {
      HQ: f.phHQ !== undefined ? Math.max(0, Number(f.phHQ)) : Number(part.ph?.HQ ?? part.stock?.HQ ?? 0),
      B1: f.phB1 !== undefined ? Math.max(0, Number(f.phB1)) : Number(part.ph?.B1 ?? part.stock?.B1 ?? 0),
      B2: f.phB2 !== undefined ? Math.max(0, Number(f.phB2)) : Number(part.ph?.B2 ?? part.stock?.B2 ?? 0),
    };
    part.markModified('ph');
    await part.save();

    await logAudit(req.user, {
      branch: 'HQ',
      module: 'Parts & Stock',
      action: `ACCOUNTANT UPDATED PH Counts for ${part.sku} (${part.name}): HQ PH=${part.ph.HQ}, B1 PH=${part.ph.B1}, B2 PH=${part.ph.B2}.`,
      severity: 'info',
    });

    return res.json({ part: sanitizePart(part, req.user.role) });
  }

  const isOwner = req.user.role === 'owner';
  if (f.hsnCode !== undefined) part.hsnCode = String(f.hsnCode || '').toUpperCase().trim();
  if (f.name !== undefined) part.name = String(f.name).trim();
  if (f.productCategory !== undefined) part.productCategory = String(f.productCategory || '').trim();
  if (f.category !== undefined) part.category = String(f.category).trim();
  if (f.jdType !== undefined) part.jdType = String(f.jdType || '').trim();
  if (f.consumable !== undefined) part.consumable = String(f.consumable || '').trim();
  if (f.branchCode !== undefined) part.branchCode = String(f.branchCode || '').trim();
  if (f.purchaseCost !== undefined) part.purchaseCost = Math.max(0, round2(f.purchaseCost));
  if (isOwner && f.minSellingPrice !== undefined) part.minSellingPrice = Math.max(0, round2(f.minSellingPrice));
  if (f.mrp !== undefined) part.mrp = Math.max(0, round2(f.mrp));
  if (f.highValue !== undefined) part.highValue = Boolean(f.highValue);
  if (f.fastMoving !== undefined) part.fastMoving = Boolean(f.fastMoving);
  if (f.location !== undefined) part.location = String(f.location || '');
  if (f.supplier !== undefined) part.supplier = String(f.supplier || '');
  if (f.partNotes !== undefined) part.partNotes = String(f.partNotes || '');

  const addHQ = Math.max(0, Number(f.addStockHQ || 0));
  const addB1 = Math.max(0, Number(f.addStockB1 || 0));
  const addB2 = Math.max(0, Number(f.addStockB2 || 0));
  const hasIncomingAdd = addHQ > 0 || addB1 > 0 || addB2 > 0;

  part.stock = {
    HQ: hasIncomingAdd
      ? Math.max(0, Number(part.stock?.HQ || 0) + addHQ)
      : f.stockHQ !== undefined
      ? Math.max(0, Number(f.stockHQ))
      : Number(part.stock?.HQ || 0),
    B1: hasIncomingAdd
      ? Math.max(0, Number(part.stock?.B1 || 0) + addB1)
      : f.stockB1 !== undefined
      ? Math.max(0, Number(f.stockB1))
      : Number(part.stock?.B1 || 0),
    B2: hasIncomingAdd
      ? Math.max(0, Number(part.stock?.B2 || 0) + addB2)
      : f.stockB2 !== undefined
      ? Math.max(0, Number(f.stockB2))
      : Number(part.stock?.B2 || 0),
  };
  part.ph = {
    HQ: isOwner && f.phHQ !== undefined ? Math.max(0, Number(f.phHQ)) : Number(part.ph?.HQ ?? part.stock.HQ),
    B1: isOwner && f.phB1 !== undefined ? Math.max(0, Number(f.phB1)) : Number(part.ph?.B1 ?? part.stock.B1),
    B2: isOwner && f.phB2 !== undefined ? Math.max(0, Number(f.phB2)) : Number(part.ph?.B2 ?? part.stock.B2),
  };
  if (f.inTransitHQ !== undefined || f.inTransitB1 !== undefined || f.inTransitB2 !== undefined) {
    part.inTransit = {
      HQ: f.inTransitHQ !== undefined ? Math.max(0, Number(f.inTransitHQ)) : Number(part.inTransit?.HQ || 0),
      B1: f.inTransitB1 !== undefined ? Math.max(0, Number(f.inTransitB1)) : Number(part.inTransit?.B1 || 0),
      B2: f.inTransitB2 !== undefined ? Math.max(0, Number(f.inTransitB2)) : Number(part.inTransit?.B2 || 0),
    };
    part.markModified('inTransit');
  }
  if (part.branchDms) {
    ['HQ', 'B1', 'B2'].forEach((br) => {
      if (part.branchDms[br]) {
        const qty = Number(part.stock?.[br] || 0);
        part.branchDms[br].branchCode = part.branchCode || part.branchDms[br].branchCode || '';
        part.branchDms[br].totalAmountMrp = round2(qty * Number(part.mrp || 0));
        part.branchDms[br].totalAmountNdp = round2(qty * Number(part.purchaseCost || 0));
      }
    });
    part.markModified('branchDms');
  }
  part.markModified('stock');
  part.markModified('ph');
  await part.save();

  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Parts & Stock',
    action: `${req.user.role.toUpperCase()} UPDATED Part ${part.sku} (${part.name})${hasIncomingAdd ? ` [Added Stock HQ:+${addHQ}, B1:+${addB1}, B2:+${addB2}]` : ''}: MRP ${formatINR(part.mrp)}, HQ:${part.stock.HQ}, B1:${part.stock.B1}, B2:${part.stock.B2}.`,
    severity: 'info',
  });

  return res.json({ part: sanitizePart(part, req.user.role) });
});

router.post('/parts/:sku/receive-transit', requireRoles('owner', 'parts_manager', 'manager', 'storekeeper'), async (req, res) => {
  const sku = String(req.params.sku || '').toUpperCase().trim();
  const part = await Part.findOne({ sku });
  if (!part) return res.status(404).json({ error: `Spare part ${sku} not found.` });

  const branch = ['HQ', 'B1', 'B2'].includes(req.body?.branch) ? req.body.branch : 'HQ';
  const curTransit = Math.max(0, Number(part.inTransit?.[branch] || 0));
  if (curTransit <= 0) {
    return res.status(400).json({ error: `No Company In-Transit stock pending at ${branch} for ${sku}.` });
  }

  const addToStock = req.body?.addToStock !== false;
  const requested = req.body?.qtyReceived !== undefined ? Math.max(0, Math.round(Number(req.body.qtyReceived))) : curTransit;
  const qty = Math.min(curTransit, requested);
  if (qty <= 0) return res.status(400).json({ error: 'Received quantity must be positive.' });

  part.inTransit = {
    HQ: Number(part.inTransit?.HQ || 0),
    B1: Number(part.inTransit?.B1 || 0),
    B2: Number(part.inTransit?.B2 || 0),
    [branch]: Math.max(0, curTransit - qty),
  };
  part.markModified('inTransit');

  if (addToStock) {
    const prevStock = Number(part.stock?.[branch] || 0);
    part.stock = {
      HQ: Number(part.stock?.HQ || 0),
      B1: Number(part.stock?.B1 || 0),
      B2: Number(part.stock?.B2 || 0),
      [branch]: prevStock + qty,
    };
    part.markModified('stock');
    if (part.branchDms?.[branch]) {
      part.branchDms[branch].totalAmountMrp = round2(part.stock[branch] * Number(part.mrp || 0));
      part.branchDms[branch].totalAmountNdp = round2(part.stock[branch] * Number(part.purchaseCost || 0));
      part.markModified('branchDms');
    }
  }
  await part.save();

  await logAudit(req.user, {
    branch,
    module: 'Parts & Stock',
    action: addToStock
      ? `RECEIVED COMPANY IN-TRANSIT for ${part.sku} (${part.name}) at ${branch}: In-Transit ${curTransit} → ${part.inTransit[branch]}, Stock +${qty} (Now ${part.stock[branch]}).`
      : `CLEARED COMPANY IN-TRANSIT for ${part.sku} (${part.name}) at ${branch}: ${curTransit} → ${part.inTransit[branch]} (No stock added).`,
    severity: 'info',
  });

  return res.json({ part: sanitizePart(part, req.user.role) });
});

router.delete('/parts/:sku', requireRoles('owner', 'parts_manager'), async (req, res) => {
  const part = await Part.findOne({ sku: req.params.sku });
  if (!part) return res.status(404).json({ error: 'Part not found.' });
  await Part.deleteOne({ sku: part.sku });
  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Parts & Stock',
    action: `${req.user.role.toUpperCase()} DELETED Spare Part ${part.sku} (${part.name}).`,
    severity: 'warning',
  });
  return res.json({ deletedSku: part.sku });
});

function getTransferItemLines(tr) {
  if (Array.isArray(tr?.items) && tr.items.length > 0) {
    return tr.items;
  }
  if (tr?.sku) {
    return [
      {
        sku: tr.sku,
        partName: tr.partName || tr.sku,
        qtyDispatched: Number(tr.qtyDispatched || 0),
        qtyReceived: tr.qtyReceived,
        unitPrice: Number(tr.unitPrice || 0),
        totalTransferPrice: Number(tr.totalTransferPrice || 0),
      },
    ];
  }
  return [];
}

router.delete('/transfers/:id', requireRoles('owner', 'parts_manager'), async (req, res) => {
  const tr = await Transfer.findOne({ id: req.params.id });
  if (!tr) return res.status(404).json({ error: 'Transfer record not found.' });

  const itemLines = getTransferItemLines(tr);
  if (tr.status === 'In-Transit') {
    const fromBr = tr.fromBranch || 'HQ';
    const partBulkOps = itemLines.map((row) => ({
      updateOne: {
        filter: { sku: row.sku },
        update: {
          $inc: {
            [`stock.${fromBr}`]: Number(row.qtyDispatched || 0),
            [`inTransit.${tr.toBranch}`]: -Number(row.qtyDispatched || 0),
          },
        },
      },
    }));
    if (partBulkOps.length > 0) {
      await Part.bulkWrite(partBulkOps);
      await Part.updateMany(
        { sku: { $in: itemLines.map((r) => r.sku) }, [`inTransit.${tr.toBranch}`]: { $lt: 0 } },
        { $set: { [`inTransit.${tr.toBranch}`]: 0 } }
      );
    }
  } else {
    // Reverse verified/received stock back to sender branch and remove destination transfer balance
    const fromBr = tr.fromBranch || 'HQ';
    const partBulkOps = [];
    for (const row of itemLines) {
      const disp = Number(row.qtyDispatched || 0);
      const rec = Number(row.qtyReceived ?? disp);
      if (disp > 0 || rec > 0) {
        partBulkOps.push({
          updateOne: {
            filter: { sku: row.sku },
            update: {
              $inc: {
                [`stock.${fromBr}`]: disp,
                [`stock.${tr.toBranch}`]: -rec,
              },
            },
          },
        });
      }
    }
    if (partBulkOps.length > 0) {
      await Part.bulkWrite(partBulkOps);
      await Part.updateMany(
        { sku: { $in: itemLines.map((r) => r.sku) }, [`stock.${tr.toBranch}`]: { $lt: 0 } },
        { $set: { [`stock.${tr.toBranch}`]: 0 } }
      );
    }

    const deductVal =
      Array.isArray(tr.items) && tr.items.length > 0
        ? tr.items.reduce((s, r) => s + Number(r.totalTransferPrice || Number(r.qtyReceived || 0) * Number(r.unitPrice || 0)), 0)
        : Number(tr.totalTransferPrice || Number(tr.qtyReceived || 0) * Number(tr.unitPrice || 0));
    if (deductVal > 0) {
      const destBranch = await Branch.findOne({ id: tr.toBranch });
      if (destBranch) {
        destBranch.transferAddedTotal = Math.max(0, Number(destBranch.transferAddedTotal || 0) - deductVal);
        await destBranch.save();
      }
    }
  }
  await Transfer.deleteOne({ id: tr.id });
  await logAudit(req.user, {
    branch: tr.toBranch,
    module: 'Stock Transfer',
    action: `ADMIN DELETED Transfer ${tr.id} (${tr.partName}, ${tr.qtyDispatched} pcs).`,
    severity: 'warning',
  });
  return res.json({ deletedId: tr.id });
});

// ================= MULTI-BRANCH STOCK TRANSFERS (1 Bill = 1 Transfer Doc + Transfer Price Ledger) =================
router.post('/transfers', requireRoles('owner', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  const { fromBranch = 'HQ', toBranch = 'B1', sku, qty, note } = req.body || {};
  const q = Number(qty);
  if (!fromBranch || !toBranch || fromBranch === toBranch) {
    return res.status(400).json({ error: 'From Branch and To Branch must be different.' });
  }
  const part = await Part.findOne({ sku });
  const avail = Number(part?.stock?.[fromBranch] ?? 0);
  if (!part || avail < q) {
    return res.status(400).json({ error: `Not enough ${fromBranch} stock to dispatch (Available: ${avail}).` });
  }
  part.stock[fromBranch] = avail - q;
  part.inTransit[toBranch] = (part.inTransit[toBranch] || 0) + q;
  part.markModified('stock');
  part.markModified('inTransit');
  await part.save();

  const unitPrice = Number(part.minSellingPrice || 0);
  const totalTransferPrice = q * unitPrice;

  const count = await Transfer.countDocuments();
  const id = `IBT-${883 + count}-${Date.now().toString().slice(-2)}`;
  const tr = await Transfer.create({
    id,
    date: todayISTDate(),
    fromBranch,
    toBranch,
    sku,
    partName: part.name,
    qtyDispatched: q,
    qtyReceived: null,
    unitPrice,
    totalTransferPrice,
    items: [
      {
        sku,
        hsnCode: part.hsnCode || '',
        partName: part.name,
        qtyDispatched: q,
        qtyReceived: null,
        unitPrice,
        totalTransferPrice,
      },
    ],
    status: 'In-Transit',
    requestedBy: req.user.name,
    photoAttached: false,
    note: note || `${fromBranch} → ${toBranch} dispatch`,
  });

  await logAudit(req.user, {
    branch: toBranch,
    module: 'Stock Transfer',
    action: `Dispatched ${id}: ${q} × ${part.name} (${fromBranch} → ${toBranch}, Value ${formatINR(totalTransferPrice)}). Locked in In-Transit.`,
    severity: 'info',
  });

  return res.status(201).json({ transfer: tr });
});

// Multi-item Challan Dispatch: creates ONE single Transfer document containing all 50+ items!
router.post('/transfers/batch', requireRoles('owner', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  const { fromBranch = 'HQ', toBranch = 'B1', items = [], note = '' } = req.body || {};
  if (!fromBranch || !toBranch || fromBranch === toBranch) {
    return res.status(400).json({ error: 'From Branch and To Branch must be different.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Kam se kam ek spare part select karke list me add karein.' });
  }

  // Merge duplicate SKUs safely
  const qtyBySku = new Map();
  for (const row of items) {
    const sku = String(row?.sku || '').trim();
    const q = Math.floor(Number(row?.qty || 0));
    if (!sku || q <= 0) {
      return res.status(400).json({ error: 'Har spare part ki quantity 1 ya usse zyada honi chahiye.' });
    }
    qtyBySku.set(sku, (qtyBySku.get(sku) || 0) + q);
  }

  const skus = Array.from(qtyBySku.keys());
  const partsList = await Part.find({ sku: { $in: skus } }).lean();
  const partMap = new Map(partsList.map((p) => [p.sku, p]));

  for (const [sku, q] of qtyBySku.entries()) {
    const part = partMap.get(sku);
    if (!part) {
      return res.status(404).json({ error: `Spare part SKU "${sku}" nahi mila.` });
    }
    const avail = Number(part.stock?.[fromBranch] ?? 0);
    if (avail < q) {
      return res.status(400).json({
        error: `Insufficient ${fromBranch} stock for [${sku}] ${part.name}! Available: ${avail}, Requested: ${q}.`,
      });
    }
  }

  const batchId = `CHLN-${Date.now().toString(36).toUpperCase()}`;
  const today = todayISTDate();
  const baseCount = await Transfer.countDocuments();
  const tsSuffix = Date.now().toString().slice(-3);
  const transferId = `IBT-${883 + baseCount + 1}-${tsSuffix}`;

  const partBulkOps = [];
  const itemLines = [];
  let totalQty = 0;
  let totalValue = 0;

  for (const [sku, q] of qtyBySku.entries()) {
    const part = partMap.get(sku);
    const unitPrice = Number(part.minSellingPrice || 0);
    const rowValue = q * unitPrice;
    totalQty += q;
    totalValue += rowValue;

    partBulkOps.push({
      updateOne: {
        filter: { sku },
        update: {
          $inc: {
            [`stock.${fromBranch}`]: -q,
            [`inTransit.${toBranch}`]: q,
          },
        },
      },
    });

    itemLines.push({
      sku,
      hsnCode: part.hsnCode || '',
      partName: part.name,
      qtyDispatched: q,
      qtyReceived: null,
      unitPrice,
      totalTransferPrice: rowValue,
    });
  }

  if (partBulkOps.length > 0) await Part.bulkWrite(partBulkOps);

  const isSingle = itemLines.length === 1;
  const tr = await Transfer.create({
    id: transferId,
    batchId,
    date: today,
    fromBranch,
    toBranch,
    sku: isSingle ? itemLines[0].sku : `${itemLines[0].sku} (+${itemLines.length - 1} more)`,
    partName: isSingle ? itemLines[0].partName : `${itemLines.length} Spare Parts Dispatch Challan`,
    qtyDispatched: totalQty,
    qtyReceived: null,
    unitPrice: isSingle ? itemLines[0].unitPrice : 0,
    totalTransferPrice: totalValue,
    items: itemLines,
    status: 'In-Transit',
    requestedBy: req.user.name,
    photoAttached: false,
    note: note || `${batchId} · ${fromBranch} → ${toBranch}`,
  });

  await logAudit(req.user, {
    branch: toBranch,
    module: 'Stock Transfer',
    action: `Dispatched ${tr.id} (${batchId}): ${itemLines.length} parts (${totalQty} total pcs) from ${fromBranch} → ${toBranch} (Value ${formatINR(totalValue)}). Locked in In-Transit.`,
    severity: 'info',
  });

  return res.status(201).json({ batchId, transfer: tr, count: itemLines.length, totalQty });
});

router.post('/transfers/:id/receive', requireRoles('owner', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  const tr = await Transfer.findOne({ id: req.params.id });
  if (!tr) return res.status(404).json({ error: 'Transfer not found.' });
  if (tr.status !== 'In-Transit') {
    return res.status(400).json({ error: `Transfer ${tr.id} is already ${tr.status}.` });
  }

  // Internal Control: Sender / sending branch can ONLY view status — ONLY receiving branch can verify receipt!
  const userBranch = String(req.user.branch || 'HQ').toUpperCase();
  const isSameSenderUser =
    tr.requestedBy &&
    req.user.name &&
    String(tr.requestedBy).trim().toLowerCase() === String(req.user.name).trim().toLowerCase();
  if (isSameSenderUser) {
    return res.status(403).json({
      error: `Jo transfer bhejega wo verify nahi kar sakta! Isko sirf receiving branch (${tr.toBranch}) verify karega.`,
    });
  }
  const canVerifyAsIncoming =
    userBranch === tr.toBranch ||
    (req.user.role === 'owner' && userBranch === 'ALL' && tr.toBranch === 'HQ');
  if (!canVerifyAsIncoming) {
    return res.status(403).json({
      error: `Sirf receiving branch (${tr.toBranch}) hi is transit ko verify kar sakta hai (Aapka branch: ${userBranch}).`,
    });
  }

  const itemLines = getTransferItemLines(tr);
  const perItemReceivedMap = new Map();
  if (Array.isArray(req.body?.items)) {
    for (const r of req.body.items) {
      if (r?.sku) perItemReceivedMap.set(String(r.sku).trim(), Math.max(0, Number(r.qtyReceived ?? 0)));
    }
  }

  const skus = [...new Set(itemLines.map((r) => r.sku))];
  const partsList = skus.length > 0 ? await Part.find({ sku: { $in: skus } }).lean() : [];
  const partMap = new Map(partsList.map((p) => [p.sku, p]));

  const partBulkOps = [];
  const updatedItems = [];
  let totalReceived = 0;
  let totalAddedValue = 0;
  let anyShort = false;

  for (const line of itemLines) {
    const qtyDisp = Number(line.qtyDispatched || 0);
    let qtyRec;
    if (perItemReceivedMap.has(line.sku)) {
      qtyRec = Math.min(qtyDisp, perItemReceivedMap.get(line.sku));
    } else if (itemLines.length === 1 && req.body?.qtyReceived !== undefined) {
      qtyRec = Math.min(qtyDisp, Math.max(0, Number(req.body.qtyReceived)));
    } else {
      qtyRec = qtyDisp;
    }

    if (qtyRec < qtyDisp) anyShort = true;
    const part = partMap.get(line.sku);
    const unitPrice = Number(line.unitPrice || part?.minSellingPrice || 0);
    const rowValue = qtyRec * unitPrice;
    totalReceived += qtyRec;
    totalAddedValue += rowValue;

    if (part) {
      partBulkOps.push({
        updateOne: {
          filter: { sku: line.sku },
          update: {
            $inc: {
              [`stock.${tr.toBranch}`]: qtyRec,
              [`inTransit.${tr.toBranch}`]: -qtyDisp,
            },
          },
        },
      });
    }

    updatedItems.push({
      sku: line.sku,
      hsnCode: line.hsnCode || part?.hsnCode || '',
      partName: line.partName || part?.name || line.sku,
      qtyDispatched: qtyDisp,
      qtyReceived: qtyRec,
      unitPrice,
      totalTransferPrice: rowValue,
    });
  }

  if (partBulkOps.length > 0) {
    await Part.bulkWrite(partBulkOps);
    await Part.updateMany(
      { sku: { $in: skus }, [`inTransit.${tr.toBranch}`]: { $lt: 0 } },
      { $set: { [`inTransit.${tr.toBranch}`]: 0 } }
    );
  }

  // Add transferred parts value to destination branch ledger!
  if (totalAddedValue > 0) {
    const destBranch = await Branch.findOne({ id: tr.toBranch });
    if (destBranch) {
      destBranch.transferAddedTotal = Number(destBranch.transferAddedTotal || 0) + totalAddedValue;
      await destBranch.save();
    }
  }

  tr.qtyReceived = totalReceived;
  tr.totalTransferPrice = totalAddedValue;
  if (Array.isArray(tr.items) && tr.items.length > 0) {
    tr.items = updatedItems;
    tr.markModified('items');
  } else if (updatedItems.length === 1) {
    tr.unitPrice = updatedItems[0].unitPrice;
  }
  tr.photoAttached = true;
  tr.status = anyShort ? 'Shortage Flagged' : 'Verified';
  tr.note = anyShort
    ? `Shortage of ${tr.qtyDispatched - totalReceived} pcs! Owner alerted.`
    : `Verified ${updatedItems.length > 1 ? `${updatedItems.length} parts (${totalReceived} pcs)` : `${totalReceived} pcs`} & added ${formatINR(totalAddedValue)} to ${tr.toBranch} parts ledger.`;
  await tr.save();

  await logAudit(req.user, {
    branch: tr.toBranch,
    module: 'Stock Transfer',
    action: anyShort
      ? `SHORTAGE FLAGGED on ${tr.id}: Received ${totalReceived}/${tr.qtyDispatched} pcs across ${updatedItems.length} item(s) (+${formatINR(totalAddedValue)} added to ${tr.toBranch})!`
      : `Verified ${tr.id}: ${totalReceived} pcs across ${updatedItems.length} item(s) received at ${tr.toBranch} (+${formatINR(totalAddedValue)} added to transfer balance).`,
    severity: anyShort ? 'critical' : 'info',
  });

  return res.json({ transfer: tr, isShort: anyShort });
});

// ================= MANUAL PAPER BILLS (Multi-Item + Discount + Auto Stock Update on Accountant Approval) =================
function computePaymentStatus(billedAmount, paidAmount) {
  const b = Number(billedAmount || 0);
  const p = Number(paidAmount || 0);
  if (p <= 0) return 'Unpaid';
  if (b > 0 && p < b) return 'Half Paid';
  return 'Paid';
}

function getBillItemLines(bill) {
  if (Array.isArray(bill?.items) && bill.items.length > 0) {
    return bill.items;
  }
  if (bill?.sku) {
    return [{ sku: bill.sku, qty: Math.max(1, Number(bill.qty || 1)) }];
  }
  return [];
}

router.post('/manual-bills', requireRoles('owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  const form = req.body || {};
  const book = await BillBook.findOne({ id: form.bookId });
  const branch = !hasAllBranchAccess(req.user)
    ? req.user.branch
    : book?.branch || form.branch || 'HQ';

  // Support both multi-item array and single { sku, qty }
  const rawItems = Array.isArray(form.items) && form.items.length > 0
    ? form.items
    : form.sku
    ? [{ sku: form.sku, qty: form.qty || 1, unitRate: form.unitRate }]
    : [];

  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Bill me kam se kam ek spare part item add karein.' });
  }

  const qtyBySku = new Map();
  for (const row of rawItems) {
    const sku = String(row?.sku || '').trim();
    const q = Math.floor(Number(row?.qty || 0));
    if (!sku || q <= 0) {
      return res.status(400).json({ error: 'Har billed item ki quantity 1 ya usse zyada honi chahiye.' });
    }
    qtyBySku.set(sku, (qtyBySku.get(sku) || 0) + q);
  }

  const skus = Array.from(qtyBySku.keys());
  const partsList = await Part.find({ sku: { $in: skus } }).lean();
  const partMap = new Map(partsList.map((p) => [p.sku, p]));

  for (const [sku, q] of qtyBySku.entries()) {
    const part = partMap.get(sku);
    if (!part) return res.status(404).json({ error: `Selected spare part SKU "${sku}" not found.` });
    const available = Number(part.stock?.[branch] ?? 0);
    if (available < q) {
      return res.status(400).json({
        error: `Insufficient stock in ${branch} for [${sku}] ${part.name}! Available: ${available}, Requested: ${q}.`,
      });
    }
  }

  let totalQty = 0;
  let computedTotalAmount = 0;
  let minExpected = 0;
  const normalizedItems = rawItems.map((row) => {
    const sku = String(row.sku).trim();
    const part = partMap.get(sku);
    const q = Math.floor(Number(row.qty || 1));
    const rate = row.unitRate !== undefined && row.unitRate !== ''
      ? Math.max(0, Number(row.unitRate))
      : Number(part.mrp || part.minSellingPrice || 0);
    const lineTotal = row.lineTotal !== undefined && row.lineTotal !== ''
      ? Math.max(0, Number(row.lineTotal))
      : Number((q * rate).toFixed(2));
    totalQty += q;
    computedTotalAmount += lineTotal;
    minExpected += Number(part.minSellingPrice || 0) * q;
    return {
      sku,
      hsnCode: part.hsnCode || '',
      partName: part.name || sku,
      qty: q,
      unitRate: rate,
      lineTotal,
      minSellingPrice: Number(part.minSellingPrice || 0),
    };
  });

  const existingBills = await ManualBill.find();
  const isOfflineQueue = Boolean(form.offlineMode);

  const totalAmount = form.totalAmount !== undefined && form.totalAmount !== ''
    ? Math.max(0, Number(form.totalAmount))
    : Number(computedTotalAmount.toFixed(2));

  // Final payable discounted amount (if user passes discountedAmount or billedAmount)
  const rawDiscounted = form.discountedAmount !== undefined && form.discountedAmount !== ''
    ? Number(form.discountedAmount)
    : form.billedAmount !== undefined && form.billedAmount !== ''
    ? Number(form.billedAmount)
    : Math.max(0, totalAmount - Number(form.discountAmount || 0));

  const billedAmount = Math.max(0, Number(rawDiscounted));
  const discountAmount = form.discountAmount !== undefined && form.discountAmount !== ''
    ? Math.max(0, Number(form.discountAmount))
    : Math.max(0, Number((totalAmount - billedAmount).toFixed(2)));

  const paidAmount = form.paymentMode === 'Free/Goodwill'
    ? 0
    : form.paidAmount !== undefined && form.paidAmount !== ''
    ? Math.max(0, Math.min(billedAmount, Number(form.paidAmount)))
    : billedAmount;
  const paymentStatus = computePaymentStatus(billedAmount, paidAmount);

  const skuSummary = normalizedItems.length === 1
    ? normalizedItems[0].sku
    : `${normalizedItems[0].sku} (+${normalizedItems.length - 1} more)`;

  const flags = isOfflineQueue
    ? []
    : checkManualBillFraud({
        bookId: form.bookId,
        serialNo: form.serialNo,
        billedAmount,
        minExpected,
        paymentMode: form.paymentMode,
        photoHash: form.photoHash,
        existingBills,
      });

  const billDate = /^\d{4}-\d{2}-\d{2}$/.test(String(form.date || '').trim())
    ? String(form.date).trim()
    : todayISTDate();
  const count = await ManualBill.countDocuments();
  const id = `MB-${count + 1}-${Date.now().toString().slice(-3)}`;
  const bill = await ManualBill.create({
    id,
    bookId: form.bookId,
    serialNo: Number(form.serialNo),
    branch,
    date: billDate,
    customer: form.customer,
    customerPlace: form.customerPlace || '',
    vehicleNo: String(form.vehicleNo || '').toUpperCase(),
    sku: skuSummary,
    qty: totalQty,
    items: normalizedItems,
    totalAmount,
    discountAmount,
    billedAmount,
    paidAmount,
    paymentStatus,
    minExpected,
    paymentMode: form.paymentMode,
    photoHash: form.photoHash || `hash_${form.bookId}_${form.serialNo}`,
    syncStatus: isOfflineQueue ? 'Offline Queue' : 'Synced',
    approvalStatus: 'Pending',
    approvedBy: '',
    approvedAt: '',
    stockDeducted: false,
    flags,
  });

  await recalcBranchClosing(branch);

  if (form.paymentMode === 'Free/Goodwill' && !isOfflineQueue) {
    const aCount = await Approval.countDocuments();
    await Approval.create({
      id: `APR-${String(aCount + 1).padStart(2, '0')}`,
      type: 'Free / Goodwill Part',
      branch,
      requestedBy: req.user.name,
      amount: minExpected,
      detail: `Free parts (${skuSummary}, ${totalQty} pcs) to ${bill.customer} — Bill #${bill.serialNo}`,
      status: 'Pending',
      refId: id,
      date: bill.date,
    });
  }

  await logAudit(req.user, {
    branch,
    module: 'Manual Bills',
    action: isOfflineQueue
      ? `Saved ${bill.bookId} #${bill.serialNo} (${normalizedItems.length} items, ${totalQty} pcs) in Offline Queue (Stock pending Accountant approval).`
      : flags.length > 0
      ? `FLAGGED ${bill.bookId} #${bill.serialNo} (${normalizedItems.length} items, ${paymentStatus}, Pending Accountant Approval): ${flags.join(' | ')}.`
      : `Created ${bill.bookId} #${bill.serialNo} (${normalizedItems.length} items, ${totalQty} pcs · Total ${formatINR(totalAmount)} · Discount ${formatINR(discountAmount)} · Final ${formatINR(billedAmount)}, Paid ${formatINR(paidAmount)} · ${paymentStatus} · Pending Accountant Approval).`,
    severity: flags.length > 0 ? 'critical' : 'info',
  });

  return res.status(201).json({
    bill: sanitizeAlertFields(bill, req.user.role),
  });
});

// Edit an Office Bill — logs exact changes to Admin Audit Log
router.patch('/manual-bills/:id', requireRoles('owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  const bill = await ManualBill.findOne({ id: req.params.id });
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });
  if (!hasAllBranchAccess(req.user) && bill.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Cannot edit bill belonging to another branch.' });
  }

  const f = req.body || {};
  const changes = [];
  if (f.customer !== undefined && f.customer !== bill.customer) {
    changes.push(`Customer: "${bill.customer}" → "${f.customer}"`);
    bill.customer = f.customer;
  }
  if (f.customerPlace !== undefined && f.customerPlace !== bill.customerPlace) {
    changes.push(`Place: "${bill.customerPlace || '—'}" → "${f.customerPlace}"`);
    bill.customerPlace = f.customerPlace;
  }
  if (f.vehicleNo !== undefined && String(f.vehicleNo).toUpperCase() !== (bill.vehicleNo || '')) {
    const v = String(f.vehicleNo || '').toUpperCase();
    changes.push(`Vehicle: "${bill.vehicleNo || '—'}" → "${v || '—'}"`);
    bill.vehicleNo = v;
  }
  if (f.serialNo !== undefined && Number(f.serialNo) !== Number(bill.serialNo)) {
    changes.push(`Serial: #${bill.serialNo} → #${Number(f.serialNo)}`);
    bill.serialNo = Number(f.serialNo);
  }
  if (f.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(f.date).trim()) && String(f.date).trim() !== bill.date) {
    const d = String(f.date).trim();
    changes.push(`Date: ${bill.date} → ${d}`);
    bill.date = d;
  }

  const oldPaid = Number(bill.paidAmount ?? bill.billedAmount ?? 0);
  const oldMode = bill.paymentMode;
  if (f.totalAmount !== undefined && Number(f.totalAmount) !== Number(bill.totalAmount || bill.billedAmount || 0)) {
    bill.totalAmount = Math.max(0, Number(f.totalAmount));
  }
  if (f.billedAmount !== undefined && Number(f.billedAmount) !== Number(bill.billedAmount)) {
    changes.push(`Discounted/Billed: ${formatINR(bill.billedAmount)} → ${formatINR(Number(f.billedAmount))}`);
    bill.billedAmount = Math.max(0, Number(f.billedAmount));
  }
  if (f.discountAmount !== undefined) {
    bill.discountAmount = Math.max(0, Number(f.discountAmount));
  } else if (bill.totalAmount > 0) {
    bill.discountAmount = Math.max(0, Number(bill.totalAmount) - Number(bill.billedAmount || 0));
  }
  if (f.paymentMode !== undefined && f.paymentMode !== bill.paymentMode) {
    changes.push(`Mode: ${bill.paymentMode} → ${f.paymentMode}`);
    bill.paymentMode = f.paymentMode;
  }
  if (f.paidAmount !== undefined && Number(f.paidAmount) !== oldPaid) {
    const newPaid = bill.paymentMode === 'Free/Goodwill' ? 0 : Math.max(0, Math.min(bill.billedAmount, Number(f.paidAmount)));
    changes.push(`Paid: ${formatINR(oldPaid)} → ${formatINR(newPaid)}`);
    bill.paidAmount = newPaid;
  }
  bill.paymentStatus = computePaymentStatus(bill.billedAmount, bill.paidAmount);
  await bill.save();

  if (bill.stockDeducted && oldMode !== 'Free/Goodwill' && bill.paymentMode !== 'Free/Goodwill') {
    const delta = Number(bill.paidAmount || 0) - oldPaid;
    if (delta !== 0) {
      const br = await Branch.findOne({ id: bill.branch });
      if (br) {
        br.partsPaidDeducted = Math.max(0, Number(br.partsPaidDeducted || 0) + delta);
        await br.save();
      }
    }
  }
  await recalcBranchClosing(bill.branch);

  await logAudit(req.user, {
    branch: bill.branch,
    module: 'Manual Bills',
    action: `EDITED Bill ${bill.bookId} #${bill.serialNo} (${bill.id}): ${changes.join(', ') || 'Updated details'}.`,
    severity: 'warning',
  });
  return res.json({ bill: sanitizeAlertFields(bill, req.user.role) });
});

// STRICTLY ACCOUNTANT ONLY: Approve or Reject any Billing entry (deducts branch stock across ALL bill items upon Approval!)
router.patch('/manual-bills/:id/approve', requireRoles('accountant'), async (req, res) => {
  const { decision = 'Approved' } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
  }
  const bill = await ManualBill.findOne({ id: req.params.id });
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });

  const itemLines = getBillItemLines(bill);
  const qtyBySku = new Map();
  for (const row of itemLines) {
    qtyBySku.set(row.sku, (qtyBySku.get(row.sku) || 0) + Number(row.qty || 1));
  }
  const skus = Array.from(qtyBySku.keys());
  const partsList = skus.length > 0 ? await Part.find({ sku: { $in: skus } }).lean() : [];
  const partMap = new Map(partsList.map((p) => [p.sku, p]));

  let stockNote = '';
  if (decision === 'Approved' && !bill.stockDeducted) {
    for (const [sku, q] of qtyBySku.entries()) {
      const part = partMap.get(sku);
      if (!part) return res.status(404).json({ error: `Spare part ${sku} not found in stock.` });
      const avail = Number(part.stock?.[bill.branch] ?? 0);
      if (avail < q) {
        return res.status(400).json({
          error: `Cannot approve: Insufficient ${bill.branch} stock for ${part.name} (${sku}) (Available: ${avail}, Bill Qty: ${q}).`,
        });
      }
    }

    const bulkOps = [];
    for (const [sku, q] of qtyBySku.entries()) {
      bulkOps.push({
        updateOne: {
          filter: { sku },
          update: { $inc: { [`stock.${bill.branch}`]: -q } },
        },
      });
    }
    if (bulkOps.length > 0) await Part.bulkWrite(bulkOps);
    bill.stockDeducted = true;
    stockNote = itemLines.length <= 1
      ? ` Stock ${bill.sku} (${bill.branch}) deducted by ${bill.qty}.`
      : ` Stock deducted for ${qtyBySku.size} items (${bill.qty} total pcs) in ${bill.branch}.`;

    if (bill.paidAmount > 0 && bill.paymentMode !== 'Free/Goodwill') {
      const br = await Branch.findOne({ id: bill.branch });
      if (br) {
        br.partsPaidDeducted = Number(br.partsPaidDeducted || 0) + Number(bill.paidAmount);
        await br.save();
      }
    }
  } else if (decision === 'Rejected' && bill.stockDeducted) {
    const bulkOps = [];
    for (const [sku, q] of qtyBySku.entries()) {
      if (partMap.has(sku)) {
        bulkOps.push({
          updateOne: {
            filter: { sku },
            update: { $inc: { [`stock.${bill.branch}`]: q } },
          },
        });
      }
    }
    if (bulkOps.length > 0) await Part.bulkWrite(bulkOps);
    if (bill.paidAmount > 0 && bill.paymentMode !== 'Free/Goodwill') {
      const br = await Branch.findOne({ id: bill.branch });
      if (br) {
        br.partsPaidDeducted = Math.max(0, Number(br.partsPaidDeducted || 0) - Number(bill.paidAmount));
        await br.save();
      }
    }
    bill.stockDeducted = false;
    stockNote = ` Stock restored for ${qtyBySku.size} item(s) to ${bill.branch}.`;
  }

  bill.approvalStatus = decision;
  bill.approvedBy = req.user.name;
  bill.approvedAt = nowTimestamp();
  await bill.save();

  await Approval.updateMany({ refId: bill.id }, { $set: { status: decision } });
  await recalcBranchClosing(bill.branch);

  await logAudit(req.user, {
    branch: bill.branch,
    module: 'Manual Bills',
    action: `Accountant ${decision.toUpperCase()} Bill ${bill.bookId} #${bill.serialNo} (${bill.customer}, ${formatINR(bill.billedAmount)}).${stockNote}`,
    severity: decision === 'Approved' ? 'info' : 'warning',
  });
  return res.json({ bill: sanitizeAlertFields(bill, req.user.role) });
});

router.patch('/manual-bills/:id/pay', requireRoles('owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  const bill = await ManualBill.findOne({ id: req.params.id });
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });
  if (!hasAllBranchAccess(req.user) && bill.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Cannot collect payment for another branch bill.' });
  }
  const reqAmt = Number(req.body?.amount || 0);
  if (reqAmt <= 0) return res.status(400).json({ error: 'Payment amount must be positive.' });

  const remainingDue = Math.max(0, Number(bill.billedAmount || 0) - Number(bill.paidAmount || 0));
  const addPaid = Math.min(remainingDue, reqAmt);
  if (addPaid <= 0) return res.status(400).json({ error: 'No due amount remaining on this bill.' });

  const coll = {
    id: `DC-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`,
    date: todayISTDate(),
    amount: addPaid,
    paymentMode: req.body?.paymentMode || 'UPI',
    collectedBy: req.user.name,
    approvalStatus: 'Pending',
    approvedBy: '',
    approvedAt: '',
  };
  bill.dueCollections = [coll, ...(bill.dueCollections || [])];
  bill.markModified('dueCollections');
  await bill.save();

  await Approval.create({
    id: `APR-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`,
    type: 'Bill Due Collection',
    branch: bill.branch,
    requestedBy: req.user.name,
    amount: addPaid,
    detail: `Due Collection on ${bill.bookId} #${bill.serialNo} (${bill.customer}) via ${coll.paymentMode}`,
    status: 'Pending',
    refId: `${bill.id}:${coll.id}`,
    date: coll.date,
  });

  logAudit(req.user, {
    branch: bill.branch,
    module: 'Manual Bills',
    action: `Submitted Due Collection ${formatINR(addPaid)} (${coll.paymentMode}) on ${bill.bookId} #${bill.serialNo} (${bill.customer}) — Pending Accountant Approval.`,
    severity: 'info',
  });
  return res.json({ bill: sanitizeAlertFields(bill, req.user.role), dueCollection: coll });
});

// STRICTLY ACCOUNTANT ONLY: Approve or Reject Collected Bill Due
router.patch('/manual-bills/:id/due-collections/:collId/approve', requireRoles('accountant'), async (req, res) => {
  const { decision = 'Approved' } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
  }
  const bill = await ManualBill.findOne({ id: req.params.id });
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });

  const coll = (bill.dueCollections || []).find((c) => c.id === req.params.collId);
  if (!coll) return res.status(404).json({ error: 'Due collection entry not found.' });
  if (coll.approvalStatus === decision) {
    return res.json({ bill: sanitizeAlertFields(bill, req.user.role) });
  }

  const prevStatus = coll.approvalStatus;
  coll.approvalStatus = decision;
  coll.approvedBy = req.user.name;
  coll.approvedAt = nowTimestamp();

  if (decision === 'Approved' && prevStatus !== 'Approved') {
    bill.paidAmount = Math.min(Number(bill.billedAmount || 0), Number(bill.paidAmount || 0) + Number(coll.amount || 0));
    bill.paymentStatus = computePaymentStatus(bill.billedAmount, bill.paidAmount);
    if (coll.paymentMode) bill.paymentMode = coll.paymentMode;

    if (bill.approvalStatus === 'Approved' && bill.stockDeducted) {
      const br = await Branch.findOne({ id: bill.branch });
      if (br) {
        br.partsPaidDeducted = Number(br.partsPaidDeducted || 0) + Number(coll.amount || 0);
        await br.save();
      }
    }
  } else if (decision === 'Rejected' && prevStatus === 'Approved') {
    bill.paidAmount = Math.max(0, Number(bill.paidAmount || 0) - Number(coll.amount || 0));
    bill.paymentStatus = computePaymentStatus(bill.billedAmount, bill.paidAmount);
    if (bill.approvalStatus === 'Approved' && bill.stockDeducted) {
      const br = await Branch.findOne({ id: bill.branch });
      if (br) {
        br.partsPaidDeducted = Math.max(0, Number(br.partsPaidDeducted || 0) - Number(coll.amount || 0));
        await br.save();
      }
    }
  }

  bill.markModified('dueCollections');
  await bill.save();
  await Approval.updateMany({ refId: `${bill.id}:${coll.id}` }, { $set: { status: decision } });
  await recalcBranchClosing(bill.branch);

  logAudit(req.user, {
    branch: bill.branch,
    module: 'Manual Bills',
    action: `Accountant ${decision.toUpperCase()} Due Collection ${formatINR(coll.amount)} on ${bill.bookId} #${bill.serialNo} (${bill.customer}) -> Status: ${bill.paymentStatus}.`,
    severity: decision === 'Approved' ? 'info' : 'warning',
  });
  return res.json({ bill: sanitizeAlertFields(bill, req.user.role) });
});

router.delete('/manual-bills/:id', requireRoles('owner', 'accountant'), async (req, res) => {
  const bill = await ManualBill.findOne({ id: req.params.id });
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });

  if (bill.stockDeducted) {
    const itemLines = getBillItemLines(bill);
    const qtyBySku = new Map();
    for (const row of itemLines) {
      qtyBySku.set(row.sku, (qtyBySku.get(row.sku) || 0) + Number(row.qty || 1));
    }
    const bulkOps = [];
    for (const [sku, q] of qtyBySku.entries()) {
      bulkOps.push({
        updateOne: {
          filter: { sku },
          update: { $inc: { [`stock.${bill.branch}`]: q } },
        },
      });
    }
    if (bulkOps.length > 0) await Part.bulkWrite(bulkOps);
    if (bill.paidAmount > 0 && bill.paymentMode !== 'Free/Goodwill') {
      const br = await Branch.findOne({ id: bill.branch });
      if (br) {
        br.partsPaidDeducted = Math.max(0, Number(br.partsPaidDeducted || 0) - Number(bill.paidAmount || 0));
        await br.save();
      }
    }
  }

  await ManualBill.deleteOne({ id: bill.id });
  await Approval.deleteMany({ refId: bill.id });
  await recalcBranchClosing(bill.branch);

  await logAudit(req.user, {
    branch: bill.branch,
    module: 'Manual Bills',
    action: `ADMIN DELETED Bill ${bill.bookId} #${bill.serialNo} (${bill.customer}, ${formatINR(bill.billedAmount)})${bill.stockDeducted ? ` — Restored ${bill.qty} × ${bill.sku} to ${bill.branch} stock.` : '.'}`,
    severity: 'warning',
  });
  return res.json({ deletedId: bill.id });
});

router.post('/manual-bills/sync', requireRoles('owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  const synced = await ManualBill.find({ syncStatus: 'Synced' });
  const queued = await ManualBill.find({ syncStatus: 'Offline Queue' });
  for (const b of queued) {
    const flags = checkManualBillFraud({
      bookId: b.bookId,
      serialNo: b.serialNo,
      billedAmount: b.billedAmount,
      minExpected: b.minExpected,
      paymentMode: b.paymentMode,
      photoHash: b.photoHash,
      existingBills: synced,
    });
    b.syncStatus = 'Synced';
    b.flags = flags;
    await b.save();
    synced.push(b);
  }
  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Manual Bills',
    action: `Synced ${queued.length} queued offline bills & scanned for fraud.`,
    severity: 'info',
  });
  return res.json({ syncedCount: queued.length });
});

// ================= EXPENSES & CASH (Blocked for Parts Manager) =================
const STAFF_PAYOUT_CATEGORIES = new Set(['Staff Salary', 'Sales Commission', 'Brokerage']);

async function unsyncExpenseFromStaffRecords(expenseId) {
  if (!expenseId) return;
  await StaffProfile.updateMany(
    { 'payouts.expenseId': expenseId },
    { $pull: { payouts: { expenseId } } }
  );
}

async function syncExpenseToStaffRecords(exp) {
  if (!exp || exp.status !== 'Approved') return;
  await unsyncExpenseFromStaffRecords(exp.id);
  if (!STAFF_PAYOUT_CATEGORIES.has(exp.category)) return;

  const staffId = String(exp.staffId || '').trim();
  const staffName = String(exp.staffName || '').trim();
  const staffEmail = String(exp.staffEmail || '').trim().toLowerCase();

  let profile = null;
  if (staffId) profile = await StaffProfile.findOne({ id: staffId });
  if (!profile && staffEmail) profile = await StaffProfile.findOne({ email: staffEmail });
  if (!profile && staffName) {
    const cleanTarget = staffName.replace(/\([^)]*\)/g, '').trim().toLowerCase();
    const allProfiles = await StaffProfile.find({ hidden: { $ne: true } });
    profile = allProfiles.find(
      (p) => String(p.name || '').replace(/\([^)]*\)/g, '').trim().toLowerCase() === cleanTarget
    );
  }

  if (!profile && staffName) {
    profile = await StaffProfile.create({
      id: staffId || `STF-${Date.now().toString().slice(-6)}`,
      name: staffName,
      role: String(exp.staffRole || 'Staff').trim(),
      branch: exp.branch || 'HQ',
      phone: String(exp.staffPhone || '').trim(),
      email: staffEmail,
      hidden: false,
      payouts: [],
    });
  }

  if (profile) {
    profile.hidden = false;
    const payoutType =
      exp.category === 'Staff Salary'
        ? 'Salary'
        : exp.category === 'Sales Commission'
        ? 'Commission'
        : 'Brokerage';
    const noteParts = [
      exp.salaryMonth ? `Month: ${exp.salaryMonth}` : '',
      exp.brokerName
        ? `Broker: ${exp.brokerName}${exp.brokerPhone ? ` (${exp.brokerPhone})` : ''}${exp.brokerPlace ? ` · ${exp.brokerPlace}` : ''}`
        : '',
      exp.saleId ? `Deal: ${exp.saleId}` : '',
      exp.note ? exp.note : '',
    ].filter(Boolean);

    profile.payouts.unshift({
      id: `SPAY-${exp.id}`,
      expenseId: exp.id,
      date: exp.date || todayISTDate(),
      type: payoutType,
      amount: Number(exp.amount || 0),
      mode: exp.mode || 'Cash',
      salaryMonth: exp.salaryMonth || '',
      brokerName: exp.brokerName || '',
      brokerPhone: exp.brokerPhone || '',
      brokerPlace: exp.brokerPlace || '',
      saleId: exp.saleId || '',
      note: noteParts.join(' · '),
      recordedBy: exp.approvedBy || exp.requestedBy || 'Accountant',
    });
    profile.markModified('payouts');
    await profile.save();
  }

  if (exp.category === 'Brokerage' && exp.saleId) {
    const sale = await Sale.findOne({ id: exp.saleId });
    if (sale && sale.brokerPayoutStatus !== 'Approved') {
      sale.brokerPayoutStatus = 'Approved';
      await sale.save();
    }
  }
}

router.post('/expenses', requireRoles('owner', 'accountant', 'manager', 'storekeeper'), async (req, res) => {
  const form = req.body || {};
  const category = String(form.category || 'Local Conveyance').trim();
  const mode = String(form.mode || 'Cash').trim() || 'Cash';
  const existingExpenses = await Expense.find();
  const { flags } = checkExpenseFraud({
    amount: form.amount,
    hasPhoto: Boolean(form.hasPhoto),
    photoHash: form.photoHash,
    existingExpenses,
    category,
    mode,
  });

  const count = await Expense.countDocuments();
  const id = `EXP-${506 + count}-${Date.now().toString().slice(-2)}`;
  const branch = hasAllBranchAccess(req.user) ? form.branch || 'HQ' : req.user.branch;
  const isAccountantEntry = req.user.role === 'accountant';

  const expDate = /^\d{4}-\d{2}-\d{2}$/.test(String(form.date || '').trim())
    ? String(form.date).trim()
    : todayISTDate();

  // Accountant's own entries are immediately Approved & synced; others stay Pending until Accountant approves!
  const exp = await Expense.create({
    id,
    date: expDate,
    branch,
    category,
    amount: Number(form.amount),
    requestedBy: req.user.name,
    mode,
    staffId: String(form.staffId || '').trim(),
    staffName: String(form.staffName || '').trim(),
    staffRole: String(form.staffRole || '').trim(),
    staffEmail: String(form.staffEmail || '').trim().toLowerCase(),
    staffPhone: String(form.staffPhone || '').trim(),
    salaryMonth: String(form.salaryMonth || '').trim(),
    brokerId: String(form.brokerId || '').trim(),
    brokerName: String(form.brokerName || '').trim(),
    brokerPhone: String(form.brokerPhone || '').trim(),
    brokerPlace: String(form.brokerPlace || '').trim(),
    saleId: String(form.saleId || '').trim(),
    hasPhoto: Boolean(form.hasPhoto),
    photoHash: form.photoHash || '',
    status: isAccountantEntry ? 'Approved' : 'Pending',
    approvedBy: isAccountantEntry ? req.user.name : '',
    approvedAt: isAccountantEntry ? nowTimestamp() : '',
    flags,
    note: form.note || (isAccountantEntry ? 'Recorded by Accountant' : 'Submitted via Office Portal'),
  });

  if (isAccountantEntry) {
    await syncExpenseToStaffRecords(exp);
    await recalcBranchClosing(branch);
  } else {
    const aCount = await Approval.countDocuments();
    await Approval.create({
      id: `APR-${String(aCount + 1).padStart(2, '0')}`,
      type: String(category).includes('Advance') ? 'Cash Advance' : 'Expense Approval',
      branch,
      requestedBy: req.user.name,
      amount: exp.amount,
      detail: `${category}: ${exp.staffName ? `${exp.staffName} · ` : ''}${exp.brokerName ? `Broker ${exp.brokerName} · ` : ''}${exp.note}`,
      status: 'Pending',
      refId: id,
      date: exp.date,
    });
  }

  await logAudit(req.user, {
    branch,
    module: 'Expenses',
    action: `${isAccountantEntry ? 'RECORDED & APPROVED' : 'PENDING ACCOUNTANT APPROVAL'} ${id} [${category}${exp.staffName ? ` · Staff: ${exp.staffName}` : ''}${exp.brokerName ? ` · Broker: ${exp.brokerName}` : ''}] (${formatINR(exp.amount)} · ${mode})${flags.length ? ' — ' + flags.join(', ') : ''}`,
    severity: flags.length > 0 ? 'critical' : 'info',
  });

  return res.status(201).json({ expense: sanitizeAlertFields(exp, req.user.role) });
});

// Edit Expense entry — logs exact before -> after diff in Admin Audit Log
router.patch('/expenses/:id', requireRoles('owner', 'accountant', 'manager', 'storekeeper'), async (req, res) => {
  const exp = await Expense.findOne({ id: req.params.id });
  if (!exp) return res.status(404).json({ error: 'Expense not found.' });
  if (!hasAllBranchAccess(req.user) && exp.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Cannot edit expense from another branch.' });
  }

  const f = req.body || {};
  const changes = [];
  if (f.branch && f.branch !== exp.branch) {
    changes.push(`Branch: ${exp.branch} → ${f.branch}`);
    exp.branch = f.branch;
  }
  if (f.category && f.category !== exp.category) {
    changes.push(`Category: ${exp.category} → ${f.category}`);
    exp.category = f.category;
  }
  if (f.mode && f.mode !== exp.mode) {
    changes.push(`Mode: ${exp.mode || 'Cash'} → ${f.mode}`);
    exp.mode = f.mode;
  }
  if (f.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(f.date).trim()) && String(f.date).trim() !== exp.date) {
    const d = String(f.date).trim();
    changes.push(`Date: ${exp.date} → ${d}`);
    exp.date = d;
  }
  if (f.amount !== undefined && Number(f.amount) !== Number(exp.amount)) {
    changes.push(`Amount: ${formatINR(exp.amount)} → ${formatINR(Number(f.amount))}`);
    exp.amount = Math.max(1, Number(f.amount));
  }
  if (f.note !== undefined && f.note !== exp.note) {
    changes.push(`Note: "${exp.note}" → "${f.note}"`);
    exp.note = f.note;
  }
  if (f.staffId !== undefined) exp.staffId = String(f.staffId || '').trim();
  if (f.staffName !== undefined) exp.staffName = String(f.staffName || '').trim();
  if (f.staffRole !== undefined) exp.staffRole = String(f.staffRole || '').trim();
  if (f.staffEmail !== undefined) exp.staffEmail = String(f.staffEmail || '').trim().toLowerCase();
  if (f.staffPhone !== undefined) exp.staffPhone = String(f.staffPhone || '').trim();
  if (f.salaryMonth !== undefined) exp.salaryMonth = String(f.salaryMonth || '').trim();
  if (f.brokerId !== undefined) exp.brokerId = String(f.brokerId || '').trim();
  if (f.brokerName !== undefined) exp.brokerName = String(f.brokerName || '').trim();
  if (f.brokerPhone !== undefined) exp.brokerPhone = String(f.brokerPhone || '').trim();
  if (f.brokerPlace !== undefined) exp.brokerPlace = String(f.brokerPlace || '').trim();
  if (f.saleId !== undefined) exp.saleId = String(f.saleId || '').trim();

  const existingExpenses = await Expense.find({ id: { $ne: exp.id } });
  const { flags } = checkExpenseFraud({
    amount: exp.amount,
    hasPhoto: Boolean(exp.hasPhoto),
    photoHash: exp.photoHash,
    existingExpenses,
    category: exp.category,
    mode: exp.mode,
  });
  exp.flags = flags;
  await exp.save();
  if (exp.status === 'Approved') {
    await syncExpenseToStaffRecords(exp);
  } else {
    await unsyncExpenseFromStaffRecords(exp.id);
  }
  await recalcBranchClosing(exp.branch);

  await logAudit(req.user, {
    branch: exp.branch,
    module: 'Expenses',
    action: `EDITED Expense ${exp.id}: ${changes.join(', ') || 'Updated'}.`,
    severity: 'warning',
  });
  return res.json({ expense: sanitizeAlertFields(exp, req.user.role) });
});

// STRICTLY ACCOUNTANT ONLY: Approve or Reject any Expense entry
router.patch('/expenses/:id/approve', requireRoles('accountant'), async (req, res) => {
  const { decision = 'Approved' } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
  }
  const exp = await Expense.findOne({ id: req.params.id });
  if (!exp) return res.status(404).json({ error: 'Expense not found.' });

  exp.status = decision;
  exp.approvedBy = req.user.name;
  exp.approvedAt = nowTimestamp();
  await exp.save();

  if (decision === 'Approved') {
    await syncExpenseToStaffRecords(exp);
  } else {
    await unsyncExpenseFromStaffRecords(exp.id);
  }

  await Approval.updateMany({ refId: exp.id }, { $set: { status: decision } });
  await recalcBranchClosing(exp.branch);

  await logAudit(req.user, {
    branch: exp.branch,
    module: 'Expenses',
    action: `Accountant ${decision.toUpperCase()} Expense ${exp.id} (${exp.category}, ${formatINR(exp.amount)}).`,
    severity: decision === 'Approved' ? 'info' : 'warning',
  });

  return res.json({ expense: sanitizeAlertFields(exp, req.user.role) });
});

router.delete('/expenses/:id', requireRoles('owner', 'accountant'), async (req, res) => {
  const exp = await Expense.findOne({ id: req.params.id });
  if (!exp) return res.status(404).json({ error: 'Expense not found.' });

  await unsyncExpenseFromStaffRecords(exp.id);
  await Expense.deleteOne({ id: exp.id });
  await Approval.deleteMany({ refId: exp.id });
  await recalcBranchClosing(exp.branch);

  await logAudit(req.user, {
    branch: exp.branch,
    module: 'Expenses',
    action: `ADMIN DELETED Expense ${exp.id} (${exp.category}, ${formatINR(exp.amount)} — ${exp.note}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: exp.id });
});

// ================= WORKSHOP & SCRAP =================
router.post('/job-cards/:id/surrender', async (req, res) => {
  const jc = await JobCard.findOne({ id: req.params.id });
  if (!jc) return res.status(404).json({ error: 'Job card not found.' });
  const statusText = req.body?.statusText || 'Locked in Scrap Cage';

  jc.oldPartStatus = statusText;
  jc.oldPartPhoto = true;
  jc.customerTakeBackSign = true;
  await jc.save();

  if (statusText.includes('Scrap Cage')) {
    const count = await ScrapItem.countDocuments();
    await ScrapItem.create({
      id: `SCR-${String(count + 1).padStart(2, '0')}`,
      date: todayISTDate(),
      branch: jc.branch,
      item: `Old ${jc.partName} (from ${jc.id})`,
      mistryName: jc.mechanic || '',
      customerName: jc.customer || '',
      qty: 1,
      weightKg: 21,
      estValue: 1450,
      status: 'In Locked Cage',
      soldAmount: 0,
      paymentMode: '',
      buyerName: '',
      buyerPhone: '',
      buyerPlace: '',
      notes: '',
    });
  }

  await logAudit(req.user, {
    branch: jc.branch,
    module: 'Workshop Scrap',
    action: `${jc.id}: Old part logged as "${statusText}" with photo/sign.`,
    severity: 'info',
  });
  return res.json({ jobCard: jc });
});

router.post('/job-cards/:id/close', async (req, res) => {
  const jc = await JobCard.findOne({ id: req.params.id });
  if (!jc) return res.status(404).json({ error: 'Job card not found.' });
  if (jc.oldPartStatus === 'Pending Surrender') {
    await logAudit(req.user, {
      branch: jc.branch,
      module: 'Workshop Scrap',
      action: `BLOCKED closing ${jc.id}: Old ${jc.partName} not surrendered yet!`,
      severity: 'critical',
    });
    return res.status(400).json({ error: 'BLOCKED! Purana part surrender / Scrap Cage lock hue bina Job Card CLOSE nahi hoga.' });
  }
  jc.status = 'Closed';
  await jc.save();
  await logAudit(req.user, {
    branch: jc.branch,
    module: 'Workshop Scrap',
    action: `Closed ${jc.id} cleanly after old-part verification.`,
    severity: 'info',
  });
  return res.json({ jobCard: jc });
});

// Edit Job Card — logs exact before -> after changes to Admin Audit Log
router.patch('/job-cards/:id', async (req, res) => {
  const jc = await JobCard.findOne({ id: req.params.id });
  if (!jc) return res.status(404).json({ error: 'Job card not found.' });
  const f = req.body || {};
  const changes = [];
  if (f.tractorReg !== undefined && f.tractorReg !== jc.tractorReg) {
    changes.push(`Reg: ${jc.tractorReg} → ${f.tractorReg}`);
    jc.tractorReg = f.tractorReg;
  }
  if (f.customer !== undefined && f.customer !== jc.customer) {
    changes.push(`Customer: ${jc.customer} → ${f.customer}`);
    jc.customer = f.customer;
  }
  if (f.mechanic !== undefined && f.mechanic !== jc.mechanic) {
    changes.push(`Mechanic: ${jc.mechanic} → ${f.mechanic}`);
    jc.mechanic = f.mechanic;
  }
  if (f.partName !== undefined && f.partName !== jc.partName) {
    changes.push(`Part: ${jc.partName} → ${f.partName}`);
    jc.partName = f.partName;
  }
  if (f.estimatedBill !== undefined && Number(f.estimatedBill) !== Number(jc.estimatedBill)) {
    changes.push(`Est Bill: ${formatINR(jc.estimatedBill)} → ${formatINR(Number(f.estimatedBill))}`);
    jc.estimatedBill = Number(f.estimatedBill);
  }
  await jc.save();

  await logAudit(req.user, {
    branch: jc.branch,
    module: 'Workshop Scrap',
    action: `EDITED Job Card ${jc.id}: ${changes.join(', ') || 'Updated'}.`,
    severity: 'warning',
  });
  return res.json({ jobCard: jc });
});

router.delete('/job-cards/:id', requireRoles('owner'), async (req, res) => {
  const jc = await JobCard.findOne({ id: req.params.id });
  if (!jc) return res.status(404).json({ error: 'Job card not found.' });
  await JobCard.deleteOne({ id: jc.id });
  await logAudit(req.user, {
    branch: jc.branch,
    module: 'Workshop Scrap',
    action: `ADMIN DELETED Job Card ${jc.id} (${jc.customer}, ${jc.partName}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: jc.id });
});

// Each branch can add scrap with available price & status
router.post('/scrap', async (req, res) => {
  const form = req.body || {};
  if (!form.item) return res.status(400).json({ error: 'Scrap item description is required.' });
  const branch = hasAllBranchAccess(req.user) ? form.branch || 'HQ' : req.user.branch;
  const count = await ScrapItem.countDocuments();
  const id = `SCR-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-2)}`;

  const item = await ScrapItem.create({
    id,
    date: todayISTDate(),
    branch,
    item: form.item,
    mistryName: form.mistryName || '',
    customerName: form.customerName || '',
    qty: Math.max(1, Number(form.qty || 1)),
    weightKg: Math.max(0, Number(form.weightKg || 0)),
    estValue: Math.max(0, Number(form.estValue || 0)),
    status: form.status || 'Available',
    soldAmount: 0,
    paymentMode: '',
    buyerName: '',
    buyerPhone: '',
    buyerPlace: '',
    notes: form.notes || '',
  });

  await logAudit(req.user, {
    branch,
    module: 'Workshop Scrap',
    action: `Added scrap ${id} (${item.item}, Mistry: ${item.mistryName || '—'}, Customer: ${item.customerName || '—'}, Available Price: ${formatINR(item.estValue)}, Status: ${item.status}).`,
    severity: 'info',
  });
  return res.status(201).json({ scrapItem: item });
});

// Update scrap available price & status before selling
router.patch('/scrap/:id', async (req, res) => {
  const sc = await ScrapItem.findOne({ id: req.params.id });
  if (!sc) return res.status(404).json({ error: 'Scrap item not found.' });
  if (!hasAllBranchAccess(req.user) && sc.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Cannot edit scrap belonging to another branch.' });
  }
  const { estValue, status, weightKg, qty, notes, mistryName, customerName } = req.body || {};
  const changes = [];
  if (estValue !== undefined && Number(estValue) !== Number(sc.estValue)) {
    changes.push(`Price: ${formatINR(sc.estValue)} → ${formatINR(Number(estValue))}`);
    sc.estValue = Number(estValue);
  }
  if (status && status !== sc.status) {
    changes.push(`Status: ${sc.status} → ${status}`);
    sc.status = status;
  }
  if (weightKg !== undefined && Number(weightKg) !== Number(sc.weightKg)) {
    changes.push(`Weight: ${sc.weightKg}kg → ${Number(weightKg)}kg`);
    sc.weightKg = Number(weightKg);
  }
  if (qty !== undefined && Number(qty) !== Number(sc.qty)) {
    changes.push(`Qty: ${sc.qty} → ${Number(qty)}`);
    sc.qty = Number(qty);
  }
  if (notes !== undefined && notes !== sc.notes) {
    changes.push(`Notes updated`);
    sc.notes = notes;
  }
  if (mistryName !== undefined && mistryName !== sc.mistryName) {
    changes.push(`Mistry: ${sc.mistryName || '—'} → ${mistryName}`);
    sc.mistryName = mistryName;
  }
  if (customerName !== undefined && customerName !== sc.customerName) {
    changes.push(`Customer: ${sc.customerName || '—'} → ${customerName}`);
    sc.customerName = customerName;
  }
  await sc.save();

  await logAudit(req.user, {
    branch: sc.branch,
    module: 'Workshop Scrap',
    action: `EDITED Scrap ${sc.id} (${sc.item}): ${changes.join(', ') || `Price ${formatINR(sc.estValue)}, Status "${sc.status}"`}.`,
    severity: 'warning',
  });
  return res.json({ scrapItem: sc });
});

// Sell scrap with full Buyer Details + Earning Price
router.post('/scrap/:id/sell', async (req, res) => {
  const sc = await ScrapItem.findOne({ id: req.params.id });
  if (!sc) return res.status(404).json({ error: 'Scrap item not found.' });
  if (!hasAllBranchAccess(req.user) && sc.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Cannot sell scrap belonging to another branch.' });
  }
  const { soldAmount, buyerName, buyerPhone, buyerPlace, paymentMode, notes } = req.body || {};
  if (!buyerName || !soldAmount || Number(soldAmount) <= 0) {
    return res.status(400).json({ error: 'Buyer Name and positive Earning Price are required.' });
  }

  sc.status = 'Sold';
  sc.soldAmount = Number(soldAmount);
  sc.buyerName = buyerName;
  sc.buyerPhone = buyerPhone || '';
  sc.buyerPlace = buyerPlace || '';
  sc.paymentMode = paymentMode || 'Bank NEFT';
  if (notes) sc.notes = notes;
  await sc.save();

  await logAudit(req.user, {
    branch: sc.branch,
    module: 'Workshop Scrap',
    action: `Scrap ${sc.id} SOLD to ${buyerName} (${buyerPlace || 'N/A'}) — Earning: ${formatINR(sc.soldAmount)} via ${sc.paymentMode}.`,
    severity: 'info',
  });
  return res.json({ scrapItem: sc });
});

router.delete('/scrap/:id', requireRoles('owner'), async (req, res) => {
  const sc = await ScrapItem.findOne({ id: req.params.id });
  if (!sc) return res.status(404).json({ error: 'Scrap item not found.' });
  await ScrapItem.deleteOne({ id: sc.id });
  await logAudit(req.user, {
    branch: sc.branch,
    module: 'Workshop Scrap',
    action: `ADMIN DELETED Scrap ${sc.id} (${sc.item}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: sc.id });
});

// ================= CUSTOMER PARTS RETURN (Pending Approval -> Accountant Approve -> Stock + Cash/Due Sync) =================
router.post('/part-returns', requireRoles('owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'), async (req, res) => {
  try {
    const f = req.body || {};
    const branch = hasAllBranchAccess(req.user) ? String(f.branch || 'HQ').toUpperCase() : req.user.branch;
    const customer = String(f.customer || '').trim();
    const rawItems = Array.isArray(f.items) ? f.items : [];
    if (!customer) return res.status(400).json({ error: 'Customer Name daalna zaroori hai.' });
    if (rawItems.length === 0) return res.status(400).json({ error: 'Kam se kam ek return spare part select karein.' });

    let linkedBill = null;
    if (f.billId) {
      linkedBill = await ManualBill.findOne({ id: f.billId });
      if (!linkedBill) return res.status(404).json({ error: 'Selected Office Bill nahi mila.' });
      if (!hasAllBranchAccess(req.user) && linkedBill.branch !== req.user.branch) {
        return res.status(403).json({ error: 'Aap sirf apni branch ke bill par return bana sakte hain.' });
      }
      if ((linkedBill.approvalStatus || 'Pending') !== 'Approved') {
        return res.status(400).json({
          error: 'Ye bill abhi Accountant se Approve nahi hua hai — pehle bill approve hone dein ya Direct Return chunein.',
        });
      }
    }

    const effectiveBranch = linkedBill ? linkedBill.branch : branch;

    // Validate bill-level returnable quantities so duplicate/over-returns cannot happen
    const priorReturnedBySku = new Map();
    const billedBySku = new Map();
    if (linkedBill) {
      const billLines = getBillItemLines(linkedBill);
      for (const bl of billLines) {
        billedBySku.set(bl.sku, (billedBySku.get(bl.sku) || 0) + Number(bl.qty || 0));
      }
      const priorReturns = await PartReturn.find({
        billId: linkedBill.id,
        approvalStatus: { $ne: 'Rejected' },
      }).lean();
      for (const pr of priorReturns) {
        for (const it of pr.items || []) {
          priorReturnedBySku.set(it.sku, (priorReturnedBySku.get(it.sku) || 0) + Number(it.qty || 0));
        }
      }
    }

    const skus = [...new Set(rawItems.map((r) => String(r?.sku || '').toUpperCase().trim()).filter(Boolean))];
    const partsList = await Part.find({ sku: { $in: skus } }).lean();
    const partMap = new Map(partsList.map((p) => [p.sku, p]));

    const normalizedItems = [];
    const reqBySku = new Map();
    let totalQty = 0;
    let computedRefund = 0;

    for (const row of rawItems) {
      const sku = String(row?.sku || '').toUpperCase().trim();
      const q = Math.floor(Number(row?.qty || 0));
      if (!sku || q <= 0) {
        return res.status(400).json({ error: 'Har return item ki quantity kam se kam 1 honi chahiye.' });
      }
      const part = partMap.get(sku);
      if (!part) return res.status(404).json({ error: `Spare part SKU "${sku}" not found.` });

      reqBySku.set(sku, (reqBySku.get(sku) || 0) + q);
      if (linkedBill) {
        const maxSold = billedBySku.get(sku) || 0;
        const alreadyRet = priorReturnedBySku.get(sku) || 0;
        const totalAttempt = alreadyRet + reqBySku.get(sku);
        if (totalAttempt > maxSold) {
          return res.status(400).json({
            error: `[${sku}] ${part.name} ki sold qty ${maxSold} pcs hai (Already returned/pending: ${alreadyRet}, Requested: ${reqBySku.get(sku)}).`,
          });
        }
      }

      const unitRate =
        row?.unitRate !== undefined && row?.unitRate !== ''
          ? Math.max(0, round2(row.unitRate))
          : Math.max(0, round2(part.mrp || 0));
      const lineTotal = round2(q * unitRate);
      const condition = row?.condition === 'Damaged' ? 'Damaged' : 'Good';

      totalQty += q;
      computedRefund += lineTotal;
      normalizedItems.push({
        sku,
        partName: part.name || sku,
        qty: q,
        unitRate,
        lineTotal,
        condition,
      });
    }

    const refundAmount =
      f.refundAmount !== undefined && f.refundAmount !== ''
        ? Math.max(0, round2(f.refundAmount))
        : round2(computedRefund);

    const retDate = /^\d{4}-\d{2}-\d{2}$/.test(String(f.date || '').trim())
      ? String(f.date).trim()
      : todayISTDate();
    const count = await PartReturn.countDocuments();
    const id = `RET-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;

    const doc = await PartReturn.create({
      id,
      date: retDate,
      branch: effectiveBranch,
      billId: linkedBill ? linkedBill.id : '',
      billRef: linkedBill ? `${linkedBill.bookId} #${linkedBill.serialNo}` : String(f.billRef || '').trim(),
      customer,
      phone: String(f.phone || '').trim(),
      items: normalizedItems,
      totalQty,
      refundAmount,
      dueAdjusted: 0,
      cashRefunded: 0,
      cashDrawerImpact: 0,
      refundMode: String(f.refundMode || 'Cash'),
      reason: String(f.reason || '').trim() || 'Customer part return',
      requestedBy: req.user.name || req.user.role,
      approvalStatus: 'Pending',
      approvedBy: '',
      approvedAt: '',
      stockApplied: false,
      billAdjusted: false,
      scrapIds: [],
    });

    await logAudit(req.user, {
      branch: effectiveBranch,
      module: 'Parts Return',
      action: `Submitted Customer Return ${id} (${effectiveBranch}): ${totalQty} pcs across ${normalizedItems.length} item(s) · Customer: ${customer} · Refund: ${formatINR(refundAmount)} (${doc.refundMode}) — Pending Accountant Approval.`,
      severity: 'info',
    });

    return res.status(201).json({ partReturn: doc });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// STRICTLY ACCOUNTANT ONLY: Approve or Reject Customer Part Return (syncs Stock/Scrap + Bill Due + Closing Cash)
router.patch('/part-returns/:id/approve', requireRoles('accountant'), async (req, res) => {
  try {
    const { decision = 'Approved' } = req.body || {};
    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
    }
    const ret = await PartReturn.findOne({ id: req.params.id });
    if (!ret) return res.status(404).json({ error: 'Part return record not found.' });

    let noteDetail = '';
    if (decision === 'Approved' && !ret.stockApplied) {
      // 1. Add Good items back to branch stock (+PH), and log Damaged items in ScrapVault
      const goodBulkOps = [];
      const createdScrapIds = [];
      const goodBySku = new Map();

      for (const item of ret.items || []) {
        if (item.condition === 'Damaged') {
          const scCount = await ScrapItem.countDocuments();
          const scId = `SCR-RET-${scCount + 1}-${Date.now().toString().slice(-3)}`;
          await ScrapItem.create({
            id: scId,
            date: todayISTDate(),
            branch: ret.branch,
            item: `[Damaged Return] ${item.partName} (${item.sku})`,
            mistryName: ret.requestedBy || 'Counter Return',
            customerName: ret.customer,
            qty: Number(item.qty || 1),
            weightKg: 0,
            estValue: 0,
            status: 'Available',
            notes: `From Return ${ret.id}${ret.billRef ? ` (${ret.billRef})` : ''} — ${ret.reason || 'Damaged'}`,
          });
          createdScrapIds.push(scId);
        } else {
          goodBySku.set(item.sku, (goodBySku.get(item.sku) || 0) + Number(item.qty || 0));
        }
      }

      for (const [sku, q] of goodBySku.entries()) {
        goodBulkOps.push({
          updateOne: {
            filter: { sku },
            update: {
              $inc: {
                [`stock.${ret.branch}`]: q,
                [`ph.${ret.branch}`]: q,
              },
            },
          },
        });
      }
      if (goodBulkOps.length > 0) await Part.bulkWrite(goodBulkOps);

      // 2. Reconcile Bill Due & Cash Drawer
      let cashRefunded = 0;
      let dueAdjusted = 0;
      let cashDrawerImpact = 0;
      let billAdjusted = false;

      if (ret.billId) {
        const bill = await ManualBill.findOne({ id: ret.billId });
        if (bill) {
          const prevBilled = Number(bill.billedAmount || 0);
          const prevPaid = Number(bill.paidAmount ?? bill.billedAmount ?? 0);
          const refundTotal = Math.min(prevBilled, Number(ret.refundAmount || 0));
          const newBilled = Math.max(0, round2(prevBilled - refundTotal));
          const newPaid = bill.paymentMode === 'Free/Goodwill' ? 0 : Math.min(newBilled, prevPaid);

          cashRefunded = Math.max(0, round2(prevPaid - newPaid));
          dueAdjusted = Math.max(0, round2(refundTotal - cashRefunded));
          bill.billedAmount = newBilled;
          bill.paidAmount = newPaid;
          bill.paymentStatus = computePaymentStatus(newBilled, newPaid);
          await bill.save();
          billAdjusted = true;

          if (bill.stockDeducted && cashRefunded > 0 && bill.paymentMode !== 'Free/Goodwill') {
            const br = await Branch.findOne({ id: bill.branch });
            if (br) {
              br.partsPaidDeducted = Math.max(0, Number(br.partsPaidDeducted || 0) - cashRefunded);
              await br.save();
            }
          }

          // Only subtract from cashOut separately if the original bill was NOT Cash (avoid double subtraction)
          if (bill.paymentMode !== 'Cash' && ret.refundMode === 'Cash') {
            cashDrawerImpact = cashRefunded;
          }
        }
      } else {
        cashRefunded = Number(ret.refundAmount || 0);
        cashDrawerImpact = ret.refundMode === 'Cash' ? cashRefunded : 0;
      }

      ret.stockApplied = true;
      ret.billAdjusted = billAdjusted;
      ret.cashRefunded = cashRefunded;
      ret.dueAdjusted = dueAdjusted;
      ret.cashDrawerImpact = cashDrawerImpact;
      ret.scrapIds = createdScrapIds;
      noteDetail = ` Good Stock Restored: ${goodBySku.size} item(s), Scrap: ${createdScrapIds.length}, Cash Refund: ${formatINR(cashRefunded)}, Due Adjusted: ${formatINR(dueAdjusted)}.`;
    } else if (decision === 'Rejected' && ret.stockApplied) {
      // Rollback previously approved return cleanly
      const revBulkOps = [];
      const goodBySku = new Map();
      for (const item of ret.items || []) {
        if (item.condition !== 'Damaged') {
          goodBySku.set(item.sku, (goodBySku.get(item.sku) || 0) + Number(item.qty || 0));
        }
      }
      for (const [sku, q] of goodBySku.entries()) {
        revBulkOps.push({
          updateOne: {
            filter: { sku },
            update: {
              $inc: {
                [`stock.${ret.branch}`]: -q,
                [`ph.${ret.branch}`]: -q,
              },
            },
          },
        });
      }
      if (revBulkOps.length > 0) await Part.bulkWrite(revBulkOps);
      if (Array.isArray(ret.scrapIds) && ret.scrapIds.length > 0) {
        await ScrapItem.deleteMany({ id: { $in: ret.scrapIds } });
      }
      if (ret.billAdjusted && ret.billId) {
        const bill = await ManualBill.findOne({ id: ret.billId });
        if (bill) {
          const restoreTotal = round2(Number(ret.cashRefunded || 0) + Number(ret.dueAdjusted || 0));
          bill.billedAmount = round2(Number(bill.billedAmount || 0) + restoreTotal);
          if (bill.paymentMode !== 'Free/Goodwill') {
            bill.paidAmount = round2(Number(bill.paidAmount || 0) + Number(ret.cashRefunded || 0));
          }
          bill.paymentStatus = computePaymentStatus(bill.billedAmount, bill.paidAmount);
          await bill.save();
          if (bill.stockDeducted && ret.cashRefunded > 0 && bill.paymentMode !== 'Free/Goodwill') {
            const br = await Branch.findOne({ id: bill.branch });
            if (br) {
              br.partsPaidDeducted = Number(br.partsPaidDeducted || 0) + Number(ret.cashRefunded);
              await br.save();
            }
          }
        }
      }
      ret.stockApplied = false;
      ret.billAdjusted = false;
      ret.cashDrawerImpact = 0;
      ret.scrapIds = [];
      noteDetail = ' Rolled back stock & refund adjustments.';
    }

    ret.approvalStatus = decision;
    ret.approvedBy = req.user.name;
    ret.approvedAt = nowTimestamp();
    ret.markModified('scrapIds');
    await ret.save();

    await recalcBranchClosing(ret.branch);

    await logAudit(req.user, {
      branch: ret.branch,
      module: 'Parts Return',
      action: `Accountant ${decision.toUpperCase()} Part Return ${ret.id} (${ret.customer}, ${formatINR(ret.refundAmount)}).${noteDetail}`,
      severity: decision === 'Approved' ? 'info' : 'warning',
    });

    return res.json({ partReturn: ret });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/part-returns/:id', requireRoles('owner', 'accountant'), async (req, res) => {
  try {
    const ret = await PartReturn.findOne({ id: req.params.id });
    if (!ret) return res.status(404).json({ error: 'Part return record not found.' });

    if (ret.stockApplied) {
      const revBulkOps = [];
      const goodBySku = new Map();
      for (const item of ret.items || []) {
        if (item.condition !== 'Damaged') {
          goodBySku.set(item.sku, (goodBySku.get(item.sku) || 0) + Number(item.qty || 0));
        }
      }
      for (const [sku, q] of goodBySku.entries()) {
        revBulkOps.push({
          updateOne: {
            filter: { sku },
            update: {
              $inc: {
                [`stock.${ret.branch}`]: -q,
                [`ph.${ret.branch}`]: -q,
              },
            },
          },
        });
      }
      if (revBulkOps.length > 0) await Part.bulkWrite(revBulkOps);
      if (Array.isArray(ret.scrapIds) && ret.scrapIds.length > 0) {
        await ScrapItem.deleteMany({ id: { $in: ret.scrapIds } });
      }
      if (ret.billAdjusted && ret.billId) {
        const bill = await ManualBill.findOne({ id: ret.billId });
        if (bill) {
          const restoreTotal = round2(Number(ret.cashRefunded || 0) + Number(ret.dueAdjusted || 0));
          bill.billedAmount = round2(Number(bill.billedAmount || 0) + restoreTotal);
          if (bill.paymentMode !== 'Free/Goodwill') {
            bill.paidAmount = round2(Number(bill.paidAmount || 0) + Number(ret.cashRefunded || 0));
          }
          bill.paymentStatus = computePaymentStatus(bill.billedAmount, bill.paidAmount);
          await bill.save();
          if (bill.stockDeducted && ret.cashRefunded > 0 && bill.paymentMode !== 'Free/Goodwill') {
            const br = await Branch.findOne({ id: bill.branch });
            if (br) {
              br.partsPaidDeducted = Number(br.partsPaidDeducted || 0) + Number(ret.cashRefunded);
              await br.save();
            }
          }
        }
      }
    }

    await PartReturn.deleteOne({ id: ret.id });
    await recalcBranchClosing(ret.branch);

    await logAudit(req.user, {
      branch: ret.branch,
      module: 'Parts Return',
      action: `${req.user.role.toUpperCase()} DELETED Part Return ${ret.id} (${ret.customer}, ${formatINR(ret.refundAmount)}).`,
      severity: 'warning',
    });

    return res.json({ deletedId: ret.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ================= FLEET & FUEL (Add/Edit ONLY Admin & Accountant; Litres optional, rest required) =================
router.post('/fuel', requireRoles('owner', 'accountant'), async (req, res) => {
  const form = req.body || {};
  if (
    !form.vehicle ||
    !form.driver ||
    !form.type ||
    form.prevReading === undefined ||
    form.prevReading === '' ||
    form.currReading === undefined ||
    form.currReading === '' ||
    !form.amount ||
    Number(form.amount) <= 0
  ) {
    return res.status(400).json({ error: 'All fuel fields are compulsory except Litres (optional).' });
  }
  const { efficiency, flags } = checkFuelFraud(form);
  const count = await FuelLog.countDocuments();
  const id = `FL-${905 + count}-${Date.now().toString().slice(-2)}`;
  const branch = hasAllBranchAccess(req.user) ? form.branch || 'HQ' : req.user.branch;

  const entry = await FuelLog.create({
    id,
    date: todayISTDate(),
    branch,
    vehicle: form.vehicle,
    driver: form.driver,
    type: form.type,
    prevReading: Number(form.prevReading),
    currReading: Number(form.currReading),
    litres: Number(form.litres || 0),
    amount: Number(form.amount),
    baseline: Number(form.baseline || 12),
    efficiency,
    photoHash: `hash_${id}`,
    sundayOrNight: Boolean(form.sundayOrNight),
    flags,
  });

  await logAudit(req.user, {
    branch,
    module: 'Fleet & Fuel',
    action: flags.length > 0 ? `FLAGGED ${id} (${form.vehicle}): ${flags.join(' | ')}` : `Logged ${id}: Normal efficiency.`,
    severity: flags.length > 0 ? 'warning' : 'info',
  });
  return res.status(201).json({ fuelLog: sanitizeAlertFields(entry, req.user.role) });
});

router.patch('/fuel/:id', requireRoles('owner', 'accountant'), async (req, res) => {
  const log = await FuelLog.findOne({ id: req.params.id });
  if (!log) return res.status(404).json({ error: 'Fuel log not found.' });

  const form = req.body || {};
  if (!form.vehicle || !form.driver || !form.amount || Number(form.amount) <= 0) {
    return res.status(400).json({ error: 'All fuel fields are compulsory except Litres (optional).' });
  }
  const updated = {
    branch: form.branch ?? log.branch,
    vehicle: form.vehicle ?? log.vehicle,
    driver: form.driver ?? log.driver,
    type: form.type ?? log.type,
    prevReading: Number(form.prevReading ?? log.prevReading),
    currReading: Number(form.currReading ?? log.currReading),
    litres: Number(form.litres ?? 0),
    amount: Number(form.amount ?? log.amount),
    baseline: Number(form.baseline ?? log.baseline),
    sundayOrNight: form.sundayOrNight !== undefined ? Boolean(form.sundayOrNight) : log.sundayOrNight,
  };

  const { efficiency, flags } = checkFuelFraud(updated);
  const fuelChanges = [];
  if (updated.vehicle !== log.vehicle) fuelChanges.push(`Vehicle: ${log.vehicle} → ${updated.vehicle}`);
  if (updated.driver !== log.driver) fuelChanges.push(`Driver: ${log.driver} → ${updated.driver}`);
  if (updated.amount !== log.amount) fuelChanges.push(`Amount: ${formatINR(log.amount)} → ${formatINR(updated.amount)}`);
  if (updated.prevReading !== log.prevReading || updated.currReading !== log.currReading) {
    fuelChanges.push(`Meter: ${log.prevReading}–${log.currReading} → ${updated.prevReading}–${updated.currReading}`);
  }
  Object.assign(log, updated, { efficiency, flags });
  await log.save();

  await logAudit(req.user, {
    branch: log.branch,
    module: 'Fleet & Fuel',
    action: `EDITED Fuel ${log.id}: ${fuelChanges.join(', ') || `${log.vehicle}, ${formatINR(log.amount)}`} — ${flags.length ? 'Flags: ' + flags.join(', ') : 'Normal efficiency'}.`,
    severity: 'warning',
  });
  return res.json({ fuelLog: sanitizeAlertFields(log, req.user.role) });
});

router.delete('/fuel/:id', requireRoles('owner', 'accountant'), async (req, res) => {
  const log = await FuelLog.findOne({ id: req.params.id });
  if (!log) return res.status(404).json({ error: 'Fuel log not found.' });
  await FuelLog.deleteOne({ id: log.id });
  await logAudit(req.user, {
    branch: log.branch,
    module: 'Fleet & Fuel',
    action: `ADMIN DELETED Fuel Log ${log.id} (${log.vehicle}, ${formatINR(log.amount)}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: log.id });
});

// ================= AUDIT LOG ADMIN DELETE =================
router.delete('/audit-logs/:id', requireRoles('owner'), async (req, res) => {
  const log = await AuditLog.findOne({ id: req.params.id });
  if (!log) return res.status(404).json({ error: 'Audit log entry not found.' });
  await AuditLog.deleteOne({ id: log.id });
  return res.json({ deletedId: log.id });
});

// ================= INSTALLMENT EXPIRY REMINDERS (Owner, Manager & Customer Support ONLY) =================
router.get('/installments', requireRoles('owner', 'manager', 'customer_support'), async (req, res) => {
  const bQuery = branchScopeQuery(req.user);
  const reminders = await InstallmentReminder.find(bQuery).sort({ nextInstallmentDate: 1 });
  return res.json({ reminders });
});

router.post('/installments', requireRoles('owner', 'manager', 'customer_support'), async (req, res) => {
  const f = req.body || {};
  if (!f.customer || !f.tractorModel || !f.nextInstallmentDate || !f.message) {
    return res.status(400).json({ error: 'Customer, Tractor Model, Next Installment Date, and Message are required.' });
  }
  const branch = hasAllBranchAccess(req.user) ? f.branch || 'HQ' : req.user.branch;
  const count = await InstallmentReminder.countDocuments();
  const id = `INS-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;

  const doc = await InstallmentReminder.create({
    id,
    saleId: f.saleId || '',
    customer: String(f.customer).trim(),
    phone: String(f.phone || '').trim(),
    tractorModel: String(f.tractorModel).trim(),
    vehicleNo: String(f.vehicleNo || '').toUpperCase().trim(),
    branch,
    nextInstallmentDate: f.nextInstallmentDate,
    amountDue: Math.max(0, Number(f.amountDue || 0)),
    message: String(f.message).trim(),
    status: 'Scheduled',
    createdBy: req.user.name,
  });

  await logAudit(req.user, {
    branch,
    module: 'Installment Expiry',
    action: `Added Installment Schedule ${id}: ${doc.customer} (${doc.tractorModel}) · Due Date: ${doc.nextInstallmentDate} · Msg: "${doc.message}".`,
    severity: 'info',
  });
  return res.status(201).json({ reminder: doc });
});

router.patch('/installments/:id', requireRoles('owner', 'manager', 'customer_support'), async (req, res) => {
  const doc = await InstallmentReminder.findOne({ id: req.params.id });
  if (!doc) return res.status(404).json({ error: 'Installment reminder not found.' });
  const f = req.body || {};
  if (f.nextInstallmentDate !== undefined) doc.nextInstallmentDate = f.nextInstallmentDate;
  if (f.amountDue !== undefined) doc.amountDue = Number(f.amountDue);
  if (f.message !== undefined) doc.message = f.message;
  if (f.status !== undefined) doc.status = f.status;
  await doc.save();

  await logAudit(req.user, {
    branch: doc.branch,
    module: 'Installment Expiry',
    action: `Updated Installment ${doc.id} (${doc.customer}): Date ${doc.nextInstallmentDate}, Status ${doc.status}.`,
    severity: 'info',
  });
  return res.json({ reminder: doc });
});

router.delete('/installments/:id', requireRoles('owner', 'manager'), async (req, res) => {
  const doc = await InstallmentReminder.findOne({ id: req.params.id });
  if (!doc) return res.status(404).json({ error: 'Installment reminder not found.' });
  await InstallmentReminder.deleteOne({ id: doc.id });
  await logAudit(req.user, {
    branch: doc.branch,
    module: 'Installment Expiry',
    action: `Deleted Installment Reminder ${doc.id} (${doc.customer}).`,
    severity: 'warning',
  });
  return res.json({ deletedId: doc.id });
});

// ================= STAFF DETAILS, SALARY & COMMISSION TRACKER (Admin & Manager ONLY) =================
router.post('/staff-details', requireRoles('owner', 'manager'), async (req, res) => {
  const f = req.body || {};
  const name = String(f.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Staff Name is required.' });

  const id = f.id ? String(f.id).trim() : `STF-${Date.now().toString().slice(-6)}`;
  let doc = await StaffProfile.findOne({ id });
  if (!doc) {
    doc = await StaffProfile.create({
      id,
      empCode: String(f.empCode || '').trim(),
      name,
      role: String(f.role || 'Salesman').trim(),
      branch: f.branch || 'HQ',
      phone: String(f.phone || '').trim(),
      email: String(f.email || '').trim().toLowerCase(),
      joiningDate: f.joiningDate || todayISTDate(),
      baseSalary: Math.max(0, Number(f.baseSalary || 0)),
      commissionRateNote: String(f.commissionRateNote || '').trim(),
      targetYear: String(f.targetYear || new Date().getFullYear()),
      yearlyTargetTractors: Math.max(0, Number(f.yearlyTargetTractors || 0)),
      yearlyTargetAmount: Math.max(0, Number(f.yearlyTargetAmount || 0)),
      monthlyTargetTractors: Math.max(0, Number(f.monthlyTargetTractors || 0)),
      monthlyTargetAmount: Math.max(0, Number(f.monthlyTargetAmount || 0)),
      notes: String(f.notes || '').trim(),
      hidden: false,
      payouts: [],
    });
  } else {
    doc.name = name;
    doc.hidden = false;
    if (f.empCode !== undefined) doc.empCode = String(f.empCode).trim();
    if (f.role !== undefined) doc.role = String(f.role).trim();
    if (f.branch !== undefined) doc.branch = f.branch;
    if (f.phone !== undefined) doc.phone = String(f.phone).trim();
    if (f.email !== undefined) doc.email = String(f.email).trim().toLowerCase();
    if (f.joiningDate !== undefined) doc.joiningDate = f.joiningDate;
    if (f.baseSalary !== undefined) doc.baseSalary = Math.max(0, Number(f.baseSalary || 0));
    if (f.commissionRateNote !== undefined) doc.commissionRateNote = String(f.commissionRateNote).trim();
    if (f.targetYear !== undefined) doc.targetYear = String(f.targetYear || new Date().getFullYear());
    if (f.yearlyTargetTractors !== undefined) doc.yearlyTargetTractors = Math.max(0, Number(f.yearlyTargetTractors || 0));
    if (f.yearlyTargetAmount !== undefined) doc.yearlyTargetAmount = Math.max(0, Number(f.yearlyTargetAmount || 0));
    if (f.monthlyTargetTractors !== undefined) doc.monthlyTargetTractors = Math.max(0, Number(f.monthlyTargetTractors || 0));
    if (f.monthlyTargetAmount !== undefined) doc.monthlyTargetAmount = Math.max(0, Number(f.monthlyTargetAmount || 0));
    if (f.notes !== undefined) doc.notes = String(f.notes).trim();
    await doc.save();
  }

  await logAudit(req.user, {
    branch: doc.branch,
    module: 'Staff Detail',
    action: `Saved staff profile & salary for ${doc.name} (${doc.role}, Salary: ${formatINR(doc.baseSalary)}).`,
    severity: 'info',
  });
  return res.json({ staffProfile: doc });
});

router.post('/staff-details/:id/payout', requireRoles('owner', 'manager'), async (req, res) => {
  const f = req.body || {};
  const amount = Math.max(0, Number(f.amount || 0));
  if (!amount) return res.status(400).json({ error: 'Positive payout amount is required.' });

  let doc = await StaffProfile.findOne({ id: req.params.id });
  if (!doc && f.staffName) {
    doc = await StaffProfile.create({
      id: req.params.id,
      empCode: String(f.empCode || '').trim(),
      name: String(f.staffName).trim(),
      role: String(f.staffRole || 'Salesman').trim(),
      branch: f.staffBranch || 'HQ',
      phone: String(f.staffPhone || '').trim(),
      email: String(f.staffEmail || '').trim().toLowerCase(),
      baseSalary: Math.max(0, Number(f.baseSalary || 0)),
      payouts: [],
    });
  }
  if (!doc) return res.status(404).json({ error: 'Staff profile not found. Save staff profile first.' });

  const payout = {
    id: `SPAY-${Date.now().toString().slice(-6)}`,
    date: f.date || todayISTDate(),
    type: ['Salary', 'Commission', 'Bonus', 'Advance', 'Brokerage'].includes(f.type) ? f.type : 'Salary',
    amount,
    mode: f.mode || 'Bank NEFT',
    note: String(f.note || '').trim(),
    recordedBy: req.user.name,
  };
  doc.payouts.unshift(payout);
  doc.markModified('payouts');
  await doc.save();

  await logAudit(req.user, {
    branch: doc.branch,
    module: 'Staff Detail',
    action: `Recorded ${payout.type} payout of ${formatINR(amount)} (${payout.mode}) to ${doc.name}.`,
    severity: 'info',
  });
  return res.status(201).json({ staffProfile: doc, payout });
});

router.delete('/staff-details/:id', requireRoles('owner', 'manager'), async (req, res) => {
  const id = String(req.params.id || '').trim();
  const f = req.body || {};
  const q = req.query || {};
  const existing = await StaffProfile.findOne({ id });

  if (existing && id.startsWith('STF-')) {
    await StaffProfile.deleteOne({ id });
  } else {
    await StaffProfile.findOneAndUpdate(
      { id },
      {
        $set: {
          id,
          name: String(f.name || q.name || existing?.name || id).trim(),
          empCode: String(f.empCode || q.empCode || existing?.empCode || '').trim(),
          email: String(f.email || q.email || existing?.email || '').trim().toLowerCase(),
          hidden: true,
          payouts: [],
        },
      },
      { upsert: true }
    );
  }

  logAudit(req.user, {
    branch: existing?.branch || 'HQ',
    module: 'Staff Detail',
    action: `${req.user.role.toUpperCase()} deleted staff record ${existing?.name || f.name || id} from Staff Detail.`,
    severity: 'warning',
  });
  return res.json({ deletedId: id });
});

router.delete('/staff-details/:id/payout/:payoutId', requireRoles('owner', 'manager'), async (req, res) => {
  const doc = await StaffProfile.findOne({ id: req.params.id });
  if (!doc) return res.status(404).json({ error: 'Staff profile not found.' });
  doc.payouts = (doc.payouts || []).filter((p) => p.id !== req.params.payoutId);
  doc.markModified('payouts');
  await doc.save();

  await logAudit(req.user, {
    branch: doc.branch,
    module: 'Staff Detail',
    action: `Admin deleted payout ${req.params.payoutId} from ${doc.name}.`,
    severity: 'warning',
  });
  return res.json({ staffProfile: doc });
});

// ================= OWNER CHECKLIST =================
router.patch('/checklist/:id/toggle', requireRoles('owner'), async (req, res) => {
  const item = await ChecklistItem.findOne({ id: req.params.id });
  if (!item) return res.status(404).json({ error: 'Checklist item not found.' });
  item.done = !item.done;
  await item.save();
  return res.json({ item });
});

export default router;
