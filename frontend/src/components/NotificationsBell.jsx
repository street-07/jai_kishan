import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Check, MapPin, Phone, Tractor, Trash2 } from 'lucide-react';

export function NotificationsBell({
  inquiries = [],
  redFlags = [],
  userEmail,
  onMarkRead,
  onDismissAlert,
  onOpenAlertTab,
  darkTheme = false,
}) {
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

  const unreadInquiries = inquiries.filter((i) => !(i.readBy || []).includes(userEmail));
  const unreadInquiriesCount = unreadInquiries.length;
  const totalBadge = unreadInquiriesCount + redFlags.length;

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
        title="Notifications & Showroom Alerts"
      >
        <Bell className="h-4 w-4" />
        {totalBadge > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white shadow">
            {totalBadge}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 w-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
            <div>
              <h4 className="text-xs font-extrabold text-slate-900">Office Notifications &amp; Alerts</h4>
              <p className="text-[11px] text-slate-500">
                {redFlags.length > 0 ? `${redFlags.length} showroom alerts · ` : ''}
                {unreadInquiriesCount} unread demo leads
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              {totalBadge} Unread
            </span>
          </div>

          <div className="max-h-[70dvh] sm:max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {redFlags.length > 0 && (
              <div className="bg-rose-50/50">
                <div className="px-4 py-2 text-[10px] font-extrabold uppercase tracking-wider text-rose-700 border-b border-rose-100 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Specific Showroom Alerts ({redFlags.length})
                </div>
                <div className="divide-y divide-rose-100/80">
                  {redFlags.map((flag, idx) => (
                    <div
                      key={flag.key || idx}
                      className="flex items-start gap-2 px-4 py-2.5 text-xs transition hover:bg-rose-100/60"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          if (flag.tab && onOpenAlertTab) onOpenAlertTab(flag.tab);
                        }}
                        className="flex flex-1 min-w-0 items-start gap-2.5 text-left"
                      >
                        <span className={`mt-0.5 rounded-full p-1 ${flag.severity === 'critical' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'}`}>
                          <AlertTriangle className="h-3 w-3" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-rose-800">
                            <span>{flag.module}</span>
                            <span>· {flag.branch}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-semibold text-slate-800 leading-snug">{flag.text}</p>
                        </div>
                      </button>
                      {onDismissAlert && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDismissAlert(flag);
                          }}
                          className="shrink-0 rounded-lg border border-rose-200 bg-white p-1.5 text-rose-700 hover:bg-rose-100"
                          title="Delete Alert"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {unreadInquiries.length === 0 && redFlags.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No unread notifications or alerts.
              </div>
            ) : (
              unreadInquiries.map((inq) => {
                const isRead = false;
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
                    {inq.forwardedToSalesman && (
                      <div className="mt-1 text-[10px] font-bold text-emerald-700">
                        Forwarded to: {inq.forwardedToSalesman}{inq.followUpDate ? ` (${inq.followUpDate})` : ''}
                      </div>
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
