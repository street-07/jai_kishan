import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { apiFetch, getToken, setToken } from './api';
import { ConfirmDialogHost } from './components/ConfirmDialogHost';
import { initTheme } from './components/ThemeToggle';
import { PortalLanding } from './pages/PortalLanding';
import { LoginPortalSelect } from './pages/LoginPortalSelect';
import { OwnerLogin } from './pages/OwnerLogin';
import { OfficeLogin } from './pages/OfficeLogin';
import { OwnerDashboard } from './pages/OwnerDashboard';
import { OfficeDashboard } from './pages/OfficeDashboard';
import { CustomerDetailPage } from './pages/CustomerDetailPage';
import { OldTractorsPage } from './pages/OldTractorsPage';
import { PartDetailPage } from './pages/PartDetailPage';
import { StaffDetailPage } from './pages/StaffDetailPage';

export default function App() {
  const [ownerUser, setOwnerUser] = useState(null);
  const [officeUser, setOfficeUser] = useState(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    initTheme();
  }, []);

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
    </BrowserRouter>
  );
}
