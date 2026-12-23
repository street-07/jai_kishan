import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCircle2, MapPin, MessageSquare, Phone, Search, Tractor, Trash2 } from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { PaginationBar, usePagination } from './Pagination';

export function SupportInquiriesView({ inquiries = [], userEmail, onMarkRead, onDelete }) {
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | UNREAD | READ
  const [search, setSearch] = useState('');

  const unreadCount = useMemo(
    () => inquiries.filter((i) => !(i.readBy || []).includes(userEmail)).length,
    [inquiries, userEmail]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return inquiries.filter((inq) => {
      const isRead = (inq.readBy || []).includes(userEmail);
      if (statusFilter === 'UNREAD' && isRead) return false;
      if (statusFilter === 'READ' && !isRead) return false;
      if (!q) return true;
      return `${inq.name} ${inq.phone} ${inq.place} ${inq.model} ${inq.message}`.toLowerCase().includes(q);
    });
  }, [inquiries, userEmail, statusFilter, search]);

  const page = usePagination(filtered, 50);

  useEffect(() => {
    page.setPage(1);
  }, [statusFilter, search]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Enquiry Notifications & Customer Support Inbox"
        subtitle="Website Contact / Book Demo form se aayi sabhi customer inquiries yahan turant notification me aati hain."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={unreadCount > 0 ? 'red' : 'green'}>
              <Bell className="h-3.5 w-3.5" /> {unreadCount} Unread
            </Badge>
            <Badge tone="blue">{inquiries.length} Total Enquiries</Badge>
          </div>
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: `All Enquiries (${inquiries.length})` },
            { id: 'UNREAD', label: `Unread (${unreadCount})` },
            { id: 'READ', label: `Handled / Read (${inquiries.length - unreadCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                statusFilter === tab.id
                  ? tab.id === 'UNREAD'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, mobile, place or model..."
            className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-emerald-600"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="divide-y divide-slate-100">
          {page.paginatedItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Koi customer enquiry nahi mili.
            </div>
          ) : (
            page.paginatedItems.map((inq) => {
              const isRead = (inq.readBy || []).includes(userEmail);
              return (
                <div
                  key={inq.id}
                  className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between transition ${
                    isRead ? 'bg-white' : 'bg-emerald-50/50'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={isRead ? 'green' : 'red'}>
                        {isRead ? 'Read / Followed Up' : 'NEW ENQUIRY'}
                      </Badge>
                      <span className="text-sm font-extrabold text-slate-900">{inq.name}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 font-mono text-xs font-bold text-sky-800">
                        <Phone className="h-3 w-3" /> {inq.phone}
                      </span>
                      <span className="text-[11px] text-slate-400">{inq.ts}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                        <Tractor className="h-3.5 w-3.5" /> {inq.model}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" /> {inq.place}
                      </span>
                    </div>

                    {inq.message && (
                      <div className="inline-flex items-start gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                        <span>"{inq.message}"</span>
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {!isRead ? (
                      <button
                        type="button"
                        onClick={() => onMarkRead?.(inq.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                      >
                        <Check className="h-4 w-4" /> Mark as Read
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> Done
                      </span>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(inq.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        title="Delete Enquiry"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
        <PaginationBar
          page={page.page}
          totalPages={page.totalPages}
          totalItems={page.totalItems}
          pageSize={50}
          onPageChange={page.setPage}
        />
      </Card>
    </div>
  );
}
