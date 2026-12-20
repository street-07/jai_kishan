import React, { useEffect, useState } from 'react';
import { Lock, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { PaginationBar, usePagination } from './Pagination';

export function AuditView({ t, role = 'owner', auditLog, branchFilter, onDeleteAudit }) {
  const isOwner = role === 'owner';
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const visible = auditLog.filter((l) => {
    if (branchFilter !== 'ALL' && l.branch !== branchFilter) return false;
    if (severityFilter !== 'ALL' && String(l.severity || '').toLowerCase() !== severityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      if (!`${l.module} ${l.role} ${l.action} ${l.branch}`.toLowerCase().includes(q)) return false;
    }
    const d = String(l.ts || '').slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  });
  const auditPage = usePagination(visible, 10);

  useEffect(() => {
    auditPage.setPage(1);
  }, [branchFilter, severityFilter, searchQuery, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.audit}
        subtitle={t.noDeleteNote}
        action={
          <Badge tone="dark">
            <Lock className="h-3.5 w-3.5" /> Audit &amp; Edit Trail
          </Badge>
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'critical', label: 'Critical' },
              { id: 'warning', label: 'Warning' },
              { id: 'info', label: 'Info' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSeverityFilter(s.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  severityFilter === s.id
                    ? s.id === 'critical'
                      ? 'bg-rose-600 text-white'
                      : s.id === 'warning'
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px]">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search module or action..."
              className="rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-600">Date:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            title="From Date"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            title="To Date"
          />
          {(dateFrom || dateTo || severityFilter !== 'ALL' || searchQuery) && (
            <button onClick={() => { setDateFrom(''); setDateTo(''); setSeverityFilter('ALL'); setSearchQuery(''); }} className="font-semibold text-rose-600 hover:underline">
              Clear
            </button>
          )}
          <span className="ml-1 text-xs font-semibold text-slate-500">
            Showing <strong className="text-slate-900">{visible.length}</strong>
          </span>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-xs font-medium text-slate-600 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          Har action (edit, approval, block, mismatch, shortage, surrender) automatically yahan timestamp ke saath record hota hai.
        </div>
        <div className="divide-y divide-slate-100">
          {auditPage.paginatedItems.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              No audit entries match this date range.
            </div>
          ) : (
            auditPage.paginatedItems.map((log) => (
              <div key={log.id} className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={log.severity === 'critical' ? 'red' : log.severity === 'warning' ? 'amber' : 'blue'}>
                      {log.severity.toUpperCase()}
                    </Badge>
                    <Badge tone="slate">{log.branch}</Badge>
                    <span className="text-[11px] font-bold text-slate-600">{log.module}</span>
                    <span className="text-[11px] text-slate-400">by {log.role}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-800">{log.action}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[11px] text-slate-400">{log.ts}</span>
                  {isOwner && onDeleteAudit && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete audit log entry ${log.id}?`)) onDeleteAudit(log.id);
                      }}
                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                      title="Delete Audit Log"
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
          page={auditPage.page}
          totalPages={auditPage.totalPages}
          totalItems={auditPage.totalItems}
          pageSize={10}
          onPageChange={auditPage.setPage}
        />
      </Card>
    </div>
  );
}
