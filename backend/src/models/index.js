import mongoose from 'mongoose';
import { encryptFieldsPlugin } from '../utils/cryptoVault.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['owner', 'manager', 'accountant', 'storekeeper', 'parts_manager', 'customer_support', 'mechanic'],
      required: true,
    },
    branch: {
      type: String,
      enum: ['ALL', 'HQ', 'B1', 'B2'],
      default: 'HQ',
    },
    active: { type: Boolean, default: true },
    phone: { type: String, default: '' },
    encryptedPassword: { type: String, default: '' },
  },
  { timestamps: true }
);

const branchSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  name: String,
  short: String,
  imprestLimit: Number,
  openingCash: Number,
  closingCash: { type: Number, default: 0 },
  lastOpeningSyncAt: { type: String, default: '' },
  lastClosingSyncAt: { type: String, default: '' },
  transferAddedTotal: { type: Number, default: 0 },
  partsPaidDeducted: { type: Number, default: 0 },
});

const brokerSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  name: String,
  phone: String,
  place: { type: String, default: '' },
  pan: String,
  bankLast4: String,
  kycApproved: Boolean,
  verifiedDeals: { type: Number, default: 0 },
});

const salePaymentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    date: { type: String, required: true },
    amount: { type: Number, required: true },
    mode: {
      type: String,
      enum: ['Cash', 'UPI', 'NEFT', 'RTGS', 'Cheque', 'Finance Disbursal', 'Exchange Adjustment'],
      required: true,
    },
    referenceNo: { type: String, default: '' },
    receivedBy: { type: String, default: '' },
    note: { type: String, default: '' },
    approvalStatus: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Approved' },
    approvedBy: { type: String, default: '' },
    approvedAt: { type: String, default: '' },
  },
  { _id: false }
);

const saleCommentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    by: { type: String, default: '' },
    role: { type: String, default: '' },
    ts: { type: String, required: true },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    // Customer full profile
    customer: String,
    phone: String,
    customerAltPhone: { type: String, default: '' },
    customerFatherName: { type: String, default: '' },
    customerVillage: { type: String, default: '' },
    customerAddress: { type: String, default: '' },
    customerAadhaarLast4: { type: String, default: '' },
    customerPan: { type: String, default: '' },
    vehicleNo: { type: String, default: '' }, // Optional Vehicle Reg No.
    managerComment: { type: String, default: '' },
    managerCommentBy: { type: String, default: '' },
    managerCommentAt: { type: String, default: '' },
    comments: { type: [saleCommentSchema], default: [] },
    // Vehicle details
    model: String,
    chassisNo: String,
    engineNo: String,
    hourMeter: { type: Number, default: 3 },
    accessories: String,
    salePrice: Number,
    purchaseCost: Number,
    downPayment: Number,
    downPaymentMode: String,
    // Salesman details & commission
    salesman: {
      name: { type: String, default: '' },
      empCode: { type: String, default: '' },
      phone: { type: String, default: '' },
      commissionAmount: { type: Number, default: 0 },
      commissionStatus: { type: String, default: 'Pending' },
      commissionPaidDate: { type: String, default: '' },
    },
    // Financer & OEM
    financer: String,
    loanAmount: Number,
    expectedFinancePayoutPct: Number,
    financePayoutReceived: { type: Number, default: 0 },
    oemSchemeExpected: Number,
    oemSchemeReceived: { type: Number, default: 0 },
    // Insurance
    insurer: String,
    insurancePremium: Number,
    insuranceCode: String,
    insuranceVerified: Boolean,
    // Broker details (complete info + KYC linkage)
    brokerId: String,
    brokerClaimAmount: { type: Number, default: 0 },
    brokerCustomerConfirmed: Boolean,
    brokerPayoutStatus: String,
    brokerDetails: {
      name: { type: String, default: '' },
      phone: { type: String, default: '' },
      place: { type: String, default: '' },
      amount: { type: Number, default: 0 },
      pan: { type: String, default: '' },
      bankLast4: { type: String, default: '' },
      paymentMode: { type: String, default: 'Bank NEFT' },
      notes: { type: String, default: '' },
    },
    // Customer installment payments
    payments: { type: [salePaymentSchema], default: [] },
    // Delivery & Gate Pass
    gatePassIssued: { type: Boolean, default: false },
    // Structured Exchange Tractor details
    exchangeTractor: { type: Boolean, default: false },
    exchangeNote: String,
    exchangeDetails: {
      oldBrand: { type: String, default: '' },
      oldModel: { type: String, default: '' },
      oldYear: { type: String, default: '' },
      oldRegNo: { type: String, default: '' },
      oldChassisNo: { type: String, default: '' },
      oldEngineNo: { type: String, default: '' },
      oldCondition: { type: String, default: 'Good' },
      valuationAmount: { type: Number, default: 0 },
      resaleStatus: { type: String, default: 'In Stock' },
      resalePrice: { type: Number, default: 0 },
      buyerName: { type: String, default: '' },
      notes: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

const partSchema = new mongoose.Schema({
  sku: { type: String, unique: true, required: true },
  hsnCode: { type: String, default: '' },
  name: String,
  productCategory: { type: String, default: '' },
  category: String,
  jdType: { type: String, default: '' },
  consumable: { type: String, default: '' },
  branchCode: { type: String, default: '' },
  purchaseCost: Number,
  minSellingPrice: Number,
  mrp: Number,
  fastMoving: Boolean,
  highValue: Boolean,
  stock: { HQ: { type: Number, default: 0 }, B1: { type: Number, default: 0 }, B2: { type: Number, default: 0 } },
  ph: { HQ: { type: Number, default: 0 }, B1: { type: Number, default: 0 }, B2: { type: Number, default: 0 } },
  inTransit: { HQ: { type: Number, default: 0 }, B1: { type: Number, default: 0 }, B2: { type: Number, default: 0 } },
  branchDms: {
    HQ: {
      branchName: { type: String, default: '' },
      branchSapCode: { type: String, default: '' },
      branchCode: { type: String, default: '' },
      totalAmountNdp: { type: Number, default: 0 },
      totalAmountMrp: { type: Number, default: 0 },
    },
    B1: {
      branchName: { type: String, default: '' },
      branchSapCode: { type: String, default: '' },
      branchCode: { type: String, default: '' },
      totalAmountNdp: { type: Number, default: 0 },
      totalAmountMrp: { type: Number, default: 0 },
    },
    B2: {
      branchName: { type: String, default: '' },
      branchSapCode: { type: String, default: '' },
      branchCode: { type: String, default: '' },
      totalAmountNdp: { type: Number, default: 0 },
      totalAmountMrp: { type: Number, default: 0 },
    },
  },
  location: { type: String, default: '' },
  supplier: { type: String, default: '' },
  partNotes: { type: String, default: '' },
});

const transferSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    batchId: { type: String, default: '' },
    date: String,
    fromBranch: String,
    toBranch: String,
    sku: String,
    partName: String,
    qtyDispatched: Number,
    qtyReceived: { type: Number, default: null },
    unitPrice: { type: Number, default: 0 },
    totalTransferPrice: { type: Number, default: 0 },
    items: {
      type: [
        {
          sku: { type: String, required: true },
          hsnCode: { type: String, default: '' },
          partName: { type: String, default: '' },
          qtyDispatched: { type: Number, required: true },
          qtyReceived: { type: Number, default: null },
          unitPrice: { type: Number, default: 0 },
          totalTransferPrice: { type: Number, default: 0 },
        },
      ],
      default: [],
    },
    status: String,
    requestedBy: String,
    photoAttached: Boolean,
    note: String,
  },
  { timestamps: true }
);

const billBookSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  branch: String,
  prefix: String,
  start: Number,
  end: Number,
});

const manualBillSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    bookId: String,
    serialNo: Number,
    branch: String,
    date: String,
    customer: String,
    customerPlace: { type: String, default: '' },
    vehicleNo: { type: String, default: '' },
    sku: String,
    qty: Number,
    items: {
      type: [
        {
          sku: { type: String, required: true },
          hsnCode: { type: String, default: '' },
          partName: { type: String, default: '' },
          qty: { type: Number, required: true },
          unitRate: { type: Number, default: 0 },
          lineTotal: { type: Number, default: 0 },
          minSellingPrice: { type: Number, default: 0 },
        },
      ],
      default: [],
    },
    totalAmount: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    billedAmount: Number,
    paidAmount: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['Paid', 'Half Paid', 'Unpaid'], default: 'Paid' },
    minExpected: Number,
    paymentMode: String,
    photoHash: String,
    syncStatus: String,
    approvalStatus: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    approvedBy: { type: String, default: '' },
    approvedAt: { type: String, default: '' },
    stockDeducted: { type: Boolean, default: false },
    dueCollections: {
      type: [
        {
          id: { type: String, required: true },
          date: { type: String, required: true },
          amount: { type: Number, required: true },
          paymentMode: { type: String, default: 'UPI' },
          collectedBy: { type: String, default: '' },
          approvalStatus: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
          approvedBy: { type: String, default: '' },
          approvedAt: { type: String, default: '' },
        },
      ],
      default: [],
    },
    flags: [String],
  },
  { timestamps: true }
);

const expenseSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    category: String,
    amount: Number,
    requestedBy: String,
    mode: { type: String, default: 'Cash' },
    staffId: { type: String, default: '' },
    staffName: { type: String, default: '' },
    staffRole: { type: String, default: '' },
    staffEmail: { type: String, default: '' },
    staffPhone: { type: String, default: '' },
    salaryMonth: { type: String, default: '' },
    brokerId: { type: String, default: '' },
    brokerName: { type: String, default: '' },
    brokerPhone: { type: String, default: '' },
    brokerPlace: { type: String, default: '' },
    saleId: { type: String, default: '' },
    hasPhoto: Boolean,
    photoHash: String,
    status: { type: String, default: 'Pending' },
    approvedBy: { type: String, default: '' },
    approvedAt: { type: String, default: '' },
    flags: [String],
    note: String,
  },
  { timestamps: true }
);

const jobCardSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    tractorReg: String,
    customer: String,
    mechanic: String,
    sku: String,
    partName: String,
    highValue: Boolean,
    oldPartStatus: String,
    oldPartPhoto: Boolean,
    customerTakeBackSign: Boolean,
    status: String,
    estimatedBill: Number,
  },
  { timestamps: true }
);

const scrapItemSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    item: String,
    mistryName: { type: String, default: '' },
    customerName: { type: String, default: '' },
    qty: Number,
    weightKg: Number,
    estValue: Number, // Available Price
    status: String,   // Available | In Locked Cage | Sold
    soldAmount: { type: Number, default: 0 }, // Earning Price
    paymentMode: String,
    buyerName: { type: String, default: '' },
    buyerPhone: { type: String, default: '' },
    buyerPlace: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

const oldTractorPurchaseSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    sellerName: { type: String, required: true },
    sellerPhone: { type: String, default: '' },
    sellerVillage: { type: String, default: '' },
    brand: { type: String, required: true },
    model: { type: String, required: true },
    year: { type: String, default: '' },
    regNo: { type: String, default: '' },
    chassisNo: { type: String, default: '' },
    engineNo: { type: String, default: '' },
    condition: { type: String, default: 'Good' },
    purchasePrice: { type: Number, required: true },
    resaleStatus: { type: String, enum: ['In Stock', 'Under Repair', 'Sold'], default: 'In Stock' },
    resalePrice: { type: Number, default: 0 },
    buyerName: { type: String, default: '' },
    buyerPhone: { type: String, default: '' },
    notes: { type: String, default: '' },
    recordedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

const fuelLogSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    vehicle: String,
    driver: String,
    type: String,
    prevReading: Number,
    currReading: Number,
    litres: Number,
    amount: Number,
    baseline: Number,
    efficiency: Number,
    photoHash: String,
    sundayOrNight: Boolean,
    flags: [String],
  },
  { timestamps: true }
);

const approvalSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    type: String,
    branch: String,
    requestedBy: String,
    amount: Number,
    detail: String,
    status: String,
    refId: String,
    date: String,
  },
  { timestamps: true }
);

const auditLogSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    ts: String,
    role: String,
    branch: String,
    module: String,
    action: String,
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
  },
  { timestamps: true }
);

const checklistItemSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  phase: String,
  title: String,
  done: { type: Boolean, default: false },
});

const inquirySchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    place: { type: String, required: true },
    model: { type: String, default: 'John Deere 5050D' },
    message: { type: String, default: '' },
    source: { type: String, default: 'website' },
    sentBy: { type: String, default: '' },
    forwardedToSalesman: { type: String, default: '' },
    followUpDate: { type: String, default: '' },
    followUps: {
      type: [
        {
          id: String,
          date: String,
          salesman: String,
          comment: String,
          author: String,
          ts: String,
        },
      ],
      default: [],
    },
    ts: String,
    readBy: { type: [String], default: [] },
  },
  { timestamps: true }
);

const dailyCashSnapshotSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    openingCash: Number,
    closingCash: { type: Number, default: 0 },
    cashIn: { type: Number, default: 0 },
    cashOut: { type: Number, default: 0 },
    openingUpdatedAt: { type: String, default: '' },
    closingUpdatedAt: { type: String, default: '' },
    status: { type: String, default: 'Open' },
  },
  { timestamps: true }
);

const otpResetSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    otpHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    verified: { type: Boolean, default: false },
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const installmentReminderSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    saleId: { type: String, default: '' },
    customer: { type: String, required: true },
    phone: { type: String, default: '' },
    tractorModel: { type: String, required: true },
    vehicleNo: { type: String, default: '' },
    branch: { type: String, default: 'HQ' },
    nextInstallmentDate: { type: String, required: true }, // YYYY-MM-DD
    amountDue: { type: Number, default: 0 },
    message: { type: String, required: true },
    status: { type: String, enum: ['Scheduled', 'Cleared'], default: 'Scheduled' },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

const dismissedAlertSchema = new mongoose.Schema(
  {
    alertKey: { type: String, unique: true, required: true },
    dismissedBy: { type: String, default: '' },
    dismissedAt: { type: String, default: '' },
  },
  { timestamps: true }
);

const staffPayoutSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    expenseId: { type: String, default: '' },
    date: { type: String, required: true },
    type: { type: String, enum: ['Salary', 'Commission', 'Bonus', 'Advance', 'Brokerage'], default: 'Salary' },
    amount: { type: Number, required: true },
    mode: { type: String, default: 'Bank NEFT' },
    salaryMonth: { type: String, default: '' },
    brokerName: { type: String, default: '' },
    brokerPhone: { type: String, default: '' },
    brokerPlace: { type: String, default: '' },
    saleId: { type: String, default: '' },
    note: { type: String, default: '' },
    recordedBy: { type: String, default: '' },
  },
  { _id: false }
);

const staffProfileSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    empCode: { type: String, default: '' },
    name: { type: String, required: true, trim: true },
    role: { type: String, default: 'Salesman' },
    branch: { type: String, default: 'HQ' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    joiningDate: { type: String, default: '' },
    baseSalary: { type: Number, default: 0 },
    commissionRateNote: { type: String, default: '' },
    targetYear: { type: String, default: () => String(new Date().getFullYear()) },
    yearlyTargetTractors: { type: Number, default: 0 },
    yearlyTargetAmount: { type: Number, default: 0 },
    monthlyTargetTractors: { type: Number, default: 0 },
    monthlyTargetAmount: { type: Number, default: 0 },
    notes: { type: String, default: '' },
    hidden: { type: Boolean, default: false },
    payouts: { type: [staffPayoutSchema], default: [] },
  },
  { timestamps: true }
);

const partUploadBatchSchema = new mongoose.Schema(
  {
    batchId: { type: String, unique: true, required: true },
    fileName: { type: String, default: '' },
    uploadedBy: { type: String, default: '' },
    uploadedByRole: { type: String, default: '' },
    targetBranch: { type: String, default: 'MULTI' },
    mode: { type: String, default: 'upsert' },
    ts: { type: String, default: '' },
    insertedCount: { type: Number, default: 0 },
    updatedCount: { type: Number, default: 0 },
    snapshotGzip: { type: Buffer, required: true },
    undone: { type: Boolean, default: false },
    undoneBy: { type: String, default: '' },
    undoneAt: { type: String, default: '' },
  },
  { timestamps: true }
);

const partReturnSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, required: true },
    date: String,
    branch: String,
    billId: { type: String, default: '' },
    billRef: { type: String, default: '' },
    customer: { type: String, required: true },
    phone: { type: String, default: '' },
    items: {
      type: [
        {
          sku: { type: String, required: true },
          partName: { type: String, default: '' },
          qty: { type: Number, required: true },
          unitRate: { type: Number, default: 0 },
          lineTotal: { type: Number, default: 0 },
          condition: { type: String, enum: ['Good', 'Damaged'], default: 'Good' },
        },
      ],
      default: [],
    },
    totalQty: { type: Number, default: 0 },
    refundAmount: { type: Number, default: 0 },
    dueAdjusted: { type: Number, default: 0 },
    cashRefunded: { type: Number, default: 0 },
    cashDrawerImpact: { type: Number, default: 0 },
    refundMode: { type: String, default: 'Cash' },
    reason: { type: String, default: '' },
    requestedBy: { type: String, default: '' },
    approvalStatus: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    approvedBy: { type: String, default: '' },
    approvedAt: { type: String, default: '' },
    stockApplied: { type: Boolean, default: false },
    billAdjusted: { type: Boolean, default: false },
    scrapIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

// AES-256-GCM field-level encryption at rest in MongoDB for sensitive PII & contact/KYC fields
userSchema.plugin(encryptFieldsPlugin, ['phone', 'encryptedPassword']);
staffProfileSchema.plugin(encryptFieldsPlugin, ['phone']);
brokerSchema.plugin(encryptFieldsPlugin, ['phone', 'pan', 'bankLast4']);
saleSchema.plugin(encryptFieldsPlugin, [
  'phone',
  'customerAltPhone',
  'customerAddress',
  'customerAadhaarLast4',
  'customerPan',
  'salesman.phone',
  'brokerDetails.phone',
  'brokerDetails.pan',
  'brokerDetails.bankLast4',
]);
scrapItemSchema.plugin(encryptFieldsPlugin, ['buyerPhone']);
oldTractorPurchaseSchema.plugin(encryptFieldsPlugin, ['sellerPhone', 'buyerPhone']);
inquirySchema.plugin(encryptFieldsPlugin, ['phone']);
installmentReminderSchema.plugin(encryptFieldsPlugin, ['phone']);
partReturnSchema.plugin(encryptFieldsPlugin, ['phone']);
expenseSchema.plugin(encryptFieldsPlugin, ['staffPhone', 'brokerPhone']);

export const User = mongoose.model('User', userSchema);
export const Branch = mongoose.model('Branch', branchSchema);
export const Broker = mongoose.model('Broker', brokerSchema);
export const Sale = mongoose.model('Sale', saleSchema);
export const Part = mongoose.model('Part', partSchema);
export const Transfer = mongoose.model('Transfer', transferSchema);
export const BillBook = mongoose.model('BillBook', billBookSchema);
export const ManualBill = mongoose.model('ManualBill', manualBillSchema);
export const Expense = mongoose.model('Expense', expenseSchema);
export const JobCard = mongoose.model('JobCard', jobCardSchema);
export const ScrapItem = mongoose.model('ScrapItem', scrapItemSchema);
export const FuelLog = mongoose.model('FuelLog', fuelLogSchema);
export const Approval = mongoose.model('Approval', approvalSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export const ChecklistItem = mongoose.model('ChecklistItem', checklistItemSchema);
export const OldTractorPurchase = mongoose.model('OldTractorPurchase', oldTractorPurchaseSchema);
export const Inquiry = mongoose.model('Inquiry', inquirySchema);
export const DailyCashSnapshot = mongoose.model('DailyCashSnapshot', dailyCashSnapshotSchema);
export const OtpReset = mongoose.model('OtpReset', otpResetSchema);
export const InstallmentReminder = mongoose.model('InstallmentReminder', installmentReminderSchema);
export const DismissedAlert = mongoose.model('DismissedAlert', dismissedAlertSchema);
export const StaffProfile = mongoose.model('StaffProfile', staffProfileSchema);
export const PartUploadBatch = mongoose.model('PartUploadBatch', partUploadBatchSchema);
export const PartReturn = mongoose.model('PartReturn', partReturnSchema);
