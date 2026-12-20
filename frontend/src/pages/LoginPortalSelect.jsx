import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Database,
  Lock,
  ShieldCheck,
} from 'lucide-react';

export function LoginPortalSelect() {
  return (
    <div className="relative min-h-screen bg-slate-950 text-white flex flex-col">
      {/* John Deere Sunset Field Background Photo — Crystal Clear */}
      <div className="fixed inset-0 z-0">
        <img
          src="/images/login-bg.jpg"
          alt="John Deere tractor in field"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/45 via-slate-950/20 to-slate-950/55" />
      </div>

      {/* Top strip */}
      <header className="relative z-10 border-b border-white/10 bg-slate-950/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3 group">
            <img src="/images/logo.png" alt="Jai Kishan Trader Logo" className="h-10 w-10 rounded-xl border border-yellow-400/40 object-cover shadow-lg group-hover:scale-105 transition" />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">Jai Kishan <span className="text-yellow-400">Trader</span></h1>
              <p className="text-[11px] text-slate-300">← Back to Showroom Homepage</p>
            </div>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur">
            <Database className="h-3.5 w-3.5" /> MongoDB Atlas Connected
          </span>
        </div>
      </header>

      {/* Main Split Portal Selector */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-12">
        <div className="mb-8 max-w-2xl">
          <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back to Jai Kishan Trader Homepage
          </Link>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-semibold text-slate-200 backdrop-blur">
              <Lock className="h-3.5 w-3.5 text-emerald-400" />
              Strict Role Separation · Dual Login Architecture
            </span>
          </div>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Sign In to Jai Kishan Trader
          </h2>
          <p className="mt-2 text-sm text-slate-200 leading-relaxed">
            Owner/Admin aur Office Staff ke login URLs, dashboards, aur MongoDB API permissions completely alag hain.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Owner / Admin Portal Card */}
          <Link
            to="/owner/login"
            className="group relative flex flex-col justify-between rounded-2xl border border-emerald-400/40 bg-slate-900/75 p-7 backdrop-blur-xl transition hover:border-emerald-400 hover:bg-slate-900/90 hover:shadow-2xl hover:shadow-emerald-950/60"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-400/30">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="mt-5 flex items-center gap-2">
                <h3 className="text-xl font-extrabold text-white">Owner / Admin Portal</h3>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                  Executive
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Sirf Showroom Owner ke liye. Full Net Profit, Purchase Costs, OEM & Financer Reconciliation, 1-Tap OTP Approvals, Fraud Alerts, Audit Log & Staff Access Management.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-emerald-400 group-hover:translate-x-1 transition">
              Enter Owner Login <ArrowRight className="h-4 w-4" />
            </div>
          </Link>

          {/* Office Staff Portal Card */}
          <Link
            to="/office/login"
            className="group relative flex flex-col justify-between rounded-2xl border border-sky-400/40 bg-slate-900/75 p-7 backdrop-blur-xl transition hover:border-sky-400 hover:bg-slate-900/90 hover:shadow-2xl hover:shadow-sky-950/40"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 border border-sky-400/30">
                <Building2 className="h-6 w-6" />
              </div>
              <div className="mt-5 flex items-center gap-2">
                <h3 className="text-xl font-extrabold text-white">Office / Branch Staff Portal</h3>
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                  Operations
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Manager, Accountant, Branch Storekeeper & Mechanic ke liye. Daily entries, branch billing, stock dispatch/verify, workshop scrap & customer demo inquiries.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-sky-400 group-hover:translate-x-1 transition">
              Enter Office Staff Login <ArrowRight className="h-4 w-4" />
            </div>
          </Link>
        </div>
      </main>
    </div>
  );
}
