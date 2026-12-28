import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Lock,
  Plus,
  Recycle,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';

function getTodayISTDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function WorkshopView({
  t,
  role = 'office',
  branchFilter,
  branches = [],
  jobCards,
  scrapVault,
  partReturns = [],
  manualBills = [],
  parts = [],
  returnsMode = 'all', // 'all' | 'workshop' | 'only'
  onResolveOldPart,
  onAttemptCloseJob,
  onEditJobCard,
  onDeleteJobCard,
  onAddScrap,
  onUpdateScrap,
  onSellScrap,
  onDeleteScrap,
  onAddPartReturn,
  onApprovePartReturn,
  onDeletePartReturn,
}) {
  const isOwner = role === 'owner';
  const isAccountant = role === 'accountant';
  const isPartsManager = role === 'parts_manager';
  const canDeleteReturns = isOwner || isAccountant;
  const canSubmitReturns = ['owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'].includes(role);
  const [branchTab, setBranchTab] = useState(branchFilter === 'ALL' ? 'ALL' : branchFilter);
  const [wsSubTab, setWsSubTab] = useState('jobs'); // jobs | scrap | returns
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAddScrap, setShowAddScrap] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnSourceMode, setReturnSourceMode] = useState('bill'); // bill | direct
  const [billSearchQ, setBillSearchQ] = useState('');
  const [retPartSearch, setRetPartSearch] = useState('');
  const [retPickerSku, setRetPickerSku] = useState('');
  const [retPickerQty, setRetPickerQty] = useState(1);
  const [retPickerRate, setRetPickerRate] = useState(0);
  const [retPickerCond, setRetPickerCond] = useState('Good');
  const [retRefundAutoSync, setRetRefundAutoSync] = useState(true);
  const [retError, setRetError] = useState('');
  const [retForm, setRetForm] = useState({
    branch: branchFilter === 'ALL' ? 'HQ' : branchFilter,
    date: getTodayISTDate(),
    billId: '',
    customer: '',
    phone: '',
    billRef: '',
    refundMode: 'Cash',
    refundAmount: 0,
    reason: 'Customer returned part',
    items: [], // [{ sku, partName, maxQty, qty, unitRate, condition }]
  });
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
  const visibleReturns = partReturns.filter((r) => {
    if (activeBranch !== 'ALL' && r.branch !== activeBranch) return false;
    if (dateFrom && r.date < dateFrom) return false;
    if (dateTo && r.date > dateTo) return false;
    return true;
  });
  const pendingReturnsCount = visibleReturns.filter((r) => r.approvalStatus === 'Pending').length;
  const jobsPage = usePagination(visibleJobs, 50);
  const scrapPage = usePagination(visibleScrap, 50);
  const returnsPage = usePagination(visibleReturns, 50);

  useEffect(() => {
    jobsPage.setPage(1);
    scrapPage.setPage(1);
    returnsPage.setPage(1);
  }, [activeBranch, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const partLookup = useMemo(() => new Map(parts.map((p) => [p.sku, p])), [parts]);

  const approvedBranchBills = useMemo(() => {
    const q = billSearchQ.toLowerCase().trim();
    return manualBills.filter((b) => {
      if ((b.approvalStatus || 'Pending') !== 'Approved') return false;
      if (branchFilter !== 'ALL' && b.branch !== branchFilter) return false;
      if (!q) return true;
      return `${b.bookId} ${b.serialNo} ${b.customer} ${b.sku} ${b.date}`.toLowerCase().includes(q);
    });
  }, [manualBills, billSearchQ, branchFilter]);

  const filteredReturnParts = useMemo(() => {
    const q = retPartSearch.toLowerCase().trim();
    if (!q) return parts;
    return parts.filter((p) => `${p.sku} ${p.hsnCode || ''} ${p.name} ${p.category}`.toLowerCase().includes(q));
  }, [parts, retPartSearch]);

  const effectiveRetPickerSku = useMemo(() => {
    if (filteredReturnParts.some((p) => p.sku === retPickerSku)) return retPickerSku;
    return filteredReturnParts[0]?.sku || parts[0]?.sku || '';
  }, [filteredReturnParts, parts, retPickerSku]);

  const selectedBillForReturn = useMemo(
    () => manualBills.find((b) => b.id === retForm.billId) || null,
    [manualBills, retForm.billId]
  );

  const openReturnModal = () => {
    const defBranch = activeBranch === 'ALL' ? (branchFilter === 'ALL' ? 'HQ' : branchFilter) : activeBranch;
    const firstPart = parts[0];
    setRetError('');
    setBillSearchQ('');
    setRetPartSearch('');
    setReturnSourceMode('bill');
    setRetRefundAutoSync(true);
    setRetPickerSku(firstPart?.sku || '');
    setRetPickerQty(1);
    setRetPickerRate(Number(firstPart?.mrp || 0));
    setRetPickerCond('Good');
    setRetForm({
      branch: defBranch,
      date: getTodayISTDate(),
      billId: '',
      customer: '',
      phone: '',
      billRef: '',
      refundMode: 'Cash',
      refundAmount: 0,
      reason: 'Customer returned part',
      items: [],
    });
    setShowReturnModal(true);
  };

  const handleSelectReturnBill = (billId) => {
    setRetError('');
    const bill = manualBills.find((b) => b.id === billId);
    if (!bill) {
      setRetForm((prev) => ({ ...prev, billId: '', items: [], refundAmount: 0 }));
      return;
    }

    const returnedBySku = new Map();
    for (const pr of partReturns) {
      if (pr.billId === bill.id && pr.approvalStatus !== 'Rejected') {
        for (const it of pr.items || []) {
          returnedBySku.set(it.sku, (returnedBySku.get(it.sku) || 0) + Number(it.qty || 0));
        }
      }
    }

    const billLines =
      Array.isArray(bill.items) && bill.items.length > 0
        ? bill.items
        : bill.sku
        ? [
            {
              sku: bill.sku,
              partName: partLookup.get(bill.sku)?.name || bill.sku,
              qty: Number(bill.qty || 1),
              unitRate: Number(bill.billedAmount || 0) / Math.max(1, Number(bill.qty || 1)),
            },
          ]
        : [];

    const mapped = billLines
      .map((line) => {
        const soldQty = Number(line.qty || 1);
        const prevRet = returnedBySku.get(line.sku) || 0;
        const maxQty = Math.max(0, soldQty - prevRet);
        const rate = Math.round(Number(line.unitRate ?? partLookup.get(line.sku)?.mrp ?? 0) * 100) / 100;
        return {
          sku: line.sku,
          partName: line.partName || partLookup.get(line.sku)?.name || line.sku,
          soldQty,
          prevRet,
          maxQty,
          selected: maxQty > 0 && billLines.length === 1,
          qty: maxQty > 0 ? 1 : 0,
          unitRate: rate,
          condition: 'Good',
        };
      });

    const autoRefund = mapped
      .filter((x) => x.selected && x.qty > 0)
      .reduce((s, x) => s + Number(x.qty) * Number(x.unitRate || 0), 0);

    const billPaid = Number(bill.paidAmount ?? bill.billedAmount ?? 0);
    const autoRefundMode =
      billPaid <= 0
        ? 'Due Adjust'
        : bill.paymentMode === 'Cash'
        ? 'Cash'
        : 'UPI / Bank';

    setRetForm((prev) => ({
      ...prev,
      branch: bill.branch,
      billId: bill.id,
      billRef: `${bill.bookId} #${bill.serialNo}`,
      customer: bill.customer || '',
      refundMode: autoRefundMode,
      items: mapped,
      refundAmount: Math.round(autoRefund * 100) / 100,
    }));
  };

  const recalcReturnRefund = (nextItems) => {
    if (!retRefundAutoSync) return;
    const sum = nextItems
      .filter((x) => (returnSourceMode === 'direct' || x.selected) && Number(x.qty || 0) > 0)
      .reduce((s, x) => s + Number(x.qty || 0) * Number(x.unitRate || 0), 0);
    setRetForm((prev) => ({ ...prev, refundAmount: Math.round(sum * 100) / 100 }));
  };

  const handleAddDirectReturnPart = () => {
    setRetError('');
    const part = partLookup.get(effectiveRetPickerSku);
    if (!part) return;
    const q = Math.max(1, Math.floor(Number(retPickerQty || 1)));
    const rate = Math.max(0, Number(retPickerRate || 0));
    const existing = retForm.items.find((x) => x.sku === part.sku && x.condition === retPickerCond);
    const nextItems = existing
      ? retForm.items.map((x) =>
          x.sku === part.sku && x.condition === retPickerCond ? { ...x, qty: x.qty + q, unitRate: rate } : x
        )
      : [
          ...retForm.items,
          {
            sku: part.sku,
            partName: part.name,
            qty: q,
            unitRate: rate,
            condition: retPickerCond,
            selected: true,
          },
        ];
    setRetForm((prev) => ({ ...prev, items: nextItems }));
    recalcReturnRefund(nextItems);
    setRetPickerQty(1);
  };

  const handleSubmitPartReturn = async (e) => {
    e.preventDefault();
    setRetError('');
    const selectedLines = retForm.items
      .filter((x) => (returnSourceMode === 'direct' || x.selected) && Number(x.qty || 0) > 0)
      .map((x) => ({
        sku: x.sku,
        partName: x.partName,
        qty: Number(x.qty),
        unitRate: Number(x.unitRate || 0),
        condition: x.condition || 'Good',
      }));

    if (selectedLines.length === 0) {
      setRetError('Kam se kam ek spare part aur uski Return Qty select karein.');
      return;
    }

    const ok = await onAddPartReturn?.({
      branch: retForm.branch,
      date: retForm.date || getTodayISTDate(),
      billId: returnSourceMode === 'bill' ? retForm.billId : '',
      billRef: retForm.billRef,
      customer: retForm.customer,
      phone: retForm.phone,
      refundMode: retForm.refundMode,
      refundAmount: Number(retForm.refundAmount || 0),
      reason: retForm.reason,
      items: selectedLines,
    });
    if (ok !== false) {
      setShowReturnModal(false);
      setWsSubTab('returns');
    }
  };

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
        title={returnsMode === 'only' ? 'Return Parts & Customer Refunds' : t.nav.workshop}
        subtitle={
          returnsMode === 'only'
            ? 'Customer ke wapas aaye spare parts yahan record karein; Accountant approve karte hi Stock (+) aur Cash/Due auto-update hoga.'
            : 'Har branch apna Scrap Available Price & Status add kar sakta hai; sell hone par Buyer Details + Earning Price mandatory hai.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {returnsMode !== 'workshop' && canSubmitReturns && onAddPartReturn && (
              <button
                type="button"
                onClick={openReturnModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-800"
              >
                <RotateCcw className="h-4 w-4" /> Return Parts
              </button>
            )}
            {returnsMode !== 'only' && (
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
            )}
          </div>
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
      {returnsMode !== 'only' && (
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
          {returnsMode === 'all' && (
            <button
              type="button"
              onClick={() => setWsSubTab('returns')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                wsSubTab === 'returns' ? 'bg-sky-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Return Parts ({visibleReturns.length})
              {pendingReturnsCount > 0 && (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${wsSubTab === 'returns' ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-white'}`}>
                  {pendingReturnsCount}
                </span>
              )}
            </button>
          )}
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
      )}

      {/* Job Cards */}
      {returnsMode !== 'only' && wsSubTab === 'jobs' && (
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
                          onClick={() => onDeleteJobCard(jc.id)}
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
          pageSize={50}
          onPageChange={jobsPage.setPage}
        />
      </Card>
      )}

      {/* Branch Scrap Vault & Buyer Earnings */}
      {returnsMode !== 'only' && wsSubTab === 'scrap' && (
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
                              onClick={() => onDeleteScrap(s.id)}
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
          pageSize={50}
          onPageChange={scrapPage.setPage}
        />
      </Card>
      )}

      {/* Customer Return Parts Tab */}
      {(returnsMode === 'only' || (returnsMode === 'all' && wsSubTab === 'returns')) && (
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <RotateCcw className="h-4 w-4 text-sky-700" />
              Customer Parts Return &amp; Refund Ledger ({visibleReturns.length})
            </h3>
            <p className="text-xs text-slate-500">
              Accountant approve karte hi <strong>Good</strong> parts branch stock me wapas joodenge, <strong>Damaged</strong> Scrap me jayenge aur Cash / Bill Due auto-update hoga.
            </p>
          </div>
          {canSubmitReturns && onAddPartReturn && (
            <button
              type="button"
              onClick={openReturnModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" /> New Return Entry
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Return ID / Date</th>
                <th className="px-4 py-3">Customer / Bill Ref</th>
                <th className="px-4 py-3">Returned Parts &amp; Condition</th>
                <th className="px-4 py-3 text-right">Refund / Adjustment</th>
                <th className="px-4 py-3">Accountant Approval</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {returnsPage.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No customer part returns recorded in {activeBranch}. Click <strong>Return Parts</strong> to log a return.
                  </td>
                </tr>
              ) : (
                returnsPage.paginatedItems.map((ret) => {
                  const appr = ret.approvalStatus || 'Pending';
                  return (
                    <tr key={ret.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-slate-900">{ret.id}</div>
                        <div className="text-[11px] text-slate-500">{ret.branch} · {ret.date}</div>
                        <div className="text-[10px] text-slate-400">By: {ret.requestedBy}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{ret.customer}</div>
                        {ret.phone && <div className="text-[11px] text-slate-500">{ret.phone}</div>}
                        {ret.billRef && (
                          <div className="mt-0.5 inline-block rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
                            Bill: {ret.billRef}
                          </div>
                        )}
                        {ret.reason && <div className="mt-0.5 text-[11px] text-slate-500">{ret.reason}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {(ret.items || []).map((it, idx) => (
                            <div key={`${it.sku}-${idx}`} className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] font-bold text-slate-800">{it.sku}</span>
                              <span className="text-slate-700">{it.partName}</span>
                              <span className="font-bold text-slate-900">× {it.qty}</span>
                              <Badge tone={it.condition === 'Damaged' ? 'amber' : 'green'}>
                                {it.condition === 'Damaged' ? 'Damaged → Scrap' : 'Good → +Stock'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-extrabold text-slate-900">{formatINR(ret.refundAmount)}</div>
                        <div className="text-[11px] text-slate-500">{ret.refundMode}</div>
                        {appr === 'Approved' && (
                          <div className="mt-0.5 text-[10px] font-semibold text-emerald-700">
                            {ret.dueAdjusted > 0 ? `Due Adj: ${formatINR(ret.dueAdjusted)} ` : ''}
                            {ret.cashRefunded > 0 ? `Refunded: ${formatINR(ret.cashRefunded)}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={appr === 'Approved' ? 'green' : appr === 'Rejected' ? 'red' : 'amber'}>
                          {appr === 'Approved' ? 'Approved' : appr === 'Rejected' ? 'Rejected' : 'Pending Approval'}
                        </Badge>
                        {ret.approvedBy && (
                          <div className="mt-0.5 text-[10px] text-slate-500">by {ret.approvedBy}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {isAccountant && appr !== 'Approved' && onApprovePartReturn && (
                            <>
                              <button
                                type="button"
                                onClick={() => onApprovePartReturn(ret.id, 'Approved')}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3 w-3" /> Approve
                              </button>
                              {appr === 'Pending' && (
                                <button
                                  type="button"
                                  onClick={() => onApprovePartReturn(ret.id, 'Rejected')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                                >
                                  <XCircle className="h-3 w-3" /> Reject
                                </button>
                              )}
                            </>
                          )}
                          {canDeleteReturns && onDeletePartReturn && (
                            <button
                              type="button"
                              onClick={() => onDeletePartReturn(ret.id)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Delete Part Return"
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
          page={returnsPage.page}
          totalPages={returnsPage.totalPages}
          totalItems={returnsPage.totalItems}
          pageSize={50}
          onPageChange={returnsPage.setPage}
        />
      </Card>
      )}

      {/* Customer Return Parts Modal */}
      <Modal
        open={showReturnModal}
        onClose={() => setShowReturnModal(false)}
        size="max-w-4xl"
        title="Customer Return Parts Entry"
        subtitle="Customer ke wapas kiye gaye parts record karein. Accountant approve karte hi Good parts stock me + honge aur Cash/Due adjust hoga."
      >
        <form onSubmit={handleSubmitPartReturn} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 w-full sm:w-fit">
            <button
              type="button"
              onClick={() => {
                setReturnSourceMode('bill');
                setRetError('');
                setRetForm((prev) => ({ ...prev, billId: '', items: [], refundAmount: 0 }));
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                returnSourceMode === 'bill' ? 'bg-sky-700 text-white shadow-xs' : 'text-slate-600 hover:bg-white'
              }`}
            >
              From Office Bill (Recommended)
            </button>
            <button
              type="button"
              onClick={() => {
                setReturnSourceMode('direct');
                setRetError('');
                setRetForm((prev) => ({ ...prev, billId: '', billRef: '', items: [], refundAmount: 0 }));
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                returnSourceMode === 'direct' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-white'
              }`}
            >
              Direct / Old Bill Return
            </button>
          </div>

          {returnSourceMode === 'bill' ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800">
                <span>Search &amp; Select Approved Office Bill *</span>
                <span className="text-[11px] font-medium text-slate-500">Sirf Accountant-approved bills hi return ho sakte hain</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={billSearchQ}
                    onChange={(e) => setBillSearchQ(e.target.value)}
                    placeholder="Search bill #, customer name or SKU..."
                    className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs"
                  />
                </div>
                <select
                  value={retForm.billId}
                  onChange={(e) => handleSelectReturnBill(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="">-- Select Approved Office Bill --</option>
                  {approvedBranchBills.slice(0, 150).map((b) => (
                    <option key={b.id} value={b.id}>
                      [{b.bookId} #{b.serialNo}] {b.customer} · {b.branch} · {formatINR(b.billedAmount)} (Paid {formatINR(b.paidAmount ?? b.billedAmount)} · {b.paymentMode})
                    </option>
                  ))}
                </select>
              </div>
              {selectedBillForReturn && (
                <div className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-[11px] text-slate-700 flex flex-wrap gap-3">
                  <span>Bill Total: <strong>{formatINR(selectedBillForReturn.billedAmount)}</strong></span>
                  <span>Paid: <strong className="text-emerald-700">{formatINR(selectedBillForReturn.paidAmount ?? selectedBillForReturn.billedAmount)}</strong></span>
                  <span>Pending Due: <strong className="text-rose-700">{formatINR(Math.max(0, Number(selectedBillForReturn.billedAmount || 0) - Number(selectedBillForReturn.paidAmount ?? selectedBillForReturn.billedAmount ?? 0)))}</strong></span>
                  <span className="text-sky-700 font-semibold">(Due hone par pehle Due adjust hoga, bacha paisa refund hoga)</span>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-slate-800">Search &amp; Add Returning Spare Part *</div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-12 items-end">
                <div className="md:col-span-3 relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={retPartSearch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRetPartSearch(val);
                      const matches = parts.filter((p) => `${p.sku} ${p.hsnCode || ''} ${p.name}`.toLowerCase().includes(val.toLowerCase().trim()));
                      if (matches.length > 0 && !matches.some((m) => m.sku === retPickerSku)) {
                        setRetPickerSku(matches[0].sku);
                        setRetPickerRate(Number(matches[0].mrp || 0));
                      }
                    }}
                    placeholder="Part No / Name..."
                    className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs"
                  />
                </div>
                <div className="md:col-span-4">
                  <select
                    value={effectiveRetPickerSku}
                    onChange={(e) => {
                      const p = partLookup.get(e.target.value);
                      setRetPickerSku(e.target.value);
                      if (p) setRetPickerRate(Number(p.mrp || 0));
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
                  >
                    {filteredReturnParts.slice(0, 300).map((p) => (
                      <option key={p.sku} value={p.sku}>
                        [{p.sku}] {p.name} (MRP ₹{p.mrp || 0})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Qty</label>
                  <input type="number" min="1" value={retPickerQty} onChange={(e) => setRetPickerQty(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-bold text-center" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Rate (₹)</label>
                  <input type="number" min="0" value={retPickerRate} onChange={(e) => setRetPickerRate(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-bold text-right" />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddDirectReturnPart}
                    className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Part
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Items Table inside Return Modal */}
          {retForm.items.length > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="max-h-[32vh] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                    <tr>
                      {returnSourceMode === 'bill' && <th className="px-3 py-2 w-10">Pick</th>}
                      <th className="px-3 py-2">Parts No / Description</th>
                      {returnSourceMode === 'bill' && <th className="px-3 py-2 text-center">Returnable</th>}
                      <th className="px-3 py-2 text-center w-24">Return Qty</th>
                      <th className="px-3 py-2 text-right w-24">Rate (₹)</th>
                      <th className="px-3 py-2">Condition</th>
                      {returnSourceMode === 'direct' && <th className="px-3 py-2 text-right w-12">Del</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {retForm.items.map((item, idx) => (
                      <tr key={`${item.sku}-${idx}`} className={returnSourceMode === 'bill' && item.maxQty === 0 ? 'opacity-50' : ''}>
                        {returnSourceMode === 'bill' && (
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              disabled={item.maxQty === 0}
                              checked={Boolean(item.selected)}
                              onChange={(e) => {
                                const next = retForm.items.map((x, i) => (i === idx ? { ...x, selected: e.target.checked } : x));
                                setRetForm((prev) => ({ ...prev, items: next }));
                                recalcReturnRefund(next);
                              }}
                            />
                          </td>
                        )}
                        <td className="px-3 py-2">
                          <div className="font-mono text-[11px] font-bold text-slate-900">{item.sku}</div>
                          <div className="text-xs text-slate-700">{item.partName}</div>
                        </td>
                        {returnSourceMode === 'bill' && (
                          <td className="px-3 py-2 text-center text-[11px] font-semibold">
                            {item.maxQty} / {item.soldQty} pcs
                          </td>
                        )}
                        <td className="px-3 py-2 text-center">
                          <input
                            type="number"
                            min={returnSourceMode === 'bill' ? 0 : 1}
                            max={returnSourceMode === 'bill' ? item.maxQty : undefined}
                            disabled={returnSourceMode === 'bill' && !item.selected}
                            value={item.qty}
                            onChange={(e) => {
                              const raw = Math.floor(Number(e.target.value || 0));
                              const val = returnSourceMode === 'bill' ? Math.max(0, Math.min(item.maxQty, raw)) : Math.max(1, raw);
                              const next = retForm.items.map((x, i) => (i === idx ? { ...x, qty: val } : x));
                              setRetForm((prev) => ({ ...prev, items: next }));
                              recalcReturnRefund(next);
                            }}
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-center text-xs font-bold disabled:bg-slate-100"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            disabled={returnSourceMode === 'bill' && !item.selected}
                            value={item.unitRate}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value || 0));
                              const next = retForm.items.map((x, i) => (i === idx ? { ...x, unitRate: val } : x));
                              setRetForm((prev) => ({ ...prev, items: next }));
                              recalcReturnRefund(next);
                            }}
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs font-bold disabled:bg-slate-100"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            disabled={returnSourceMode === 'bill' && !item.selected}
                            value={item.condition}
                            onChange={(e) => {
                              const next = retForm.items.map((x, i) => (i === idx ? { ...x, condition: e.target.value } : x));
                              setRetForm((prev) => ({ ...prev, items: next }));
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                          >
                            <option value="Good">Good (+ Back to Stock)</option>
                            <option value="Damaged">Damaged (Move to Scrap)</option>
                          </select>
                        </td>
                        {returnSourceMode === 'direct' && (
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                const next = retForm.items.filter((_, i) => i !== idx);
                                setRetForm((prev) => ({ ...prev, items: next }));
                                recalcReturnRefund(next);
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100"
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
            </div>
          )}

          {retError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
              {retError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium text-slate-700">
              Branch *
              <select
                disabled={branchFilter !== 'ALL' || (returnSourceMode === 'bill' && Boolean(retForm.billId))}
                value={retForm.branch}
                onChange={(e) => setRetForm((prev) => ({ ...prev, branch: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:bg-slate-100"
              >
                <option value="HQ">Main HQ (Hazaribagh)</option>
                <option value="B1">Branch 1 (Barkagaon)</option>
                <option value="B2">Branch 2 (Chatra)</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Return Date *
              <input
                type="date"
                required
                value={retForm.date}
                onChange={(e) => setRetForm((prev) => ({ ...prev, date: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Customer Name *
              <input required value={retForm.customer} onChange={(e) => setRetForm({ ...retForm, customer: e.target.value })} placeholder="Customer Name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Customer Mobile
              <input value={retForm.phone} onChange={(e) => setRetForm({ ...retForm, phone: e.target.value })} placeholder="Mobile Number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Total Return / Refund Amount (₹) *
              <input
                type="number"
                min="0"
                required
                value={retForm.refundAmount}
                onChange={(e) => {
                  setRetRefundAutoSync(false);
                  setRetForm({ ...retForm, refundAmount: Number(e.target.value) });
                }}
                className="mt-1 w-full rounded-lg border border-emerald-400 px-3 py-2 text-sm font-extrabold text-emerald-900"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Refund Mode
              <select value={retForm.refundMode} onChange={(e) => setRetForm({ ...retForm, refundMode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">
                <option value="Cash">Cash Refund (Deducts Closing Cash)</option>
                <option value="UPI / Bank">UPI / Bank Refund</option>
                <option value="Due Adjust">Adjust in Customer Due</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Return Reason / Note
              <input value={retForm.reason} onChange={(e) => setRetForm({ ...retForm, reason: e.target.value })} placeholder="e.g. Wrong size / unused next day" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowReturnModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-sky-700 px-5 py-2 text-xs font-bold text-white hover:bg-sky-800">
              Submit Return (For Accountant Approval)
            </button>
          </div>
        </form>
      </Modal>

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
