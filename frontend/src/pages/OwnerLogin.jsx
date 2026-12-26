import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ChevronDown, Eye, EyeOff, KeyRound, Lock, Mail, ShieldAlert, ShieldCheck, Trash2, User } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { ThemeToggle } from '../components/ThemeToggle';
import { Modal } from '../components/Modal';
import { getSavedAccounts, markPendingSavePrompt, removeSavedCredential } from '../utils/credentialStore';

export function OwnerLogin({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [savedAccounts, setSavedAccounts] = useState(() => getSavedAccounts('owner'));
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

  // Admin Forgot Password (Email OTP via Nodemailer)
  const [forgotOpen, setForgotOpen] = useState(false);
  const [otpStep, setOtpStep] = useState(1); // 1=email, 2=verify otp, 3=new password
  const [resetEmail, setResetEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resetErr, setResetErr] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/owner/login', {
        method: 'POST',
        body: { email, password },
      });
      markPendingSavePrompt('owner', { email, password, name: data.user?.name });
      setToken('owner', data.token);
      onAuthSuccess('owner', data.user);
      navigate('/owner/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const openForgot = () => {
    setResetEmail(email || '');
    setOtpStep(1);
    setOtpCode('');
    setNewPassword('');
    setConfirmPassword('');
    setResetMsg('');
    setResetErr('');
    setPreviewUrl('');
    setForgotOpen(true);
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setResetErr('');
    setResetMsg('');
    setResetLoading(true);
    try {
      const res = await apiFetch('/api/auth/owner/forgot-password', {
        method: 'POST',
        body: { email: resetEmail },
      });
      setResetMsg(res.message || 'OTP sent to your admin email.');
      if (res.previewUrl) setPreviewUrl(res.previewUrl);
      setOtpStep(2);
    } catch (err) {
      setResetErr(err.message);
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setResetErr('');
    setResetMsg('');
    setResetLoading(true);
    try {
      const res = await apiFetch('/api/auth/owner/verify-otp', {
        method: 'POST',
        body: { email: resetEmail, otp: otpCode },
      });
      setResetMsg(res.message || 'OTP verified!');
      setOtpStep(3);
    } catch (err) {
      setResetErr(err.message);
    } finally {
      setResetLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetErr('');
    setResetMsg('');
    if (newPassword !== confirmPassword) {
      setResetErr('New password and Confirm password do not match.');
      return;
    }
    setResetLoading(true);
    try {
      const res = await apiFetch('/api/auth/owner/reset-password', {
        method: 'POST',
        body: { email: resetEmail, otp: otpCode, newPassword },
      });
      setResetMsg(res.message || 'Password updated!');
      setPassword(newPassword);
      setTimeout(() => {
        setForgotOpen(false);
      }, 1400);
    } catch (err) {
      setResetErr(err.message);
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center px-3.5 sm:px-4 py-5 sm:py-10 text-white bg-slate-950">
      {/* John Deere Tractor Background Photo */}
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
          <div className="relative mb-3.5 overflow-hidden rounded-2xl border border-emerald-400/35 bg-slate-900 shadow-xl md:hidden">
            <img
              src="/images/login-bg.jpg"
              alt="John Deere Tractor at Jai Kisan Traders"
              className="h-44 w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/15 to-transparent" />
            <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Jai Kisan Traders</div>
                <div className="text-xs font-extrabold text-white">Executive Admin Command</div>
              </div>
              <span className="rounded-full bg-emerald-500/25 border border-emerald-400/40 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                Owner Only
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-400/35 bg-slate-900/85 p-5 sm:p-7 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-900/60">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Jai Kisan Traders</span>
                <h1 className="text-xl font-extrabold tracking-tight">Admin Login</h1>
              </div>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/70 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-5 space-y-4">
              <div ref={emailPickerRef} className="relative">
                <label className="block text-xs font-semibold text-slate-200">
                  Admin Email
                  <div className="relative mt-1.5">
                    <input
                      type="email"
                      name="owner_admin_email"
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
                      placeholder="Enter Admin Email"
                      className={`w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2.5 pl-3.5 text-sm text-white outline-none focus:border-emerald-500 ${savedAccounts.length > 0 ? 'pr-9' : 'pr-3.5'
                        }`}
                    />
                    {savedAccounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowSavedPicker((v) => !v)}
                        title="Choose saved Admin ID"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-emerald-300"
                      >
                        <ChevronDown className={`h-4 w-4 transition-transform ${showSavedPicker ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>
                </label>

                {showSavedPicker && visibleAccounts.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-emerald-500/40 bg-slate-950/95 shadow-2xl backdrop-blur-md">
                    <div className="border-b border-slate-800 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      Saved Admin Logins ({visibleAccounts.length})
                    </div>
                    <div className="max-h-52 divide-y divide-slate-800/80 overflow-y-auto">
                      {visibleAccounts.map((acc) => (
                        <div
                          key={acc.email}
                          className="flex items-center justify-between gap-2 px-3 py-2 transition hover:bg-emerald-950/50"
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
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                              <User className="h-3.5 w-3.5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-white">{acc.email}</span>
                              {acc.name && (
                                <span className="block truncate text-[10px] text-slate-400">{acc.name}</span>
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSavedCredential('owner', acc.email);
                              const updated = getSavedAccounts('owner');
                              setSavedAccounts(updated);
                              if (email.trim().toLowerCase() === acc.email.toLowerCase()) {
                                setEmail('');
                                setPassword('');
                              }
                              if (updated.length === 0) setShowSavedPicker(false);
                            }}
                            title="Remove saved login"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <label className="block text-xs font-semibold text-slate-200">
                Password
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="owner_admin_secret"
                    autoComplete="new-password"
                    data-lpignore="true"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter Password"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-3.5 pr-10 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={openForgot}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 hover:underline"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Forgot Password? (Verify via Email OTP)
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {loading ? 'Signing In...' : 'Sign In to Admin Command Center'}
              </button>
            </form>

            <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
              <div className="text-center">
                Office staff ho?{' '}
                <Link to="/office/login" className="font-semibold text-sky-400 underline">
                  Go to Office Staff Portal →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Admin Forgot Password Modal (Nodemailer Email OTP -> Verify -> Reset) */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Admin Password Reset (Email OTP)"
        subtitle="Step 1: Verify your registered Admin Email with 6-digit OTP via Nodemailer."
      >
        <div className="space-y-4 text-slate-900">
          {resetErr && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {resetErr}
            </div>
          )}
          {resetMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div>{resetMsg}</div>
                {previewUrl && (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block font-bold text-sky-700 underline"
                  >
                    Open Nodemailer Test Inbox Preview →
                  </a>
                )}
              </div>
            </div>
          )}

          {otpStep === 1 && (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Registered Admin Email
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setForgotOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {resetLoading ? 'Sending OTP...' : 'Send OTP to Email'}
                </button>
              </div>
            </form>
          )}

          {otpStep === 2 && (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Enter 6-Digit Email OTP
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit OTP"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tracking-widest"
                />
              </label>
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setOtpStep(1)} className="text-xs font-semibold text-slate-500 hover:underline">
                  ← Resend OTP
                </button>
                <button
                  type="submit"
                  disabled={resetLoading || otpCode.length !== 6}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {resetLoading ? 'Verifying...' : 'Verify OTP'}
                </button>
              </div>
            </form>
          )}

          {otpStep === 3 && (
            <form onSubmit={handleResetPassword} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                New Password (min 6 chars)
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Confirm New Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setForgotOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {resetLoading ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
