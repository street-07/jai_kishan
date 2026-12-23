import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
import { runEveningClosingUpdate } from './utils/cashScheduler.js';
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
  INITIAL_INSTALLMENT_REMINDERS,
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
    InstallmentReminder.deleteMany({}),
    DismissedAlert.deleteMany({}),
  ]);

  const ownerHash = await bcrypt.hash('owner123', 10);
  const staffHash = await bcrypt.hash('office123', 10);

  await User.insertMany([
    {
      name: 'Rajesh Sharma (Owner)',
      email: 'ujjwalmehta187@gmail.com',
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
      encryptedPassword: 'office123',
      role: 'manager',
      branch: 'ALL',
      phone: '9826000002',
      active: true,
    },
    {
      name: 'Anil Gupta (Accountant)',
      email: 'accountant@tractorops.in',
      passwordHash: staffHash,
      encryptedPassword: 'office123',
      role: 'accountant',
      branch: 'ALL',
      phone: '9826000003',
      active: true,
    },
    {
      name: 'Deepak Patel (Branch 1 Store)',
      email: 'store1@tractorops.in',
      passwordHash: staffHash,
      encryptedPassword: 'office123',
      role: 'storekeeper',
      branch: 'B1',
      phone: '9826000004',
      active: true,
    },
    {
      name: 'Deepa Verma (Branch 2 Store)',
      email: 'store2@tractorops.in',
      passwordHash: staffHash,
      encryptedPassword: 'office123',
      role: 'storekeeper',
      branch: 'B2',
      phone: '9826000006',
      active: true,
    },
    {
      name: 'Raju Sharma (Parts Manager)',
      email: 'parts@tractorops.in',
      passwordHash: staffHash,
      encryptedPassword: 'office123',
      role: 'parts_manager',
      branch: 'ALL',
      phone: '9826000005',
      active: true,
    },
    {
      name: 'Priya Sharma (Customer Support)',
      email: 'support@tractorops.in',
      passwordHash: staffHash,
      encryptedPassword: 'office123',
      role: 'customer_support',
      branch: 'ALL',
      phone: '9826000007',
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
  await InstallmentReminder.insertMany(INITIAL_INSTALLMENT_REMINDERS);
  await runEveningClosingUpdate('Initial Seed Sync');

  console.log('[Seed] Done! Seeded MongoDB database "tractorops" with:');
  console.log('  Admin Login  -> ujjwalmehta187@gmail.com / owner123');
  console.log('  Office Login -> manager@tractorops.in / office123');
  console.log('                  accountant@tractorops.in / office123');
  console.log('                  store1@tractorops.in / office123');
  console.log('                  store2@tractorops.in / office123');
  console.log('                  parts@tractorops.in / office123');
  console.log('                  support@tractorops.in / office123');
  process.exit(0);
}

seed().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
