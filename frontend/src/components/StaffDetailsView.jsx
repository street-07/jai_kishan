import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Banknote,
  Briefcase,
  CreditCard,
  Edit3,
  Plus,
  Search,
  Tractor,
  Trash2,
  UserCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';

function computeDealMetrics(s) {
  const gross = Number(s.salePrice || 0);
  const exVal = s.exchangeTractor ? Number(s.exchangeDetails?.valuationAmount || 0) : 0;
  const net = Math.max(0, gross - exVal);
  const paid = (s.payments || [])
    .filter((p) => p.mode !== 'Exchange Adjustment' && (p.approvalStatus || 'Approved') === 'Approved')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const due = Math.max(0, net - paid);
  return { gross, exVal, net, paid, due };
}

export function StaffDetailsView({
  role,
  branchFilter = 'ALL',
  sales = [],
  staffProfiles = [],
  staffUsers = [],
  onSaveStaffProfile,
  onAddStaffPayout,
  onDeleteStaff,
  onDeleteStaffPayout,
  onOpenCustomer,
  onOpenStaff,
}) {
  const isOwner = role === 'owner';
  const [search, setSearch] = useState('');
  const [branchTab, setBranchTab] = useState(branchFilter === 'ALL' ? 'ALL' : branchFilter);
  const [targetMonth, setTargetMonth] = useState(() => new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const [profileModal, setProfileModal] = useState(null); // null | { mode: 'add'|'edit', data }
  const [payoutModal, setPayoutModal] = useState(null); // null | staffObj

  const [profileForm, setProfileForm] = useState({
    id: '',
    empCode: '',
    name: '',
    role: 'Salesman',
    branch: 'HQ',
    phone: '',
    email: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    baseSalary: 15000,
    commissionRateNote: '₹3,500–₹5,000 per tractor',
    targetYear: String(new Date().getFullYear()),
    yearlyTargetTractors: 24,
    yearlyTargetAmount: 18000000,
    monthlyTargetTractors: 2,
    monthlyTargetAmount: 1500000,
    notes: '',
  });

  const [payoutForm, setPayoutForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    type: 'Salary',
    amount: 15000,
    mode: 'Bank NEFT',
    note: '',
  });

  useEffect(() => {
    if (branchFilter !== 'ALL') setBranchTab(branchFilter);
  }, [branchFilter]);

  // Combine saved StaffProfiles + office Users + salesmen extracted from Sales
  const staffDirectory = useMemo(() => {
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

    // 1. Seed from saved StaffProfile documents (skip hidden/deleted)
    staffProfiles.forEach((sp) => {
      if (sp.hidden) return;
      const k = makeKey(sp.name, sp.empCode, sp.email);
      map.set(k, {
        id: sp.id,
        empCode: sp.empCode || '',
        name: sp.name,
        role: sp.role || 'Salesman',
        branch: sp.branch || 'HQ',
        phone: sp.phone || '',
        email: sp.email || '',
        joiningDate: sp.joiningDate || '',
        baseSalary: Number(sp.baseSalary || 0),
        commissionRateNote: sp.commissionRateNote || '',
        targetYear: sp.targetYear || String(new Date().getFullYear()),
        yearlyTargetTractors: Number(sp.yearlyTargetTractors || 0),
        yearlyTargetAmount: Number(sp.yearlyTargetAmount || 0),
        monthlyTargetTractors: Number(sp.monthlyTargetTractors || 0),
        monthlyTargetAmount: Number(sp.monthlyTargetAmount || 0),
        notes: sp.notes || '',
        payouts: sp.payouts || [],
        deals: [],
      });
    });

    // 2. Merge non-owner office User accounts
    staffUsers.forEach((u) => {
      const cleanName = String(u.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
      const k = makeKey(cleanName, '', u.email);
      const usrId = `USR-${u._id || u.email}`;
      if (hiddenIds.has(usrId) || hiddenKeys.has(k)) return;
      if (!map.has(k)) {
        map.set(k, {
          id: `USR-${u._id || u.email}`,
          empCode: '',
          name: u.name,
          role: u.role?.toUpperCase() || 'STAFF',
          branch: u.branch || 'ALL',
          phone: u.phone || '',
          email: u.email || '',
          joiningDate: '',
          baseSalary: 0,
          commissionRateNote: '',
          targetYear: String(new Date().getFullYear()),
          yearlyTargetTractors: 0,
          yearlyTargetAmount: 0,
          monthlyTargetTractors: 0,
          monthlyTargetAmount: 0,
          notes: '',
          payouts: [],
          deals: [],
        });
      } else {
        const entry = map.get(k);
        if (!entry.email) entry.email = u.email || '';
        if (!entry.phone) entry.phone = u.phone || '';
      }
    });

    // 3. Merge salesmen & deal performance from Sales
    sales.forEach((s) => {
      const sm = s.salesman || {};
      const smName = String(sm.name || '').trim();
      if (!smName) return;
      const k = makeKey(smName, sm.empCode, '');
      const smId = sm.empCode ? `SM-${sm.empCode}` : `SM-${smName.replace(/\s+/g, '-').toUpperCase()}`;
      if (hiddenIds.has(smId) || hiddenKeys.has(k)) return;
      if (!map.has(k)) {
        map.set(k, {
          id: sm.empCode ? `SM-${sm.empCode}` : `SM-${smName.replace(/\s+/g, '-').toUpperCase()}`,
          empCode: sm.empCode || '',
          name: smName,
          role: 'Salesman',
          branch: s.branch || 'HQ',
          phone: sm.phone || '',
          email: '',
          joiningDate: '',
          baseSalary: 12000,
          commissionRateNote: 'Per tractor deal commission',
          targetYear: String(new Date().getFullYear()),
          yearlyTargetTractors: 0,
          yearlyTargetAmount: 0,
          monthlyTargetTractors: 0,
          monthlyTargetAmount: 0,
          notes: '',
          payouts: [],
          deals: [],
        });
      }
      const target = map.get(k);
      if (!target.phone && sm.phone) target.phone = sm.phone;
      target.deals.push(s);
    });

    const selectedYear = targetMonth.slice(0, 4);

    // 4. Compute rich per-staff owner analytics + live Monthly & Yearly Target progress
    return Array.from(map.values()).map((st) => {
      let totalSalesValue = 0;
      let totalCollected = 0;
      let totalCustomerDue = 0;
      let totalDealComm = 0;
      let dealCommPaid = 0;
      let dealCommPending = 0;
      let exchangeDealsCount = 0;
      let monthlySoldCount = 0;
      let monthlySoldValue = 0;
      let yearlySoldCount = 0;
      let yearlySoldValue = 0;

      const dealRows = st.deals.map((s) => {
        const m = computeDealMetrics(s);
        totalSalesValue += m.net;
        totalCollected += m.paid;
        totalCustomerDue += m.due;
        if (s.exchangeTractor) exchangeDealsCount += 1;
        const saleDate = String(s.date || '');
        if (saleDate.startsWith(targetMonth)) {
          monthlySoldCount += 1;
          monthlySoldValue += m.net;
        }
        const tYear = st.targetYear || selectedYear;
        if (saleDate.startsWith(tYear)) {
          yearlySoldCount += 1;
          yearlySoldValue += m.net;
        }
        const comm = Number(s.salesman?.commissionAmount || 0);
        totalDealComm += comm;
        if (s.salesman?.commissionStatus === 'Paid') dealCommPaid += comm;
        else dealCommPending += comm;
        return { ...s, ...m };
      });

      const salaryPaid = (st.payouts || [])
        .filter((p) => p.type === 'Salary')
        .reduce((a, p) => a + Number(p.amount || 0), 0);
      const commissionPayouts = (st.payouts || [])
        .filter((p) => p.type === 'Commission' || p.type === 'Bonus')
        .reduce((a, p) => a + Number(p.amount || 0), 0);
      const brokeragePaid = (st.payouts || [])
        .filter((p) => p.type === 'Brokerage')
        .reduce((a, p) => a + Number(p.amount || 0), 0);
      const advancesPaid = (st.payouts || [])
        .filter((p) => p.type === 'Advance')
        .reduce((a, p) => a + Number(p.amount || 0), 0);
      const totalPayoutsDisbursed = (st.payouts || []).reduce((a, p) => a + Number(p.amount || 0), 0);
      const collectionRate = totalSalesValue > 0 ? Math.round((totalCollected / totalSalesValue) * 100) : 100;

      const monthlyPct = st.monthlyTargetAmount > 0
        ? Math.min(100, Math.round((monthlySoldValue / st.monthlyTargetAmount) * 100))
        : st.monthlyTargetTractors > 0
        ? Math.min(100, Math.round((monthlySoldCount / st.monthlyTargetTractors) * 100))
        : 0;
      const yearlyPct = st.yearlyTargetAmount > 0
        ? Math.min(100, Math.round((yearlySoldValue / st.yearlyTargetAmount) * 100))
        : st.yearlyTargetTractors > 0
        ? Math.min(100, Math.round((yearlySoldCount / st.yearlyTargetTractors) * 100))
        : 0;

      return {
        ...st,
        tractorsSold: dealRows.length,
        totalSalesValue,
        totalCollected,
        totalCustomerDue,
        totalDealComm,
        dealCommPaid,
        dealCommPending,
        exchangeDealsCount,
        collectionRate,
        salaryPaid,
        commissionPayouts,
        brokeragePaid,
        advancesPaid,
        totalPayoutsDisbursed,
        monthlySoldCount,
        monthlySoldValue,
        yearlySoldCount,
        yearlySoldValue,
        monthlyPct,
        yearlyPct,
        dealRows,
      };
    });
  }, [staffProfiles, staffUsers, sales, targetMonth]);

  const filteredStaff = useMemo(() => {
    const q = search.toLowerCase().trim();
    return staffDirectory.filter((st) => {
      if (branchTab !== 'ALL' && st.branch !== 'ALL' && st.branch !== branchTab) return false;
      if (!q) return true;
      return `${st.name} ${st.empCode} ${st.role} ${st.branch} ${st.phone} ${st.email}`.toLowerCase().includes(q);
    });
  }, [staffDirectory, branchTab, search]);

  const staffPage = usePagination(filteredStaff, 50);

  useEffect(() => {
    staffPage.setPage(1);
  }, [branchTab, search]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeStaff = useMemo(() => {
    if (!selectedStaffId) return filteredStaff[0] || null;
    return staffDirectory.find((s) => s.id === selectedStaffId) || filteredStaff[0] || null;
  }, [selectedStaffId, staffDirectory, filteredStaff]);

  const totals = useMemo(() => {
    return filteredStaff.reduce(
      (acc, st) => ({
        tractorsSold: acc.tractorsSold + st.tractorsSold,
        customerDue: acc.customerDue + st.totalCustomerDue,
        monthlyPayroll: acc.monthlyPayroll + st.baseSalary,
        commPending: acc.commPending + st.dealCommPending,
      }),
      { tractorsSold: 0, customerDue: 0, monthlyPayroll: 0, commPending: 0 }
    );
  }, [filteredStaff]);

  const openAddStaff = () => {
    setProfileForm({
      id: '',
      empCode: '',
      name: '',
      role: 'Salesman',
      branch: branchTab === 'ALL' ? 'HQ' : branchTab,
      phone: '',
      email: '',
      joiningDate: new Date().toISOString().slice(0, 10),
      baseSalary: 15000,
      commissionRateNote: '₹3,500–₹5,000 per tractor',
      targetYear: String(new Date().getFullYear()),
      yearlyTargetTractors: 24,
      yearlyTargetAmount: 18000000,
      monthlyTargetTractors: 2,
      monthlyTargetAmount: 1500000,
      notes: '',
    });
    setProfileModal({ mode: 'add' });
  };

  const openEditStaff = (st) => {
    setProfileForm({
      id: st.id,
      empCode: st.empCode || '',
      name: st.name || '',
      role: st.role || 'Salesman',
      branch: st.branch || 'HQ',
      phone: st.phone || '',
      email: st.email || '',
      joiningDate: st.joiningDate || new Date().toISOString().slice(0, 10),
      baseSalary: st.baseSalary || 0,
      commissionRateNote: st.commissionRateNote || '',
      targetYear: st.targetYear || String(new Date().getFullYear()),
      yearlyTargetTractors: st.yearlyTargetTractors || 0,
      yearlyTargetAmount: st.yearlyTargetAmount || 0,
      monthlyTargetTractors: st.monthlyTargetTractors || 0,
      monthlyTargetAmount: st.monthlyTargetAmount || 0,
      notes: st.notes || '',
    });
    setProfileModal({ mode: 'edit' });
  };

  const openPayout = (st, defaultType = 'Salary') => {
    setPayoutForm({
      date: new Date().toISOString().slice(0, 10),
      type: defaultType,
      amount: defaultType === 'Salary' ? st.baseSalary || 15000 : st.dealCommPending || 3500,
      mode: 'Bank NEFT',
      note: '',
    });
    setPayoutModal(st);
  };

  const handleSaveProfileSubmit = async (e) => {
    e.preventDefault();
    const ok = await onSaveStaffProfile?.(profileForm);
    if (ok !== false) setProfileModal(null);
  };

  const handleSavePayoutSubmit = async (e) => {
    e.preventDefault();
    if (!payoutModal) return;
    const ok = await onAddStaffPayout?.(payoutModal.id, {
      ...payoutForm,
      empCode: payoutModal.empCode,
      staffName: payoutModal.name,
      staffRole: payoutModal.role,
      staffBranch: payoutModal.branch,
      staffPhone: payoutModal.phone,
      staffEmail: payoutModal.email,
      baseSalary: payoutModal.baseSalary,
    });
    if (ok !== false) setPayoutModal(null);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Staff Detail, Performance & Salary Ledger"
        subtitle="Har staff ke tractor sales, customer balance due, salary, commission aur advance/payout history ki complete owner report."
        action={
          <button
            type="button"
            onClick={openAddStaff}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800"
          >
            <UserPlus className="h-4 w-4" /> Add Staff &amp; Salary Profile
          </button>
        }
      />

      {/* Executive Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
        <Card className="p-4 border-slate-200">
          <div className="text-[11px] font-bold uppercase text-slate-500">Total Tracked Staff</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">{filteredStaff.length}</div>
          <div className="text-[11px] text-slate-500">Salesmen + Office Staff</div>
        </Card>
        <Card className="p-4 border-emerald-200 bg-emerald-50/40">
          <div className="text-[11px] font-bold uppercase text-emerald-700">Tractors Sold (Staff Tracked)</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-800">{totals.tractorsSold}</div>
          <div className="text-[11px] text-emerald-700">Across active customer deals</div>
        </Card>
        <Card className="p-4 border-rose-200 bg-rose-50/40">
          <div className="text-[11px] font-bold uppercase text-rose-700">Customer Balance Due</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-700">{formatINR(totals.customerDue)}</div>
          <div className="text-[11px] text-rose-600">Outstanding across staff deals</div>
        </Card>
        <Card className="p-4 border-amber-200 bg-amber-50/40">
          <div className="text-[11px] font-bold uppercase text-amber-800">Monthly Base Payroll + Comm Due</div>
          <div className="mt-1 text-xl font-extrabold text-amber-900">{formatINR(totals.monthlyPayroll)}</div>
          <div className="text-[11px] font-semibold text-amber-700">Deal Comm Pending: {formatINR(totals.commPending)}</div>
        </Card>
      </div>

      {/* Filter & Search Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'HQ', 'B1', 'B2'].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBranchTab(b)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                branchTab === b ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {b === 'ALL' ? 'All Offices' : b === 'HQ' ? 'Main HQ' : b === 'B1' ? 'Branch 1' : 'Branch 2'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
            <span>Target Month:</span>
            <input
              type="month"
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="bg-transparent text-xs font-bold outline-none"
            />
          </label>
          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search staff name, code, phone or branch..."
              className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-emerald-600"
            />
          </div>
        </div>
      </Card>

      {/* Main Master Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            Staff Directory — Click any staff row for Customer Due &amp; Payout Details ({filteredStaff.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Staff / Role / Branch</th>
                <th className="px-4 py-3 text-center">Tractors Sold</th>
                <th className="px-4 py-3">Monthly Target ({targetMonth})</th>
                <th className="px-4 py-3">Yearly Target</th>
                <th className="px-4 py-3 text-right">Customer Due</th>
                <th className="px-4 py-3 text-right">Monthly Salary</th>
                <th className="px-4 py-3 text-right">Deal Comm (Pending)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {staffPage.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-500">
                    No staff records match your search.
                  </td>
                </tr>
              ) : (
                staffPage.paginatedItems.map((st) => {
                  const selected = activeStaff?.id === st.id;
                  return (
                    <tr
                      key={st.id}
                      onClick={() => (onOpenStaff ? onOpenStaff(st.id) : setSelectedStaffId(st.id))}
                      className={`cursor-pointer transition ${selected ? 'bg-emerald-50/70' : 'hover:bg-emerald-50/40'}`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 font-bold text-sky-800 hover:underline">
                            {st.name}
                            {onOpenStaff && <ArrowUpRight className="h-3.5 w-3.5 text-sky-600" />}
                          </span>
                          {st.empCode && <Badge tone="slate">{st.empCode}</Badge>}
                          <Badge tone="blue">{st.role}</Badge>
                          <Badge tone="slate">{st.branch}</Badge>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {st.phone || 'Phone not set'} {st.email ? `· ${st.email}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge tone={st.tractorsSold > 0 ? 'green' : 'slate'}>{st.tractorsSold} Tractors</Badge>
                        <div className="mt-0.5 text-[10px] font-semibold text-slate-500">{formatINR(st.totalSalesValue)}</div>
                      </td>
                      <td className="px-4 py-3 min-w-[165px]">
                        {st.monthlyTargetAmount > 0 || st.monthlyTargetTractors > 0 ? (
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-slate-800">{st.monthlySoldCount}/{st.monthlyTargetTractors || '—'} Tr</span>
                              <span className={st.monthlyPct >= 100 ? 'text-emerald-700' : 'text-sky-700'}>{st.monthlyPct}%</span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div className={`h-full rounded-full ${st.monthlyPct >= 100 ? 'bg-emerald-600' : 'bg-sky-600'}`} style={{ width: `${st.monthlyPct}%` }} />
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-500">
                              {formatINR(st.monthlySoldValue)} / {formatINR(st.monthlyTargetAmount)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Not set · {st.monthlySoldCount} sold</span>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[165px]">
                        {st.yearlyTargetAmount > 0 || st.yearlyTargetTractors > 0 ? (
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-slate-800">{st.yearlySoldCount}/{st.yearlyTargetTractors || '—'} Tr ({st.targetYear})</span>
                              <span className={st.yearlyPct >= 100 ? 'text-emerald-700' : 'text-amber-700'}>{st.yearlyPct}%</span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div className={`h-full rounded-full ${st.yearlyPct >= 100 ? 'bg-emerald-600' : 'bg-amber-500'}`} style={{ width: `${st.yearlyPct}%` }} />
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-500">
                              {formatINR(st.yearlySoldValue)} / {formatINR(st.yearlyTargetAmount)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Not set · {st.yearlySoldCount} sold</span>
                        )}
                      </td>
                      <td className={`px-4 py-3 text-right font-extrabold ${st.totalCustomerDue > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {formatINR(st.totalCustomerDue)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">{formatINR(st.baseSalary)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-bold text-amber-800">{formatINR(st.totalDealComm)}</div>
                        {st.dealCommPending > 0 && (
                          <div className="text-[10px] font-semibold text-rose-600">Due: {formatINR(st.dealCommPending)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {onOpenStaff && (
                            <button
                              type="button"
                              onClick={() => onOpenStaff(st.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                              title="Open Full Staff Page"
                            >
                              Full Page <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openPayout(st, 'Salary')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                            title="Add Salary / Commission Payout"
                          >
                            <Plus className="h-3 w-3" /> Salary / Comm
                          </button>
                          {onDeleteStaff && (
                            <button
                              type="button"
                              onClick={() => onDeleteStaff(st)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                              title="Delete Staff Record"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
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
          page={staffPage.page}
          totalPages={staffPage.totalPages}
          totalItems={staffPage.totalItems}
          pageSize={50}
          onPageChange={staffPage.setPage}
        />
      </Card>

      {/* Selected Staff Deep Dive Panel */}
      {activeStaff && (
        <Card className="overflow-hidden border-emerald-200">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-slate-900 to-emerald-950 px-5 py-4 text-white">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <UserCheck className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-extrabold">{activeStaff.name}</h3>
                {activeStaff.empCode && <Badge tone="green">{activeStaff.empCode}</Badge>}
                <Badge tone="blue">{activeStaff.role}</Badge>
                <Badge tone="dark">{activeStaff.branch}</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Phone: {activeStaff.phone || '—'} · Joined: {activeStaff.joiningDate || '—'} · Collection Rate:{' '}
                <strong className="text-emerald-300">{activeStaff.collectionRate}%</strong> · Exchange Deals:{' '}
                <strong>{activeStaff.exchangeDealsCount}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openEditStaff(activeStaff)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <Edit3 className="h-3.5 w-3.5" /> Edit Salary / Info
              </button>
              <button
                type="button"
                onClick={() => openPayout(activeStaff, 'Commission')}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <Wallet className="h-3.5 w-3.5" /> Pay Commission
              </button>
              <button
                type="button"
                onClick={() => openPayout(activeStaff, 'Salary')}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Banknote className="h-3.5 w-3.5" /> Pay Salary
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
            {/* Customer Sales & Balance Due List */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  <Tractor className="h-4 w-4 text-emerald-700" />
                  Tractors Sold &amp; Customer Balance Due ({activeStaff.dealRows.length})
                </h4>
                <span className="text-xs font-bold text-rose-700 tabular-nums">
                  Total Due: {formatINR(activeStaff.totalCustomerDue)}
                </span>
              </div>

              {activeStaff.dealRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Abhi is staff ke naam par koi tractor sale assign nahi hai.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {activeStaff.dealRows.map((d) => (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs tabular-nums">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900">{d.id}</span>
                          <span className="font-bold text-slate-900">{d.customer}</span>
                          <Badge tone="slate">{d.branch}</Badge>
                          {d.exchangeTractor && <Badge tone="amber">Exchange</Badge>}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {d.model} · Deal: {formatINR(d.net)} · Paid: {formatINR(d.paid)} · Comm:{' '}
                          <strong className="text-amber-800">{formatINR(d.salesman?.commissionAmount || 0)}</strong> ({d.salesman?.commissionStatus || 'Pending'})
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className={`font-extrabold ${d.due > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {d.due > 0 ? `Due ${formatINR(d.due)}` : 'Fully Paid'}
                        </span>
                        {onOpenCustomer && (
                          <button
                            type="button"
                            onClick={() => onOpenCustomer(d.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                          >
                            Open <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Salary, Commission & Advance Payout History */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  <CreditCard className="h-4 w-4 text-sky-700" />
                  Salary, Commission &amp; Brokerage ({activeStaff.payouts.length})
                </h4>
                <span className="text-xs font-bold text-emerald-700 tabular-nums">
                  Total Paid: {formatINR(activeStaff.totalPayoutsDisbursed)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Base Salary</div>
                  <div className="text-xs font-extrabold text-slate-900">{formatINR(activeStaff.baseSalary)}</div>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Salary Paid</div>
                  <div className="text-xs font-extrabold text-emerald-800">{formatINR(activeStaff.salaryPaid)}</div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
                  <div className="text-[10px] font-bold uppercase text-amber-800">Commission Paid</div>
                  <div className="text-xs font-extrabold text-amber-900">{formatINR(activeStaff.commissionPayouts)}</div>
                </div>
                <div className="rounded-lg border border-violet-200 bg-violet-50 p-2">
                  <div className="text-[10px] font-bold uppercase text-violet-800">Brokerage Paid</div>
                  <div className="text-xs font-extrabold text-violet-900">{formatINR(activeStaff.brokeragePaid)}</div>
                </div>
              </div>

              {activeStaff.payouts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Abhi koi salary/commission payout record nahi hai. Upar "Pay Salary" ya "Pay Commission" dabayein.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white tabular-nums">
                  {activeStaff.payouts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={p.type === 'Salary' ? 'green' : p.type === 'Commission' ? 'amber' : p.type === 'Brokerage' ? 'violet' : p.type === 'Advance' ? 'red' : 'blue'}>
                            {p.type}
                          </Badge>
                          <span className="font-mono text-[11px] text-slate-500">{p.date}</span>
                          <span className="text-[11px] text-slate-500">· {p.mode}</span>
                          {p.expenseId && <Badge tone="blue">Expense: {p.expenseId}</Badge>}
                        </div>
                        {p.note && <div className="mt-0.5 text-[11px] text-slate-600">{p.note}</div>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900">{formatINR(p.amount)}</span>
                        {(isOwner || role === 'manager') && onDeleteStaffPayout && (
                          <button
                            type="button"
                            onClick={() => onDeleteStaffPayout(activeStaff.id, p.id)}
                            className="rounded border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100"
                            title="Delete Payout"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(activeStaff.commissionRateNote || activeStaff.notes) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                  {activeStaff.commissionRateNote && (
                    <div className="flex items-center gap-1 font-semibold text-slate-700">
                      <Award className="h-3.5 w-3.5 text-amber-600" /> Commission Terms: {activeStaff.commissionRateNote}
                    </div>
                  )}
                  {activeStaff.notes && (
                    <div className="mt-1 flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5 text-slate-400" /> Note: {activeStaff.notes}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Add / Edit Staff Profile & Salary Modal */}
      <Modal
        open={!!profileModal}
        onClose={() => setProfileModal(null)}
        title={profileModal?.mode === 'edit' ? 'Edit Staff Detail & Monthly Salary' : 'Add Staff & Salary Profile'}
      >
        <form onSubmit={handleSaveProfileSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">
            Staff Full Name *
            <input required value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Emp Code (e.g. SM-101)
            <input value={profileForm.empCode} onChange={(e) => setProfileForm({ ...profileForm, empCode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Role / Designation
            <input value={profileForm.role} onChange={(e) => setProfileForm({ ...profileForm, role: e.target.value })} placeholder="Salesman, Manager, Accountant..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Branch
            <select value={profileForm.branch} onChange={(e) => setProfileForm({ ...profileForm, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
              <option value="ALL">All 3 Offices</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Mobile Number
            <input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Monthly Base Salary (₹)
            <input type="number" min="0" value={profileForm.baseSalary} onChange={(e) => setProfileForm({ ...profileForm, baseSalary: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Joining Date
            <input type="date" value={profileForm.joiningDate} onChange={(e) => setProfileForm({ ...profileForm, joiningDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Commission Rule / Terms
            <input value={profileForm.commissionRateNote} onChange={(e) => setProfileForm({ ...profileForm, commissionRateNote: e.target.value })} placeholder="e.g. ₹4,000 per tractor" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>

          <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 text-xs font-extrabold text-emerald-900">
              Salesman Tractor Targets (Yearly &amp; Monthly — Auto-Updates on Sale)
            </div>
            <label className="text-xs font-semibold text-slate-700">
              Monthly Tractor Target (Units)
              <input type="number" min="0" value={profileForm.monthlyTargetTractors} onChange={(e) => setProfileForm({ ...profileForm, monthlyTargetTractors: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Monthly Target Value (₹)
              <input type="number" min="0" value={profileForm.monthlyTargetAmount} onChange={(e) => setProfileForm({ ...profileForm, monthlyTargetAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Yearly Tractor Target (Units)
              <input type="number" min="0" value={profileForm.yearlyTargetTractors} onChange={(e) => setProfileForm({ ...profileForm, yearlyTargetTractors: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Yearly Target Value (₹)
              <input type="number" min="0" value={profileForm.yearlyTargetAmount} onChange={(e) => setProfileForm({ ...profileForm, yearlyTargetAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
              Target Year
              <input value={profileForm.targetYear} onChange={(e) => setProfileForm({ ...profileForm, targetYear: e.target.value })} placeholder="2026" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
          </div>

          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Owner / Manager Remarks
            <input value={profileForm.notes} onChange={(e) => setProfileForm({ ...profileForm, notes: e.target.value })} placeholder="Performance notes, attendance, target..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setProfileModal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">Save Staff Profile</button>
          </div>
        </form>
      </Modal>

      {/* Add Salary / Commission Payout Modal */}
      <Modal
        open={!!payoutModal}
        onClose={() => setPayoutModal(null)}
        title={`Log Payout for ${payoutModal?.name || ''}`}
      >
        <form onSubmit={handleSavePayoutSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">
            Payout Type *
            <select value={payoutForm.type} onChange={(e) => setPayoutForm({ ...payoutForm, type: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="Salary">Salary</option>
              <option value="Commission">Commission</option>
              <option value="Brokerage">Brokerage</option>
              <option value="Bonus">Bonus / Incentive</option>
              <option value="Advance">Advance</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Amount (₹) *
            <input type="number" min="1" required value={payoutForm.amount} onChange={(e) => setPayoutForm({ ...payoutForm, amount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Payment Date *
            <input type="date" required value={payoutForm.date} onChange={(e) => setPayoutForm({ ...payoutForm, date: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Payment Mode *
            <select value={payoutForm.mode} onChange={(e) => setPayoutForm({ ...payoutForm, mode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>Bank NEFT</option>
              <option>UPI</option>
              <option>Cash</option>
              <option>Cheque</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Note / Month / Deal Ref
            <input value={payoutForm.note} onChange={(e) => setPayoutForm({ ...payoutForm, note: e.target.value })} placeholder="e.g. December Salary / SL-2403 Commission" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayoutModal(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">Record Payout</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
