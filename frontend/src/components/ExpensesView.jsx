import React, { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Camera,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { computeFileHash, formatINR } from '../utils/fraudEngine';

export function ExpensesView({
  t,
  role,
  branchFilter,
  branches,
  expenses,
  onAddExpense,
  onDeleteExpense,
}) {
  const isOwner = role === 'owner';
  const [showAdd, setShowAdd] = useState(false);
  const [photoName, setPhotoName] = useState('');
  const [form, setForm] = useState({
    branch: 'B1',
    category: 'Local Conveyance',
    amount: 500,
    note: '',
    hasPhoto: false,
    photoHash: '',
  });

  const visibleBranches = branches.filter((b) => branchFilter === 'ALL' || b.id === branchFilter);
  const visibleExpenses = expenses.filter((e) => branchFilter === 'ALL' || e.branch === branchFilter);

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const hash = await computeFileHash(file);
    setPhotoName(file.name);
    setForm((prev) => ({ ...prev, hasPhoto: true, photoHash: hash }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onAddExpense(form);
    setShowAdd(false);
    setPhotoName('');
    setForm({ branch: 'B1', category: 'Local Conveyance', amount: 500, note: '', hasPhoto: false, photoHash: '' });
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.expenses}
        subtitle="Imprest Cash limits + Live Photo SHA-256 Duplicate Check + Round-Figure Detector + Manager Advance OTP Lock."
        action={
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" /> Log Expense / Cash Request
          </button>
        }
      />

      {/* Imprest Cash Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {visibleBranches.map((b) => {
          const spent = expenses
            .filter((e) => e.branch === b.id && e.status === 'Approved')
            .reduce((s, e) => s + e.amount, 0);
          const remaining = Math.max(0, b.openingCash - spent);
          const pct = Math.min(100, Math.round((remaining / b.imprestLimit) * 100));
          return (
            <Card key={b.id} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">{b.name}</span>
                <Banknote className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline justify-between tabular-nums">
                <span className="text-2xl font-extrabold text-slate-900">{formatINR(remaining)}</span>
                <span className="text-[11px] text-slate-500">Limit {formatINR(b.imprestLimit)}</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">Approved cash out: {formatINR(spent)}</p>
            </Card>
          );
        })}
      </div>

      {/* Expense Ledger */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">All Expenses & Manager Cash Demands</h3>
          <p className="text-xs text-slate-500">Tip: Same photo ko 2 baar upload karke dekho — real browser SHA-256 hash duplicate receipt pakad lega!</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">ID / Date</th>
                <th className="px-4 py-3">Branch / Category</th>
                <th className="px-4 py-3">Requested By</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Photo Hash</th>
                <th className="px-4 py-3">Status & Fraud Flags</th>
                {isOwner && <th className="px-4 py-3 text-right">Admin</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {visibleExpenses.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-slate-900">{e.id}</div>
                    <div className="text-[11px] text-slate-500">{e.date}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <Badge tone="slate">{e.branch}</Badge>
                      <span className="font-semibold text-slate-800">{e.category}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{e.note}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{e.requestedBy}</td>
                  <td className="px-4 py-3 text-right text-sm font-extrabold text-slate-900">{formatINR(e.amount)}</td>
                  <td className="px-4 py-3 font-mono text-[10px] text-slate-500">
                    {e.hasPhoto ? e.photoHash : <span className="text-rose-600 font-sans font-bold">MISSING</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {e.status === 'Approved' && <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Approved</Badge>}
                      {e.status === 'Pending Owner' && <Badge tone="amber">Pending Owner OTP</Badge>}
                      {e.status === 'Logged' && <Badge tone="blue">Logged</Badge>}
                      {e.status === 'Flagged' && (isOwner ? <Badge tone="red"><AlertTriangle className="h-3 w-3" /> Flagged</Badge> : <Badge tone="blue">Logged</Badge>)}
                      {e.status === 'Rejected' && <Badge tone="slate">Rejected</Badge>}
                      {isOwner && e.flags.map((f, idx) => (
                        <Badge key={idx} tone="red">{f}</Badge>
                      ))}
                    </div>
                  </td>
                  {isOwner && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          if (window.confirm(`Delete expense ${e.id} (${formatINR(e.amount)})?`)) {
                            onDeleteExpense?.(e.id);
                          }
                        }}
                        className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        title="Admin Delete Expense"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add Expense Modal */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Submit Expense / Cash Advance Request"
        subtitle="Any cash expense > ₹2,000, no photo, duplicate receipt photo, or Manager Advance triggers Owner hold!"
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-700">
              Branch
              <select value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="HQ">Main HQ</option>
                <option value="B1">Branch 1</option>
                <option value="B2">Branch 2</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Category
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option>Local Conveyance</option>
                <option>Tea / Customer Refreshment</option>
                <option>Loading / Unloading Cartage</option>
                <option>Electricity / Generator Diesel</option>
                <option>Manager Cash Advance</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            Amount (₹)
            <input type="number" min="1" required value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Note / Vendor
            <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Auto bhada for spare parts pickup" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600 hover:border-emerald-400 hover:bg-emerald-50">
            <Camera className="h-4 w-4 text-emerald-700" />
            {photoName ? `Hashed: ${photoName}` : 'Attach Receipt Photo (SHA-256 Duplicate Check)'}
            <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">Submit Expense</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
