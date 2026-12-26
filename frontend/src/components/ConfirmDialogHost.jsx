import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { registerConfirmHandler } from '../api';

export function ConfirmDialogHost() {
  const [pending, setPending] = useState(null); // { title, summaryLines, tone, resolve }

  useEffect(() => {
    registerConfirmHandler((details) => {
      return new Promise((resolve) => {
        setPending({ ...details, resolve });
      });
    });
    return () => registerConfirmHandler(null);
  }, []);

  if (!pending) return null;

  const handleConfirm = () => {
    const r = pending.resolve;
    setPending(null);
    r(true);
  };

  const handleCancel = () => {
    const r = pending.resolve;
    setPending(null);
    r(false);
  };

  const isDanger = pending.tone === 'danger';

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${isDanger ? 'bg-rose-600' : 'bg-emerald-600'}`}>
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white break-words">
                {pending.title || 'Confirm Changes'}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                Kya aap niche diye gaye changes save karna chahte hain?
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Cancel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-[45dvh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-3.5 space-y-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
          {pending.summaryLines?.map((line, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
              <span className="font-medium break-words">{line}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 sm:mt-5 flex shrink-0 items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCancel}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-md ${
              isDanger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> OK
          </button>
        </div>
      </div>
    </div>
  );
}
