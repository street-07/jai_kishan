import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';

function getLocalToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function InstallmentExpiryView({
  branchFilter = 'ALL',
  sales = [],
  installmentReminders = [],
  onAddInstallment,
  onUpdateInstallment,
  onDeleteInstallment,
}) {
  const today = getLocalToday();
  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [form, setForm] = useState({
    saleId: '',
    customer: '',
    phone: '',
    tractorModel: 'John Deere 5050D',
    vehicleNo: '',
    branch: branchFilter === 'ALL' ? 'HQ' : branchFilter,
    nextInstallmentDate: today,
    amountDue: 25000,
    message: '',
  });

  const scoped = useMemo(
    () =>
      installmentReminders.filter((r) => {
        if (branchFilter !== 'ALL' && r.branch !== branchFilter) return false;
        if (dateFrom && r.nextInstallmentDate < dateFrom) return false;
        if (dateTo && r.nextInstallmentDate > dateTo) return false;
        return true;
      }),
    [installmentReminders, branchFilter, dateFrom, dateTo]
  );

  // Automatically separates expired/due today (nextInstallmentDate <= today) into Installment Expiry!
  const expiredDueToday = useMemo(
    () => scoped.filter((r) => r.status !== 'Cleared' && r.nextInstallmentDate <= today),
    [scoped, today]
  );
  const upcomingList = useMemo(
    () => scoped.filter((r) => r.status === 'Cleared' || r.nextInstallmentDate > today),
    [scoped, today]
  );

  const expiredPage = usePagination(expiredDueToday, 10);
  const upcomingPage = usePagination(upcomingList, 10);

  const openAdd = () => {
    setEditTarget(null);
    setForm({
      saleId: '',
      customer: '',
      phone: '',
      tractorModel: 'John Deere 5050D',
      vehicleNo: '',
      branch: branchFilter === 'ALL' ? 'HQ' : branchFilter,
      nextInstallmentDate: today,
      amountDue: 25000,
      message: '',
    });
    setShowModal(true);
  };

  const openEdit = (r) => {
    setEditTarget(r);
    setForm({
      saleId: r.saleId || '',
      customer: r.customer,
      phone: r.phone || '',
      tractorModel: r.tractorModel,
      vehicleNo: r.vehicleNo || '',
      branch: r.branch || 'HQ',
      nextInstallmentDate: r.nextInstallmentDate,
      amountDue: r.amountDue || 0,
      message: r.message,
    });
    setShowModal(true);
  };

  const handleSaleSelect = (saleId) => {
    const found = sales.find((s) => s.id === saleId);
    if (!found) {
      setForm((prev) => ({ ...prev, saleId: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      saleId: found.id,
      customer: found.customer,
      phone: found.phone || '',
      tractorModel: found.model || prev.tractorModel,
      vehicleNo: found.vehicleNo || '',
      branch: found.branch || prev.branch,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    let ok;
    if (editTarget) {
      ok = await onUpdateInstallment?.(editTarget.id, form);
    } else {
      ok = await onAddInstallment?.(form);
    }
    if (ok !== false) setShowModal(false);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Installment Expiry & Next Installment Tracker"
        subtitle={`Today: ${today} · Jo tractor ki next installment date aaj ya pichle din ki hai, wo automatically Installment Expiry me aati hai.`}
        action={
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" /> Set Next Installment &amp; Message
          </button>
        }
      />

      {/* Date Filter Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-600">Date Filter:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            title="From Date"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            title="To Date"
          />
          {(dateFrom || dateTo) && (
            <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="font-semibold text-rose-600 hover:underline">
              Clear
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="red"><AlertTriangle className="h-3 w-3" /> {expiredDueToday.length} Installment Expiry</Badge>
          <Badge tone="blue"><CalendarClock className="h-3 w-3" /> {upcomingList.length} Scheduled / Cleared</Badge>
        </div>
      </Card>

      {/* 1. Installment Expiry Alert Box (Due Today or Overdue) */}
      <Card className="overflow-hidden border-rose-300">
        <div className="flex items-center justify-between border-b border-rose-200 bg-rose-50 px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-rose-800">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              Installment Expiry — Due Today / Overdue ({expiredDueToday.length})
            </h3>
            <p className="text-[11px] text-rose-700">
              Installment date aane par tractors automatically is list me move ho jaate hain.
            </p>
          </div>
          <Badge tone="red">{expiredDueToday.length} Due</Badge>
        </div>
        <div className="divide-y divide-slate-100">
          {expiredPage.paginatedItems.length === 0 ? (
            <div className="py-8 text-center text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="mx-auto mb-1 h-6 w-6" /> Aaj ke liye koi Installment Expiry pending nahi hai!
            </div>
          ) : (
            expiredPage.paginatedItems.map((r) => (
              <div key={r.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="red">{r.nextInstallmentDate <= today ? 'EXPIRED / DUE TODAY' : 'DUE'}</Badge>
                    <Badge tone="slate">{r.branch}</Badge>
                    <span className="font-mono text-xs font-bold text-slate-900">{r.nextInstallmentDate}</span>
                    {r.saleId && <Badge tone="blue">{r.saleId}</Badge>}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {r.customer} · <span className="text-emerald-700">{r.tractorModel}</span>{' '}
                    {r.vehicleNo && <span className="font-mono text-xs text-slate-500">({r.vehicleNo})</span>}
                  </div>
                  <p className="text-xs font-medium text-slate-700">📩 Message: {r.message}</p>
                  {r.phone && <p className="text-[11px] text-slate-500">Phone: {r.phone}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  {r.amountDue > 0 && (
                    <span className="text-sm font-extrabold text-rose-700 mr-2">{formatINR(r.amountDue)}</span>
                  )}
                  <button
                    onClick={() => onUpdateInstallment?.(r.id, { status: 'Cleared' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    title="Mark Paid / Cleared"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                  </button>
                  <button
                    onClick={() => openEdit(r)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    title="Edit Schedule"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm(`Delete installment reminder for ${r.customer}?`)) onDeleteInstallment?.(r.id);
                    }}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                    title="Delete Schedule"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
        <PaginationBar
          page={expiredPage.page}
          totalPages={expiredPage.totalPages}
          totalItems={expiredPage.totalItems}
          pageSize={10}
          onPageChange={expiredPage.setPage}
        />
      </Card>

      {/* 2. Upcoming & Cleared Schedule */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CalendarClock className="h-4 w-4 text-sky-600" />
            Upcoming Scheduled Installments &amp; Cleared History ({upcomingList.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Next Date</th>
                <th className="px-4 py-3">Customer / Tractor</th>
                <th className="px-4 py-3">Reminder Message</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {upcomingPage.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-8 text-center text-slate-500">
                    No scheduled upcoming installments. Click "+ Set Next Installment & Message" to add.
                  </td>
                </tr>
              ) : (
                upcomingPage.paginatedItems.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{r.nextInstallmentDate}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{r.customer}</div>
                      <div className="text-[11px] text-slate-500">{r.tractorModel} · {r.branch}{r.vehicleNo ? ` · ${r.vehicleNo}` : ''}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.message}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">{r.amountDue > 0 ? formatINR(r.amountDue) : '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={r.status === 'Cleared' ? 'green' : 'blue'}>{r.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {r.status !== 'Cleared' && (
                          <button
                            onClick={() => onUpdateInstallment?.(r.id, { status: 'Cleared' })}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                            title="Mark Paid / Cleared"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Mark Paid
                          </button>
                        )}
                        <button
                          onClick={() => openEdit(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          title="Edit Schedule"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`Delete reminder for ${r.customer}?`)) onDeleteInstallment?.(r.id);
                          }}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                          title="Delete Schedule"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={upcomingPage.page}
          totalPages={upcomingPage.totalPages}
          totalItems={upcomingPage.totalItems}
          pageSize={10}
          onPageChange={upcomingPage.setPage}
        />
      </Card>

      {/* Add / Edit Next Installment Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editTarget ? `Edit Installment Schedule — ${editTarget.customer}` : 'Set Next Installment Date & Message'}
        subtitle="Jab saved date aayega, ye tractor automatically Installment Expiry me dikhega."
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!editTarget && sales.length > 0 && (
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Link Existing Tractor Sale (Optional)
              <select
                value={form.saleId}
                onChange={(e) => handleSaleSelect(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">-- Enter Manually or Pick Customer Deal --</option>
                {sales.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.id}] {s.customer} — {s.model} ({s.branch})
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-xs font-medium text-slate-700">
            Customer Name *
            <input required value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Phone Number
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Tractor Model *
            <input required value={form.tractorModel} onChange={(e) => setForm({ ...form, tractorModel: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Vehicle No. (Optional)
            <input value={form.vehicleNo} onChange={(e) => setForm({ ...form, vehicleNo: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Branch
            <select value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Next Installment Date *
            <input type="date" required value={form.nextInstallmentDate} onChange={(e) => setForm({ ...form, nextInstallmentDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Expected Installment Amount (₹)
            <input type="number" min="0" value={form.amountDue} onChange={(e) => setForm({ ...form, amountDue: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Installment Reminder Message *
            <textarea required rows="2" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="e.g. Second installment ₹45,000 due — customer ko call karke receipt lena hai." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">
              {editTarget ? 'Save Changes' : 'Save Installment Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
