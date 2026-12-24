import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { ThemeToggle } from '../components/ThemeToggle';
import { Modal } from '../components/Modal';
import { clearSavedCredentials, getSavedCredentials, markPendingSavePrompt } from '../utils/credentialStore';

export function OwnerLogin({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [savedCred, setSavedCred] = useState(() => getSavedCredentials('owner'));
  const [email, setEmail] = useState(savedCred?.email || '');
  const [password, setPassword] = useState(savedCred?.password || '');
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
    <div className="relative min-h-screen flex flex-col justify-center px-4 py-10 text-white bg-slate-950">
      {/* John Deere Tractor Background Photo */}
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

          <div className="rounded-2xl border border-emerald-400/35 bg-slate-900/85 p-7 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-900/60">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Jai Kishan Traders</span>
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
              <label className="block text-xs font-semibold text-slate-200">
                Admin Email
                <input
                  type="email"
                  name="owner_admin_email"
                  autoComplete="off"
                  data-lpignore="true"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter Admin Email"
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </label>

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
              {savedCred && (
                <div className="mb-2 flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-950/50 px-2.5 py-1.5 text-[11px] text-emerald-300">
                  <span>Saved Login Loaded ({savedCred.email})</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearSavedCredentials('owner');
                      setSavedCred(null);
                      setEmail('');
                      setPassword('');
                    }}
                    className="text-rose-300 hover:underline"
                  >
                    Forget
                  </button>
                </div>
              )}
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
