import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, ChevronDown, Eye, EyeOff, LogIn, ShieldAlert, Trash2, User } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { ThemeToggle } from '../components/ThemeToggle';
import { getSavedAccounts, markPendingSavePrompt, removeSavedCredential } from '../utils/credentialStore';

export function OfficeLogin({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [savedAccounts, setSavedAccounts] = useState(() => getSavedAccounts('office'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showSavedPicker, setShowSavedPicker] = useState(false);
  const emailPickerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (emailPickerRef.current && !emailPickerRef.current.contains(e.target)) {
        setShowSavedPicker(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setShowSavedPicker(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const query = email.trim().toLowerCase();
  const isExactSaved = savedAccounts.some((acc) => acc.email.toLowerCase() === query);
  const visibleAccounts =
    !query || isExactSaved
      ? savedAccounts
      : savedAccounts.filter(
        (acc) =>
          acc.email.toLowerCase().includes(query) ||
          (acc.name && acc.name.toLowerCase().includes(query))
      );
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
    <div className="relative min-h-screen flex flex-col justify-center px-3.5 sm:px-4 py-5 sm:py-10 bg-slate-950">
      {/* John Deere Tractor Background Photo — Crystal Clear on Desktop, Ambient on Mobile */}
      <div className="fixed inset-0 z-0">
        <img
          src="/images/login-bg.jpg"
          alt="John Deere tractor in field"
          className="h-full w-full object-cover object-center opacity-35 md:opacity-100"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/45 to-slate-950/80 md:from-slate-950/35 md:via-slate-950/15 md:to-slate-950/45" />
      </div>

      <div className="relative z-10 w-full flex justify-center md:justify-end md:pr-20 lg:pr-36 xl:pr-52 2xl:pr-64">
        <div className="w-full max-w-[400px] md:max-w-[390px]">
          <div className="mb-3.5 sm:mb-5 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-slate-900/75 px-3 py-2 backdrop-blur-md md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            <Link to="/" className="inline-flex min-w-0 items-center gap-2 text-xs sm:text-sm font-extrabold text-white hover:text-yellow-300 transition">
              <img src="/images/logo.png" alt="Logo" className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl border border-yellow-400/40 bg-white p-0.5 object-contain" />
              <span className="truncate">Jai Kisan Traders</span>
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle darkHeader />
              <Link to="/login" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-white">
                <ArrowLeft className="h-3.5 w-3.5" /> All Portals
              </Link>
            </div>
          </div>

          {/* Mobile Framed Full Tractor Preview Banner */}
          <div className="relative mb-3.5 overflow-hidden rounded-2xl border border-sky-400/35 bg-slate-900 shadow-xl md:hidden">
            <img
              src="/images/login-bg.jpg"
              alt="John Deere Tractor at Jai Kisan Traders"
              className="h-44 w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/15 to-transparent" />
            <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">Jai Kisan Traders</div>
                <div className="text-xs font-extrabold text-white">Branch Operations Desk</div>
              </div>
              <span className="rounded-full bg-sky-500/25 border border-sky-400/40 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                3 Branches
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/25 bg-white/95 p-5 sm:p-7 shadow-2xl backdrop-blur-xl">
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
              <div ref={emailPickerRef} className="relative">
                <label className="block text-xs font-semibold text-slate-700">
                  Staff Email
                  <div className="relative mt-1.5">
                    <input
                      type="email"
                      name="office_staff_email"
                      autoComplete="off"
                      data-lpignore="true"
                      required
                      value={email}
                      onFocus={() => {
                        if (savedAccounts.length > 0) setShowSavedPicker(true);
                      }}
                      onClick={() => {
                        if (savedAccounts.length > 0) setShowSavedPicker(true);
                      }}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (savedAccounts.length > 0) setShowSavedPicker(true);
                      }}
                      placeholder="Enter Staff Email"
                      className={`w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 text-sm text-slate-900 outline-none focus:border-sky-600 ${savedAccounts.length > 0 ? 'pr-9' : 'pr-3.5'
                        }`}
                    />
                    {savedAccounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowSavedPicker((v) => !v)}
                        title="Choose saved Staff ID"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-sky-700"
                      >
                        <ChevronDown className={`h-4 w-4 transition-transform ${showSavedPicker ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>
                </label>

                {showSavedPicker && visibleAccounts.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-sky-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 bg-sky-50/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-700">
                      Saved Staff Logins ({visibleAccounts.length})
                    </div>
                    <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto">
                      {visibleAccounts.map((acc) => (
                        <div
                          key={acc.email}
                          className="flex items-center justify-between gap-2 px-3 py-2 transition hover:bg-sky-50"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEmail(acc.email);
                              setPassword(acc.password);
                              setShowSavedPicker(false);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                              <User className="h-3.5 w-3.5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-slate-900">{acc.email}</span>
                              {acc.name && (
                                <span className="block truncate text-[10px] text-slate-500">{acc.name}</span>
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSavedCredential('office', acc.email);
                              const updated = getSavedAccounts('office');
                              setSavedAccounts(updated);
                              if (email.trim().toLowerCase() === acc.email.toLowerCase()) {
                                setEmail('');
                                setPassword('');
                              }
                              if (updated.length === 0) setShowSavedPicker(false);
                            }}
                            title="Remove saved login"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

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
