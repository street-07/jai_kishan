import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Banknote,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileWarning,
  Fuel,
  Lock,
  Package,
  Phone,
  Recycle,
  Repeat,
  RotateCcw,
  Search,
  Sparkles,
  Tractor,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card } from './UI';
import { PaginationBar, usePagination } from './Pagination';
import { AccountantEnquiryForm } from './AccountantEnquiryForm';
import { formatINR } from '../utils/fraudEngine';

const ROLE_THEMES = {
  manager: {
    banner: 'from-emerald-950 via-teal-900 to-slate-900 border-emerald-500/30',
    pill: 'bg-emerald-400/20 text-emerald-200 border-emerald-400/30',
    title: 'Showroom Operations & Sales Command',
  },
  accountant: {
    banner: 'from-indigo-950 via-sky-900 to-slate-900 border-sky-500/30',
    pill: 'bg-sky-400/20 text-sky-200 border-sky-400/30',
    title: 'Accounts, Billing & Bank Reconciliation Desk',
  },
  storekeeper: {
    banner: 'from-violet-950 via-slate-900 to-teal-950 border-violet-500/30',
    pill: 'bg-violet-400/20 text-violet-200 border-violet-400/30',
    title: 'Branch Warehouse, Stock & Counter Billing',
  },
  parts_manager: {
    banner: 'from-amber-950 via-emerald-950 to-slate-900 border-amber-500/30',
    pill: 'bg-amber-400/20 text-amber-200 border-amber-400/30',
    title: 'Spare Parts Master Entry, Stock & Billing Hub',
  },
  customer_support: {
    banner: 'from-teal-950 via-emerald-950 to-slate-900 border-teal-500/30',
    pill: 'bg-teal-400/20 text-teal-200 border-teal-400/30',
    title: 'Customer Support Desk — Enquiry Alerts & Installment Expiry',
  },
};

