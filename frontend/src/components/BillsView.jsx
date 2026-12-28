import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Banknote,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  CloudOff,
  Download,
  Edit3,
  Eye,
  Filter,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { computeFileHash, formatINR } from '../utils/fraudEngine';

function getTodayISTDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function BillsView({
  t,
  role,
  branchFilter,
  branches = [],
  expenses = [],
  partReturns = [],
  billBooks,
  manualBills,
  parts,
  offlineMode,
  onAddManualBill,
  onEditBill,
  onSyncOffline,
  onPayBillDue,
  onApproveBill,
  onApproveDueCollection,
  onDeleteBill,
  onCashRollover,
}) {
  const isOwner = role === 'owner';
  const isAccountant = role === 'accountant';
  const isPartsManager = role === 'parts_manager';
  const isStorekeeper = role === 'storekeeper' && branchFilter !== 'ALL';
  const canSeeMinSell = ['owner', 'accountant', 'manager'].includes(role);
  const canRolloverCash = isOwner || isAccountant;
  const canSeeTransferLedger = ['owner', 'accountant', 'manager'].includes(role);
  const canEditBills = ['owner', 'accountant', 'manager', 'storekeeper', 'parts_manager'].includes(role);

  // Local office tab inside Billing page
  const [officeTab, setOfficeTab] = useState(branchFilter === 'ALL' ? 'ALL' : branchFilter);
  const [billsSubTab, setBillsSubTab] = useState('ledger'); // ledger | books
  const [payFilter, setPayFilter] = useState('ALL'); // ALL | Paid | Half Paid | Unpaid | DUE
  const [billSearch, setBillSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [billPartSearch, setBillPartSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showConfirmBill, setShowConfirmBill] = useState(false);
  const [billSubmitting, setBillSubmitting] = useState(false);
  const [viewItemsBill, setViewItemsBill] = useState(null);
  const [billError, setBillError] = useState('');
  const [billItems, setBillItems] = useState([]); // [{ sku, qty, unitRate }]
  const [pickerQty, setPickerQty] = useState(1);
  const [pickerRate, setPickerRate] = useState(0);
  const [paidAutoSync, setPaidAutoSync] = useState(true);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [payTarget, setPayTarget] = useState(null);
  const [payInput, setPayInput] = useState(0);
  const [payModeInput, setPayModeInput] = useState('UPI');
  const [photoName, setPhotoName] = useState('');

  const [form, setForm] = useState({
    bookId: 'HQ-BK01',
    serialNo: 1006,
    date: getTodayISTDate(),
    customer: '',
    customerPlace: '',
    vehicleNo: '',
    sku: parts[0]?.sku || '',
    totalAmount: 0,
    discountAmount: 0,
    discountedAmount: 0,
    paidAmount: 0,
    paymentMode: 'Cash',
    photoHash: '',
  });

  useEffect(() => {
    if (branchFilter !== 'ALL') setOfficeTab(branchFilter);
  }, [branchFilter]);

  const activeBranch = isStorekeeper ? branchFilter : officeTab;
  const selectedBook = billBooks.find((b) => b.id === form.bookId);
  const formBranch = selectedBook?.branch || 'HQ';
  const partLookup = useMemo(() => new Map(parts.map((p) => [p.sku, p])), [parts]);

  const filteredBillParts = useMemo(() => {
    const q = billPartSearch.toLowerCase().trim();
    if (!q) return parts;
    return parts.filter((p) => `${p.sku} ${p.hsnCode || ''} ${p.name} ${p.category}`.toLowerCase().includes(q));
  }, [parts, billPartSearch]);

  const effectivePickerSku = useMemo(() => {
    if (filteredBillParts.some((p) => p.sku === form.sku)) return form.sku;
    return filteredBillParts[0]?.sku || parts[0]?.sku || '';
  }, [filteredBillParts, parts, form.sku]);

  const selectedPart = partLookup.get(effectivePickerSku);
  const branchAvailStock = Number(selectedPart?.stock?.[formBranch] ?? 0);

  // Enrich current multi-item bill rows with part info & branch stock
  const enrichedBillItems = useMemo(() => {
    return billItems.map((row) => {
      const part = partLookup.get(row.sku);
      const avail = Number(part?.stock?.[formBranch] ?? 0);
      const qty = Math.max(0, Math.floor(Number(row.qty || 0)));
      const unitRate = Math.max(0, Number(row.unitRate ?? part?.mrp ?? part?.minSellingPrice ?? 0));
      const lineTotal = Number((qty * unitRate).toFixed(2));
      const minSell = Number(part?.minSellingPrice || 0);
      return {
        sku: row.sku,
        hsnCode: part?.hsnCode || '',
        partName: part?.name || row.sku,
        avail,
        qty,
        unitRate,
        lineTotal,
        minSellingPrice: minSell,
      };
    });
  }, [billItems, partLookup, formBranch]);

  const itemsTotalAmount = useMemo(
    () => Number(enrichedBillItems.reduce((s, r) => s + r.lineTotal, 0).toFixed(2)),
    [enrichedBillItems]
  );
  const billTotalQty = enrichedBillItems.reduce((s, r) => s + r.qty, 0);
  const minExpected = enrichedBillItems.reduce((s, r) => s + r.minSellingPrice * r.qty, 0);

  const syncTotalsFromItems = (nextItems, currentDiscountAmt = form.discountAmount, isFree = form.paymentMode === 'Free/Goodwill') => {
    const sum = Number(
      nextItems
        .reduce((s, r) => s + Math.max(0, Math.floor(Number(r.qty || 0))) * Math.max(0, Number(r.unitRate || 0)), 0)
        .toFixed(2)
    );
    const disc = Math.min(sum, Math.max(0, Number(currentDiscountAmt || 0)));
    const discAmt = Number(Math.max(0, sum - disc).toFixed(2));
    setForm((prev) => ({
      ...prev,
      totalAmount: sum,
      discountAmount: disc,
      discountedAmount: discAmt,
      paidAmount: isFree ? 0 : paidAutoSync ? discAmt : Math.min(discAmt, Number(prev.paidAmount || 0)),
    }));
  };

  const handleSelectPickerPart = (sku) => {
    const p = partLookup.get(sku);
    const defaultRate = Number(p?.mrp || p?.minSellingPrice || 0);
    setForm((prev) => ({ ...prev, sku }));
    setPickerRate(defaultRate);
  };

  const handleAddBillItem = () => {
    setBillError('');
    const part = selectedPart;
    if (!part) {
      setBillError('Pehle ek valid spare part select karein.');
      return;
    }
    const q = Math.floor(Number(pickerQty || 0));
    if (q <= 0) {
      setBillError('Quantity kam se kam 1 honi chahiye.');
      return;
    }
    const avail = Number(part.stock?.[formBranch] ?? 0);
    const existing = billItems.find((x) => x.sku === part.sku);
    const nextQty = (existing?.qty || 0) + q;
    if (nextQty > avail) {
      setBillError(`[${part.sku}] ${part.name} me ${formBranch} stock sirf ${avail} pcs hai (Total billed qty: ${nextQty}).`);
      return;
    }
    const rate = pickerRate !== '' && pickerRate !== undefined ? Math.max(0, Number(pickerRate)) : Number(part.mrp || part.minSellingPrice || 0);
    const nextItems = existing
      ? billItems.map((x) => (x.sku === part.sku ? { ...x, qty: nextQty, unitRate: rate } : x))
      : [...billItems, { sku: part.sku, qty: q, unitRate: rate }];
    setBillItems(nextItems);
    syncTotalsFromItems(nextItems);
    setPickerQty(1);
  };

  const handleUpdateBillRow = (sku, field, val) => {
    setBillError('');
    const nextItems = billItems.map((row) => {
      if (row.sku !== sku) return row;
      if (field === 'qty') return { ...row, qty: Math.max(0, Math.floor(Number(val || 0))) };
      return { ...row, unitRate: Math.max(0, Number(val || 0)) };
    });
    setBillItems(nextItems);
    syncTotalsFromItems(nextItems);
  };

  const handleRemoveBillRow = (sku) => {
    setBillError('');
    const nextItems = billItems.filter((x) => x.sku !== sku);
    setBillItems(nextItems);
    syncTotalsFromItems(nextItems);
  };

  const effectiveTotalAmount = Number(form.totalAmount ?? itemsTotalAmount);
  const effectiveDiscountedAmount = Math.max(0, Number(form.discountedAmount ?? effectiveTotalAmount));
  const effectiveDiscountGiven = Math.max(0, Number((effectiveTotalAmount - effectiveDiscountedAmount).toFixed(2)));
  const effectivePaidAmount =
    form.paymentMode === 'Free/Goodwill'
      ? 0
      : Math.max(0, Math.min(effectiveDiscountedAmount, Number(form.paidAmount ?? 0)));
  const liveBillPayStatus =
    form.paymentMode === 'Free/Goodwill'
      ? 'Free / Goodwill'
      : effectivePaidAmount <= 0
      ? 'Unpaid'
      : effectivePaidAmount < effectiveDiscountedAmount
      ? 'Half Paid'
      : 'Paid';
  const liveBillDue = Math.max(0, Number((effectiveDiscountedAmount - effectivePaidAmount).toFixed(2)));

  const offlineCount = manualBills.filter((b) => b.syncStatus === 'Offline Queue').length;
  const visibleBooks = billBooks.filter((bk) => activeBranch === 'ALL' || bk.branch === activeBranch);

  const returnsByBillId = useMemo(() => {
    const map = new Map();
    const byRefMap = new Map();
    for (const b of manualBills) {
      byRefMap.set(`${b.branch}::${b.bookId} #${b.serialNo}`, b.id);
    }
    for (const r of partReturns) {
      const targetBillId = r.billId || byRefMap.get(`${r.branch}::${r.billRef || ''}`);
      if (!targetBillId) continue;
      if (!map.has(targetBillId)) map.set(targetBillId, []);
      map.get(targetBillId).push(r);
    }
    return map;
  }, [manualBills, partReturns]);

  const branchScopedBills = manualBills.filter((b) => activeBranch === 'ALL' || b.branch === activeBranch);
  const visibleBills = branchScopedBills.filter((b) => {
    if (dateFrom && b.date < dateFrom) return false;
    if (dateTo && b.date > dateTo) return false;
    if (billSearch.trim()) {
      const q = billSearch.toLowerCase().trim();
      const hay = `${b.bookId} ${b.serialNo} ${b.customer} ${b.customerPlace || ''} ${b.vehicleNo || ''} ${b.sku}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const status = b.paymentStatus || (Number(b.paidAmount ?? b.billedAmount) <= 0 ? 'Unpaid' : Number(b.paidAmount ?? b.billedAmount) < b.billedAmount ? 'Half Paid' : 'Paid');
    if (payFilter === 'ALL') return true;
    if (payFilter === 'DUE') return status === 'Unpaid' || status === 'Half Paid';
    if (payFilter === 'RETURNED') {
      const linkedReturns = returnsByBillId.get(b.id) || [];
      return linkedReturns.some((r) => r.approvalStatus !== 'Rejected');
    }
    return status === payFilter;
  });
  const pendingApprovalBillsCount = branchScopedBills.filter(
    (b) =>
      (b.approvalStatus || 'Pending') === 'Pending' ||
      (b.dueCollections || []).some((dc) => dc.approvalStatus === 'Pending')
  ).length;

  // Opening & Closing cash calculation for selected office(s)
  const selectedBranchesList = branches.filter((b) => activeBranch === 'ALL' || b.id === activeBranch);
  const openingAmount = selectedBranchesList.reduce((sum, b) => sum + Number(b.openingCash || 0), 0);
  const cashCollectedFromBills = branchScopedBills
    .filter((b) => b.paymentMode === 'Cash')
    .reduce((sum, b) => sum + Number(b.paidAmount ?? b.billedAmount ?? 0), 0);
  const approvedPartCashRefunds = partReturns
    .filter((r) => (activeBranch === 'ALL' || r.branch === activeBranch) && r.approvalStatus === 'Approved' && Number(r.cashDrawerImpact || 0) > 0)
    .reduce((sum, r) => sum + Number(r.cashDrawerImpact || 0), 0);
  const nonCashBillCashRefunds = partReturns
    .filter((r) => {
      if ((activeBranch !== 'ALL' && r.branch !== activeBranch) || r.approvalStatus !== 'Approved') return false;
      if (!r.billId || r.refundMode !== 'Cash' || Number(r.cashDrawerImpact || 0) <= 0) return false;
      const linked = branchScopedBills.find((b) => b.id === r.billId);
      return linked && linked.paymentMode !== 'Cash' && linked.paymentMode !== 'Free/Goodwill';
    })
    .reduce((sum, r) => sum + Number(r.cashDrawerImpact || 0), 0);
  const digitalCollectedFromBills =
    branchScopedBills
      .filter((b) => b.paymentMode !== 'Cash' && b.paymentMode !== 'Free/Goodwill')
      .reduce((sum, b) => sum + Number(b.paidAmount ?? b.billedAmount ?? 0), 0) + nonCashBillCashRefunds;
  const approvedRegularCashExpenses = expenses
    .filter((e) => (activeBranch === 'ALL' || e.branch === activeBranch) && e.status === 'Approved' && (!e.mode || e.mode === 'Cash'))
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const approvedCashExpenses = approvedRegularCashExpenses + approvedPartCashRefunds;
  const liveClosingAmount = Math.max(0, openingAmount + cashCollectedFromBills - approvedCashExpenses);
  const savedClosingTotal = selectedBranchesList.reduce((sum, b) => sum + Number(b.closingCash || 0), 0);
  const closingAmount = liveClosingAmount || savedClosingTotal;
  const totalDueReceivable = branchScopedBills.reduce(
    (sum, b) => sum + Math.max(0, Number(b.billedAmount || 0) - Number(b.paidAmount ?? b.billedAmount ?? 0)),
    0
  );

  const billsPage = usePagination(visibleBills, 50);

  useEffect(() => {
    billsPage.setPage(1);
  }, [activeBranch, payFilter, billSearch, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const openEditBill = (b) => {
    setEditTarget(b);
    setEditForm({
      serialNo: b.serialNo,
      date: b.date || getTodayISTDate(),
      customer: b.customer || '',
      customerPlace: b.customerPlace || '',
      vehicleNo: b.vehicleNo || '',
      billedAmount: b.billedAmount || 0,
      paidAmount: b.paidAmount ?? b.billedAmount ?? 0,
      paymentMode: b.paymentMode || 'Cash',
    });
  };

  const handleConfirmEditBill = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    const ok = await onEditBill?.(editTarget.id, editForm);
    if (ok !== false) setEditTarget(null);
  };

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoName(file.name);
    const hash = await computeFileHash(file);
    setForm((prev) => ({ ...prev, photoHash: hash }));
  };

  const handleOpenAdd = () => {
    const defaultBook = activeBranch !== 'ALL' ? billBooks.find((b) => b.branch === activeBranch) || billBooks[0] : billBooks[0];
    const targetBranch = defaultBook?.branch || 'HQ';
    const firstWithStock = parts.find((p) => Number(p.stock?.[targetBranch] ?? 0) > 0) || parts[0];
    const defaultRate = Number(firstWithStock?.mrp || firstWithStock?.minSellingPrice || 0);
    if (defaultBook) {
      const used = manualBills.filter((b) => b.bookId === defaultBook.id).map((b) => b.serialNo);
      const nextSerial = used.length > 0 ? Math.max(...used) + 1 : defaultBook.start;
      setForm((prev) => ({
        ...prev,
        bookId: defaultBook.id,
        serialNo: nextSerial,
        date: getTodayISTDate(),
        sku: firstWithStock?.sku || '',
        totalAmount: 0,
        discountAmount: 0,
        discountedAmount: 0,
        paidAmount: 0,
      }));
    }
    setBillPartSearch('');
    setBillItems([]);
    setPickerQty(1);
    setPickerRate(defaultRate);
    setPaidAutoSync(true);
    setBillError('');
    setShowConfirmBill(false);
    setShowAdd(true);
  };

  const handleOpenBillConfirm = (e) => {
    e.preventDefault();
    setBillError('');
    if (!String(form.customer || '').trim()) {
      setBillError('Customer Name daalna zaroori hai.');
      return;
    }

    let finalItems = billItems;
    if (finalItems.length === 0) {
      if (!selectedPart) {
        setBillError('Kam se kam ek spare part bill me add karein.');
        return;
      }
      const q = Math.floor(Number(pickerQty || 0));
      const avail = Number(selectedPart.stock?.[formBranch] ?? 0);
      if (q <= 0 || q > avail) {
        setBillError(`[${selectedPart.sku}] ${selectedPart.name} me ${formBranch} stock sirf ${avail} pcs hai.`);
        return;
      }
      const rate = Number(pickerRate ?? selectedPart.mrp ?? selectedPart.minSellingPrice ?? 0);
      finalItems = [{ sku: selectedPart.sku, qty: q, unitRate: rate }];
      setBillItems(finalItems);
      syncTotalsFromItems(finalItems);
    } else {
      for (const row of finalItems) {
        const p = partLookup.get(row.sku);
        const avail = Number(p?.stock?.[formBranch] ?? 0);
        if (row.qty <= 0 || row.qty > avail) {
          setBillError(`[${row.sku}] ${p?.name || ''} ki quantity valid nahi hai (${formBranch} Stock: ${avail}, Entered: ${row.qty}).`);
          return;
        }
      }
    }

    setShowConfirmBill(true);
  };

  const handleFinalSubmitBill = async () => {
    if (billSubmitting) return;
    setBillSubmitting(true);
    try {
      const ok = await onAddManualBill({
        bookId: form.bookId,
        serialNo: Number(form.serialNo),
        date: form.date || getTodayISTDate(),
        branch: formBranch,
        customer: form.customer,
        customerPlace: form.customerPlace,
        vehicleNo: form.vehicleNo,
        items: enrichedBillItems,
        totalAmount: effectiveTotalAmount,
        discountAmount: effectiveDiscountGiven,
        discountedAmount: effectiveDiscountedAmount,
        billedAmount: effectiveDiscountedAmount,
        paidAmount: effectivePaidAmount,
        minExpected,
        paymentMode: form.paymentMode,
        photoHash: form.photoHash || `mock_${form.bookId}_${form.serialNo}_${Date.now()}`,
        _alreadyConfirmed: true,
      });
      if (ok !== false) {
        setShowConfirmBill(false);
        setShowAdd(false);
        setPhotoName('');
        setBillItems([]);
        setPaidAutoSync(true);
        setForm((prev) => ({
          ...prev,
          serialNo: Number(prev.serialNo) + 1,
          customer: '',
          customerPlace: '',
          vehicleNo: '',
          totalAmount: 0,
          discountAmount: 0,
          discountedAmount: 0,
          paidAmount: 0,
          photoHash: '',
        }));
      }
    } finally {
      setBillSubmitting(false);
    }
  };

  const exportTallyCsv = () => {
    const headers = ['BillBook,SerialNo,Branch,Date,Customer,Place,VehicleNo,SKU_Items,TotalQty,TotalAmount,DiscountAmount,DiscountedBilledAmount,PaidAmount,PaymentStatus,MinExpected,PaymentMode,Flags'];
    const rows = visibleBills.map((b) => {
      const paid = b.paidAmount ?? b.billedAmount;
      const st = b.paymentStatus || 'Paid';
      const itemsSummary = Array.isArray(b.items) && b.items.length > 0
        ? b.items.map((it) => `${it.sku}x${it.qty}`).join(' | ')
        : b.sku;
      const grossTotal = b.totalAmount || b.billedAmount;
      const disc = b.discountAmount || 0;
      return [b.bookId, b.serialNo, b.branch, b.date, `"${b.customer}"`, `"${b.customerPlace || ''}"`, `"${b.vehicleNo || ''}"`, `"${itemsSummary}"`, b.qty, grossTotal, disc, b.billedAmount, paid, st, b.minExpected, b.paymentMode, `"${isOwner ? (b.flags || []).join(' | ') : ''}"`].join(',');
    });
    const blob = new Blob([[...headers, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TractorOps_Bills_${activeBranch}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmPayDue = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    await onPayBillDue?.(payTarget.id, Number(payInput), payModeInput);
    setPayTarget(null);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.bills}
        subtitle="Har office ka alag billing ledger, auto stock update, opening-closing balance aur payment filter."
        action={
          <>
            {offlineCount > 0 && (
              <button
                onClick={onSyncOffline}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Sync {offlineCount} Offline Bills
              </button>
            )}
            {!isPartsManager && (
              <button
                onClick={exportTallyCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-sky-600" /> Export Tally CSV
              </button>
            )}
            {canEditBills && (
              <button
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Plus className="h-4 w-4" /> Capture Paper Bill
              </button>
            )}
          </>
        }
      />

      {/* Organized Filter & Search Toolbar */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-1 text-xs font-bold text-slate-500">
              <Building2 className="h-3.5 w-3.5" /> Office:
            </span>
            {(isStorekeeper
              ? branches
                  .filter((b) => b.id === branchFilter)
                  .map((b) => ({ id: b.id, label: `${b.short} (My Branch)` }))
              : [{ id: 'ALL', label: 'All 3 Offices' }, ...branches.map((b) => ({ id: b.id, label: b.short }))]
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => !isStorekeeper && setOfficeTab(tab.id)}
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

          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
              placeholder="Search bill #, customer, place, vehicle or SKU..."
              className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
          {/* Unpaid / Half Paid Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-1 text-xs font-bold text-slate-500">
              <Filter className="h-3.5 w-3.5" /> Payment:
            </span>
            {[
              { id: 'ALL', label: 'All' },
              { id: 'DUE', label: 'Unpaid + Half Paid' },
              { id: 'Unpaid', label: 'Unpaid' },
              { id: 'Half Paid', label: 'Half Paid' },
              { id: 'Paid', label: 'Paid' },
              { id: 'RETURNED', label: 'Returned / Exchanged' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setPayFilter(f.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  payFilter === f.id
                    ? f.id === 'Unpaid' || f.id === 'DUE'
                      ? 'bg-rose-600 text-white'
                      : f.id === 'Half Paid'
                      ? 'bg-amber-500 text-white'
                      : f.id === 'RETURNED'
                      ? 'bg-violet-700 text-white'
                      : 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Date Filter */}
          <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
            <span className="font-bold text-slate-500">Date:</span>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs" />
            <span className="text-slate-400">to</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs" />
            {(dateFrom || dateTo || billSearch || payFilter !== 'ALL') && (
              <button
                onClick={() => { setDateFrom(''); setDateTo(''); setBillSearch(''); setPayFilter('ALL'); }}
                className="font-semibold text-rose-600 hover:underline"
              >
                Clear All
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Sub-View Switcher: Ledger vs Bill Books & Transfer Ledger */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setBillsSubTab('ledger')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            billsSubTab === 'ledger' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Office Billing Ledger ({visibleBills.length})
          {pendingApprovalBillsCount > 0 && (
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${billsSubTab === 'ledger' ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-white'}`}>
              {pendingApprovalBillsCount} Pending
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setBillsSubTab('books')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            billsSubTab === 'books' ? 'bg-sky-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Bill Books &amp; Parts Transfer Balance ({visibleBooks.length})
        </button>
      </div>

      {/* Opening & Closing Balance Strip (Hidden from Parts Manager) */}
      {!isPartsManager && (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5 tabular-nums">
          <Card className="p-3.5 border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Opening Cash (8 AM)</div>
            <div className="mt-1 text-lg font-extrabold text-slate-900">{formatINR(openingAmount)}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">
              {selectedBranchesList[0]?.lastOpeningSyncAt || 'Auto 8:00 AM'}
            </div>
          </Card>
          <Card className="p-3.5 border-emerald-200 bg-emerald-50/40 dark:bg-emerald-950/30">
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">+ Cash Billed (Paid)</div>
            <div className="mt-1 text-lg font-extrabold text-emerald-800 dark:text-emerald-200">{formatINR(cashCollectedFromBills)}</div>
            <div className="text-[10px] text-emerald-700 dark:text-emerald-300">UPI/Bank: {formatINR(digitalCollectedFromBills)}</div>
          </Card>
          <Card className="p-3.5 border-amber-200 bg-amber-50/40 dark:bg-amber-950/30">
            <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">− Cash Expenses &amp; Refunds</div>
            <div className="mt-1 text-lg font-extrabold text-amber-900 dark:text-amber-200">{formatINR(approvedCashExpenses)}</div>
            {approvedPartCashRefunds > 0 && (
              <div className="text-[10px] text-amber-800 dark:text-amber-300">
                Exp: {formatINR(approvedRegularCashExpenses)} · Return Cash: {formatINR(approvedPartCashRefunds)}
              </div>
            )}
          </Card>
          <div className="rounded-2xl border border-slate-900 bg-slate-900 p-3.5 text-white shadow-sm dark:border-emerald-700/60">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
              <span>Closing Balance (8 PM)</span>
              <Banknote className="h-3.5 w-3.5" />
            </div>
            <div className="mt-1 text-lg font-extrabold text-white">{formatINR(closingAmount)}</div>
            <div className="mt-0.5 text-[10px] text-slate-300">
              {selectedBranchesList[0]?.lastClosingSyncAt || 'Auto 8:00 PM'}
            </div>
          </div>
          <Card className="p-3.5 border-rose-200 bg-rose-50/40 dark:bg-rose-950/30">
            <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Unpaid / Half-Pay Due</div>
            <div className="mt-1 text-lg font-extrabold text-rose-700 dark:text-rose-200">{formatINR(totalDueReceivable)}</div>
          </Card>
        </div>

        {/* Per-office Opening -> Closing summary */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 tabular-nums">
          {selectedBranchesList.map((b) => {
            const bCashIn = manualBills
              .filter((m) => m.branch === b.id && m.paymentMode === 'Cash')
              .reduce((s, m) => s + Number(m.paidAmount ?? m.billedAmount ?? 0), 0);
            const bExpOut =
              expenses
                .filter((e) => e.branch === b.id && e.status === 'Approved')
                .reduce((s, e) => s + Number(e.amount || 0), 0) +
              partReturns
                .filter((r) => r.branch === b.id && r.approvalStatus === 'Approved' && Number(r.cashDrawerImpact || 0) > 0)
                .reduce((s, r) => s + Number(r.cashDrawerImpact || 0), 0);
            const bClosing = Math.max(0, Number(b.openingCash || 0) + bCashIn - bExpOut);
            return (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
                <span className="font-bold text-slate-800">{b.short}</span>
                <span className="text-slate-600">
                  Open: <strong className="text-slate-900">{formatINR(b.openingCash)}</strong> → Close:{' '}
                  <strong className="text-emerald-700">{formatINR(bClosing || b.closingCash || 0)}</strong>
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <Clock className="h-3.5 w-3.5 text-emerald-600" />
            Auto Cash Schedule: <strong>8:00 PM Night Closing</strong> locks closing cash · <strong>8:00 AM Morning Opening</strong> rolls it forward.
          </span>
          {canRolloverCash && onCashRollover && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onCashRollover('closing_8pm')}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
              >
                Sync 8 PM Closing Now
              </button>
              <button
                type="button"
                onClick={() => onCashRollover('opening_8am')}
                className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              >
                Roll 8 AM Opening Now
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {offlineMode && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <CloudOff className="h-4 w-4 text-amber-700" />
          Offline Mode Active! New captured bills will save locally in queue (no internet needed) and run fraud checks upon Sync.
        </div>
      )}

      {/* Logged Bills Table */}
      {billsSubTab === 'ledger' && (
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            Office Billing Ledger ({visibleBills.length} bills · Filter: {payFilter})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Book / Serial</th>
                <th className="px-4 py-3">Customer / Place / Vehicle</th>
                <th className="px-4 py-3">Part / Qty</th>
                {!isPartsManager && <th className="px-4 py-3 text-right">Total / Paid</th>}
                <th className="px-4 py-3">Pay Status</th>
                <th className="px-4 py-3">Accountant Approval</th>
                {isOwner && <th className="px-4 py-3">Anti-Fraud</th>}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {billsPage.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 8 : isPartsManager ? 6 : 7} className="px-4 py-8 text-center text-slate-500">
                    No bills match filter "{payFilter}" in {activeBranch}.
                  </td>
                </tr>
              ) : (
                billsPage.paginatedItems.map((b) => {
                  const paidAmt = Number(b.paidAmount ?? b.billedAmount ?? 0);
                  const dueAmt = Math.max(0, Number(b.billedAmount || 0) - paidAmt);
                  const pStatus = b.paymentStatus || (paidAmt <= 0 ? 'Unpaid' : paidAmt < b.billedAmount ? 'Half Paid' : 'Paid');
                  const apprStatus = b.approvalStatus || 'Pending';
                  const linkedReturns = returnsByBillId.get(b.id) || [];
                  const approvedReturns = linkedReturns.filter((r) => r.approvalStatus === 'Approved');
                  const pendingReturns = linkedReturns.filter((r) => (r.approvalStatus || 'Pending') === 'Pending');
                  const isFullReturn = approvedReturns.length > 0 && Number(b.billedAmount || 0) <= 0;
                  const returnedCashSum = approvedReturns.reduce((s, r) => s + Number(r.cashRefunded || 0), 0);
                  const returnedDueSum = approvedReturns.reduce((s, r) => s + Number(r.dueAdjusted || 0), 0);
                  const returnedTotalSum = approvedReturns.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
                  const returnedQtySum = approvedReturns.reduce(
                    (s, r) => s + Number(r.totalQty || (r.items || []).reduce((qs, it) => qs + Number(it.qty || 0), 0)),
                    0
                  );
                  return (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">{b.bookId} #{b.serialNo}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{b.customer}</div>
                        <div className="text-[11px] text-slate-500">
                          {b.branch} · {b.date} · {b.paymentMode}
                          {b.customerPlace ? ` · ${b.customerPlace}` : ''}
                        </div>
                        {b.vehicleNo && (
                          <div className="mt-0.5 font-mono text-[10px] font-bold text-sky-700">{b.vehicleNo}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {Array.isArray(b.items) && b.items.length > 1 ? (
                          <div className="space-y-1">
                            <div className="font-semibold text-slate-800">
                              {b.items.length} Items · {b.qty} pcs
                            </div>
                            <button
                              type="button"
                              onClick={() => setViewItemsBill(b)}
                              className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800 hover:bg-sky-100"
                            >
                              <Eye className="h-3 w-3" /> View {b.items.length} Items
                            </button>
                          </div>
                        ) : (
                          <span>{b.sku} × {b.qty}</span>
                        )}
                      </td>
                      {!isPartsManager && (
                        <td className="px-4 py-3 text-right">
                          {Number(b.discountAmount || 0) > 0 && (
                            <div className="text-[10px] text-slate-400">
                              Total: <span className="line-through">{formatINR(b.totalAmount || Number(b.billedAmount || 0) + Number(b.discountAmount || 0))}</span> · Disc −{formatINR(b.discountAmount)}
                            </div>
                          )}
                          <div className="font-bold text-slate-900">{formatINR(b.billedAmount)}</div>
                          <div className="text-[11px] text-slate-500">
                            Paid: <span className="font-semibold text-emerald-700">{formatINR(paidAmt)}</span>
                            {dueAmt > 0 && <span className="text-rose-600"> (Due {formatINR(dueAmt)})</span>}
                          </div>
                          {approvedReturns.length > 0 && (
                            <div className="mt-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                              Returned: −{formatINR(returnedCashSum + returnedDueSum || returnedTotalSum)}
                              {returnedCashSum > 0 && ` (Refund: ${formatINR(returnedCashSum)})`}
                              {returnedDueSum > 0 && ` (Due Adj: ${formatINR(returnedDueSum)})`}
                            </div>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge tone={pStatus === 'Paid' ? 'green' : pStatus === 'Half Paid' ? 'amber' : 'red'}>
                            {pStatus}
                          </Badge>
                          {approvedReturns.length > 0 && (
                            <div className="space-y-0.5">
                              <Badge tone={isFullReturn ? 'violet' : 'blue'}>
                                <RotateCcw className="h-3 w-3" />
                                {isFullReturn ? 'Full Returned' : 'Partial Return'}
                              </Badge>
                              <div className="text-[10px] leading-tight text-violet-700 dark:text-violet-300">
                                {approvedReturns.map((r) => r.id).join(', ')} · {returnedQtySum} pcs
                                {!isPartsManager && ` · ${approvedReturns[approvedReturns.length - 1]?.refundMode || 'Refund'}`}
                              </div>
                            </div>
                          )}
                          {pendingReturns.length > 0 && (
                            <div className="space-y-0.5">
                              <Badge tone="amber">
                                <RotateCcw className="h-3 w-3" /> Return Pending
                              </Badge>
                              <div className="text-[10px] leading-tight text-amber-700 dark:text-amber-300">
                                {pendingReturns.map((r) => r.id).join(', ')} · Awaiting Approval
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={apprStatus === 'Approved' ? 'green' : apprStatus === 'Rejected' ? 'red' : 'amber'}>
                          {apprStatus === 'Approved' ? 'Approved' : apprStatus === 'Rejected' ? 'Rejected' : 'Pending Approval'}
                        </Badge>
                        {b.approvedBy && (
                          <div className="mt-0.5 text-[10px] text-slate-500">by {b.approvedBy}</div>
                        )}
                        {(b.dueCollections || []).length > 0 && (
                          <div className="mt-1.5 space-y-1">
                            {b.dueCollections.map((dc) => (
                              <div key={dc.id} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px]">
                                <div className="flex flex-wrap items-center gap-1">
                                  <Badge tone={dc.approvalStatus === 'Approved' ? 'green' : dc.approvalStatus === 'Rejected' ? 'red' : 'amber'}>
                                    Due {formatINR(dc.amount)}: {dc.approvalStatus === 'Approved' ? 'Approved' : dc.approvalStatus === 'Rejected' ? 'Rejected' : 'Pending Approval'}
                                  </Badge>
                                </div>
                                <div className="mt-0.5 text-slate-500">
                                  {dc.date} · {dc.paymentMode}{dc.collectedBy ? ` · ${dc.collectedBy}` : ''}
                                  {dc.approvedBy ? ` · Appr: ${dc.approvedBy}` : ''}
                                </div>
                                {isAccountant && dc.approvalStatus === 'Pending' && (
                                  <div className="mt-1 flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => onApproveDueCollection?.(b.id, dc.id, 'Approved')}
                                      className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-2 py-0.5 font-bold text-white hover:bg-emerald-700"
                                    >
                                      <CheckCircle2 className="h-2.5 w-2.5" /> Approve Due
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onApproveDueCollection?.(b.id, dc.id, 'Rejected')}
                                      className="inline-flex items-center gap-0.5 rounded border border-rose-300 bg-rose-50 px-2 py-0.5 font-bold text-rose-700 hover:bg-rose-100"
                                    >
                                      <XCircle className="h-2.5 w-2.5" /> Reject
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      {isOwner && (
                        <td className="px-4 py-3">
                          {b.flags.length === 0 ? (
                            <Badge tone="green">Clean</Badge>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {b.flags.map((f, i) => (
                                <Badge key={i} tone="red"><AlertTriangle className="h-3 w-3" /> {f}</Badge>
                              ))}
                            </div>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {isAccountant && apprStatus !== 'Approved' && (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => onApproveBill?.(b.id, 'Approved')}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                                title="Approve Bill"
                              >
                                <CheckCircle2 className="h-3 w-3" /> Approve
                              </button>
                              {apprStatus === 'Pending' && (
                                <button
                                  onClick={() => onApproveBill?.(b.id, 'Rejected')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                                  title="Reject Bill"
                                >
                                  <XCircle className="h-3 w-3" /> Reject
                                </button>
                              )}
                            </div>
                          )}
                          {canEditBills && dueAmt > 0 && b.paymentMode !== 'Free/Goodwill' && (
                            <button
                              onClick={() => { setPayTarget(b); setPayInput(dueAmt); }}
                              className="rounded-lg bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800"
                            >
                              Collect Due
                            </button>
                          )}
                          {canEditBills && (
                            <button
                              onClick={() => openEditBill(b)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              title="Edit Bill"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                          )}
                          {(isOwner || isAccountant) && onDeleteBill && (
                            <button
                              onClick={() => onDeleteBill(b.id)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Delete Bill"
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
          page={billsPage.page}
          totalPages={billsPage.totalPages}
          totalItems={billsPage.totalItems}
          pageSize={50}
          onPageChange={billsPage.setPage}
        />
      </Card>
      )}

      {/* Bill Books & Parts Transfer Balance Tab */}
      {billsSubTab === 'books' && (
        <div className="space-y-5">
          {canSeeTransferLedger && (
            <Card className="overflow-hidden border-sky-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50 to-emerald-50/40 px-5 py-3 dark:from-slate-800 dark:to-slate-900">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                    <ArrowRightLeft className="h-4 w-4 text-sky-700" />
                    Office Spare-Parts Transfer Balance (Transfer Value + / Paid Sale −)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Jab kisi office me spare part transfer hota hai to uska price add hota hai; jab part sell &amp; paid hota hai to amount automatically deduct hota hai.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-3 tabular-nums">
                {selectedBranchesList.map((b) => {
                  const added = Number(b.transferAddedTotal || 0);
                  const deducted = Number(b.partsPaidDeducted || 0);
                  const remaining = Math.max(0, added - deducted);
                  return (
                    <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-900">{b.name}</span>
                        <Badge tone="slate">{b.id}</Badge>
                      </div>
                      <div className="mt-2.5 space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">+ Transferred Parts Price:</span>
                          <span className="font-bold text-sky-700">{formatINR(added)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">− Paid Parts Sales Deducted:</span>
                          <span className="font-bold text-emerald-700">{formatINR(deducted)}</span>
                        </div>
                        <div className="flex justify-between border-t border-slate-100 pt-1.5 text-sm font-extrabold">
                          <span className="text-slate-700">Net Transfer Balance:</span>
                          <span className={remaining > 0 ? 'text-amber-700' : 'text-emerald-700'}>{formatINR(remaining)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Pre-Numbered Bill Book Serial Grids */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {visibleBooks.map((book) => {
              const bookBills = manualBills.filter((b) => b.bookId === book.id);
              const loggedNums = bookBills.map((b) => b.serialNo);
              const maxUsed = loggedNums.length > 0 ? Math.max(...loggedNums) : book.start - 1;
              const serials = [];
              for (let n = book.start; n <= book.end; n++) serials.push(n);

              return (
                <Card key={book.id} className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Bill Book: {book.id}</h3>
                      <p className="text-xs text-slate-500">#{book.prefix}-{book.start} to #{book.prefix}-{book.end}</p>
                    </div>
                    <Badge tone="slate">{book.branch}</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-5 gap-1.5">
                    {serials.map((num) => {
                      const bill = bookBills.find((b) => b.serialNo === num);
                      const isSkipped = !bill && num < maxUsed;
                      let cls = 'bg-slate-100 text-slate-400 border-slate-200';
                      let label = 'Unused';
                      if (isOwner && isSkipped) {
                        cls = 'bg-rose-600 text-white border-rose-700 animate-pulse';
                        label = 'SKIPPED / MISSING!';
                      } else if (bill && bill.syncStatus === 'Offline Queue') {
                        cls = 'bg-sky-100 text-sky-800 border-sky-300';
                        label = 'Queued Offline';
                      } else if (isOwner && bill && bill.flags.length > 0) {
                        cls = 'bg-amber-100 text-amber-900 border-amber-400';
                        label = bill.flags.join(', ');
                      } else if (bill) {
                        cls = 'bg-emerald-100 text-emerald-800 border-emerald-300';
                        label = `Logged: ${formatINR(bill.billedAmount)}`;
                      }
                      return (
                        <div
                          key={num}
                          title={`#${book.prefix}-${num}: ${label}`}
                          className={`rounded-md border px-1.5 py-2 text-center font-mono text-[11px] font-bold ${cls}`}
                        >
                          {num}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Wide Multi-Item Capture Paper Bill Modal (Supports 50+ items + Total & Discounted Amount + Payment Status Check) */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        size="max-w-5xl"
        title="Capture Office Bill — Multi-Item Entry (Auto-Updates Branch Stock)"
        subtitle="Ek customer ke ek bill me 50+ spare parts add karein. Discounted Amount aur Amount Paid compare karke Full Paid / Half Paid decide hoga."
      >
        <form onSubmit={handleOpenBillConfirm} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <label className="text-xs font-medium text-slate-700">
              Office Bill Book
              <select
                disabled={branchFilter !== 'ALL' && visibleBooks.length <= 1}
                value={form.bookId}
                onChange={(e) => {
                  const bkId = e.target.value;
                  const used = manualBills.filter((b) => b.bookId === bkId).map((b) => b.serialNo);
                  const bk = billBooks.find((x) => x.id === bkId);
                  const nextSerial = used.length > 0 ? Math.max(...used) + 1 : bk?.start || 1;
                  setBillError('');
                  setForm({ ...form, bookId: bkId, serialNo: nextSerial });
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:bg-slate-100"
              >
                {(branchFilter === 'ALL' ? billBooks : visibleBooks).map((bk) => (
                  <option key={bk.id} value={bk.id}>{bk.id} ({bk.branch})</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Printed Serial No. *
              <input type="number" required value={form.serialNo} onChange={(e) => setForm({ ...form, serialNo: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Bill Date *
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Customer Name *
              <input required value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} placeholder="e.g. Ramesh Kisan" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Customer Place / Village
              <input value={form.customerPlace} onChange={(e) => setForm({ ...form, customerPlace: e.target.value })} placeholder="e.g. Barkagaon" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Vehicle No. (Optional)
              <input value={form.vehicleNo} onChange={(e) => setForm({ ...form, vehicleNo: e.target.value.toUpperCase() })} placeholder="JH-02-TR-XXXX" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
            </label>
          </div>

          {/* Search & Add Spare Part Row */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800">
              <span>Search &amp; Add Spare Part to Bill ({enrichedBillItems.length} added)</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 border border-sky-200 text-sky-800">
                {formBranch} Stock: {branchAvailStock} pcs · MRP {formatINR(selectedPart?.mrp || 0)}
                {canSeeMinSell ? ` · Min ${formatINR(selectedPart?.minSellingPrice || 0)}` : ''}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12 items-end">
              <div className="md:col-span-4 relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={billPartSearch}
                  onChange={(e) => {
                    const q = e.target.value;
                    setBillPartSearch(q);
                    const matches = parts.filter((p) => `${p.sku} ${p.hsnCode || ''} ${p.name} ${p.category}`.toLowerCase().includes(q.toLowerCase().trim()));
                    if (matches.length > 0 && !matches.some((m) => m.sku === form.sku)) {
                      handleSelectPickerPart(matches[0].sku);
                    }
                  }}
                  placeholder="Search Parts No, HSN Code or Name..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs outline-none focus:border-sky-600"
                />
              </div>
              <div className="md:col-span-4">
                <select
                  value={effectivePickerSku}
                  onChange={(e) => handleSelectPickerPart(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  {filteredBillParts.length === 0 ? (
                    <option value="">No matching parts</option>
                  ) : (
                    filteredBillParts.slice(0, 350).map((p) => (
                      <option key={p.sku} value={p.sku}>
                        [{p.sku}{p.hsnCode ? ` · ${p.hsnCode}` : ''}] {p.name} ({formBranch}: {p.stock?.[formBranch] ?? 0} pcs · MRP ₹{p.mrp || 0})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="md:col-span-1">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Qty</label>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, branchAvailStock)}
                  value={pickerQty}
                  onChange={(e) => setPickerQty(Number(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddBillItem();
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-bold text-center"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Rate (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={pickerRate}
                  onChange={(e) => setPickerRate(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddBillItem();
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-bold text-right"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddBillItem}
                  disabled={!selectedPart || branchAvailStock < 1}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Item
                </button>
              </div>
            </div>
            {filteredBillParts.length > 350 && (
              <div className="text-[11px] text-slate-500">
                Showing first 350 of {filteredBillParts.length} matches — search box me Parts No / Name likh kar filter karein.
              </div>
            )}
          </div>

          {billError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
              {billError}
            </div>
          )}

          {/* Bill Items Table (Supports 50+ items cleanly) */}
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="text-xs font-bold text-slate-800">
                Bill Items List ({enrichedBillItems.length} items · {billTotalQty} total pcs · Items Sum: {formatINR(itemsTotalAmount)})
              </div>
              {billItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBillItems([]);
                    syncTotalsFromItems([]);
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  Clear All Items
                </button>
              )}
            </div>
            <div className="max-h-[32vh] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2 w-10">#</th>
                    <th className="px-3 py-2">Parts Number / Description</th>
                    <th className="px-3 py-2 text-center">{formBranch} Stock</th>
                    <th className="px-3 py-2 text-center w-24">Qty</th>
                    <th className="px-3 py-2 text-right w-28">Rate (₹)</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                    <th className="px-3 py-2 text-right w-14">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {enrichedBillItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                        Upar se parts select karke <strong>+ Add Item</strong> dabayein (ek customer ke liye 50+ items add kar sakte hain).
                      </td>
                    </tr>
                  ) : (
                    enrichedBillItems.map((row, idx) => {
                      const isRowBad = row.qty <= 0 || row.qty > row.avail;
                      return (
                        <tr key={row.sku} className={isRowBad ? 'bg-rose-50/70' : 'hover:bg-slate-50'}>
                          <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <div className="font-mono text-[11px] font-bold text-slate-800">
                              {row.sku}
                              {row.hsnCode ? <span className="ml-1.5 text-slate-400">HSN: {row.hsnCode}</span> : null}
                            </div>
                            <div className="text-xs font-medium text-slate-700">{row.partName}</div>
                          </td>
                          <td className="px-3 py-2 text-center font-bold text-slate-700">{row.avail} pcs</td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              min="1"
                              max={Math.max(1, row.avail)}
                              value={row.qty}
                              onChange={(e) => handleUpdateBillRow(row.sku, 'qty', e.target.value)}
                              className={`w-20 rounded-lg border px-2 py-1 text-center text-xs font-bold ${
                                isRowBad ? 'border-rose-500 bg-rose-50 text-rose-700' : 'border-slate-300'
                              }`}
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min="0"
                              value={row.unitRate}
                              onChange={(e) => handleUpdateBillRow(row.sku, 'unitRate', e.target.value)}
                              className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs font-bold"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-slate-900">{formatINR(row.lineTotal)}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveBillRow(row.sku)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Remove Item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Total Amount -> Discounted Amount -> Amount Paid Comparison Section */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-2">
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Total Amount {canSeeMinSell ? `(Min Expected: ${formatINR(minExpected)})` : '(₹)'}
                <input
                  type="number"
                  min="0"
                  value={form.totalAmount}
                  onChange={(e) => {
                    const tot = Math.max(0, Number(e.target.value));
                    const disc = Math.min(tot, Math.max(0, Number(form.discountAmount || 0)));
                    const discAmt = Math.max(0, tot - disc);
                    setForm((prev) => ({
                      ...prev,
                      totalAmount: tot,
                      discountAmount: disc,
                      discountedAmount: discAmt,
                      paidAmount: prev.paymentMode === 'Free/Goodwill' ? 0 : paidAutoSync ? discAmt : Math.min(discAmt, Number(prev.paidAmount || 0)),
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                />
              </label>

              {/* Discounted Amount right below Total Amount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block text-xs font-medium text-slate-700">
                  Discounted Amount (Final Bill ₹) *
                  <input
                    type="number"
                    min="0"
                    max={effectiveTotalAmount}
                    value={form.discountedAmount}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value));
                      const disc = Math.max(0, Number((effectiveTotalAmount - val).toFixed(2)));
                      setForm((prev) => ({
                        ...prev,
                        discountedAmount: val,
                        discountAmount: disc,
                        paidAmount: prev.paymentMode === 'Free/Goodwill' ? 0 : paidAutoSync ? val : Math.min(val, Number(prev.paidAmount || 0)),
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-emerald-400 bg-white px-3 py-2 text-sm font-extrabold text-emerald-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Discount Given (₹)
                  <input
                    type="number"
                    min="0"
                    max={effectiveTotalAmount}
                    value={form.discountAmount}
                    onChange={(e) => {
                      const disc = Math.min(effectiveTotalAmount, Math.max(0, Number(e.target.value)));
                      const discAmt = Math.max(0, Number((effectiveTotalAmount - disc).toFixed(2)));
                      setForm((prev) => ({
                        ...prev,
                        discountAmount: disc,
                        discountedAmount: discAmt,
                        paidAmount: prev.paymentMode === 'Free/Goodwill' ? 0 : paidAutoSync ? discAmt : Math.min(discAmt, Number(prev.paidAmount || 0)),
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"
                  />
                </label>
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Amount Paid ko <strong>Discounted Amount ({formatINR(effectiveDiscountedAmount)})</strong> se compare karke Paid / Half Paid decide kiya jayega.
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-700">
                  Amount Paid Now (0 = Unpaid, Less = Half Paid)
                  <input
                    type="number"
                    min="0"
                    max={effectiveDiscountedAmount}
                    disabled={form.paymentMode === 'Free/Goodwill'}
                    value={form.paymentMode === 'Free/Goodwill' ? 0 : form.paidAmount}
                    onChange={(e) => {
                      setPaidAutoSync(false);
                      const val = Math.max(0, Math.min(effectiveDiscountedAmount, Number(e.target.value)));
                      setForm({ ...form, paidAmount: val });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold disabled:bg-slate-100"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Payment Mode
                  <select
                    value={form.paymentMode}
                    onChange={(e) => {
                      const mode = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        paymentMode: mode,
                        paidAmount: mode === 'Free/Goodwill' ? 0 : paidAutoSync ? effectiveDiscountedAmount : prev.paidAmount,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option>Cash</option>
                    <option>UPI</option>
                    <option>Credit</option>
                    <option>Free/Goodwill</option>
                  </select>
                </label>
              </div>

              {/* Live Paid vs Discounted Amount Comparison Banner */}
              <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                liveBillPayStatus === 'Paid'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : liveBillPayStatus === 'Half Paid'
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">Payment Status Decision:</span>
                  <Badge tone={liveBillPayStatus === 'Paid' ? 'green' : liveBillPayStatus === 'Half Paid' ? 'amber' : 'red'}>
                    {liveBillPayStatus === 'Paid' ? 'FULL PAID' : liveBillPayStatus.toUpperCase()}
                  </Badge>
                </div>
                <div className="mt-1 text-[11px]">
                  Discounted Bill: <strong>{formatINR(effectiveDiscountedAmount)}</strong> · Paid: <strong>{formatINR(effectivePaidAmount)}</strong> · Balance Due: <strong>{formatINR(liveBillDue)}</strong>
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:border-emerald-400 hover:bg-emerald-50">
                <Camera className="h-4 w-4 text-emerald-700" />
                {photoName ? `Selected: ${photoName} (SHA-256 Hashed)` : 'Upload / Click Bill Photo (Detects Duplicate Bills!)'}
                <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800">
              Match Bill &amp; Save ({enrichedBillItems.length > 0 ? `${enrichedBillItems.length} Items` : 'Review'})
            </button>
          </div>
        </form>
      </Modal>

      {/* Bill Match Confirmation Popup before Final Save */}
      <Modal
        open={showConfirmBill}
        onClose={() => !billSubmitting && setShowConfirmBill(false)}
        size="max-w-4xl"
        title={`Confirm & Match Bill — ${form.bookId} #${form.serialNo}`}
        subtitle="Final save karne se pehle bill ke sabhi items, Total Amount, Discounted Amount aur Paid/Half Paid status match kar lein."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Customer / Place</div>
              <div className="font-extrabold text-slate-900">{form.customer}{form.customerPlace ? ` · ${form.customerPlace}` : ''}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Branch, Book &amp; Date</div>
              <div className="font-bold text-slate-900">{formBranch} · {form.bookId} #{form.serialNo} · {form.date}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Items &amp; Quantity</div>
              <div className="font-bold text-slate-900">{enrichedBillItems.length} Parts · {billTotalQty} pcs</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Payment Mode / Vehicle</div>
              <div className="font-bold text-slate-900">{form.paymentMode}{form.vehicleNo ? ` · ${form.vehicleNo}` : ''}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="max-h-[38vh] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Parts Number / Description</th>
                    <th className="px-3 py-2 text-center">{formBranch} Stock</th>
                    <th className="px-3 py-2 text-center">Qty</th>
                    <th className="px-3 py-2 text-right">Rate (₹)</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {enrichedBillItems.map((row, idx) => (
                    <tr key={row.sku} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] font-bold text-slate-900">{row.sku}</div>
                        <div className="text-xs text-slate-700">{row.partName}</div>
                      </td>
                      <td className="px-3 py-2 text-center text-slate-600">{row.avail} pcs</td>
                      <td className="px-3 py-2 text-center font-extrabold text-sky-700">{row.qty} pcs</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-700">{formatINR(row.unitRate)}</td>
                      <td className="px-3 py-2 text-right font-bold text-slate-900">{formatINR(row.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs tabular-nums">
            <div>
              <div className="text-[11px] text-slate-500">Total Amount</div>
              <div className="text-sm font-bold text-slate-900">{formatINR(effectiveTotalAmount)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Discount Given</div>
              <div className="text-sm font-bold text-amber-700">− {formatINR(effectiveDiscountGiven)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Discounted Amount</div>
              <div className="text-sm font-extrabold text-emerald-800">{formatINR(effectiveDiscountedAmount)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Amount Paid Now</div>
              <div className="text-sm font-extrabold text-sky-800">{formatINR(effectivePaidAmount)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Status Decision</div>
              <div className="mt-0.5">
                <Badge tone={liveBillPayStatus === 'Paid' ? 'green' : liveBillPayStatus === 'Half Paid' ? 'amber' : 'red'}>
                  {liveBillPayStatus === 'Paid' ? 'Full Paid' : `${liveBillPayStatus} (Due ${formatINR(liveBillDue)})`}
                </Badge>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={billSubmitting}
              onClick={() => setShowConfirmBill(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Cancel / Edit Bill
            </button>
            <button
              type="button"
              disabled={billSubmitting}
              onClick={handleFinalSubmitBill}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-800 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {billSubmitting ? 'Saving...' : offlineMode ? 'OK — Save to Offline Queue' : `OK — Save Bill (${enrichedBillItems.length} Items)`}
            </button>
          </div>
        </div>
      </Modal>

      {/* View All Items inside a Multi-Item Bill */}
      <Modal
        open={!!viewItemsBill}
        onClose={() => setViewItemsBill(null)}
        size="max-w-3xl"
        title={`Bill Items — ${viewItemsBill?.bookId} #${viewItemsBill?.serialNo}`}
        subtitle={viewItemsBill ? `${viewItemsBill.customer} · ${viewItemsBill.branch} · ${viewItemsBill.date}` : ''}
      >
        {viewItemsBill && (
          <div className="space-y-3">
            <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Parts Number / Description</th>
                    <th className="px-3 py-2 text-center">Qty</th>
                    {!isPartsManager && <th className="px-3 py-2 text-right">Rate</th>}
                    {!isPartsManager && <th className="px-3 py-2 text-right">Total</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(viewItemsBill.items || []).map((it, idx) => (
                    <tr key={`${it.sku}-${idx}`}>
                      <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] font-bold text-slate-900">{it.sku}</div>
                        <div className="text-xs text-slate-700">{it.partName}</div>
                      </td>
                      <td className="px-3 py-2 text-center font-bold">{it.qty} pcs</td>
                      {!isPartsManager && <td className="px-3 py-2 text-right">{formatINR(it.unitRate)}</td>}
                      {!isPartsManager && <td className="px-3 py-2 text-right font-bold">{formatINR(it.lineTotal)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!isPartsManager && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-xs">
                <span>Total: <strong>{formatINR(viewItemsBill.totalAmount || viewItemsBill.billedAmount)}</strong></span>
                <span>Discount: <strong>−{formatINR(viewItemsBill.discountAmount || 0)}</strong></span>
                <span>Discounted Bill: <strong className="text-emerald-800">{formatINR(viewItemsBill.billedAmount)}</strong></span>
                <span>Paid: <strong className="text-sky-800">{formatINR(viewItemsBill.paidAmount ?? viewItemsBill.billedAmount)}</strong></span>
              </div>
            )}
            {(returnsByBillId.get(viewItemsBill.id) || []).length > 0 && (
              <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-violet-900">
                  <RotateCcw className="h-3.5 w-3.5" /> Return / Exchange History
                </div>
                {(returnsByBillId.get(viewItemsBill.id) || []).map((ret) => (
                  <div key={ret.id} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-[11px] text-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900">{ret.id} · {ret.date}</span>
                      <Badge tone={ret.approvalStatus === 'Approved' ? 'green' : ret.approvalStatus === 'Rejected' ? 'red' : 'amber'}>
                        {ret.approvalStatus || 'Pending'}
                      </Badge>
                    </div>
                    <div className="mt-1 text-slate-600">
                      {(ret.items || []).map((it) => `${it.sku} (${it.qty} pcs · ${it.condition || 'Good'})`).join(', ')}
                    </div>
                    {!isPartsManager && (
                      <div className="mt-1 font-semibold text-violet-800">
                        Refund: {formatINR(ret.refundAmount)} · Mode: {ret.refundMode}
                        {Number(ret.cashRefunded || 0) > 0 && ` · Refunded: ${formatINR(ret.cashRefunded)}`}
                        {Number(ret.dueAdjusted || 0) > 0 && ` · Due Adjusted: ${formatINR(ret.dueAdjusted)}`}
                      </div>
                    )}
                    {ret.reason && <div className="mt-0.5 text-slate-500">Reason: {ret.reason}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Edit Bill Modal */}
      <Modal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title={`Edit Bill — ${editTarget?.bookId} #${editTarget?.serialNo}`}
        subtitle="Any changes made here are recorded in the Admin Audit Log."
      >
        {editTarget && (
          <form onSubmit={handleConfirmEditBill} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-700">
              Customer Name *
              <input required value={editForm.customer} onChange={(e) => setEditForm({ ...editForm, customer: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Printed Serial No. *
              <input type="number" required value={editForm.serialNo} onChange={(e) => setEditForm({ ...editForm, serialNo: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Bill Date *
              <input type="date" required value={editForm.date || ''} onChange={(e) => setEditForm({ ...editForm, date: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Customer Place / Village
              <input value={editForm.customerPlace} onChange={(e) => setEditForm({ ...editForm, customerPlace: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Vehicle Number
              <input value={editForm.vehicleNo} onChange={(e) => setEditForm({ ...editForm, vehicleNo: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
            </label>
            {!isPartsManager && (
              <>
                <label className="text-xs font-medium text-slate-700">
                  Billed Amount (₹)
                  <input type="number" min="0" value={editForm.billedAmount} onChange={(e) => setEditForm({ ...editForm, billedAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Paid Amount (₹)
                  <input type="number" min="0" max={editForm.billedAmount} value={editForm.paidAmount} onChange={(e) => setEditForm({ ...editForm, paidAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
                </label>
              </>
            )}
            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Payment Mode
              <select value={editForm.paymentMode} onChange={(e) => setEditForm({ ...editForm, paymentMode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option>Cash</option>
                <option>UPI</option>
                <option>Credit</option>
                <option>Free/Goodwill</option>
              </select>
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">Save Bill Changes</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Collect Due Payment Modal */}
      <Modal
        open={!!payTarget}
        onClose={() => setPayTarget(null)}
        title={`Collect Due Payment — ${payTarget?.bookId} #${payTarget?.serialNo}`}
        subtitle="Collected due Accountant approval queue me jayega; Accountant approve karne par hi Paid aur Balance update hoga."
      >
        {payTarget && (
          <form onSubmit={handleConfirmPayDue} className="space-y-3">
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              Customer: <strong>{payTarget.customer}</strong> · Total: {formatINR(payTarget.billedAmount)} · Already Paid: {formatINR(payTarget.paidAmount ?? 0)}
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Amount Receiving Now (₹)
              <input type="number" min="1" max={Math.max(1, payTarget.billedAmount - (payTarget.paidAmount ?? 0))} required value={payInput} onChange={(e) => setPayInput(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Payment Mode
              <select value={payModeInput} onChange={(e) => setPayModeInput(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option>UPI</option>
                <option>Cash</option>
                <option>NEFT</option>
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white">Record Payment</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
