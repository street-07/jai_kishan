import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Edit3,
  FileWarning,
  Lock,
  Package,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { Badge, Card } from '../components/UI';
import { ThemeToggle } from '../components/ThemeToggle';
import { formatINR } from '../utils/fraudEngine';
import { useSwipeBack } from '../utils/useSwipeBack';

export function PartDetailPage({ portal, user }) {
  const { sku } = useParams();
  const navigate = useNavigate();
  const swipeHandlers = useSwipeBack();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [form, setForm] = useState({});

  const isOwnerPortal = portal === 'owner';
  const role = user?.role;
  const isOwner = role === 'owner';
  const isAccountant = role === 'accountant';
  const isPartsManager = role === 'parts_manager';
  const canView = ['owner', 'accountant', 'manager', 'parts_manager'].includes(role);
  const canEdit = ['owner', 'accountant', 'parts_manager'].includes(role);
  const canSeeMinAndPh = ['owner', 'accountant', 'manager'].includes(role);
  const canSeeNdp = ['owner', 'accountant', 'parts_manager'].includes(role);
  const freezeNonPh = isAccountant; // Accountant can ONLY edit PH; everything else is frozen
  const backPath = isOwnerPortal ? '/owner/dashboard' : '/office/dashboard';

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const load = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    try {
      setLoadError('');
      const res = await apiFetch(`/api/parts/${encodeURIComponent(sku)}`, { portal });
      setPayload(res);
      const p = res.part;
      if (p) {
        setForm({
          hsnCode: p.hsnCode || '',
          name: p.name || '',
          productCategory: p.productCategory || '',
          category: p.category || 'Parts',
          jdType: p.jdType || 'JD',
          consumable: p.consumable || 'No',
          branchCode: p.branchCode || '',
          purchaseCost: p.purchaseCost ?? 0,
          minSellingPrice: p.minSellingPrice ?? 0,
          mrp: p.mrp ?? 0,
          stockHQ: p.stock?.HQ ?? 0,
          stockB1: p.stock?.B1 ?? 0,
          stockB2: p.stock?.B2 ?? 0,
          inTransitHQ: p.inTransit?.HQ ?? 0,
          inTransitB1: p.inTransit?.B1 ?? 0,
          inTransitB2: p.inTransit?.B2 ?? 0,
          phHQ: p.ph?.HQ ?? p.stock?.HQ ?? 0,
          phB1: p.ph?.B1 ?? p.stock?.B1 ?? 0,
          phB2: p.ph?.B2 ?? p.stock?.B2 ?? 0,
          location: p.location || '',
          supplier: p.supplier || '',
          partNotes: p.partNotes || '',
          highValue: Boolean(p.highValue),
          fastMoving: Boolean(p.fastMoving),
        });
      }
    } catch (err) {
      if (err.status === 401) {
        setToken(portal, null);
        navigate(isOwnerPortal ? '/owner/login' : '/office/login', { replace: true });
        return;
      }
      setLoadError(err?.message || 'Failed to load spare part details.');
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [sku, portal, canView, isOwnerPortal, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    try {
      await apiFetch(`/api/parts/${encodeURIComponent(sku)}`, {
        method: 'PATCH',
        portal,
        body: freezeNonPh
          ? { phHQ: form.phHQ, phB1: form.phB1, phB2: form.phB2 }
          : form,
      });
      await load();
      setEditing(false);
      notify('Spare part details updated in MongoDB & logged in Audit Log!', 'success');
    } catch (err) {
      if (!err?.isCancelled) notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const part = payload?.part;
  const transfers = payload?.transfers || [];
  const bills = payload?.bills || [];

  return (
    <div {...swipeHandlers} className={`min-h-screen ${isOwnerPortal ? 'bg-slate-50' : 'bg-slate-100/80'} text-slate-900 dark:bg-slate-950 dark:text-slate-100`}>
      <header className={`sticky top-0 z-30 border-b ${isOwnerPortal ? 'bg-slate-950 text-white border-emerald-900/60' : 'bg-white text-slate-900 border-sky-200'}`}>
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${isOwnerPortal ? 'bg-emerald-600' : 'bg-sky-600'}`}>
              {isOwnerPortal ? <ShieldCheck className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xs sm:text-sm font-extrabold">
                {isOwnerPortal ? 'Jai Kisan Traders — Admin Console' : 'Jai Kisan Traders — Office Desk'} · Spare Part Detail
              </h1>
              <p className={`truncate text-[11px] ${isOwnerPortal ? 'text-slate-400' : 'text-slate-500'}`}>
                Signed in: {user?.name} ({user?.role?.toUpperCase()})
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(backPath, { state: { tab: 'parts' } })}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                isOwnerPortal
                  ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Parts &amp; Stock
            </button>
            <ThemeToggle darkHeader={isOwnerPortal} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-3 py-4 sm:px-4 sm:py-6 lg:px-6 space-y-5">
        {!canView ? (
          <Card className="p-10 text-center space-y-3">
            <Lock className="mx-auto h-10 w-10 text-rose-600" />
            <h2 className="text-base font-extrabold text-slate-900">Access Restricted</h2>
            <p className="text-xs text-slate-500">
              Ye Spare Part Detail page sirf Admin, Accountant aur Manager ke liye available hai.
            </p>
            <button
              type="button"
              onClick={() => navigate(backPath, { state: { tab: 'parts' } })}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white"
            >
              Go Back
            </button>
          </Card>
        ) : loading ? (
          <div className="py-20 text-center text-sm font-semibold text-slate-500">Loading spare part details from MongoDB...</div>
        ) : !part ? (
          <div className="py-20 text-center space-y-3">
            <div className="text-sm font-semibold text-rose-600">{loadError || 'Spare part not found.'}</div>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                load();
              }}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* Part Summary Hero */}
            <Card className="overflow-hidden border-slate-300">
              <div className="bg-slate-900 px-6 py-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300 border border-emerald-500/30">
                        Parts No: {part.sku}
                      </span>
                      {part.hsnCode && (
                        <span className="rounded bg-sky-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-sky-200 border border-sky-400/30">
                          HSN: {part.hsnCode}
                        </span>
                      )}
                      <Badge tone="blue">{part.category || 'General'}</Badge>
                      {part.productCategory && <Badge tone="slate">{part.productCategory}</Badge>}
                      {part.jdType && <Badge tone="green">{part.jdType}</Badge>}
                      {part.consumable && <Badge tone="slate">Consumable: {part.consumable}</Badge>}
                      {part.highValue && <Badge tone="amber">Old-Part Lock</Badge>}
                      {part.fastMoving && <Badge tone="green">Fast Moving</Badge>}
                    </div>
                    <h2 className="mt-2 text-2xl font-extrabold">{part.name}</h2>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {part.branchCode ? `Branch Code: ${part.branchCode} · ` : ''}
                      Bin / Rack: {part.location || 'Main Rack'} · Supplier: {part.supplier || 'John Deere OEM'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditing((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        <Edit3 className="h-4 w-4" />
                        {editing ? 'Cancel Editing' : freezeNonPh ? 'Edit PH Counts' : 'Edit Part Details'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Pricing & Stock KPI Strip */}
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
                  {canSeeNdp && (
                    <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
                      <div className="text-[11px] text-slate-400">Rate (NDP) / Purchase Cost</div>
                      <div className="mt-0.5 text-lg font-extrabold text-white">{formatINR(part.purchaseCost)}</div>
                    </div>
                  )}
                  {canSeeMinAndPh && (
                    <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
                      <div className="text-[11px] text-slate-400">Min Selling Price</div>
                      <div className="mt-0.5 text-lg font-extrabold text-amber-300">{formatINR(part.minSellingPrice)}</div>
                    </div>
                  )}
                  <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
                    <div className="text-[11px] text-slate-400">Customer MRP</div>
                    <div className="mt-0.5 text-lg font-extrabold text-emerald-300">{formatINR(part.mrp)}</div>
                  </div>
                  <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
                    <div className="text-[11px] text-slate-400">Total Stock (3 Offices)</div>
                    <div className="mt-0.5 text-lg font-extrabold text-sky-300">
                      {(part.stock?.HQ || 0) + (part.stock?.B1 || 0) + (part.stock?.B2 || 0)} Pcs
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Edit Form (Admin edits all; Accountant ONLY edits PH while other stock details stay frozen) */}
            {canEdit && editing && (
              <Card className="p-5 border-emerald-300 bg-emerald-50/30">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                    <Edit3 className="h-4 w-4 text-emerald-700" />
                    {freezeNonPh ? `Edit Physical (PH) Counts Only (${part.sku})` : `Edit Spare Part Details, Stock & PH Counts (${part.sku})`}
                  </h3>
                  {freezeNonPh && (
                    <Badge tone="blue">Stock &amp; Prices Frozen — PH Only Editable</Badge>
                  )}
                </div>
                <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="text-xs font-semibold text-slate-700">
                    Part Name *
                    <input required disabled={freezeNonPh} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    HSN Code
                    <input disabled={freezeNonPh} value={form.hsnCode || ''} onChange={(e) => setForm({ ...form, hsnCode: e.target.value.toUpperCase() })} placeholder="e.g. 84212300" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Category
                    <input disabled={freezeNonPh} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Product Category
                    <input disabled={freezeNonPh} value={form.productCategory || ''} onChange={(e) => setForm({ ...form, productCategory: e.target.value })} placeholder="e.g. Tractors" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    JD / Non-JD
                    <select disabled={freezeNonPh} value={form.jdType || 'JD'} onChange={(e) => setForm({ ...form, jdType: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed">
                      <option value="JD">JD</option>
                      <option value="Non-JD">Non-JD</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Consumable
                    <select disabled={freezeNonPh} value={form.consumable || 'No'} onChange={(e) => setForm({ ...form, consumable: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed">
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Branch Code
                    <input disabled={freezeNonPh} value={form.branchCode || ''} onChange={(e) => setForm({ ...form, branchCode: e.target.value })} placeholder="e.g. 3P4779" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Purchase Cost / Current NDP (₹)
                    <input type="number" step="0.01" min="0" disabled={freezeNonPh} value={form.purchaseCost} onChange={(e) => setForm({ ...form, purchaseCost: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  {isOwner && (
                    <label className="text-xs font-semibold text-slate-700">
                      Min Selling Price (₹)
                      <input type="number" step="0.01" min="0" required disabled={freezeNonPh} value={form.minSellingPrice} onChange={(e) => setForm({ ...form, minSellingPrice: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                    </label>
                  )}
                  <label className="text-xs font-semibold text-slate-700">
                    Customer MRP (₹)
                    <input type="number" step="0.01" min="0" required disabled={freezeNonPh} value={form.mrp} onChange={(e) => setForm({ ...form, mrp: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Main HQ Stock {freezeNonPh && '(Frozen)'}
                    <input type="number" min="0" disabled={freezeNonPh} value={form.stockHQ} onChange={(e) => setForm({ ...form, stockHQ: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Branch 1 Stock {freezeNonPh && '(Frozen)'}
                    <input type="number" min="0" disabled={freezeNonPh} value={form.stockB1} onChange={(e) => setForm({ ...form, stockB1: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Branch 2 Stock {freezeNonPh && '(Frozen)'}
                    <input type="number" min="0" disabled={freezeNonPh} value={form.stockB2} onChange={(e) => setForm({ ...form, stockB2: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>

                  <label className="text-xs font-semibold text-amber-800">
                    Main HQ In-Transit {freezeNonPh && '(Frozen)'}
                    <input type="number" min="0" disabled={freezeNonPh} value={form.inTransitHQ ?? 0} onChange={(e) => setForm({ ...form, inTransitHQ: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-amber-800">
                    Branch 1 In-Transit {freezeNonPh && '(Frozen)'}
                    <input type="number" min="0" disabled={freezeNonPh} value={form.inTransitB1 ?? 0} onChange={(e) => setForm({ ...form, inTransitB1: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-amber-800">
                    Branch 2 In-Transit {freezeNonPh && '(Frozen)'}
                    <input type="number" min="0" disabled={freezeNonPh} value={form.inTransitB2 ?? 0} onChange={(e) => setForm({ ...form, inTransitB2: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>

                  {canSeeMinAndPh && (
                    <>
                      <label className="text-xs font-bold text-sky-800">
                        Main HQ PH
                        <input type="number" min="0" value={form.phHQ} onChange={(e) => setForm({ ...form, phHQ: Number(e.target.value) })} className="mt-1 w-full rounded-lg border-2 border-sky-400 bg-white px-3 py-2 text-xs font-bold" />
                      </label>
                      <label className="text-xs font-bold text-sky-800">
                        Branch 1 PH
                        <input type="number" min="0" value={form.phB1} onChange={(e) => setForm({ ...form, phB1: Number(e.target.value) })} className="mt-1 w-full rounded-lg border-2 border-sky-400 bg-white px-3 py-2 text-xs font-bold" />
                      </label>
                      <label className="text-xs font-bold text-sky-800">
                        Branch 2 PH
                        <input type="number" min="0" value={form.phB2} onChange={(e) => setForm({ ...form, phB2: Number(e.target.value) })} className="mt-1 w-full rounded-lg border-2 border-sky-400 bg-white px-3 py-2 text-xs font-bold" />
                      </label>
                    </>
                  )}

                  <label className="text-xs font-semibold text-slate-700">
                    Rack / Bin Location
                    <input disabled={freezeNonPh} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Rack B-12" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Supplier / Brand
                    <input disabled={freezeNonPh} value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} placeholder="e.g. John Deere OEM" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>
                  <div className="flex items-end gap-4 pb-2 text-xs font-semibold text-slate-700">
                    <label className="inline-flex items-center gap-1.5">
                      <input type="checkbox" disabled={freezeNonPh} checked={form.highValue} onChange={(e) => setForm({ ...form, highValue: e.target.checked })} />
                      Old-Part Lock
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input type="checkbox" disabled={freezeNonPh} checked={form.fastMoving} onChange={(e) => setForm({ ...form, fastMoving: e.target.checked })} />
                      Fast Moving
                    </label>
                  </div>

                  <label className="text-xs font-semibold text-slate-700 sm:col-span-3">
                    Part Notes / Specification
                    <input disabled={freezeNonPh} value={form.partNotes} onChange={(e) => setForm({ ...form, partNotes: e.target.value })} placeholder="Compatible models, OEM code, remarks..." className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed" />
                  </label>

                  <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold">Cancel</button>
                    <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60">
                      <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : freezeNonPh ? 'Save PH Counts' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </Card>
            )}

            {/* 3-Branch Stock + PH + DMS Detail Matrix */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 tabular-nums">
              {[
                { key: 'HQ', name: 'Main HQ (Hazaribagh)' },
                { key: 'B1', name: 'Branch 1 (Barkagaon)' },
                { key: 'B2', name: 'Branch 2 (Chatra)' },
              ].map((b) => {
                const bookQty = part.stock?.[b.key] ?? 0;
                const phQty = part.ph?.[b.key] ?? bookQty;
                const inTr = part.inTransit?.[b.key] ?? 0;
                const dms = part.branchDms?.[b.key] || {};
                const diff = phQty - bookQty;
                const calcMrpTotal = dms.totalAmountMrp || Math.round(bookQty * Number(part.mrp || 0) * 100) / 100;
                const calcNdpTotal = dms.totalAmountNdp !== undefined
                  ? dms.totalAmountNdp
                  : Math.round(bookQty * Number(part.purchaseCost || 0) * 100) / 100;
                return (
                  <Card key={b.key} className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-extrabold text-slate-900">{b.name}</span>
                        {(dms.branchSapCode || dms.branchCode || dms.branchName) && (
                          <div className="text-[10px] font-mono text-slate-500">
                            {dms.branchName ? `${dms.branchName} · ` : ''}
                            {dms.branchSapCode ? `SAP: ${dms.branchSapCode}` : ''}
                            {dms.branchCode ? ` · Code: ${dms.branchCode}` : ''}
                          </div>
                        )}
                      </div>
                      {canSeeMinAndPh && (
                        <Badge tone={diff === 0 ? 'green' : 'amber'}>
                          {diff === 0 ? <CheckCircle2 className="h-3 w-3" /> : null}
                          {diff === 0 ? 'Matched' : `Diff: ${diff > 0 ? `+${diff}` : diff}`}
                        </Badge>
                      )}
                    </div>
                    <div className={`grid ${canSeeMinAndPh ? 'grid-cols-3' : 'grid-cols-2'} gap-2 text-center`}>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <div className="text-[10px] font-bold uppercase text-slate-500">In Stock</div>
                        <div className="text-base font-extrabold text-slate-900">{bookQty}</div>
                      </div>
                      {canSeeMinAndPh && (
                        <div className="rounded-lg border border-sky-200 bg-sky-50 p-2">
                          <div className="text-[10px] font-bold uppercase text-sky-700">PH</div>
                          <div className="text-base font-extrabold text-sky-800">{phQty}</div>
                        </div>
                      )}
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
                        <div className="text-[10px] font-bold uppercase text-amber-800">In-Transit</div>
                        <div className="text-base font-extrabold text-amber-900">{inTr}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-[11px]">
                      <span className="text-slate-600">
                        Total MRP: <strong className="text-slate-900">{formatINR(calcMrpTotal)}</strong>
                      </span>
                      {canSeeNdp && (
                        <span className="text-slate-600">
                          Total NDP: <strong className="text-emerald-800">{formatINR(calcNdpTotal)}</strong>
                        </span>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>

            {part.partNotes && (
              <Card className="p-4 text-xs text-slate-700">
                <strong className="text-slate-900">Part Notes &amp; Compatibility:</strong> {part.partNotes}
              </Card>
            )}

            {/* Recent Transfers & Office Bills for this Part */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <ArrowRightLeft className="h-4 w-4 text-emerald-700" />
                    Inter-Branch Transfers for {part.sku} ({transfers.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {transfers.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">No transfers recorded for this spare part.</div>
                  ) : (
                    transfers.map((tr) => {
                      const itemRow = (tr.items || []).find((i) => i.sku === part.sku);
                      const partQty = itemRow ? itemRow.qtyDispatched : tr.qtyDispatched;
                      return (
                        <div key={tr.id} className="flex items-center justify-between px-5 py-3 text-xs">
                          <div>
                            <div className="font-mono font-bold text-slate-900">
                              {tr.id} · {tr.fromBranch} → {tr.toBranch}
                              {(tr.items || []).length > 1 ? ` (${tr.items.length} parts)` : ''}
                            </div>
                            <div className="text-[11px] text-slate-500">{tr.date} · Part Qty: {partQty}</div>
                          </div>
                          <Badge tone={tr.status === 'Verified' ? 'green' : tr.status === 'In-Transit' ? 'amber' : 'red'}>
                            {tr.status}
                          </Badge>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <FileWarning className="h-4 w-4 text-sky-700" />
                    Recent Office Bills for {part.sku} ({bills.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 tabular-nums">
                  {bills.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">No office bills recorded for this spare part.</div>
                  ) : (
                    bills.map((b) => {
                      const itemRow = (b.items || []).find((i) => i.sku === part.sku);
                      const partQty = itemRow ? itemRow.qty : b.qty;
                      return (
                        <div key={b.id} className="flex items-center justify-between px-5 py-3 text-xs">
                          <div>
                            <div className="font-bold text-slate-900">{b.customer} <span className="font-mono text-slate-400">({b.bookId} #{b.serialNo})</span></div>
                            <div className="text-[11px] text-slate-500">{b.branch} · {b.date} · Part Qty × {partQty}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-extrabold text-slate-900">{formatINR(b.billedAmount)}</div>
                            <Badge tone={b.approvalStatus === 'Approved' ? 'green' : 'amber'}>{b.approvalStatus || 'Pending'}</Badge>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            </div>
          </>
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
