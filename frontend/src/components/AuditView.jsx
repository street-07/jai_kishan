import React from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';

export function AuditView({ t, auditLog, branchFilter }) {
  const visible = auditLog.filter((l) => branchFilter === 'ALL' || l.branch === branchFilter);

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.audit}
        subtitle={t.noDeleteNote}
        action={
          <Badge tone="dark">
            <Lock className="h-3.5 w-3.5" /> Immutable Edit Log (MCA Rule)
          </Badge>
        }
      />

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-xs font-medium text-slate-600 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          Har action (approval, block, mismatch, shortage, surrender) automatically yahan timestamp + role ke saath lock hota hai.
        </div>
        <div className="divide-y divide-slate-100">
          {visible.map((log) => (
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
              <span className="shrink-0 font-mono text-[11px] text-slate-400">{log.ts}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
