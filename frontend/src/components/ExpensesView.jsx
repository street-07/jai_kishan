import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Banknote,
  Camera,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { computeFileHash, formatINR } from '../utils/fraudEngine';

const GENERAL_CATEGORIES = [
  'Local Conveyance',
  'Tea / Customer Refreshment',
  'Loading / Unloading Cartage',
  'Electricity / Generator Diesel',
  'Manager Cash Advance',
];

const PAYOUT_CATEGORIES = ['Staff Salary', 'Sales Commission', 'Brokerage'];
const ALL_CATEGORIES = [...GENERAL_CATEGORIES, ...PAYOUT_CATEGORIES];
const PAYMENT_MODES = ['Cash', 'Bank NEFT', 'UPI', 'Cheque'];

function getTodayISTDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function buildInitialExpenseForm(branchFilter = 'ALL') {
  const defaultBranch = branchFilter !== 'ALL' ? branchFilter : 'HQ';
  const todayIst = getTodayISTDate();
  return {
    branch: defaultBranch,
    category: 'Local Conveyance',
    mode: 'Cash',
    amount: 500,
    date: todayIst,
    staffId: '',
    staffName: '',
    staffRole: '',
    staffEmail: '',
    staffPhone: '',
    salaryMonth: todayIst.slice(0, 7),
    brokerId: '',
    brokerName: '',
    brokerPhone: '',
    brokerPlace: '',
    saleId: '',
    note: '',
    hasPhoto: false,
    photoHash: '',
  };
}

