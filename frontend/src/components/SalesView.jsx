import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileCheck2,
  Filter,
  Lock,
  MessageSquareText,
  Plus,
  RefreshCcw,
  Repeat,
  Search,
  ShieldCheck,
  Tractor,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Badge, Card, RbacHiddenPill, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR, isInsuranceValid, validateBroker } from '../utils/fraudEngine';
import { SHOWROOM_MISP_CODE } from '../data/constants';

function computeDealFinancials(s) {
  const salePrice = Number(s.salePrice || 0);
  const exchangeDeduct = s.exchangeTractor ? Number(s.exchangeDetails?.valuationAmount || 0) : 0;
  const netPayable = Math.max(0, salePrice - exchangeDeduct);
  const totalPaid = (s.payments || [])
    .filter((p) => p.mode !== 'Exchange Adjustment' && (p.approvalStatus || 'Approved') === 'Approved')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const balanceDue = Math.max(0, netPayable - totalPaid);
  return { salePrice, exchangeDeduct, netPayable, totalPaid, balanceDue };
}

export function SalesView({
  t,
  role,
  branchFilter,
  sales,
  brokers,
  oldTractors = [],
  onAddSale,
  onAttemptGatePass,
  onFixInsuranceCode,
  onReconcileBank,
  onOpenCustomer,
  onOpenOldTractors,
  onEditComment,
  onDeleteComment,
  onApprovePayment,
}) {
  const isOwner = role === 'owner';
  const isAccountant = role === 'accountant';
  const canEditComments = role === 'owner' || role === 'manager';
  const canSeeMargin = role === 'owner';
  const canSeePayouts = role === 'owner' || role === 'accountant';

  const [showAdd, setShowAdd] = useState(false);
  const [editCommentTarget, setEditCommentTarget] = useState(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [subTab, setSubTab] = useState('deals');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  // Unified Filter Dropdown State + Click-Outside auto close
  const [filterOpen, setFilterOpen] = useState(false);
  const filterBoxRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (filterBoxRef.current && !filterBoxRef.current.contains(e.target)) {
        setFilterOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setFilterOpen(false);
    }
    if (filterOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [filterOpen]);
  const [dueFilter, setDueFilter] = useState('ALL'); // ALL | DUE_SORTED | PAID
  const [exchangeFilter, setExchangeFilter] = useState('ALL'); // ALL | EXCHANGE_ALL | EXCHANGE_STOCK
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [form, setForm] = useState({
    branch: 'HQ',
    customer: '',
    phone: '',
    customerVillage: '',
    vehicleNo: '',
    model: 'Mahindra 575 DI XP Plus',
    chassisNo: '',
    salePrice: 760000,
    purchaseCost: 695000,
    salesmanName: '',
    salesmanCommission: 4000,
    financer: 'Mahindra Finance',
    loanAmount: 550000,
    expectedFinancePayoutPct: 2.0,
    oemSchemeExpected: 18000,
    insurer: 'IFFCO Tokio',
    insurancePremium: 16500,
    insuranceCode: 'POSP-MGR-774',
    brokerId: 'BRK-03',
    brokerName: '',
    brokerPhone: '',
    brokerPlace: '',
    brokerClaimAmount: 6000,
    exchangeTractor: false,
    exchangeOldBrand: '',
    exchangeOldModel: '',
    exchangeValuation: 0,
    managerComment: '',
  });

  // Combined Exchange + Direct Old Tractor In-Stock count
  const exchangeInStockCount = useMemo(() => {
    const fromSales = sales.filter(
      (s) =>
        (branchFilter === 'ALL' || s.branch === branchFilter) &&
        s.exchangeTractor &&
        (s.exchangeDetails?.resaleStatus || 'In Stock') !== 'Sold'
    ).length;
    const fromDirect = oldTractors.filter(
      (p) =>
        (branchFilter === 'ALL' || p.branch === branchFilter) &&
        (p.resaleStatus || 'In Stock') !== 'Sold'
    ).length;
    return fromSales + fromDirect;
  }, [sales, oldTractors, branchFilter]);

  const activeFilterCount =
    (dueFilter !== 'ALL' ? 1 : 0) +
    (exchangeFilter !== 'ALL' ? 1 : 0) +
    (dateFrom || dateTo ? 1 : 0);

  const filteredSales = useMemo(() => {
    const q = (appliedSearch || searchInput).toLowerCase().trim();
    let list = sales.filter((s) => {
      if (branchFilter !== 'ALL' && s.branch !== branchFilter) return false;
      if (q) {
        const hay = `${s.id} ${s.customer} ${s.phone} ${s.vehicleNo || ''} ${s.chassisNo} ${s.model}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const { balanceDue } = computeDealFinancials(s);
      if (dueFilter === 'DUE_SORTED' && balanceDue <= 0) return false;
      if (dueFilter === 'PAID' && balanceDue > 0) return false;

      if (exchangeFilter === 'EXCHANGE_ALL' && !s.exchangeTractor) return false;
      if (
        exchangeFilter === 'EXCHANGE_STOCK' &&
        (!s.exchangeTractor || (s.exchangeDetails?.resaleStatus || 'In Stock') === 'Sold')
      ) {
        return false;
      }

      if (dateFrom && s.date < dateFrom) return false;
      if (dateTo && s.date > dateTo) return false;
      return true;
    });

    if (dueFilter === 'DUE_SORTED') {
      list = [...list].sort((a, b) => computeDealFinancials(b).balanceDue - computeDealFinancials(a).balanceDue);
    }
    return list;
  }, [sales, branchFilter, appliedSearch, searchInput, dueFilter, exchangeFilter, dateFrom, dateTo]);

  const directOldInStockForFilter = useMemo(() => {
    if (exchangeFilter !== 'EXCHANGE_STOCK' && exchangeFilter !== 'EXCHANGE_ALL') return [];
    return oldTractors.filter((p) => {
      if (branchFilter !== 'ALL' && p.branch !== branchFilter) return false;
      if (exchangeFilter === 'EXCHANGE_STOCK' && p.resaleStatus === 'Sold') return false;
      if (dateFrom && p.date < dateFrom) return false;
      if (dateTo && p.date > dateTo) return false;
      return true;
    });
  }, [oldTractors, exchangeFilter, branchFilter, dateFrom, dateTo]);

  const pendingPaymentsList = useMemo(() => {
    const out = [];
    filteredSales.forEach((s) => {
      (s.payments || []).forEach((p) => {
        if (p.mode !== 'Exchange Adjustment' && p.approvalStatus === 'Pending') {
          out.push({ saleId: s.id, customer: s.customer, model: s.model, branch: s.branch, payment: p });
        }
      });
    });
    return out;
  }, [filteredSales]);

  const salesPage = usePagination(filteredSales, 50);
  const reconPage = usePagination(filteredSales, 50);

  useEffect(() => {
    salesPage.setPage(1);
    reconPage.setPage(1);
  }, [branchFilter, appliedSearch, searchInput, dueFilter, exchangeFilter, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.customer || !form.chassisNo) return;
    if (form.brokerId === '__NEW__' && !String(form.brokerName || '').trim()) return;
    const ok = await onAddSale(form);
    if (ok !== false) {
      setShowAdd(false);
      setForm({ ...form, customer: '', phone: '', vehicleNo: '', chassisNo: '', brokerName: '', brokerPhone: '', managerComment: '' });
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.sales}
        subtitle={`Master Showroom Insurance Code: ${SHOWROOM_MISP_CODE} · Search, Unified Filters, Auto Exchange Deduction & Old Tractor Stock.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenOldTractors && (
              <button
                onClick={onOpenOldTractors}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Repeat className="h-4 w-4 text-amber-700" />
                Old Tractor Stock ({exchangeInStockCount})
              </button>
            )}
            {(role === 'owner' || role === 'manager' || role === 'accountant') && (
              <button
                onClick={() => setShowAdd(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800"
              >
                <Plus className="h-4 w-4" /> New Tractor Deal
              </button>
            )}
          </div>
        }
      />

      {/* Dedicated View Switcher */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setSubTab('deals')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            subTab === 'deals' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Tractor className="h-3.5 w-3.5" /> Tractor Deals ({filteredSales.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('recon')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            subTab === 'recon' ? 'bg-sky-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" /> F&amp;I &amp; OEM Bank Reconciliation
        </button>
      </div>

      {subTab === 'deals' ? (
        <>
          {/* Search Bar + Unified Filter Dropdown */}
          <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(searchInput);
              }}
              className="flex w-full sm:w-auto sm:flex-1 sm:min-w-[240px] items-center gap-2"
            >
              <div className="relative flex-1 min-w-0 sm:max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (!e.target.value) setAppliedSearch('');
                  }}
                  placeholder="Search Customer Name, Vehicle No., Phone or Chassis..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Search className="h-3.5 w-3.5" /> Search
              </button>
            </form>

            <div ref={filterBoxRef} className="relative flex items-center gap-2">
              {activeFilterCount > 0 && (
                <button
                  onClick={() => {
                    setDueFilter('ALL');
                    setExchangeFilter('ALL');
                    setDateFrom('');
                    setDateTo('');
                  }}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Clear ({activeFilterCount})
                </button>
              )}
              <button
                onClick={() => setFilterOpen(!filterOpen)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                  activeFilterCount > 0
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Filter className="h-4 w-4" />
                Filter
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-emerald-700 px-1.5 py-0.5 text-[10px] text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Unified Filter Dropbox */}
              {filterOpen && (
                <div className="absolute right-0 top-12 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-extrabold text-slate-900">Filter Tractor Deals</span>
                    <div className="flex items-center gap-3">
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setDueFilter('ALL');
                            setExchangeFilter('ALL');
                            setDateFrom('');
                            setDateTo('');
                          }}
                          className="text-xs font-bold text-rose-600 hover:underline"
                        >
                          Reset
                        </button>
                      )}
                      <button onClick={() => setFilterOpen(false)} className="text-xs font-bold text-emerald-700 hover:underline">Done</button>
                    </div>
                  </div>

                  {/* 1. Due Vehicles Filter */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Due / Payment Status
                    </label>
                    <select
                      value={dueFilter}
                      onChange={(e) => setDueFilter(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      <option value="ALL">All Deals</option>
                      <option value="DUE_SORTED">Due Vehicles (Sorted High → Low Due)</option>
                      <option value="PAID">Fully Paid Only</option>
                    </select>
                  </div>

                  {/* 2. Exchange Tractor Stock Filter */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Exchange / Old Tractor Stock ({exchangeInStockCount} In Stock)
                    </label>
                    <select
                      value={exchangeFilter}
                      onChange={(e) => setExchangeFilter(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      <option value="ALL">All Deals</option>
                      <option value="EXCHANGE_STOCK">Exchange & Old Tractors In Stock ({exchangeInStockCount})</option>
                      <option value="EXCHANGE_ALL">All Exchange Deals</option>
                    </select>
                  </div>

                  {/* 3. Date of Purchase Filter */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Date of Purchase
                    </label>
                    <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        title="From Date"
                      />
                      <input
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        title="To Date"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Direct Old Tractor Stock Results when Exchange Stock filter is active */}
          {directOldInStockForFilter.length > 0 && (
            <Card className="border-amber-300 bg-amber-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-amber-900">
                    🚜 Direct Old Tractor Purchases Also in Stock ({directOldInStockForFilter.length})
                  </h4>
                  <p className="text-[11px] text-amber-800">
                    Ye tractors direct purchase page se kharide gaye hain aur stock me available hain.
                  </p>
                </div>
                {onOpenOldTractors && (
                  <button onClick={onOpenOldTractors} className="rounded-lg bg-amber-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-800">
                    Manage Old Tractor Stock →
                  </button>
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {directOldInStockForFilter.map((ot) => (
                  <Badge key={ot.id} tone="amber">
                    {ot.brand} {ot.model} ({ot.regNo || ot.branch}) — {formatINR(ot.purchasePrice)} · {ot.resaleStatus}
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          {/* Pending Accountant Approval Queue for Tractor Installment Payments */}
          {pendingPaymentsList.length > 0 && (
            <Card className="overflow-hidden border-amber-300 bg-amber-50/40">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-100/60 px-5 py-3">
                <div>
                  <h4 className="text-xs font-extrabold text-amber-950">
                    ⏳ Pending Installment Payments Waiting Accountant Approval ({pendingPaymentsList.length})
                  </h4>
                  <p className="text-[11px] text-amber-800">
                    Jab Accountant Approve karega, tabhi ye amount Paid Received me judega aur Balance Due se deduct hoga.
                  </p>
                </div>
                <Badge tone="amber">{pendingPaymentsList.length} Pending</Badge>
              </div>
              <div className="divide-y divide-amber-200/70 tabular-nums">
                {pendingPaymentsList.map(({ saleId, customer, model, branch, payment }) => (
                  <div key={`${saleId}-${payment.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-xs">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{saleId}</span>
                        <span className="font-bold text-slate-900">{customer}</span>
                        <Badge tone="slate">{branch}</Badge>
                        <Badge tone="blue">{payment.mode}</Badge>
                        <span className="text-[11px] text-slate-500">{model} · {payment.date}</span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        By: {payment.receivedBy || 'Manager'} {payment.referenceNo ? `· Ref: ${payment.referenceNo}` : ''}{' '}
                        {payment.note ? `· "${payment.note}"` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-amber-900">{formatINR(payment.amount)}</span>
                      {isAccountant && onApprovePayment && (
                        <>
                          <button
                            type="button"
                            onClick={() => onApprovePayment(saleId, payment.id, 'Approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onApprovePayment(saleId, payment.id, 'Rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenCustomer?.(saleId)}
                        className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-50"
                      >
                        Open File →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Sales Deals List */}
          <div className="grid grid-cols-1 gap-4">
            {salesPage.paginatedItems.length === 0 ? (
              <Card className="p-10 text-center text-xs font-semibold text-slate-500">
                No deals match your search / filter criteria.
              </Card>
            ) : (
              salesPage.paginatedItems.map((s) => {
                const insOk = isInsuranceValid(s.insuranceCode);
                const broker = brokers.find((b) => b.id === s.brokerId);
                const brokerIssues = isOwner ? validateBroker(broker, brokers) : [];
                const expectedFinPayout = Math.round((s.loanAmount * (s.expectedFinancePayoutPct || 0)) / 100);
                const tdsAmt = Math.round((s.brokerClaimAmount || 0) * 0.05);
                const { salePrice, exchangeDeduct, netPayable, totalPaid, balanceDue } = computeDealFinancials(s);
                const sm = s.salesman || {};
                const bd = s.brokerDetails || {};

                return (
                  <Card key={s.id} className="overflow-hidden transition hover:border-slate-300 hover:shadow-md">
                    <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900">{s.id}</span>
                          <Badge tone="dark">{s.branch}</Badge>
                          <span className="text-sm font-bold text-slate-800">{s.model}</span>
                          {s.vehicleNo && <Badge tone="blue">{s.vehicleNo}</Badge>}
                          {s.exchangeTractor && <Badge tone="amber">Exchange Tractor (−{formatINR(exchangeDeduct)})</Badge>}
                          {balanceDue > 0 && <Badge tone="red">Due: {formatINR(balanceDue)}</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Customer:{' '}
                          <button
                            onClick={() => onOpenCustomer?.(s.id)}
                            className="font-bold text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900"
                          >
                            {s.customer}
                          </button>{' '}
                          ({s.phone}{s.customerVillage ? ` · ${s.customerVillage}` : ''}) · Chassis:{' '}
                          <span className="font-mono font-semibold text-slate-700">{s.chassisNo}</span> · Date: {s.date}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => onOpenCustomer?.(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
                        >
                          View Customer File <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        {s.gatePassIssued ? (
                          <Badge tone="green">
                            <ShieldCheck className="h-3.5 w-3.5" /> Gate Pass Issued
                          </Badge>
                        ) : (
                          <button
                            onClick={() => onAttemptGatePass(s.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <FileCheck2 className="h-3.5 w-3.5" /> Generate Delivery Gate Pass
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
                      {/* Price, Exchange Deduction & Margin */}
                      <div className="rounded-lg border border-slate-200 p-3 tabular-nums">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Price & Exchange Deduction</div>
                        <div className="mt-1 text-base font-extrabold text-slate-900">{formatINR(netPayable)}</div>
                        {exchangeDeduct > 0 ? (
                          <div className="mt-1 text-[11px] text-amber-800 font-semibold">
                            Gross {formatINR(salePrice)} − Exchange {formatINR(exchangeDeduct)}
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-slate-500">Down Pay: {formatINR(s.downPayment)} ({s.downPaymentMode})</div>
                        )}
                        <div className="mt-1.5">
                          {canSeeMargin ? (
                            <Badge tone="green">Gross Margin: {formatINR(s.salePrice - s.purchaseCost)}</Badge>
                          ) : (
                            <RbacHiddenPill />
                          )}
                        </div>
                      </div>

                      {/* Insurance MISP Lock (Alerts shown ONLY to Owner!) */}
                      <div className={`rounded-lg border p-3 ${isOwner && !insOk ? 'border-rose-300 bg-rose-50/60' : insOk ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}`}>
                        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <span>Insurance Details</span>
                          {insOk ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : isOwner ? <AlertTriangle className="h-4 w-4 text-rose-600" /> : null}
                        </div>
                        <div className="mt-1 text-xs font-semibold text-slate-800">{s.insurer} ({formatINR(s.insurancePremium)})</div>
                        <div className={`mt-1 font-mono text-xs font-bold ${insOk ? 'text-emerald-700' : isOwner ? 'text-rose-700' : 'text-slate-600'}`}>
                          Code: {s.insuranceCode}
                        </div>
                        {isOwner && !insOk && (
                          <div className="mt-2 space-y-1.5">
                            <p className="text-[11px] font-semibold text-rose-700">
                              ⚠️ Manager Personal ID! Commission leak blocked.
                            </p>
                            <button
                              onClick={() => onFixInsuranceCode(s.id)}
                              className="rounded bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-800"
                            >
                              Switch to Showroom MISP Code
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Finance & OEM Scheme */}
                      <div className="rounded-lg border border-slate-200 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Financer & OEM Incentive</div>
                        <div className="mt-1 text-xs font-semibold text-slate-800">{s.financer} · Loan {formatINR(s.loanAmount)}</div>
                        {canSeePayouts ? (
                          <div className="mt-1.5 space-y-1 text-xs tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Financer Payout:</span>
                              <span className={s.financePayoutReceived >= expectedFinPayout ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
                                {formatINR(s.financePayoutReceived)} / {formatINR(expectedFinPayout)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">OEM Scheme:</span>
                              <span className={s.oemSchemeReceived >= s.oemSchemeExpected ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                                {formatINR(s.oemSchemeReceived)} / {formatINR(s.oemSchemeExpected)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2"><RbacHiddenPill /></div>
                        )}
                      </div>

                      {/* Broker Verification (Fraud alerts ONLY for Owner) */}
                      <div className={`rounded-lg border p-3 ${isOwner && brokerIssues.length > 0 ? 'border-amber-300 bg-amber-50/50' : 'border-slate-200'}`}>
                        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          <span>Broker & TDS 194H</span>
                          <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                        {!broker && !bd.name ? (
                          <p className="mt-2 text-xs font-medium text-emerald-700">Direct Customer Sale (₹0 Broker)</p>
                        ) : (
                          <div className="mt-1 space-y-1">
                            <div className="text-xs font-bold text-slate-900">{bd.name || broker?.name}</div>
                            <div className="text-xs text-slate-600 tabular-nums">
                              Claim: {formatINR(s.brokerClaimAmount)} · TDS (5%): {formatINR(tdsAmt)}
                            </div>
                            {isOwner && brokerIssues.length > 0 ? (
                              <div className="space-y-1 pt-1">
                                {brokerIssues.map((iss, i) => (
                                  <div key={i} className="text-[11px] font-semibold text-rose-700">• {iss}</div>
                                ))}
                              </div>
                            ) : (
                              <Badge tone="green">Logged</Badge>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Salesman Commission | Broker Place | Installments Paid/Due */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-xs tabular-nums">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="inline-flex items-center gap-1.5 text-slate-700">
                          <Briefcase className="h-3.5 w-3.5 text-emerald-600" />
                          Salesman: <strong>{sm.name || 'Unassigned'}</strong>
                          {sm.commissionAmount > 0 && (
                            <Badge tone={sm.commissionStatus === 'Paid' ? 'green' : 'amber'}>
                              Comm {formatINR(sm.commissionAmount)} ({sm.commissionStatus || 'Pending'})
                            </Badge>
                          )}
                        </span>
                        {(bd.place || broker?.place) && (
                          <span className="text-slate-600">
                            Broker Place: <strong className="text-slate-800">{bd.place || broker?.place}</strong>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-700">
                          <CreditCard className="h-3.5 w-3.5 text-sky-600" />
                          Approved Paid: <strong className="text-emerald-700">{formatINR(totalPaid)}</strong> ({(s.payments || []).length} inst.) · Due:{' '}
                          <strong className={balanceDue > 0 ? 'text-rose-700' : 'text-emerald-700'}>{formatINR(balanceDue)}</strong>
                        </span>
                        {(s.payments || []).some((p) => p.approvalStatus === 'Pending') && (
                          <Badge tone="amber">
                            {(s.payments || []).filter((p) => p.approvalStatus === 'Pending').length} Pending Approval
                          </Badge>
                        )}
                      </div>
                    </div>

                    {s.managerComment && (() => {
                      const latestCmt = (s.comments && s.comments.length > 0) ? s.comments[s.comments.length - 1] : null;
                      const cmtId = latestCmt ? latestCmt.id : 'legacy';
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-sky-50/50 px-5 py-2 text-xs text-slate-700">
                          <div className="flex items-center gap-2">
                            <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                            <span><strong>Manager Note:</strong> {s.managerComment}</span>
                          </div>
                          {canEditComments && (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => { setEditCommentTarget({ saleId: s.id, commentId: cmtId }); setEditCommentText(s.managerComment); }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                                title="Edit Comment"
                              >
                                <Edit3 className="h-3 w-3" /> Edit
                              </button>
                              <button
                                onClick={() => onDeleteComment?.(s.id, cmtId)}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                                title="Delete Comment"
                              >
                                <Trash2 className="h-3 w-3" /> Delete
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {s.exchangeNote && (
                      <div className="border-t border-amber-200 bg-amber-50/70 px-5 py-2 text-xs font-medium text-amber-900">
                        🔄 Exchange Note: {s.exchangeNote}
                      </div>
                    )}
                  </Card>
                );
              })
            )}
          </div>
          <Card className="overflow-hidden">
            <PaginationBar
              page={salesPage.page}
              totalPages={salesPage.totalPages}
              totalItems={salesPage.totalItems}
              pageSize={50}
              onPageChange={salesPage.setPage}
            />
          </Card>
        </>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Bank Statement Reconciliation (Financer + OEM Incentives)</h3>
              <p className="text-xs text-slate-500">
                Financer commission aur company schemes seedha Showroom Current A/C me credit hua ya nahi — ek click me match karein.
              </p>
            </div>
            {(role === 'owner' || role === 'accountant') && (
              <button
                onClick={onReconcileBank}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
              >
                <RefreshCcw className="h-3.5 w-3.5" /> Simulate Bank CSV Credit Match
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Deal / Chassis</th>
                  <th className="px-4 py-3">Financer</th>
                  <th className="px-4 py-3 text-right">Expected Payout</th>
                  <th className="px-4 py-3 text-right">Bank Received</th>
                  <th className="px-4 py-3 text-right">OEM Expected</th>
                  <th className="px-4 py-3 text-right">OEM Received</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {reconPage.paginatedItems.map((s) => {
                  const expF = Math.round((s.loanAmount * (s.expectedFinancePayoutPct || 0)) / 100);
                  const gap = (expF - (s.financePayoutReceived || 0)) + ((s.oemSchemeExpected || 0) - (s.oemSchemeReceived || 0));
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{s.id} · {s.customer}</div>
                        <div className="font-mono text-[11px] text-slate-500">{s.chassisNo}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{s.financer}</td>
                      <td className="px-4 py-3 text-right">{canSeePayouts ? formatINR(expF) : <RbacHiddenPill />}</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-700">{canSeePayouts ? formatINR(s.financePayoutReceived) : <RbacHiddenPill />}</td>
                      <td className="px-4 py-3 text-right">{canSeePayouts ? formatINR(s.oemSchemeExpected) : <RbacHiddenPill />}</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-700">{canSeePayouts ? formatINR(s.oemSchemeReceived) : <RbacHiddenPill />}</td>
                      <td className="px-4 py-3">
                        {gap <= 0 ? (
                          <Badge tone="green">Matched in Bank</Badge>
                        ) : (
                          <Badge tone="red">Short / Pending {canSeePayouts ? formatINR(gap) : ''}</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={reconPage.page}
            totalPages={reconPage.totalPages}
            totalItems={reconPage.totalItems}
            pageSize={50}
            onPageChange={reconPage.setPage}
          />
        </Card>
      )}

      <Modal
        open={!!editCommentTarget}
        onClose={() => setEditCommentTarget(null)}
        title={`Edit Comment — ${editCommentTarget?.saleId || ''}`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editCommentTarget || !editCommentText.trim()) return;
            const ok = await onEditComment?.(editCommentTarget.saleId, editCommentTarget.commentId, editCommentText.trim());
            if (ok !== false) setEditCommentTarget(null);
          }}
          className="space-y-3"
        >
          <textarea
            required
            rows="3"
            value={editCommentText}
            onChange={(e) => setEditCommentText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditCommentTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">Save Comment</button>
          </div>
        </form>
      </Modal>

      {/* Add Tractor Sale Modal */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="New Tractor Deal"
        subtitle="Fill deal details. Exchange tractor price automatically deducts from Net Payable!"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">
            Branch
            <select value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Tractor Model
            <select value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>Mahindra 575 DI XP Plus</option>
              <option>Swaraj 744 FE</option>
              <option>Sonalika DI 745 III</option>
              <option>John Deere 5050 D</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Customer Name *
            <input required value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} placeholder="e.g. Rajesh Verma" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Customer Phone
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="98260XXXXX" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Vehicle Number (Optional)
            <input value={form.vehicleNo} onChange={(e) => setForm({ ...form, vehicleNo: e.target.value.toUpperCase() })} placeholder="MP-15-TR-XXXX" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Chassis No. (Unique Lock) *
            <input required value={form.chassisNo} onChange={(e) => setForm({ ...form, chassisNo: e.target.value.toUpperCase() })} placeholder="MBNAA57526X00999" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Sale Price (₹)
            <input type="number" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Loan Amount (₹)
            <input type="number" value={form.loanAmount} onChange={(e) => setForm({ ...form, loanAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Financer
            <select value={form.financer} onChange={(e) => setForm({ ...form, financer: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>Mahindra Finance</option>
              <option>HDFC Bank</option>
              <option>SBI Agri Loan</option>
              <option>Cholamandalam Finance</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Insurance MISP Code
            <input value={form.insuranceCode} onChange={(e) => setForm({ ...form, insuranceCode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Broker Claim
            <select
              value={form.brokerId}
              onChange={(e) => setForm({ ...form, brokerId: e.target.value, brokerName: '', brokerPhone: '' })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">No Broker (Direct Sale)</option>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
              <option value="__NEW__">+ Enter New Broker Name...</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Broker Amount (₹)
            <input type="number" value={form.brokerClaimAmount} onChange={(e) => setForm({ ...form, brokerClaimAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          {form.brokerId === '__NEW__' && (
            <>
              <label className="text-xs font-medium text-slate-700">
                New Broker Name *
                <input
                  required
                  value={form.brokerName}
                  onChange={(e) => setForm({ ...form, brokerName: e.target.value })}
                  placeholder="e.g. Mahesh Patel"
                  className="mt-1 w-full rounded-lg border border-emerald-400 bg-emerald-50/40 px-3 py-2 text-xs font-semibold"
                />
              </label>
              <label className="text-xs font-medium text-slate-700">
                New Broker Phone (Optional)
                <input
                  value={form.brokerPhone}
                  onChange={(e) => setForm({ ...form, brokerPhone: e.target.value })}
                  placeholder="e.g. 98260XXXXX"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
            </>
          )}
          <label className="text-xs font-medium text-slate-700">
            Salesman Name
            <input value={form.salesmanName} onChange={(e) => setForm({ ...form, salesmanName: e.target.value })} placeholder="e.g. Rohit Dubey" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Salesman Commission (₹)
            <input type="number" value={form.salesmanCommission} onChange={(e) => setForm({ ...form, salesmanCommission: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Customer Village / Place
            <input value={form.customerVillage} onChange={(e) => setForm({ ...form, customerVillage: e.target.value })} placeholder="e.g. Pipariya Kalan" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Broker Place / Village
            <input value={form.brokerPlace} onChange={(e) => setForm({ ...form, brokerPlace: e.target.value })} placeholder="e.g. Mandi Chowk" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            <input type="checkbox" checked={form.exchangeTractor} onChange={(e) => setForm({ ...form, exchangeTractor: e.target.checked })} />
            Customer giving Old Tractor in Exchange? (Price auto-deducts from Sale Price)
          </label>
          {form.exchangeTractor && (
            <>
              <label className="text-xs font-medium text-slate-700">
                Old Tractor Model
                <input value={form.exchangeOldModel} onChange={(e) => setForm({ ...form, exchangeOldModel: e.target.value })} placeholder="e.g. Sonalika 35" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </label>
              <label className="text-xs font-medium text-slate-700">
                Exchange Valuation (₹) — Deducted!
                <input type="number" value={form.exchangeValuation} onChange={(e) => setForm({ ...form, exchangeValuation: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
              </label>
            </>
          )}
          <label className="sm:col-span-2 text-xs font-medium text-slate-700">
            Manager Comment (Optional)
            <input value={form.managerComment} onChange={(e) => setForm({ ...form, managerComment: e.target.value })} placeholder="Any note about delivery, docs, or payment schedule..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800">Save Deal</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
