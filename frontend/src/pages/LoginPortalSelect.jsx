import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';

export function LoginPortalSelect() {
  return (
    <div className="relative min-h-screen bg-slate-950 text-white flex flex-col">
      {/* John Deere Sunset Field Background Photo */}
      <div className="fixed inset-0 z-0">
        <img
          src="/images/login-bg.jpg"
          alt="John Deere tractor in field"
          className="h-full w-full object-cover object-center opacity-35 md:opacity-100"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/45 to-slate-950/80 md:from-slate-950/45 md:via-slate-950/20 md:to-slate-950/55" />
      </div>

      {/* Top strip */}
      <header className="relative z-10 border-b border-white/10 bg-slate-950/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 py-3 sm:py-4">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 sm:gap-3 group">
            <img src="/images/logo.png" alt="Jai Kisan Traders Logo" className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl border border-yellow-400/40 bg-white p-0.5 object-contain shadow-lg group-hover:scale-105 transition" />
            <div className="min-w-0">
              <h1 className="truncate text-base sm:text-lg font-extrabold tracking-tight">Jai Kisan <span className="text-yellow-400">Traders</span></h1>
              <p className="truncate text-[10px] sm:text-[11px] text-slate-300">← Back to Showroom Homepage</p>
            </div>
          </Link>
          <ThemeToggle darkHeader />
        </div>
      </header>

      {/* Main Split Portal Selector */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 sm:px-6 py-6 sm:py-12">
        {/* Mobile Framed Full Tractor Preview Banner */}
        <div className="relative mb-5 overflow-hidden rounded-2xl border border-emerald-400/35 bg-slate-900 shadow-xl md:hidden">
          <img
            src="/images/login-bg.jpg"
            alt="John Deere Tractor at Jai Kisan Traders"
            className="h-44 w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/15 to-transparent" />
          <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-yellow-300">Jai Kisan Traders</div>
              <div className="text-xs font-extrabold text-white">Authorized John Deere Portal</div>
            </div>
            <span className="rounded-full bg-emerald-500/25 border border-emerald-400/40 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
              Select Login
            </span>
          </div>
        </div>

        <div className="mb-5 sm:mb-8 max-w-2xl">
          <Link to="/" className="mb-3 sm:mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back to Jai Kisan Traders Homepage
          </Link>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl">
            Sign In to Jai Kisan Traders
          </h2>
          <p className="mt-2 text-sm text-slate-200 leading-relaxed">
            Apna showroom portal select karein.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Admin Portal Card */}
          <Link
            to="/owner/login"
            className="group relative flex flex-col justify-between rounded-2xl border border-emerald-400/40 bg-slate-900/75 p-5 sm:p-7 backdrop-blur-xl transition hover:border-emerald-400 hover:bg-slate-900/90 hover:shadow-2xl hover:shadow-emerald-950/60"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-400/30">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="mt-5 flex items-center gap-2">
                <h3 className="text-xl font-extrabold text-white">Admin Portal</h3>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                  Executive
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Complete overview of Jai Kisan Traders — manage all three branches, sales performance, staff coordination &amp; showroom growth from one trusted place.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-emerald-400 group-hover:translate-x-1 transition">
              Enter Admin Login <ArrowRight className="h-4 w-4" />
            </div>
          </Link>

          {/* Office Staff Portal Card */}
          <Link
            to="/office/login"
            className="group relative flex flex-col justify-between rounded-2xl border border-sky-400/40 bg-slate-900/75 p-5 sm:p-7 backdrop-blur-xl transition hover:border-sky-400 hover:bg-slate-900/90 hover:shadow-2xl hover:shadow-sky-950/40"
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
                Your everyday workspace for farmer deals, smooth branch billing, spare parts inventory &amp; quick customer care across every branch.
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
