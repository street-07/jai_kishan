import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Banknote,
  BookOpenCheck,
  CalendarClock,
  CheckSquare,
  Database,
  FileWarning,
  Fuel,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Tractor,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch, getCachedBootstrap, setCachedBootstrap, setToken } from '../api';
import { UI_TEXT } from '../data/i18n';
import { DashboardView } from '../components/DashboardView';
import { SalesView } from '../components/SalesView';
import { PartsView } from '../components/PartsView';
import { BillsView } from '../components/BillsView';
import { InstallmentExpiryView } from '../components/InstallmentExpiryView';
import { ExpensesView } from '../components/ExpensesView';
import { WorkshopView } from '../components/WorkshopView';
import { FuelView } from '../components/FuelView';
import { AuditView } from '../components/AuditView';
import { ChecklistView } from '../components/ChecklistView';
import { StaffView } from '../components/StaffView';
import { StaffDetailsView } from '../components/StaffDetailsView';
import { DailyFlashModal } from '../components/DailyFlashModal';
import { NotificationsBell } from '../components/NotificationsBell';
import { SaveCredentialsModal } from '../components/SaveCredentialsModal';
import { ThemeToggle } from '../components/ThemeToggle';
import { Badge } from '../components/UI';
import { consumePendingSavePrompt } from '../utils/credentialStore';
import { useSwipeBack } from '../utils/useSwipeBack';

