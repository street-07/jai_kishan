import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Banknote,
  Bell,
  Building2,
  CalendarClock,
  CloudOff,
  FileWarning,
  Fuel,
  Home,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  Send,
  Tractor,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';
import { apiFetch, getCachedBootstrap, setCachedBootstrap, setToken } from '../api';
import { UI_TEXT } from '../data/i18n';
import { SalesView } from '../components/SalesView';
import { PartsView } from '../components/PartsView';
import { BillsView } from '../components/BillsView';
import { InstallmentExpiryView } from '../components/InstallmentExpiryView';
import { ExpensesView } from '../components/ExpensesView';
import { WorkshopView } from '../components/WorkshopView';
import { FuelView } from '../components/FuelView';
import { StaffDetailsView } from '../components/StaffDetailsView';
import { NotificationsBell } from '../components/NotificationsBell';
import { SupportInquiriesView } from '../components/SupportInquiriesView';
import { AccountantEnquiryForm } from '../components/AccountantEnquiryForm';
import { OfficeRoleHome } from '../components/OfficeRoleHome';
import { SaveCredentialsModal } from '../components/SaveCredentialsModal';
import { ThemeToggle } from '../components/ThemeToggle';
import { Badge } from '../components/UI';
import { consumePendingSavePrompt } from '../utils/credentialStore';
import { useSwipeBack } from '../utils/useSwipeBack';

// Manager gets Installment Expiry & Staff Detail below Bills (no Fuel). Parts Manager has NO Expenses/Cash/Amounts!
// All office operational roles get dedicated Return Parts tab right next to Workshop & Scrap.
const ROLE_TABS = {
  manager: ['home', 'sales', 'parts', 'bills', 'installments', 'staff-details', 'expenses', 'workshop', 'returns'],
  accountant: ['home', 'sales', 'parts', 'bills', 'expenses', 'workshop', 'returns', 'fuel', 'send-enquiry'],
  storekeeper: ['home', 'parts', 'bills', 'expenses', 'workshop', 'returns'],
  parts_manager: ['home', 'parts', 'bills', 'workshop', 'returns'],
  customer_support: ['home', 'notifications', 'installments'],
  mechanic: ['home', 'workshop', 'fuel', 'expenses'],
};

