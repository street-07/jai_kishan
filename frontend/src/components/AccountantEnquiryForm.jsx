import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { Badge } from './UI';

const TRACTOR_MODELS = [
  'John Deere 5050D (4WD / 2WD)',
  'John Deere 5310 GearPro',
  'John Deere 5045D PowerPro',
  'Mahindra 575 / Swaraj 744 FE',
  'John Deere 5405 GearPro 4WD',
  'John Deere 5105 4WD',
  'John Deere 5210 GearPro',
  'GreenSystem Super Seeder & Implements',
  'Spare Parts / Workshop Service',
  'Other',
];

export function AccountantEnquiryForm({ onSendEnquiry, inquiries = [] }) {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    place: '',
    model: TRACTOR_MODELS[0],
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [sentBanner, setSentBanner] = useState('');

  const sentByAccountant = inquiries.filter((i) => i.source === 'accountant').slice(0, 5);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!onSendEnquiry || submitting) return;
    setSubmitting(true);
    setSentBanner('');
    try {
      const ok = await onSendEnquiry(form);
      if (ok !== false) {
        setSentBanner(`Enquiry "${form.name} (${form.phone})" Customer Support ko bhej di gayi hai!`);
        setForm({
          name: '',
          phone: '',
          place: '',
          model: TRACTOR_MODELS[0],
          message: '',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="lg:col-span-7 rounded-2xl border border-emerald-500/30 bg-slate-900 p-6 text-white shadow-xl">
        <span className="text-xs font-bold uppercase tracking-widest text-yellow-400">
          BOOK DEMO / CUSTOMER ENQUIRY
        </span>
        <h3 className="mt-1 text-xl font-extrabold text-white">
          Send Customer Enquiry to Customer Support
        </h3>
        <p className="mt-1 text-xs text-slate-300">
          Accountant ko koi bhi walk-in ya phone customer enquiry aaye toh yahan se bhejein —{' '}
          <strong className="text-emerald-300">Customer Support</strong> (aur Admin / Manager) ko turant notification mil jayegi.
        </p>

        {sentBanner && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/70 p-3 text-xs font-semibold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{sentBanner}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-200">
            Customer Name *
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Ramesh Patel"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-200">
            Mobile Number *
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g. 98260XXXXX"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-200">
            Village / Place *
            <input
              required
              value={form.place}
              onChange={(e) => setForm({ ...form, place: e.target.value })}
              placeholder="e.g. Pipariya Kalan"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-200">
            Select Tractor Model *
            <select
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
            >
              {TRACTOR_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-200 sm:col-span-2">
            Message / Inquiry
            <textarea
              rows={3}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Demo date, loan/exchange inquiry, or spare parts requirement..."
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
            />
          </label>
          <div className="sm:col-span-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Sending to Customer Support...' : 'Send to Customer Support'}
            </button>
          </div>
        </form>
      </div>

      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Sent to Customer Support
            </h4>
            <p className="text-[11px] text-slate-500">
              Accountant se forward hui recent customer enquiries.
            </p>
          </div>
          <Badge tone="blue">{sentByAccountant.length}</Badge>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {sentByAccountant.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-400">
              Abhi tak koi enquiry Accountant se Customer Support ko nahi bheji gayi hai.
            </div>
          ) : (
            sentByAccountant.map((inq) => (
              <div key={inq.id} className="px-5 py-3.5 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {inq.name} · <span className="font-mono text-sky-700 dark:text-sky-300">{inq.phone}</span>
                  </span>
                  <Badge tone="green">Sent</Badge>
                </div>
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {inq.model} · {inq.place}
                </div>
                {inq.message && (
                  <p className="text-[11px] text-slate-500">"{inq.message}"</p>
                )}
                <div className="text-[10px] text-slate-400">{inq.ts}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
