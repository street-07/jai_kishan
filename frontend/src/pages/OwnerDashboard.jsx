import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Banknote,
  BookOpenCheck,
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
  ShieldCheck,
  Tractor,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { UI_TEXT } from '../data/i18n';
import { DashboardView } from '../components/DashboardView';
import { SalesView } from '../components/SalesView';
import { PartsView } from '../components/PartsView';
import { BillsView } from '../components/BillsView';
import { ExpensesView } from '../components/ExpensesView';
import { WorkshopView } from '../components/WorkshopView';
import { FuelView } from '../components/FuelView';
import { AuditView } from '../components/AuditView';
import { ChecklistView } from '../components/ChecklistView';
import { StaffView } from '../components/StaffView';
import { DailyFlashModal } from '../components/DailyFlashModal';
import { NotificationsBell } from '../components/NotificationsBell';
import { Badge } from '../components/UI';

export function OwnerDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState(location.state?.tab || 'dashboard');
  const [lang, setLang] = useState('english');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [flashOpen, setFlashOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const t = UI_TEXT[lang];

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [boot, usersRes] = await Promise.all([
        apiFetch('/api/bootstrap', { portal: 'owner' }),
        apiFetch('/api/auth/users', { portal: 'owner' }),
      ]);
      setData(boot);
      setUsers(usersRes.users || []);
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
  }, [navigate]);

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
        .reduce((s, m) => s + m.billedAmount, 0);
      out[b.id] = Math.max(0, b.openingCash - approvedExp + cashBills);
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

  const handleAction = async (fn, successMsg) => {
    try {
      const res = await fn();
      await refresh();
      if (res?.alert) notify(res.alert, 'error');
      else if (successMsg) notify(successMsg, 'success');
      return true;
    } catch (err) {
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

  const navItems = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'sales', label: t.nav.sales, icon: Tractor },
    { id: 'parts', label: t.nav.parts, icon: Package },
    { id: 'bills', label: t.nav.bills, icon: FileWarning },
    { id: 'expenses', label: t.nav.expenses, icon: Banknote },
    { id: 'workshop', label: t.nav.workshop, icon: Wrench },
    { id: 'fuel', label: t.nav.fuel, icon: Fuel },
    { id: 'staff', label: t.nav.staff, icon: Users },
    { id: 'audit', label: t.nav.audit, icon: BookOpenCheck },
    { id: 'checklist', label: t.nav.checklist, icon: CheckSquare },
  ];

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
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-emerald-50/30 to-slate-100 text-slate-900">
      {/* Executive Dark Header — Jai Kishan Trader */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 text-white border-b border-emerald-800/60 shadow-lg backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="rounded-lg border border-slate-700 p-2 lg:hidden">
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-3 text-left group"
              title="Open Jai Kishan Trader Showroom"
            >
              <img
                src="/images/logo.png"
                alt="Jai Kishan Trader Logo"
                className="h-10 w-10 rounded-xl border border-yellow-400/40 object-cover shadow-lg group-hover:scale-105 transition"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-extrabold tracking-tight group-hover:text-yellow-300 transition">{t.appName}</h1>
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Database className="h-3 w-3" /> MongoDB Atlas
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">Signed in: {user?.name} · {t.appSubtitle}</p>
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <option value="ALL">{t.allBranches}</option>
              {data.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.short}</option>
              ))}
            </select>
            <NotificationsBell
              inquiries={data.inquiries || []}
              userEmail={user?.email}
              darkTheme={true}
              onMarkRead={(id) => handleAction(() => apiFetch(`/api/inquiries/${id}/read`, { method: 'PATCH', portal: 'owner' }))}
            />
            <button
              type="button"
              onClick={() => refresh(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:text-white disabled:opacity-60"
              title="Refresh from MongoDB"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
              <span className="hidden sm:inline">{refreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'hinglish' ? 'english' : 'hinglish')}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-slate-800"
            >
              {lang === 'english' ? '🌐 हिंदी' : '🌐 English'}
            </button>
            <button onClick={() => setFlashOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
              <MessageSquare className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t.dailyFlash}</span>
            </button>
            <button onClick={logout} className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/60 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900">
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 py-6 lg:px-6">
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav className="sticky top-24 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-400' : ''}`} />
                    {item.label}
                  </span>
                  {item.id === 'dashboard' && data.redFlags.length > 0 && (
                    <Badge tone="red">{data.redFlags.length}</Badge>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 bg-slate-900/60 lg:hidden" onClick={() => setMobileMenuOpen(false)}>
            <div className="h-full w-64 bg-slate-950 p-4 text-white" onClick={(e) => e.stopPropagation()}>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button key={item.id} onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); }} className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${activeTab === item.id ? 'bg-emerald-600 text-white' : 'text-slate-300'}`}>
                      <Icon className="h-4 w-4" /> {item.label}
                    </button>
                  );
                })}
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
              onOpenCustomer={(id) => navigate(`/owner/sales/${id}`)}
              onOpenOldTractors={() => navigate('/owner/old-tractors')}
            />
          )}
          {activeTab === 'parts' && (
            <PartsView
              t={t}
              role="owner"
              parts={data.parts}
              transfers={data.transfers}
              onDispatchTransfer={(form) => handleAction(() => apiFetch('/api/transfers', { method: 'POST', portal: 'owner', body: form }), 'Dispatched & locked In-Transit!')}
              onReceiveTransfer={(id, qtyReceived) => handleAction(() => apiFetch(`/api/transfers/${id}/receive`, { method: 'POST', portal: 'owner', body: { qtyReceived } }), 'Arrival count verified!')}
              onAddPart={(form) => handleAction(() => apiFetch('/api/parts', { method: 'POST', portal: 'owner', body: form }), 'New spare part added to MongoDB!')}
              onDeletePart={(sku) => handleAction(() => apiFetch(`/api/parts/${sku}`, { method: 'DELETE', portal: 'owner' }), 'Spare part deleted!')}
              onDeleteTransfer={(id) => handleAction(() => apiFetch(`/api/transfers/${id}`, { method: 'DELETE', portal: 'owner' }), 'Stock transfer deleted!')}
            />
          )}
          {activeTab === 'bills' && (
            <BillsView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              branches={data.branches}
              expenses={data.expenses}
              billBooks={data.billBooks}
              manualBills={data.manualBills}
              parts={data.parts}
              offlineMode={false}
              onAddManualBill={(form) => handleAction(() => apiFetch('/api/manual-bills', { method: 'POST', portal: 'owner', body: form }), 'Bill saved & branch stock updated!')}
              onSyncOffline={() => handleAction(() => apiFetch('/api/manual-bills/sync', { method: 'POST', portal: 'owner' }), 'Synced offline bills!')}
              onPayBillDue={(id, amount, paymentMode) => handleAction(() => apiFetch(`/api/manual-bills/${id}/pay`, { method: 'PATCH', portal: 'owner', body: { amount, paymentMode } }), 'Bill payment collected!')}
              onDeleteBill={(id) => handleAction(() => apiFetch(`/api/manual-bills/${id}`, { method: 'DELETE', portal: 'owner' }), 'Bill deleted & branch stock restored!')}
              onCashRollover={(mode) => handleAction(() => apiFetch('/api/cash/rollover', { method: 'POST', portal: 'owner', body: { mode } }), mode === 'opening_8am' ? '8:00 AM Opening Balance updated!' : '8:00 PM Closing Balance locked!')}
            />
          )}
          {activeTab === 'expenses' && (
            <ExpensesView
              t={t}
              role="owner"
              branchFilter={branchFilter}
              branches={data.branches}
              expenses={data.expenses}
              onAddExpense={(form) => handleAction(() => apiFetch('/api/expenses', { method: 'POST', portal: 'owner', body: form }), 'Expense saved & fraud-checked!')}
              onDeleteExpense={(id) => handleAction(() => apiFetch(`/api/expenses/${id}`, { method: 'DELETE', portal: 'owner' }), 'Expense deleted & logged in Audit Trail!')}
            />
          )}
          {activeTab === 'workshop' && (
            <WorkshopView
              t={t}
              branchFilter={branchFilter}
              branches={data.branches}
              jobCards={data.jobCards}
              scrapVault={data.scrapVault}
              onResolveOldPart={(id, statusText) => handleAction(() => apiFetch(`/api/job-cards/${id}/surrender`, { method: 'POST', portal: 'owner', body: { statusText } }), `Old part logged: ${statusText}`)}
              onAttemptCloseJob={(id) => handleAction(() => apiFetch(`/api/job-cards/${id}/close`, { method: 'POST', portal: 'owner' }), `Job Card ${id} closed!`)}
              onAddScrap={(form) => handleAction(() => apiFetch('/api/scrap', { method: 'POST', portal: 'owner', body: form }), 'Scrap item added to MongoDB!')}
              onUpdateScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}`, { method: 'PATCH', portal: 'owner', body: form }), 'Scrap price & status updated!')}
              onSellScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}/sell`, { method: 'POST', portal: 'owner', body: form }), 'Scrap sold & buyer earning recorded!')}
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
            />
          )}
          {activeTab === 'staff' && (
            <StaffView
              users={users}
              onCreateUser={(form) => handleAction(() => apiFetch('/api/auth/users', { method: 'POST', portal: 'owner', body: form }), 'Office staff account created in MongoDB!')}
              onToggleUser={(id) => handleAction(() => apiFetch(`/api/auth/users/${id}/toggle`, { method: 'PATCH', portal: 'owner' }), 'Staff access updated!')}
            />
          )}
          {activeTab === 'audit' && <AuditView t={t} auditLog={data.auditLog} branchFilter={branchFilter} />}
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

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div className={`rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${toast.tone === 'error' ? 'border-rose-300 bg-rose-700 text-white' : 'border-emerald-300 bg-emerald-800 text-white'}`}>
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}
