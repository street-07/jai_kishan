import { SHOWROOM_MISP_CODE } from '../data/constants';

export function formatINR(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '₹0';
  const rounded = Math.round(num * 100) / 100;
  return '₹' + rounded.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function nowTimestamp() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const h24 = ist.getUTCHours();
  const h12 = pad(h24 % 12 || 12);
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())} ${h12}:${pad(ist.getUTCMinutes())} ${ampm}`;
}

// Computes SHA-256 hash of an uploaded file/image in browser for duplicate bill detection
export async function computeFileHash(file) {
  if (!file) return '';
  try {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return 'sha256_' + hashArray.slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `file_${file.name}_${file.size}`;
  }
}

export function checkExpenseFraud({ amount, hasPhoto, photoHash, existingExpenses, category }) {
  const flags = [];
  const amt = Number(amount || 0);

  if (!hasPhoto) flags.push('No Bill Photo');
  if (amt >= 500 && amt % 500 === 0) flags.push(`Round Figure (${formatINR(amt)})`);
  if (amt > 2000) flags.push('Over ₹2,000 Cash Limit');
  if (category.toLowerCase().includes('advance')) flags.push('Cash Advance to Manager (Needs OTP)');
  if (photoHash && existingExpenses.some((e) => e.photoHash && e.photoHash === photoHash)) {
    flags.push('Duplicate Receipt Photo!');
  }

  let status = 'Approved';
  if (flags.some((f) => f.includes('Duplicate') || f.includes('No Bill Photo'))) {
    status = 'Flagged';
  } else if (amt > 2000 || category.toLowerCase().includes('advance')) {
    status = 'Pending Owner';
  }
  return { flags, status };
}

export function checkManualBillFraud({ bookId, serialNo, billedAmount, minExpected, paymentMode, photoHash, existingBills }) {
  const flags = [];
  const ser = Number(serialNo);
  const amt = Number(billedAmount || 0);

  if (paymentMode === 'Free/Goodwill') {
    flags.push('Unauthorized Free Part (Owner Approval Missing)');
  } else if (amt < minExpected) {
    flags.push(`Below Min Price (${formatINR(amt)} vs ${formatINR(minExpected)})`);
  }

  const sameBookBills = existingBills.filter((b) => b.bookId === bookId).map((b) => b.serialNo);
  if (sameBookBills.includes(ser)) {
    flags.push(`Duplicate Serial #${ser}`);
  } else if (sameBookBills.length > 0) {
    const maxExisting = Math.max(...sameBookBills);
    if (ser > maxExisting + 1) {
      const skipped = [];
      for (let s = maxExisting + 1; s < ser; s++) skipped.push(`#${s}`);
      flags.push(`Skipped Serial ${skipped.slice(0, 3).join(', ')}`);
    }
  }

  if (photoHash && existingBills.some((b) => b.photoHash && b.photoHash === photoHash)) {
    flags.push('Duplicate Bill Photo!');
  }

  return flags;
}

export function checkFuelFraud({ currReading, prevReading, litres, baseline, sundayOrNight, type }) {
  const flags = [];
  const delta = Math.max(0, Number(currReading) - Number(prevReading));
  const l = Number(litres || 0);
  const efficiency = l > 0 ? Number((delta / l).toFixed(2)) : null;

  if (type === 'km' && efficiency !== null && efficiency < baseline * 0.72) {
    flags.push(`Severe Mileage Drop (${efficiency} vs ${baseline} km/l)`);
  }
  if (type === 'hr' && delta > 10) {
    flags.push(`High Hour-Meter Jump (+${delta} hrs — Possible Private Rental!)`);
  }
  if (sundayOrNight) {
    flags.push('Sunday / After-Hours Fill');
  }
  return { efficiency, flags };
}

export function validateBroker(broker, allBrokers) {
  const issues = [];
  if (!broker) return issues;
  if (!broker.pan) issues.push('Missing PAN (TDS 194H Required)');
  if (!broker.kycApproved) issues.push('Broker KYC Not Approved');

  const duplicatePhone = allBrokers.some((b) => b.id !== broker.id && b.phone === broker.phone && broker.phone);
  const duplicateBank = allBrokers.some((b) => b.id !== broker.id && b.bankLast4 === broker.bankLast4 && broker.bankLast4);
  if (duplicatePhone || duplicateBank) {
    issues.push('Duplicate Phone/Bank A/C (Possible Ghost Broker!)');
  }
  return issues;
}

export function isInsuranceValid(insuranceCode) {
  return String(insuranceCode || '').trim().toUpperCase() === SHOWROOM_MISP_CODE;
}
