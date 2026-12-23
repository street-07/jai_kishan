import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Search, ShieldOff, UserCheck, UserPlus } from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';

export function StaffView({ users, onCreateUser, onToggleUser, onResetPassword }) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [revealedIds, setRevealedIds] = useState({});
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPwd, setResetPwd] = useState('');
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      if (!`${u.name} ${u.email} ${u.role} ${u.branch}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  const staffPage = usePagination(filteredUsers, 50);

  useEffect(() => {
    staffPage.setPage(1);
  }, [search, roleFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'storekeeper',
    branch: 'B2',
    phone: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await onCreateUser(form);
    if (ok) {
      setShowAdd(false);
      setForm({ name: '', email: '', password: '', role: 'storekeeper', branch: 'B2', phone: '' });
    }
  };

  const toggleReveal = (id) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (!resetTarget || resetPwd.trim().length < 6) return;
    const ok = await onResetPassword?.(resetTarget.id, resetPwd.trim());
    if (ok !== false) {
      setRevealedIds((prev) => ({ ...prev, [resetTarget.id]: true }));
      setResetTarget(null);
      setResetPwd('');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Staff Accounts & Access Control (MongoDB)"
        subtitle="Create Office Staff logins aur kisi bhi employee ke chhodne par 1-click me access block (revoke) karein."
        action={
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <UserPlus className="h-4 w-4" /> Add Office Staff Account
          </button>
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {[
            { id: 'ALL', label: 'All Staff' },
            { id: 'owner', label: 'Admin' },
            { id: 'manager', label: 'Manager' },
            { id: 'accountant', label: 'Accountant' },
            { id: 'storekeeper', label: 'Branch Office' },
            { id: 'parts_manager', label: 'Parts Manager' },
            { id: 'customer_support', label: 'Customer Support' },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoleFilter(r.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                roleFilter === r.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email or branch..."
            className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-emerald-600"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name & Login ID (Email)</th>
                <th className="px-4 py-3">Role / Portal</th>
                <th className="px-4 py-3">Branch Scope</th>
                <th className="px-4 py-3">Password</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Admin Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staffPage.paginatedItems.map((u) => {
                const isRevealed = Boolean(revealedIds[u.id]);
                const pwdText = u.visiblePassword || '';
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{u.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={u.role === 'owner' ? 'green' : 'blue'}>
                        {u.role.toUpperCase()} ({u.role === 'owner' ? 'Admin Portal' : 'Office Portal'})
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700">{u.branch}</td>
                    <td className="px-4 py-3">
                      {u.role === 'owner' ? (
                        <span className="text-[11px] font-semibold text-slate-400">Encrypted (OTP Reset)</span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                            {isRevealed ? (pwdText || 'Reset to view') : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleReveal(u.id)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                            title={isRevealed ? 'Hide Password' : 'View Password'}
                          >
                            {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.active ? (
                        <Badge tone="green"><UserCheck className="h-3 w-3" /> Active</Badge>
                      ) : (
                        <Badge tone="red"><ShieldOff className="h-3 w-3" /> Blocked</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.role === 'owner' ? (
                        <span className="text-[11px] text-slate-400">Protected</span>
                      ) : (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => { setResetTarget(u); setResetPwd(''); }}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                            title="Reset Staff Password"
                          >
                            <KeyRound className="h-3 w-3" /> Reset Password
                          </button>
                          <button
                            onClick={() => onToggleUser(u.id)}
                            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                              u.active
                                ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {u.active ? 'Revoke Access' : 'Reactivate'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={staffPage.page}
          totalPages={staffPage.totalPages}
          totalItems={staffPage.totalItems}
          pageSize={50}
          onPageChange={staffPage.setPage}
        />
      </Card>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Create New Office Staff Login">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Full Name *
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Sanjay Verma" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Email *
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="store2@tractorops.in" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Password *
            <input type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 6 chars" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="manager">Showroom Manager</option>
              <option value="accountant">Accountant</option>
              <option value="storekeeper">Branch Storekeeper</option>
              <option value="parts_manager">Parts Manager</option>
              <option value="customer_support">Customer Support</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Branch Scope
            <select value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
              <option value="ALL">All 3 Offices</option>
            </select>
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">Create Staff Account</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!resetTarget}
        onClose={() => setResetTarget(null)}
        title={`Reset Password — ${resetTarget?.name || ''}`}
        subtitle={`Login ID: ${resetTarget?.email || ''}`}
      >
        <form onSubmit={handleConfirmReset} className="space-y-4">
          <label className="block text-xs font-semibold text-slate-700">
            New Password (min 6 characters) *
            <input
              type="text"
              required
              minLength={6}
              value={resetPwd}
              onChange={(e) => setResetPwd(e.target.value)}
              placeholder="Enter new login password..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800">Update &amp; Save Password</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
