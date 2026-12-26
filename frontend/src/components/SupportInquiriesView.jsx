import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Forward,
  MapPin,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Phone,
  Search,
  Tractor,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { PaginationBar, usePagination } from './Pagination';

function buildWhatsAppEnquiryUrl(inq) {
  const latestFu = (inq.followUps || [])[0];
  const lines = [
    '*Jai Kisan Traders — Customer Enquiry*',
    `• *Customer:* ${inq.name}`,
    `• *Mobile:* ${inq.phone}`,
    `• *Village / Place:* ${inq.place || '—'}`,
    `• *Tractor Model:* ${inq.model || '—'}`,
  ];
  if (inq.message) lines.push(`• *Customer Message:* ${inq.message}`);
  if (inq.forwardedToSalesman) {
    lines.push(
      `• *Forwarded To:* ${inq.forwardedToSalesman}${inq.followUpDate ? ` (${inq.followUpDate})` : ''}`
    );
  }
  if (latestFu?.comment) lines.push(`• *Support Comment:* ${latestFu.comment}`);
  if (inq.ts) lines.push(`• *Received At:* ${inq.ts}`);

  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function SupportInquiriesView({
  inquiries = [],
  userEmail,
  salesmanNames = [],
  onMarkRead,
  onDelete,
  onAddFollowUp,
  onEditFollowUp,
  onDeleteFollowUp,
}) {
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | NEW_PENDING | COMMENTED | UNREAD
  const [search, setSearch] = useState('');
  const [openComposerId, setOpenComposerId] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [editingFollowUp, setEditingFollowUp] = useState(null); // { inqId, id, date, salesman, comment }

  const todayStr = new Date().toISOString().slice(0, 10);

  const getDraft = (id) =>
    drafts[id] || {
      date: todayStr,
      salesman: '',
      comment: '',
    };

  const setDraftField = (id, field, val) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...getDraft(id), [field]: val },
    }));
  };

  const handleSaveFollowUp = async (e, inqId) => {
    e.preventDefault();
    if (!onAddFollowUp) return;
    const d = getDraft(inqId);
    const ok = await onAddFollowUp(inqId, {
      date: d.date || todayStr,
      salesman: d.salesman,
      comment: d.comment,
    });
    if (ok !== false) {
      setDrafts((prev) => ({ ...prev, [inqId]: { date: todayStr, salesman: '', comment: '' } }));
      setOpenComposerId(null);
    }
  };

  const handleSaveEditFollowUp = async (e) => {
    e.preventDefault();
    if (!editingFollowUp || !onEditFollowUp) return;
    const ok = await onEditFollowUp(editingFollowUp.inqId, editingFollowUp.id, {
      date: editingFollowUp.date,
      salesman: editingFollowUp.salesman,
      comment: editingFollowUp.comment,
    });
    if (ok !== false) setEditingFollowUp(null);
  };

  const unreadCount = useMemo(
    () => inquiries.filter((i) => !(i.readBy || []).includes(userEmail)).length,
    [inquiries, userEmail]
  );
  const newPendingCount = useMemo(
    () => inquiries.filter((i) => (i.followUps || []).length === 0).length,
    [inquiries]
  );
  const commentedCount = useMemo(
    () => inquiries.filter((i) => (i.followUps || []).length > 0).length,
    [inquiries]
  );

  const searchFiltered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return inquiries.filter((inq) => {
      if (!q) return true;
      const followUpText = (inq.followUps || []).map((f) => `${f.salesman} ${f.comment} ${f.date}`).join(' ');
      return `${inq.name} ${inq.phone} ${inq.place} ${inq.model} ${inq.message} ${inq.forwardedToSalesman || ''} ${followUpText}`
        .toLowerCase()
        .includes(q);
    });
  }, [inquiries, search]);

  const newPendingList = useMemo(
    () =>
      searchFiltered.filter((inq) => {
        if ((inq.followUps || []).length > 0) return false;
        if (statusFilter === 'UNREAD') return !(inq.readBy || []).includes(userEmail);
        return true;
      }),
    [searchFiltered, statusFilter, userEmail]
  );

  const commentedList = useMemo(
    () =>
      searchFiltered.filter((inq) => {
        if ((inq.followUps || []).length === 0) return false;
        if (statusFilter === 'UNREAD') return !(inq.readBy || []).includes(userEmail);
        return true;
      }),
    [searchFiltered, statusFilter, userEmail]
  );

  const pendingPage = usePagination(newPendingList, 50);
  const commentedPage = usePagination(commentedList, 50);

  useEffect(() => {
    pendingPage.setPage(1);
    commentedPage.setPage(1);
  }, [statusFilter, search]); // eslint-disable-line react-hooks/exhaustive-deps

  const openWhatsApp = (inq) => {
    window.open(buildWhatsAppEnquiryUrl(inq), '_blank', 'noopener,noreferrer');
  };

  const renderEnquiryCard = (inq) => {
    const isRead = (inq.readBy || []).includes(userEmail);
    const followUps = inq.followUps || [];
    const hasComments = followUps.length > 0;
    const composerOpen = openComposerId === inq.id;
    const draft = getDraft(inq.id);

    return (
      <div
        key={inq.id}
        className={`rounded-2xl border p-4 space-y-3 shadow-xs transition ${
          hasComments
            ? 'border-slate-200 border-l-4 border-l-emerald-600 bg-white'
            : 'border-rose-200 border-l-4 border-l-rose-500 bg-rose-50/25'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {hasComments ? (
                <Badge tone="green">Commented ({followUps.length})</Badge>
              ) : (
                <Badge tone="red">{isRead ? 'Pending Comment' : 'NEW ENQUIRY'}</Badge>
              )}
              {inq.source === 'accountant' && (
                <Badge tone="amber">From Accountant{inq.sentBy ? `: ${inq.sentBy}` : ''}</Badge>
              )}
              {inq.forwardedToSalesman && (
                <Badge tone="blue">
                  <Forward className="h-3 w-3" /> Forwarded: {inq.forwardedToSalesman}
                  {inq.followUpDate ? ` (${inq.followUpDate})` : ''}
                </Badge>
              )}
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

          <div className="shrink-0 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openWhatsApp(inq)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-xs transition hover:bg-[#1ebe5d]"
              title="Open WhatsApp & forward enquiry details to Sales team"
            >
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </button>
            {onAddFollowUp && (
              <button
                type="button"
                onClick={() => setOpenComposerId(composerOpen ? null : inq.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  composerOpen
                    ? 'bg-slate-800 text-white'
                    : 'border border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100'
                }`}
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                {composerOpen ? 'Close' : 'Add Comment / Forward'}
              </button>
            )}
            {!isRead ? (
              <button
                type="button"
                onClick={() => onMarkRead?.(inq.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
              >
                <Check className="h-4 w-4" /> Mark as Read
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 px-1">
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

        {composerOpen && (
          <form
            onSubmit={(e) => handleSaveFollowUp(e, inq.id)}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 sm:grid-cols-12"
          >
            <label className="text-xs font-semibold text-slate-700 sm:col-span-5">
              Kya Baat Hui / Comment *
              <input
                required
                value={draft.comment}
                onChange={(e) => setDraftField(inq.id, 'comment', e.target.value)}
                placeholder="e.g. Customer se baat hui, kal showroom demo ke liye aayenge"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-600"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-3">
              Forward to Salesman
              <input
                list={salesmanNames.length > 0 ? 'support-salesman-list' : undefined}
                value={draft.salesman}
                onChange={(e) => setDraftField(inq.id, 'salesman', e.target.value)}
                placeholder="Enter Salesman Name"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-600"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
              Date *
              <input
                type="date"
                required
                value={draft.date}
                onChange={(e) => setDraftField(inq.id, 'date', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-sky-600"
              />
            </label>
            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
              >
                Save Note
              </button>
            </div>
          </form>
        )}

        {followUps.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
              Call Comments &amp; Salesman Forward History ({followUps.length})
            </div>
            <div className="divide-y divide-slate-200/70 space-y-2">
              {followUps.map((fu) => {
                const isEditingThis = editingFollowUp?.id === fu.id && editingFollowUp?.inqId === inq.id;
                return (
                  <div key={fu.id} className="pt-2 first:pt-0 text-xs">
                    {isEditingThis ? (
                      <form onSubmit={handleSaveEditFollowUp} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <input
                          required
                          value={editingFollowUp.comment}
                          onChange={(e) => setEditingFollowUp((p) => ({ ...p, comment: e.target.value }))}
                          placeholder="Comment..."
                          className="sm:col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <input
                          list={salesmanNames.length > 0 ? 'support-salesman-list' : undefined}
                          value={editingFollowUp.salesman}
                          onChange={(e) => setEditingFollowUp((p) => ({ ...p, salesman: e.target.value }))}
                          placeholder="Salesman name..."
                          className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <input
                          type="date"
                          required
                          value={editingFollowUp.date}
                          onChange={(e) => setEditingFollowUp((p) => ({ ...p, date: e.target.value }))}
                          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                        <div className="sm:col-span-2 flex gap-1">
                          <button type="submit" className="flex-1 rounded-lg bg-emerald-700 px-2 py-1 text-[11px] font-bold text-white">Save</button>
                          <button type="button" onClick={() => setEditingFollowUp(null)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px]">Cancel</button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1 rounded bg-white border border-slate-200 px-2 py-0.5 font-mono font-bold text-slate-700">
                              <Calendar className="h-3 w-3 text-sky-600" /> {fu.date || '—'}
                            </span>
                            {fu.salesman && (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-bold text-emerald-800">
                                <UserCheck className="h-3 w-3" /> Forwarded to: {fu.salesman}
                              </span>
                            )}
                            <span className="text-slate-400">by {fu.author || 'Support'} · {fu.ts}</span>
                          </div>
                          {fu.comment && (
                            <p className="font-semibold text-slate-800">{fu.comment}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {onEditFollowUp && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingFollowUp({
                                  inqId: inq.id,
                                  id: fu.id,
                                  date: fu.date || todayStr,
                                  salesman: fu.salesman || '',
                                  comment: fu.comment || '',
                                })
                              }
                              className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                              title="Edit Comment"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                          )}
                          {onDeleteFollowUp && (
                            <button
                              type="button"
                              onClick={() => onDeleteFollowUp(inq.id, fu.id)}
                              className="rounded border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100"
                              title="Delete Comment"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <datalist id="support-salesman-list">
        {salesmanNames.map((nm) => (
          <option key={nm} value={nm} />
        ))}
      </datalist>

      <SectionHeader
        title="Enquiry Notifications & Customer Support Inbox"
        subtitle="Nayi enquiries (bina comment) aur Commented / Forwarded enquiries alag-alag sections me dikhti hain — WhatsApp button se seedha Sales team ko bhejein."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={newPendingCount > 0 ? 'red' : 'green'}>
              <Clock className="h-3.5 w-3.5" /> {newPendingCount} New / Pending
            </Badge>
            <Badge tone="green">
              <CheckCircle2 className="h-3.5 w-3.5" /> {commentedCount} Commented
            </Badge>
            <Badge tone="blue">{unreadCount} Unread</Badge>
          </div>
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: `All Separated (${inquiries.length})` },
            { id: 'NEW_PENDING', label: `New / Pending (${newPendingCount})` },
            { id: 'COMMENTED', label: `Commented & Forwarded (${commentedCount})` },
            { id: 'UNREAD', label: `Unread (${unreadCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                statusFilter === tab.id
                  ? tab.id === 'NEW_PENDING' || tab.id === 'UNREAD'
                    ? 'bg-rose-600 text-white'
                    : tab.id === 'COMMENTED'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, mobile, salesman, comment or model..."
            className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-emerald-600"
          />
        </div>
      </Card>

      {/* Section 1: New / Pending Enquiries (No Comment Yet) */}
      {(statusFilter === 'ALL' || statusFilter === 'NEW_PENDING' || statusFilter === 'UNREAD') && (
        <Card className="overflow-hidden border-rose-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-100 bg-rose-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-rose-600" />
              <div>
                <h3 className="text-sm font-extrabold text-rose-950">
                  New / Pending Enquiries — No Comment Yet ({newPendingList.length})
                </h3>
                <p className="text-[11px] text-rose-700">
                  In customers par abhi tak koi call comment add nahi hua hai — call karke comment add karein ya WhatsApp se Sales ko bhejein.
                </p>
              </div>
            </div>
            <Badge tone="red">{newPendingList.length} Pending</Badge>
          </div>

          <div className="p-4 space-y-3 bg-slate-50/40">
            {pendingPage.paginatedItems.length === 0 ? (
              <div className="py-8 text-center text-xs font-semibold text-emerald-700">
                Sabhi nayi enquiries par comment / follow-up ho chuka hai!
              </div>
            ) : (
              pendingPage.paginatedItems.map(renderEnquiryCard)
            )}
          </div>

          <PaginationBar
            page={pendingPage.page}
            totalPages={pendingPage.totalPages}
            totalItems={pendingPage.totalItems}
            pageSize={50}
            onPageChange={pendingPage.setPage}
          />
        </Card>
      )}

      {/* Section 2: Commented & Salesman-Forwarded Enquiries */}
      {(statusFilter === 'ALL' || statusFilter === 'COMMENTED' || statusFilter === 'UNREAD') && (
        <Card className="overflow-hidden border-emerald-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <div>
                <h3 className="text-sm font-extrabold text-emerald-950">
                  Commented &amp; Forwarded Enquiries ({commentedList.length})
                </h3>
                <p className="text-[11px] text-emerald-800">
                  Jin customers se baat ho chuki hai aur call comment / Salesman forward record save ho chuka hai.
                </p>
              </div>
            </div>
            <Badge tone="green">{commentedList.length} Followed Up</Badge>
          </div>

          <div className="p-4 space-y-3 bg-slate-50/40">
            {commentedPage.paginatedItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Abhi kisi enquiry par comment add nahi hua hai.
              </div>
            ) : (
              commentedPage.paginatedItems.map(renderEnquiryCard)
            )}
          </div>

          <PaginationBar
            page={commentedPage.page}
            totalPages={commentedPage.totalPages}
            totalItems={commentedPage.totalItems}
            pageSize={50}
            onPageChange={commentedPage.setPage}
          />
        </Card>
      )}
    </div>
  );
}
