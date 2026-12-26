import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { OldTractorsView } from '../components/OldTractorsView';
import { ThemeToggle } from '../components/ThemeToggle';
import { useSwipeBack } from '../utils/useSwipeBack';

export function OldTractorsPage({ portal, user }) {
  const navigate = useNavigate();
  const swipeHandlers = useSwipeBack();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const isOwnerPortal = portal === 'owner';
  const backPath = isOwnerPortal ? '/owner/dashboard' : '/office/dashboard';
  const branchScope = user?.role === 'owner' || user?.branch === 'ALL' ? 'ALL' : user?.branch || 'HQ';

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/old-tractors', { portal });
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
  }, [portal, isOwnerPortal, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (form) => {
    try {
      await apiFetch('/api/old-tractors', { method: 'POST', portal, body: form });
      await load();
      notify('Old tractor purchase added to stock!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleUpdate = async (id, form) => {
    try {
      await apiFetch(`/api/old-tractors/${id}`, { method: 'PATCH', portal, body: form });
      await load();
      notify('Old tractor status updated!', 'success');
      return true;
    } catch (err) {
      if (err?.isCancelled) return false;
      notify(err.message, 'error');
      return false;
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiFetch(`/api/old-tractors/${id}`, { method: 'DELETE', portal });
      await load();
      notify('Old tractor purchase deleted!', 'success');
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
              <h1 className="truncate text-xs sm:text-sm font-extrabold">{isOwnerPortal ? 'Jai Kisan Traders — Admin Console' : 'Jai Kisan Traders — Office Desk'} · Old Tractor Stock</h1>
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
          <div className="py-20 text-center text-sm font-semibold text-slate-500">Loading Old Tractor Stock from MongoDB...</div>
        ) : (
          <OldTractorsView
            role={user?.role}
            branchFilter={branchScope}
            purchases={payload?.purchases || []}
            exchangeSales={payload?.exchangeSales || []}
            onAddPurchase={handleAdd}
            onUpdatePurchase={handleUpdate}
            onDeletePurchase={handleDelete}
            onOpenCustomer={(saleId) => navigate(isOwnerPortal ? `/owner/sales/${saleId}` : `/office/sales/${saleId}`)}
            onBackToSales={() => navigate(backPath, { state: { tab: 'sales' } })}
          />
        )}
      </main>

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
