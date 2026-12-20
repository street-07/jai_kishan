import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Building2, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { CustomerDetailView } from '../components/CustomerDetailView';

export function CustomerDetailPage({ portal, user }) {
  const { id } = useParams();
  const navigate = useNavigate();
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
      notify(err.message, 'error');
      return false;
    }
  };

  const handleAddPayment = async (saleId, body) => {
    try {
      await apiFetch(`/api/sales/${saleId}/payments`, { method: 'POST', portal, body });
      await load();
      notify('Installment payment recorded in MongoDB!', 'success');
      return true;
    } catch (err) {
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
      notify(err.message, 'error');
    }
  };

  const handleFixInsuranceCode = async (saleId) => {
    try {
      await apiFetch(`/api/sales/${saleId}/fix-insurance`, { method: 'POST', portal });
      await load();
      notify('Switched to Showroom MISP Code!', 'success');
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
              <h1 className="text-sm font-extrabold">{isOwnerPortal ? 'Jai Kishan Trader — Owner Console' : 'Jai Kishan Trader — Office Desk'} · Customer File</h1>
              <p className={`text-[11px] ${isOwnerPortal ? 'text-slate-400' : 'text-slate-500'}`}>
                Signed in: {user?.name} ({user?.role?.toUpperCase()})
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 py-6 lg:px-6">
        {loading ? (
          <div className="py-20 text-center text-sm font-semibold text-slate-500">Loading customer file from MongoDB...</div>
        ) : !payload?.sale ? (
          <div className="py-20 text-center text-sm font-semibold text-rose-600">Customer record not found or access denied.</div>
        ) : (
          <CustomerDetailView
            sale={payload.sale}
            brokers={payload.brokers}
            role={user?.role}
            onBack={() => navigate(backPath, { state: { tab: 'sales' } })}
            onSaveDetails={handleSaveDetails}
            onAddComment={handleAddComment}
            onAddPayment={handleAddPayment}
            onAttemptGatePass={handleAttemptGatePass}
            onFixInsuranceCode={handleFixInsuranceCode}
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
