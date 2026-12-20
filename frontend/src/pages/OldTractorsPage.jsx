import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { OldTractorsView } from '../components/OldTractorsView';

export function OldTractorsPage({ portal, user }) {
  const navigate = useNavigate();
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
      notify(err.message, 'error');
    }
  };

  return (
    <div className={`min-h-screen ${isOwnerPortal ? 'bg-slate-50' : 'bg-slate-100/80'} text-slate-900`}>
      <header className={`sticky top-0 z-30 border-b ${isOwnerPortal ? 'bg-slate-950 text-white border-emerald-900/60' : 'bg-white text-slate-900 border-sky-200'}`}>
        <div className="mx-auto flex max-w-[1360px] items-center justify-between px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${isOwnerPortal ? 'bg-emerald-600' : 'bg-sky-600'}`}>
              {isOwnerPortal ? <ShieldCheck className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-sm font-extrabold">{isOwnerPortal ? 'Jai Kishan Trader — Owner Console' : 'Jai Kishan Trader — Office Desk'} · Old Tractor Stock</h1>
              <p className={`text-[11px] ${isOwnerPortal ? 'text-slate-400' : 'text-slate-500'}`}>
                Signed in: {user?.name} ({user?.role?.toUpperCase()})
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 py-6 lg:px-6">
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
