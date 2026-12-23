import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Save, X } from 'lucide-react';
import { dismissPendingSavePrompt, saveCredentials } from '../utils/credentialStore';

export function SaveCredentialsModal({ portal, pendingCred, onClose }) {
  const [showPwd, setShowPwd] = useState(false);

  if (!pendingCred) return null;

  const handleSave = () => {
    saveCredentials(portal, pendingCred);
    dismissPendingSavePrompt(portal);
    onClose?.(true);
  };

  const handleDismiss = () => {
    dismissPendingSavePrompt(portal);
    onClose?.(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-emerald-500/40 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Save Login ID &amp; Password?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {portal === 'owner' ? 'Admin Command Center' : 'Office Staff Portal'} · Quick auto-fill next time
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/70">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-500 dark:text-slate-400">Login ID (Email):</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">{pendingCred.email}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-500 dark:text-slate-400">Password:</span>
            <div className="inline-flex items-center gap-1.5">
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {showPwd ? pendingCred.password : '••••••••'}
              </span>
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="rounded p-0.5 text-slate-500 hover:text-slate-800 dark:text-slate-300"
                title={showPwd ? 'Hide' : 'Show'}
              >
                {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-700"
          >
            <Save className="h-3.5 w-3.5" /> Save ID &amp; Password
          </button>
        </div>
      </div>
    </div>
  );
}