function buildStaffRoster(staffProfiles = [], staffUsers = [], sales = []) {
  const map = new Map();
  const makeKey = (name, empCode, email) => {
    if (empCode) return `code:${String(empCode).toUpperCase().trim()}`;
    if (email) return `email:${String(email).toLowerCase().trim()}`;
    return `name:${String(name || '').toLowerCase().replace(/\([^)]*\)/g, '').trim()}`;
  };
  const hiddenIds = new Set(staffProfiles.filter((sp) => sp.hidden).map((sp) => sp.id));
  const hiddenKeys = new Set(
    staffProfiles.filter((sp) => sp.hidden).map((sp) => makeKey(sp.name, sp.empCode, sp.email))
  );

  staffProfiles.forEach((sp) => {
    if (sp.hidden) return;
    const k = makeKey(sp.name, sp.empCode, sp.email);
    map.set(k, {
      id: sp.id,
      name: sp.name,
      role: sp.role || 'Salesman',
      branch: sp.branch || 'HQ',
      phone: sp.phone || '',
      email: sp.email || '',
      baseSalary: Number(sp.baseSalary || 0),
    });
  });

  staffUsers.forEach((u) => {
    const cleanName = String(u.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    const k = makeKey(cleanName, '', u.email);
    const usrId = `USR-${u._id || u.email}`;
    if (hiddenIds.has(usrId) || hiddenKeys.has(k)) return;
    if (!map.has(k)) {
      map.set(k, {
        id: usrId,
        name: u.name,
        role: u.role?.toUpperCase() || 'STAFF',
        branch: u.branch || 'HQ',
        phone: u.phone || '',
        email: u.email || '',
        baseSalary: 0,
      });
    }
  });

  sales.forEach((s) => {
    const sm = s.salesman || {};
    const smName = String(sm.name || '').trim();
    if (!smName) return;
    const k = makeKey(smName, sm.empCode, '');
    const smId = sm.empCode ? `SM-${sm.empCode}` : `SM-${smName.replace(/\s+/g, '-').toUpperCase()}`;
    if (hiddenIds.has(smId) || hiddenKeys.has(k)) return;
    if (!map.has(k)) {
      map.set(k, {
        id: smId,
        name: smName,
        role: 'Salesman',
        branch: s.branch || 'HQ',
        phone: sm.phone || '',
        email: '',
        baseSalary: 12000,
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function buildBrokerList(brokers = [], sales = []) {
  const map = new Map();
  brokers.forEach((b) => {
    map.set(b.id, {
      id: b.id,
      name: b.name,
      phone: b.phone || '',
      place: b.place || '',
    });
  });
  sales.forEach((s) => {
    const bd = s.brokerDetails || {};
    if (!bd.name && !s.brokerId) return;
    const key = s.brokerId || String(bd.name || '').toLowerCase().trim();
    if (!key || map.has(key)) return;
    map.set(key, {
      id: key,
      name: bd.name || 'Broker',
      phone: bd.phone || '',
      place: bd.place || '',
    });
  });
  return Array.from(map.values());
}

function StaffPayoutSubForm({
  form,
  setForm,
  staffRoster,
  brokerList,
  sales,
  onSelectStaff,
  onSelectSale,
  onSelectBroker,
}) {
  const isSalary = form.category === 'Staff Salary';
  const isCommission = form.category === 'Sales Commission';
  const isBrokerage = form.category === 'Brokerage';
  if (!isSalary && !isCommission && !isBrokerage) return null;

  const toneClass = isSalary
    ? 'border-emerald-200 bg-emerald-50/60'
    : isCommission
    ? 'border-amber-200 bg-amber-50/60'
    : 'border-sky-200 bg-sky-50/60';

  const titleText = isSalary
    ? 'Staff Salary Details (Reflects on Manager Staff Page)'
    : isCommission
    ? 'Sales Commission Details (Reflects on Manager Staff Page)'
    : 'Brokerage Payout Details (Reflects on Manager Staff & Broker Page)';

  const selectedStaffVal = form.staffId || (form.staffName ? '__CUSTOM__' : '');
  const selectedBrokerVal = form.brokerId || (form.brokerName ? '__CUSTOM__' : '');

  return (
    <div className={`space-y-3 rounded-xl border p-3.5 ${toneClass}`}>
      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
        {isBrokerage ? <Users className="h-4 w-4 text-sky-700" /> : isCommission ? <Award className="h-4 w-4 text-amber-700" /> : <UserCheck className="h-4 w-4 text-emerald-700" />}
        <span>{titleText}</span>
      </div>

      {/* Staff Selection (Required for Salary/Commission; Recommended Handler for Brokerage) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
          {isBrokerage ? 'Under Staff / Deal Handler *' : isCommission ? 'Select Salesman / Staff *' : 'Select Staff Member *'}
          <select
            required={!isBrokerage || selectedStaffVal !== '__CUSTOM__'}
            value={selectedStaffVal}
            onChange={(e) => onSelectStaff(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="">-- Select Staff Member --</option>
            {staffRoster.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} ({st.role} · {st.branch}){st.baseSalary > 0 && isSalary ? ` — Base ₹${st.baseSalary.toLocaleString('en-IN')}` : ''}
              </option>
            ))}
            <option value="__CUSTOM__">+ Enter Other / Custom Staff Name</option>
          </select>
        </label>

        {selectedStaffVal === '__CUSTOM__' && (
          <>
            <label className="text-xs font-semibold text-slate-700">
              Staff Full Name *
              <input
                required
                value={form.staffName}
                onChange={(e) => setForm((p) => ({ ...p, staffName: e.target.value }))}
                placeholder="e.g. Rajesh Kumar"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Role / Designation
              <input
                value={form.staffRole}
                onChange={(e) => setForm((p) => ({ ...p, staffRole: e.target.value }))}
                placeholder="Salesman / Staff / Mechanic"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </label>
          </>
        )}

        {isSalary && (
          <label className="text-xs font-semibold text-slate-700">
            Salary Month *
            <input
              type="month"
              required
              value={form.salaryMonth}
              onChange={(e) => setForm((p) => ({ ...p, salaryMonth: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </label>
        )}

        {(isCommission || isBrokerage) && (
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Linked Tractor Deal (Optional)
            <select
              value={form.saleId}
              onChange={(e) => onSelectSale(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">-- Direct / No Specific Deal --</option>
              {sales.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.id}] {s.customer} · {s.model} ({s.branch})
                  {isBrokerage && s.brokerDetails?.name ? ` · Broker: ${s.brokerDetails.name} (₹${s.brokerDetails.amount || s.brokerClaimAmount || 0})` : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        {isBrokerage && (
          <>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
              Select Broker *
              <select
                value={selectedBrokerVal}
                onChange={(e) => onSelectBroker(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="">-- Select Registered Broker or Enter New --</option>
                {brokerList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.phone ? `(${b.phone})` : ''} {b.place ? `· ${b.place}` : ''}
                  </option>
                ))}
                <option value="__CUSTOM__">+ Enter New Broker Details</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Broker Name *
              <input
                required
                value={form.brokerName}
                onChange={(e) => setForm((p) => ({ ...p, brokerName: e.target.value }))}
                placeholder="Broker full name"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Broker Mobile / Village
              <input
                value={form.brokerPhone}
                onChange={(e) => setForm((p) => ({ ...p, brokerPhone: e.target.value }))}
                placeholder="Mobile No."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
              Broker Village / Place
              <input
                value={form.brokerPlace}
                onChange={(e) => setForm((p) => ({ ...p, brokerPlace: e.target.value }))}
                placeholder="Village / Area"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </label>
          </>
        )}
      </div>
    </div>
  );
}

export function ExpensesView({
  t,
  role,
  branchFilter,
  branches,
  expenses,
  staffProfiles = [],
  staffUsers = [],
  sales = [],
  brokers = [],
  onAddExpense,
  onEditExpense,
  onApproveExpense,
  onDeleteExpense,
}) {
  const isOwner = role === 'owner';
  const isAccountant = role === 'accountant';
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(() => buildInitialExpenseForm('HQ'));
  const [photoName, setPhotoName] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [form, setForm] = useState(() => buildInitialExpenseForm(branchFilter));

  const staffRoster = useMemo(
    () => buildStaffRoster(staffProfiles, staffUsers, sales),
    [staffProfiles, staffUsers, sales]
  );
  const brokerList = useMemo(() => buildBrokerList(brokers, sales), [brokers, sales]);

  const visibleBranches = branches.filter((b) => branchFilter === 'ALL' || b.id === branchFilter);
  const visibleExpenses = expenses.filter((e) => {
    if (branchFilter !== 'ALL' && e.branch !== branchFilter) return false;
    if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
    if (categoryFilter === 'GENERAL' && PAYOUT_CATEGORIES.includes(e.category)) return false;
    if (categoryFilter !== 'ALL' && categoryFilter !== 'GENERAL' && e.category !== categoryFilter) return false;
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo && e.date > dateTo) return false;
    return true;
  });
  const expPage = usePagination(visibleExpenses, 50);

  useEffect(() => {
    expPage.setPage(1);
  }, [branchFilter, statusFilter, categoryFilter, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const hash = await computeFileHash(file);
    setPhotoName(file.name);
    setForm((prev) => ({ ...prev, hasPhoto: true, photoHash: hash }));
  };

  const applyCategoryChange = (setter) => (nextCat) => {
    setter((prev) => {
      const isPayout = PAYOUT_CATEGORIES.includes(nextCat);
      return {
        ...prev,
        category: nextCat,
        mode: isPayout && prev.mode === 'Cash' ? 'Bank NEFT' : !isPayout ? 'Cash' : prev.mode,
      };
    });
  };

  const applyStaffSelection = (setter) => (staffVal) => {
    if (!staffVal || staffVal === '__CUSTOM__') {
      setter((prev) => ({
        ...prev,
        staffId: '',
        staffName: staffVal === '__CUSTOM__' ? prev.staffName : '',
        staffRole: '',
        staffEmail: '',
        staffPhone: '',
      }));
      return;
    }
    const found = staffRoster.find((s) => s.id === staffVal);
    if (!found) return;
    setter((prev) => ({
      ...prev,
      staffId: found.id,
      staffName: found.name,
      staffRole: found.role,
      staffEmail: found.email || '',
      staffPhone: found.phone || '',
      branch: found.branch && found.branch !== 'ALL' ? found.branch : prev.branch,
      amount: prev.category === 'Staff Salary' && found.baseSalary > 0 ? found.baseSalary : prev.amount,
    }));
  };

  const applySaleSelection = (setter) => (saleId) => {
    const sale = sales.find((s) => s.id === saleId);
    setter((prev) => {
      if (!sale) return { ...prev, saleId: '' };
      const bd = sale.brokerDetails || {};
      const next = {
        ...prev,
        saleId: sale.id,
        branch: sale.branch || prev.branch,
      };
      if (prev.category === 'Brokerage' && (bd.name || sale.brokerId)) {
        next.brokerId = sale.brokerId || '';
        next.brokerName = bd.name || prev.brokerName;
        next.brokerPhone = bd.phone || prev.brokerPhone;
        next.brokerPlace = bd.place || prev.brokerPlace;
        if (Number(bd.amount || sale.brokerClaimAmount || 0) > 0) {
          next.amount = Number(bd.amount || sale.brokerClaimAmount);
        }
      }
      if (prev.category === 'Sales Commission' && sale.salesman?.name && !prev.staffName) {
        const matched = staffRoster.find(
          (st) => st.name.toLowerCase() === sale.salesman.name.toLowerCase()
        );
        if (matched) {
          next.staffId = matched.id;
          next.staffName = matched.name;
          next.staffRole = matched.role;
        } else {
          next.staffName = sale.salesman.name;
          next.staffRole = 'Salesman';
        }
        if (Number(sale.salesman.commissionAmount || 0) > 0) {
          next.amount = Number(sale.salesman.commissionAmount);
        }
      }
      return next;
    });
  };

  const applyBrokerSelection = (setter) => (brokerVal) => {
    if (!brokerVal || brokerVal === '__CUSTOM__') {
      setter((prev) => ({
        ...prev,
        brokerId: '',
        brokerName: brokerVal === '__CUSTOM__' ? prev.brokerName : '',
        brokerPhone: brokerVal === '__CUSTOM__' ? prev.brokerPhone : '',
        brokerPlace: brokerVal === '__CUSTOM__' ? prev.brokerPlace : '',
      }));
      return;
    }
    const found = brokerList.find((b) => b.id === brokerVal);
    if (!found) return;
    setter((prev) => ({
      ...prev,
      brokerId: found.id,
      brokerName: found.name,
      brokerPhone: found.phone || '',
      brokerPlace: found.place || '',
    }));
  };

  const openAddModal = () => {
    setPhotoName('');
    setForm(buildInitialExpenseForm(branchFilter));
    setShowAdd(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await onAddExpense(form);
    if (ok !== false) {
      setShowAdd(false);
      setPhotoName('');
      setForm(buildInitialExpenseForm(branchFilter));
    }
  };

  const openEdit = (e) => {
    const todayIst = getTodayISTDate();
    setEditTarget(e);
    setEditForm({
      branch: e.branch || 'HQ',
      category: e.category || 'Local Conveyance',
      mode: e.mode || 'Cash',
      amount: e.amount || 0,
      date: e.date || todayIst,
      staffId: e.staffId || '',
      staffName: e.staffName || '',
      staffRole: e.staffRole || '',
      staffEmail: e.staffEmail || '',
      staffPhone: e.staffPhone || '',
      salaryMonth: e.salaryMonth || todayIst.slice(0, 7),
      brokerId: e.brokerId || '',
      brokerName: e.brokerName || '',
      brokerPhone: e.brokerPhone || '',
      brokerPlace: e.brokerPlace || '',
      saleId: e.saleId || '',
      note: e.note || '',
    });
  };

  const handleConfirmEdit = async (ev) => {
    ev.preventDefault();
    if (!editTarget) return;
    const ok = await onEditExpense?.(editTarget.id, editForm);
    if (ok !== false) setEditTarget(null);
  };

  const payrollTotals = useMemo(() => {
    const approved = visibleExpenses.filter((e) => e.status === 'Approved');
    return {
      salary: approved.filter((e) => e.category === 'Staff Salary').reduce((s, e) => s + Number(e.amount || 0), 0),
      commission: approved.filter((e) => e.category === 'Sales Commission').reduce((s, e) => s + Number(e.amount || 0), 0),
      brokerage: approved.filter((e) => e.category === 'Brokerage').reduce((s, e) => s + Number(e.amount || 0), 0),
    };
  }, [visibleExpenses]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.expenses}
        subtitle="Imprest Cash, Staff Salary, Sales Commission & Brokerage — Accountant entry seedha Manager ke Staff Page me sync hoti hai."
        action={
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" /> Log Expense / Salary / Brokerage
          </button>
        }
      />

      {/* Imprest Cash Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {visibleBranches.map((b) => {
          const spentCash = expenses
            .filter((e) => e.branch === b.id && e.status === 'Approved' && (!e.mode || e.mode === 'Cash'))
            .reduce((s, e) => s + Number(e.amount || 0), 0);
          const spentBank = expenses
            .filter((e) => e.branch === b.id && e.status === 'Approved' && e.mode && e.mode !== 'Cash')
            .reduce((s, e) => s + Number(e.amount || 0), 0);
          const remaining = Math.max(0, Number(b.openingCash || 0) - spentCash);
          const pct = Math.min(100, Math.round((remaining / Math.max(1, Number(b.imprestLimit || 1))) * 100));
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
              <p className="mt-1.5 text-[11px] text-slate-500">
                Approved cash out: {formatINR(spentCash)}
                {spentBank > 0 ? ` · Bank/UPI paid: ${formatINR(spentBank)}` : ''}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Category Totals Strip: Salary, Commission & Brokerage */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
        <Card className="p-3.5 border-emerald-200 bg-emerald-50/40">
          <div className="text-[11px] font-bold uppercase text-emerald-800">Staff Salary Paid (Approved)</div>
          <div className="mt-1 text-xl font-extrabold text-emerald-900">{formatINR(payrollTotals.salary)}</div>
        </Card>
        <Card className="p-3.5 border-amber-200 bg-amber-50/40">
          <div className="text-[11px] font-bold uppercase text-amber-800">Sales Commission Paid (Approved)</div>
          <div className="mt-1 text-xl font-extrabold text-amber-900">{formatINR(payrollTotals.commission)}</div>
        </Card>
        <Card className="p-3.5 border-sky-200 bg-sky-50/40">
          <div className="text-[11px] font-bold uppercase text-sky-800">Brokerage Paid (Approved)</div>
          <div className="mt-1 text-xl font-extrabold text-sky-900">{formatINR(payrollTotals.brokerage)}</div>
        </Card>
      </div>

      {/* Status, Category & Date Filter Bar */}
      <Card className="space-y-3 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 mr-1">Type:</span>
            {[
              { id: 'ALL', label: 'All Expenses' },
              { id: 'Staff Salary', label: 'Staff Salary' },
              { id: 'Sales Commission', label: 'Sales Commission' },
              { id: 'Brokerage', label: 'Brokerage' },
              { id: 'GENERAL', label: 'General Petty Cash' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  categoryFilter === cat.id
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 mr-1">Status:</span>
            {['ALL', 'Pending', 'Approved', 'Rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  statusFilter === st
                    ? st === 'Rejected'
                      ? 'bg-rose-600 text-white'
                      : st === 'Approved'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto border-t border-slate-100 pt-2.5">
          <span className="font-bold text-slate-600">Date:</span>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="flex-1 sm:flex-none rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
          <span className="text-slate-400">to</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="flex-1 sm:flex-none rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
          {(dateFrom || dateTo || statusFilter !== 'ALL' || categoryFilter !== 'ALL') && (
            <button
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setStatusFilter('ALL');
                setCategoryFilter('ALL');
              }}
              className="font-semibold text-rose-600 hover:underline"
            >
              Clear
            </button>
          )}
          <span className="ml-auto text-xs font-semibold text-slate-500">
            Showing <strong className="text-slate-900">{visibleExpenses.length}</strong>
          </span>
        </div>
      </Card>

      {/* Expense Ledger */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">All Expenses, Salary, Commission &amp; Brokerage ({visibleExpenses.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">ID / Date</th>
                <th className="px-4 py-3">Branch / Category</th>
                <th className="px-4 py-3">Staff / Broker / Mode</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Approval Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {expPage.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-8 text-center text-slate-500">
                    No expenses found.
                  </td>
                </tr>
              ) : (
                expPage.paginatedItems.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-slate-900">{e.id}</div>
                      <div className="text-[11px] text-slate-500">{e.date}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="slate">{e.branch}</Badge>
                        <Badge
                          tone={
                            e.category === 'Staff Salary'
                              ? 'green'
                              : e.category === 'Sales Commission'
                              ? 'amber'
                              : e.category === 'Brokerage'
                              ? 'violet'
                              : 'blue'
                          }
                        >
                          {e.category}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{e.note}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {e.staffName && (
                        <div className="font-bold text-slate-900">
                          Staff: {e.staffName} {e.staffRole ? <span className="font-normal text-slate-500">({e.staffRole})</span> : null}
                        </div>
                      )}
                      {e.salaryMonth && <div className="text-[11px] text-emerald-700 font-semibold">Month: {e.salaryMonth}</div>}
                      {e.brokerName && (
                        <div className="text-[11px] font-bold text-sky-800">
                          Broker: {e.brokerName} {e.brokerPhone ? `(${e.brokerPhone})` : ''} {e.brokerPlace ? `· ${e.brokerPlace}` : ''}
                        </div>
                      )}
                      {e.saleId && <div className="text-[11px] font-mono text-slate-500">Deal: {e.saleId}</div>}
                      <div className="text-[11px] text-slate-500">
                        By: {e.requestedBy} · <span className="font-semibold">{e.mode || 'Cash'}</span>
                        {e.hasPhoto ? ` · Receipt: ${e.photoHash?.slice(0, 10) || 'Attached'}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-extrabold text-slate-900">{formatINR(e.amount)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {e.status === 'Approved' ? (
                          <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Approved</Badge>
                        ) : e.status === 'Rejected' ? (
                          <Badge tone="red">Rejected</Badge>
                        ) : (
                          <Badge tone="amber">Pending Approval</Badge>
                        )}
                        {PAYOUT_CATEGORIES.includes(e.category) && e.status === 'Approved' && (
                          <Badge tone="blue">Synced to Staff</Badge>
                        )}
                        {isOwner && e.flags?.map((f, idx) => (
                          <Badge key={idx} tone="red"><AlertTriangle className="h-3 w-3" /> {f}</Badge>
                        ))}
                      </div>
                      {e.approvedBy && (
                        <div className="mt-0.5 text-[10px] text-slate-500">by {e.approvedBy}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {isAccountant && e.status !== 'Approved' && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => onApproveExpense?.(e.id, 'Approved')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                              title="Approve Expense"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </button>
                            {e.status === 'Pending' && (
                              <button
                                onClick={() => onApproveExpense?.(e.id, 'Rejected')}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                                title="Reject Expense"
                              >
                                <XCircle className="h-3 w-3" /> Reject
                              </button>
                            )}
                          </div>
                        )}
                        <button
                          onClick={() => openEdit(e)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          title="Edit Expense"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        {(isOwner || isAccountant) && onDeleteExpense && (
                          <div className="border-l border-slate-200 pl-1.5">
                            <button
                              onClick={() => onDeleteExpense(e.id)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Delete Expense"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={expPage.page}
          totalPages={expPage.totalPages}
          totalItems={expPage.totalItems}
          pageSize={50}
          onPageChange={expPage.setPage}
        />
      </Card>

      {/* Add Expense / Salary / Commission / Brokerage Modal */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        size={PAYOUT_CATEGORIES.includes(form.category) ? 'max-w-2xl' : 'max-w-xl'}
        title="Log Expense / Salary / Commission / Brokerage"
        subtitle="Accountant ke Salary, Commission aur Brokerage entries automatically Manager ke Staff Page me reflect honge."
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-700">
              Branch
              <select value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="HQ">Main HQ (Hazaribagh)</option>
                <option value="B1">Branch 1 (Barkagaon)</option>
                <option value="B2">Branch 2 (Chatra)</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Category *
              <select
                value={form.category}
                onChange={(e) => applyCategoryChange(setForm)(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          <StaffPayoutSubForm
            form={form}
            setForm={setForm}
            staffRoster={staffRoster}
            brokerList={brokerList}
            sales={sales}
            onSelectStaff={applyStaffSelection(setForm)}
            onSelectSale={applySaleSelection(setForm)}
            onSelectBroker={applyBrokerSelection(setForm)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium text-slate-700">
              Amount (₹) *
              <input
                type="number"
                min="1"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Payment Mode *
              <select
                value={form.mode}
                onChange={(e) => setForm({ ...form, mode: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Date
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            Note / Vendor / Reference
            <input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder={
                form.category === 'Staff Salary'
                  ? 'e.g. December monthly salary'
                  : form.category === 'Sales Commission'
                  ? 'e.g. Tractor delivery commission'
                  : form.category === 'Brokerage'
                  ? 'e.g. Customer referral brokerage'
                  : 'e.g. Auto bhada for spare parts pickup'
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600 hover:border-emerald-400 hover:bg-emerald-50">
            <Camera className="h-4 w-4 text-emerald-700" />
            {photoName ? `Hashed: ${photoName}` : 'Attach Receipt / Voucher Photo'}
            <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">
              {isAccountant ? 'Save & Sync Entry' : 'Submit Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Expense Modal */}
      <Modal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        size={PAYOUT_CATEGORIES.includes(editForm.category) ? 'max-w-2xl' : 'max-w-xl'}
        title={`Edit Expense — ${editTarget?.id}`}
        subtitle="Edits made here are logged in the Admin Audit Log and auto-sync to Staff Page."
      >
        {editTarget && (
          <form onSubmit={handleConfirmEdit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-slate-700">
                Branch
                <select value={editForm.branch} onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  <option value="HQ">Main HQ (Hazaribagh)</option>
                  <option value="B1">Branch 1 (Barkagaon)</option>
                  <option value="B2">Branch 2 (Chatra)</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700">
                Category
                <select
                  value={editForm.category}
                  onChange={(e) => applyCategoryChange(setEditForm)(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>

            <StaffPayoutSubForm
              form={editForm}
              setForm={setEditForm}
              staffRoster={staffRoster}
              brokerList={brokerList}
              sales={sales}
              onSelectStaff={applyStaffSelection(setEditForm)}
              onSelectSale={applySaleSelection(setEditForm)}
              onSelectBroker={applyBrokerSelection(setEditForm)}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-slate-700">
                Amount (₹) *
                <input type="number" min="1" required value={editForm.amount} onChange={(e) => setEditForm({ ...editForm, amount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Payment Mode
                <select value={editForm.mode} onChange={(e) => setEditForm({ ...editForm, mode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Expense Date *
                <input type="date" required value={editForm.date || ''} onChange={(e) => setEditForm({ ...editForm, date: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold" />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Note / Vendor
              <input value={editForm.note} onChange={(e) => setEditForm({ ...editForm, note: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">Save Expense Changes</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
