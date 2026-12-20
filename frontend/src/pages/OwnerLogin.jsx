import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';

export function OwnerLogin({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('owner@tractorops.in');
  const [password, setPassword] = useState('owner123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/owner/login', {
        method: 'POST',
        body: { email, password },
      });
      setToken('owner', data.token);
      onAuthSuccess('owner', data.user);
      navigate('/owner/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center px-4 py-10 text-white bg-slate-950">
      {/* John Deere Tractor Background Photo — Crystal Clear */}
      <div className="fixed inset-0 z-0">
        <img
          src="/images/login-bg.jpg"
          alt="John Deere tractor in field"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-950/15 to-slate-950/45" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-md">
        <div className="mb-5 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5 text-sm font-extrabold text-white hover:text-yellow-300 transition">
            <img src="/images/logo.png" alt="Logo" className="h-9 w-9 rounded-xl border border-yellow-400/40 object-cover" />
            Jai Kishan Trader
          </Link>
          <Link to="/login" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> All Portals
          </Link>
        </div>

        <div className="rounded-2xl border border-emerald-400/35 bg-slate-900/80 p-7 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-900/60">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Restricted Executive Access</span>
              <h1 className="text-xl font-extrabold tracking-tight">Owner / Admin Login</h1>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-300">
            Profit, margins, OEM schemes, fraud alerts, broker approvals, aur staff access sirf verified Owner account se unlock hota hai.
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/70 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-slate-200">
              Owner Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-200">
              Password
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {loading ? 'Verifying with MongoDB...' : 'Sign In to Owner Command Center'}
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
            <div className="font-semibold text-slate-300">Demo Owner Credentials (MongoDB Atlas):</div>
            <div className="mt-1 font-mono text-emerald-300">owner@tractorops.in / owner123</div>
            <div className="mt-2 border-t border-slate-800 pt-2">
              Office staff ho?{' '}
              <Link to="/office/login" className="font-semibold text-sky-400 underline">
                Go to Office Staff Portal →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
