import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  ShieldAlert,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card, RbacHiddenPill, SectionHeader } from './UI';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';
import { MONTHLY_CHART_DATA } from '../data/constants';

export function DashboardView({
  t,
  role,
  branchFilter,
  branches,
  approvals,
  redFlags,
  sales,
  expenses,
  totalCash,
  pendingFI,
  mtdProfit,
  onApprove,
  onReject,
  onDeleteApproval,
  onDismissAlert,
  onNavigate,
}) {
  const isOwner = role === 'owner';
  const pendingApprovals = approvals.filter(
    (a) => a.status === 'Pending' && (branchFilter === 'ALL' || a.branch === branchFilter)
  );
  const filteredFlags = redFlags.filter(
    (f) => branchFilter === 'ALL' || f.branch === branchFilter
  );

  const approvalsPage = usePagination(pendingApprovals, 10);
  const flagsPage = usePagination(filteredFlags, 10);

  const branchExpenseData = branches
    .filter((b) => branchFilter === 'ALL' || b.id === branchFilter)
    .map((b) => {
      const bExp = expenses.filter((e) => e.branch === b.id);
      const clean = bExp.filter((e) => e.status === 'Approved').reduce((s, e) => s + e.amount, 0);
      const flagged = bExp.filter((e) => e.status !== 'Approved').reduce((s, e) => s + e.amount, 0);
      return { name: b.short, Approved: clean, FlaggedOrPending: flagged };
    });

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t.nav.dashboard}
        subtitle="5-minute daily control panel — sirf Red Flags, Cash Balance aur Approvals dekhein."
        action={
          <Badge tone={filteredFlags.length > 0 ? 'red' : 'green'}>
            <ShieldAlert className="h-3.5 w-3.5" />
            {filteredFlags.length} Active Alerts
          </Badge>
        }
      />

      {/* Top KPI Grid — Executive Aesthetic Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4 border-l-4 border-l-emerald-500 hover:shadow-md transition">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t.kpi.cashToday}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {formatINR(totalCash)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Verified across {branchFilter === 'ALL' ? '3 offices' : branchFilter}
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500 hover:shadow-md transition">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t.kpi.pendingApprovals}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <ClipboardCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-amber-700 tabular-nums">
            {pendingApprovals.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {formatINR(pendingApprovals.reduce((s, a) => s + a.amount, 0))} held safely
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-rose-500 bg-gradient-to-br from-white to-rose-50/60 hover:shadow-md transition">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
            <span>{t.kpi.redFlags}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-rose-700 tabular-nums">
            {filteredFlags.length}
          </div>
          <p className="mt-1 text-[11px] text-rose-600/90">
            Auto-caught by anti-fraud rules
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-sky-500 hover:shadow-md transition">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t.kpi.fiPending}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {isOwner || role === 'accountant' ? formatINR(pendingFI) : <RbacHiddenPill label={t.hiddenRbac} />}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Bank credit reconciliation pending
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-600 bg-gradient-to-br from-emerald-900 to-slate-900 text-white hover:shadow-md transition">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-200">
            <span>{t.kpi.mtdProfit}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tracking-tight text-white tabular-nums">
            {isOwner ? formatINR(mtdProfit) : <RbacHiddenPill />}
          </div>
          <p className="mt-1 text-[11px] text-emerald-200/80">
            {isOwner ? `${sales.length} tractors tracked` : 'Summary'}
          </p>
        </Card>
      </div>

      {/* Main Split: Approval Queue + Fraud Alert Feed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Approval Queue */}
        <Card className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Approval Queue</h3>
              <p className="text-xs text-slate-500">
                Broker payouts aur pending showroom requests overview.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {approvalsPage.paginatedItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                <p className="mt-2 text-sm font-semibold text-slate-700">Sab clear hai! Zero pending approvals.</p>
              </div>
            ) : (
              approvalsPage.paginatedItems.map((apr) => {
                const isBrokerReq = apr.type === 'Broker Payout';
                const canDecideHere = isBrokerReq && isOwner;
                return (
                  <div key={apr.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={apr.type.includes('Broker') || apr.type.includes('Free') ? 'red' : 'amber'}>
                          {apr.type}
                        </Badge>
                        <Badge tone="slate">{apr.branch}</Badge>
                        <span className="text-xs text-slate-400">{apr.refId}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{apr.detail}</p>
                      <p className="text-xs text-slate-500">
                        Requested by <span className="font-medium text-slate-700">{apr.requestedBy}</span> · {apr.date}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
                      <span className="text-base font-extrabold text-slate-900 tabular-nums">{formatINR(apr.amount)}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canDecideHere ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => onApprove(apr.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> {t.approve}
                            </button>
                            <button
                              onClick={() => onReject(apr.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                            >
                              <XCircle className="h-3.5 w-3.5" /> {t.reject}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Badge tone="amber">Pending Accountant</Badge>
                            <button
                              type="button"
                              onClick={() => onNavigate(apr.type === 'Expense Claim' ? 'expenses' : 'bills')}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Inspect →
                            </button>
                          </div>
                        )}
                        {isOwner && (
                          <div className="ml-0.5 border-l border-slate-200 pl-1.5">
                            <button
                              onClick={() => {
                                if (window.confirm(`Delete approval queue item ${apr.id}?`)) onDeleteApproval?.(apr.id);
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Delete Approval Item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <PaginationBar
            page={approvalsPage.page}
            totalPages={approvalsPage.totalPages}
            totalItems={approvalsPage.totalItems}
            pageSize={10}
            onPageChange={approvalsPage.setPage}
          />
        </Card>

        {/* Live Fraud Feed */}
        <Card className="lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Caught Fraud Alerts (Live)</h3>
              <p className="text-xs text-slate-500">Click any alert to inspect details.</p>
            </div>
            <Badge tone="red">{filteredFlags.length}</Badge>
          </div>
          <div className="divide-y divide-slate-100 flex-1 overflow-y-auto">
            {flagsPage.paginatedItems.map((flag, idx) => (
              <div
                key={flag.key || idx}
                className="flex w-full items-start gap-2 px-5 py-3 transition hover:bg-slate-50"
              >
                <button
                  onClick={() => onNavigate(flag.tab)}
                  className="flex flex-1 min-w-0 items-start gap-3 text-left"
                >
                  <div className={`mt-0.5 rounded-full p-1.5 ${flag.severity === 'critical' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>
                    <AlertTriangle className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{flag.module}</span>
                      <Badge tone="slate">{flag.branch}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-slate-800">{flag.text}</p>
                  </div>
                </button>
                {isOwner && (
                  <div className="shrink-0 border-l border-slate-200 pl-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Delete this alert from Live Alerts?')) {
                          onDismissAlert?.(flag);
                        }
                      }}
                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                      title="Delete Alert"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <PaginationBar
            page={flagsPage.page}
            totalPages={flagsPage.totalPages}
            totalItems={flagsPage.totalItems}
            pageSize={10}
            onPageChange={flagsPage.setPage}
          />
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7 p-5">
          <h3 className="text-sm font-bold text-slate-900">Leakage vs Recovered Cash (6-Month Trend)</h3>
          <p className="mb-4 text-xs text-slate-500">
            Estimated monthly revenue loss dropping after TractorOps controls rollout (Demo Trend).
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={MONTHLY_CHART_DATA} margin={{ top: 5, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tickFormatter={(v) => `₹${v / 1000}k`} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatINR(val)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="leakage" name="Est. Leakage" fill="#e11d48" radius={[6, 6, 0, 0]} />
                <Bar dataKey="recovered" name="Saved / Recovered" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5">
          <h3 className="text-sm font-bold text-slate-900">3-Office Expense Health</h3>
          <p className="mb-4 text-xs text-slate-500">
            Approved vs Flagged / Pending cash expenses across branches.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchExpenseData} margin={{ top: 5, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tickFormatter={(v) => `₹${v / 1000}k`} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatINR(val)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Approved" stackId="a" fill="#0284c7" radius={[0, 0, 0, 0]} />
                <Bar dataKey="FlaggedOrPending" name="Flagged / Pending" stackId="a" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
