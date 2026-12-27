import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Banknote,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  Edit3,
  Filter,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Tractor,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { Badge, Card } from '../components/UI';
import { Modal } from '../components/Modal';
import { PaginationBar, usePagination } from '../components/Pagination';
import { ThemeToggle } from '../components/ThemeToggle';
import { formatINR } from '../utils/fraudEngine';
import { useSwipeBack } from '../utils/useSwipeBack';

function computeDealMetrics(s) {
  const gross = Number(s.salePrice || 0);
  const exVal = s.exchangeTractor ? Number(s.exchangeDetails?.valuationAmount || 0) : 0;
  const net = Math.max(0, gross - exVal);
  const paid = (s.payments || [])
    .filter((p) => p.mode !== 'Exchange Adjustment' && (p.approvalStatus || 'Approved') === 'Approved')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingApproval = (s.payments || [])
    .filter((p) => p.mode !== 'Exchange Adjustment' && p.approvalStatus === 'Pending')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const due = Math.max(0, net - paid);
  return { gross, exVal, net, paid, pendingApproval, due };
}

function makeKey(name, empCode, email) {
  if (empCode) return `code:${String(empCode).toUpperCase().trim()}`;
  if (email) return `email:${String(email).toLowerCase().trim()}`;
  return `name:${String(name || '').toLowerCase().replace(/\([^)]*\)/g, '').trim()}`;
}

