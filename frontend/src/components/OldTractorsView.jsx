import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Plus,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { Badge, Card, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';

export function OldTractorsView({
  role,
  branchFilter,
  purchases = [],
  exchangeSales = [],
  onAddPurchase,
  onUpdatePurchase,
  onDeletePurchase,
  onOpenCustomer,
  onBackToSales,
}) {
  const canEdit = role === 'owner' || role === 'manager';
  const isOwner = role === 'owner';

  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | In Stock | Under Repair | Sold
  const [sourceFilter, setSourceFilter] = useState('ALL'); // ALL | EXCHANGE | DIRECT
  const [searchText, setSearchText] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({});

  const [addForm, setAddForm] = useState({
    branch: branchFilter === 'ALL' ? 'HQ' : branchFilter,
    date: new Date().toISOString().slice(0, 10),
    sellerName: '',
    sellerPhone: '',
    sellerVillage: '',
    brand: 'Mahindra',
    model: '',
    year: '2019',
    regNo: '',
    chassisNo: '',
    engineNo: '',
    condition: 'Good',
    purchasePrice: '',
    resaleStatus: 'In Stock',
    notes: '',
  });

  // Combine Exchange Tractors from Sales + Direct Old Tractor Purchases into one unified stock list!
  const combinedList = useMemo(() => {
    const fromDirect = purchases.map((p) => ({
      uid: `DIRECT-${p.id}`,
      source: 'Direct Purchase',
      id: p.id,
      date: p.date,
      branch: p.branch,
      brand: p.brand,
      model: p.model,
      year: p.year,
      regNo: p.regNo,
      chassisNo: p.chassisNo,
      engineNo: p.engineNo,
      condition: p.condition,
      costValue: p.purchasePrice,
      resaleStatus: p.resaleStatus || 'In Stock',
      resalePrice: p.resalePrice || 0,
      fromPerson: p.sellerName,
      fromPhone: p.sellerPhone,
      fromPlace: p.sellerVillage,
      buyerName: p.buyerName,
      notes: p.notes,
      saleId: null,
    }));

    const fromExchange = exchangeSales
      .filter((s) => s.exchangeTractor)
      .map((s) => {
        const ex = s.exchangeDetails || {};
        return {
          uid: `EXC-${s.id}`,
          source: `Exchange (${s.id})`,
          id: s.id,
          date: s.date,
          branch: s.branch,
          brand: ex.oldBrand || 'Old Tractor',
          model: ex.oldModel || s.exchangeNote || 'Exchange Model',
          year: ex.oldYear || '',
          regNo: ex.oldRegNo || '',
          chassisNo: ex.oldChassisNo || '',
          engineNo: ex.oldEngineNo || '',
          condition: ex.oldCondition || 'Good',
          costValue: ex.valuationAmount || 0,
          resaleStatus: ex.resaleStatus || 'In Stock',
          resalePrice: ex.resalePrice || 0,
          fromPerson: s.customer,
          fromPhone: s.phone,
          fromPlace: s.customerVillage,
          buyerName: ex.buyerName || '',
          notes: ex.notes || s.exchangeNote || '',
          saleId: s.id,
        };
      });

    return [...fromDirect, ...fromExchange].filter((item) => {
      if (branchFilter !== 'ALL' && item.branch !== branchFilter) return false;
      if (statusFilter !== 'ALL' && item.resaleStatus !== statusFilter) return false;
      if (sourceFilter === 'EXCHANGE' && !item.saleId) return false;
      if (sourceFilter === 'DIRECT' && item.saleId) return false;
      if (searchText.trim()) {
        const q = searchText.toLowerCase().trim();
        const hay = `${item.brand} ${item.model} ${item.regNo} ${item.chassisNo} ${item.fromPerson}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [purchases, exchangeSales, branchFilter, statusFilter, sourceFilter, searchText]);

  const totalInStock = combinedList.filter((i) => i.resaleStatus === 'In Stock' || i.resaleStatus === 'Under Repair').length;
  const totalInStockValue = combinedList
    .filter((i) => i.resaleStatus !== 'Sold')
    .reduce((s, i) => s + Number(i.costValue || 0), 0);

  const oldPage = usePagination(combinedList, 10);

  useEffect(() => {
    oldPage.setPage(1);
  }, [branchFilter, statusFilter, sourceFilter, searchText]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmitAdd = async (e) => {
    e.preventDefault();
    const ok = await onAddPurchase?.(addForm);
    if (ok !== false) {
      setShowAdd(false);
      setAddForm({
        branch: branchFilter === 'ALL' ? 'HQ' : branchFilter,
        date: new Date().toISOString().slice(0, 10),
        sellerName: '',
        sellerPhone: '',
        sellerVillage: '',
        brand: 'Mahindra',
        model: '',
        year: '2019',
        regNo: '',
        chassisNo: '',
        engineNo: '',
        condition: 'Good',
        purchasePrice: '',
        resaleStatus: 'In Stock',
        notes: '',
      });
    }
  };

  const openEdit = (item) => {
    setEditTarget(item);
    setEditForm({
      resaleStatus: item.resaleStatus,
      resalePrice: item.resalePrice || 0,
      buyerName: item.buyerName || '',
      notes: item.notes || '',
    });
  };

  const handleSubmitEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    const ok = await onUpdatePurchase?.(editTarget.id, editForm);
    if (ok !== false) setEditTarget(null);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Old Tractor Purchase & Exchange Stock"
        subtitle="Direct Old Tractor Purchases + Customer Exchange Tractors dono ek saath stock me dikhte hain."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="amber">
              <Repeat className="h-3.5 w-3.5" /> In Stock: {totalInStock} Tractors ({formatINR(totalInStockValue)})
            </Badge>
            {canEdit && (
              <button
                onClick={() => setShowAdd(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700"
              >
                <Plus className="h-4 w-4" /> New Old Tractor Purchase
              </button>
            )}
          </div>
        }
      />

      {/* Filter & Search Bar */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {['ALL', 'In Stock', 'Under Repair', 'Sold'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  statusFilter === st ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-white'
                }`}
              >
                {st === 'ALL' ? 'All Status' : st}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-amber-200 bg-amber-50/50 p-1">
            {[
              { id: 'ALL', label: 'Combined (All)' },
              { id: 'EXCHANGE', label: 'Exchange Only' },
              { id: 'DIRECT', label: 'Direct Purchase' },
            ].map((src) => (
              <button
                key={src.id}
                onClick={() => setSourceFilter(src.id)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                  sourceFilter === src.id ? 'bg-amber-600 text-white shadow-xs' : 'text-amber-900/80 hover:bg-white'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-xs">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search tractor, reg no, seller..."
            className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </Card>

      {/* Old Tractor List */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Source / Branch</th>
                <th className="px-4 py-3">Tractor & Reg / Chassis</th>
                <th className="px-4 py-3">Seller / Farmer</th>
                <th className="px-4 py-3 text-right">Purchase / Valuation</th>
                <th className="px-4 py-3">Stock Status</th>
                <th className="px-4 py-3 text-right">Resale / Buyer</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {oldPage.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-10 text-center text-slate-500">
                    No old tractors match this filter.
                  </td>
                </tr>
              ) : (
                oldPage.paginatedItems.map((item) => (
                  <tr key={item.uid} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={item.saleId ? 'amber' : 'blue'}>{item.source}</Badge>
                        <Badge tone="slate"><Building2 className="h-3 w-3" /> {item.branch}</Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{item.date}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{item.brand} {item.model} {item.year ? `(${item.year})` : ''}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Reg: {item.regNo || '—'} · Chassis: {item.chassisNo || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{item.fromPerson}</div>
                      <div className="text-[11px] text-slate-500">{item.fromPhone || '—'} {item.fromPlace ? `· ${item.fromPlace}` : ''}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-slate-900">{formatINR(item.costValue)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={item.resaleStatus === 'Sold' ? 'green' : item.resaleStatus === 'Under Repair' ? 'violet' : 'amber'}>
                        {item.resaleStatus}
                      </Badge>
                      {item.notes && <div className="mt-0.5 max-w-[180px] truncate text-[10px] text-slate-400" title={item.notes}>{item.notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.resalePrice > 0 ? (
                        <div>
                          <div className="font-bold text-emerald-700">{formatINR(item.resalePrice)}</div>
                          <div className="text-[11px] text-slate-500">{item.buyerName || '—'}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {item.saleId ? (
                          <button
                            onClick={() => onOpenCustomer?.(item.saleId)}
                            className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                          >
                            Open Deal
                          </button>
                        ) : (
                          <>
                            {canEdit && (
                              <button
                                onClick={() => openEdit(item)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Update Status
                              </button>
                            )}
                            {isOwner && (
                              <button
                                onClick={() => {
                                  if (window.confirm(`Delete old tractor record ${item.id}?`)) onDeletePurchase?.(item.id);
                                }}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                                title="Delete Old Tractor Record"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={oldPage.page}
          totalPages={oldPage.totalPages}
          totalItems={oldPage.totalItems}
          pageSize={10}
          onPageChange={oldPage.setPage}
        />
      </Card>

      {/* Add Direct Old Tractor Purchase Modal */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="New Old Tractor Purchase"
        subtitle="Direct purana tractor kharidne ki details fill karein — automatic Exchange/Old Tractor stock me add hoga."
      >
        <form onSubmit={handleSubmitAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">
            Branch
            <select
              disabled={branchFilter !== 'ALL'}
              value={addForm.branch}
              onChange={(e) => setAddForm({ ...addForm, branch: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
            >
              <option value="HQ">Main HQ</option>
              <option value="B1">Branch 1</option>
              <option value="B2">Branch 2</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Purchase Date
            <input type="date" value={addForm.date} onChange={(e) => setAddForm({ ...addForm, date: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Seller / Farmer Name *
            <input required value={addForm.sellerName} onChange={(e) => setAddForm({ ...addForm, sellerName: e.target.value })} placeholder="e.g. Balwant Thakur" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Seller Phone
            <input value={addForm.sellerPhone} onChange={(e) => setAddForm({ ...addForm, sellerPhone: e.target.value })} placeholder="98260XXXXX" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Seller Village / Place
            <input value={addForm.sellerVillage} onChange={(e) => setAddForm({ ...addForm, sellerVillage: e.target.value })} placeholder="e.g. Karrapur" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Tractor Brand *
            <input required value={addForm.brand} onChange={(e) => setAddForm({ ...addForm, brand: e.target.value })} placeholder="Mahindra / Swaraj / Sonalika" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Tractor Model *
            <input required value={addForm.model} onChange={(e) => setAddForm({ ...addForm, model: e.target.value })} placeholder="e.g. 475 DI" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Model Year
            <input value={addForm.year} onChange={(e) => setAddForm({ ...addForm, year: e.target.value })} placeholder="2019" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Vehicle Reg No.
            <input value={addForm.regNo} onChange={(e) => setAddForm({ ...addForm, regNo: e.target.value.toUpperCase() })} placeholder="MP-15-TR-XXXX" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Chassis No.
            <input value={addForm.chassisNo} onChange={(e) => setAddForm({ ...addForm, chassisNo: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Condition
            <select value={addForm.condition} onChange={(e) => setAddForm({ ...addForm, condition: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>Good</option>
              <option>Running (Average Tyres)</option>
              <option>Needs Repair</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Purchase Price Paid (₹) *
            <input type="number" min="1" required value={addForm.purchasePrice} onChange={(e) => setAddForm({ ...addForm, purchasePrice: e.target.value })} placeholder="e.g. 240000" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
            Notes (RC / NOC / Tyres)
            <textarea rows="2" value={addForm.notes} onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white">Save Old Tractor Purchase</button>
          </div>
        </form>
      </Modal>

      {/* Update Resale Status Modal */}
      <Modal open={!!editTarget} onClose={() => setEditTarget(null)} title={`Update Status — ${editTarget?.brand} ${editTarget?.model}`}>
        {editTarget && (
          <form onSubmit={handleSubmitEdit} className="space-y-3">
            <label className="block text-xs font-medium text-slate-700">
              Stock / Resale Status
              <select value={editForm.resaleStatus} onChange={(e) => setEditForm({ ...editForm, resaleStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="In Stock">In Stock</option>
                <option value="Under Repair">Under Repair</option>
                <option value="Sold">Sold</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Resale Price (₹)
              <input type="number" min="0" value={editForm.resalePrice} onChange={(e) => setEditForm({ ...editForm, resalePrice: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Buyer Name
              <input value={editForm.buyerName} onChange={(e) => setEditForm({ ...editForm, buyerName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Notes
              <textarea rows="2" value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">Save Changes</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
