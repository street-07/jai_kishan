import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileCheck2,
  Lock,
  MapPin,
  MessageSquareText,
  Phone,
  Plus,
  Repeat,
  ShieldCheck,
  Tractor,
  Trash2,
  User,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Badge, Card, RbacHiddenPill } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR, isInsuranceValid, validateBroker } from '../utils/fraudEngine';
import { SHOWROOM_MISP_CODE } from '../data/constants';

const PAYMENT_MODES = [
  'Cash',
  'UPI',
  'NEFT',
  'RTGS',
  'Cheque',
  'Finance Disbursal',
  'Exchange Adjustment',
];

export function CustomerDetailView({
  sale,
  brokers,
  installmentReminders = [],
  role,
  onBack,
  onSaveDetails,
  onAddComment,
  onEditComment,
  onDeleteComment,
  onAddPayment,
  onApprovePayment,
  onAddInstallment,
  onUpdateInstallment,
  onDeleteInstallment,
  onAttemptGatePass,
  onFixInsuranceCode,
}) {
  const canEdit = role === 'owner' || role === 'manager';
  const isOwner = role === 'owner';
  const isAccountant = role === 'accountant';
  const canSeeMargin = role === 'owner';
  const canSeePayouts = role === 'owner' || role === 'accountant';

  const [editModal, setEditModal] = useState(null); // 'customer' | 'salesman' | 'broker' | 'exchange' | 'payment'
  const [modalBusy, setModalBusy] = useState(false);
  const [custForm, setCustForm] = useState({});
  const [smForm, setSmForm] = useState({});
  const [brkForm, setBrkForm] = useState({});
  const [excForm, setExcForm] = useState({});
  const [commentText, setCommentText] = useState(sale?.managerComment || '');
  const [savingComment, setSavingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentVal, setEditingCommentVal] = useState('');
  const [payForm, setPayForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: '',
    mode: 'UPI',
    referenceNo: '',
    note: '',
  });
  const [nextInstModal, setNextInstModal] = useState(false);
  const [editInstTarget, setEditInstTarget] = useState(null);
  const [nextInstForm, setNextInstForm] = useState({
    nextInstallmentDate: new Date().toISOString().slice(0, 10),
    amountDue: '',
    message: '',
  });

  const payments = sale?.payments || [];
  const reversedComments = [...(sale?.comments || [])].reverse();
  const paymentsPage = usePagination(payments, 10);
  const commentsPage = usePagination(reversedComments, 10);

  if (!sale) return null;
  const exchangeDeduction = sale.exchangeTractor ? Number(sale.exchangeDetails?.valuationAmount || 0) : 0;
  const netPayable = Math.max(0, Number(sale.salePrice || 0) - exchangeDeduction);
  const totalPaid = payments
    .filter((p) => p.mode !== 'Exchange Adjustment' && (p.approvalStatus || 'Approved') === 'Approved')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingPaymentAmt = payments
    .filter((p) => p.mode !== 'Exchange Adjustment' && p.approvalStatus === 'Pending')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const balanceDue = Math.max(0, netPayable - totalPaid);
  const paidPct = netPayable > 0 ? Math.min(100, Math.round((totalPaid / netPayable) * 100)) : 0;

  const insOk = isInsuranceValid(sale.insuranceCode);
  const linkedBroker = brokers?.find((b) => b.id === sale.brokerId);
  const brokerIssues = isOwner ? validateBroker(linkedBroker, brokers || []) : [];
  const bd = sale.brokerDetails || {};
  const sm = sale.salesman || {};
  const ex = sale.exchangeDetails || {};
  const brokerAmt = Number(bd.amount ?? sale.brokerClaimAmount ?? 0);
  const tdsAmt = Math.round(brokerAmt * 0.05);
  const expectedFinPayout = Math.round((sale.loanAmount * (sale.expectedFinancePayoutPct || 0)) / 100);

  const openCustomerEdit = () => {
    setCustForm({
      customer: sale.customer || '',
      customerFatherName: sale.customerFatherName || '',
      phone: sale.phone || '',
      customerAltPhone: sale.customerAltPhone || '',
      customerVillage: sale.customerVillage || '',
      customerAddress: sale.customerAddress || '',
      customerAadhaarLast4: sale.customerAadhaarLast4 || '',
      customerPan: sale.customerPan || '',
      vehicleNo: sale.vehicleNo || '',
    });
    setEditModal('customer');
  };

  const handleSaveComment = async (e) => {
    e.preventDefault();
    const txt = commentText.trim();
    if (!txt) return;
    setSavingComment(true);
    const ok = await onAddComment?.(sale.id, txt);
    if (ok !== false) setCommentText('');
    setSavingComment(false);
  };

  const openSalesmanEdit = () => {
    setSmForm({
      name: sm.name || '',
      empCode: sm.empCode || '',
      phone: sm.phone || '',
      commissionAmount: sm.commissionAmount || 0,
      commissionStatus: sm.commissionStatus || 'Pending',
      commissionPaidDate: sm.commissionPaidDate || '',
    });
    setEditModal('salesman');
  };

  const openBrokerEdit = () => {
    setBrkForm({
      name: bd.name || linkedBroker?.name || '',
      phone: bd.phone || linkedBroker?.phone || '',
      place: bd.place || linkedBroker?.place || '',
      amount: bd.amount ?? sale.brokerClaimAmount ?? 0,
      pan: bd.pan || linkedBroker?.pan || '',
      bankLast4: bd.bankLast4 || linkedBroker?.bankLast4 || '',
      paymentMode: bd.paymentMode || 'Bank NEFT',
      notes: bd.notes || '',
    });
    setEditModal('broker');
  };

  const openExchangeEdit = () => {
    setExcForm({
      oldBrand: ex.oldBrand || '',
      oldModel: ex.oldModel || '',
      oldYear: ex.oldYear || '',
      oldRegNo: ex.oldRegNo || '',
      oldChassisNo: ex.oldChassisNo || '',
      oldEngineNo: ex.oldEngineNo || '',
      oldCondition: ex.oldCondition || 'Good',
      valuationAmount: ex.valuationAmount || 0,
      resaleStatus: ex.resaleStatus || 'In Stock',
      resalePrice: ex.resalePrice || 0,
      buyerName: ex.buyerName || '',
      notes: ex.notes || '',
    });
    setEditModal('exchange');
  };

  const submitCustomer = async (e) => {
    e.preventDefault();
    if (modalBusy) return;
    setModalBusy(true);
    try {
      const ok = await onSaveDetails(sale.id, { customerProfile: custForm });
      if (ok) setEditModal(null);
    } finally {
      setModalBusy(false);
    }
  };

  const submitSalesman = async (e) => {
    e.preventDefault();
    if (modalBusy) return;
    setModalBusy(true);
    try {
      const ok = await onSaveDetails(sale.id, { salesman: smForm });
      if (ok) setEditModal(null);
    } finally {
      setModalBusy(false);
    }
  };

  const submitBroker = async (e) => {
    e.preventDefault();
    if (modalBusy) return;
    setModalBusy(true);
    try {
      const ok = await onSaveDetails(sale.id, { brokerDetails: brkForm });
      if (ok) setEditModal(null);
    } finally {
      setModalBusy(false);
    }
  };

  const submitExchange = async (e) => {
    e.preventDefault();
    if (modalBusy) return;
    setModalBusy(true);
    try {
      const ok = await onSaveDetails(sale.id, { exchangeTractor: true, exchangeDetails: excForm });
      if (ok) setEditModal(null);
    } finally {
      setModalBusy(false);
    }
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    if (modalBusy) return;
    setModalBusy(true);
    try {
      const ok = await onAddPayment(sale.id, payForm);
      if (ok) {
        setEditModal(null);
        setPayForm({
          date: new Date().toISOString().slice(0, 10),
          amount: '',
          mode: 'UPI',
          referenceNo: '',
          note: '',
        });
      }
    } finally {
      setModalBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb & Quick Section Jump */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Sales List
        </button>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { href: '#sec-profile', label: 'Profile & Agents' },
            { href: '#sec-comments', label: 'Comments' },
            { href: '#sec-payments', label: 'Payments' },
            { href: '#sec-installment', label: 'Next Installment' },
            { href: '#sec-exchange', label: 'Exchange & Insurance' },
          ].map((sec) => (
            <a
              key={sec.href}
              href={sec.href}
              className="rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              {sec.label}
            </a>
          ))}
        </div>
      </div>

      {/* Hero Summary Card */}
      <Card className="overflow-hidden border-slate-300">
        <div className="bg-slate-900 px-6 py-5 text-white">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300 border border-emerald-500/30">
                  {sale.id}
                </span>
                <Badge tone="dark" className="border-slate-600">{sale.branch}</Badge>
                {sale.exchangeTractor && <Badge tone="amber">Exchange Tractor Deal</Badge>}
                <span className="text-xs text-slate-400">Deal Date: {sale.date}</span>
              </div>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight">{sale.customer}</h2>
              <p className="mt-0.5 text-xs text-slate-300">
                <span className="font-semibold text-white">{sale.model}</span> · Chassis:{' '}
                <span className="font-mono text-emerald-300">{sale.chassisNo}</span> · Engine:{' '}
                <span className="font-mono text-slate-300">{sale.engineNo}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {sale.gatePassIssued ? (
                <Badge tone="green" className="py-1.5 px-3 text-xs">
                  <ShieldCheck className="h-4 w-4" /> Delivery Gate Pass Issued
                </Badge>
              ) : (
                <button
                  onClick={() => onAttemptGatePass(sale.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <FileCheck2 className="h-4 w-4" /> Generate Delivery Gate Pass
                </button>
              )}
            </div>
          </div>

          {/* Payment Progress KPI Strip (Auto Exchange Deduction Applied) */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5 tabular-nums">
            <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
              <div className="text-[11px] text-slate-400">Gross Sale Price</div>
              <div className="mt-0.5 text-lg font-extrabold text-white">{formatINR(sale.salePrice)}</div>
              {exchangeDeduction > 0 && (
                <div className="text-[10px] text-amber-300 font-semibold">− Exchange {formatINR(exchangeDeduction)}</div>
              )}
            </div>
            <div className="rounded-xl bg-sky-950/60 p-3 border border-sky-700/50">
              <div className="text-[11px] text-sky-300">Net Payable Amount</div>
              <div className="mt-0.5 text-lg font-extrabold text-sky-200">{formatINR(netPayable)}</div>
            </div>
            <div className="rounded-xl bg-emerald-950/60 p-3 border border-emerald-700/50">
              <div className="text-[11px] text-emerald-300">Approved Paid ({paidPct}%)</div>
              <div className="mt-0.5 text-lg font-extrabold text-emerald-300">{formatINR(totalPaid)}</div>
              {pendingPaymentAmt > 0 && (
                <div className="text-[10px] font-semibold text-amber-300">Pending Approval: {formatINR(pendingPaymentAmt)}</div>
              )}
            </div>
            <div className={`rounded-xl p-3 border ${balanceDue > 0 ? 'bg-rose-950/60 border-rose-700/50' : 'bg-slate-800/80 border-slate-700'}`}>
              <div className={`text-[11px] ${balanceDue > 0 ? 'text-rose-300' : 'text-slate-400'}`}>Balance Due</div>
              <div className={`mt-0.5 text-lg font-extrabold ${balanceDue > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                {formatINR(balanceDue)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
              <div className="text-[11px] text-slate-400">Gross Margin</div>
              <div className="mt-0.5 text-lg font-extrabold text-white">
                {canSeeMargin ? formatINR(sale.salePrice - sale.purchaseCost) : <RbacHiddenPill />}
              </div>
            </div>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${paidPct}%` }} />
          </div>
        </div>
      </Card>

      {/* Grid: Customer Profile | Salesman & Commission | Broker Details */}
      <div id="sec-profile" className="grid grid-cols-1 gap-5 lg:grid-cols-3 scroll-mt-20">
        {/* 1. Customer Full Profile */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <User className="h-4 w-4 text-sky-600" /> Customer Details
              </h3>
              {canEdit && (
                <button onClick={openCustomerEdit} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
              )}
            </div>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Full Name</dt>
                <dd className="font-bold text-slate-900 text-right">{sale.customer}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Father / S/o</dt>
                <dd className="font-medium text-slate-800 text-right">{sale.customerFatherName || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 inline-flex items-center gap-1"><Phone className="h-3 w-3" /> Mobile</dt>
                <dd className="font-mono font-bold text-slate-900">{sale.phone}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Alt. Mobile</dt>
                <dd className="font-mono text-slate-700">{sale.customerAltPhone || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> Village / Place</dt>
                <dd className="font-semibold text-slate-800 text-right">{sale.customerVillage || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Full Address</dt>
                <dd className="mt-0.5 rounded-lg bg-slate-50 p-2 text-[11px] font-medium text-slate-700">
                  {sale.customerAddress || 'Not filled yet'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Vehicle No. (Optional)</dt>
                <dd className="font-mono font-bold text-sky-700">{sale.vehicleNo || 'Not Assigned'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Aadhaar (Last 4) / PAN</dt>
                <dd className="font-mono text-slate-800">
                  {sale.customerAadhaarLast4 ? `XXXX-${sale.customerAadhaarLast4}` : '—'} / {sale.customerPan || '—'}
                </dd>
              </div>
            </dl>
          </div>
        </Card>

        {/* 2. Salesman Details & Commission */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Briefcase className="h-4 w-4 text-emerald-600" /> Salesman & Commission
              </h3>
              {canEdit && (
                <button onClick={openSalesmanEdit} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
              )}
            </div>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Salesman Name</dt>
                <dd className="font-bold text-slate-900">{sm.name || 'Not Assigned'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Employee Code</dt>
                <dd className="font-mono font-semibold text-slate-700">{sm.empCode || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Mobile Number</dt>
                <dd className="font-mono text-slate-800">{sm.phone || '—'}</dd>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 mt-2">
                <div className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wide">Commission Amount</div>
                <div className="mt-1 flex items-center justify-between tabular-nums">
                  <span className="text-2xl font-extrabold text-emerald-900">{formatINR(sm.commissionAmount || 0)}</span>
                  <Badge tone={sm.commissionStatus === 'Paid' ? 'green' : 'amber'}>
                    {sm.commissionStatus || 'Pending'}
                  </Badge>
                </div>
                {sm.commissionPaidDate && (
                  <div className="mt-1 text-[11px] text-emerald-700">Paid Date: {sm.commissionPaidDate}</div>
                )}
              </div>
            </dl>
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            Accessories bundled: {sale.accessories || 'Standard Kit'}
          </p>
        </Card>

        {/* 3. Broker Full Details & Anti-Fraud */}
        <Card className={`p-5 ${brokerIssues.length > 0 ? 'border-rose-300 bg-rose-50/30' : ''}`}>
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <UserCheck className="h-4 w-4 text-amber-600" /> Broker Details (TDS 194H)
            </h3>
            {canEdit && (
              <button onClick={openBrokerEdit} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                <Edit3 className="h-3 w-3" /> Edit
              </button>
            )}
          </div>
          <dl className="mt-3 space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Broker Name</dt>
              <dd className="font-bold text-slate-900">{bd.name || linkedBroker?.name || 'Direct Sale (No Broker)'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Phone Number</dt>
              <dd className="font-mono font-semibold text-slate-800">{bd.phone || linkedBroker?.phone || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Place / Village</dt>
              <dd className="font-semibold text-slate-800 text-right">{bd.place || linkedBroker?.place || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2 tabular-nums">
              <dt className="text-slate-500">Claim Amount / TDS (5%)</dt>
              <dd className="font-extrabold text-slate-900">
                {formatINR(brokerAmt)} <span className="font-normal text-slate-500">(TDS {formatINR(tdsAmt)})</span>
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">PAN / Bank Last 4</dt>
              <dd className="font-mono text-slate-800">{bd.pan || linkedBroker?.pan || 'MISSING'} / {bd.bankLast4 || linkedBroker?.bankLast4 || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Payout Mode</dt>
              <dd className="font-semibold text-slate-700">{bd.paymentMode || 'Bank NEFT'}</dd>
            </div>
            {bd.notes && (
              <div className="rounded-lg bg-white/80 border border-slate-200 p-2 text-[11px] text-slate-600">
                {bd.notes}
              </div>
            )}
            {isOwner && brokerIssues.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2 space-y-1">
                {brokerIssues.map((iss, idx) => (
                  <div key={idx} className="text-[11px] font-semibold text-rose-700">⚠️ {iss}</div>
                ))}
              </div>
            )}
          </dl>
        </Card>
      </div>

      {/* Manager / Admin Multi-Comment History Box */}
      <Card id="sec-comments" className="p-5 border-sky-200 bg-sky-50/30 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MessageSquareText className="h-4 w-4 text-sky-600" />
            Customer Comments & Follow-up Timeline ({(sale.comments || []).length} Saved)
          </h3>
          {sale.managerCommentAt && (
            <span className="text-[11px] text-slate-500">
              Latest by <strong>{sale.managerCommentBy}</strong> · {sale.managerCommentAt}
            </span>
          )}
        </div>

        {(sale.comments && sale.comments.length > 0) ? (
          <div className="mb-3 space-y-2">
            {commentsPage.paginatedItems.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">{c.by || 'Manager'}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-400">{c.ts}</span>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => { setEditingCommentId(c.id); setEditingCommentVal(c.text); }}
                          className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
                          title="Edit Comment"
                        >
                          <Edit3 className="h-3 w-3 inline mr-0.5" />Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteComment?.(sale.id, c.id)}
                          className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                          title="Delete Comment"
                        >
                          <Trash2 className="h-3 w-3 inline mr-0.5" />Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {editingCommentId === c.id ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await onEditComment?.(sale.id, c.id, editingCommentVal.trim());
                      if (ok !== false) setEditingCommentId(null);
                    }}
                    className="mt-2 flex gap-2"
                  >
                    <input
                      required
                      value={editingCommentVal}
                      onChange={(e) => setEditingCommentVal(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white">Save</button>
                    <button type="button" onClick={() => setEditingCommentId(null)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold">Cancel</button>
                  </form>
                ) : (
                  <p className="mt-1 text-slate-700 leading-relaxed">{c.text}</p>
                )}
              </div>
            ))}
            <PaginationBar
              page={commentsPage.page}
              totalPages={commentsPage.totalPages}
              totalItems={commentsPage.totalItems}
              pageSize={10}
              onPageChange={commentsPage.setPage}
              className="rounded-xl border"
            />
          </div>
        ) : sale.managerComment ? (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-white p-3 text-xs text-slate-700 border border-slate-200">
            <span>{sale.managerComment}</span>
            {canEdit && (
              <button
                type="button"
                onClick={() => onDeleteComment?.(sale.id, 'legacy')}
                className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3 w-3 inline mr-0.5" />Delete
              </button>
            )}
          </div>
        ) : (
          <p className="mb-3 text-xs text-slate-500">No comments saved yet.</p>
        )}

        {canEdit && (
          <form onSubmit={handleSaveComment} className="flex flex-col gap-2 sm:flex-row">
            <input
              required
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add a new comment (payment promise, RC/subsidy update, follow-up note)..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-sky-600"
            />
            <button
              type="submit"
              disabled={savingComment}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {savingComment ? 'Saving...' : 'Save New Comment'}
            </button>
          </form>
        )}
      </Card>

      {/* 4. Customer Installment Payments Ledger */}
      <Card id="sec-payments" className="overflow-hidden scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard className="h-4 w-4 text-emerald-700" />
              Customer Installment Payment History ({payments.length} Payments)
            </h3>
            <p className="text-xs text-slate-500">
              Alag-alag date aur alag mode (Cash, UPI, NEFT, RTGS, Cheque, Finance Disbursal, Exchange Adjustment) ka complete record.
            </p>
          </div>
          {canEdit && (
            <button
              onClick={() => setEditModal('payment')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Add Installment Payment
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3"># / Date</th>
                <th className="px-4 py-3">Payment Mode</th>
                <th className="px-4 py-3">Ref / UTR / Cheque No.</th>
                <th className="px-4 py-3">Received By</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3">Accountant Approval</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-500">
                    No installment payments logged yet.
                  </td>
                </tr>
              ) : (
                paymentsPage.paginatedItems.map((p, idx) => {
                  const pStatus = p.approvalStatus || 'Approved';
                  return (
                    <tr key={p.id || idx} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-slate-900">#{paymentsPage.startIndex + idx + 1} · {p.date}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            p.mode === 'Cash'
                              ? 'amber'
                              : p.mode === 'Exchange Adjustment'
                              ? 'violet'
                              : p.mode === 'Finance Disbursal'
                              ? 'blue'
                              : 'green'
                          }
                        >
                          {p.mode}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">{p.referenceNo || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">{p.receivedBy || '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{p.note || '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={pStatus === 'Approved' ? 'green' : pStatus === 'Rejected' ? 'red' : 'amber'}>
                            {pStatus === 'Approved' ? 'Approved' : pStatus === 'Rejected' ? 'Rejected' : 'Pending Approval'}
                          </Badge>
                          {isAccountant && pStatus !== 'Approved' && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onApprovePayment?.(sale.id, p.id, 'Approved')}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-700"
                                title="Approve Payment"
                              >
                                <CheckCircle2 className="h-3 w-3" /> Approve
                              </button>
                              {pStatus === 'Pending' && (
                                <button
                                  type="button"
                                  onClick={() => onApprovePayment?.(sale.id, p.id, 'Rejected')}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                                  title="Reject Payment"
                                >
                                  <XCircle className="h-3 w-3" /> Reject
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        {p.approvedBy && (
                          <div className="mt-0.5 text-[10px] text-slate-500">by {p.approvedBy}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-extrabold text-emerald-700">{formatINR(p.amount)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 text-xs font-extrabold tabular-nums">
              <tr>
                <td colSpan="6" className="px-4 py-3 text-right text-slate-600">Total Paid / Balance Remaining</td>
                <td className="px-4 py-3 text-right">
                  <span className="text-emerald-700">{formatINR(totalPaid)}</span>
                  <span className="mx-1.5 text-slate-300">|</span>
                  <span className={balanceDue > 0 ? 'text-rose-700' : 'text-emerald-700'}>Due {formatINR(balanceDue)}</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <PaginationBar
          page={paymentsPage.page}
          totalPages={paymentsPage.totalPages}
          totalItems={paymentsPage.totalItems}
          pageSize={10}
          onPageChange={paymentsPage.setPage}
        />
      </Card>

      {/* 4B. Next Installment Date & Expiry Reminder (Owner & Manager) */}
      {canEdit && (
        <Card id="sec-installment" className="overflow-hidden border-amber-300/80 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/50 px-5 py-4">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CalendarClock className="h-4 w-4 text-amber-600" />
                Next Installment Schedule &amp; Expiry Reminder ({installmentReminders.length})
              </h3>
              <p className="text-xs text-slate-500">
                Next installment date aur reminder message yahan fill karein — date aane par automatically Installment Expiry me show hoga.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditInstTarget(null);
                setNextInstForm({
                  nextInstallmentDate: new Date().toISOString().slice(0, 10),
                  amountDue: balanceDue > 0 ? balanceDue : 25000,
                  message: '',
                });
                setNextInstModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
            >
              <Plus className="h-4 w-4" /> Set Next Installment
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {installmentReminders.length === 0 ? (
              <div className="px-5 py-6 text-center text-xs text-slate-500">
                Is customer ke liye koi next installment schedule abhi set nahi hai.
              </div>
            ) : (
              installmentReminders.map((rem) => {
                const todayStr = new Date().toISOString().slice(0, 10);
                const isExpired = rem.status !== 'Cleared' && rem.nextInstallmentDate <= todayStr;
                return (
                  <div key={rem.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={rem.status === 'Cleared' ? 'green' : isExpired ? 'red' : 'blue'}>
                          {rem.status === 'Cleared' ? 'Paid / Cleared' : isExpired ? 'EXPIRED / DUE TODAY' : 'Scheduled'}
                        </Badge>
                        <span className="font-mono text-xs font-bold text-slate-900">{rem.nextInstallmentDate}</span>
                        {rem.amountDue > 0 && (
                          <span className="text-xs font-extrabold text-rose-700 tabular-nums">{formatINR(rem.amountDue)}</span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-700">📩 {rem.message}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {rem.status !== 'Cleared' && (
                        <button
                          type="button"
                          onClick={() => onUpdateInstallment?.(rem.id, { status: 'Cleared' })}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                          title="Mark Installment Paid / Cleared"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Mark Paid
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditInstTarget(rem);
                          setNextInstForm({
                            nextInstallmentDate: rem.nextInstallmentDate,
                            amountDue: rem.amountDue || 0,
                            message: rem.message || '',
                          });
                          setNextInstModal(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        title="Edit Installment Schedule"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteInstallment?.(rem.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        title="Delete Installment Schedule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      )}

      {/* Next Installment Modal */}
      <Modal
        open={nextInstModal}
        onClose={() => setNextInstModal(false)}
        title={editInstTarget ? `Edit Next Installment — ${sale.customer}` : `Set Next Installment — ${sale.customer}`}
        subtitle={`${sale.model} (${sale.id}) · Saved date aane par Installment Expiry me automatically show hoga.`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (modalBusy) return;
            setModalBusy(true);
            try {
              let ok;
              if (editInstTarget) {
                ok = await onUpdateInstallment?.(editInstTarget.id, nextInstForm);
              } else {
                ok = await onAddInstallment?.({
                  saleId: sale.id,
                  customer: sale.customer,
                  phone: sale.phone || '',
                  tractorModel: sale.model,
                  vehicleNo: sale.vehicleNo || '',
                  branch: sale.branch,
                  nextInstallmentDate: nextInstForm.nextInstallmentDate,
                  amountDue: Number(nextInstForm.amountDue || 0),
                  message: nextInstForm.message,
                });
              }
              if (ok !== false) setNextInstModal(false);
            } finally {
              setModalBusy(false);
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-700">
              Next Installment Date *
              <input
                type="date"
                required
                value={nextInstForm.nextInstallmentDate}
                onChange={(e) => setNextInstForm({ ...nextInstForm, nextInstallmentDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Expected Amount (₹)
              <input
                type="number"
                min="0"
                value={nextInstForm.amountDue}
                onChange={(e) => setNextInstForm({ ...nextInstForm, amountDue: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            Reminder Message *
            <textarea
              required
              rows="2"
              value={nextInstForm.message}
              onChange={(e) => setNextInstForm({ ...nextInstForm, message: e.target.value })}
              placeholder="e.g. Next installment ₹50,000 collect karna hai aur customer ko call karna hai."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNextInstModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700">
              {editInstTarget ? 'Save Changes' : 'Save Next Installment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Exchange Tractor + Insurance + F&I Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Exchange Tractor Full Details */}
        <Card id="sec-exchange" className={`lg:col-span-7 p-5 scroll-mt-20 ${sale.exchangeTractor ? 'border-amber-300 bg-amber-50/30' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Repeat className="h-4 w-4 text-amber-600" />
              Exchange (Purana Tractor) Details
              {sale.exchangeTractor && <Badge tone="amber">Active Exchange</Badge>}
            </h3>
            {canEdit && (
              <button
                onClick={openExchangeEdit}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700"
              >
                <Edit3 className="h-3 w-3" /> {sale.exchangeTractor ? 'Edit Exchange Tractor' : 'Add Exchange Tractor'}
              </button>
            )}
          </div>

          {!sale.exchangeTractor ? (
            <div className="py-8 text-center text-xs text-slate-500">
              <Tractor className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              Is customer deal me koi purana tractor exchange nahi hai.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Brand & Model</div>
                <div className="mt-0.5 font-bold text-slate-900">{ex.oldBrand} {ex.oldModel}</div>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Year / Condition</div>
                <div className="mt-0.5 font-bold text-slate-900">{ex.oldYear || '—'} · {ex.oldCondition || '—'}</div>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Reg No.</div>
                <div className="mt-0.5 font-mono font-bold text-slate-900">{ex.oldRegNo || '—'}</div>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Old Chassis No.</div>
                <div className="mt-0.5 font-mono text-slate-800 truncate">{ex.oldChassisNo || '—'}</div>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Old Engine No.</div>
                <div className="mt-0.5 font-mono text-slate-800 truncate">{ex.oldEngineNo || '—'}</div>
              </div>
              <div className="rounded-lg bg-emerald-50 p-2.5 border border-emerald-200 tabular-nums">
                <div className="text-[10px] font-semibold uppercase text-emerald-700">Exchange Valuation</div>
                <div className="mt-0.5 text-sm font-extrabold text-emerald-900">{formatINR(ex.valuationAmount || 0)}</div>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Resale Status</div>
                <div className="mt-0.5"><Badge tone={ex.resaleStatus === 'Sold' ? 'green' : 'amber'}>{ex.resaleStatus || 'In Stock'}</Badge></div>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70 tabular-nums">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Resale Price</div>
                <div className="mt-0.5 font-bold text-slate-900">{ex.resalePrice > 0 ? formatINR(ex.resalePrice) : '—'}</div>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Buyer Name</div>
                <div className="mt-0.5 font-semibold text-slate-800">{ex.buyerName || 'Not sold yet'}</div>
              </div>
              {ex.notes && (
                <div className="col-span-2 sm:col-span-3 rounded-lg bg-white p-2.5 border border-amber-200/70 text-[11px] text-slate-700">
                  <strong>Notes:</strong> {ex.notes}
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Insurance & Finance Summary */}
        <div className="lg:col-span-5 space-y-4">
          <Card className={`p-4 ${insOk ? 'border-emerald-200 bg-emerald-50/40' : isOwner ? 'border-rose-300 bg-rose-50/60' : 'border-slate-200'}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-600">Insurance Details</span>
              {insOk ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : isOwner ? <AlertTriangle className="h-4 w-4 text-rose-600" /> : null}
            </div>
            <div className="mt-2 text-sm font-bold text-slate-900">{sale.insurer} · {formatINR(sale.insurancePremium)}</div>
            <div className={`mt-1 font-mono text-xs font-bold ${insOk ? 'text-emerald-700' : isOwner ? 'text-rose-700' : 'text-slate-600'}`}>
              Code: {sale.insuranceCode}
            </div>
            {isOwner && !insOk && (
              <button
                onClick={() => onFixInsuranceCode(sale.id)}
                className="mt-3 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Switch to Showroom MISP Code
              </button>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-600">Financer & OEM Incentive</span>
              <Banknote className="h-4 w-4 text-sky-600" />
            </div>
            <div className="mt-2 text-sm font-bold text-slate-900">{sale.financer} · Loan {formatINR(sale.loanAmount)}</div>
            {canSeePayouts ? (
              <div className="mt-2 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">Financer Payout:</span>
                  <span className="font-bold text-emerald-700">{formatINR(sale.financePayoutReceived)} / {formatINR(expectedFinPayout)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">OEM Scheme:</span>
                  <span className="font-bold text-emerald-700">{formatINR(sale.oemSchemeReceived)} / {formatINR(sale.oemSchemeExpected)}</span>
                </div>
              </div>
            ) : (
              <div className="mt-2"><RbacHiddenPill /></div>
            )}
          </Card>
        </div>
      </div>

      {/* =============== EDIT MODALS (Manager & Owner Only) =============== */}
      <Modal open={editModal === 'customer'} onClose={() => setEditModal(null)} title="Edit Customer Full Profile">
        <form onSubmit={submitCustomer} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Customer Name *<input required value={custForm.customer || ''} onChange={(e) => setCustForm({ ...custForm, customer: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Father / S/o Name<input value={custForm.customerFatherName || ''} onChange={(e) => setCustForm({ ...custForm, customerFatherName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Mobile Number *<input required value={custForm.phone || ''} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Alt Mobile Number<input value={custForm.customerAltPhone || ''} onChange={(e) => setCustForm({ ...custForm, customerAltPhone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Village / Place<input value={custForm.customerVillage || ''} onChange={(e) => setCustForm({ ...custForm, customerVillage: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Full Address<textarea rows="2" value={custForm.customerAddress || ''} onChange={(e) => setCustForm({ ...custForm, customerAddress: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Aadhaar (Last 4 digits)<input maxLength={4} value={custForm.customerAadhaarLast4 || ''} onChange={(e) => setCustForm({ ...custForm, customerAadhaarLast4: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">PAN Number<input value={custForm.customerPan || ''} onChange={(e) => setCustForm({ ...custForm, customerPan: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Vehicle Number (Optional)<input value={custForm.vehicleNo || ''} onChange={(e) => setCustForm({ ...custForm, vehicleNo: e.target.value.toUpperCase() })} placeholder="MP-15-TR-XXXX" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditModal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={modalBusy} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{modalBusy ? 'Saving...' : 'Save Customer Profile'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editModal === 'salesman'} onClose={() => setEditModal(null)} title="Edit Salesman & Commission">
        <form onSubmit={submitSalesman} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Salesman Name *<input required value={smForm.name || ''} onChange={(e) => setSmForm({ ...smForm, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Employee Code<input value={smForm.empCode || ''} onChange={(e) => setSmForm({ ...smForm, empCode: e.target.value })} placeholder="SM-101" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Phone Number<input value={smForm.phone || ''} onChange={(e) => setSmForm({ ...smForm, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Commission Amount (₹) *<input type="number" min="0" required value={smForm.commissionAmount ?? 0} onChange={(e) => setSmForm({ ...smForm, commissionAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" /></label>
          <label className="text-xs font-medium text-slate-700">Commission Status<select value={smForm.commissionStatus || 'Pending'} onChange={(e) => setSmForm({ ...smForm, commissionStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"><option>Pending</option><option>Paid</option><option>Held</option></select></label>
          <label className="text-xs font-medium text-slate-700">Paid Date<input type="date" value={smForm.commissionPaidDate || ''} onChange={(e) => setSmForm({ ...smForm, commissionPaidDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditModal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={modalBusy} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{modalBusy ? 'Saving...' : 'Save Salesman Commission'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editModal === 'broker'} onClose={() => setEditModal(null)} title="Edit Broker Full Details">
        <form onSubmit={submitBroker} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Broker Name *<input required value={brkForm.name || ''} onChange={(e) => setBrkForm({ ...brkForm, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Broker Mobile *<input required value={brkForm.phone || ''} onChange={(e) => setBrkForm({ ...brkForm, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Place / Village / Mandi *<input required value={brkForm.place || ''} onChange={(e) => setBrkForm({ ...brkForm, place: e.target.value })} placeholder="e.g. Rampur Kalan (Tehsil North)" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Broker Amount (₹) *<input type="number" min="0" required value={brkForm.amount ?? 0} onChange={(e) => setBrkForm({ ...brkForm, amount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" /></label>
          <label className="text-xs font-medium text-slate-700">Payment Mode<select value={brkForm.paymentMode || 'Bank NEFT'} onChange={(e) => setBrkForm({ ...brkForm, paymentMode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"><option>Bank NEFT</option><option>UPI</option><option>Cheque</option><option>Cash (Claimed)</option></select></label>
          <label className="text-xs font-medium text-slate-700">PAN Number (TDS 194H)<input value={brkForm.pan || ''} onChange={(e) => setBrkForm({ ...brkForm, pan: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Bank A/C Last 4<input maxLength={4} value={brkForm.bankLast4 || ''} onChange={(e) => setBrkForm({ ...brkForm, bankLast4: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Notes<textarea rows="2" value={brkForm.notes || ''} onChange={(e) => setBrkForm({ ...brkForm, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditModal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={modalBusy} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{modalBusy ? 'Saving...' : 'Save Broker Details'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editModal === 'payment'} onClose={() => setEditModal(null)} title="Add Customer Installment Payment" subtitle={`Balance Due: ${formatINR(balanceDue)} — Saved live in MongoDB & Audit Log.`}>
        <form onSubmit={submitPayment} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Payment Date *<input type="date" required value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Amount (₹) *<input type="number" min="1" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} placeholder="e.g. 25000" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" /></label>
          <label className="text-xs font-medium text-slate-700">Payment Mode *<select value={payForm.mode} onChange={(e) => setPayForm({ ...payForm, mode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">{PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className="text-xs font-medium text-slate-700">Ref / UTR / Cheque / Receipt No.<input value={payForm.referenceNo} onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })} placeholder="UTR / Cheque / RCPT" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Note / Installment Detail<input value={payForm.note} onChange={(e) => setPayForm({ ...payForm, note: e.target.value })} placeholder="e.g. 3rd installment balance payment" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditModal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={modalBusy} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{modalBusy ? 'Saving...' : 'Record Installment Payment'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editModal === 'exchange'} onClose={() => setEditModal(null)} title="Exchange Tractor Details" subtitle="Purane tractor ka complete valuation, chassis/reg no & resale tracking (prevents exchange skimming!).">
        <form onSubmit={submitExchange} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Old Tractor Brand *<input required value={excForm.oldBrand || ''} onChange={(e) => setExcForm({ ...excForm, oldBrand: e.target.value })} placeholder="e.g. Sonalika" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Old Tractor Model *<input required value={excForm.oldModel || ''} onChange={(e) => setExcForm({ ...excForm, oldModel: e.target.value })} placeholder="e.g. DI 35 Sikander" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Manufacturing Year<input value={excForm.oldYear || ''} onChange={(e) => setExcForm({ ...excForm, oldYear: e.target.value })} placeholder="2019" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Registration No.<input value={excForm.oldRegNo || ''} onChange={(e) => setExcForm({ ...excForm, oldRegNo: e.target.value.toUpperCase() })} placeholder="MP-15-AB-7712" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Old Chassis No.<input value={excForm.oldChassisNo || ''} onChange={(e) => setExcForm({ ...excForm, oldChassisNo: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Old Engine No.<input value={excForm.oldEngineNo || ''} onChange={(e) => setExcForm({ ...excForm, oldEngineNo: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" /></label>
          <label className="text-xs font-medium text-slate-700">Condition<select value={excForm.oldCondition || 'Good'} onChange={(e) => setExcForm({ ...excForm, oldCondition: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"><option>Good</option><option>Running (Average Tyres)</option><option>Needs Repair</option><option>Scrap / Accidental</option></select></label>
          <label className="text-xs font-medium text-slate-700">Exchange Valuation (₹) *<input type="number" min="0" required value={excForm.valuationAmount ?? 0} onChange={(e) => setExcForm({ ...excForm, valuationAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" /></label>
          <label className="text-xs font-medium text-slate-700">Resale Status<select value={excForm.resaleStatus || 'In Stock'} onChange={(e) => setExcForm({ ...excForm, resaleStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"><option>In Stock</option><option>Under Repair</option><option>Sold</option></select></label>
          <label className="text-xs font-medium text-slate-700">Resale Price (₹)<input type="number" min="0" value={excForm.resalePrice ?? 0} onChange={(e) => setExcForm({ ...excForm, resalePrice: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Resale Buyer Name (if sold)<input value={excForm.buyerName || ''} onChange={(e) => setExcForm({ ...excForm, buyerName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Notes (RC, Tyres, Photos)<textarea rows="2" value={excForm.notes || ''} onChange={(e) => setExcForm({ ...excForm, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" /></label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditModal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={modalBusy} className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{modalBusy ? 'Saving...' : 'Save Exchange Tractor'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
