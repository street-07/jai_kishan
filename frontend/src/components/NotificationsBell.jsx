import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, MapPin, Phone, Tractor } from 'lucide-react';

export function NotificationsBell({ inquiries = [], userEmail, onMarkRead, darkTheme = false }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const unreadCount = inquiries.filter((i) => !(i.readBy || []).includes(userEmail)).length;

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`relative inline-flex items-center justify-center rounded-xl border p-2 transition ${
          darkTheme
            ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
        title="Customer Demo & Contact Inquiries"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white shadow">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 sm:w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
            <div>
              <h4 className="text-xs font-extrabold text-slate-900">Office Notifications & Demo Requests</h4>
              <p className="text-[11px] text-slate-500">{unreadCount} unread from website Contact Form</p>
            </div>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              {inquiries.length} Total
            </span>
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {inquiries.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No customer demo inquiries yet.
              </div>
            ) : (
              inquiries.map((inq) => {
                const isRead = (inq.readBy || []).includes(userEmail);
                return (
                  <div
                    key={inq.id}
                    className={`px-4 py-3 text-xs transition ${isRead ? 'bg-white' : 'bg-emerald-50/60'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-slate-900">{inq.name}</span>
                        <span className="ml-2 font-mono text-[11px] font-semibold text-sky-700 inline-flex items-center gap-0.5">
                          <Phone className="h-3 w-3" /> {inq.phone}
                        </span>
                      </div>
                      {!isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkRead?.(inq.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3 w-3" /> Mark Read
                        </button>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-800">
                        <Tractor className="h-3 w-3" /> {inq.model}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-3 w-3" /> {inq.place}
                      </span>
                    </div>
                    {inq.message && (
                      <p className="mt-1 rounded-lg bg-slate-100/80 px-2.5 py-1.5 text-[11px] text-slate-700">
                        "{inq.message}"
                      </p>
                    )}
                    <div className="mt-1 text-[10px] text-slate-400">{inq.ts}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
