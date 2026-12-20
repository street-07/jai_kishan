import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Banknote,
  Building2,
  CloudOff,
  FileWarning,
  Fuel,
  Home,
  Lock,
  LogOut,
  Package,
  RefreshCw,
  Tractor,
  Wifi,
  Wrench,
} from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { UI_TEXT } from '../data/i18n';
import { SalesView } from '../components/SalesView';
import { PartsView } from '../components/PartsView';
import { BillsView } from '../components/BillsView';
import { ExpensesView } from '../components/ExpensesView';
import { WorkshopView } from '../components/WorkshopView';
import { FuelView } from '../components/FuelView';
import { NotificationsBell } from '../components/NotificationsBell';
import { Badge, Card } from '../components/UI';

// Manager does NOT see Fleet & Fuel! Office Billing available in each branch dashboard.
const ROLE_TABS = {
  manager: ['home', 'sales', 'parts', 'bills', 'expenses', 'workshop'],
  accountant: ['home', 'sales', 'parts', 'bills', 'expenses', 'workshop', 'fuel'],
  storekeeper: ['home', 'parts', 'bills', 'expenses', 'workshop'],
  mechanic: ['home', 'workshop', 'fuel', 'expenses'],
};

export function OfficeDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState(location.state?.tab || 'home');
  const [lang, setLang] = useState('english');
  const [offlineMode, setOfflineMode] = useState(false);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const t = UI_TEXT[lang];
  const allowedTabs = ROLE_TABS[user?.role] || ['home'];
  const branchScope = user?.branch === 'ALL' ? 'ALL' : user?.branch || 'HQ';

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const boot = await apiFetch('/api/bootstrap', { portal: 'office' });
      setData(boot);
      if (manual) notify('Data refreshed from MongoDB!', 'success');
    } catch (err) {
      if (err.status === 401) {
        setToken('office', null);
        navigate('/office/login', { replace: true });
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
    setToken('office', null);
    onLogout('office');
    navigate('/office/login', { replace: true });
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-sky-50 flex items-center justify-center">
        <div className="text-center space-y-2">
          <Building2 className="mx-auto h-10 w-10 text-sky-600 animate-pulse" />
          <p className="text-sm font-semibold text-slate-600">Loading Office Operations Desk...</p>
        </div>
      </div>
    );
  }

  const allNav = [
    { id: 'home', label: lang === 'hinglish' ? 'मेरा डेस्क' : 'My Desk', icon: Home },
    { id: 'sales', label: t.nav.sales, icon: Tractor },
    { id: 'parts', label: t.nav.parts, icon: Package },
    { id: 'bills', label: t.nav.bills, icon: FileWarning },
    { id: 'expenses', label: t.nav.expenses, icon: Banknote },
    { id: 'workshop', label: t.nav.workshop, icon: Wrench },
    { id: 'fuel', label: t.nav.fuel, icon: Fuel },
  ].filter((item) => allowedTabs.includes(item.id));

  const myPendingTransfers = data.transfers.filter((tr) => tr.status === 'In-Transit' && (branchScope === 'ALL' || tr.toBranch === branchScope));
  const myOpenJobs = data.jobCards.filter((jc) => jc.status === 'Open');
  const myPendingExpenses = data.expenses.filter((e) => e.status === 'Pending Owner');
  const myOfflineBills = data.manualBills.filter((b) => b.syncStatus === 'Offline Queue');

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-sky-50/50 to-emerald-50/30 text-slate-900">
      {/* Polished Sky-Emerald Operations Header — Jai Kishan Trader */}
      <header className="sticky top-0 z-30 border-b border-sky-200/80 bg-white/95 shadow-xs backdrop-blur">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-3 text-left group"
              title="Open Jai Kishan Trader Showroom"
            >
              <img
                src="/images/logo.png"
                alt="Jai Kishan Trader Logo"
                className="h-10 w-10 rounded-xl border border-emerald-200 object-cover shadow-md group-hover:scale-105 transition"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-extrabold text-slate-900 group-hover:text-emerald-700 transition">{t.officeAppName}</h1>
                  <Badge tone="blue">{user?.role?.toUpperCase()}</Badge>
                  <Badge tone="slate">Branch: {branchScope}</Badge>
                </div>
                <p className="text-[11px] text-slate-500">Logged in: {user?.name} · Owner Profit/Cost Hidden</p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {['manager', 'accountant'].includes(user?.role) && (
              <NotificationsBell
                inquiries={data.inquiries || []}
                userEmail={user?.email}
                darkTheme={false}
                onMarkRead={(id) => handleAction(() => apiFetch(`/api/inquiries/${id}/read`, { method: 'PATCH', portal: 'office' }))}
              />
            )}
            <button
              type="button"
              onClick={() => setOfflineMode(!offlineMode)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                offlineMode ? 'border-amber-400 bg-amber-100 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {offlineMode ? <CloudOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{offlineMode ? t.offlineStatus : t.onlineStatus}</span>
            </button>
            <button
              type="button"
              onClick={() => refresh(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-sky-600' : ''}`} />
              <span className="hidden sm:inline">{refreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'hinglish' ? 'english' : 'hinglish')}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-50"
            >
              {lang === 'english' ? '🌐 हिंदी' : '🌐 English'}
            </button>
            <button onClick={logout} className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>

        {/* Horizontal Tab Bar (Easy for branch phones/tablets) */}
        <div className="border-t border-slate-100 bg-sky-50/60 px-4 lg:px-6">
          <div className="mx-auto flex max-w-[1360px] gap-1 overflow-x-auto py-2">
            {allNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    active ? 'bg-sky-700 text-white shadow-sm' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  <Icon className="h-4 w-4" /> {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 py-6 lg:px-6">
        {activeTab === 'home' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-slate-900 via-sky-900 to-emerald-900 p-6 text-white shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-300">
                    Jai Kishan Trader · Branch Desk
                  </span>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-tight">Namaste, {user?.name}</h2>
                  <p className="mt-1 text-xs text-sky-100">
                    Aapke daily showroom tasks yahan hain. Saari entries seedha MongoDB Atlas me timestamp ke saath save hoti hain.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-[11px] font-semibold backdrop-blur">
                  <Lock className="h-3.5 w-3.5 text-emerald-300" /> Profit, Cost &amp; Owner Controls Locked
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4 border-l-4 border-l-sky-500 hover:shadow-md transition">
                <div className="text-xs font-semibold text-slate-500">In-Transit Stock to Verify</div>
                <div className="mt-1 text-3xl font-extrabold text-sky-700">{myPendingTransfers.length}</div>
                <p className="mt-1 text-[11px] text-slate-500">Physical count required</p>
              </Card>
              <Card className="p-4 border-l-4 border-l-slate-700 hover:shadow-md transition">
                <div className="text-xs font-semibold text-slate-500">Open Workshop Job Cards</div>
                <div className="mt-1 text-3xl font-extrabold text-slate-900">{myOpenJobs.length}</div>
                <p className="mt-1 text-[11px] text-slate-500">Old part surrender compulsory</p>
              </Card>
              <Card className="p-4 border-l-4 border-l-amber-500 hover:shadow-md transition">
                <div className="text-xs font-semibold text-slate-500">Expenses Held for Owner</div>
                <div className="mt-1 text-3xl font-extrabold text-amber-600">{myPendingExpenses.length}</div>
                <p className="mt-1 text-[11px] text-slate-500">Waiting for Owner OTP</p>
              </Card>
              <Card className="p-4 border-l-4 border-l-emerald-500 hover:shadow-md transition">
                <div className="text-xs font-semibold text-slate-500">Offline Queued Bills</div>
                <div className="mt-1 text-3xl font-extrabold text-emerald-700">{myOfflineBills.length}</div>
                <p className="mt-1 text-[11px] text-slate-500">Sync when internet returns</p>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {allNav
                .filter((n) => n.id !== 'home')
                .map((n) => {
                  const Icon = n.icon;
                  return (
                    <button
                      key={n.id}
                      onClick={() => setActiveTab(n.id)}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-sky-400 hover:shadow-md"
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">{n.label}</div>
                        <div className="text-[11px] text-slate-500">Open operational screen →</div>
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {activeTab === 'sales' && allowedTabs.includes('sales') && (
          <SalesView
            t={t}
            role={user.role}
            branchFilter={branchScope}
            sales={data.sales}
            brokers={data.brokers}
            oldTractors={data.oldTractors || []}
            onAddSale={(form) => handleAction(() => apiFetch('/api/sales', { method: 'POST', portal: 'office', body: form }), 'Deal submitted to Owner system!')}
            onAttemptGatePass={(id) => handleAction(() => apiFetch(`/api/sales/${id}/gate-pass`, { method: 'POST', portal: 'office' }), `Gate Pass issued for ${id}!`)}
            onFixInsuranceCode={(id) => handleAction(() => apiFetch(`/api/sales/${id}/fix-insurance`, { method: 'POST', portal: 'office' }), `Updated ${id} to Showroom MISP code!`)}
            onReconcileBank={() => handleAction(() => apiFetch('/api/sales/reconcile-bank', { method: 'POST', portal: 'office' }), 'Bank credits matched!')}
            onOpenCustomer={(id) => navigate(`/office/sales/${id}`)}
            onOpenOldTractors={() => navigate('/office/old-tractors')}
          />
        )}

        {activeTab === 'parts' && allowedTabs.includes('parts') && (
          <PartsView
            t={t}
            role={user.role}
            parts={data.parts}
            transfers={data.transfers}
            onDispatchTransfer={(form) => handleAction(() => apiFetch('/api/transfers', { method: 'POST', portal: 'office', body: form }), 'Stock dispatched!')}
            onReceiveTransfer={(id, qtyReceived) => handleAction(() => apiFetch(`/api/transfers/${id}/receive`, { method: 'POST', portal: 'office', body: { qtyReceived } }), 'Arrival verified!')}
            onAddPart={(form) => handleAction(() => apiFetch('/api/parts', { method: 'POST', portal: 'office', body: form }), 'New spare part added to MongoDB!')}
          />
        )}

        {activeTab === 'bills' && allowedTabs.includes('bills') && (
          <BillsView
            t={t}
            role={user.role}
            branchFilter={branchScope}
            branches={data.branches}
            expenses={data.expenses}
            billBooks={data.billBooks}
            manualBills={data.manualBills}
            parts={data.parts}
            offlineMode={offlineMode}
            onAddManualBill={(form) => handleAction(() => apiFetch('/api/manual-bills', { method: 'POST', portal: 'office', body: { ...form, offlineMode } }), offlineMode ? 'Saved to Offline Queue!' : 'Bill saved & branch stock updated!')}
            onSyncOffline={() => handleAction(() => apiFetch('/api/manual-bills/sync', { method: 'POST', portal: 'office' }), 'Synced offline bills!')}
            onPayBillDue={(id, amount, paymentMode) => handleAction(() => apiFetch(`/api/manual-bills/${id}/pay`, { method: 'PATCH', portal: 'office', body: { amount, paymentMode } }), 'Bill payment collected!')}
            onCashRollover={(mode) => handleAction(() => apiFetch('/api/cash/rollover', { method: 'POST', portal: 'office', body: { mode } }), mode === 'opening_8am' ? '8:00 AM Opening Balance updated!' : '8:00 PM Closing Balance locked!')}
          />
        )}

        {activeTab === 'expenses' && allowedTabs.includes('expenses') && (
          <ExpensesView
            t={t}
            role={user.role}
            branchFilter={branchScope}
            branches={data.branches}
            expenses={data.expenses}
            onAddExpense={(form) => handleAction(() => apiFetch('/api/expenses', { method: 'POST', portal: 'office', body: form }), 'Expense submitted & checked!')}
          />
        )}

        {activeTab === 'workshop' && allowedTabs.includes('workshop') && (
          <WorkshopView
            t={t}
            branchFilter={branchScope}
            branches={data.branches}
            jobCards={data.jobCards}
            scrapVault={data.scrapVault}
            onResolveOldPart={(id, statusText) => handleAction(() => apiFetch(`/api/job-cards/${id}/surrender`, { method: 'POST', portal: 'office', body: { statusText } }), `Old part logged: ${statusText}`)}
            onAttemptCloseJob={(id) => handleAction(() => apiFetch(`/api/job-cards/${id}/close`, { method: 'POST', portal: 'office' }), `Job Card ${id} closed!`)}
            onAddScrap={(form) => handleAction(() => apiFetch('/api/scrap', { method: 'POST', portal: 'office', body: form }), 'Scrap item added for branch!')}
            onUpdateScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}`, { method: 'PATCH', portal: 'office', body: form }), 'Scrap price & status updated!')}
            onSellScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}/sell`, { method: 'POST', portal: 'office', body: form }), 'Scrap sold & buyer earning recorded!')}
          />
        )}

        {activeTab === 'fuel' && allowedTabs.includes('fuel') && (
          <FuelView
            t={t}
            role={user.role}
            branchFilter={branchScope}
            fuelLogs={data.fuelLogs}
            onAddFuel={(form) => handleAction(() => apiFetch('/api/fuel', { method: 'POST', portal: 'office', body: form }), 'Fuel log saved!')}
            onEditFuel={(id, form) => handleAction(() => apiFetch(`/api/fuel/${id}`, { method: 'PATCH', portal: 'office', body: form }), 'Fuel log updated!')}
          />
        )}
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div className={`rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${toast.tone === 'error' ? 'border-rose-300 bg-rose-700 text-white' : 'border-sky-300 bg-sky-800 text-white'}`}>
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}
