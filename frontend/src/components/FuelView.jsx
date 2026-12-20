import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Fuel,
  Plus,
  Trash2,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';

const DEFAULT_FORM = {
  branch: 'HQ',
  vehicle: 'Showroom Bolero Pickup (MP-15-G-102)',
  driver: 'Showroom Manager',
  type: 'km',
  prevReading: 45328,
  currReading: 45390,
  litres: '',
  amount: 950,
  baseline: 12.0,
  sundayOrNight: false,
};

export function FuelView({ t, role, branchFilter, fuelLogs, onAddFuel, onEditFuel, onDeleteFuel }) {
  const isOwner = role === 'owner';
  const canEditFuel = role === 'owner' || role === 'accountant';
  const [modalMode, setModalMode] = useState(null); // null | 'add' | logId
  const [form, setForm] = useState(DEFAULT_FORM);
  const [flagFilter, setFlagFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const visibleLogs = fuelLogs.filter((f) => {
    if (branchFilter !== 'ALL' && f.branch !== branchFilter) return false;
    if (isOwner && flagFilter === 'FLAGGED' && (!f.flags || f.flags.length === 0)) return false;
    if (dateFrom && f.date < dateFrom) return false;
    if (dateTo && f.date > dateTo) return false;
    return true;
  });
  const fuelPage = usePagination(visibleLogs, 10);

  useEffect(() => {
    fuelPage.setPage(1);
  }, [branchFilter, flagFilter, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const openAdd = () => {
    setForm(DEFAULT_FORM);
    setModalMode('add');
  };

  const openEdit = (f) => {
    setForm({
      branch: f.branch,
      vehicle: f.vehicle,
      driver: f.driver,
      type: f.type,
      prevReading: f.prevReading,
      currReading: f.currReading,
      litres: f.litres > 0 ? f.litres : '',
      amount: f.amount,
      baseline: f.baseline,
      sundayOrNight: Boolean(f.sundayOrNight),
    });
    setModalMode(f.id);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = { ...form, litres: form.litres === '' ? 0 : Number(form.litres) };
    if (modalMode === 'add') {
      await onAddFuel(payload);
    } else if (modalMode) {
      await onEditFuel?.(modalMode, payload);
    }
    setModalMode(null);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.fuel}
        subtitle="All fields compulsory except Litres (optional)."
        action={
          canEditFuel ? (
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Log Fuel Fill
            </button>
          ) : null
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-3">
          {isOwner && (
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[
                { id: 'ALL', label: 'All Logs' },
                { id: 'FLAGGED', label: 'Flagged Only' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFlagFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    flagFilter === tab.id
                      ? tab.id === 'FLAGGED'
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-600">Date Filter:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            {(dateFrom || dateTo || flagFilter !== 'ALL') && (
              <button onClick={() => { setDateFrom(''); setDateTo(''); setFlagFilter('ALL'); }} className="font-semibold text-rose-600 hover:underline">
                Clear
              </button>
            )}
          </div>
        </div>
        <span className="text-xs font-semibold text-slate-500">
          Showing <strong className="text-slate-900">{visibleLogs.length}</strong> logs
        </span>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Fuel className="h-4 w-4 text-amber-600" />
            Showroom Vehicles & Demo Tractor Fuel Log
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Log / Date</th>
                <th className="px-4 py-3">Vehicle / Driver</th>
                <th className="px-4 py-3 text-right">Reading Delta</th>
                <th className="px-4 py-3 text-right">Fuel / Cost</th>
                <th className="px-4 py-3 text-right">Efficiency</th>
                {isOwner && <th className="px-4 py-3">Fraud Check</th>}
                {canEditFuel && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {fuelPage.paginatedItems.map((f) => {
                const delta = f.currReading - f.prevReading;
                return (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-slate-900">{f.id}</div>
                      <div className="text-[11px] text-slate-500">{f.branch} · {f.date}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{f.vehicle}</div>
                      <div className="text-[11px] text-slate-500">Driver: {f.driver}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold text-slate-800">+{delta} {f.type}</div>
                      <div className="text-[11px] text-slate-400">{f.prevReading} → {f.currReading}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-bold text-slate-900">{formatINR(f.amount)}</div>
                      <div className="text-[11px] text-slate-500">{f.litres > 0 ? `${f.litres} L` : 'Litres N/A'}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className={isOwner && f.flags.length > 0 ? 'font-bold text-rose-700' : 'font-bold text-emerald-700'}>
                        {f.type === 'km' ? (f.efficiency ? `${f.efficiency} km/l` : '—') : `${delta} hrs`}
                      </span>
                      <div className="text-[10px] text-slate-400">
                        {f.type === 'km' ? `Base: ${f.baseline}` : 'Base: 3.5'}
                      </div>
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3">
                        {f.flags.length === 0 ? (
                          <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Normal</Badge>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {f.flags.map((fl, i) => (
                              <Badge key={i} tone="red"><AlertTriangle className="h-3 w-3" /> {fl}</Badge>
                            ))}
                          </div>
                        )}
                      </td>
                    )}
                    {canEditFuel && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEdit(f)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          {isOwner && onDeleteFuel && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete fuel log ${f.id} (${f.vehicle})?`)) onDeleteFuel(f.id);
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Delete Fuel Log"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={fuelPage.page}
          totalPages={fuelPage.totalPages}
          totalItems={fuelPage.totalItems}
          pageSize={10}
          onPageChange={fuelPage.setPage}
        />
      </Card>

      <Modal
        open={!!modalMode}
        onClose={() => setModalMode(null)}
        title={modalMode === 'add' ? 'Log Fuel Fill' : `Edit Fuel Log — ${modalMode}`}
        subtitle="All fields are compulsory except Litres (optional)."
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">
            Branch *
            <select required value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Meter Type *
            <select
              required
              value={form.type}
              onChange={(e) =>
                setForm({
                  ...form,
                  type: e.target.value,
                  vehicle: e.target.value === 'km' ? 'Showroom Bolero Pickup (MP-15-G-102)' : 'Demo Tractor (575 DI)',
                  baseline: e.target.value === 'km' ? 12.0 : 3.5,
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="km">Road Vehicle (KM Odometer)</option>
              <option value="hr">Demo Tractor (Engine Hours)</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Vehicle Name *
            <input required value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Driver Name *
            <input required value={form.driver} onChange={(e) => setForm({ ...form, driver: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Previous Reading ({form.type}) *
            <input type="number" required value={form.prevReading} onChange={(e) => setForm({ ...form, prevReading: e.target.value === '' ? '' : Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Current Reading ({form.type}) *
            <input type="number" required value={form.currReading} onChange={(e) => setForm({ ...form, currReading: e.target.value === '' ? '' : Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Litres Filled (Optional)
            <input type="number" step="0.5" min="0" value={form.litres} onChange={(e) => setForm({ ...form, litres: e.target.value })} placeholder="Optional" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Bill Amount (₹) *
            <input type="number" min="1" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value === '' ? '' : Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
          </label>
          <label className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={form.sundayOrNight} onChange={(e) => setForm({ ...form, sundayOrNight: e.target.checked })} />
            Sunday / After-Hours (8 PM – 7 AM) Fuel Fill
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalMode(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">
              {modalMode === 'add' ? 'Save Fuel Log' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
