import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, Eye, EyeOff, LogIn, ShieldAlert } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { ThemeToggle } from '../components/ThemeToggle';
import { clearSavedCredentials, getSavedCredentials, markPendingSavePrompt } from '../utils/credentialStore';

export function OfficeLogin({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [savedCred, setSavedCred] = useState(() => getSavedCredentials('office'));
  const [email, setEmail] = useState(savedCred?.email || '');
  const [password, setPassword] = useState(savedCred?.password || '');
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

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-5 space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                Staff Email
                <input
                  type="email"
                  name="office_staff_email"
                  autoComplete="off"
                  data-lpignore="true"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter Staff Email"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Password
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="office_staff_secret"
                    autoComplete="new-password"
                    data-lpignore="true"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter Password"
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

            <div className="mt-5 border-t border-slate-100 pt-4">
              {savedCred && (
                <div className="mb-3 flex items-center justify-between rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
                  <span>Saved: {savedCred.email}</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearSavedCredentials('office');
                      setSavedCred(null);
                      setEmail('');
                      setPassword('');
                    }}
                    className="text-rose-600 hover:underline"
                  >
                    Forget
                  </button>
                </div>
              )}
              <div className="text-center text-[11px] text-slate-500">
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
