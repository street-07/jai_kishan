import express from 'express';
import {
  Approval,
  AuditLog,
  BillBook,
  Branch,
  Broker,
  ChecklistItem,
  DailyCashSnapshot,
  Expense,
  FuelLog,
  Inquiry,
  JobCard,
  ManualBill,
  OldTractorPurchase,
  Part,
  Sale,
  ScrapItem,
  Transfer,
} from '../models/index.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { runEveningClosingUpdate, runMorningOpeningUpdate } from '../utils/cashScheduler.js';
import {
  SHOWROOM_MISP_CODE,
  checkExpenseFraud,
  checkFuelFraud,
  checkManualBillFraud,
  formatINR,
  isInsuranceValid,
  nowTimestamp,
  validateBroker,
} from '../utils/fraudEngine.js';

const router = express.Router();

// Helper: append immutable audit log entry
async function logAudit(user, { branch, module, action, severity = 'info' }) {
  const count = await AuditLog.countDocuments();
  return AuditLog.create({
    id: `LOG-${String(count + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
    ts: nowTimestamp(),
    role: user.role === 'owner' ? 'Owner (Admin)' : `${user.role} (${user.name})`,
    branch: branch || user.branch || 'HQ',
    module,
    action,
    severity,
  });
}

// Helper: branch scope filter for office staff
function branchScopeQuery(user) {
  if (user.role === 'owner' || user.branch === 'ALL') return {};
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
  if (role !== 'owner') {
    delete obj.purchaseCost;
  }
  return obj;
}

// Alerts/flags are strictly visible to Admin/Owner only
function sanitizeAlertFields(doc, role) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  if (role !== 'owner') {
    obj.flags = [];
    if (obj.status === 'Flagged') obj.status = 'Logged';
  }
  return obj;
}

// Compute live red flags server-side
function computeRedFlags({ sales, brokers, transfers, manualBills, expenses, jobCards, fuelLogs }) {
  const flags = [];
  sales.forEach((s) => {
    if (!isInsuranceValid(s.insuranceCode)) {
      flags.push({ branch: s.branch, module: 'Sales & F&I', tab: 'sales', severity: 'critical', text: `${s.id}: Personal insurance code (${s.insuranceCode}) detected — Gate Pass locked.` });
    }
    const b = brokers.find((x) => x.id === s.brokerId);
    if (b && validateBroker(b, brokers).length > 0 && s.brokerPayoutStatus !== 'Rejected') {
      flags.push({ branch: s.branch, module: 'Broker KYC', tab: 'sales', severity: 'critical', text: `${s.id}: ${b.name} failed PAN / duplicate phone-bank check.` });
    }
  });
  transfers.forEach((tr) => {
    if (tr.status === 'Shortage Flagged') {
      flags.push({ branch: tr.toBranch, module: 'Stock Transfer', tab: 'parts', severity: 'warning', text: `${tr.id}: Shortage on ${tr.partName} (${tr.qtyReceived}/${tr.qtyDispatched} received).` });
    }
  });
  manualBills.forEach((mb) => {
    if (mb.flags?.length > 0 && mb.syncStatus === 'Synced') {
      flags.push({ branch: mb.branch, module: 'Manual Bills', tab: 'bills', severity: 'critical', text: `${mb.bookId} #${mb.serialNo}: ${mb.flags.join(' | ')}` });
    }
  });
  expenses.forEach((e) => {
    if (e.status === 'Flagged') {
      flags.push({ branch: e.branch, module: 'Expenses', tab: 'expenses', severity: 'critical', text: `${e.id} (${formatINR(e.amount)}): ${e.flags.join(' | ')}` });
    }
  });
  jobCards.forEach((j) => {
    if (j.status === 'Open' && j.oldPartStatus === 'Pending Surrender') {
      flags.push({ branch: j.branch, module: 'Workshop Scrap', tab: 'workshop', severity: 'warning', text: `${j.id}: Old ${j.partName} not surrendered yet (${j.mechanic}).` });
    }
  });
  fuelLogs.forEach((f) => {
    if (f.flags?.length > 0) {
      flags.push({ branch: f.branch, module: 'Fleet & Fuel', tab: 'fuel', severity: 'warning', text: `${f.id} (${f.vehicle}): ${f.flags.join(' | ')}` });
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
    const canSeeBilling = ['owner', 'accountant', 'manager', 'storekeeper'].includes(user.role);
    const canSeeFuel = ['owner', 'accountant', 'mechanic'].includes(user.role);
    const canSeeInquiries = ['owner', 'manager', 'accountant'].includes(user.role);
    const bQuery = branchScopeQuery(user);

    const [
      branches,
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
    ] = await Promise.all([
      Branch.find().sort({ id: 1 }),
      Broker.find().sort({ id: 1 }),
      Sale.find(bQuery).sort({ createdAt: -1 }),
      Part.find().sort({ sku: 1 }),
      Transfer.find().sort({ createdAt: -1 }),
      canSeeBilling ? BillBook.find(bQuery).sort({ id: 1 }) : Promise.resolve([]),
      canSeeBilling ? ManualBill.find(bQuery).sort({ createdAt: -1 }) : Promise.resolve([]),
      Expense.find(bQuery).sort({ createdAt: -1 }),
      JobCard.find(bQuery).sort({ createdAt: -1 }),
      ScrapItem.find(bQuery).sort({ createdAt: -1 }),
      canSeeFuel ? FuelLog.find(bQuery).sort({ createdAt: -1 }) : Promise.resolve([]),
      isOwner ? Approval.find().sort({ createdAt: -1 }) : Approval.find(bQuery).sort({ createdAt: -1 }),
      isOwner ? AuditLog.find().sort({ createdAt: -1 }).limit(120) : Promise.resolve([]),
      isOwner ? ChecklistItem.find().sort({ id: 1 }) : Promise.resolve([]),
      OldTractorPurchase.find(bQuery).sort({ createdAt: -1 }),
      canSeeInquiries ? Inquiry.find().sort({ createdAt: -1 }).limit(40) : Promise.resolve([]),
      canSeeInquiries ? DailyCashSnapshot.find().sort({ createdAt: -1 }).limit(30) : Promise.resolve([]),
    ]);

    const redFlags = isOwner
      ? computeRedFlags({ sales: salesRaw, brokers, transfers, manualBills, expenses, jobCards, fuelLogs })
      : [];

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
      redFlags,
      mtdProfit,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ================= NOTIFICATIONS (Customer Demo / Contact Inquiries) =================
router.patch('/inquiries/:id/read', requireRoles('owner', 'manager', 'accountant'), async (req, res) => {
  const inq = await Inquiry.findOne({ id: req.params.id });
  if (!inq) return res.status(404).json({ error: 'Notification not found.' });
  if (!inq.readBy.includes(req.user.email)) {
    inq.readBy.push(req.user.email);
    await inq.save();
  }
  return res.json({ inquiry: inq });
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

// ================= OWNER APPROVALS =================
router.post('/approvals/:id/decision', requireRoles('owner'), async (req, res) => {
  const { decision } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
  }
  const apr = await Approval.findOne({ id: req.params.id });
  if (!apr) return res.status(404).json({ error: 'Approval request not found.' });

  apr.status = decision;
  await apr.save();

  await Expense.updateOne({ id: apr.refId }, { $set: { status: decision } });
  if (apr.type === 'Broker Payout') {
    await Sale.updateOne({ id: apr.refId }, { $set: { brokerPayoutStatus: decision } });
  }

  await logAudit(req.user, {
    branch: apr.branch,
    module: apr.type,
    action: `OWNER ${decision.toUpperCase()} ${apr.refId} (${formatINR(apr.amount)}) — ${apr.detail}`,
    severity: decision === 'Approved' ? 'info' : 'warning',
  });

  return res.json({ approval: apr });
});

// ================= SALES, F&I & INSURANCE (Owner, Manager & Accountant can add sale) =================
router.post('/sales', requireRoles('owner', 'manager', 'accountant'), async (req, res) => {
  const form = req.body || {};
  const count = await Sale.countDocuments();
  const id = `SL-${2401 + count}`;
  const brokers = await Broker.find();
  const broker = brokers.find((b) => b.id === form.brokerId);
  const brokerIssues = validateBroker(broker, brokers);
  const insOk = isInsuranceValid(form.insuranceCode);
  const branch = req.user.role === 'owner' ? form.branch || 'HQ' : req.user.branch === 'ALL' ? form.branch || 'HQ' : req.user.branch;

  const sale = await Sale.create({
    id,
    date: new Date().toISOString().slice(0, 10),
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
    brokerId: form.brokerId || '',
    brokerClaimAmount: form.brokerId ? Number(form.brokerClaimAmount || 0) : 0,
    brokerCustomerConfirmed: brokerIssues.length === 0,
    brokerPayoutStatus: !form.brokerId ? 'None' : brokerIssues.length > 0 ? 'Blocked' : 'Pending',
    brokerDetails: {
      name: form.brokerName || broker?.name || '',
      phone: form.brokerPhone || broker?.phone || '',
      place: form.brokerPlace || broker?.place || '',
      amount: form.brokerId || form.brokerName ? Number(form.brokerClaimAmount || 0) : 0,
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

  if (form.brokerId && Number(form.brokerClaimAmount) > 0) {
    const aCount = await Approval.countDocuments();
    await Approval.create({
      id: `APR-${String(aCount + 1).padStart(2, '0')}`,
      type: 'Broker Payout',
      branch,
      requestedBy: req.user.name,
      amount: Number(form.brokerClaimAmount),
      detail: `${broker?.name || 'Broker'} on ${id}${brokerIssues.length ? ' — ' + brokerIssues[0] : ''}`,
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
    alert: req.user.role === 'owner'
      ? !insOk
        ? `RED FLAG! Insurance code ${sale.insuranceCode} mismatch — Gate Pass locked.`
        : brokerIssues.length > 0
        ? `Broker payout BLOCKED: ${brokerIssues[0]}`
        : null
      : null,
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
router.get('/sales/:id', async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });
  if (req.user.role !== 'owner' && req.user.branch !== 'ALL' && s.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Access denied: Customer belongs to another branch.' });
  }
  const brokers = await Broker.find();
  return res.json({
    sale: sanitizeSale(s, req.user.role),
    brokers,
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

// STRICT RBAC: Only Owner & Manager can record Customer Installment Payments!
router.post('/sales/:id/payments', requireRoles('owner', 'manager'), async (req, res) => {
  const s = await Sale.findOne({ id: req.params.id });
  if (!s) return res.status(404).json({ error: 'Customer deal not found.' });

  const { date, amount, mode, referenceNo, note } = req.body || {};
  const amt = Number(amount);
  if (!date || !amt || amt <= 0 || !mode) {
    return res.status(400).json({ error: 'Date, positive Amount, and Payment Mode are required.' });
  }

  const payment = {
    id: `PAY-${(s.payments?.length || 0) + 1}-${Date.now().toString().slice(-3)}`,
    date,
    amount: amt,
    mode,
    referenceNo: referenceNo || '',
    receivedBy: req.user.name,
    note: note || '',
  };

  s.payments.push(payment);
  const totalPaid = s.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  await s.save();

  await logAudit(req.user, {
    branch: s.branch,
    module: 'Installment Payment',
    action: `Recorded payment ${formatINR(amt)} via ${mode} on ${s.id} (${s.customer}) · Ref: ${referenceNo || 'N/A'} · Total Paid: ${formatINR(totalPaid)}/${formatINR(s.salePrice)}.`,
    severity: mode === 'Cash' && amt >= 50000 ? 'warning' : 'info',
  });

  return res.status(201).json({ sale: sanitizeSale(s, req.user.role), payment });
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
  const branch = req.user.role === 'owner' || req.user.branch === 'ALL' ? form.branch || 'HQ' : req.user.branch;
  const count = await OldTractorPurchase.countDocuments();
  const id = `OTP-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-2)}`;

  const doc = await OldTractorPurchase.create({
    id,
    date: form.date || new Date().toISOString().slice(0, 10),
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

// ================= PARTS ENTRY (Admin & Accountant) + DELETE (Admin) =================
router.post('/parts', requireRoles('owner', 'accountant'), async (req, res) => {
  const f = req.body || {};
  if (!f.name || !f.minSellingPrice || !f.mrp) {
    return res.status(400).json({ error: 'Part Name, Min Selling Price, and MRP are required.' });
  }
  const count = await Part.countDocuments();
  const sku = String(f.sku || `PRT-${109 + count}`).toUpperCase().trim();
  const exists = await Part.findOne({ sku });
  if (exists) return res.status(409).json({ error: `SKU ${sku} already exists.` });

  const part = await Part.create({
    sku,
    name: f.name,
    category: f.category || 'General',
    purchaseCost: Number(f.purchaseCost || Math.round(Number(f.minSellingPrice) * 0.8)),
    minSellingPrice: Number(f.minSellingPrice),
    mrp: Number(f.mrp),
    fastMoving: Boolean(f.fastMoving ?? true),
    highValue: Boolean(f.highValue ?? false),
    stock: {
      HQ: Math.max(0, Number(f.stockHQ || 0)),
      B1: Math.max(0, Number(f.stockB1 || 0)),
      B2: Math.max(0, Number(f.stockB2 || 0)),
    },
    inTransit: { B1: 0, B2: 0 },
  });

  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Parts & Stock',
    action: `Added Part ${part.sku}: ${part.name} (HQ:${part.stock.HQ}, B1:${part.stock.B1}, B2:${part.stock.B2}, MRP ${formatINR(part.mrp)}).`,
    severity: 'info',
  });
  return res.status(201).json({ part: sanitizePart(part, req.user.role) });
});

router.delete('/parts/:sku', requireRoles('owner'), async (req, res) => {
  const part = await Part.findOne({ sku: req.params.sku });
  if (!part) return res.status(404).json({ error: 'Part not found.' });
  await Part.deleteOne({ sku: part.sku });
  await logAudit(req.user, {
    branch: 'HQ',
    module: 'Parts & Stock',
    action: `ADMIN DELETED Spare Part ${part.sku} (${part.name}).`,
    severity: 'warning',
  });
  return res.json({ deletedSku: part.sku });
});

router.delete('/transfers/:id', requireRoles('owner'), async (req, res) => {
  const tr = await Transfer.findOne({ id: req.params.id });
  if (!tr) return res.status(404).json({ error: 'Transfer record not found.' });

  if (tr.status === 'In-Transit') {
    const part = await Part.findOne({ sku: tr.sku });
    if (part) {
      const fromBr = tr.fromBranch || 'HQ';
      part.stock[fromBr] = Number(part.stock[fromBr] || 0) + Number(tr.qtyDispatched || 0);
      part.inTransit[tr.toBranch] = Math.max(0, Number(part.inTransit[tr.toBranch] || 0) - Number(tr.qtyDispatched || 0));
      part.markModified('stock');
      part.markModified('inTransit');
      await part.save();
    }
  } else if (tr.qtyReceived > 0 && tr.unitPrice > 0) {
    const destBranch = await Branch.findOne({ id: tr.toBranch });
    if (destBranch) {
      destBranch.transferAddedTotal = Math.max(0, Number(destBranch.transferAddedTotal || 0) - Number(tr.qtyReceived) * Number(tr.unitPrice));
      await destBranch.save();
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

// ================= MULTI-BRANCH STOCK TRANSFERS (Dynamic From -> To + Transfer Price Ledger) =================
router.post('/transfers', requireRoles('owner', 'manager', 'storekeeper'), async (req, res) => {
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
    date: new Date().toISOString().slice(0, 10),
    fromBranch,
    toBranch,
    sku,
    partName: part.name,
    qtyDispatched: q,
    qtyReceived: null,
    unitPrice,
    totalTransferPrice,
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

router.post('/transfers/:id/receive', requireRoles('owner', 'manager', 'storekeeper'), async (req, res) => {
  const tr = await Transfer.findOne({ id: req.params.id });
  if (!tr) return res.status(404).json({ error: 'Transfer not found.' });
  const qtyReceived = Number(req.body?.qtyReceived);
  const isShort = qtyReceived < tr.qtyDispatched;

  const part = await Part.findOne({ sku: tr.sku });
  const unitPrice = Number(tr.unitPrice || part?.minSellingPrice || 0);
  const addedValue = qtyReceived * unitPrice;

  if (part) {
    part.stock[tr.toBranch] = (part.stock[tr.toBranch] || 0) + qtyReceived;
    part.inTransit[tr.toBranch] = Math.max(0, (part.inTransit[tr.toBranch] || 0) - tr.qtyDispatched);
    part.markModified('stock');
    part.markModified('inTransit');
    await part.save();
  }

  // Add transferred parts value to destination branch ledger!
  if (addedValue > 0) {
    const destBranch = await Branch.findOne({ id: tr.toBranch });
    if (destBranch) {
      destBranch.transferAddedTotal = Number(destBranch.transferAddedTotal || 0) + addedValue;
      await destBranch.save();
    }
  }

  tr.qtyReceived = qtyReceived;
  tr.unitPrice = unitPrice;
  tr.totalTransferPrice = addedValue;
  tr.photoAttached = true;
  tr.status = isShort ? 'Shortage Flagged' : 'Verified';
  tr.note = isShort ? `Shortage of ${tr.qtyDispatched - qtyReceived} pcs! Owner alerted.` : `Verified & added ${formatINR(addedValue)} to ${tr.toBranch} parts ledger.`;
  await tr.save();

  await logAudit(req.user, {
    branch: tr.toBranch,
    module: 'Stock Transfer',
    action: isShort
      ? `SHORTAGE FLAGGED on ${tr.id}: Received ${qtyReceived}/${tr.qtyDispatched} × ${tr.partName} (+${formatINR(addedValue)} added to ${tr.toBranch})!`
      : `Verified ${tr.id}: ${qtyReceived} × ${tr.partName} received at ${tr.toBranch} (+${formatINR(addedValue)} added to transfer balance).`,
    severity: isShort ? 'critical' : 'info',
  });

  return res.json({ transfer: tr, isShort });
});

// ================= MANUAL PAPER BILLS (Admin & Accountant Only + Auto Stock Update) =================
function computePaymentStatus(billedAmount, paidAmount) {
  const b = Number(billedAmount || 0);
  const p = Number(paidAmount || 0);
  if (p <= 0) return 'Unpaid';
  if (p < b) return 'Half Paid';
  return 'Paid';
}

router.post('/manual-bills', requireRoles('owner', 'accountant', 'manager', 'storekeeper'), async (req, res) => {
  const form = req.body || {};
  const qty = Math.max(1, Number(form.qty || 1));
  const book = await BillBook.findOne({ id: form.bookId });
  const branch = req.user.branch !== 'ALL' && req.user.role !== 'owner'
    ? req.user.branch
    : book?.branch || form.branch || 'HQ';

  const part = await Part.findOne({ sku: form.sku });
  if (!part) return res.status(404).json({ error: 'Selected spare part SKU not found.' });

  const available = Number(part.stock?.[branch] ?? 0);
  if (available < qty) {
    return res.status(400).json({
      error: `Insufficient stock in ${branch} for ${part.name}! Available: ${available}, Requested: ${qty}.`,
    });
  }

  // Automatically deduct stock from that exact office!
  part.stock[branch] = available - qty;
  part.markModified('stock');
  await part.save();

  const minExpected = part.minSellingPrice * qty;
  const existingBills = await ManualBill.find();
  const isOfflineQueue = Boolean(form.offlineMode);

  const billedAmount = Number(form.billedAmount || 0);
  const paidAmount = form.paymentMode === 'Free/Goodwill'
    ? 0
    : form.paidAmount !== undefined && form.paidAmount !== ''
    ? Math.max(0, Math.min(billedAmount, Number(form.paidAmount)))
    : billedAmount;
  const paymentStatus = computePaymentStatus(billedAmount, paidAmount);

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

  const count = await ManualBill.countDocuments();
  const id = `MB-${count + 1}-${Date.now().toString().slice(-3)}`;
  const bill = await ManualBill.create({
    id,
    bookId: form.bookId,
    serialNo: Number(form.serialNo),
    branch,
    date: new Date().toISOString().slice(0, 10),
    customer: form.customer,
    customerPlace: form.customerPlace || '',
    vehicleNo: String(form.vehicleNo || '').toUpperCase(),
    sku: form.sku,
    qty,
    billedAmount,
    paidAmount,
    paymentStatus,
    minExpected,
    paymentMode: form.paymentMode,
    photoHash: form.photoHash || `hash_${form.bookId}_${form.serialNo}`,
    syncStatus: isOfflineQueue ? 'Offline Queue' : 'Synced',
    flags,
  });

  if (paidAmount > 0 && form.paymentMode !== 'Free/Goodwill' && !isOfflineQueue) {
    const br = await Branch.findOne({ id: branch });
    if (br) {
      br.partsPaidDeducted = Number(br.partsPaidDeducted || 0) + paidAmount;
      await br.save();
    }
  }

  if (form.paymentMode === 'Free/Goodwill' && !isOfflineQueue) {
    const aCount = await Approval.countDocuments();
    await Approval.create({
      id: `APR-${String(aCount + 1).padStart(2, '0')}`,
      type: 'Free / Goodwill Part',
      branch,
      requestedBy: req.user.name,
      amount: minExpected,
      detail: `Free part (${bill.sku}) to ${bill.customer} — Bill #${bill.serialNo}`,
      status: 'Pending',
      refId: id,
      date: bill.date,
    });
  }

  await logAudit(req.user, {
    branch,
    module: 'Manual Bills',
    action: isOfflineQueue
      ? `Saved ${bill.bookId} #${bill.serialNo} in Offline Queue. Stock ${part.sku} in ${branch}: ${available} → ${part.stock[branch]}.`
      : flags.length > 0
      ? `FLAGGED ${bill.bookId} #${bill.serialNo} (${paymentStatus}): ${flags.join(' | ')}. Stock ${part.sku} (${branch}): ${available} → ${part.stock[branch]}.`
      : `Created ${bill.bookId} #${bill.serialNo} (${formatINR(billedAmount)}, Paid ${formatINR(paidAmount)} · ${paymentStatus}). Stock ${part.sku} (${branch}): ${available} → ${part.stock[branch]}.`,
    severity: flags.length > 0 ? 'critical' : 'info',
  });

  return res.status(201).json({
    bill: sanitizeAlertFields(bill, req.user.role),
    remainingBranchStock: part.stock[branch],
  });
});

router.patch('/manual-bills/:id/pay', requireRoles('owner', 'accountant', 'manager', 'storekeeper'), async (req, res) => {
  const bill = await ManualBill.findOne({ id: req.params.id });
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });
  if (req.user.role !== 'owner' && req.user.branch !== 'ALL' && bill.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Cannot collect payment for another branch bill.' });
  }
  const addPaid = Number(req.body?.amount || 0);
  if (addPaid <= 0) return res.status(400).json({ error: 'Payment amount must be positive.' });

  bill.paidAmount = Math.min(bill.billedAmount, Number(bill.paidAmount || 0) + addPaid);
  bill.paymentStatus = computePaymentStatus(bill.billedAmount, bill.paidAmount);
  if (req.body?.paymentMode) bill.paymentMode = req.body.paymentMode;
  await bill.save();

  // Deduct paid amount from branch parts transfer balance!
  const br = await Branch.findOne({ id: bill.branch });
  if (br) {
    br.partsPaidDeducted = Number(br.partsPaidDeducted || 0) + addPaid;
    await br.save();
  }

  await logAudit(req.user, {
    branch: bill.branch,
    module: 'Manual Bills',
    action: `Collected ${formatINR(addPaid)} on ${bill.bookId} #${bill.serialNo} (${bill.customer}) -> Status: ${bill.paymentStatus}. Deducted from ${bill.branch} transfer balance.`,
    severity: 'info',
  });
  return res.json({ bill });
});

router.delete('/manual-bills/:id', requireRoles('owner'), async (req, res) => {
  const bill = await ManualBill.findOne({ id: req.params.id });
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });

  // Restore branch stock & reverse partsPaidDeducted when Owner deletes a bill
  const part = await Part.findOne({ sku: bill.sku });
  if (part && part.stock && bill.branch in part.stock) {
    part.stock[bill.branch] = Number(part.stock[bill.branch] || 0) + Number(bill.qty || 1);
    part.markModified('stock');
    await part.save();
  }
  if (bill.paidAmount > 0 && bill.paymentMode !== 'Free/Goodwill') {
    const br = await Branch.findOne({ id: bill.branch });
    if (br) {
      br.partsPaidDeducted = Math.max(0, Number(br.partsPaidDeducted || 0) - Number(bill.paidAmount || 0));
      await br.save();
    }
  }

  await ManualBill.deleteOne({ id: bill.id });
  await Approval.deleteMany({ refId: bill.id });

  await logAudit(req.user, {
    branch: bill.branch,
    module: 'Manual Bills',
    action: `ADMIN DELETED Bill ${bill.bookId} #${bill.serialNo} (${bill.customer}, ${formatINR(bill.billedAmount)}) — Restored ${bill.qty} × ${bill.sku} to ${bill.branch} stock.`,
    severity: 'warning',
  });
  return res.json({ deletedId: bill.id });
});

router.post('/manual-bills/sync', requireRoles('owner', 'accountant', 'manager', 'storekeeper'), async (req, res) => {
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

// ================= EXPENSES & CASH =================
router.post('/expenses', async (req, res) => {
  const form = req.body || {};
  const existingExpenses = await Expense.find();
  const { flags, status } = checkExpenseFraud({
    amount: form.amount,
    hasPhoto: Boolean(form.hasPhoto),
    photoHash: form.photoHash,
    existingExpenses,
    category: form.category,
  });

  const count = await Expense.countDocuments();
  const id = `EXP-${506 + count}`;
  const branch = req.user.role === 'owner' ? form.branch || 'HQ' : req.user.branch === 'ALL' ? form.branch || 'HQ' : req.user.branch;

  const exp = await Expense.create({
    id,
    date: new Date().toISOString().slice(0, 10),
    branch,
    category: form.category,
    amount: Number(form.amount),
    requestedBy: req.user.name,
    mode: 'Cash',
    hasPhoto: Boolean(form.hasPhoto),
    photoHash: form.photoHash || '',
    status,
    flags,
    note: form.note || 'Submitted via Office Portal',
  });

  if (status === 'Pending Owner') {
    const aCount = await Approval.countDocuments();
    await Approval.create({
      id: `APR-${String(aCount + 1).padStart(2, '0')}`,
      type: String(form.category).includes('Advance') ? 'Cash Advance' : 'Expense > ₹2,000',
      branch,
      requestedBy: req.user.name,
      amount: exp.amount,
      detail: `${form.category}: ${exp.note}`,
      status: 'Pending',
      refId: id,
      date: exp.date,
    });
  }

  await logAudit(req.user, {
    branch,
    module: 'Expenses',
    action: `${status.toUpperCase()} ${id} (${formatINR(exp.amount)})${flags.length ? ' — ' + flags.join(', ') : ''}`,
    severity: status === 'Flagged' ? 'critical' : status === 'Pending Owner' ? 'warning' : 'info',
  });

  return res.status(201).json({ expense: sanitizeAlertFields(exp, req.user.role) });
});

router.delete('/expenses/:id', requireRoles('owner'), async (req, res) => {
  const exp = await Expense.findOne({ id: req.params.id });
  if (!exp) return res.status(404).json({ error: 'Expense not found.' });

  await Expense.deleteOne({ id: exp.id });
  await Approval.deleteMany({ refId: exp.id });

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
      date: new Date().toISOString().slice(0, 10),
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

// Each branch can add scrap with available price & status
router.post('/scrap', async (req, res) => {
  const form = req.body || {};
  if (!form.item) return res.status(400).json({ error: 'Scrap item description is required.' });
  const branch = req.user.role === 'owner' || req.user.branch === 'ALL' ? form.branch || 'HQ' : req.user.branch;
  const count = await ScrapItem.countDocuments();
  const id = `SCR-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-2)}`;

  const item = await ScrapItem.create({
    id,
    date: new Date().toISOString().slice(0, 10),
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
  if (req.user.role !== 'owner' && req.user.branch !== 'ALL' && sc.branch !== req.user.branch) {
    return res.status(403).json({ error: 'Cannot edit scrap belonging to another branch.' });
  }
  const { estValue, status, weightKg, qty, notes, mistryName, customerName } = req.body || {};
  if (estValue !== undefined) sc.estValue = Number(estValue);
  if (status) sc.status = status;
  if (weightKg !== undefined) sc.weightKg = Number(weightKg);
  if (qty !== undefined) sc.qty = Number(qty);
  if (notes !== undefined) sc.notes = notes;
  if (mistryName !== undefined) sc.mistryName = mistryName;
  if (customerName !== undefined) sc.customerName = customerName;
  await sc.save();

  await logAudit(req.user, {
    branch: sc.branch,
    module: 'Workshop Scrap',
    action: `Updated scrap ${sc.id}: Available Price ${formatINR(sc.estValue)}, Status "${sc.status}".`,
    severity: 'info',
  });
  return res.json({ scrapItem: sc });
});

// Sell scrap with full Buyer Details + Earning Price
router.post('/scrap/:id/sell', async (req, res) => {
  const sc = await ScrapItem.findOne({ id: req.params.id });
  if (!sc) return res.status(404).json({ error: 'Scrap item not found.' });
  if (req.user.role !== 'owner' && req.user.branch !== 'ALL' && sc.branch !== req.user.branch) {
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
  const branch = req.user.role === 'owner' ? form.branch || 'HQ' : req.user.branch === 'ALL' ? form.branch || 'HQ' : req.user.branch;

  const entry = await FuelLog.create({
    id,
    date: new Date().toISOString().slice(0, 10),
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
  Object.assign(log, updated, { efficiency, flags });
  await log.save();

  await logAudit(req.user, {
    branch: log.branch,
    module: 'Fleet & Fuel',
    action: `EDITED ${log.id} (${log.vehicle}, ${formatINR(log.amount)}) — ${flags.length ? 'Flags: ' + flags.join(', ') : 'Normal efficiency'}.`,
    severity: flags.length > 0 ? 'warning' : 'info',
  });
  return res.json({ fuelLog: sanitizeAlertFields(log, req.user.role) });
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
