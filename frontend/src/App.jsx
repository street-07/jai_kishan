import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { apiFetch, getToken, getTokenExpiryMs, registerLogoutHandler, setToken, warmBackend } from './api';
import { ConfirmDialogHost } from './components/ConfirmDialogHost';
import { initTheme } from './components/ThemeToggle';
import { PortalLanding } from './pages/PortalLanding';
import { LoginPortalSelect } from './pages/LoginPortalSelect';

const OwnerLogin = lazy(() => import('./pages/OwnerLogin').then((m) => ({ default: m.OwnerLogin })));
const OfficeLogin = lazy(() => import('./pages/OfficeLogin').then((m) => ({ default: m.OfficeLogin })));
const OwnerDashboard = lazy(() => import('./pages/OwnerDashboard').then((m) => ({ default: m.OwnerDashboard })));
const OfficeDashboard = lazy(() => import('./pages/OfficeDashboard').then((m) => ({ default: m.OfficeDashboard })));
const CustomerDetailPage = lazy(() => import('./pages/CustomerDetailPage').then((m) => ({ default: m.CustomerDetailPage })));
const OldTractorsPage = lazy(() => import('./pages/OldTractorsPage').then((m) => ({ default: m.OldTractorsPage })));
const PartDetailPage = lazy(() => import('./pages/PartDetailPage').then((m) => ({ default: m.PartDetailPage })));
const StaffDetailPage = lazy(() => import('./pages/StaffDetailPage').then((m) => ({ default: m.StaffDetailPage })));

function RouteLoader() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm font-semibold">
      Loading Jai Kisan Traders...
    </div>
  );
}

class PortalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center shadow-2xl space-y-4">
            <h2 className="text-lg font-extrabold text-rose-300">Page Load Interrupted</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {this.state.error?.message || 'Unable to load this portal view. Please reload the page.'}
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition"
              >
                Reload Page
              </button>
              <a
                href="/"
                onClick={() => this.setState({ error: null })}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 transition"
              >
                Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [ownerUser, setOwnerUser] = useState(null);
  const [officeUser, setOfficeUser] = useState(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    initTheme();
    warmBackend();
    registerLogoutHandler((portal) => {
      if (portal === 'owner') setOwnerUser(null);
      else setOfficeUser(null);
    });
    return () => registerLogoutHandler(null);
  }, []);

  // Auto-logout strictly after 12 hours of login (for both Admin & Office portals)
  useEffect(() => {
    const timers = [];
    const scheduleAutoLogout = (portal, activeUser) => {
      if (!activeUser) return;
      const token = getToken(portal);
      if (!token) {
        if (portal === 'owner') setOwnerUser(null);
        else setOfficeUser(null);
        return;
      }
      const remaining = Math.max(0, getTokenExpiryMs(token, portal) - Date.now());
      const timer = setTimeout(() => {
        setToken(portal, null);
        if (portal === 'owner') setOwnerUser(null);
        else setOfficeUser(null);
      }, Math.min(remaining, 2147483647));
      timers.push(timer);
    };
    scheduleAutoLogout('owner', ownerUser);
    scheduleAutoLogout('office', officeUser);

    const guard = setInterval(() => {
      if (ownerUser && !getToken('owner')) setOwnerUser(null);
      if (officeUser && !getToken('office')) setOfficeUser(null);
    }, 30000);

    return () => {
      timers.forEach(clearTimeout);
      clearInterval(guard);
    };
  }, [ownerUser, officeUser]);

  useEffect(() => {
    async function restoreSessions() {
      const checks = [];
      if (getToken('owner')) {
        checks.push(
          apiFetch('/api/auth/me', { portal: 'owner' })
            .then((r) => (r.user?.role === 'owner' ? setOwnerUser(r.user) : setToken('owner', null)))
            .catch(() => setToken('owner', null))
        );
      }
      if (getToken('office')) {
        checks.push(
          apiFetch('/api/auth/me', { portal: 'office' })
            .then((r) => (r.user?.role !== 'owner' ? setOfficeUser(r.user) : setToken('office', null)))
            .catch(() => setToken('office', null))
        );
      }
      await Promise.all(checks);
      setBooting(false);
    }
    restoreSessions();
  }, []);

  const handleAuthSuccess = (portal, user) => {
    if (portal === 'owner') setOwnerUser(user);
    else setOfficeUser(user);
  };

  const handleLogout = (portal) => {
    if (portal === 'owner') setOwnerUser(null);
    else setOfficeUser(null);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm font-semibold">
        Connecting to TractorOps MongoDB Backend...
      </div>
    );
  }

  return (
    <BrowserRouter>
      <ConfirmDialogHost />
      <PortalErrorBoundary>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
        <Route path="/" element={<PortalLanding />} />
        <Route path="/login" element={<LoginPortalSelect />} />

        {/* Separate Owner / Admin Portal Routes */}
        <Route
          path="/owner/login"
          element={ownerUser ? <Navigate to="/owner/dashboard" replace /> : <OwnerLogin onAuthSuccess={handleAuthSuccess} />}
        />
        <Route
          path="/owner/dashboard"
          element={ownerUser ? <OwnerDashboard user={ownerUser} onLogout={handleLogout} /> : <Navigate to="/owner/login" replace />}
        />
        <Route
          path="/owner/sales/:id"
          element={ownerUser ? <CustomerDetailPage portal="owner" user={ownerUser} /> : <Navigate to="/owner/login" replace />}
        />
        <Route
          path="/owner/old-tractors"
          element={ownerUser ? <OldTractorsPage portal="owner" user={ownerUser} /> : <Navigate to="/owner/login" replace />}
        />
        <Route
          path="/owner/parts/:sku"
          element={ownerUser ? <PartDetailPage portal="owner" user={ownerUser} /> : <Navigate to="/owner/login" replace />}
        />
        <Route
          path="/owner/staff/:staffId"
          element={ownerUser ? <StaffDetailPage portal="owner" user={ownerUser} /> : <Navigate to="/owner/login" replace />}
        />

        {/* Separate Office Staff Portal Routes */}
        <Route
          path="/office/login"
          element={officeUser ? <Navigate to="/office/dashboard" replace /> : <OfficeLogin onAuthSuccess={handleAuthSuccess} />}
        />
        <Route
          path="/office/dashboard"
          element={officeUser ? <OfficeDashboard user={officeUser} onLogout={handleLogout} /> : <Navigate to="/office/login" replace />}
        />
        <Route
          path="/office/sales/:id"
          element={officeUser ? <CustomerDetailPage portal="office" user={officeUser} /> : <Navigate to="/office/login" replace />}
        />
        <Route
          path="/office/old-tractors"
          element={officeUser ? <OldTractorsPage portal="office" user={officeUser} /> : <Navigate to="/office/login" replace />}
        />
        <Route
          path="/office/parts/:sku"
          element={officeUser ? <PartDetailPage portal="office" user={officeUser} /> : <Navigate to="/office/login" replace />}
        />
        <Route
          path="/office/staff/:staffId"
          element={officeUser ? <StaffDetailPage portal="office" user={officeUser} /> : <Navigate to="/office/login" replace />}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </PortalErrorBoundary>
    </BrowserRouter>
  );
}
