import React from 'react';

export function Badge({ children, tone = 'slate', className = '' }) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40',
    red: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40',
    amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40',
    blue: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40',
    violet: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/20 dark:text-violet-300 dark:border-violet-500/40',
    slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    dark: 'bg-slate-900 text-white border-slate-900 dark:bg-slate-800 dark:text-white dark:border-slate-600',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap ${tones[tone] || tones.slate} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({ children, className = '' }) {
  return (
    <div className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] transition-shadow dark:border-slate-700/80 dark:bg-slate-900 ${className}`}>
      {children}
    </div>
  );
}

export function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-3 sm:px-5 sm:py-4 shadow-[0_1px_4px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between dark:border-slate-700/80 dark:bg-slate-900">
      <div className="min-w-0">
        <h2 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-xl dark:text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500 sm:text-sm dark:text-slate-300">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">{action}</div>}
    </div>
  );
}

export function RbacHiddenPill() {
  return (
    <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium text-slate-400">
      —
    </span>
  );
}