export function OfficeDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const swipeHandlers = useSwipeBack();
  const [data, setData] = useState(() => getCachedBootstrap('office'));
  const [activeTab, setActiveTabState] = [
    searchParams.get('tab') || location.state?.tab || 'home',
    useCallback(
      (tabId) => {
        const cur = searchParams.get('tab') || location.state?.tab || 'home';
        if (tabId !== cur) setSearchParams({ tab: tabId });
      },
      [searchParams, location.state?.tab, setSearchParams]
    ),
  ];
  const setActiveTab = setActiveTabState;
  const [lang, setLang] = useState('english');
  const [offlineMode, setOfflineMode] = useState(false);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(() => !getCachedBootstrap('office'));
  const [refreshing, setRefreshing] = useState(false);
  const [pendingCred, setPendingCred] = useState(() => consumePendingSavePrompt('office'));

  const t = UI_TEXT[lang];
  const allowedTabs = ROLE_TABS[user?.role] || ['home'];
  const branchScope = user?.role === 'accountant' || user?.branch === 'ALL' ? 'ALL' : user?.branch || 'HQ';

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const boot = await apiFetch('/api/bootstrap', { portal: 'office' });
      setData(boot);
      setCachedBootstrap('office', boot);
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
      else if (successMsg) {
        const msg = typeof successMsg === 'function' ? successMsg(res) : successMsg;
        if (msg) notify(msg, 'success');
      }
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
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
    { id: 'notifications', label: lang === 'hinglish' ? 'पूछताछ सूचना' : 'Enquiry Notifications', icon: Bell },
    { id: 'sales', label: t.nav.sales, icon: Tractor },
    { id: 'parts', label: t.nav.parts, icon: Package },
    { id: 'bills', label: t.nav.bills, icon: FileWarning },
    { id: 'installments', label: lang === 'hinglish' ? 'किस्त समाप्ति' : 'Installment Expiry', icon: CalendarClock },
    { id: 'staff-details', label: lang === 'hinglish' ? 'स्टाफ विवरण' : 'Staff Detail', icon: Users },
    { id: 'expenses', label: t.nav.expenses, icon: Banknote },
    { id: 'workshop', label: t.nav.workshop, icon: Wrench },
    { id: 'returns', label: lang === 'hinglish' ? 'पार्ट्स वापसी' : 'Return Parts', icon: RotateCcw },
    { id: 'fuel', label: t.nav.fuel, icon: Fuel },
  ].filter((item) => allowedTabs.includes(item.id));

  const todayStr = new Date().toISOString().slice(0, 10);
  const unreadInquiriesCount = (data.inquiries || []).filter(
    (i) => !(i.readBy || []).includes(user?.email)
  ).length;
  const expiredInstallmentsCount = (data.installmentReminders || []).filter(
    (r) => r.status !== 'Cleared' && r.nextInstallmentDate <= todayStr
  ).length;
  const inTransitCount = data.transfers.filter((tr) => tr.status === 'In-Transit' && (branchScope === 'ALL' || tr.toBranch === branchScope)).length;
  const pendingBillsCount = user?.role === 'accountant'
    ? data.manualBills.filter(
        (b) =>
          (b.approvalStatus || 'Approved') === 'Pending' ||
          (b.dueCollections || []).some((dc) => dc.approvalStatus === 'Pending')
      ).length
    : 0;
  const pendingExpensesCount = user?.role === 'accountant'
    ? data.expenses.filter((e) => e.status === 'Pending').length
    : 0;
  const pendingReturnsCount = user?.role === 'accountant'
    ? (data.partReturns || []).filter((r) => r.approvalStatus === 'Pending').length
    : 0;
  const pendingInstallmentApprovalsCount = user?.role === 'accountant'
    ? data.sales.reduce((sum, s) => sum + (s.payments || []).filter((p) => p.approvalStatus === 'Pending').length, 0)
    : 0;

  return (
    <div {...swipeHandlers} className="min-h-screen bg-gradient-to-br from-slate-100 via-sky-50/50 to-emerald-50/30 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 dark:text-slate-100">
      {/* Polished Sky-Emerald Operations Header — Jai Kisan Traders */}
      <header className="sticky top-0 z-30 border-b border-sky-200/80 bg-white/95 shadow-xs backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => navigate('/')}
              className="flex min-w-0 items-center gap-2.5 sm:gap-3 text-left group"
              title="Open Jai Kisan Traders Showroom"
            >
              <img
                src="/images/logo.png"
                alt="Jai Kisan Traders Logo"
                className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl border border-emerald-200 bg-white p-0.5 object-contain shadow-md group-hover:scale-105 transition"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="truncate text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-emerald-700 transition">{t.officeAppName}</h1>
                  <Badge tone="blue">{user?.role?.toUpperCase()}</Badge>
                  <Badge tone="slate">Branch: {branchScope}</Badge>
                </div>
                <p className="truncate text-[11px] text-slate-500">Logged in: {user?.name}</p>
              </div>
            </button>
          </div>

          <div className="flex w-full sm:w-auto flex-wrap items-center justify-between sm:justify-end gap-2">
            {/* Sync & Utility Controls */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-1.5 py-1 dark:border-slate-700 dark:bg-slate-800/60">
              {['manager', 'customer_support'].includes(user?.role) && (
                <NotificationsBell
                  inquiries={data.inquiries || []}
                  redFlags={user?.role === 'manager' ? data.redFlags || [] : []}
                  userEmail={user?.email}
                  darkTheme={false}
                  onMarkRead={(id) => handleAction(() => apiFetch(`/api/inquiries/${id}/read`, { method: 'PATCH', portal: 'office' }))}
                  onDismissAlert={(flag) =>
                    handleAction(
                      () =>
                        apiFetch('/api/alerts/dismiss', {
                          method: 'POST',
                          portal: 'office',
                          body: { alertKey: flag.key, text: flag.text, branch: flag.branch },
                        }),
                      'Alert deleted!'
                    )
                  }
                  onOpenAlertTab={(tabId) => setActiveTab(tabId)}
                />
              )}
              {user?.role === 'accountant' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('send-enquiry')}
                  title="Send Enquiry to Customer Support"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    activeTab === 'send-enquiry'
                      ? 'border-sky-600 bg-sky-700 text-white shadow-xs'
                      : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300'
                  }`}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{lang === 'hinglish' ? 'पूछताछ भेजें' : 'Send Enquiry'}</span>
                </button>
              )}
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setOfflineMode(!offlineMode)}
                title="Toggle Offline Bill Queue Mode"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition ${offlineMode ? 'border-amber-400 bg-amber-100 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
              >
                {offlineMode ? <CloudOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                <span className="hidden md:inline">{offlineMode ? t.offlineStatus : t.onlineStatus}</span>
              </button>
              <button
                type="button"
                onClick={() => refresh(true)}
                disabled={refreshing}
                title="Refresh from MongoDB"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white disabled:opacity-60 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-sky-600' : ''}`} />
                <span className="hidden md:inline">{refreshing ? 'Syncing...' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLang(lang === 'hinglish' ? 'english' : 'hinglish')}
                title="Switch Language"
                className="rounded-lg px-2 py-1 text-xs font-bold text-sky-800 hover:bg-white dark:text-sky-300 dark:hover:bg-slate-700"
              >
                {lang === 'english' ? '🌐 हिंदी' : '🌐 EN'}
              </button>
            </div>

            <button onClick={logout} className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
              <LogOut className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Horizontal Tab Bar (Easy for branch phones/tablets) */}
        <div className="border-t border-slate-100 bg-sky-50/60 px-2.5 sm:px-4 lg:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex max-w-[1360px] gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-2">
            {allNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const count =
                item.id === 'notifications'
                  ? unreadInquiriesCount
                  : item.id === 'installments'
                  ? expiredInstallmentsCount
                  : item.id === 'parts'
                  ? inTransitCount
                  : item.id === 'sales'
                  ? pendingInstallmentApprovalsCount
                  : item.id === 'bills'
                  ? pendingBillsCount
                  : item.id === 'expenses'
                  ? pendingExpensesCount
                  : item.id === 'returns'
                  ? pendingReturnsCount
                  : 0;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${active ? 'bg-sky-700 text-white shadow-sm dark:bg-sky-600' : 'text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                >
                  <Icon className="h-4 w-4" /> {item.label}
                  {count > 0 && (
                    <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      item.id === 'installments'
                        ? 'bg-rose-600 text-white'
                        : active
                        ? 'bg-white/25 text-white'
                        : 'bg-amber-500 text-white'
                    }`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-3 py-4 sm:px-4 sm:py-6 lg:px-6">
        {activeTab === 'home' && (
          <OfficeRoleHome
            user={user}
            data={data}
            branchScope={branchScope}
            allNav={allNav}
            onNavigateTab={setActiveTab}
            onOpenCustomer={(id) => navigate(`/office/sales/${id}`)}
            onOpenOldTractors={() => navigate('/office/old-tractors')}
            onMarkReadInquiry={(id) => handleAction(() => apiFetch(`/api/inquiries/${id}/read`, { method: 'PATCH', portal: 'office' }), 'Enquiry marked as read!')}
            onSendEnquiry={(form) => handleAction(() => apiFetch('/api/inquiries', { method: 'POST', portal: 'office', body: form }), 'Enquiry sent to Customer Support!')}
          />
        )}

        {activeTab === 'send-enquiry' && allowedTabs.includes('send-enquiry') && (
          <AccountantEnquiryForm
            inquiries={data.inquiries || []}
            onSendEnquiry={(form) => handleAction(() => apiFetch('/api/inquiries', { method: 'POST', portal: 'office', body: form }), 'Enquiry sent to Customer Support!')}
          />
        )}

        {activeTab === 'notifications' && allowedTabs.includes('notifications') && (
          <SupportInquiriesView
            inquiries={data.inquiries || []}
            userEmail={user?.email}
            salesmanNames={data.salesmanNames || []}
            onMarkRead={(id) => handleAction(() => apiFetch(`/api/inquiries/${id}/read`, { method: 'PATCH', portal: 'office' }), 'Enquiry marked as read!')}
            onDelete={(id) => handleAction(() => apiFetch(`/api/inquiries/${id}`, { method: 'DELETE', portal: 'office' }), 'Customer enquiry deleted!')}
            onAddFollowUp={(inqId, form) => handleAction(() => apiFetch(`/api/inquiries/${inqId}/follow-ups`, { method: 'POST', portal: 'office', body: form }), 'Follow-up comment & forward details saved!')}
            onEditFollowUp={(inqId, fuId, form) => handleAction(() => apiFetch(`/api/inquiries/${inqId}/follow-ups/${fuId}`, { method: 'PATCH', portal: 'office', body: form }), 'Follow-up comment updated!')}
            onDeleteFollowUp={(inqId, fuId) => handleAction(() => apiFetch(`/api/inquiries/${inqId}/follow-ups/${fuId}`, { method: 'DELETE', portal: 'office' }), 'Follow-up comment deleted!')}
          />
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
            onEditComment={(saleId, commentId, text) => handleAction(() => apiFetch(`/api/sales/${saleId}/comments/${commentId}`, { method: 'PATCH', portal: 'office', body: { text } }), 'Comment updated!')}
            onDeleteComment={(saleId, commentId) => handleAction(() => apiFetch(`/api/sales/${saleId}/comments/${commentId}`, { method: 'DELETE', portal: 'office' }), 'Comment deleted!')}
            onApprovePayment={(saleId, paymentId, decision) => handleAction(() => apiFetch(`/api/sales/${saleId}/payments/${paymentId}/approve`, { method: 'PATCH', portal: 'office', body: { decision } }), `Installment payment ${decision.toLowerCase()} by Accountant!`)}
            onOpenCustomer={(id) => navigate(`/office/sales/${id}`)}
            onOpenOldTractors={() => navigate('/office/old-tractors')}
          />
        )}

        {activeTab === 'parts' && allowedTabs.includes('parts') && (
          <PartsView
            t={t}
            role={user.role}
            userBranch={user?.branch || branchScope}
            userName={user?.name}
            parts={data.parts}
            transfers={data.transfers}
            lastPartUpload={data.lastPartUpload}
            onUndoBulkUpload={
              user?.role === 'parts_manager'
                ? (batch) =>
                    handleAction(
                      () => apiFetch('/api/parts/bulk/undo', { method: 'POST', portal: 'office', body: batch }),
                      (res) =>
                        `Bulk upload undone! Restored ${res?.restoredCount || 0} existing parts & removed ${res?.deletedCount || 0} new parts.`
                    )
                : undefined
            }
            onDispatchTransfer={(form) => {
              const isBatch = Array.isArray(form?.items);
              const skipConfirm = Boolean(form?._alreadyConfirmed);
              return handleAction(
                () =>
                  apiFetch(isBatch ? '/api/transfers/batch' : '/api/transfers', {
                    method: 'POST',
                    portal: 'office',
                    body: form,
                    skipConfirm,
                  }),
                (res) =>
                  isBatch
                    ? `Dispatched ${res?.count || form.items.length} parts (${res?.totalQty || ''} pcs) under Challan ${res?.batchId || ''}!`
                    : 'Stock dispatched!'
              );
            }}
            onReceiveTransfer={(id, payload) =>
              handleAction(
                () =>
                  apiFetch(`/api/transfers/${id}/receive`, {
                    method: 'POST',
                    portal: 'office',
                    body: typeof payload === 'object' ? payload : { qtyReceived: payload },
                  }),
                'Arrival verified!'
              )
            }
            onAddPart={(form) => handleAction(() => apiFetch('/api/parts', { method: 'POST', portal: 'office', body: form }), 'New spare part added to MongoDB!')}
            onReceiveCompanyTransit={(sku, body) => handleAction(() => apiFetch(`/api/parts/${encodeURIComponent(sku)}/receive-transit`, { method: 'POST', portal: 'office', body }), body?.addToStock === false ? 'Company In-Transit cleared!' : `Company stock received into ${body?.branch}!`)}
            onBulkImportParts={
              user?.role === 'parts_manager'
                ? (payload) =>
                    handleAction(
                      () => apiFetch('/api/parts/bulk', { method: 'POST', portal: 'office', body: payload }),
                      (res) => {
                        const changed = Number(res?.stockChangedCount || 0);
                        const ins = Number(res?.inserted || 0);
                        const upd = Number(res?.updated || 0);
                        if (ins === 0 && changed === 0 && upd > 0) {
                          return `Bulk upload (${res?.targetBranch || 'Stock'}): ${upd} parts checked — stock numbers pehle se same hain (0 changed).`;
                        }
                        return `Bulk upload (${res?.targetBranch || 'Stock'}): ${ins} new added, ${changed} stock changed (${upd} matched)!`;
                      }
                    )
                : undefined
            }
            onEditPart={(sku, form) => handleAction(() => apiFetch(`/api/parts/${encodeURIComponent(sku)}`, { method: 'PATCH', portal: 'office', body: form }), `Spare part ${sku} updated!`)}
            onDeletePart={(sku) => handleAction(() => apiFetch(`/api/parts/${sku}`, { method: 'DELETE', portal: 'office' }), 'Spare part deleted!')}
            onDeleteTransfer={(id) => handleAction(() => apiFetch(`/api/transfers/${id}`, { method: 'DELETE', portal: 'office' }), 'Stock transfer deleted!')}
            onOpenPart={(sku) => navigate(`/office/parts/${encodeURIComponent(sku)}`)}
          />
        )}

        {activeTab === 'bills' && allowedTabs.includes('bills') && (
          <BillsView
            t={t}
            role={user.role}
            branchFilter={branchScope}
            branches={data.branches}
            expenses={data.expenses}
            partReturns={data.partReturns || []}
            billBooks={data.billBooks}
            manualBills={data.manualBills}
            parts={data.parts}
            offlineMode={offlineMode}
            onAddManualBill={(form) =>
              handleAction(
                () =>
                  apiFetch('/api/manual-bills', {
                    method: 'POST',
                    portal: 'office',
                    body: { ...form, offlineMode },
                    skipConfirm: Boolean(form?._alreadyConfirmed),
                  }),
                offlineMode ? 'Saved to Offline Queue!' : 'Bill saved (stock deducts on Accountant approval)!'
              )
            }
            onEditBill={(id, form) => handleAction(() => apiFetch(`/api/manual-bills/${id}`, { method: 'PATCH', portal: 'office', body: form }), 'Bill updated & logged in Audit Log!')}
            onSyncOffline={() => handleAction(() => apiFetch('/api/manual-bills/sync', { method: 'POST', portal: 'office' }), 'Synced offline bills!')}
            onPayBillDue={(id, amount, paymentMode) => handleAction(() => apiFetch(`/api/manual-bills/${id}/pay`, { method: 'PATCH', portal: 'office', body: { amount, paymentMode } }), 'Due collection submitted for Accountant approval!')}
            onApproveBill={(id, decision) => handleAction(() => apiFetch(`/api/manual-bills/${id}/approve`, { method: 'PATCH', portal: 'office', body: { decision } }), `Bill ${decision.toLowerCase()} by Accountant!`)}
            onApproveDueCollection={(id, collId, decision) => handleAction(() => apiFetch(`/api/manual-bills/${id}/due-collections/${collId}/approve`, { method: 'PATCH', portal: 'office', body: { decision } }), `Due collection ${decision.toLowerCase()} by Accountant!`)}
            onDeleteBill={(id) => handleAction(() => apiFetch(`/api/manual-bills/${id}`, { method: 'DELETE', portal: 'office' }), 'Bill deleted!')}
            onCashRollover={(mode) => handleAction(() => apiFetch('/api/cash/rollover', { method: 'POST', portal: 'office', body: { mode } }), mode === 'opening_8am' ? '8:00 AM Opening Balance updated!' : '8:00 PM Closing Balance locked!')}
          />
        )}

        {activeTab === 'installments' && allowedTabs.includes('installments') && (
          <InstallmentExpiryView
            role={user.role}
            branchFilter={branchScope}
            sales={data.sales}
            installmentReminders={data.installmentReminders || []}
            onAddInstallment={(form) => handleAction(() => apiFetch('/api/installments', { method: 'POST', portal: 'office', body: form }), 'Next installment schedule saved!')}
            onUpdateInstallment={(id, form) => handleAction(() => apiFetch(`/api/installments/${id}`, { method: 'PATCH', portal: 'office', body: form }), 'Installment reminder updated!')}
            onDeleteInstallment={(id) => handleAction(() => apiFetch(`/api/installments/${id}`, { method: 'DELETE', portal: 'office' }), 'Installment reminder deleted!')}
          />
        )}

        {activeTab === 'staff-details' && allowedTabs.includes('staff-details') && (
          <StaffDetailsView
            role={user.role}
            branchFilter={branchScope}
            sales={data.sales}
            staffProfiles={data.staffProfiles || []}
            staffUsers={data.staffUsers || []}
            onSaveStaffProfile={(form) => handleAction(() => apiFetch('/api/staff-details', { method: 'POST', portal: 'office', body: form }), 'Staff detail & salary saved!')}
            onAddStaffPayout={(id, form) => handleAction(() => apiFetch(`/api/staff-details/${id}/payout`, { method: 'POST', portal: 'office', body: form }), 'Staff payout recorded!')}
            onDeleteStaff={(st) => handleAction(() => apiFetch(`/api/staff-details/${encodeURIComponent(st.id)}`, { method: 'DELETE', portal: 'office', body: { name: st.name, empCode: st.empCode, email: st.email } }), `Staff record ${st.name} deleted!`)}
            onDeleteStaffPayout={(id, payoutId) => handleAction(() => apiFetch(`/api/staff-details/${encodeURIComponent(id)}/payout/${payoutId}`, { method: 'DELETE', portal: 'office' }), 'Payout deleted!')}
            onOpenCustomer={(id) => navigate(`/office/sales/${id}`)}
            onOpenStaff={(staffId) => navigate(`/office/staff/${encodeURIComponent(staffId)}`)}
          />
        )}

        {activeTab === 'expenses' && allowedTabs.includes('expenses') && (
          <ExpensesView
            t={t}
            role={user.role}
            branchFilter={branchScope}
            branches={data.branches}
            expenses={data.expenses}
            staffProfiles={data.staffProfiles || []}
            staffUsers={data.staffUsers || []}
            sales={data.sales || []}
            brokers={data.brokers || []}
            onAddExpense={(form) =>
              handleAction(
                () => apiFetch('/api/expenses', { method: 'POST', portal: 'office', body: form }),
                user?.role === 'accountant'
                  ? 'Expense recorded, approved & synced!'
                  : 'Expense submitted for Accountant approval!'
              )
            }
            onEditExpense={(id, form) => handleAction(() => apiFetch(`/api/expenses/${id}`, { method: 'PATCH', portal: 'office', body: form }), 'Expense updated & logged in Audit Log!')}
            onApproveExpense={(id, decision) => handleAction(() => apiFetch(`/api/expenses/${id}/approve`, { method: 'PATCH', portal: 'office', body: { decision } }), `Expense ${decision.toLowerCase()} by Accountant!`)}
            onDeleteExpense={(id) => handleAction(() => apiFetch(`/api/expenses/${id}`, { method: 'DELETE', portal: 'office' }), 'Expense deleted & logged in Audit Trail!')}
          />
        )}

        {(activeTab === 'workshop' || activeTab === 'returns') && allowedTabs.includes(activeTab) && (
          <WorkshopView
            t={t}
            role={user.role}
            branchFilter={branchScope}
            branches={data.branches}
            jobCards={data.jobCards}
            scrapVault={data.scrapVault}
            partReturns={data.partReturns || []}
            manualBills={data.manualBills || []}
            parts={data.parts || []}
            returnsMode={activeTab === 'returns' ? 'only' : 'workshop'}
            onResolveOldPart={(id, statusText) => handleAction(() => apiFetch(`/api/job-cards/${id}/surrender`, { method: 'POST', portal: 'office', body: { statusText } }), `Old part logged: ${statusText}`)}
            onAttemptCloseJob={(id) => handleAction(() => apiFetch(`/api/job-cards/${id}/close`, { method: 'POST', portal: 'office' }), `Job Card ${id} closed!`)}
            onEditJobCard={(id, form) => handleAction(() => apiFetch(`/api/job-cards/${id}`, { method: 'PATCH', portal: 'office', body: form }), 'Job Card updated & logged in Audit Log!')}
            onAddScrap={(form) => handleAction(() => apiFetch('/api/scrap', { method: 'POST', portal: 'office', body: form }), 'Scrap item added for branch!')}
            onUpdateScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}`, { method: 'PATCH', portal: 'office', body: form }), 'Scrap price & status updated!')}
            onSellScrap={(id, form) => handleAction(() => apiFetch(`/api/scrap/${id}/sell`, { method: 'POST', portal: 'office', body: form }), 'Scrap sold & buyer earning recorded!')}
            onAddPartReturn={(form) => handleAction(() => apiFetch('/api/part-returns', { method: 'POST', portal: 'office', body: form }), 'Part return submitted for Accountant approval!')}
            onApprovePartReturn={(id, decision) => handleAction(() => apiFetch(`/api/part-returns/${id}/approve`, { method: 'PATCH', portal: 'office', body: { decision } }), `Part return ${decision.toLowerCase()} by Accountant!`)}
            onDeletePartReturn={user?.role === 'accountant' ? (id) => handleAction(() => apiFetch(`/api/part-returns/${id}`, { method: 'DELETE', portal: 'office' }), 'Part return record deleted!') : undefined}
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
            onDeleteFuel={(id) => handleAction(() => apiFetch(`/api/fuel/${id}`, { method: 'DELETE', portal: 'office' }), 'Fuel log deleted!')}
          />
        )}
      </main>

      {toast && (
        <div className="fixed inset-x-3 bottom-4 z-50 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:max-w-sm">
          <div className={`rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${toast.tone === 'error' ? 'border-rose-300 bg-rose-700 text-white' : 'border-sky-300 bg-sky-800 text-white'}`}>
            {toast.msg}
          </div>
        </div>
      )}
      <SaveCredentialsModal
        portal="office"
        pendingCred={pendingCred}
        onClose={(saved) => {
          setPendingCred(null);
          if (saved) notify('Staff ID & Password saved for quick login!', 'success');
        }}
      />
    </div>
  );
}