export function OwnerDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const swipeHandlers = useSwipeBack();
  const [data, setData] = useState(() => getCachedBootstrap('owner'));
  const [users, setUsers] = useState([]);
  const activeTab = searchParams.get('tab') || location.state?.tab || 'dashboard';
  const setActiveTab = useCallback(
    (tabId) => {
      if (tabId !== activeTab) setSearchParams({ tab: tabId });
    },
    [activeTab, setSearchParams]
  );
  const [lang, setLang] = useState('english');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [flashOpen, setFlashOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(() => !getCachedBootstrap('owner'));
  const [refreshing, setRefreshing] = useState(false);
  const [pendingCred, setPendingCred] = useState(() => consumePendingSavePrompt('owner'));

  const t = UI_TEXT[lang];

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const refresh = useCallback(async (manual = false, includeUsers = false) => {
    if (manual) setRefreshing(true);
    try {
      const needUsers = includeUsers || users.length === 0;
      const [boot, usersRes] = await Promise.all([
        apiFetch('/api/bootstrap', { portal: 'owner' }),
        needUsers ? apiFetch('/api/auth/users', { portal: 'owner' }) : Promise.resolve(null),
      ]);
      setData(boot);
      setCachedBootstrap('owner', boot);
      if (usersRes) setUsers(usersRes.users || []);
      if (manual) notify('Data refreshed from MongoDB!', 'success');
    } catch (err) {
      if (err.status === 401) {
        setToken('owner', null);
        navigate('/owner/login', { replace: true });
        return;
      }
      notify(err.message, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [navigate, users.length]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const branchCash = useMemo(() => {
    const out = { HQ: 0, B1: 0, B2: 0 };
    if (!data) return out;
    data.branches.forEach((b) => {
      const approvedExp = data.expenses
        .filter((e) => e.branch === b.id && e.status === 'Approved')
        .reduce((s, e) => s + e.amount, 0);
      const cashBills = data.manualBills
        .filter((m) => m.branch === b.id && m.paymentMode === 'Cash')
        .reduce((s, m) => s + Number(m.paidAmount ?? m.billedAmount ?? 0), 0);
      const partCashRefunds = (data.partReturns || [])
        .filter((r) => r.branch === b.id && r.approvalStatus === 'Approved' && Number(r.cashDrawerImpact || 0) > 0)
        .reduce((s, r) => s + Number(r.cashDrawerImpact || 0), 0);
      out[b.id] = Math.max(0, b.openingCash - approvedExp - partCashRefunds + cashBills);
    });
    return out;
  }, [data]);

  const totalCash = branchFilter === 'ALL'
    ? branchCash.HQ + branchCash.B1 + branchCash.B2
    : branchCash[branchFilter] || 0;

  const pendingFI = useMemo(() => {
    if (!data) return 0;
    return data.sales
      .filter((s) => branchFilter === 'ALL' || s.branch === branchFilter)
      .reduce((sum, s) => {
        const expFin = Math.round((s.loanAmount * (s.expectedFinancePayoutPct || 0)) / 100);
        return sum + Math.max(0, expFin - (s.financePayoutReceived || 0)) + Math.max(0, (s.oemSchemeExpected || 0) - (s.oemSchemeReceived || 0));
      }, 0);
  }, [data, branchFilter]);

  const handleAction = async (fn, successMsg, includeUsers = false) => {
    try {
      await fn();
      await refresh(false, includeUsers);
      if (successMsg) notify(successMsg, 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const logout = () => {
    setToken('owner', null);
    onLogout('owner');
    navigate('/owner/login', { replace: true });
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-2">
          <ShieldCheck className="mx-auto h-10 w-10 text-emerald-500 animate-pulse" />
          <p className="text-sm font-semibold text-slate-300">Loading Owner Command Center from MongoDB...</p>
        </div>
      </div>
    );
  }

  const navGroups = [
    {
      group: lang === 'hinglish' ? 'मुख्य कमांड' : 'Overview',
      items: [{ id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard }],
    },
    {
      group: lang === 'hinglish' ? 'सेल्स और ग्राहक' : 'Sales & Customers',
      items: [
        { id: 'sales', label: t.nav.sales, icon: Tractor },
        { id: 'installments', label: lang === 'hinglish' ? 'किस्त समाप्ति' : 'Installment Expiry', icon: CalendarClock },
        { id: 'staff-details', label: lang === 'hinglish' ? 'स्टाफ विवरण' : 'Staff Detail', icon: Users },
      ],
    },
    {
      group: lang === 'hinglish' ? 'स्टॉक, बिलिंग और कैश' : 'Stock & Finance',
      items: [
        { id: 'parts', label: t.nav.parts, icon: Package },
        { id: 'bills', label: t.nav.bills, icon: FileWarning },
        { id: 'expenses', label: t.nav.expenses, icon: Banknote },
      ],
    },
    {
      group: lang === 'hinglish' ? 'वर्कशॉप और वाहन' : 'Workshop & Fleet',
      items: [
        { id: 'workshop', label: t.nav.workshop, icon: Wrench },
        { id: 'returns', label: lang === 'hinglish' ? 'पार्ट्स वापसी' : 'Return Parts', icon: RotateCcw },
        { id: 'fuel', label: t.nav.fuel, icon: Fuel },
      ],
    },
    {
      group: lang === 'hinglish' ? 'स्टाफ और ऑडिट' : 'Admin & Control',
      items: [
        { id: 'staff', label: t.nav.staff, icon: Users },
        { id: 'audit', label: t.nav.audit, icon: BookOpenCheck },
        { id: 'checklist', label: t.nav.checklist, icon: CheckSquare },
      ],
    },
  ];
  const navItems = navGroups.flatMap((g) => g.items);

  const todayStr = new Date().toISOString().slice(0, 10);
  const expiredInstallmentsCount = (data.installmentReminders || []).filter(
    (r) => r.status !== 'Cleared' && r.nextInstallmentDate <= todayStr
  ).length;
  const inTransitCount = data.transfers.filter((tr) => tr.status === 'In-Transit').length;
  const pendingBillsCount = data.manualBills.filter((b) => (b.approvalStatus || 'Approved') === 'Pending').length;
  const pendingExpensesCount = data.expenses.filter((e) => e.status === 'Pending').length;
  const pendingReturnsCount = (data.partReturns || []).filter((r) => r.approvalStatus === 'Pending').length;

  const pendingApprovalsAll = data.approvals.filter((a) => a.status === 'Pending');
  const flashSummary = {
    branchCash,
    totalCash: branchCash.HQ + branchCash.B1 + branchCash.B2,
    redFlagsCount: data.redFlags.length,
    topAlerts: data.redFlags.slice(0, 4),
    pendingApprovals: pendingApprovalsAll.length,
    pendingApprovalAmt: pendingApprovalsAll.reduce((s, a) => s + a.amount, 0),
    pendingFI,
    oldPartPending: data.jobCards.filter((j) => j.oldPartStatus === 'Pending Surrender').length,
    inTransitCount: data.transfers.filter((tr) => tr.status === 'In-Transit').length,
  };

  return (
    <div {...swipeHandlers} className="min-h-screen bg-gradient-to-br from-slate-100 via-emerald-50/30 to-slate-100 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 dark:text-slate-100">
      {/* Executive Dark Header — Jai Kisan Traders */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 text-white border-b border-emerald-800/60 shadow-lg backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="shrink-0 rounded-lg border border-slate-700 p-2 lg:hidden" aria-label="Toggle Menu">
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <button
              onClick={() => navigate('/')}
              className="flex min-w-0 items-center gap-2.5 sm:gap-3 text-left group"
              title="Open Jai Kisan Traders Showroom"
            >
              <img
                src="/images/logo.png"
                alt="Jai Kisan Traders Logo"
                className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl border border-yellow-400/40 bg-white p-0.5 object-contain shadow-lg group-hover:scale-105 transition"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-sm sm:text-base font-extrabold tracking-tight group-hover:text-yellow-300 transition">{t.appName}</h1>
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Database className="h-3 w-3" /> MongoDB Atlas
                  </span>
                </div>
                <p className="truncate text-[11px] text-slate-300">Signed in: {user?.name} · {t.appSubtitle}</p>
              </div>
            </button>
          </div>

          <div className="flex w-full sm:w-auto flex-wrap items-center justify-between sm:justify-end gap-2">
            {/* Branch Context */}
            <div className="flex items-center rounded-xl border border-slate-700 bg-slate-900/90 p-0.5">
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter Branch"
                className="rounded-lg bg-transparent px-2.5 py-1 text-xs font-semibold text-white outline-none"
              >
                <option value="ALL" className="bg-slate-900">{t.allBranches}</option>
                {data.branches.map((b) => (
                  <option key={b.id} value={b.id} className="bg-slate-900">{b.short}</option>
                ))}
              </select>
            </div>

            {/* Utilities Group */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/60 px-1.5 py-1">
              <NotificationsBell
                inquiries={data.inquiries || []}
                userEmail={user?.email}
                darkTheme={true}
                onMarkRead={(id) => handleAction(() => apiFetch(`/api/inquiries/${id}/read`, { method: 'PATCH', portal: 'owner' }))}
              />
              <ThemeToggle darkHeader />
              <button
                type="button"
                onClick={() => refresh(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800 hover:text-white disabled:opacity-60"
                title="Refresh from MongoDB"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
                <span className="hidden md:inline">{refreshing ? 'Syncing...' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLang(lang === 'hinglish' ? 'english' : 'hinglish')}
                className="rounded-lg px-2 py-1 text-xs font-bold text-emerald-300 hover:bg-slate-800"
                title="Switch Language"
              >
                {lang === 'english' ? '🌐 हिंदी' : '🌐 EN'}
              </button>
            </div>

            {/* Primary Report & Exit */}
            <button onClick={() => setFlashOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500">
              <MessageSquare className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t.dailyFlash}</span>
            </button>
            <button onClick={logout} className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/60 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900">
              <LogOut className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px] gap-6 px-3 py-4 sm:px-4 sm:py-6 lg:px-6">
        <aside className="hidden w-64 shrink-0 lg:block">
          <nav className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto space-y-4 pr-1">
            {navGroups.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <div className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {grp.group}
                </div>
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const badgeCount =
                    item.id === 'dashboard'
                      ? data.redFlags.length
                      : item.id === 'installments'
                      ? expiredInstallmentsCount
                      : item.id === 'parts'
                      ? inTransitCount
                      : item.id === 'bills'
                      ? pendingBillsCount
                      : item.id === 'expenses'
                      ? pendingExpensesCount
                      : item.id === 'returns'
                      ? pendingReturnsCount
                      : 0;
                  const badgeTone =
                    item.id === 'dashboard' || item.id === 'installments' ? 'red' : 'amber';
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${active ? 'bg-slate-900 text-white shadow-sm dark:bg-emerald-600' : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                        }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-400 dark:text-white' : ''}`} />
                        {item.label}
                      </span>
                      {badgeCount > 0 && <Badge tone={badgeTone}>{badgeCount}</Badge>}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 bg-slate-900/60 lg:hidden" onClick={() => setMobileMenuOpen(false)}>
            <div className="h-full w-72 max-w-[85vw] overflow-y-auto bg-slate-950 p-4 text-white" onClick={(e) => e.stopPropagation()}>
              <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">Admin Navigation</span>
                <button onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-4">
                {navGroups.map((grp) => (
                  <div key={grp.group} className="space-y-1">
                    <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">{grp.group}</div>
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      const badgeCount =
                        item.id === 'dashboard'
                          ? data.redFlags.length
                          : item.id === 'installments'
                          ? expiredInstallmentsCount
                          : item.id === 'parts'
                          ? inTransitCount
                          : item.id === 'bills'
                          ? pendingBillsCount
                          : item.id === 'expenses'
                          ? pendingExpensesCount
                          : item.id === 'returns'
                          ? pendingReturnsCount
                          : 0;
                      const badgeTone =
                        item.id === 'dashboard' || item.id === 'installments' ? 'red' : 'amber';
                      return (
                        <button key={item.id} onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); }} className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold ${activeTab === item.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-900'}`}>
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0" /> {item.label}
                          </span>
                          {badgeCount > 0 && <Badge tone={badgeTone}>{badgeCount}</Badge>}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 pb-12">
          {activeTab === 'dashboard' && (
            <DashboardView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              branches={data.branches}
              approvals={data.approvals}
              redFlags={data.redFlags}
              sales={data.sales}
              expenses={data.expenses}
              totalCash={totalCash}
              pendingFI={pendingFI}
              mtdProfit={data.mtdProfit || 0}
              onApprove={(id) => handleAction(() => apiFetch(`/api/approvals/${id}/decision`, { method: 'POST', portal: 'owner', body: { decision: 'Approved' } }), 'Approved & saved to MongoDB!')}
              onReject={(id) => handleAction(() => apiFetch(`/api/approvals/${id}/decision`, { method: 'POST', portal: 'owner', body: { decision: 'Rejected' } }), 'Rejected & logged in Audit Trail.')}
              onDeleteApproval={(id) => handleAction(() => apiFetch(`/api/approvals/${id}`, { method: 'DELETE', portal: 'owner' }), 'Approval item deleted!')}
              onDismissAlert={(flag) => handleAction(() => apiFetch('/api/alerts/dismiss', { method: 'POST', portal: 'owner', body: { alertKey: flag.key, text: flag.text, branch: flag.branch } }), 'Alert deleted!')}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'sales' && (
            <SalesView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              sales={data.sales}
              brokers={data.brokers}
              oldTractors={data.oldTractors || []}
              onAddSale={(form) => handleAction(() => apiFetch('/api/sales', { method: 'POST', portal: 'owner', body: form }), 'Tractor deal saved in MongoDB!')}
              onAttemptGatePass={(id) => handleAction(() => apiFetch(`/api/sales/${id}/gate-pass`, { method: 'POST', portal: 'owner' }), `Gate Pass issued for ${id}!`)}
              onFixInsuranceCode={(id) => handleAction(() => apiFetch(`/api/sales/${id}/fix-insurance`, { method: 'POST', portal: 'owner' }), `Updated ${id} to Showroom MISP code!`)}
              onReconcileBank={() => handleAction(() => apiFetch('/api/sales/reconcile-bank', { method: 'POST', portal: 'owner' }), 'Bank reconciliation completed!')}
              onEditComment={(saleId, commentId, text) => handleAction(() => apiFetch(`/api/sales/${saleId}/comments/${commentId}`, { method: 'PATCH', portal: 'owner', body: { text } }), 'Comment updated!')}
              onDeleteComment={(saleId, commentId) => handleAction(() => apiFetch(`/api/sales/${saleId}/comments/${commentId}`, { method: 'DELETE', portal: 'owner' }), 'Comment deleted!')}
              onOpenCustomer={(id) => navigate(`/owner/sales/${id}`)}
              onOpenOldTractors={() => navigate('/owner/old-tractors')}
            />
          )}
          {activeTab === 'parts' && (
            <PartsView
              t={t}
              role="owner"
              userBranch={user?.branch || 'ALL'}
              userName={user?.name}
              parts={data.parts}
              transfers={data.transfers}
              lastPartUpload={data.lastPartUpload}
              onUndoBulkUpload={(batch) =>
                handleAction(
                  () => apiFetch('/api/parts/bulk/undo', { method: 'POST', portal: 'owner', body: batch }),
                  (res) =>
                    `Bulk upload undone! Restored ${res?.restoredCount || 0} existing parts & removed ${res?.deletedCount || 0} new parts.`
                )
              }
              onDispatchTransfer={(form) => {
                const isBatch = Array.isArray(form?.items);
                const skipConfirm = Boolean(form?._alreadyConfirmed);
                return handleAction(
                  () =>
                    apiFetch(isBatch ? '/api/transfers/batch' : '/api/transfers', {
                      method: 'POST',
                      portal: 'owner',
                      body: form,
                      skipConfirm,
                    }),
                  (res) =>
                    isBatch
                      ? `Dispatched ${res?.count || form.items.length} parts (${res?.totalQty || ''} pcs) under Challan ${res?.batchId || ''}!`
                      : 'Dispatched & locked In-Transit!'
                );
              }}
              onReceiveTransfer={(id, payload) =>
                handleAction(
                  () =>
                    apiFetch(`/api/transfers/${id}/receive`, {
                      method: 'POST',
                      portal: 'owner',
                      body: typeof payload === 'object' ? payload : { qtyReceived: payload },
                    }),
                  'Arrival count verified!'
                )
              }
              onAddPart={(form) => handleAction(() => apiFetch('/api/parts', { method: 'POST', portal: 'owner', body: form }), 'New spare part added to MongoDB!')}
              onReceiveCompanyTransit={(sku, body) => handleAction(() => apiFetch(`/api/parts/${encodeURIComponent(sku)}/receive-transit`, { method: 'POST', portal: 'owner', body }), body?.addToStock === false ? 'Company In-Transit cleared!' : `Company stock received into ${body?.branch}!`)}
              onEditPart={(sku, form) => handleAction(() => apiFetch(`/api/parts/${encodeURIComponent(sku)}`, { method: 'PATCH', portal: 'owner', body: form }), `Spare part ${sku} updated!`)}
              onDeletePart={(sku) => handleAction(() => apiFetch(`/api/parts/${sku}`, { method: 'DELETE', portal: 'owner' }), 'Spare part deleted!')}
              onDeleteTransfer={(id) => handleAction(() => apiFetch(`/api/transfers/${id}`, { method: 'DELETE', portal: 'owner' }), 'Stock transfer deleted!')}
              onOpenPart={(sku) => navigate(`/owner/parts/${encodeURIComponent(sku)}`)}
            />
          )}
          {activeTab === 'bills' && (
            <BillsView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              branches={data.branches}
              expenses={data.expenses}
              partReturns={data.partReturns || []}
              billBooks={data.billBooks}
              manualBills={data.manualBills}
              parts={data.parts}
              offlineMode={false}
              onAddManualBill={(form) =>
                handleAction(
                  () =>
                    apiFetch('/api/manual-bills', {
                      method: 'POST',
                      portal: 'owner',
                      body: form,
                      skipConfirm: Boolean(form?._alreadyConfirmed),
                    }),
                  'Bill saved (stock deducts on Accountant approval)!'
                )
              }
              onEditBill={(id, form) => handleAction(() => apiFetch(`/api/manual-bills/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Bill updated & logged in Audit Log!')}
              onSyncOffline={() => handleAction(() => apiFetch('/api/manual-bills/sync', { method: 'POST', portal: 'owner' }), 'Synced offline bills!')}
              onPayBillDue={(id, amount, paymentMode) => handleAction(() => apiFetch(`/api/manual-bills/${id}/pay`, { method: 'PATCH', portal: 'owner', body: { amount, paymentMode } }), 'Due collection submitted for Accountant approval!')}
              onDeleteBill={(id) => handleAction(() => apiFetch(`/api/manual-bills/${id}`, { method: 'DELETE', portal: 'owner' }), 'Bill deleted!')}
              onCashRollover={(mode) => handleAction(() => apiFetch('/api/cash/rollover', { method: 'POST', portal: 'owner', body: { mode } }), mode === 'opening_8am' ? '8:00 AM Opening Balance updated!' : '8:00 PM Closing Balance locked!')}
            />
          )}
          {activeTab === 'installments' && (
            <InstallmentExpiryView
              role="owner"
              branchFilter={branchFilter}
              sales={data.sales}
              installmentReminders={data.installmentReminders || []}
              onAddInstallment={(form) => handleAction(() => apiFetch('/api/installments', { method: 'POST', portal: 'owner', body: form }), 'Next installment schedule saved!')}
              onUpdateInstallment={(id, form) => handleAction(() => apiFetch(`/api/installments/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Installment reminder updated!')}
              onDeleteInstallment={(id) => handleAction(() => apiFetch(`/api/installments/${id}`, { method: 'DELETE', portal: 'owner' }), 'Installment reminder deleted!')}
            />
          )}
          {activeTab === 'staff-details' && (
            <StaffDetailsView
              role="owner"
              branchFilter={branchFilter}
              sales={data.sales}
              staffProfiles={data.staffProfiles || []}
              staffUsers={data.staffUsers || []}
              onSaveStaffProfile={(form) => handleAction(() => apiFetch('/api/staff-details', { method: 'POST', portal: 'owner', body: form }), 'Staff detail & salary saved!')}
              onAddStaffPayout={(id, form) => handleAction(() => apiFetch(`/api/staff-details/${id}/payout`, { method: 'POST', portal: 'owner', body: form }), 'Staff payout recorded!')}
              onDeleteStaff={(st) => handleAction(() => apiFetch(`/api/staff-details/${encodeURIComponent(st.id)}`, { method: 'DELETE', portal: 'owner', body: { name: st.name, empCode: st.empCode, email: st.email } }), `Staff record ${st.name} deleted!`)}
              onDeleteStaffPayout={(id, payoutId) => handleAction(() => apiFetch(`/api/staff-details/${id}/payout/${payoutId}`, { method: 'DELETE', portal: 'owner' }), 'Payout deleted!')}
              onOpenCustomer={(id) => navigate(`/owner/sales/${id}`)}
              onOpenStaff={(staffId) => navigate(`/owner/staff/${encodeURIComponent(staffId)}`)}
            />
          )}
          {activeTab === 'expenses' && (
            <ExpensesView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              branches={data.branches}
              expenses={data.expenses}
              staffProfiles={data.staffProfiles || []}
              staffUsers={data.staffUsers || []}
              sales={data.sales || []}
              brokers={data.brokers || []}
              onAddExpense={(form) => handleAction(() => apiFetch('/api/expenses', { method: 'POST', portal: 'owner', body: form }), 'Expense submitted for Accountant approval!')}
              onEditExpense={(id, form) => handleAction(() => apiFetch(`/api/expenses/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Expense updated & logged in Audit Log!')}
              onDeleteExpense={(id) => handleAction(() => apiFetch(`/api/expenses/${id}`, { method: 'DELETE', portal: 'owner' }), 'Expense deleted & logged in Audit Trail!')}
            />
          )}
          {(activeTab === 'workshop' || activeTab === 'returns') && (
            <WorkshopView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              branches={data.branches}
              jobCards={data.jobCards}
              scrapVault={data.scrapVault}
              partReturns={data.partReturns || []}
              manualBills={data.manualBills || []}
              parts={data.parts || []}
              returnsMode={activeTab === 'returns' ? 'only' : 'workshop'}
              onResolveOldPart={(id, statusText) => handleAction(() => apiFetch(`/api/job-cards/${id}/surrender`, { method: 'POST', portal: 'owner', body: { statusText } }), `Old part logged: ${statusText}`)}
              onAttemptCloseJob={(id) => handleAction(() => apiFetch(`/api/job-cards/${id}/close`, { method: 'POST', portal: 'owner' }), `Job Card ${id} closed!`)}
              onEditJobCard={(id, form) => handleAction(() => apiFetch(`/api/job-cards/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Job Card updated & logged in Audit Log!')}
              onDeleteJobCard={(id) => handleAction(() => apiFetch(`/api/job-cards/${id}`, { method: 'DELETE', portal: 'owner' }), 'Job Card deleted!')}
              onAddScrap={(form) => handleAction(() => apiFetch('/api/scrap', { method: 'POST', portal: 'owner', body: form }), 'Scrap item added to MongoDB!')}
              onUpdateScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Scrap price & status updated!')}
              onSellScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}/sell`, { method: 'POST', portal: 'owner', body: form }), 'Scrap sold & buyer earning recorded!')}
              onDeleteScrap={(id) => handleAction(() => apiFetch(`/api/scrap/${id}`, { method: 'DELETE', portal: 'owner' }), 'Scrap item deleted!')}
              onAddPartReturn={(form) => handleAction(() => apiFetch('/api/part-returns', { method: 'POST', portal: 'owner', body: form }), 'Part return submitted for Accountant approval!')}
              onDeletePartReturn={(id) => handleAction(() => apiFetch(`/api/part-returns/${id}`, { method: 'DELETE', portal: 'owner' }), 'Part return record deleted!')}
            />
          )}
          {activeTab === 'fuel' && (
            <FuelView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              fuelLogs={data.fuelLogs}
              onAddFuel={(form) => handleAction(() => apiFetch('/api/fuel', { method: 'POST', portal: 'owner', body: form }), 'Fuel log saved!')}
              onEditFuel={(id, form) => handleAction(() => apiFetch(`/api/fuel/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Fuel log updated!')}
              onDeleteFuel={(id) => handleAction(() => apiFetch(`/api/fuel/${id}`, { method: 'DELETE', portal: 'owner' }), 'Fuel log deleted!')}
            />
          )}
          {activeTab === 'staff' && (
            <StaffView
              users={users}
              onCreateUser={(form) => handleAction(() => apiFetch('/api/auth/users', { method: 'POST', portal: 'owner', body: form }), 'Employee login created in MongoDB!', true)}
              onUpdateUser={(id, form) => handleAction(() => apiFetch(`/api/auth/users/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Employee account updated!', true)}
              onDeleteUser={(u) => handleAction(() => apiFetch(`/api/auth/users/${u.id}`, { method: 'DELETE', portal: 'owner', body: { name: u.name, email: u.email, role: u.role } }), `Employee ${u.name} deleted permanently!`, true)}
              onToggleUser={(id) => handleAction(() => apiFetch(`/api/auth/users/${id}/toggle`, { method: 'PATCH', portal: 'owner' }), 'Staff access updated!', true)}
              onResetPassword={(id, newPassword) => handleAction(() => apiFetch(`/api/auth/users/${id}/reset-password`, { method: 'PATCH', portal: 'owner', body: { newPassword } }), 'Staff password updated!', true)}
            />
          )}
          {activeTab === 'audit' && (
            <AuditView
              t={t}
              role="owner"
              auditLog={data.auditLog}
              branchFilter={branchFilter}
              onDeleteAudit={(id) => handleAction(() => apiFetch(`/api/audit-logs/${id}`, { method: 'DELETE', portal: 'owner' }), 'Audit entry deleted!')}
            />
          )}
          {activeTab === 'checklist' && (
            <ChecklistView
              t={t}
              checklist={data.checklist}
              onToggle={(id) => handleAction(() => apiFetch(`/api/checklist/${id}/toggle`, { method: 'PATCH', portal: 'owner' }))}
            />
          )}
        </main>
      </div>

      <DailyFlashModal open={flashOpen} onClose={() => setFlashOpen(false)} summary={flashSummary} />
      <SaveCredentialsModal
        portal="owner"
        pendingCred={pendingCred}
        onClose={(saved) => {
          setPendingCred(null);
          if (saved) notify('Admin ID & Password saved for quick login!', 'success');
        }}
      />

      {toast && (
        <div className="fixed inset-x-3 bottom-4 z-50 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:max-w-sm">
          <div className={`rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${toast.tone === 'error' ? 'border-rose-300 bg-rose-700 text-white' : 'border-emerald-300 bg-emerald-800 text-white'}`}>
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}