export function StaffDetailPage({ portal, user }) {
  const { staffId } = useParams();
  const decodedStaffId = decodeURIComponent(staffId || '');
  const navigate = useNavigate();
  const swipeHandlers = useSwipeBack();

  const [boot, setBoot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [subTab, setSubTab] = useState('tractors'); // tractors | salary | brokers
  const [dealFilter, setDealFilter] = useState('ALL'); // ALL | DUE | PAID
  const [dealSearch, setDealSearch] = useState('');
  const [targetMonth, setTargetMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const [editModal, setEditModal] = useState(false);
  const [payoutModal, setPayoutModal] = useState(false);
  const [profileForm, setProfileForm] = useState({});
  const [payoutForm, setPayoutForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    type: 'Salary',
    amount: 15000,
    mode: 'Bank NEFT',
    note: '',
  });

  const isOwnerPortal = portal === 'owner';
  const isOwner = user?.role === 'owner';
  const canAccess = ['owner', 'manager'].includes(user?.role);
  const backPath = isOwnerPortal ? '/owner/dashboard' : '/office/dashboard';

  const notify = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3600);
  };

  const load = useCallback(async () => {
    if (!canAccess) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch('/api/bootstrap', { portal });
      setBoot(res);
    } catch (err) {
      if (err.status === 401) {
        setToken(portal, null);
        navigate(isOwnerPortal ? '/owner/login' : '/office/login', { replace: true });
        return;
      }
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [portal, canAccess, isOwnerPortal, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  // Assemble merged staff record + deals + brokers
  const staff = useMemo(() => {
    if (!boot) return null;
    const map = new Map();
    const staffProfiles = boot.staffProfiles || [];
    const staffUsers = boot.staffUsers || [];
    const sales = boot.sales || [];

    staffProfiles.forEach((sp) => {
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

    staffUsers.forEach((u) => {
      const cleanName = String(u.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
      const k = makeKey(cleanName, '', u.email);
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
      }
    });

    sales.forEach((s) => {
      const sm = s.salesman || {};
      const smName = String(sm.name || '').trim();
      if (!smName) return;
      const k = makeKey(smName, sm.empCode, '');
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

    const list = Array.from(map.values());
    const matched = list.find(
      (item) => item.id === decodedStaffId || item.empCode === decodedStaffId || item.name === decodedStaffId
    );
    if (!matched) return null;

    let totalSalesValue = 0;
    let totalCollected = 0;
    let totalCustomerDue = 0;
    let totalDealComm = 0;
    let dealCommPaid = 0;
    let dealCommPending = 0;
    let exchangeDealsCount = 0;

    const dealRows = matched.deals.map((s) => {
      const m = computeDealMetrics(s);
      totalSalesValue += m.net;
      totalCollected += m.paid;
      totalCustomerDue += m.due;
      if (s.exchangeTractor) exchangeDealsCount += 1;
      const comm = Number(s.salesman?.commissionAmount || 0);
      totalDealComm += comm;
      if (s.salesman?.commissionStatus === 'Paid') dealCommPaid += comm;
      else dealCommPending += comm;
      return { ...s, ...m };
    });

    // Registered brokers linked across this staff's deals
    const allBrokers = boot.brokers || [];
    const brokerMap = new Map();
    matched.deals.forEach((s) => {
      const bd = s.brokerDetails || {};
      const linked = allBrokers.find((b) => b.id === s.brokerId);
      const bName = String(bd.name || linked?.name || '').trim();
      if (!bName && !s.brokerId && Number(s.brokerClaimAmount || 0) <= 0) return;
      const key = s.brokerId || bName.toLowerCase();
      if (!brokerMap.has(key)) {
        brokerMap.set(key, {
          id: s.brokerId || key,
          name: bName || 'Unnamed Broker',
          phone: bd.phone || linked?.phone || '',
          place: bd.place || linked?.place || '',
          pan: bd.pan || linked?.pan || '',
          bankLast4: bd.bankLast4 || linked?.bankLast4 || '',
          kycApproved: Boolean(linked?.kycApproved),
          paymentMode: bd.paymentMode || 'Bank NEFT',
          dealsCount: 0,
          totalClaimed: 0,
          totalPaid: 0,
          totalPending: 0,
          deals: [],
        });
      }
      const entry = brokerMap.get(key);
      const amt = Number(bd.amount ?? s.brokerClaimAmount ?? 0);
      entry.dealsCount += 1;
      entry.totalClaimed += amt;
      if (s.brokerPayoutStatus === 'Approved' || s.brokerPayoutStatus === 'Paid') {
        entry.totalPaid += amt;
      } else if (s.brokerPayoutStatus !== 'Rejected') {
        entry.totalPending += amt;
      }
      entry.deals.push({
        saleId: s.id,
        date: s.date,
        branch: s.branch || 'HQ',
        customer: s.customer,
        model: s.model,
        vehicleNo: s.vehicleNo || '',
        chassisNo: s.chassisNo || '',
        salePrice: Number(s.salePrice || 0),
        amount: amt,
        status: s.brokerPayoutStatus || 'Pending',
      });
    });

    // Merge Accountant Expense Brokerage payouts into Broker Detail as well!
    (matched.payouts || []).forEach((p) => {
      if (p.type !== 'Brokerage') return;
      const bName = String(p.brokerName || '').trim() || 'Broker Payout';
      const key = bName.toLowerCase();
      if (!brokerMap.has(key)) {
        brokerMap.set(key, {
          id: p.expenseId || key,
          name: bName,
          phone: p.brokerPhone || '',
          place: p.brokerPlace || '',
          pan: '',
          bankLast4: '',
          kycApproved: true,
          paymentMode: p.mode || 'Cash',
          dealsCount: 0,
          totalClaimed: 0,
          totalPaid: 0,
          totalPending: 0,
          deals: [],
        });
      }
      const entry = brokerMap.get(key);
      const amt = Number(p.amount || 0);
      entry.totalClaimed += amt;
      entry.totalPaid += amt;
      if (p.brokerPhone && !entry.phone) entry.phone = p.brokerPhone;
      if (p.brokerPlace && !entry.place) entry.place = p.brokerPlace;
      entry.deals.push({
        saleId: p.saleId || p.expenseId || p.id,
        date: p.date,
        branch: matched.branch || 'HQ',
        customer: p.note || 'Accountant Brokerage Entry',
        model: p.saleId ? `Deal ${p.saleId}` : `Expense (${p.mode || 'Cash'})`,
        vehicleNo: '',
        chassisNo: '',
        salePrice: amt,
        amount: amt,
        status: 'Paid',
        isExpenseOnly: !p.saleId,
      });
    });

    const registeredBrokers = Array.from(brokerMap.values());
    const totalBrokerPaid = registeredBrokers.reduce((sum, b) => sum + b.totalPaid, 0);
    const totalBrokerClaimed = registeredBrokers.reduce((sum, b) => sum + b.totalClaimed, 0);

    const salaryPaid = (matched.payouts || []).filter((p) => p.type === 'Salary').reduce((a, p) => a + Number(p.amount || 0), 0);
    const commissionPayouts = (matched.payouts || []).filter((p) => p.type === 'Commission' || p.type === 'Bonus').reduce((a, p) => a + Number(p.amount || 0), 0);
    const brokeragePaid = (matched.payouts || []).filter((p) => p.type === 'Brokerage').reduce((a, p) => a + Number(p.amount || 0), 0);
    const totalPayoutsDisbursed = (matched.payouts || []).reduce((a, p) => a + Number(p.amount || 0), 0);
    const collectionRate = totalSalesValue > 0 ? Math.round((totalCollected / totalSalesValue) * 100) : 100;

    return {
      ...matched,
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
      totalPayoutsDisbursed,
      dealRows,
      registeredBrokers,
      totalBrokerPaid,
      totalBrokerClaimed,
    };
  }, [boot, decodedStaffId]);

  const filteredDeals = useMemo(() => {
    if (!staff) return [];
    let list = [...staff.dealRows];
    if (dealSearch.trim()) {
      const q = dealSearch.toLowerCase().trim();
      list = list.filter((d) =>
        `${d.id} ${d.customer} ${d.phone} ${d.customerVillage} ${d.model} ${d.vehicleNo} ${d.chassisNo}`.toLowerCase().includes(q)
      );
    }
    if (dealFilter === 'DUE') {
      list = list.filter((d) => d.due > 0).sort((a, b) => b.due - a.due);
    } else if (dealFilter === 'PAID') {
      list = list.filter((d) => d.due <= 0);
    }
    return list;
  }, [staff, dealFilter, dealSearch]);

  const dealsPage = usePagination(filteredDeals, 50);
  const brokersPage = usePagination(staff?.registeredBrokers || [], 50);
  const payoutsPage = usePagination(staff?.payouts || [], 50);

  useEffect(() => {
    dealsPage.setPage(1);
  }, [dealFilter, dealSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const openEditModal = () => {
    if (!staff) return;
    setProfileForm({
      id: staff.id,
      empCode: staff.empCode || '',
      name: staff.name || '',
      role: staff.role || 'Salesman',
      branch: staff.branch || 'HQ',
      phone: staff.phone || '',
      email: staff.email || '',
      joiningDate: staff.joiningDate || new Date().toISOString().slice(0, 10),
      baseSalary: staff.baseSalary || 0,
      commissionRateNote: staff.commissionRateNote || '',
      targetYear: staff.targetYear || String(new Date().getFullYear()),
      yearlyTargetTractors: staff.yearlyTargetTractors || 0,
      yearlyTargetAmount: staff.yearlyTargetAmount || 0,
      monthlyTargetTractors: staff.monthlyTargetTractors || 0,
      monthlyTargetAmount: staff.monthlyTargetAmount || 0,
      notes: staff.notes || '',
    });
    setEditModal(true);
  };

  const targetMetrics = useMemo(() => {
    if (!staff) return null;
    const year = staff.targetYear || targetMonth.slice(0, 4);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((label, idx) => {
      const ym = `${year}-${String(idx + 1).padStart(2, '0')}`;
      const rows = staff.dealRows.filter((d) => String(d.date || '').startsWith(ym));
      return {
        ym,
        label,
        count: rows.length,
        value: rows.reduce((s, d) => s + d.net, 0),
      };
    });
    const monthlyRows = staff.dealRows.filter((d) => String(d.date || '').startsWith(targetMonth));
    const monthlySoldCount = monthlyRows.length;
    const monthlySoldValue = monthlyRows.reduce((s, d) => s + d.net, 0);
    const yearlyRows = staff.dealRows.filter((d) => String(d.date || '').startsWith(year));
    const yearlySoldCount = yearlyRows.length;
    const yearlySoldValue = yearlyRows.reduce((s, d) => s + d.net, 0);
    const monthlyPct = staff.monthlyTargetAmount > 0
      ? Math.min(100, Math.round((monthlySoldValue / staff.monthlyTargetAmount) * 100))
      : staff.monthlyTargetTractors > 0
      ? Math.min(100, Math.round((monthlySoldCount / staff.monthlyTargetTractors) * 100))
      : 0;
    const yearlyPct = staff.yearlyTargetAmount > 0
      ? Math.min(100, Math.round((yearlySoldValue / staff.yearlyTargetAmount) * 100))
      : staff.yearlyTargetTractors > 0
      ? Math.min(100, Math.round((yearlySoldCount / staff.yearlyTargetTractors) * 100))
      : 0;
    return {
      year,
      months,
      monthlySoldCount,
      monthlySoldValue,
      yearlySoldCount,
      yearlySoldValue,
      monthlyPct,
      yearlyPct,
    };
  }, [staff, targetMonth]);

  const openPayoutModal = (defaultType = 'Salary') => {
    if (!staff) return;
    setPayoutForm({
      date: new Date().toISOString().slice(0, 10),
      type: defaultType,
      amount: defaultType === 'Salary' ? staff.baseSalary || 15000 : staff.dealCommPending || 3500,
      mode: 'Bank NEFT',
      note: '',
    });
    setPayoutModal(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/staff-details', { method: 'POST', portal, body: profileForm });
      await load();
      setEditModal(false);
      notify('Staff details & salary updated!', 'success');
    } catch (err) {
      if (!err?.isCancelled) notify(err.message, 'error');
    }
  };

  const handleSavePayout = async (e) => {
    e.preventDefault();
    if (!staff) return;
    try {
      await apiFetch(`/api/staff-details/${encodeURIComponent(staff.id)}/payout`, {
        method: 'POST',
        portal,
        body: {
          ...payoutForm,
          empCode: staff.empCode,
          staffName: staff.name,
          staffRole: staff.role,
          staffBranch: staff.branch,
          staffPhone: staff.phone,
          staffEmail: staff.email,
          baseSalary: staff.baseSalary,
        },
      });
      await load();
      setPayoutModal(false);
      notify('Staff payout recorded!', 'success');
    } catch (err) {
      if (!err?.isCancelled) notify(err.message, 'error');
    }
  };

  const handleDeletePayout = async (payoutId) => {
    if (!staff) return;
    try {
      await apiFetch(`/api/staff-details/${encodeURIComponent(staff.id)}/payout/${payoutId}`, {
        method: 'DELETE',
        portal,
      });
      await load();
      notify('Payout deleted!', 'success');
    } catch (err) {
      if (!err?.isCancelled) notify(err.message, 'error');
    }
  };

  return (
    <div {...swipeHandlers} className={`min-h-screen ${isOwnerPortal ? 'bg-slate-50' : 'bg-slate-100/80'} text-slate-900 dark:bg-slate-950 dark:text-slate-100`}>
      <header className={`sticky top-0 z-30 border-b ${isOwnerPortal ? 'bg-slate-950 text-white border-emerald-900/60' : 'bg-white text-slate-900 border-sky-200'}`}>
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${isOwnerPortal ? 'bg-emerald-600' : 'bg-sky-600'}`}>
              {isOwnerPortal ? <ShieldCheck className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xs sm:text-sm font-extrabold">
                {isOwnerPortal ? 'Jai Kisan Traders — Admin Console' : 'Jai Kisan Traders — Office Desk'} · Staff Detail Profile
              </h1>
              <p className={`truncate text-[11px] ${isOwnerPortal ? 'text-slate-400' : 'text-slate-500'}`}>
                Signed in: {user?.name} ({user?.role?.toUpperCase()})
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(backPath, { state: { tab: 'staff-details' } })}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                isOwnerPortal
                  ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Staff List
            </button>
            <ThemeToggle darkHeader={isOwnerPortal} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-3 py-4 sm:px-4 sm:py-6 lg:px-6 space-y-5">
        {!canAccess ? (
          <Card className="p-10 text-center text-sm font-semibold text-rose-600">Access Denied — Only Admin &amp; Manager can view Staff Details.</Card>
        ) : loading ? (
          <div className="py-20 text-center text-sm font-semibold text-slate-500">Loading staff details from MongoDB...</div>
        ) : !staff ? (
          <div className="py-20 text-center text-sm font-semibold text-rose-600">Staff profile not found.</div>
        ) : (
          <>
            {/* Staff Profile Hero Card */}
            <Card className="overflow-hidden border-slate-300">
              <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 px-6 py-5 text-white">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <UserCheck className="h-5 w-5 text-emerald-400" />
                      {staff.empCode && (
                        <span className="rounded bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300 border border-emerald-500/30">
                          {staff.empCode}
                        </span>
                      )}
                      <Badge tone="blue">{staff.role}</Badge>
                      <Badge tone="dark">{staff.branch}</Badge>
                      <Badge tone="green">Collection: {staff.collectionRate}%</Badge>
                    </div>
                    <h2 className="mt-2 text-2xl font-extrabold">{staff.name}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5 text-emerald-400" /> {staff.phone || 'Phone N/A'}</span>
                      {staff.email && <span>Email: {staff.email}</span>}
                      <span>Joined: {staff.joiningDate || '—'}</span>
                      <span>Exchange Deals: {staff.exchangeDealsCount}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openEditModal}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit Salary / Info
                    </button>
                    <button
                      type="button"
                      onClick={() => openPayoutModal('Commission')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      <Wallet className="h-3.5 w-3.5" /> Add Commission
                    </button>
                    <button
                      type="button"
                      onClick={() => openPayoutModal('Salary')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      <Banknote className="h-3.5 w-3.5" /> Pay Salary
                    </button>
                  </div>
                </div>

                {/* Owner Financial Metrics */}
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5 tabular-nums">
                  <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
                    <div className="text-[11px] text-slate-400">Tractors Sold</div>
                    <div className="mt-0.5 text-xl font-extrabold text-white">{staff.tractorsSold}</div>
                    <div className="text-[10px] text-slate-400">Net Sales: {formatINR(staff.totalSalesValue)}</div>
                  </div>
                  <div className="rounded-xl bg-emerald-950/60 p-3 border border-emerald-700/50">
                    <div className="text-[11px] text-emerald-300">Approved Paid Collected</div>
                    <div className="mt-0.5 text-xl font-extrabold text-emerald-300">{formatINR(staff.totalCollected)}</div>
                  </div>
                  <div className={`rounded-xl p-3 border ${staff.totalCustomerDue > 0 ? 'bg-rose-950/60 border-rose-700/50' : 'bg-slate-800/80 border-slate-700'}`}>
                    <div className={`text-[11px] ${staff.totalCustomerDue > 0 ? 'text-rose-300' : 'text-slate-400'}`}>Total Customer Balance Due</div>
                    <div className={`mt-0.5 text-xl font-extrabold ${staff.totalCustomerDue > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                      {formatINR(staff.totalCustomerDue)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-amber-950/50 p-3 border border-amber-700/40">
                    <div className="text-[11px] text-amber-300">Brokers Registered ({staff.registeredBrokers.length})</div>
                    <div className="mt-0.5 text-xl font-extrabold text-amber-200">{formatINR(staff.totalBrokerPaid)}</div>
                    <div className="text-[10px] text-amber-300">Claimed: {formatINR(staff.totalBrokerClaimed)}</div>
                  </div>
                  <div className="rounded-xl bg-slate-800/80 p-3 border border-slate-700">
                    <div className="text-[11px] text-slate-400">Salary / Total Payouts</div>
                    <div className="mt-0.5 text-lg font-extrabold text-sky-300">{formatINR(staff.baseSalary)} / mo</div>
                    <div className="text-[10px] text-slate-400">Paid Out: {formatINR(staff.totalPayoutsDisbursed)}</div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Yearly & Monthly Salesman Target Tracker (Auto-Updated from Tractor Sales) */}
            {targetMetrics && (
              <Card className="p-5 border-emerald-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Yearly &amp; Monthly Tractor Target Progress ({targetMetrics.year})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Manager target entry karein — naye tractor sale hone par target progress automatically update hoti hai.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                      <span>Month:</span>
                      <input
                        type="month"
                        value={targetMonth}
                        onChange={(e) => setTargetMonth(e.target.value)}
                        className="bg-transparent text-xs font-bold outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={openEditModal}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Set Yearly / Monthly Target
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 tabular-nums">
                  <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase text-sky-900">Monthly Target ({targetMonth})</span>
                      <Badge tone={targetMetrics.monthlyPct >= 100 ? 'green' : 'blue'}>{targetMetrics.monthlyPct}% Achieved</Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Tractors Sold</div>
                        <div className="text-base font-extrabold text-slate-900">
                          {targetMetrics.monthlySoldCount} / {staff.monthlyTargetTractors || 'Not Set'} Tractors
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Target Sales Value</div>
                        <div className="text-base font-extrabold text-sky-800">
                          {formatINR(targetMetrics.monthlySoldValue)} / {formatINR(staff.monthlyTargetAmount || 0)}
                        </div>
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-sky-100">
                      <div
                        className={`h-full rounded-full transition-all ${targetMetrics.monthlyPct >= 100 ? 'bg-emerald-600' : 'bg-sky-600'}`}
                        style={{ width: `${targetMetrics.monthlyPct}%` }}
                      />
                    </div>
                    {staff.monthlyTargetAmount > 0 && (
                      <div className="text-[11px] font-semibold text-slate-600">
                        Remaining Monthly Target Value: <strong className="text-slate-900">{formatINR(Math.max(0, staff.monthlyTargetAmount - targetMetrics.monthlySoldValue))}</strong>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase text-amber-900">Yearly Target ({targetMetrics.year})</span>
                      <Badge tone={targetMetrics.yearlyPct >= 100 ? 'green' : 'amber'}>{targetMetrics.yearlyPct}% Achieved</Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Tractors Sold (YTD)</div>
                        <div className="text-base font-extrabold text-slate-900">
                          {targetMetrics.yearlySoldCount} / {staff.yearlyTargetTractors || 'Not Set'} Tractors
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Yearly Target Value</div>
                        <div className="text-base font-extrabold text-amber-900">
                          {formatINR(targetMetrics.yearlySoldValue)} / {formatINR(staff.yearlyTargetAmount || 0)}
                        </div>
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
                      <div
                        className={`h-full rounded-full transition-all ${targetMetrics.yearlyPct >= 100 ? 'bg-emerald-600' : 'bg-amber-500'}`}
                        style={{ width: `${targetMetrics.yearlyPct}%` }}
                      />
                    </div>
                    {staff.yearlyTargetAmount > 0 && (
                      <div className="text-[11px] font-semibold text-slate-600">
                        Remaining Yearly Target Value: <strong className="text-slate-900">{formatINR(Math.max(0, staff.yearlyTargetAmount - targetMetrics.yearlySoldValue))}</strong>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12 tabular-nums">
                  {targetMetrics.months.map((m) => {
                    const isSel = m.ym === targetMonth;
                    const hit = staff.monthlyTargetTractors > 0 && m.count >= staff.monthlyTargetTractors;
                    return (
                      <button
                        key={m.ym}
                        type="button"
                        onClick={() => setTargetMonth(m.ym)}
                        className={`rounded-xl border p-2 text-left transition ${
                          isSel
                            ? 'border-sky-600 bg-sky-50 ring-1 ring-sky-500'
                            : hit
                            ? 'border-emerald-300 bg-emerald-50/50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                          <span>{m.label}</span>
                          {hit && <span className="text-emerald-700">✓</span>}
                        </div>
                        <div className="mt-0.5 text-xs font-extrabold text-slate-900">{m.count} Tr</div>
                        <div className="text-[10px] font-semibold text-slate-500 truncate">{formatINR(m.value)}</div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Section Switcher Buttons: Tractors Sold | Salary & Commission | Broker Detail */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
              <button
                type="button"
                onClick={() => setSubTab('tractors')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                  subTab === 'tractors' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Tractor className="h-3.5 w-3.5" /> Tractors Sold &amp; Customer Due ({staff.dealRows.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('salary')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                  subTab === 'salary' ? 'bg-emerald-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" /> Salary, Commission &amp; Brokerage ({staff.payouts.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('brokers')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                  subTab === 'brokers' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Users className="h-3.5 w-3.5" /> Broker Detail ({staff.registeredBrokers.length})
              </button>
            </div>

            {/* TAB 1: TRACTORS SOLD & DUE/PAID FILTER (Due sorted Max Due First) */}
            {subTab === 'tractors' && (
              <div className="space-y-4">
                <Card className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-1 text-xs font-bold text-slate-500">
                      <Filter className="h-3.5 w-3.5" /> Filter:
                    </span>
                    {[
                      { id: 'ALL', label: `All Deals (${staff.dealRows.length})` },
                      { id: 'DUE', label: 'Due (Max Amount First ↓)' },
                      { id: 'PAID', label: 'Paid Only' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setDealFilter(f.id)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                          dealFilter === f.id
                            ? f.id === 'DUE'
                              ? 'bg-rose-600 text-white shadow-xs'
                              : f.id === 'PAID'
                              ? 'bg-emerald-700 text-white shadow-xs'
                              : 'bg-slate-900 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px] sm:max-w-xs">
                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      value={dealSearch}
                      onChange={(e) => setDealSearch(e.target.value)}
                      placeholder="Search customer, tractor, chassis..."
                      className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-emerald-600"
                    />
                  </div>
                </Card>

                {dealsPage.paginatedItems.length === 0 ? (
                  <Card className="p-10 text-center text-xs text-slate-500">
                    Is filter ke liye koi tractor deal nahi mili.
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {dealsPage.paginatedItems.map((d) => (
                      <Card key={d.id} className="overflow-hidden border-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-extrabold text-slate-900">{d.id}</span>
                              <Badge tone="slate">{d.branch}</Badge>
                              <span className="text-sm font-extrabold text-slate-900">{d.model}</span>
                              {d.vehicleNo && <Badge tone="blue">{d.vehicleNo}</Badge>}
                              {d.exchangeTractor && <Badge tone="amber">Exchange (−{formatINR(d.exVal)})</Badge>}
                              <Badge tone={d.due > 0 ? 'red' : 'green'}>
                                {d.due > 0 ? `Due: ${formatINR(d.due)}` : 'Fully Paid'}
                              </Badge>
                            </div>
                            <div className="mt-1 text-xs text-slate-500">
                              Customer: <strong className="text-slate-900">{d.customer}</strong> ({d.phone || '—'}
                              {d.customerVillage ? ` · ${d.customerVillage}` : ''}) · Deal Date: {d.date}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => navigate(isOwnerPortal ? `/owner/sales/${d.id}` : `/office/sales/${d.id}`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
                          >
                            Open Full Customer File <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4 text-xs tabular-nums">
                          <div className="rounded-lg border border-slate-200 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-400">Chassis &amp; Engine No.</div>
                            <div className="mt-1 font-mono font-bold text-slate-800">{d.chassisNo || '—'}</div>
                            <div className="font-mono text-[11px] text-slate-500">Eng: {d.engineNo || '—'}</div>
                          </div>
                          <div className="rounded-lg border border-slate-200 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-400">Price, Paid &amp; Due</div>
                            <div className="mt-1 font-bold text-slate-900">Net: {formatINR(d.net)}</div>
                            <div className="text-[11px]">
                              <span className="text-emerald-700 font-semibold">Paid: {formatINR(d.paid)}</span>
                              {' · '}
                              <span className={d.due > 0 ? 'text-rose-700 font-extrabold' : 'text-emerald-700 font-bold'}>
                                Due: {formatINR(d.due)}
                              </span>
                            </div>
                            {d.pendingApproval > 0 && (
                              <div className="text-[10px] font-semibold text-amber-700">Pending Appr: {formatINR(d.pendingApproval)}</div>
                            )}
                          </div>
                          <div className="rounded-lg border border-slate-200 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-400">Financer &amp; Insurance</div>
                            <div className="mt-1 font-semibold text-slate-800">{d.financer || 'Cash'} · Loan {formatINR(d.loanAmount || 0)}</div>
                            <div className="text-[11px] text-slate-500">{d.insurer || '—'} ({d.insuranceCode || '—'})</div>
                          </div>
                          <div className="rounded-lg border border-slate-200 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-400">Staff Comm &amp; Broker</div>
                            <div className="mt-1 font-bold text-amber-800">
                              Comm: {formatINR(d.salesman?.commissionAmount || 0)} ({d.salesman?.commissionStatus || 'Pending'})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Broker: {d.brokerDetails?.name || (d.brokerClaimAmount > 0 ? d.brokerId : 'Direct Sale')}
                            </div>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}

                <Card className="overflow-hidden">
                  <PaginationBar
                    page={dealsPage.page}
                    totalPages={dealsPage.totalPages}
                    totalItems={dealsPage.totalItems}
                    pageSize={50}
                    onPageChange={dealsPage.setPage}
                  />
                </Card>
              </div>
            )}

            {/* TAB 2: REGISTERED BROKERS UNDER THIS STAFF & PAYOUTS GIVEN */}
            {subTab === 'brokers' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 tabular-nums">
                  <Card className="p-4 border-amber-200 bg-amber-50/40">
                    <div className="text-[11px] font-bold uppercase text-amber-800">Registered Brokers (Under {staff.name})</div>
                    <div className="mt-1 text-2xl font-extrabold text-amber-900">{staff.registeredBrokers.length}</div>
                    <div className="text-[11px] text-amber-700">Unique brokers linked to deals</div>
                  </Card>
                  <Card className="p-4 border-sky-200 bg-sky-50/40">
                    <div className="text-[11px] font-bold uppercase text-sky-800">Total Broker Amount Claimed</div>
                    <div className="mt-1 text-2xl font-extrabold text-sky-900">{formatINR(staff.totalBrokerClaimed)}</div>
                    <div className="text-[11px] text-sky-700">Across all broker deals</div>
                  </Card>
                  <Card className="p-4 border-emerald-200 bg-emerald-50/40">
                    <div className="text-[11px] font-bold uppercase text-emerald-800">Total Paisa Diya Gya (Paid / Approved)</div>
                    <div className="mt-1 text-2xl font-extrabold text-emerald-800">{formatINR(staff.totalBrokerPaid)}</div>
                    <div className="text-[11px] text-emerald-700">Approved &amp; paid to brokers</div>
                  </Card>
                </div>

                <Card className="overflow-hidden">
                  <div className="border-b border-slate-200 px-5 py-3.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      Broker Detail &amp; Sold Tractors by Each Broker ({staff.registeredBrokers.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {staff.name} ne aaj tak jitne bhi broker ke naam enter kiye hain — har broker ka complete detail aur usne kaun si gaadi sale karwayi hai.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-200 tabular-nums">
                    {brokersPage.paginatedItems.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-500">
                        Is staff ke deals me abhi koi broker registered nahi hai (saari direct sales hain).
                      </div>
                    ) : (
                      brokersPage.paginatedItems.map((b) => (
                        <div key={b.id} className="p-5 space-y-3 hover:bg-slate-50/50">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-slate-900">{b.name}</span>
                                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">{b.id}</span>
                                <Badge tone={b.kycApproved ? 'green' : 'amber'}>
                                  {b.kycApproved ? 'KYC Verified' : 'Unverified KYC'}
                                </Badge>
                                <Badge tone="blue">{b.dealsCount} Tractors Sold</Badge>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                                <span>Phone: <strong>{b.phone || '—'}</strong></span>
                                <span>Place: <strong>{b.place || '—'}</strong></span>
                                <span className="font-mono text-[11px]">PAN: {b.pan || 'MISSING'} · A/C: {b.bankLast4 || '—'}</span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 text-right text-xs">
                              <div>
                                <div className="text-[10px] font-bold uppercase text-slate-400">Claimed</div>
                                <div className="font-extrabold text-slate-900">{formatINR(b.totalClaimed)}</div>
                              </div>
                              <div>
                                <div className="text-[10px] font-bold uppercase text-emerald-700">Paid</div>
                                <div className="font-extrabold text-emerald-700">{formatINR(b.totalPaid)}</div>
                              </div>
                              <div>
                                <div className="text-[10px] font-bold uppercase text-amber-700">Pending</div>
                                <div className="font-extrabold text-amber-700">{formatINR(b.totalPending)}</div>
                              </div>
                            </div>
                          </div>

                          {/* Vehicles / Tractors Sold by this Broker */}
                          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                            <div className="border-b border-slate-100 bg-slate-50 px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                              Vehicles Sold via {b.name} ({b.deals.length})
                            </div>
                            <div className="divide-y divide-slate-100">
                              {b.deals.map((bd) => (
                                <div key={bd.saleId} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-mono font-bold text-slate-900">{bd.saleId}</span>
                                      <span className="font-bold text-emerald-900">{bd.model}</span>
                                      {bd.vehicleNo && <Badge tone="blue">{bd.vehicleNo}</Badge>}
                                      <Badge tone="slate">{bd.branch}</Badge>
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-slate-500">
                                      Customer: <strong className="text-slate-800">{bd.customer}</strong> · Date: {bd.date} · Sale Price: <strong>{formatINR(bd.salePrice)}</strong>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2.5">
                                    <span className="font-bold text-amber-800">{formatINR(bd.amount)}</span>
                                    <Badge tone={bd.status === 'Approved' || bd.status === 'Paid' ? 'green' : bd.status === 'Blocked' ? 'red' : 'amber'}>
                                      {bd.status}
                                    </Badge>
                                    {!bd.isExpenseOnly && (
                                      <button
                                        type="button"
                                        onClick={() => navigate(isOwnerPortal ? `/owner/sales/${bd.saleId}` : `/office/sales/${bd.saleId}`)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                                      >
                                        Open File <ArrowUpRight className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <PaginationBar
                    page={brokersPage.page}
                    totalPages={brokersPage.totalPages}
                    totalItems={brokersPage.totalItems}
                    pageSize={50}
                    onPageChange={brokersPage.setPage}
                  />
                </Card>
              </div>
            )}

            {/* TAB 3: SALARY, COMMISSION & BROKERAGE LEDGER */}
            {subTab === 'salary' && (
              <div className="space-y-4">
                <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                    <span>Base Salary: <strong className="text-slate-900">{formatINR(staff.baseSalary)}</strong></span>
                    <span>Salary Paid: <strong className="text-emerald-700">{formatINR(staff.salaryPaid)}</strong></span>
                    <span>Commission/Bonus Paid: <strong className="text-amber-800">{formatINR(staff.commissionPayouts)}</strong></span>
                    <span>Brokerage Paid: <strong className="text-violet-800">{formatINR(staff.brokeragePaid || 0)}</strong></span>
                    {staff.commissionRateNote && (
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <Award className="h-3.5 w-3.5 text-amber-600" /> {staff.commissionRateNote}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openPayoutModal('Salary')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Salary / Commission / Brokerage
                  </button>
                </Card>

                <Card className="overflow-hidden">
                  <div className="divide-y divide-slate-100 tabular-nums">
                    {payoutsPage.paginatedItems.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        Abhi koi salary, commission ya brokerage payout record nahi hai.
                      </div>
                    ) : (
                      payoutsPage.paginatedItems.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone={p.type === 'Salary' ? 'green' : p.type === 'Commission' ? 'amber' : p.type === 'Brokerage' ? 'violet' : p.type === 'Advance' ? 'red' : 'blue'}>
                                {p.type}
                              </Badge>
                              <span className="font-mono font-bold text-slate-800">{p.date}</span>
                              <span className="text-slate-500">· {p.mode}</span>
                              {p.expenseId && <Badge tone="blue">From Accountant Expense ({p.expenseId})</Badge>}
                              {p.recordedBy && <span className="text-slate-400">· by {p.recordedBy}</span>}
                            </div>
                            {p.note && <div className="mt-1 text-slate-600">{p.note}</div>}
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-extrabold text-slate-900">{formatINR(p.amount)}</span>
                            {canAccess && (
                              <button
                                type="button"
                                onClick={() => handleDeletePayout(p.id)}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                                title="Delete Payout"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <PaginationBar
                    page={payoutsPage.page}
                    totalPages={payoutsPage.totalPages}
                    totalItems={payoutsPage.totalItems}
                    pageSize={50}
                    onPageChange={payoutsPage.setPage}
                  />
                </Card>

                {staff.notes && (
                  <Card className="p-4 text-xs text-slate-700">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900"><Briefcase className="h-3.5 w-3.5" /> Remarks:</span> {staff.notes}
                  </Card>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Edit Staff Profile & Salary Modal */}
      <Modal open={editModal} onClose={() => setEditModal(false)} title="Edit Staff Detail & Monthly Salary">
        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">
            Staff Full Name *
            <input required value={profileForm.name || ''} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Emp Code
            <input value={profileForm.empCode || ''} onChange={(e) => setProfileForm({ ...profileForm, empCode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Role / Designation
            <input value={profileForm.role || ''} onChange={(e) => setProfileForm({ ...profileForm, role: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Branch
            <select value={profileForm.branch || 'HQ'} onChange={(e) => setProfileForm({ ...profileForm, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
              <option value="ALL">All 3 Offices</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Mobile Number
            <input value={profileForm.phone || ''} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Monthly Base Salary (₹)
            <input type="number" min="0" value={profileForm.baseSalary || 0} onChange={(e) => setProfileForm({ ...profileForm, baseSalary: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Joining Date
            <input type="date" value={profileForm.joiningDate || ''} onChange={(e) => setProfileForm({ ...profileForm, joiningDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Commission Rule
            <input value={profileForm.commissionRateNote || ''} onChange={(e) => setProfileForm({ ...profileForm, commissionRateNote: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 text-xs font-extrabold text-emerald-900">
              Yearly &amp; Monthly Tractor Targets (Manager Entry — Auto-Updates on Sale)
            </div>
            <label className="text-xs font-semibold text-slate-700">
              Monthly Tractor Target (Units)
              <input type="number" min="0" value={profileForm.monthlyTargetTractors || 0} onChange={(e) => setProfileForm({ ...profileForm, monthlyTargetTractors: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Monthly Target Value (₹)
              <input type="number" min="0" value={profileForm.monthlyTargetAmount || 0} onChange={(e) => setProfileForm({ ...profileForm, monthlyTargetAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Yearly Tractor Target (Units)
              <input type="number" min="0" value={profileForm.yearlyTargetTractors || 0} onChange={(e) => setProfileForm({ ...profileForm, yearlyTargetTractors: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Yearly Target Value (₹)
              <input type="number" min="0" value={profileForm.yearlyTargetAmount || 0} onChange={(e) => setProfileForm({ ...profileForm, yearlyTargetAmount: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
              Target Year
              <input value={profileForm.targetYear || ''} onChange={(e) => setProfileForm({ ...profileForm, targetYear: e.target.value })} placeholder="2026" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            </label>
          </div>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Remarks
            <input value={profileForm.notes || ''} onChange={(e) => setProfileForm({ ...profileForm, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">Save Profile</button>
          </div>
        </form>
      </Modal>

      {/* Add Salary / Commission Payout Modal */}
      <Modal open={payoutModal} onClose={() => setPayoutModal(false)} title={`Record Payout — ${staff?.name || ''}`}>
        <form onSubmit={handleSavePayout} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            Date *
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
            Note / Reference
            <input value={payoutForm.note} onChange={(e) => setPayoutForm({ ...payoutForm, note: e.target.value })} placeholder="e.g. December Salary / Commission" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayoutModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">Record Payout</button>
          </div>
        </form>
      </Modal>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div className={`rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${toast.tone === 'error' ? 'border-rose-300 bg-rose-700 text-white' : 'border-emerald-300 bg-emerald-800 text-white'}`}>
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}
