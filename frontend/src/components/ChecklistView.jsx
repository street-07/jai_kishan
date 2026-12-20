import React from 'react';
import { CheckCircle2, Circle, ShieldAlert } from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';

export function ChecklistView({ t, checklist, onToggle }) {
  const doneCount = checklist.filter((c) => c.done).length;
  const pct = Math.round((doneCount / checklist.length) * 100);
  const phases = [...new Set(checklist.map((c) => c.phase))];

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.checklist}
        subtitle="Software tabhi 95% chori rokta hai jab ye 10 ground rules Day-1 se laagu hon."
        action={<Badge tone={pct === 100 ? 'green' : 'amber'}>{doneCount}/{checklist.length} Done ({pct}%)</Badge>}
      />

      <Card className="p-4">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Showroom Hardening Progress</span>
          <span>{pct}%</span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
          Week 1 rules alone stop ~50–60% of cash leakage immediately before full automation.
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-4">
        {phases.map((phase) => (
          <Card key={phase} className="overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold uppercase tracking-wide text-slate-700">
              {phase}
            </div>
            <div className="divide-y divide-slate-100">
              {checklist
                .filter((c) => c.phase === phase)
                .map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onToggle(item.id)}
                    className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50"
                  >
                    {item.done ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                    )}
                    <span className={`text-sm ${item.done ? 'line-through text-slate-400' : 'font-medium text-slate-800'}`}>
                      {item.title}
                    </span>
                  </button>
                ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
