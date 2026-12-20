import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Lock,
  Plus,
  Recycle,
  Trash2,
  Wrench,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';

export function WorkshopView({
  t,
  role = 'office',
  branchFilter,
  branches = [],
  jobCards,
  scrapVault,
  onResolveOldPart,
  onAttemptCloseJob,
  onEditJobCard,
  onDeleteJobCard,
  onAddScrap,
  onUpdateScrap,
  onSellScrap,
  onDeleteScrap,
}) {
  const isOwner = role === 'owner';
  const [branchTab, setBranchTab] = useState(branchFilter === 'ALL' ? 'ALL' : branchFilter);
  const [wsSubTab, setWsSubTab] = useState('jobs'); // jobs | scrap
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAddScrap, setShowAddScrap] = useState(false);
  const [editJobTarget, setEditJobTarget] = useState(null);
  const [editJobForm, setEditJobForm] = useState({});
  const [editTarget, setEditTarget] = useState(null);
  const [sellTarget, setSellTarget] = useState(null);

  const [addForm, setAddForm] = useState({
    branch: branchFilter === 'ALL' ? 'HQ' : branchFilter,
    item: '',
    mistryName: '',
    customerName: '',
    qty: 1,
    weightKg: 15,
    estValue: 1500,
    status: 'Available',
    notes: '',
  });

  const [editForm, setEditForm] = useState({
    estValue: 0,
    status: 'Available',
    mistryName: '',
    customerName: '',
    weightKg: 0,
    qty: 1,
    notes: '',
  });

  const [sellForm, setSellForm] = useState({
    buyerName: '',
    buyerPhone: '',
    buyerPlace: '',
    soldAmount: 0,
    paymentMode: 'Bank NEFT',
    notes: '',
  });

  useEffect(() => {
    if (branchFilter !== 'ALL') {
      setBranchTab(branchFilter);
      setAddForm((prev) => ({ ...prev, branch: branchFilter }));
    }
  }, [branchFilter]);

  const activeBranch = branchTab;
  const visibleJobs = jobCards.filter((j) => {
    if (activeBranch !== 'ALL' && j.branch !== activeBranch) return false;
    if (dateFrom && j.date < dateFrom) return false;
    if (dateTo && j.date > dateTo) return false;
    return true;
  });
  const visibleScrap = scrapVault.filter((s) => {
    if (activeBranch !== 'ALL' && s.branch !== activeBranch) return false;
    if (dateFrom && s.date < dateFrom) return false;
    if (dateTo && s.date > dateTo) return false;
    return true;
  });
  const jobsPage = usePagination(visibleJobs, 10);
  const scrapPage = usePagination(visibleScrap, 10);

  useEffect(() => {
    jobsPage.setPage(1);
    scrapPage.setPage(1);
  }, [activeBranch, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const openEditJob = (jc) => {
    setEditJobTarget(jc);
    setEditJobForm({
      tractorReg: jc.tractorReg || '',
      customer: jc.customer || '',
      mechanic: jc.mechanic || '',
      partName: jc.partName || '',
      estimatedBill: jc.estimatedBill || 0,
    });
  };

  const handleConfirmEditJob = async (e) => {
    e.preventDefault();
    if (!editJobTarget) return;
    const ok = await onEditJobCard?.(editJobTarget.id, editJobForm);
    if (ok !== false) setEditJobTarget(null);
  };

  const isScrapSold = (status) => String(status || '').toLowerCase().startsWith('sold');
  const totalAvailableValue = visibleScrap
    .filter((s) => !isScrapSold(s.status))
    .reduce((sum, s) => sum + Number(s.estValue || 0), 0);
  const totalEarnedValue = visibleScrap
    .filter((s) => isScrapSold(s.status))
    .reduce((sum, s) => sum + Number(s.soldAmount || 0), 0);

  const handleConfirmAdd = async (e) => {
    e.preventDefault();
    const ok = await onAddScrap?.(addForm);
    if (ok !== false) {
      setShowAddScrap(false);
      setAddForm({
        branch: activeBranch === 'ALL' ? 'HQ' : activeBranch,
        item: '',
        mistryName: '',
        customerName: '',
        qty: 1,
        weightKg: 15,
        estValue: 1500,
        status: 'Available',
        notes: '',
      });
    }
  };

  const openEdit = (s) => {
    setEditTarget(s);
    setEditForm({
      estValue: s.estValue || 0,
      status: s.status || 'Available',
      mistryName: s.mistryName || '',
      customerName: s.customerName || '',
      weightKg: s.weightKg || 0,
      qty: s.qty || 1,
      notes: s.notes || '',
    });
  };

  const handleConfirmEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    const ok = await onUpdateScrap?.(editTarget.id, editForm);
    if (ok !== false) setEditTarget(null);
  };

  const openSell = (s) => {
    setSellTarget(s);
    setSellForm({
      buyerName: '',
      buyerPhone: '',
      buyerPlace: '',
      soldAmount: s.estValue || 0,
      paymentMode: 'Bank NEFT',
      notes: '',
    });
  };

  const handleConfirmSell = async (e) => {
    e.preventDefault();
    if (!sellTarget) return;
    const ok = await onSellScrap?.(sellTarget.id, sellForm);
    if (ok !== false) setSellTarget(null);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.workshop}
        subtitle="Har branch apna Scrap Available Price & Status add kar sakta hai; sell hone par Buyer Details + Earning Price mandatory hai."
        action={
          <button
            onClick={() => {
              setAddForm((prev) => ({
                ...prev,
                branch: activeBranch === 'ALL' ? 'HQ' : activeBranch,
              }));
              setShowAddScrap(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" /> Add Scrap Item
          </button>
        }
      />

      {/* Branch & Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
        {branchFilter === 'ALL' && branches.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 text-xs font-bold text-slate-500">
              <Building2 className="h-3.5 w-3.5" /> Branch View:
            </span>
            {[
              { id: 'ALL', label: 'All 3 Branches' },
              ...branches.map((b) => ({ id: b.id, label: b.short })),
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setBranchTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  activeBranch === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : <div />}

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-500">Date:</span>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs" />
          <span className="text-slate-400">to</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs" />
          {(dateFrom || dateTo) && (
            <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="font-semibold text-rose-600 hover:underline">Clear</button>
          )}
        </div>
      </div>

      {/* Sub-Tab Switcher & Scrap KPI Badges */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
          <button
            type="button"
            onClick={() => setWsSubTab('jobs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              wsSubTab === 'jobs' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" /> Job Cards ({visibleJobs.length})
          </button>
          <button
            type="button"
            onClick={() => setWsSubTab('scrap')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              wsSubTab === 'scrap' ? 'bg-violet-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Recycle className="h-3.5 w-3.5" /> Scrap Vault &amp; Sales ({visibleScrap.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="violet">
            <Recycle className="h-3.5 w-3.5" /> Available Scrap: {formatINR(totalAvailableValue)}
          </Badge>
          <Badge tone="green">
            Scrap Earned: {formatINR(totalEarnedValue)}
          </Badge>
        </div>
      </div>

      {/* Job Cards */}
      {wsSubTab === 'jobs' && (
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Wrench className="h-4 w-4 text-slate-700" />
            Active Workshop Job Cards (Anti-Theft Part Lock)
          </h3>
          <p className="text-xs text-slate-500">
            Try clicking <strong>Close Job Card</strong> on JC-301 before surrendering the old battery — system blocks it!
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {visibleJobs.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-slate-500">No job cards in {activeBranch}.</div>
          ) : (
            jobsPage.paginatedItems.map((jc) => {
              const surrendered = jc.oldPartStatus !== 'Pending Surrender';
              return (
                <div key={jc.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-slate-900">{jc.id}</span>
                      <Badge tone="slate">{jc.branch}</Badge>
                      <span className="font-mono text-xs font-semibold text-slate-600">{jc.tractorReg}</span>
                      <Badge tone={jc.status === 'Closed' ? 'green' : 'blue'}>{jc.status}</Badge>
                      {!surrendered && <Badge tone="red"><AlertTriangle className="h-3 w-3" /> Old Part Pending!</Badge>}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {jc.partName} <span className="font-normal text-slate-500">({jc.sku})</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Customer: <strong className="text-slate-700">{jc.customer}</strong> · Mechanic: <strong className="text-slate-700">{jc.mechanic}</strong> · Old Part: <strong>{jc.oldPartStatus}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {jc.status === 'Open' && !surrendered && (
                      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
                        <button
                          onClick={() => onResolveOldPart(jc.id, 'Locked in Scrap Cage')}
                          className="rounded-md border border-violet-300 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                        >
                          Lock in Scrap Cage + Photo
                        </button>
                        <button
                          onClick={() => onResolveOldPart(jc.id, 'Returned to Customer (Signed)')}
                          className="rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                        >
                          Returned to Customer
                        </button>
                      </div>
                    )}
                    {jc.status === 'Open' && (
                      <button
                        onClick={() => onAttemptCloseJob(jc.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Close Job Card
                      </button>
                    )}
                    <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2">
                      <button
                        onClick={() => openEditJob(jc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        title="Edit Job Card"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      {isOwner && onDeleteJobCard && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete Job Card ${jc.id} (${jc.customer})?`)) onDeleteJobCard(jc.id);
                          }}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                          title="Delete Job Card"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <PaginationBar
          page={jobsPage.page}
          totalPages={jobsPage.totalPages}
          totalItems={jobsPage.totalItems}
          pageSize={10}
          onPageChange={jobsPage.setPage}
        />
      </Card>
      )}

      {/* Branch Scrap Vault & Buyer Earnings */}
      {wsSubTab === 'scrap' && (
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Lock className="h-4 w-4 text-violet-700" />
              Branch Scrap Inventory, Available Price &amp; Buyer Sale Ledger ({visibleScrap.length})
            </h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Scrap ID / Branch</th>
                <th className="px-4 py-3">Scrap Item</th>
                <th className="px-4 py-3">Mistry & Customer</th>
                <th className="px-4 py-3 text-right">Qty / Weight</th>
                <th className="px-4 py-3 text-right">Available Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Buyer Details (When Sold)</th>
                <th className="px-4 py-3 text-right">Earning Price</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {scrapPage.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="9" className="px-4 py-8 text-center text-slate-500">
                    No scrap entries in {activeBranch}. Click "+ Add Scrap Item" to add.
                  </td>
                </tr>
              ) : (
                scrapPage.paginatedItems.map((s) => {
                  const sold = isScrapSold(s.status);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-slate-900">{s.id}</div>
                        <Badge tone="slate">{s.branch}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{s.item}</div>
                        <div className="text-[11px] text-slate-500">{s.date}{s.notes ? ` · ${s.notes}` : ''}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">Mistry: {s.mistryName || '—'}</div>
                        <div className="text-[11px] text-slate-500">Customer: {s.customerName || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-right">{s.qty} pcs / {s.weightKg} kg</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">{formatINR(s.estValue)}</td>
                      <td className="px-4 py-3">
                        {sold ? (
                          <Badge tone="green">{s.status}</Badge>
                        ) : s.status === 'Available' ? (
                          <Badge tone="blue">Available</Badge>
                        ) : (
                          <Badge tone="violet">{s.status}</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {sold ? (
                          <div>
                            <div className="font-bold text-slate-900">{s.buyerName || 'Authorized Buyer'}</div>
                            <div className="text-[11px] text-slate-500">
                              {s.buyerPhone || '—'} {s.buyerPlace ? `· ${s.buyerPlace}` : ''}
                            </div>
                            <div className="text-[10px] font-semibold text-emerald-700">{s.paymentMode}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not sold yet</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                        {sold && s.soldAmount > 0 ? formatINR(s.soldAmount) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!sold && (
                            <>
                              <button
                                onClick={() => openEdit(s)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                title="Edit Available Price / Status"
                              >
                                <Edit3 className="h-3 w-3" /> Edit
                              </button>
                              <button
                                onClick={() => openSell(s)}
                                className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                              >
                                Sell Scrap
                              </button>
                            </>
                          )}
                          {isOwner && onDeleteScrap && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete scrap entry ${s.id} (${s.item})?`)) onDeleteScrap(s.id);
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Delete Scrap Item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={scrapPage.page}
          totalPages={scrapPage.totalPages}
          totalItems={scrapPage.totalItems}
          pageSize={10}
          onPageChange={scrapPage.setPage}
        />
      </Card>
      )}

      {/* Edit Job Card Modal */}
      <Modal
        open={!!editJobTarget}
        onClose={() => setEditJobTarget(null)}
        title={`Edit Job Card — ${editJobTarget?.id}`}
        subtitle="Changes are logged in the Admin Audit Log."
      >
        {editJobTarget && (
          <form onSubmit={handleConfirmEditJob} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-700">
              Customer Name *
              <input required value={editJobForm.customer} onChange={(e) => setEditJobForm({ ...editJobForm, customer: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Tractor Reg No.
              <input value={editJobForm.tractorReg} onChange={(e) => setEditJobForm({ ...editJobForm, tractorReg: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Mechanic / Mistry
              <input value={editJobForm.mechanic} onChange={(e) => setEditJobForm({ ...editJobForm, mechanic: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Estimated Bill (₹)
              <input type="number" min="0" value={editJobForm.estimatedBill} onChange={(e) => setEditJobForm({ ...editJobForm, estimatedBill: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
            </label>
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Part Replaced *
              <input required value={editJobForm.partName} onChange={(e) => setEditJobForm({ ...editJobForm, partName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditJobTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">Save Job Card</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Scrap Modal (Any Branch) */}
      <Modal
        open={showAddScrap}
        onClose={() => setShowAddScrap(false)}
        title="Add Branch Scrap Item (Available Price & Status)"
        subtitle="Apne branch me jama hue purane parts/scrap ka available price aur status add karein."
      >
        <form onSubmit={handleConfirmAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">
            Branch
            <select
              disabled={branchFilter !== 'ALL'}
              value={addForm.branch}
              onChange={(e) => setAddForm({ ...addForm, branch: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
            >
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Status
            <select
              value={addForm.status}
              onChange={(e) => setAddForm({ ...addForm, status: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="Available">Available</option>
              <option value="In Locked Cage">In Locked Cage</option>
              <option value="Ready for Pickup">Ready for Pickup</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Scrap Item Description *
            <input
              required
              value={addForm.item}
              onChange={(e) => setAddForm({ ...addForm, item: e.target.value })}
              placeholder="e.g. Old Clutch Plates & Tyres"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Mistry Name *
            <input
              required
              value={addForm.mistryName}
              onChange={(e) => setAddForm({ ...addForm, mistryName: e.target.value })}
              placeholder="e.g. Raju Mistry"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Customer Name *
            <input
              required
              value={addForm.customerName}
              onChange={(e) => setAddForm({ ...addForm, customerName: e.target.value })}
              placeholder="e.g. Vikram Patel"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Qty (Pcs)
            <input type="number" min="1" value={addForm.qty} onChange={(e) => setAddForm({ ...addForm, qty: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Weight (KG)
            <input type="number" min="0" value={addForm.weightKg} onChange={(e) => setAddForm({ ...addForm, weightKg: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Available Price / Estimated Value (₹) *
            <input type="number" min="0" required value={addForm.estValue} onChange={(e) => setAddForm({ ...addForm, estValue: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Notes
            <input value={addForm.notes} onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })} placeholder="Optional location / condition note" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddScrap(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white">Save Scrap Item</button>
          </div>
        </form>
      </Modal>

      {/* Edit Scrap Available Price & Status Modal */}
      <Modal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title={`Update Scrap Price / Status — ${editTarget?.id}`}
      >
        {editTarget && (
          <form onSubmit={handleConfirmEdit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              <strong>{editTarget.item}</strong> ({editTarget.branch})
            </div>
            <label className="text-xs font-medium text-slate-700">
              Available Price (₹)
              <input type="number" min="0" required value={editForm.estValue} onChange={(e) => setEditForm({ ...editForm, estValue: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Status
              <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="Available">Available</option>
                <option value="In Locked Cage">In Locked Cage</option>
                <option value="Ready for Pickup">Ready for Pickup</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Mistry Name
              <input value={editForm.mistryName} onChange={(e) => setEditForm({ ...editForm, mistryName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Customer Name
              <input value={editForm.customerName} onChange={(e) => setEditForm({ ...editForm, customerName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Qty (Pcs)
              <input type="number" min="1" value={editForm.qty} onChange={(e) => setEditForm({ ...editForm, qty: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Weight (KG)
              <input type="number" min="0" value={editForm.weightKg} onChange={(e) => setEditForm({ ...editForm, weightKg: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Notes
              <input value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">Save Changes</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Sell Scrap with Buyer Details & Earning Price Modal */}
      <Modal
        open={!!sellTarget}
        onClose={() => setSellTarget(null)}
        title={`Sell Scrap — ${sellTarget?.id}`}
        subtitle="Buyer ki poori details aur actual earning price fill karein — Audit Log me lock ho jayegi."
      >
        {sellTarget && (
          <form onSubmit={handleConfirmSell} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              <strong>{sellTarget.item}</strong> ({sellTarget.branch}) · {sellTarget.weightKg} kg · Available Price: {formatINR(sellTarget.estValue)}
            </div>
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Buyer Name / Recycler Firm *
              <input required value={sellForm.buyerName} onChange={(e) => setSellForm({ ...sellForm, buyerName: e.target.value })} placeholder="e.g. Kisan Metal Recyclers" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Buyer Mobile Number *
              <input required value={sellForm.buyerPhone} onChange={(e) => setSellForm({ ...sellForm, buyerPhone: e.target.value })} placeholder="98260XXXXX" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Buyer Place / Address *
              <input required value={sellForm.buyerPlace} onChange={(e) => setSellForm({ ...sellForm, buyerPlace: e.target.value })} placeholder="e.g. Mandi Scrap Market" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Earning Price Received (₹) *
              <input type="number" min="1" required value={sellForm.soldAmount} onChange={(e) => setSellForm({ ...sellForm, soldAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Payment Mode
              <select value={sellForm.paymentMode} onChange={(e) => setSellForm({ ...sellForm, paymentMode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option>Bank NEFT</option>
                <option>UPI</option>
                <option>Cheque</option>
                <option>Cash</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Sale Notes / Gate Pass Ref
              <input value={sellForm.notes} onChange={(e) => setSellForm({ ...sellForm, notes: e.target.value })} placeholder="Optional weight slip / gate pass number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSellTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white">Save Buyer & Record Earning</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