function StatTile({ label, value, sub, icon: Icon, accent = 'emerald', onClick }) {
  const styles = {
    emerald: { border: 'border-emerald-200/90 hover:border-emerald-400', bg: 'from-white to-emerald-50/70', iconBg: 'bg-emerald-600 text-white', val: 'text-emerald-900' },
    sky: { border: 'border-sky-200/90 hover:border-sky-400', bg: 'from-white to-sky-50/70', iconBg: 'bg-sky-600 text-white', val: 'text-sky-900' },
    amber: { border: 'border-amber-200/90 hover:border-amber-400', bg: 'from-white to-amber-50/70', iconBg: 'bg-amber-500 text-white', val: 'text-amber-800' },
    violet: { border: 'border-violet-200/90 hover:border-violet-400', bg: 'from-white to-violet-50/70', iconBg: 'bg-violet-600 text-white', val: 'text-violet-900' },
    rose: { border: 'border-rose-200/90 hover:border-rose-400', bg: 'from-white to-rose-50/70', iconBg: 'bg-rose-600 text-white', val: 'text-rose-800' },
  };
  const st = styles[accent] || styles.emerald;

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border bg-gradient-to-br ${st.bg} ${st.border} p-4 shadow-sm transition hover:shadow-md ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</div>
          <div className={`mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums ${st.val}`}>{value}</div>
          {sub && <div className="mt-1 text-[11px] font-medium text-slate-500">{sub}</div>}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${st.iconBg}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export function OfficeRoleHome({
  user,
  data,
  branchScope,
  allNav,
  onNavigateTab,
  onOpenCustomer,
  onOpenOldTractors,
  onMarkReadInquiry,
  onSendEnquiry,
}) {
  const role = user?.role || 'manager';
  const theme = ROLE_THEMES[role] || ROLE_THEMES.manager;
  const [quickPartQuery, setQuickPartQuery] = useState('');

  const sales = data.sales || [];
  const parts = data.parts || [];
  const transfers = data.transfers || [];
  const bills = data.manualBills || [];
  const expenses = data.expenses || [];
  const jobCards = data.jobCards || [];
  const scrapVault = data.scrapVault || [];
  const oldTractors = data.oldTractors || [];
  const inquiries = data.inquiries || [];
  const branches = data.branches || [];

  // Shared derived numbers
  const pendingTransfers = transfers.filter(
    (tr) => tr.status === 'In-Transit' && (branchScope === 'ALL' || tr.toBranch === branchScope)
  );
  const openJobs = jobCards.filter((jc) => jc.status === 'Open');

  // Manager metrics
  const totalSalesVolume = sales.reduce((s, x) => s + Number(x.salePrice || 0), 0);
  const totalCustomerDue = sales.reduce((s, x) => {
    const exVal = x.exchangeTractor ? Number(x.exchangeDetails?.valuationAmount || 0) : 0;
    const net = Math.max(0, Number(x.salePrice || 0) - exVal);
    const paid = (x.payments || [])
      .filter((p) => p.mode !== 'Exchange Adjustment' && (p.approvalStatus || 'Approved') === 'Approved')
      .reduce((pSum, p) => pSum + Number(p.amount || 0), 0);
    return s + Math.max(0, net - paid);
  }, 0);
  const exchangeStockCount =
    sales.filter((s) => s.exchangeTractor && (s.exchangeDetails?.resaleStatus || 'In Stock') !== 'Sold').length +
    oldTractors.filter((p) => (p.resaleStatus || 'In Stock') !== 'Sold').length;
  const unreadInquiries = inquiries.filter((i) => !(i.readBy || []).includes(user?.email)).length;
  const installmentReminders = data.installmentReminders || [];
  const todayStr = new Date().toISOString().slice(0, 10);
  const expiredInstallments = installmentReminders.filter(
    (r) => r.status !== 'Cleared' && r.nextInstallmentDate <= todayStr
  );
  const upcomingInstallments = installmentReminders.filter(
    (r) => r.status !== 'Cleared' && r.nextInstallmentDate > todayStr
  );

  // Accountant metrics
  const totalBilledAmt = bills.reduce((s, b) => s + Number(b.billedAmount || 0), 0);
  const totalPaidAmt = bills.reduce((s, b) => s + Number(b.paidAmount ?? b.billedAmount ?? 0), 0);
  const totalBillsDue = Math.max(0, totalBilledAmt - totalPaidAmt);
  const pendingInstallmentApprovalsCount = sales.reduce(
    (sum, s) => sum + (s.payments || []).filter((p) => p.approvalStatus === 'Pending').length,
    0
  );
  const dueBillsList = bills.filter((b) => {
    const p = Number(b.paidAmount ?? b.billedAmount ?? 0);
    return p < Number(b.billedAmount || 0);
  });
  const dueBillsPage = usePagination(dueBillsList, 50);
  const lowStockList = parts.filter((p) => {
    if (branchScope !== 'ALL') return Number(p.stock?.[branchScope] || 0) <= 3;
    return Number(p.stock?.HQ || 0) <= 8 || Number(p.stock?.B1 || 0) <= 2 || Number(p.stock?.B2 || 0) <= 2;
  });
  const lowStockPage = usePagination(lowStockList, 50);
  const quickPartsAll = useMemo(() => {
    const q = quickPartQuery.toLowerCase().trim();
    if (!q) return parts;
    return parts.filter((p) => `${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(q));
  }, [parts, quickPartQuery]);
  const quickPartsPage = usePagination(quickPartsAll, 50);
  const totalTransferNetBalance = branches.reduce(
    (s, b) => s + Math.max(0, Number(b.transferAddedTotal || 0) - Number(b.partsPaidDeducted || 0)),
    0
  );
  const branchBillingChart = branches.map((b) => {
    const bBills = bills.filter((m) => m.branch === b.id);
    const paid = bBills.reduce((s, m) => s + Number(m.paidAmount ?? m.billedAmount ?? 0), 0);
    const due = bBills.reduce((s, m) => s + Math.max(0, Number(m.billedAmount || 0) - Number(m.paidAmount ?? m.billedAmount ?? 0)), 0);
    return { name: b.short, Paid: paid, Due: due };
  });

  // Storekeeper & Parts Manager metrics
  const branchKey = branchScope === 'ALL' ? 'HQ' : branchScope;
  const branchTotalUnits = parts.reduce((s, p) => s + Number(p.stock?.[branchKey] || 0), 0);
  const allBranchesTotalUnits = parts.reduce(
    (s, p) => s + Number(p.stock?.HQ || 0) + Number(p.stock?.B1 || 0) + Number(p.stock?.B2 || 0),
    0
  );
  const lowStockParts = parts.filter((p) => {
    if (branchScope !== 'ALL') return Number(p.stock?.[branchScope] || 0) <= 3;
    return Number(p.stock?.HQ || 0) <= 8 || Number(p.stock?.B1 || 0) <= 2 || Number(p.stock?.B2 || 0) <= 2;
  });
  const availableScrapValue = scrapVault
    .filter((s) => !String(s.status || '').toLowerCase().startsWith('sold'))
    .reduce((sum, s) => sum + Number(s.estValue || 0), 0);

  const partsChartData = useMemo(
    () =>
      parts.slice(0, 6).map((p) => ({
        name: p.sku,
        HQ: p.stock?.HQ || 0,
        B1: p.stock?.B1 || 0,
        B2: p.stock?.B2 || 0,
      })),
    [parts]
  );

  const quickFilteredParts = useMemo(() => {
    const q = quickPartQuery.toLowerCase().trim();
    if (!q) return parts.slice(0, 5);
    return parts.filter((p) => `${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(q)).slice(0, 6);
  }, [parts, quickPartQuery]);

  const dockDescriptions = {
    notifications: 'Website Demo Inquiries & Customer Follow-up Notifications',
    sales: 'New Tractor Deals, Customer Files & Exchange Stock',
    parts: role === 'parts_manager' || role === 'accountant' ? 'Add New Spare Parts, Search & From → To Transfers' : 'Branch Stock Check & From → To Dispatch Verification',
    bills: role === 'parts_manager' ? 'Branch Billing Entries & Bill Books' : 'Office Billing, Unpaid/Half-Pay Filter & Transfer Balance',
    installments: 'Next Installment Dates, Messages & Expired Alerts',
    expenses: 'Log Branch Expenses, Receipts & Cash Requests',
    workshop: 'Job Cards, Old-Part Surrender & Scrap Inventory',
    returns: 'Customer Returned Parts, Stock Restore & Refund Ledger',
    fuel: 'Vehicle Odometer & Fuel Entry',
  };

  const dockColors = {
    notifications: 'bg-teal-100 text-teal-700',
    sales: 'bg-emerald-100 text-emerald-700',
    parts: 'bg-sky-100 text-sky-700',
    bills: 'bg-indigo-100 text-indigo-700',
    installments: 'bg-rose-100 text-rose-700',
    expenses: 'bg-amber-100 text-amber-700',
    workshop: 'bg-violet-100 text-violet-700',
    returns: 'bg-sky-100 text-sky-700',
    fuel: 'bg-rose-100 text-rose-700',
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Executive Gradient Welcome Hero */}
      <div className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border bg-gradient-to-r ${theme.banner} p-4 sm:p-7 text-white shadow-xl`}>
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/5 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-40 w-40 rounded-full bg-emerald-400/10 blur-2xl" />

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider ${theme.pill}`}>
                <Sparkles className="h-3 w-3" /> {theme.title}
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">
                Branch: {branchScope}
              </span>
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Namaste, {user?.name}
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-200/90 sm:text-sm">
              Jai Kisan Traders Workspace · {branchScope}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5">
            {role === 'manager' && (
              <>
                <button
                  onClick={() => onNavigateTab('sales')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 transition"
                >
                  <Tractor className="h-4 w-4" /> Open Tractor Sales
                </button>
                <button
                  onClick={() => onNavigateTab('installments')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <CalendarClock className="h-4 w-4" /> Installment Expiry
                </button>
                <button
                  onClick={onOpenOldTractors}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-yellow-400/40 bg-yellow-400/15 px-4 py-2.5 text-xs font-bold text-yellow-200 hover:bg-yellow-400/25 transition"
                >
                  <Repeat className="h-4 w-4" /> Old Tractor Stock ({exchangeStockCount})
                </button>
              </>
            )}
            {role === 'accountant' && (
              <>
                <button
                  onClick={() => onNavigateTab('bills')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg hover:bg-sky-400 transition"
                >
                  <CreditCard className="h-4 w-4" /> Open Office Billing
                </button>
                <button
                  onClick={() => onNavigateTab('sales')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 transition"
                >
                  <Tractor className="h-4 w-4" /> Approve Installments ({pendingInstallmentApprovalsCount})
                </button>
                <button
                  onClick={() => onNavigateTab('expenses')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <Banknote className="h-4 w-4" /> Approve Expenses
                </button>
                <button
                  onClick={() => onNavigateTab('parts')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <Package className="h-4 w-4" /> Parts &amp; Stock
                </button>
              </>
            )}
            {role === 'storekeeper' && (
              <>
                <button
                  onClick={() => onNavigateTab('parts')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg hover:bg-violet-400 transition"
                >
                  <ArrowRightLeft className="h-4 w-4" /> Verify Incoming ({pendingTransfers.length})
                </button>
                <button
                  onClick={() => onNavigateTab('bills')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <FileWarning className="h-4 w-4" /> Branch Billing
                </button>
                <button
                  onClick={() => onNavigateTab('workshop')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <Wrench className="h-4 w-4" /> Workshop &amp; Scrap
                </button>
                <button
                  onClick={() => onNavigateTab('returns')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-4 py-2.5 text-xs font-bold text-sky-100 hover:bg-sky-500/30 transition"
                >
                  <RotateCcw className="h-4 w-4" /> Return Parts
                </button>
              </>
            )}
            {role === 'parts_manager' && (
              <>
                <button
                  onClick={() => onNavigateTab('parts')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-amber-300 transition"
                >
                  <Package className="h-4 w-4" /> Add / Manage Parts
                </button>
                <button
                  onClick={() => onNavigateTab('bills')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <CreditCard className="h-4 w-4" /> Office Billing
                </button>
                <button
                  onClick={() => onNavigateTab('workshop')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <Wrench className="h-4 w-4" /> Workshop &amp; Scrap
                </button>
                <button
                  onClick={() => onNavigateTab('returns')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-4 py-2.5 text-xs font-bold text-sky-100 hover:bg-sky-500/30 transition"
                >
                  <RotateCcw className="h-4 w-4" /> Return Parts
                </button>
              </>
            )}
            {role === 'customer_support' && (
              <>
                <button
                  onClick={() => onNavigateTab('notifications')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-teal-300 transition"
                >
                  <Bell className="h-4 w-4" /> Enquiry Notifications ({unreadInquiries})
                </button>
                <button
                  onClick={() => onNavigateTab('installments')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <CalendarClock className="h-4 w-4" /> Installment Expiry ({expiredInstallments.length})
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ================== ROLE-SPECIFIC KPI GRID ================== */}
      {role === 'manager' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatTile label="Customer Balance Due" value={formatINR(totalCustomerDue)} sub="Follow up installments" icon={CreditCard} accent="rose" onClick={() => onNavigateTab('sales')} />
          <StatTile label="Exchange & Old Stock" value={`${exchangeStockCount} Tractors`} sub="Ready for resale" icon={Repeat} accent="amber" onClick={onOpenOldTractors} />
          <StatTile label="Unread Demo Inquiries" value={unreadInquiries} sub={`${inquiries.length} total website leads`} icon={Bell} accent="sky" />
        </div>
      )}

      {role === 'accountant' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Billing Cash/UPI Collected" value={formatINR(totalPaidAmt)} sub={`Out of ${formatINR(totalBilledAmt)} billed`} icon={Banknote} accent="emerald" onClick={() => onNavigateTab('bills')} />
          <StatTile label="Unpaid / Half-Pay Due" value={formatINR(totalBillsDue)} sub={`${dueBillsList.length} pending bills`} icon={FileWarning} accent="rose" onClick={() => onNavigateTab('bills')} />
          <StatTile label="Parts Transfer Balance" value={formatINR(totalTransferNetBalance)} sub="Net across 3 branches" icon={ArrowRightLeft} accent="sky" onClick={() => onNavigateTab('bills')} />
          <StatTile label="Pending Expenses" value={expenses.filter((e) => e.status === 'Pending' || e.status === 'Pending Owner').length} sub="Needs Accountant approval" icon={TrendingUp} accent="amber" onClick={() => onNavigateTab('expenses')} />
        </div>
      )}

      {role === 'storekeeper' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label={`${branchScope} Live Stock`} value={`${branchTotalUnits} Pcs`} sub={`${parts.length} active SKUs`} icon={Package} accent="violet" onClick={() => onNavigateTab('parts')} />
          <StatTile label="In-Transit Arrivals" value={pendingTransfers.length} sub="Count & verify on arrival" icon={ArrowRightLeft} accent="sky" onClick={() => onNavigateTab('parts')} />
          <StatTile label="Low Stock Items" value={lowStockParts.length} sub="≤ 3 pcs remaining" icon={FileWarning} accent="amber" onClick={() => onNavigateTab('parts')} />
          <StatTile label={`${branchScope} Scrap Value`} value={formatINR(availableScrapValue)} sub={`${bills.length} branch bills logged`} icon={Recycle} accent="emerald" onClick={() => onNavigateTab('workshop')} />
        </div>
      )}

      {role === 'parts_manager' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Total Parts SKUs" value={parts.length} sub={`${allBranchesTotalUnits} units across 3 offices`} icon={Package} accent="amber" onClick={() => onNavigateTab('parts')} />
          <StatTile label="Office Bills Logged" value={bills.length} sub={`${bills.filter((b) => (b.approvalStatus || 'Pending') === 'Pending').length} pending approval`} icon={CreditCard} accent="emerald" onClick={() => onNavigateTab('bills')} />
          <StatTile label="Transfers In-Transit" value={transfers.filter((t) => t.status === 'In-Transit').length} sub="Active branch dispatches" icon={ArrowRightLeft} accent="sky" onClick={() => onNavigateTab('parts')} />
          <StatTile label="Open Workshop Jobs" value={openJobs.length} sub={`${scrapVault.length} scrap items logged`} icon={Wrench} accent="violet" onClick={() => onNavigateTab('workshop')} />
        </div>
      )}

      {role === 'customer_support' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Unread Website Enquiries" value={unreadInquiries} sub="Needs customer callback" icon={Bell} accent="emerald" onClick={() => onNavigateTab('notifications')} />
          <StatTile label="Total Enquiries" value={inquiries.length} sub="Website & demo requests" icon={Phone} accent="sky" onClick={() => onNavigateTab('notifications')} />
          <StatTile label="Installment Expiry Due" value={expiredInstallments.length} sub="Due today or overdue" icon={CalendarClock} accent="rose" onClick={() => onNavigateTab('installments')} />
          <StatTile label="Upcoming Reminders" value={upcomingInstallments.length} sub="Scheduled future follow-ups" icon={CheckCircle2} accent="amber" onClick={() => onNavigateTab('installments')} />
        </div>
      )}

      {/* ================== ROLE-SPECIFIC LIVE DATA PANELS ================== */}
      {role === 'customer_support' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-6 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Latest Enquiry Notifications</h3>
                <p className="text-[11px] text-slate-500">Website demo &amp; contact enquiries sent by customers.</p>
              </div>
              <button onClick={() => onNavigateTab('notifications')} className="text-xs font-bold text-teal-700 hover:underline">
                Open Inbox →
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {inquiries.slice(0, 5).map((inq) => {
                const isRead = (inq.readBy || []).includes(user?.email);
                return (
                  <div key={inq.id} className={`flex items-start justify-between gap-3 px-5 py-3.5 ${!isRead ? 'bg-teal-50/40' : ''}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{inq.name}</span>
                        <Badge tone={isRead ? 'slate' : 'green'}>{isRead ? 'Read' : 'New'}</Badge>
                        {inq.source === 'accountant' && (
                          <Badge tone="amber">From Accountant{inq.sentBy ? `: ${inq.sentBy}` : ''}</Badge>
                        )}
                        {(inq.model || inq.tractorModel) && <Badge tone="blue">{inq.model || inq.tractorModel}</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">{inq.phone} · {inq.place || '—'}</p>
                      {inq.message && <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">{inq.message}</p>}
                    </div>
                    {!isRead && onMarkReadInquiry && (
                      <button
                        type="button"
                        onClick={() => onMarkReadInquiry(inq.id)}
                        className="shrink-0 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-50"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                );
              })}
              {inquiries.length === 0 && (
                <div className="px-5 py-8 text-center text-xs text-slate-400">Abhi koi customer enquiry nahi aayi hai.</div>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-6 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Installment Expiry &amp; Follow-up Queue</h3>
                <p className="text-[11px] text-slate-500">Customers whose installment date is due today or expired.</p>
              </div>
              <button onClick={() => onNavigateTab('installments')} className="text-xs font-bold text-rose-700 hover:underline">
                Manage All →
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {expiredInstallments.slice(0, 5).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{r.customerName}</span>
                      <Badge tone="red">Due {r.nextInstallmentDate}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{r.phone || '—'} · {r.tractorModel || r.saleId || '—'}</p>
                    {r.message && <p className="mt-0.5 text-[11px] text-slate-500">{r.message}</p>}
                  </div>
                  <div className="text-right text-sm font-extrabold text-rose-700 tabular-nums">
                    {formatINR(r.amount || 0)}
                  </div>
                </div>
              ))}
              {expiredInstallments.length === 0 && (
                <div className="px-5 py-8 text-center text-xs text-slate-400">Koi expired installment alert abhi pending nahi hai.</div>
              )}
            </div>
          </Card>
        </div>
      )}
      {role === 'manager' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Recent Tractor Deals &amp; Customer Files</h3>
                <p className="text-[11px] text-slate-500">Click any customer to add comments, installments, or exchange details.</p>
              </div>
              <button onClick={() => onNavigateTab('sales')} className="text-xs font-bold text-emerald-700 hover:underline">
                View All →
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {sales.slice(0, 4).map((s) => {
                const exVal = s.exchangeTractor ? Number(s.exchangeDetails?.valuationAmount || 0) : 0;
                const net = Math.max(0, Number(s.salePrice || 0) - exVal);
                const paid = (s.payments || [])
                  .filter((p) => p.mode !== 'Exchange Adjustment' && (p.approvalStatus || 'Approved') === 'Approved')
                  .reduce((a, p) => a + Number(p.amount || 0), 0);
                const due = Math.max(0, net - paid);
                return (
                  <button
                    key={s.id}
                    onClick={() => onOpenCustomer?.(s.id)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-emerald-50/40"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-900">{s.id}</span>
                        <span className="text-sm font-bold text-slate-900">{s.customer}</span>
                        <Badge tone="slate">{s.branch}</Badge>
                        {s.exchangeTractor && <Badge tone="amber">Exchange</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{s.model} · Salesman: {s.salesman?.name || '—'}</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-extrabold text-slate-900">{formatINR(net)}</div>
                      <div className={`text-[11px] font-bold ${due > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {due > 0 ? `Due ${formatINR(due)}` : 'Fully Paid'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="lg:col-span-5 space-y-4">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                <h3 className="text-sm font-extrabold text-slate-900">Incoming Website Demo Requests</h3>
                <Badge tone="blue">{inquiries.length}</Badge>
              </div>
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {inquiries.length === 0 ? (
                  <p className="px-5 py-6 text-center text-xs text-slate-500">No inquiries yet.</p>
                ) : (
                  inquiries.slice(0, 4).map((inq) => (
                    <div key={inq.id} className="px-5 py-3 text-xs">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>{inq.name} ({inq.phone})</span>
                        <span className="text-[10px] text-slate-400">{inq.ts}</span>
                      </div>
                      <div className="text-[11px] text-emerald-700 font-semibold">{inq.model} · {inq.place}</div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="p-4 border-sky-200 bg-gradient-to-br from-white to-sky-50/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">Pending Stock Transfers</h4>
                  <Badge tone="blue">{pendingTransfers.length} In-Transit</Badge>
                </div>
                <button onClick={() => onNavigateTab('parts')} className="text-xs font-bold text-sky-700 hover:underline">
                  Manage →
                </button>
              </div>
              <div className="mt-2.5 space-y-2">
                {pendingTransfers.slice(0, 3).map((tr) => (
                  <div key={tr.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                    <span><strong>{tr.partName}</strong> ({tr.fromBranch} → {tr.toBranch})</span>
                    <Badge tone="amber">{tr.qtyDispatched} pcs</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {role === 'accountant' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7 p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">3-Office Billing Collection vs Due</h3>
                  <p className="text-xs text-slate-500">Live MongoDB collection breakdown across HQ, Branch 1 &amp; Branch 2.</p>
                </div>
                <button onClick={() => onNavigateTab('bills')} className="text-xs font-bold text-sky-700 hover:underline">
                  Manage Billing →
                </button>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchBillingChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip formatter={(val) => formatINR(val)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Paid" fill="#059669" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Due" fill="#e11d48" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5 overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-rose-50/50 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Unpaid / Half-Paid Bills Watchlist</h3>
                  <p className="text-[11px] text-slate-500">Collect pending payments from Office Billing.</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="red">{dueBillsList.length}</Badge>
                  <button onClick={() => onNavigateTab('bills')} className="text-xs font-bold text-sky-700 hover:underline whitespace-nowrap">
                    Manage →
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100 tabular-nums">
                {dueBillsList.length === 0 ? (
                  <div className="py-10 text-center text-xs text-emerald-700 font-semibold">
                    <CheckCircle2 className="mx-auto mb-1 h-6 w-6" /> All office bills fully paid!
                  </div>
                ) : (
                  dueBillsPage.paginatedItems.map((b) => {
                    const due = Math.max(0, Number(b.billedAmount || 0) - Number(b.paidAmount ?? b.billedAmount ?? 0));
                    return (
                      <div key={b.id} className="flex items-center justify-between px-5 py-3 text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{b.customer} <span className="font-mono text-slate-400">({b.bookId} #{b.serialNo})</span></div>
                          <div className="text-[11px] text-slate-500">{b.branch} · {b.paymentStatus}</div>
                        </div>
                        <span className="font-extrabold text-rose-700">{formatINR(due)}</span>
                      </div>
                    );
                  })
                )}
              </div>
              <PaginationBar
                page={dueBillsPage.page}
                totalPages={dueBillsPage.totalPages}
                totalItems={dueBillsPage.totalItems}
                pageSize={50}
                onPageChange={dueBillsPage.setPage}
              />
            </Card>
          </div>

          <AccountantEnquiryForm onSendEnquiry={onSendEnquiry} inquiries={inquiries} />
        </div>
      )}

      {role === 'storekeeper' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-6 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-violet-50/60 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Incoming Transfers for {branchScope}</h3>
                <p className="text-[11px] text-slate-500">Verify physical count &amp; From → To route on arrival.</p>
              </div>
              <button onClick={() => onNavigateTab('parts')} className="rounded-lg bg-violet-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-violet-800">
                Verify Now →
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {pendingTransfers.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">No pending in-transit arrivals for {branchScope}.</p>
              ) : (
                pendingTransfers.map((tr) => (
                  <div key={tr.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{tr.partName} ({tr.sku})</div>
                      <div className="text-[11px] text-slate-500">Route: <strong>{tr.fromBranch} → {tr.toBranch}</strong> · {tr.note}</div>
                    </div>
                    <Badge tone="blue">{tr.qtyDispatched} pcs</Badge>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="lg:col-span-6 overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-amber-50/60 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{branchScope} Low-Stock Spare Parts</h3>
                <p className="text-[11px] text-slate-500">Request refill from Main HQ before stock runs out.</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="amber">{lowStockParts.length} Low</Badge>
                <button onClick={() => onNavigateTab('parts')} className="text-xs font-bold text-amber-800 hover:underline whitespace-nowrap">
                  View Stock →
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-100 tabular-nums">
              {lowStockPage.paginatedItems.map((p) => (
                <div key={p.sku} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div>
                    <span className="font-mono text-[11px] text-slate-400 mr-2">{p.sku}</span>
                    <span className="font-bold text-slate-900">{p.name}</span>
                  </div>
                  <Badge tone="red">{p.stock?.[branchKey] ?? 0} left</Badge>
                </div>
              ))}
            </div>
            <PaginationBar
              page={lowStockPage.page}
              totalPages={lowStockPage.totalPages}
              totalItems={lowStockPage.totalItems}
              pageSize={50}
              onPageChange={lowStockPage.setPage}
            />
          </Card>
        </div>
      )}

      {role === 'parts_manager' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7 p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">3-Branch Spare Parts Stock Distribution</h3>
                <p className="text-xs text-slate-500">Live units held across Main HQ, Branch 1 &amp; Branch 2.</p>
              </div>
              <button onClick={() => onNavigateTab('parts')} className="text-xs font-bold text-amber-700 hover:underline">
                + Add / Manage Parts →
              </button>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={partsChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="HQ" name="Main HQ" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="B1" name="Branch 1" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="B2" name="Branch 2" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-4 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-extrabold text-slate-900">Quick Spare-Part Search</h3>
              <div className="flex items-center gap-2.5">
                <button onClick={() => onNavigateTab('parts')} className="text-xs font-bold text-amber-700 hover:underline">
                  Parts Matrix →
                </button>
                <button onClick={() => onNavigateTab('bills')} className="text-xs font-bold text-emerald-700 hover:underline">
                  Billing →
                </button>
              </div>
            </div>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={quickPartQuery}
                onChange={(e) => setQuickPartQuery(e.target.value)}
                placeholder="Search SKU or Part Name..."
                className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-2 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <div className="divide-y divide-slate-100 flex-1 tabular-nums">
              {quickPartsPage.paginatedItems.map((p) => (
                <button
                  type="button"
                  key={p.sku}
                  onClick={() => onNavigateTab('parts')}
                  className="flex w-full items-center justify-between py-2.5 text-left text-xs transition hover:bg-slate-50 rounded-lg px-1.5"
                >
                  <div>
                    <div className="font-bold text-slate-900">{p.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">{p.sku} · {p.category}</div>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-bold">
                    <Badge tone="green">HQ:{p.stock.HQ}</Badge>
                    <Badge tone="blue">B1:{p.stock.B1}</Badge>
                    <Badge tone="amber">B2:{p.stock.B2}</Badge>
                  </div>
                </button>
              ))}
            </div>
            <PaginationBar
              page={quickPartsPage.page}
              totalPages={quickPartsPage.totalPages}
              totalItems={quickPartsPage.totalItems}
              pageSize={50}
              onPageChange={quickPartsPage.setPage}
            />
          </Card>
        </div>
      )}

      {/* ================== STUNNING MODULE QUICK-LAUNCH DOCK ================== */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5" /> Quick Module Access
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {allNav
            .filter((n) => n.id !== 'home')
            .map((n) => {
              const Icon = n.icon;
              return (
                <button
                  key={n.id}
                  onClick={() => onNavigateTab(n.id)}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
                >
                  <div className="flex items-center gap-3.5">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition group-hover:scale-105 ${dockColors[n.id] || 'bg-slate-100 text-slate-700'}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">{n.label}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                        {dockDescriptions[n.id] || 'Open module'}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:translate-x-1 group-hover:text-emerald-600 transition" />
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
}
