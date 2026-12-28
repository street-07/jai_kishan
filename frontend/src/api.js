const OWNER_TOKEN_KEY = 'tractorops_owner_token';
const OFFICE_TOKEN_KEY = 'tractorops_office_token';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12-hour automatic session logout
const DEFAULT_PROD_API_URL = 'https://jai-kishan.onrender.com';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? DEFAULT_PROD_API_URL : '')
).replace(/\/+$/, '');

let logoutHandler = null;
export function registerLogoutHandler(fn) {
  logoutHandler = fn;
}

export function getTokenExpiryMs(token, portal) {
  if (!token) return 0;
  try {
    const parts = String(token).split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload?.exp) return Number(payload.exp) * 1000;
    }
  } catch {
    // Fallback to login timestamp below
  }
  const loginAt = Number(localStorage.getItem(`tractorops_${portal || 'office'}_login_at`) || 0);
  return loginAt ? loginAt + SESSION_TTL_MS : 0;
}

export function isTokenExpired(token, portal) {
  if (!token) return true;
  const expMs = getTokenExpiryMs(token, portal);
  return expMs > 0 && Date.now() >= expMs;
}

export function getToken(portal) {
  const key = portal === 'owner' ? OWNER_TOKEN_KEY : OFFICE_TOKEN_KEY;
  const token = localStorage.getItem(key);
  if (!token) return null;
  if (isTokenExpired(token, portal)) {
    setToken(portal, null);
    return null;
  }
  return token;
}

export function setToken(portal, token) {
  const key = portal === 'owner' ? OWNER_TOKEN_KEY : OFFICE_TOKEN_KEY;
  const tsKey = `tractorops_${portal === 'owner' ? 'owner' : 'office'}_login_at`;
  if (token) {
    localStorage.setItem(key, token);
    localStorage.setItem(tsKey, String(Date.now()));
  } else {
    localStorage.removeItem(key);
    localStorage.removeItem(tsKey);
    try {
      sessionStorage.removeItem(`tractorops_boot_cache_${portal}`);
    } catch {
      // Ignore storage errors
    }
  }
}

