import React from 'react';
import { X } from 'lucide-react';

export function Modal({ open, onClose, title, subtitle, children, size = 'max-w-xl' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-2 sm:p-4 backdrop-blur-[2px]">
      <div className={`w-full ${size} max-h-[92dvh] sm:max-h-[90vh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col`}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 break-words">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-3.5 py-3 sm:px-5 sm:py-4">{children}</div>
      </div>
    </div>
  );
}
