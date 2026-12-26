import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { CustomerDetailView } from '../components/CustomerDetailView';
import { ThemeToggle } from '../components/ThemeToggle';
import { useSwipeBack } from '../utils/useSwipeBack';

export function CustomerDetailPage({ portal, user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const swipeHandlers = useSwipeBack();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const isOwnerPortal = portal === 'owner';
  const backPath = isOwnerPortal ? '/owner/dashboard' : '/office/dashboard';

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/sales/${id}`, { portal });
      setPayload(res);
    } catch (err) {
      if (err.status === 401) {
        setToken(portal, null);
        navigate(isOwnerPortal ? '/owner/login' : '/office/login', { replace: true });
        return;
      }
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [id, portal, isOwnerPortal, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveDetails = async (saleId, body) => {
    try {
      await apiFetch(`/api/sales/${saleId}/details`, { method: 'PATCH', portal, body });
      await load();
      notify('Details saved to MongoDB & logged in Audit Trail!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleAddComment = async (saleId, text) => {
    try {
      await apiFetch(`/api/sales/${saleId}/comments`, { method: 'POST', portal, body: { text } });
      await load();
      notify('Comment saved to timeline!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleEditComment = async (saleId, commentId, text) => {
    try {
      await apiFetch(`/api/sales/${saleId}/comments/${commentId}`, { method: 'PATCH', portal, body: { text } });
      await load();
      notify('Comment updated!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleDeleteComment = async (saleId, commentId) => {
    try {
      await apiFetch(`/api/sales/${saleId}/comments/${commentId}`, { method: 'DELETE', portal });
      await load();
      notify('Comment deleted!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleAddPayment = async (saleId, body) => {
    try {
      await apiFetch(`/api/sales/${saleId}/payments`, { method: 'POST', portal, body });
      await load();
      notify('Installment payment recorded (Pending Accountant approval)!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleApprovePayment = async (saleId, paymentId, decision) => {
    try {
      await apiFetch(`/api/sales/${saleId}/payments/${paymentId}/approve`, {
        method: 'PATCH',
        portal,
        body: { decision },
      });
      await load();
      notify(`Installment payment ${decision.toLowerCase()} by Accountant!`, 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleAddInstallment = async (body) => {
    try {
      await apiFetch('/api/installments', { method: 'POST', portal, body });
      await load();
      notify('Next installment date & message saved!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleUpdateInstallment = async (remId, body) => {
    try {
      await apiFetch(`/api/installments/${remId}`, { method: 'PATCH', portal, body });
      await load();
      notify('Installment schedule updated!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleDeleteInstallment = async (remId) => {
    try {
      await apiFetch(`/api/installments/${remId}`, { method: 'DELETE', portal });
      await load();
      notify('Installment schedule deleted!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleAttemptGatePass = async (saleId) => {
    try {
      await apiFetch(`/api/sales/${saleId}/gate-pass`, { method: 'POST', portal });
      await load();
      notify(`Delivery Gate Pass issued for ${saleId}!`, 'success');
    } catch (err) {
      if (err?.isCancelled) return;
      notify(err.message, 'error');
    }
  };

  const handleFixInsuranceCode = async (saleId) => {
    try {
      await apiFetch(`/api/sales/${saleId}/fix-insurance`, { method: 'POST', portal });
      await load();
      notify('Switched to Showroom MISP Code!', 'success');
    } catch (err) {
      if (err?.isCancelled) return;
      notify(err.message, 'error');
    }
  };

  return (
    <div {...swipeHandlers} className={`min-h-screen ${isOwnerPortal ? 'bg-slate-50' : 'bg-slate-100/80'} text-slate-900 dark:bg-slate-950 dark:text-slate-100`}>
      <header className={`sticky top-0 z-30 border-b ${isOwnerPortal ? 'bg-slate-950 text-white border-emerald-900/60' : 'bg-white text-slate-900 border-sky-200'}`}>
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${isOwnerPortal ? 'bg-emerald-600' : 'bg-sky-600'}`}>
              {isOwnerPortal ? <ShieldCheck className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xs sm:text-sm font-extrabold">{isOwnerPortal ? 'Jai Kisan Traders — Admin Console' : 'Jai Kisan Traders — Office Desk'} · Customer File</h1>
              <p className={`truncate text-[11px] ${isOwnerPortal ? 'text-slate-400' : 'text-slate-500'}`}>
                Signed in: {user?.name} ({user?.role?.toUpperCase()})
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(backPath, { state: { tab: 'sales' } })}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${isOwnerPortal ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sales
            </button>
            <ThemeToggle darkHeader={isOwnerPortal} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-3 py-4 sm:px-4 sm:py-6 lg:px-6">
        {loading ? (
          <div className="py-20 text-center text-sm font-semibold text-slate-500">Loading customer file from MongoDB...</div>
        ) : !payload?.sale ? (
          <div className="py-20 text-center text-sm font-semibold text-rose-600">Customer record not found or access denied.</div>
        ) : (
          <CustomerDetailView
            sale={payload.sale}
            brokers={payload.brokers}
            installmentReminders={payload.installmentReminders || []}
            role={user?.role}
            onBack={() => navigate(backPath, { state: { tab: 'sales' } })}
            onSaveDetails={handleSaveDetails}
            onAddComment={handleAddComment}
            onEditComment={handleEditComment}
            onDeleteComment={handleDeleteComment}
            onAddPayment={handleAddPayment}
            onApprovePayment={handleApprovePayment}
            onAddInstallment={handleAddInstallment}
            onUpdateInstallment={handleUpdateInstallment}
            onDeleteInstallment={handleDeleteInstallment}
            onAttemptGatePass={handleAttemptGatePass}
            onFixInsuranceCode={handleFixInsuranceCode}
          />
        )}
      </main>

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