export function getCachedBootstrap(portal) {
  try {
    if (!getToken(portal)) return null;
    const raw = sessionStorage.getItem(`tractorops_boot_cache_${portal}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedBootstrap(portal, data) {
  try {
    if (!data) return;
    sessionStorage.setItem(`tractorops_boot_cache_${portal}`, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

let warmedUp = false;
export function warmBackend() {
  if (warmedUp) return;
  warmedUp = true;
  fetch(`${API_BASE_URL}/api/health`).catch(() => {});
}

// Global Confirmation Hook & Anti-Double-Click In-Flight Mutation Lock
// Stored on globalThis so Vite HMR reloads of api.js never drop the mounted dialog handler.
const GLOBAL_CONFIRM_KEY = '__tractoropsConfirmHandler';
const inFlightMutations = new Map();
const recentMutations = new Map();

export function registerConfirmHandler(fn) {
  if (typeof globalThis !== 'undefined') {
    globalThis[GLOBAL_CONFIRM_KEY] = fn || null;
  }
}

function shouldConfirmMutation(method, path) {
  if (method === 'GET') return false;
  if (
    path.startsWith('/api/auth/owner/login') ||
    path.startsWith('/api/auth/office/login') ||
    path.startsWith('/api/auth/owner/forgot-password') ||
    path.startsWith('/api/auth/owner/verify-otp') ||
    path.startsWith('/api/public/') ||
    /\/api\/inquiries\/[^/]+\/read$/.test(path)
  ) {
    return false;
  }
  return true;
}

function describeMutation(method, path, body) {
  const lines = [];
  const isDelete = method === 'DELETE';
  let title = isDelete ? 'Confirm Delete' : 'Confirm Changes';

  if (path.includes('/payments') && path.endsWith('/approve')) {
    title = 'Confirm Accountant Payment Approval';
    lines.push(`Action: ${body?.decision || 'Approve'} Tractor Sale Installment Payment`);
  } else if (path.includes('/payments')) {
    title = 'Confirm Installment Payment';
    lines.push(`Amount: ₹${Number(body?.amount || 0).toLocaleString('en-IN')} (${body?.mode || 'Payment'})`);
    if (body?.date) lines.push(`Date: ${body.date}`);
    if (body?.note) lines.push(`Note: ${body.note}`);
  } else if (path.includes('/manual-bills') && path.includes('/due-collections/') && path.endsWith('/approve')) {
    title = 'Confirm Accountant Due Collection Approval';
    lines.push(`Decision: ${body?.decision || 'Approve'} Collected Bill Due`);
  } else if (path.includes('/manual-bills') && path.endsWith('/approve')) {
    title = 'Confirm Office Bill Approval';
    lines.push(`Decision: ${body?.decision || 'Approve'} Office Bill`);
  } else if (path.includes('/manual-bills') && path.endsWith('/pay')) {
    title = 'Confirm Collect Bill Due';
    lines.push(`Collect Amount: ₹${Number(body?.amount || 0).toLocaleString('en-IN')} via ${body?.paymentMode || 'Cash'}`);
  } else if (path.startsWith('/api/manual-bills')) {
    title = isDelete ? 'Confirm Delete Office Bill' : method === 'PATCH' ? 'Confirm Edit Office Bill' : 'Confirm Save Office Bill';
    if (body?.customer) lines.push(`Customer: ${body.customer}`);
    if (body?.date) lines.push(`Bill Date: ${body.date}`);
    if (Array.isArray(body?.items) && body.items.length > 0) lines.push(`Items: ${body.items.length} parts`);
    if (body?.totalAmount !== undefined) lines.push(`Total Amount: ₹${Number(body.totalAmount).toLocaleString('en-IN')}`);
    if (body?.discountAmount > 0) lines.push(`Discount: -₹${Number(body.discountAmount).toLocaleString('en-IN')}`);
    if (body?.billedAmount !== undefined) lines.push(`Discounted / Final Bill: ₹${Number(body.billedAmount).toLocaleString('en-IN')}`);
    if (body?.paidAmount !== undefined) lines.push(`Paid Amount: ₹${Number(body.paidAmount).toLocaleString('en-IN')}`);
  } else if (path.startsWith('/api/expenses') && path.endsWith('/approve')) {
    title = 'Confirm Expense Approval';
    lines.push(`Decision: ${body?.decision || 'Approve'} Expense Claim`);
  } else if (path.startsWith('/api/expenses')) {
    title = isDelete ? 'Confirm Delete Expense' : method === 'PATCH' ? 'Confirm Edit Expense' : 'Confirm Save Expense';
    if (body?.category) lines.push(`Category: ${body.category}`);
    if (body?.staffName) lines.push(`Staff Member: ${body.staffName}${body.staffRole ? ` (${body.staffRole})` : ''}`);
    if (body?.salaryMonth) lines.push(`Salary Month: ${body.salaryMonth}`);
    if (body?.brokerName) lines.push(`Broker: ${body.brokerName}${body.brokerPhone ? ` (${body.brokerPhone})` : ''}`);
    if (body?.saleId) lines.push(`Tractor Deal: ${body.saleId}`);
    if (body?.mode) lines.push(`Payment Mode: ${body.mode}`);
    if (body?.date) lines.push(`Expense Date: ${body.date}`);
    if (body?.amount !== undefined) lines.push(`Amount: ₹${Number(body.amount).toLocaleString('en-IN')}`);
    if (body?.note) lines.push(`Note: ${body.note}`);
  } else if (path === '/api/parts/bulk/undo') {
    title = 'Confirm Undo Last Bulk Upload';
    if (body?.fileName) lines.push(`Uploaded File: ${body.fileName}`);
    if (body?.targetBranch) lines.push(`Office / Branch: ${body.targetBranch}`);
    lines.push(`Restore Previous Existing Parts: ${Number(body?.updatedCount || 0).toLocaleString('en-IN')}`);
    lines.push(`Remove Newly Inserted Parts: ${Number(body?.insertedCount || 0).toLocaleString('en-IN')}`);
    lines.push('Pehle wala stock bilkul waise hi wapas aa jayega (no change to prior stock).');
    return { title, summaryLines: lines, tone: 'danger' };
  } else if (path === '/api/parts/bulk') {
    title = 'Confirm Bulk Upload Spare Parts (Excel / CSV)';
    const count = Array.isArray(body?.items) ? body.items.length : 0;
    const brMap = { HQ: 'Main HQ (Hazaribagh)', B1: 'Branch 1 (Barkagaon)', B2: 'Branch 2 (Chatra)', MULTI: 'All 3 Offices (Multi-Branch)' };
    if (body?.fileName) lines.push(`File: ${body.fileName}`);
    lines.push(`Target Office: ${brMap[body?.targetBranch] || body?.targetBranch || 'Main HQ (Hazaribagh)'}`);
    lines.push(`Parts to Upload: ${count.toLocaleString('en-IN')}`);
    lines.push(
      `Mode: ${
        body?.mode === 'skip'
          ? 'Add New Only (Skip Existing)'
          : body?.mode === 'add'
          ? 'Add (+) Excel Qty to Existing Branch Stock'
          : 'Set / Replace Selected Branch Stock + Add New'
      }`
    );
  } else if (path.includes('/receive-transit')) {
    title = body?.addToStock === false ? 'Confirm Clear Company In-Transit' : 'Confirm Receive Company In-Transit Stock';
    lines.push(`Branch: ${body?.branch || 'HQ'} · Qty: ${body?.qtyReceived || 0} pcs`);
    lines.push(body?.addToStock === false ? 'Action: Set In-Transit to 0 (Without adding Stock)' : 'Action: Deduct from In-Transit & Add to Stock');
  } else if (path.startsWith('/api/parts')) {
    title = isDelete ? 'Confirm Delete Spare Part' : method === 'PATCH' ? 'Confirm Update Spare Part / Stock' : 'Confirm Add Spare Part';
    if (body?.name) lines.push(`Part: ${body.name}`);
    if (body?.mrp !== undefined) lines.push(`MRP: ₹${Number(body.mrp).toLocaleString('en-IN')}`);
    if (body?.purchaseCost !== undefined) lines.push(`Purchase Cost: ₹${Number(body.purchaseCost).toLocaleString('en-IN')}`);
    if (Number(body?.addStockHQ || 0) > 0 || Number(body?.addStockB1 || 0) > 0 || Number(body?.addStockB2 || 0) > 0) {
      lines.push(`Add Stock -> HQ: +${body?.addStockHQ || 0}, B1: +${body?.addStockB1 || 0}, B2: +${body?.addStockB2 || 0}`);
    } else if (body?.stockHQ !== undefined || body?.stockB1 !== undefined || body?.stockB2 !== undefined) {
      lines.push(`Stock -> HQ: ${body?.stockHQ ?? '—'}, B1: ${body?.stockB1 ?? '—'}, B2: ${body?.stockB2 ?? '—'}`);
    }
    if (body?.phHQ !== undefined || body?.phB1 !== undefined || body?.phB2 !== undefined) {
      lines.push(`PH Counts -> HQ: ${body?.phHQ ?? '—'}, B1: ${body?.phB1 ?? '—'}, B2: ${body?.phB2 ?? '—'}`);
    }
  } else if (path.startsWith('/api/staff-details')) {
    title = isDelete ? (path.includes('/payout/') ? 'Confirm Delete Staff Payout' : 'Confirm Delete Staff Record') : path.includes('/payout') ? 'Confirm Staff Payout' : 'Confirm Save Staff Detail';
    if (body?.name) lines.push(`Staff: ${body.name}${!isDelete ? ` (Salary: ₹${Number(body.baseSalary || 0).toLocaleString('en-IN')})` : ''}`);
    if (Number(body?.monthlyTargetTractors || 0) > 0 || Number(body?.yearlyTargetTractors || 0) > 0) {
      lines.push(`Targets -> Monthly: ${body?.monthlyTargetTractors || 0} Tr (₹${Number(body?.monthlyTargetAmount || 0).toLocaleString('en-IN')}), Yearly: ${body?.yearlyTargetTractors || 0} Tr (₹${Number(body?.yearlyTargetAmount || 0).toLocaleString('en-IN')})`);
    }
    if (body?.type && body?.amount !== undefined) lines.push(`${body.type}: ₹${Number(body.amount).toLocaleString('en-IN')} (${body.mode || ''})`);
  } else if (path.includes('/follow-ups')) {
    title = isDelete
      ? 'Confirm Delete Enquiry Comment'
      : method === 'PATCH'
      ? 'Confirm Update Enquiry Comment'
      : 'Confirm Save Enquiry Comment & Forward';
    if (body?.salesman) lines.push(`Forwarded to Salesman: ${body.salesman}`);
    if (body?.date) lines.push(`Date: ${body.date}`);
    if (body?.comment) lines.push(`Comment: "${body.comment}"`);
  } else if (path === '/api/inquiries' && method === 'POST') {
    title = 'Confirm Send Enquiry to Customer Support';
    if (body?.name) lines.push(`Customer: ${body.name}`);
    if (body?.phone) lines.push(`Mobile: ${body.phone}`);
    if (body?.place) lines.push(`Village/Place: ${body.place}`);
    if (body?.model) lines.push(`Model: ${body.model}`);
  } else if (path.startsWith('/api/inquiries') && isDelete) {
    title = 'Confirm Delete Customer Enquiry';
    lines.push('Selected customer enquiry record permanently delete ho jayegi.');
  } else if (path.startsWith('/api/sales/') && path.endsWith('/gate-pass')) {
    title = 'Confirm Issue Delivery Gate Pass';
    lines.push('Tractor delivery gate pass issue hoga.');
  } else if (path.startsWith('/api/sales/') && path.endsWith('/fix-insurance')) {
    title = 'Confirm Fix Insurance MISP Code';
    lines.push('Insurance MISP code showroom code me update hoga.');
  } else if (path === '/api/sales/reconcile-bank') {
    title = 'Confirm Bank Credit Reconciliation';
    lines.push('F&I and OEM bank payouts reconcile honge.');
  } else if (path.startsWith('/api/sales/') && path.endsWith('/details')) {
    title = 'Confirm Update Customer / Deal Details';
    if (body?.customerProfile?.customer) lines.push(`Customer: ${body.customerProfile.customer}`);
    if (body?.salesman?.name) lines.push(`Salesman: ${body.salesman.name} (Comm: ₹${body.salesman.commissionAmount || 0})`);
    if (body?.brokerDetails?.name) lines.push(`Broker: ${body.brokerDetails.name} (₹${body.brokerDetails.amount || 0})`);
    if (body?.exchangeTractor !== undefined) lines.push(`Exchange Tractor: ${body.exchangeTractor ? 'Enabled' : 'Disabled'}`);
  } else if (path.startsWith('/api/sales')) {
    title = isDelete ? 'Confirm Delete Sale' : method === 'PATCH' ? 'Confirm Update Sale' : 'Confirm New Tractor Sale';
    if (body?.customer) lines.push(`Customer: ${body.customer}`);
    if (body?.model) lines.push(`Model: ${body.model}`);
    if (body?.salePrice !== undefined) lines.push(`Sale Price: ₹${Number(body.salePrice).toLocaleString('en-IN')}`);
    if (body?.text) lines.push(`Comment: "${body.text}"`);
  } else if (path.startsWith('/api/installments')) {
    title = isDelete ? 'Confirm Delete Installment Schedule' : 'Confirm Save Next Installment';
    if (body?.customer) lines.push(`Customer: ${body.customer}`);
    if (body?.nextInstallmentDate) lines.push(`Next Date: ${body.nextInstallmentDate}`);
    if (body?.amountDue !== undefined) lines.push(`Amount Due: ₹${Number(body.amountDue).toLocaleString('en-IN')}`);
  } else if (path.startsWith('/api/auth/users')) {
    title = isDelete
      ? 'Confirm Delete Employee Login Account'
      : path.includes('reset-password')
      ? 'Confirm Reset Staff Password'
      : path.includes('toggle')
      ? 'Confirm Staff Access Change'
      : method === 'PATCH'
      ? 'Confirm Update Employee Account'
      : 'Confirm Create Employee ID & Password';
    if (body?.name) lines.push(`Employee: ${body.name}${body.role ? ` (${body.role})` : ''}`);
    if (body?.email) lines.push(`Login ID: ${body.email}`);
    if (body?.newPassword) lines.push('New password will be saved and encrypted.');
    if (isDelete) lines.push('Is employee ka login ID & password permanently delete ho jayega.');
  } else if (path.startsWith('/api/fuel')) {
    title = isDelete ? 'Confirm Delete Fuel Log' : 'Confirm Save Fuel Entry';
    if (body?.vehicle) lines.push(`Vehicle: ${body.vehicle}`);
    if (body?.amount !== undefined) lines.push(`Cost: ₹${Number(body.amount).toLocaleString('en-IN')}`);
  } else if (path.startsWith('/api/part-returns') && path.endsWith('/approve')) {
    title = 'Confirm Accountant Return Approval';
    lines.push(`Decision: ${body?.decision || 'Approved'} Customer Part Return`);
    lines.push('Approve hone par Good stock wapas add hoga aur Bill Due / Closing Cash update hoga.');
  } else if (path.startsWith('/api/part-returns')) {
    title = isDelete ? 'Confirm Delete Customer Part Return' : 'Confirm Customer Part Return';
    if (body?.customer) lines.push(`Customer: ${body.customer}`);
    if (body?.date) lines.push(`Return Date: ${body.date}`);
    if (body?.billRef) lines.push(`Linked Bill: ${body.billRef}`);
    if (Array.isArray(body?.items)) lines.push(`Items: ${body.items.length} part(s)`);
    if (body?.refundAmount !== undefined) lines.push(`Refund Amount: ₹${Number(body.refundAmount).toLocaleString('en-IN')} (${body?.refundMode || 'Cash'})`);
  } else if (path.startsWith('/api/scrap') || path.startsWith('/api/job-cards')) {
    title = isDelete ? 'Confirm Delete Workshop / Scrap' : 'Confirm Save Workshop / Scrap Changes';
    if (body?.item) lines.push(`Scrap Item: ${body.item}`);
    if (body?.soldAmount) lines.push(`Earning Price: ₹${Number(body.soldAmount).toLocaleString('en-IN')}`);
  } else if (path.startsWith('/api/transfers')) {
    title = isDelete ? 'Confirm Delete Stock Transfer' : path.includes('/receive') ? 'Confirm Verify Stock Arrival' : 'Confirm Dispatch Stock Transfer';
    if (body?.sku) lines.push(`Part SKU: ${body.sku} (Qty: ${body.qtyDispatched || body.qtyReceived || ''})`);
    if (body?.fromBranch && body?.toBranch) lines.push(`Route: ${body.fromBranch} → ${body.toBranch}`);
    if (Array.isArray(body?.items)) {
      const totalRec = body.items.reduce((s, r) => s + Number(r.qtyReceived ?? 0), 0);
      lines.push(`Verified ${body.items.length} Spare Parts (Total Received Qty: ${totalRec} pcs)`);
    } else if (body?.qtyReceived !== undefined && !body?.sku) {
      lines.push(`Received Quantity: ${body.qtyReceived}`);
    }
  } else if (path.startsWith('/api/old-tractors')) {
    title = isDelete ? 'Confirm Delete Old Tractor Record' : method === 'PATCH' ? 'Confirm Update Old Tractor Status' : 'Confirm Old Tractor Purchase';
    if (body?.brand || body?.model) lines.push(`Tractor: ${body.brand || ''} ${body.model || ''}`.trim());
    if (body?.purchasePrice !== undefined) lines.push(`Purchase Price: ₹${Number(body.purchasePrice).toLocaleString('en-IN')}`);
    if (body?.resaleStatus) lines.push(`Status: ${body.resaleStatus}`);
  } else if (path.startsWith('/api/approvals')) {
    title = isDelete ? 'Confirm Delete Approval Item' : 'Confirm Approval Decision';
    if (body?.decision) lines.push(`Decision: ${body.decision}`);
  } else if (path.startsWith('/api/alerts/dismiss')) {
    title = 'Confirm Delete Live Alert';
    if (body?.text) lines.push(body.text);
  } else if (path.startsWith('/api/audit-logs')) {
    title = 'Confirm Delete Audit Log Entry';
    lines.push('Selected audit log entry permanently delete ho jayegi.');
  } else if (path.startsWith('/api/cash/rollover')) {
    title = 'Confirm Cash Balance Rollover';
    lines.push(body?.mode === 'opening_8am' ? 'Sync 8:00 AM Opening Cash Balance across branches' : 'Lock 8:00 PM Closing Cash Balance across branches');
  } else {
    lines.push(`Action: ${method} ${path}`);
  }

  if (lines.length === 0) {
    lines.push(`Proceed with ${method} on ${path}?`);
  }
  return { title, summaryLines: lines, tone: isDelete ? 'danger' : 'primary' };
}

export async function apiFetch(path, { method = 'GET', body, portal, skipConfirm = false } = {}) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const headers = { 'Content-Type': 'application/json' };
  const token = portal ? getToken(portal) : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const url = /^https?:\/\//i.test(path) ? path : `${API_BASE_URL}${path}`;
  const serializedBody = body ? JSON.stringify(body) : undefined;
  const dedupKey = `${upperMethod}:${url}:${serializedBody || ''}`;

  // Layer 1: Block rapid duplicate clicks while in-flight OR within 2.5s after submit
  if (upperMethod !== 'GET') {
    if (inFlightMutations.has(dedupKey)) {
      return inFlightMutations.get(dedupKey);
    }
    const lastTs = recentMutations.get(dedupKey);
    if (lastTs && Date.now() - lastTs < 2500) {
      const dupErr = new Error('Duplicate click prevented — already saved.');
      dupErr.isDuplicateBlocked = true;
      throw dupErr;
    }
  }

  // Layer 2: Global Confirmation Popup ("OK / Cancel" with change details)
  // Always enforces confirmation for every portal mutation even if custom dialog handler isn't attached yet.
  if (!skipConfirm && shouldConfirmMutation(upperMethod, path)) {
    const details = describeMutation(upperMethod, path, body);
    const activeConfirm = typeof globalThis !== 'undefined' ? globalThis[GLOBAL_CONFIRM_KEY] : null;
    const confirmed = activeConfirm
      ? await activeConfirm(details)
      : typeof window !== 'undefined'
      ? window.confirm(`${details.title}\n\n${details.summaryLines.join('\n')}\n\nPress OK to confirm or Cancel to abort.`)
      : true;
    if (!confirmed) {
      const cancelErr = new Error('Action cancelled.');
      cancelErr.isCancelled = true;
      throw cancelErr;
    }
  }

  const exec = (async () => {
    const res = await fetch(url, {
      method: upperMethod,
      headers,
      body: serializedBody,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && portal) {
        setToken(portal, null);
        logoutHandler?.(portal);
      }
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    if (upperMethod !== 'GET') {
      recentMutations.set(dedupKey, Date.now());
      setTimeout(() => recentMutations.delete(dedupKey), 3000);
    }
    return data;
  })();

  if (upperMethod !== 'GET') {
    inFlightMutations.set(dedupKey, exec);
    try {
      return await exec;
    } finally {
      inFlightMutations.delete(dedupKey);
    }
  }

  return exec;
}
