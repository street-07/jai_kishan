import React, { useState } from 'react';
import { ShieldOff, UserCheck, UserPlus } from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';

export function StaffView({ users, onCreateUser, onToggleUser }) {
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

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name & Email</th>
                <th className="px-4 py-3">Role / Portal</th>
                <th className="px-4 py-3">Branch Scope</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Owner Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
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
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
              <option value="mechanic">Workshop Mechanic</option>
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
    </div>
  );
}
