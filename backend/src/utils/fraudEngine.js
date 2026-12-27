export const SHOWROOM_MISP_CODE = process.env.SHOWROOM_MISP_CODE || 'MISP-SHW-9081';

export function formatINR(amount) {
  return '₹' + Math.round(Number(amount || 0)).toLocaleString('en-IN');
}

const IST_OFFSET_MS = 330 * 60 * 1000; // Asia/Kolkata (UTC+05:30)

export function getISTParts(baseDate = new Date()) {
  const ist = new Date(baseDate.getTime() + IST_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  const year = ist.getUTCFullYear();
  const month = pad(ist.getUTCMonth() + 1);
  const day = pad(ist.getUTCDate());
  const hour24 = ist.getUTCHours();
  const minuteNum = ist.getUTCMinutes();
  const minute = pad(minuteNum);
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = pad(hour24 % 12 || 12);
  return {
    dateStr: `${year}-${month}-${day}`,
    hour24,
    minuteNum,
    time12: `${hour12}:${minute} ${ampm}`,
  };
}

export function todayISTDate(baseDate = new Date()) {
  return getISTParts(baseDate).dateStr;
}

export function nowTimestamp(baseDate = new Date()) {
  const { dateStr, time12 } = getISTParts(baseDate);
  return `${dateStr} ${time12}`;
}

export function isInsuranceValid(code) {
  return String(code || '').trim().toUpperCase() === SHOWROOM_MISP_CODE;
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

export function checkExpenseFraud({ amount, hasPhoto, photoHash, existingExpenses, category, mode }) {
  const flags = [];
  const amt = Number(amount || 0);
  const isStaffPayoutCat = ['Staff Salary', 'Sales Commission', 'Brokerage'].includes(String(category || '').trim());
  const isCashMode = !mode || mode === 'Cash';

  if (!isStaffPayoutCat && !hasPhoto) flags.push('No Bill Photo');
  if (!isStaffPayoutCat && isCashMode && amt >= 500 && amt % 500 === 0) {
    flags.push(`Round Figure (${formatINR(amt)})`);
  }
  if (!isStaffPayoutCat && isCashMode && amt > 2000) flags.push('Over ₹2,000 Cash Limit');
  if (String(category || '').toLowerCase().includes('advance')) flags.push('Cash Advance to Manager (Needs OTP)');
  if (photoHash && existingExpenses.some((e) => e.photoHash && e.photoHash === photoHash)) {
    flags.push('Duplicate Receipt Photo!');
  }

  // Every expense added by anyone starts Pending until approved by Accountant
  return { flags, status: 'Pending' };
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
