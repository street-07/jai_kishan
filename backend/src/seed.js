import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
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
  User,
} from './models/index.js';
import {
  BRANCHES,
  INITIAL_APPROVALS,
  INITIAL_AUDIT_LOG,
  INITIAL_BILL_BOOKS,
  INITIAL_BROKERS,
  INITIAL_CHECKLIST,
  INITIAL_EXPENSES,
  INITIAL_FUEL_LOGS,
  INITIAL_INQUIRIES,
  INITIAL_JOB_CARDS,
  INITIAL_MANUAL_BILLS,
  INITIAL_OLD_TRACTORS,
  INITIAL_PARTS,
  INITIAL_SALES,
  INITIAL_SCRAP_VAULT,
  INITIAL_TRANSFERS,
} from './seedData.js';

async function seed() {
  await connectDB();
  console.log('[Seed] Clearing existing collections...');
  await Promise.all([
    User.deleteMany({}),
    Branch.deleteMany({}),
    Broker.deleteMany({}),
    Sale.deleteMany({}),
    Part.deleteMany({}),
    Transfer.deleteMany({}),
    BillBook.deleteMany({}),
    ManualBill.deleteMany({}),
    Expense.deleteMany({}),
    JobCard.deleteMany({}),
    ScrapItem.deleteMany({}),
    FuelLog.deleteMany({}),
    Approval.deleteMany({}),
    AuditLog.deleteMany({}),
    ChecklistItem.deleteMany({}),
    OldTractorPurchase.deleteMany({}),
    Inquiry.deleteMany({}),
    DailyCashSnapshot.deleteMany({}),
  ]);

  const ownerHash = await bcrypt.hash('owner123', 10);
  const staffHash = await bcrypt.hash('office123', 10);

  await User.insertMany([
    {
      name: 'Rajesh Sharma (Owner)',
      email: 'owner@tractorops.in',
      passwordHash: ownerHash,
      role: 'owner',
      branch: 'ALL',
      phone: '9826000001',
      active: true,
    },
    {
      name: 'Vikram Tiwari (Manager)',
      email: 'manager@tractorops.in',
      passwordHash: staffHash,
      role: 'manager',
      branch: 'ALL',
      phone: '9826000002',
      active: true,
    },
    {
      name: 'Anil Gupta (Accountant)',
      email: 'accountant@tractorops.in',
      passwordHash: staffHash,
      role: 'accountant',
      branch: 'ALL',
      phone: '9826000003',
      active: true,
    },
    {
      name: 'Deepak Patel (Branch 1 Store)',
      email: 'store1@tractorops.in',
      passwordHash: staffHash,
      role: 'storekeeper',
      branch: 'B1',
      phone: '9826000004',
      active: true,
    },
    {
      name: 'Raju Mistry (Workshop)',
      email: 'mechanic@tractorops.in',
      passwordHash: staffHash,
      role: 'mechanic',
      branch: 'HQ',
      phone: '9826000005',
      active: true,
    },
  ]);

  await Branch.insertMany(BRANCHES);
  await Broker.insertMany(INITIAL_BROKERS);
  await Sale.insertMany(INITIAL_SALES);
  await Part.insertMany(INITIAL_PARTS);
  await Transfer.insertMany(INITIAL_TRANSFERS);
  await BillBook.insertMany(INITIAL_BILL_BOOKS);
  await ManualBill.insertMany(INITIAL_MANUAL_BILLS);
  await Expense.insertMany(INITIAL_EXPENSES);
  await JobCard.insertMany(INITIAL_JOB_CARDS);
  await ScrapItem.insertMany(INITIAL_SCRAP_VAULT);
  await FuelLog.insertMany(INITIAL_FUEL_LOGS);
  await Approval.insertMany(INITIAL_APPROVALS);
  await AuditLog.insertMany(INITIAL_AUDIT_LOG);
  await ChecklistItem.insertMany(INITIAL_CHECKLIST);
  await OldTractorPurchase.insertMany(INITIAL_OLD_TRACTORS);
  await Inquiry.insertMany(INITIAL_INQUIRIES);

  console.log('[Seed] Done! Seeded MongoDB database "tractorops" with:');
  console.log('  Owner Login  -> owner@tractorops.in / owner123');
  console.log('  Office Login -> manager@tractorops.in / office123');
  console.log('                  accountant@tractorops.in / office123');
  console.log('                  store1@tractorops.in / office123');
  console.log('                  mechanic@tractorops.in / office123');
  process.exit(0);
}

seed().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
