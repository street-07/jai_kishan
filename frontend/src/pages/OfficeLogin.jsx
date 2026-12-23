import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, Eye, EyeOff, LogIn, ShieldAlert } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { ThemeToggle } from '../components/ThemeToggle';
import { clearSavedCredentials, getSavedCredentials, markPendingSavePrompt } from '../utils/credentialStore';

const DEMO_ACCOUNTS = [
  { label: 'Showroom Manager', email: 'manager@tractorops.in', branch: 'All Offices' },
  { label: 'Accountant', email: 'accountant@tractorops.in', branch: 'All Offices' },
  { label: 'Branch 1 Storekeeper', email: 'store1@tractorops.in', branch: 'Branch 1' },
  { label: 'Branch 2 Storekeeper', email: 'store2@tractorops.in', branch: 'Branch 2' },
  { label: 'Parts Manager', email: 'parts@tractorops.in', branch: 'Parts & Billing' },
  { label: 'Customer Support', email: 'support@tractorops.in', branch: 'Inquiries & Installments' },
];

export function OfficeLogin({ onAuthSuccess }) {
  const navigate = useNavigate();
  const savedCred = getSavedCredentials('office');
  const [email, setEmail] = useState(savedCred?.email || 'manager@tractorops.in');
  const [password, setPassword] = useState(savedCred?.password || 'office123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/office/login', {
        method: 'POST',
        body: { email, password },
      });
      markPendingSavePrompt('office', { email, password, name: data.user?.name });
      setToken('office', data.token);
      onAuthSuccess('office', data.user);
      navigate('/office/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center px-4 py-10 bg-slate-950">
      {/* John Deere Tractor Background Photo — Crystal Clear */}
      <div className="fixed inset-0 z-0">
        <img
          src="/images/login-bg.jpg"
          alt="John Deere tractor in field"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-950/15 to-slate-950/45" />
      </div>

      <div className="relative z-10 w-full flex justify-center md:justify-end md:pr-20 lg:pr-36 xl:pr-52 2xl:pr-64">
        <div className="w-full max-w-[390px]">
          <div className="mb-5 flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2.5 text-sm font-extrabold text-white hover:text-yellow-300 transition">
              <img src="/images/logo.png" alt="Logo" className="h-9 w-9 rounded-xl border border-yellow-400/40 bg-white p-0.5 object-contain" />
              Jai Kishan Traders
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle darkHeader />
              <Link to="/login" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-white">
                <ArrowLeft className="h-3.5 w-3.5" /> All Portals
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-white/25 bg-white/95 p-7 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-600 text-white shadow-md">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-sky-700">Branch Operations Portal</span>
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Office Staff Login</h1>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-600">
              Daily sales entry, branch billing, stock dispatch/verify, expense claims & workshop scrap.
            </p>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="on" className="mt-5 space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                Staff Email
                <input
                  type="email"
                  name="username"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Password
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sky-800 disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                {loading ? 'Signing In...' : 'Sign In to Office Dashboard'}
              </button>
            </form>

            {/* Quick Demo Switchers */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              {savedCred && (
                <div className="mb-3 flex items-center justify-between rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
                  <span>Saved: {savedCred.email}</span>
                  <button type="button" onClick={() => { clearSavedCredentials('office'); setPassword(''); }} className="text-rose-600 hover:underline">
                    Forget
                  </button>
                </div>
              )}
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Quick Demo Staff Accounts (Password: <span className="font-mono text-slate-700">office123</span>)
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => { setEmail(acc.email); setPassword('office123'); setError(''); }}
                    className={`rounded-lg border px-2.5 py-2 text-left transition ${email === acc.email
                      ? 'border-sky-400 bg-sky-50 text-sky-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                  >
                    <div className="text-[11px] font-bold">{acc.label}</div>
                    <div className="text-[10px] text-slate-500">{acc.branch}</div>
                  </button>
                ))}
              </div>
              <div className="mt-3 text-center text-[11px] text-slate-500">
                Showroom Admin?{' '}
                <Link to="/owner/login" className="font-semibold text-emerald-700 underline">
                  Open Admin Portal →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
