import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge, Card, RbacHiddenPill, SectionHeader } from './UI';
import { Modal } from './Modal';
import { PaginationBar, usePagination } from './Pagination';
import { formatINR } from '../utils/fraudEngine';
import { downloadPartsTemplateCsv, exportPartsStockExcel, parsePartsSpreadsheetFile } from '../utils/partsImport';

const BRANCH_NAMES = {
  HQ: 'Main HQ (Hazaribagh)',
  B1: 'Branch 1 (Barkagaon)',
  B2: 'Branch 2 (Chatra)',
};

export function PartsView({
  t,
  role,
  userBranch = 'HQ',
  userName = '',
  parts,
  transfers,
  lastPartUpload,
  onDispatchTransfer,
  onReceiveTransfer,
  onAddPart,
  onBulkImportParts,
  onUndoBulkUpload,
  onReceiveCompanyTransit,
  onEditPart,
  onDeletePart,
  onDeleteTransfer,
  onOpenPart,
}) {
  const [showTransfer, setShowTransfer] = useState(false);
  const [showTransferConfirm, setShowTransferConfirm] = useState(false);
  const [viewTransferTarget, setViewTransferTarget] = useState(null);
  const [receiveItems, setReceiveItems] = useState([]); // [{ sku, partName, qtyDispatched, qtyReceived }]
  const [dispatchSubmitting, setDispatchSubmitting] = useState(false);
  const [dispatchItems, setDispatchItems] = useState([]); // [{ sku, qty }]
  const [dispatchError, setDispatchError] = useState('');
  const [showAddPart, setShowAddPart] = useState(false);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [bulkMode, setBulkMode] = useState('add');
  const [bulkTargetBranch, setBulkTargetBranch] = useState('AUTO');
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkFileObj, setBulkFileObj] = useState(null);
  const [bulkParsed, setBulkParsed] = useState(null);
  const [bulkError, setBulkError] = useState('');
  const [bulkParsing, setBulkParsing] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [exportingStock, setExportingStock] = useState(false);
  const bulkFileInputRef = useRef(null);
  const [editPartTarget, setEditPartTarget] = useState(null);
  const [editPartForm, setEditPartForm] = useState({});
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [receiveQty, setReceiveQty] = useState(0);
  const [companyTransitTarget, setCompanyTransitTarget] = useState(null);
  const [companyTransitForm, setCompanyTransitForm] = useState({ branch: 'HQ', qtyReceived: 0, addToStock: true });
  const [cycleAudit, setCycleAudit] = useState([]);
  const [partSearch, setPartSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('ALL'); // ALL | TOTAL_LOW | ZERO | HQ_LOW | B1_LOW | B2_LOW
  const [partsSubTab, setPartsSubTab] = useState('stock'); // stock | transfers
  const [transferFilter, setTransferFilter] = useState('ALL');
  const [dispatchPartSearch, setDispatchPartSearch] = useState('');

  const [tForm, setTForm] = useState({
    fromBranch: 'HQ',
    toBranch: 'B1',
    sku: parts[0]?.sku || '',
    qty: 1,
    note: 'Branch requirement',
  });
  const [partForm, setPartForm] = useState({
    sku: '',
    hsnCode: '',
    name: '',
    category: 'General',
    purchaseCost: '',
    minSellingPrice: '',
    mrp: '',
    stockHQ: 10,
    stockB1: 2,
    stockB2: 2,
    highValue: false,
  });

  const isOwner = role === 'owner';
  const isAccountant = role === 'accountant';
  const isPartsManager = role === 'parts_manager';
  const isBranchStore = role === 'storekeeper';
  const canSeePh = ['owner', 'accountant', 'manager'].includes(role);
  const canSeeMinSell = ['owner', 'accountant', 'manager'].includes(role);
  const canViewPartDetail = ['owner', 'accountant', 'manager', 'parts_manager'].includes(role);
  const canAddPart = ['owner', 'accountant', 'parts_manager'].includes(role);
  const canEditPart = ['owner', 'parts_manager'].includes(role);
  const canDeleteParts = ['owner', 'parts_manager'].includes(role);

  const canVerifyTransfer = (tr) => {
    if (!tr || tr.status !== 'In-Transit') return false;
    if (tr.requestedBy && userName && tr.requestedBy.trim().toLowerCase() === userName.trim().toLowerCase()) {
      return false;
    }
    const uBr = String(userBranch || 'HQ').toUpperCase();
    if (uBr === tr.toBranch) return true;
    if (isOwner && uBr === 'ALL' && tr.toBranch === 'HQ') return true;
    return false;
  };

  const filteredParts = useMemo(() => {
    const q = partSearch.toLowerCase().trim();
    const list = parts.filter((p) => {
      const hq = Number(p.stock?.HQ || 0);
      const b1 = Number(p.stock?.B1 || 0);
      const b2 = Number(p.stock?.B2 || 0);
      const total = hq + b1 + b2;
      if (stockFilter === 'TOTAL_LOW' && total > 2) return false;
      if (stockFilter === 'ZERO' && total !== 0) return false;
      if (stockFilter === 'IN_TRANSIT' && (Number(p.inTransit?.HQ || 0) + Number(p.inTransit?.B1 || 0) + Number(p.inTransit?.B2 || 0)) <= 0) return false;
      if (stockFilter === 'HQ_LOW' && hq > 2) return false;
      if (stockFilter === 'B1_LOW' && b1 > 2) return false;
      if (stockFilter === 'B2_LOW' && b2 > 2) return false;
      if (stockFilter === 'HQ_POS' && hq <= 0) return false;
      if (stockFilter === 'B1_POS' && b1 <= 0) return false;
      if (stockFilter === 'B2_POS' && b2 <= 0) return false;
      if (!q) return true;
      return `${p.sku} ${p.hsnCode || ''} ${p.name} ${p.category}`.toLowerCase().includes(q);
    });
    if (stockFilter === 'ALL') return list;
    return [...list].sort((a, b) => {
      const metric = (p) => {
        const hq = Number(p.stock?.HQ || 0);
        const b1 = Number(p.stock?.B1 || 0);
        const b2 = Number(p.stock?.B2 || 0);
        if (stockFilter === 'IN_TRANSIT') {
          return -(Number(p.inTransit?.HQ || 0) + Number(p.inTransit?.B1 || 0) + Number(p.inTransit?.B2 || 0));
        }
        if (stockFilter === 'HQ_POS') return -hq;
        if (stockFilter === 'B1_POS') return -b1;
        if (stockFilter === 'B2_POS') return -b2;
        if (stockFilter === 'HQ_LOW') return hq;
        if (stockFilter === 'B1_LOW') return b1;
        if (stockFilter === 'B2_LOW') return b2;
        return hq + b1 + b2;
      };
      return metric(a) - metric(b);
    });
  }, [parts, partSearch, stockFilter]);

  const companyTransitCount = useMemo(
    () =>
      parts.filter(
        (p) => Number(p.inTransit?.HQ || 0) + Number(p.inTransit?.B1 || 0) + Number(p.inTransit?.B2 || 0) > 0
      ).length,
    [parts]
  );

  const inTransitCount = useMemo(
    () => transfers.filter((tr) => tr.status === 'In-Transit').length,
    [transfers]
  );

  const filteredTransfers = useMemo(() => {
    if (transferFilter === 'ALL') return transfers;
    return transfers.filter((tr) => tr.status === transferFilter);
  }, [transfers, transferFilter]);

  const partsPage = usePagination(filteredParts, 50);
  const transfersPage = usePagination(filteredTransfers, 50);

  useEffect(() => {
    partsPage.setPage(1);
  }, [partSearch, stockFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    transfersPage.setPage(1);
  }, [transferFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const dispatchFilteredParts = useMemo(() => {
    const q = dispatchPartSearch.toLowerCase().trim();
    if (!q) return parts;
    return parts.filter((p) => `${p.sku} ${p.hsnCode || ''} ${p.name} ${p.category}`.toLowerCase().includes(q));
  }, [parts, dispatchPartSearch]);

  const effectiveDispatchSku = useMemo(() => {
    if (dispatchFilteredParts.some((p) => p.sku === tForm.sku)) return tForm.sku;
    return dispatchFilteredParts[0]?.sku || parts[0]?.sku || '';
  }, [dispatchFilteredParts, parts, tForm.sku]);

  const selectedDispatchPart = parts.find((p) => p.sku === effectiveDispatchSku);
  const availableFromStock = Number(selectedDispatchPart?.stock?.[tForm.fromBranch] ?? 0);

  const partLookup = useMemo(() => new Map(parts.map((p) => [p.sku, p])), [parts]);

  const openDispatchModal = () => {
    const uBr = String(userBranch || 'HQ').toUpperCase();
    const defaultFrom = ['HQ', 'B1', 'B2'].includes(uBr) ? uBr : 'HQ';
    const defaultTo = defaultFrom === 'HQ' ? 'B1' : 'HQ';
    const firstWithStock = parts.find((p) => Number(p.stock?.[defaultFrom] ?? 0) > 0) || parts[0];
    setTForm((prev) => ({
      ...prev,
      fromBranch: defaultFrom,
      toBranch: defaultTo,
      sku: firstWithStock?.sku || '',
      qty: 1,
    }));
    setDispatchPartSearch('');
    setDispatchItems([]);
    setDispatchError('');
    setShowTransferConfirm(false);
    setShowTransfer(true);
  };

  const handleAddDispatchItem = () => {
    setDispatchError('');
    const part = selectedDispatchPart;
    if (!part) {
      setDispatchError('Pehle ek valid spare part select karein.');
      return;
    }
    const q = Math.floor(Number(tForm.qty || 0));
    const avail = Number(part.stock?.[tForm.fromBranch] ?? 0);
    if (q <= 0) {
      setDispatchError('Quantity kam se kam 1 honi chahiye.');
      return;
    }
    const existing = dispatchItems.find((x) => x.sku === part.sku);
    const nextQty = (existing?.qty || 0) + q;
    if (nextQty > avail) {
      setDispatchError(`[${part.sku}] ${part.name} me ${tForm.fromBranch} stock sirf ${avail} pcs hai (Total requested: ${nextQty}).`);
      return;
    }
    setDispatchItems((prev) => {
      if (existing) {
        return prev.map((x) => (x.sku === part.sku ? { ...x, qty: nextQty } : x));
      }
      return [...prev, { sku: part.sku, qty: q }];
    });
    setTForm((prev) => ({ ...prev, qty: 1 }));
  };

  const handleUpdateDispatchRowQty = (sku, newQty) => {
    setDispatchError('');
    const q = Math.max(0, Math.floor(Number(newQty || 0)));
    setDispatchItems((prev) => prev.map((x) => (x.sku === sku ? { ...x, qty: q } : x)));
  };

  const handleRemoveDispatchItem = (sku) => {
    setDispatchError('');
    setDispatchItems((prev) => prev.filter((x) => x.sku !== sku));
  };

  const getValidatedDispatchList = () => {
    if (dispatchItems.length > 0) return dispatchItems;
    if (selectedDispatchPart && Number(tForm.qty) > 0) {
      return [{ sku: selectedDispatchPart.sku, qty: Math.floor(Number(tForm.qty)) }];
    }
    return [];
  };

  const dispatchReviewItems = useMemo(() => {
    return dispatchItems.map((row) => {
      const part = partLookup.get(row.sku);
      const avail = Number(part?.stock?.[tForm.fromBranch] ?? 0);
      return {
        sku: row.sku,
        name: part?.name || row.sku,
        hsnCode: part?.hsnCode || '',
        avail,
        qty: Number(row.qty || 0),
        remaining: avail - Number(row.qty || 0),
      };
    });
  }, [dispatchItems, partLookup, tForm.fromBranch]);

  const dispatchTotalQty = dispatchReviewItems.reduce((s, x) => s + x.qty, 0);
  const hasInvalidDispatchRow = dispatchReviewItems.some((x) => x.qty <= 0 || x.qty > x.avail);

  const handleOpenTransferConfirm = (e) => {
    e.preventDefault();
    setDispatchError('');
    if (tForm.fromBranch === tForm.toBranch) {
      setDispatchError('From Branch aur To Branch alag-alag hone chahiye.');
      return;
    }
    const itemsToSend = getValidatedDispatchList();
    if (itemsToSend.length === 0) {
      setDispatchError('Kam se kam ek spare part select karke Dispatch List me add karein.');
      return;
    }
    // Validate stock of every row before opening stock-match confirmation popup
    for (const row of itemsToSend) {
      const part = partLookup.get(row.sku);
      const avail = Number(part?.stock?.[tForm.fromBranch] ?? 0);
      if (row.qty <= 0 || row.qty > avail) {
        setDispatchError(`[${row.sku}] ${part?.name || ''} ki quantity valid nahi hai (${tForm.fromBranch} Stock: ${avail}, Entered: ${row.qty}).`);
        return;
      }
    }
    if (dispatchItems.length === 0) {
      setDispatchItems(itemsToSend);
    }
    setShowTransferConfirm(true);
  };

  const handleConfirmFinalDispatch = async () => {
    if (dispatchSubmitting) return;
    setDispatchSubmitting(true);
    try {
      const ok = await onDispatchTransfer({
        fromBranch: tForm.fromBranch,
        toBranch: tForm.toBranch,
        note: tForm.note,
        items: dispatchItems,
        _alreadyConfirmed: true,
      });
      if (ok !== false) {
        setShowTransferConfirm(false);
        setShowTransfer(false);
        setDispatchPartSearch('');
        setDispatchItems([]);
        setDispatchError('');
      }
    } finally {
      setDispatchSubmitting(false);
    }
  };

  const handleCreatePart = async (e) => {
    e.preventDefault();
    const ok = await onAddPart?.(partForm);
    if (ok !== false) {
      setShowAddPart(false);
      setPartForm({
        sku: '',
        hsnCode: '',
        name: '',
        category: 'General',
        purchaseCost: '',
        minSellingPrice: '',
        mrp: '',
        stockHQ: 10,
        stockB1: 2,
        stockB2: 2,
        highValue: false,
      });
    }
  };

  const openEditPart = (p) => {
    setEditPartTarget(p);
    setEditPartForm({
      hsnCode: p.hsnCode || '',
      name: p.name || '',
      productCategory: p.productCategory || '',
      category: p.category || 'Parts',
      jdType: p.jdType || 'JD',
      consumable: p.consumable || 'No',
      branchCode: p.branchCode || '',
      purchaseCost: p.purchaseCost ?? 0,
      minSellingPrice: p.minSellingPrice ?? 0,
      mrp: p.mrp ?? 0,
      addStockHQ: 0,
      addStockB1: 0,
      addStockB2: 0,
      inTransitHQ: p.inTransit?.HQ ?? 0,
      inTransitB1: p.inTransit?.B1 ?? 0,
      inTransitB2: p.inTransit?.B2 ?? 0,
      location: p.location || '',
      supplier: p.supplier || '',
      highValue: Boolean(p.highValue),
    });
  };

  const handleSaveEditPart = async (e) => {
    e.preventDefault();
    if (!editPartTarget) return;
    const payload = {
      hsnCode: editPartForm.hsnCode,
      name: editPartForm.name,
      productCategory: editPartForm.productCategory,
      category: editPartForm.category,
      jdType: editPartForm.jdType,
      consumable: editPartForm.consumable,
      branchCode: editPartForm.branchCode,
      mrp: Number(editPartForm.mrp || 0),
      purchaseCost: Number(editPartForm.purchaseCost || 0),
      addStockHQ: Number(editPartForm.addStockHQ || 0),
      addStockB1: Number(editPartForm.addStockB1 || 0),
      addStockB2: Number(editPartForm.addStockB2 || 0),
      inTransitHQ: Number(editPartForm.inTransitHQ ?? 0),
      inTransitB1: Number(editPartForm.inTransitB1 ?? 0),
      inTransitB2: Number(editPartForm.inTransitB2 ?? 0),
      location: editPartForm.location,
      supplier: editPartForm.supplier,
      highValue: Boolean(editPartForm.highValue),
    };
    if (isOwner) {
      payload.minSellingPrice = Number(editPartForm.minSellingPrice || 0);
    }
    const ok = await onEditPart?.(editPartTarget.sku, payload);
    if (ok !== false) setEditPartTarget(null);
  };

  const openReceive = (tr) => {
    setReceiveTarget(tr);
    setReceiveQty(tr.qtyDispatched);
    if (Array.isArray(tr.items) && tr.items.length > 0) {
      setReceiveItems(
        tr.items.map((it) => ({
          sku: it.sku,
          hsnCode: it.hsnCode || '',
          partName: it.partName || it.sku,
          qtyDispatched: Number(it.qtyDispatched || 0),
          qtyReceived: Number(it.qtyDispatched || 0),
        }))
      );
    } else {
      setReceiveItems([]);
    }
  };

  const openReceiveCompanyTransit = (p) => {
    const trHQ = Number(p.inTransit?.HQ || 0);
    const trB1 = Number(p.inTransit?.B1 || 0);
    const trB2 = Number(p.inTransit?.B2 || 0);
    const defaultBr = trHQ > 0 ? 'HQ' : trB1 > 0 ? 'B1' : 'B2';
    const defaultQty = defaultBr === 'HQ' ? trHQ : defaultBr === 'B1' ? trB1 : trB2;
    setCompanyTransitTarget(p);
    setCompanyTransitForm({ branch: defaultBr, qtyReceived: defaultQty, addToStock: true });
  };

  const confirmReceiveCompanyTransit = async (e) => {
    e.preventDefault();
    if (!companyTransitTarget || !onReceiveCompanyTransit) return;
    const ok = await onReceiveCompanyTransit(companyTransitTarget.sku, companyTransitForm);
    if (ok !== false) setCompanyTransitTarget(null);
  };

  const confirmReceive = async (e) => {
    e.preventDefault();
    if (!receiveTarget) return;
    if (receiveItems.length > 1) {
      await onReceiveTransfer(receiveTarget.id, {
        items: receiveItems.map((it) => ({ sku: it.sku, qtyReceived: Number(it.qtyReceived || 0) })),
      });
    } else if (receiveItems.length === 1) {
      await onReceiveTransfer(receiveTarget.id, {
        qtyReceived: Number(receiveQty),
        items: [{ sku: receiveItems[0].sku, qtyReceived: Number(receiveQty) }],
      });
    } else {
      await onReceiveTransfer(receiveTarget.id, Number(receiveQty));
    }
    setReceiveTarget(null);
    setReceiveItems([]);
  };

  const resetBulkState = () => {
    setBulkMode('add');
    setBulkTargetBranch('AUTO');
    setBulkFileName('');
    setBulkFileObj(null);
    setBulkParsed(null);
    setBulkError('');
    setBulkParsing(false);
    setBulkUploading(false);
    if (bulkFileInputRef.current) bulkFileInputRef.current.value = '';
  };

  const runParseFile = async (file, branchChoice) => {
    if (!file) return;
    setBulkError('');
    setBulkParsed(null);
    setBulkParsing(true);
    try {
      const parsed = await parsePartsSpreadsheetFile(file, branchChoice);
      setBulkParsed(parsed);
      if (branchChoice === 'AUTO' && parsed.detectedBranch) {
        setBulkTargetBranch(parsed.detectedBranch);
      }
    } catch (err) {
      setBulkError(err?.message || 'File parse karne me error aaya.');
    } finally {
      setBulkParsing(false);
    }
  };

  const handleBulkFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkFileName(file.name);
    setBulkFileObj(file);
    await runParseFile(file, 'AUTO');
  };

  const handleConfirmBulkUpload = async (e) => {
    e.preventDefault();
    if (!isPartsManager || !onBulkImportParts || !bulkParsed?.validItems?.length) return;
    setBulkUploading(true);
    try {
      const effectiveBranch = bulkTargetBranch === 'AUTO' ? bulkParsed.detectedBranch || 'HQ' : bulkTargetBranch;
      const ok = await onBulkImportParts({
        items: bulkParsed.validItems,
        mode: bulkMode,
        targetBranch: effectiveBranch,
        fileName: bulkFileName,
      });
      if (ok !== false) {
        setShowBulkUpload(false);
        resetBulkState();
      }
    } finally {
      setBulkUploading(false);
    }
  };

  const runSurpriseAudit = () => {
    const fast = parts.filter((p) => p.fastMoving);
    const shuffled = [...fast].sort(() => Math.random() - 0.5).slice(0, 4);
    setCycleAudit(shuffled);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={t.nav.parts}
        subtitle="4-Step Inter-Branch Transfer (From → To) aur Live Spare-Part Stock across 3 offices."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && (
              <button
                onClick={runSurpriseAudit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Shuffle className="h-4 w-4 text-violet-600" /> Surprise Audit
              </button>
            )}
            {isPartsManager && onBulkImportParts && (
              <button
                onClick={() => {
                  resetBulkState();
                  setShowBulkUpload(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700"
              >
                <Upload className="h-4 w-4" /> Bulk Upload Excel/CSV
              </button>
            )}
            <button
              type="button"
              disabled={exportingStock || parts.length === 0}
              onClick={async () => {
                setExportingStock(true);
                try {
                  await exportPartsStockExcel(parts, role);
                } finally {
                  setExportingStock(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-emerald-700" />
              {exportingStock ? 'Exporting...' : `Export Stock Excel (${parts.length})`}
            </button>
            {canAddPart && (
              <button
                onClick={() => setShowAddPart(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                <Plus className="h-4 w-4 text-sky-700" /> Add Spare Part
              </button>
            )}
            {(role === 'owner' || role === 'manager' || role === 'storekeeper' || role === 'parts_manager') && (
              <button
                onClick={openDispatchModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800"
              >
                <ArrowRightLeft className="h-4 w-4" /> Dispatch Stock
              </button>
            )}
          </div>
        }
      />

      {/* Sub-Tab Switcher: Stock Matrix vs Inter-Branch Transfers */}
      {(isOwner || isPartsManager) && lastPartUpload && onUndoBulkUpload && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
          <div className="space-y-0.5">
            <div className="font-extrabold">
              Recent Bulk Upload ({lastPartUpload.targetBranch}):{' '}
              <span className="text-slate-900">{lastPartUpload.fileName || lastPartUpload.batchId}</span>
            </div>
            <div className="text-[11px] text-amber-900">
              <strong>{lastPartUpload.updatedCount}</strong> existing parts updated ·{' '}
              <strong>{lastPartUpload.insertedCount}</strong> new parts added · Uploaded by{' '}
              <strong>{lastPartUpload.uploadedBy}</strong> ({lastPartUpload.ts})
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {['HQ', 'B1', 'B2'].includes(lastPartUpload.targetBranch) && (
              <button
                type="button"
                onClick={() => setStockFilter(`${lastPartUpload.targetBranch}_POS`)}
                className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                Show {lastPartUpload.targetBranch} Stock Only
              </button>
            )}
            <button
              type="button"
              onClick={() => onUndoBulkUpload(lastPartUpload)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Undo Wrong Upload (Restore Previous Stock)
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setPartsSubTab('stock')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            partsSubTab === 'stock' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Spare Parts Stock ({parts.length})
        </button>
        <button
          type="button"
          onClick={() => setPartsSubTab('transfers')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            partsSubTab === 'transfers' ? 'bg-emerald-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ArrowRightLeft className="h-3.5 w-3.5" /> Inter-Branch Transfers ({transfers.length})
          {inTransitCount > 0 && (
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${partsSubTab === 'transfers' ? 'bg-white/25 text-white' : 'bg-amber-500 text-white'}`}>
              {inTransitCount}
            </span>
          )}
        </button>
      </div>

      {cycleAudit.length > 0 && (
        <Card className="border-violet-200 bg-violet-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-violet-900">🎲 Surprise Physical Audit List (Generated)</h4>
              <p className="text-xs text-violet-700">In {cycleAudit.length} fast-moving parts ki physical photo + count turant mangwayein.</p>
            </div>
            <button onClick={() => setCycleAudit([])} className="text-xs font-semibold text-violet-800 underline">Clear</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {cycleAudit.map((p) => (
              <Badge key={p.sku} tone="violet">
                {p.sku}: {p.name} (HQ:{p.stock.HQ} | B1:{p.stock.B1} | B2:{p.stock.B2})
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {partsSubTab === 'stock' ? (
        <>
          {/* Search Bar + Low Stock Filter */}
          <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap flex-1 items-center gap-2.5 w-full">
              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px] sm:max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                  placeholder="Search by Parts Number, HSN Code, Part Name or Category..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="button"
                onClick={() => setStockFilter((cur) => (cur === 'TOTAL_LOW' ? 'ALL' : 'TOTAL_LOW'))}
                className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                  stockFilter === 'TOTAL_LOW'
                    ? 'border-rose-400 bg-rose-50 text-rose-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {stockFilter === 'TOTAL_LOW' ? 'Showing Low Stock (≤2) ×' : 'Filter: Low Stock Only (≤2)'}
              </button>
              {companyTransitCount > 0 && (
                <button
                  type="button"
                  onClick={() => setStockFilter((cur) => (cur === 'IN_TRANSIT' ? 'ALL' : 'IN_TRANSIT'))}
                  className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                    stockFilter === 'IN_TRANSIT'
                      ? 'border-sky-400 bg-sky-100 text-sky-900'
                      : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                  }`}
                >
                  {stockFilter === 'IN_TRANSIT' ? `Company In-Transit (${companyTransitCount}) ×` : `Company In-Transit (${companyTransitCount})`}
                </button>
              )}
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
              >
                <option value="ALL">All Parts ({parts.length})</option>
                <option value="HQ_POS">Main HQ Stock (&gt; 0)</option>
                <option value="B1_POS">Branch 1 (Barkagaon) Stock (&gt; 0)</option>
                <option value="B2_POS">Branch 2 (Chatra) Stock (&gt; 0)</option>
                <option value="TOTAL_LOW">Total Stock Low (HQ+B1+B2 ≤ 2)</option>
                <option value="ZERO">Out of Stock (Total = 0)</option>
                <option value="IN_TRANSIT">Company In-Transit (&gt; 0) [{companyTransitCount}]</option>
                <option value="HQ_LOW">Main HQ (Hazaribagh) ≤ 2</option>
                <option value="B1_LOW">Branch 1 (Barkagaon) ≤ 2</option>
                <option value="B2_LOW">Branch 2 (Chatra) ≤ 2</option>
              </select>
            </div>
            <div className="text-xs font-semibold text-slate-500">
              Showing <strong className="text-slate-900">{filteredParts.length}</strong> of {parts.length} spare parts
            </div>
          </Card>

          {/* Multi-Branch Stock Matrix */}
          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">Live Stock Across All 3 Offices</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-3 w-[240px]">Parts Number / Spare Part</th>
                    <th className="px-2.5 py-3 text-right">Rate (NDP)</th>
                    {canSeeMinSell && <th className="px-2.5 py-3 text-right">Min Sell</th>}
                    <th className="px-2.5 py-3 text-right">MRP</th>
                    <th className="px-2 py-3 text-center">Main HQ<div className="text-[9px] font-medium normal-case text-slate-400">Hazaribagh</div></th>
                    {canSeePh && <th className="px-2 py-3 text-center text-sky-700">PH</th>}
                    <th className="px-2 py-3 text-center">Branch 1<div className="text-[9px] font-medium normal-case text-slate-400">Barkagaon</div></th>
                    {canSeePh && <th className="px-2 py-3 text-center text-sky-700">PH</th>}
                    <th className="px-2 py-3 text-center">Branch 2<div className="text-[9px] font-medium normal-case text-slate-400">Chatra</div></th>
                    {canSeePh && <th className="px-2 py-3 text-center text-sky-700">PH</th>}
                    <th className="px-2.5 py-3 text-center">In-Transit</th>
                    {(canEditPart || canDeleteParts) && <th className="px-3 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {partsPage.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-8 text-center text-slate-500">
                        No spare parts match your search/filter.
                      </td>
                    </tr>
                  ) : (
                    partsPage.paginatedItems.map((p) => {
                      const inTrans = (p.inTransit?.HQ || 0) + (p.inTransit?.B1 || 0) + (p.inTransit?.B2 || 0);
                      const phHQ = p.ph?.HQ ?? p.stock.HQ;
                      const phB1 = p.ph?.B1 ?? p.stock.B1;
                      const phB2 = p.ph?.B2 ?? p.stock.B2;
                      return (
                        <tr
                          key={p.sku}
                          onClick={canViewPartDetail && onOpenPart ? () => onOpenPart(p.sku) : undefined}
                          className={`${canViewPartDetail && onOpenPart ? 'cursor-pointer hover:bg-emerald-50/40' : 'hover:bg-slate-50'}`}
                        >
                          <td className="px-3 py-3 max-w-[230px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] font-semibold text-slate-400">{p.sku}</span>
                              <span className={`font-bold ${canViewPartDetail ? 'text-sky-800 hover:underline inline-flex items-center gap-0.5' : 'text-slate-900'}`}>
                                {p.name}
                                {canViewPartDetail && <ArrowUpRight className="h-3 w-3 shrink-0 text-sky-600" />}
                              </span>
                              {p.highValue && <Badge tone="amber">Old-Part Lock</Badge>}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {p.category}
                              {p.jdType ? ` · ${p.jdType}` : ''}
                              {p.hsnCode ? (
                                <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                                  HSN: {p.hsnCode}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-2.5 py-3 text-right">
                            {isOwner || isAccountant || isPartsManager ? (
                              <span className="font-semibold text-slate-700">{formatINR(p.purchaseCost)}</span>
                            ) : (
                              <RbacHiddenPill />
                            )}
                          </td>
                          {canSeeMinSell && <td className="px-2.5 py-3 text-right font-semibold text-amber-700">{formatINR(p.minSellingPrice)}</td>}
                          <td className="px-2.5 py-3 text-right font-bold text-slate-900">{formatINR(p.mrp)}</td>
                          <td className="px-2 py-3 text-center font-bold text-slate-800">{p.stock.HQ}</td>
                          {canSeePh && <td className="px-2 py-3 text-center font-semibold text-sky-700 bg-sky-50/30">{phHQ}</td>}
                          <td className={`px-2 py-3 text-center font-bold ${p.stock.B1 <= 2 ? 'text-rose-600' : 'text-slate-800'}`}>{p.stock.B1}</td>
                          {canSeePh && <td className="px-2 py-3 text-center font-semibold text-sky-700 bg-sky-50/30">{phB1}</td>}
                          <td className={`px-2 py-3 text-center font-bold ${p.stock.B2 <= 2 ? 'text-rose-600' : 'text-slate-800'}`}>{p.stock.B2}</td>
                          {canSeePh && <td className="px-2 py-3 text-center font-semibold text-sky-700 bg-sky-50/30">{phB2}</td>}
                          <td className="px-2.5 py-3 text-center" onClick={(e) => inTrans > 0 && e.stopPropagation()}>
                            {inTrans > 0 ? (
                              <div className="inline-flex flex-col items-center gap-1">
                                <Badge tone="blue">{inTrans} coming</Badge>
                                {(isOwner || isPartsManager) && onReceiveCompanyTransit && (
                                  <button
                                    type="button"
                                    onClick={() => openReceiveCompanyTransit(p)}
                                    className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-700"
                                    title="Receive Company In-Transit into Stock or Clear"
                                  >
                                    Receive
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          {(canEditPart || canDeleteParts) && (
                            <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {canEditPart && (
                                  <button
                                    type="button"
                                    onClick={() => openEditPart(p)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                                    title="Update Stock & Price"
                                  >
                                    <Edit3 className="h-3 w-3" /> Edit / Stock
                                  </button>
                                )}
                                {canDeleteParts && (
                                  <button
                                    onClick={() => onDeletePart?.(p.sku)}
                                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                                    title="Delete Part"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={partsPage.page}
              totalPages={partsPage.totalPages}
              totalItems={partsPage.totalItems}
              pageSize={50}
              onPageChange={partsPage.setPage}
            />
          </Card>
        </>
      ) : (
        /* Inter-Branch Transfers */
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ArrowRightLeft className="h-4 w-4 text-emerald-700" />
              4-Step Inter-Branch Transfer (IBT) Log ({filteredTransfers.length})
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {['ALL', 'In-Transit', 'Verified', ...(isOwner ? ['Shortage Flagged'] : [])].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTransferFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    transferFilter === st ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {transfersPage.paginatedItems.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">No transfers found for selected filter.</div>
            ) : (
              transfersPage.paginatedItems.map((tr) => {
                const itemsList = Array.isArray(tr.items) && tr.items.length > 0 ? tr.items : [];
                const isMulti = itemsList.length > 1;
                return (
                  <div key={tr.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">{tr.id}</span>
                        {tr.batchId && <Badge tone="slate">Challan: {tr.batchId}</Badge>}
                        <Badge tone="blue">From: {tr.fromBranch} → To: {tr.toBranch}</Badge>
                        {isMulti && <Badge tone="violet">{itemsList.length} Spare Parts</Badge>}
                        {tr.status === 'In-Transit' && <Badge tone="amber">In-Transit</Badge>}
                        {tr.status === 'Verified' && <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Verified</Badge>}
                        {isOwner && tr.status === 'Shortage Flagged' && <Badge tone="red"><AlertTriangle className="h-3 w-3" /> Shortage Flagged</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {isMulti ? `${itemsList.length} Spare Parts in 1 Transit Bill` : tr.partName}{' '}
                          {!isMulti && <span className="text-slate-500 font-normal">({tr.sku})</span>}
                        </p>
                        {isMulti && (
                          <button
                            type="button"
                            onClick={() => setViewTransferTarget(tr)}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                          >
                            <Eye className="h-3 w-3" /> View {itemsList.length} Items
                          </button>
                        )}
                      </div>
                      {isMulti && itemsList.length <= 5 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {itemsList.map((it, idx) => (
                            <span key={`${it.sku}-${idx}`} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              <span className="font-mono font-bold text-slate-900">{it.sku}</span> {it.partName} × <strong>{it.qtyDispatched}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-slate-500">
                        Total Dispatched: <strong>{tr.qtyDispatched} pcs</strong> · Received: <strong>{tr.qtyReceived ?? 'Pending'}</strong> · {tr.note}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {tr.status === 'In-Transit' && (
                        canVerifyTransfer(tr) ? (
                          <button
                            onClick={() => openReceive(tr)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <PackageCheck className="h-4 w-4" /> Verify Receipt ({tr.fromBranch} → {tr.toBranch})
                          </button>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800"
                            title={`Jo bhejega wo verify nahi kar sakta — sirf ${tr.toBranch} branch verify karega`}
                          >
                            Pending Verification at {tr.toBranch}
                          </span>
                        )
                      )}
                      {canDeleteParts && (
                        <div className="border-l border-slate-200 pl-2">
                          <button
                            onClick={() => onDeleteTransfer?.(tr.id)}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100"
                            title="Delete Transfer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <PaginationBar
            page={transfersPage.page}
            totalPages={transfersPage.totalPages}
            totalItems={transfersPage.totalItems}
            pageSize={50}
            onPageChange={transfersPage.setPage}
          />
        </Card>
      )}

      {/* Add Spare Part Modal */}
      <Modal
        open={showAddPart}
        onClose={() => setShowAddPart(false)}
        title="Add New Spare Part"
        subtitle="Add new Parts Number, HSN Code, 3-branch opening stock, min selling price & MRP."
      >
        <form onSubmit={handleCreatePart} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">
            Parts Number *
            <input required value={partForm.sku} onChange={(e) => setPartForm({ ...partForm, sku: e.target.value.toUpperCase() })} placeholder="e.g. RE504836 / PRT-109" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            HSN Code *
            <input required value={partForm.hsnCode} onChange={(e) => setPartForm({ ...partForm, hsnCode: e.target.value.toUpperCase() })} placeholder="e.g. 84212300" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Spare Part Name *
            <input required value={partForm.name} onChange={(e) => setPartForm({ ...partForm, name: e.target.value })} placeholder="e.g. Hydraulic Oil Filter OEM" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Category
            <select value={partForm.category} onChange={(e) => setPartForm({ ...partForm, category: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>General</option>
              <option>Transmission</option>
              <option>Electrical</option>
              <option>Lubricants</option>
              <option>Fuel System</option>
              <option>Hydraulics</option>
              <option>Filters</option>
              <option>Implements</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Purchase Cost (₹)
            <input type="number" min="0" value={partForm.purchaseCost} onChange={(e) => setPartForm({ ...partForm, purchaseCost: e.target.value })} placeholder="e.g. 600" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Min Selling Price (₹) *
            <input type="number" min="1" required value={partForm.minSellingPrice} onChange={(e) => setPartForm({ ...partForm, minSellingPrice: e.target.value })} placeholder="e.g. 800" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            MRP (₹) *
            <input type="number" min="1" required value={partForm.mrp} onChange={(e) => setPartForm({ ...partForm, mrp: e.target.value })} placeholder="e.g. 920" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Main HQ Opening Stock
            <input type="number" min="0" value={partForm.stockHQ} onChange={(e) => setPartForm({ ...partForm, stockHQ: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Branch 1 Stock
            <input type="number" min="0" value={partForm.stockB1} onChange={(e) => setPartForm({ ...partForm, stockB1: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Branch 2 Stock
            <input type="number" min="0" value={partForm.stockB2} onChange={(e) => setPartForm({ ...partForm, stockB2: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={partForm.highValue} onChange={(e) => setPartForm({ ...partForm, highValue: e.target.checked })} />
            High-Value Part (Requires Old-Part Surrender in Workshop)
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddPart(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white">Save Spare Part</button>
          </div>
        </form>
      </Modal>

      {/* Wide Multi-Part Dispatch Modal (Supports 50+ individual parts in a single dispatch challan) */}
      <Modal
        open={showTransfer}
        onClose={() => setShowTransfer(false)}
        size="max-w-5xl"
        title="Dispatch Spare Parts (From → To) — Multi-Item Challan"
        subtitle="Ek hi dispatch bill me 50+ individual spare parts add karein. Submit par stock match karne ke liye confirmation popup khulega."
      >
        <form onSubmit={handleOpenTransferConfirm} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-slate-700">
              From Branch (Sender) *
              <select
                value={tForm.fromBranch}
                onChange={(e) => {
                  const newFrom = e.target.value;
                  const newTo = tForm.toBranch === newFrom ? (newFrom === 'HQ' ? 'B1' : 'HQ') : tForm.toBranch;
                  setDispatchError('');
                  setTForm({ ...tForm, fromBranch: newFrom, toBranch: newTo });
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              >
                <option value="HQ">Main HQ (Hazaribagh)</option>
                <option value="B1">Branch 1 (Barkagaon)</option>
                <option value="B2">Branch 2 (Chatra)</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              To Branch (Receiver) *
              <select
                value={tForm.toBranch}
                onChange={(e) => {
                  setDispatchError('');
                  setTForm({ ...tForm, toBranch: e.target.value });
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              >
                <option value="HQ" disabled={tForm.fromBranch === 'HQ'}>Main HQ (Hazaribagh)</option>
                <option value="B1" disabled={tForm.fromBranch === 'B1'}>Branch 1 (Barkagaon)</option>
                <option value="B2" disabled={tForm.fromBranch === 'B2'}>Branch 2 (Chatra)</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Note / Challan Ref
              <input
                value={tForm.note}
                onChange={(e) => setTForm({ ...tForm, note: e.target.value })}
                placeholder="Branch requirement / Vehicle / Job ref"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </label>
          </div>

          {/* Add Part Row */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800">
              <span>Search & Add Spare Part to Dispatch List ({dispatchItems.length} added)</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-emerald-700 border border-emerald-200">
                Selected {tForm.fromBranch} Stock: {availableFromStock} pcs
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12 items-end">
              <div className="md:col-span-4 relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={dispatchPartSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDispatchPartSearch(val);
                    const matches = parts.filter((p) => `${p.sku} ${p.hsnCode || ''} ${p.name} ${p.category}`.toLowerCase().includes(val.toLowerCase().trim()));
                    if (matches.length > 0 && !matches.some((m) => m.sku === tForm.sku)) {
                      setTForm((prev) => ({ ...prev, sku: matches[0].sku }));
                    }
                  }}
                  placeholder="Filter by Parts No, HSN or Name..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <div className="md:col-span-5">
                <select
                  value={effectiveDispatchSku}
                  onChange={(e) => setTForm({ ...tForm, sku: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  {dispatchFilteredParts.length === 0 ? (
                    <option value="">No matching parts</option>
                  ) : (
                    dispatchFilteredParts.slice(0, 350).map((p) => (
                      <option key={p.sku} value={p.sku}>
                        [{p.sku}{p.hsnCode ? ` · ${p.hsnCode}` : ''}] {p.name} — {tForm.fromBranch}: {p.stock?.[tForm.fromBranch] ?? 0} pcs
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="md:col-span-1">
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, availableFromStock)}
                  value={tForm.qty}
                  onChange={(e) => setTForm({ ...tForm, qty: Number(e.target.value) })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDispatchItem();
                    }
                  }}
                  title="Dispatch Quantity"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-center"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddDispatchItem}
                  disabled={!selectedDispatchPart || availableFromStock < 1}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Part
                </button>
              </div>
            </div>
            {dispatchFilteredParts.length > 350 && (
              <div className="text-[11px] text-slate-500">
                Showing first 350 of {dispatchFilteredParts.length} matches — search box me Parts No / Name likh kar filter karein.
              </div>
            )}
          </div>

          {dispatchError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
              {dispatchError}
            </div>
          )}

          {/* Added Parts Table (Designed cleanly for 50+ items) */}
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="text-xs font-bold text-slate-800">
                Dispatch Bill Items List ({dispatchReviewItems.length} parts · {dispatchTotalQty} total pcs)
              </div>
              {dispatchItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setDispatchItems([]); setDispatchError(''); }}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  Clear All Items
                </button>
              )}
            </div>
            <div className="max-h-[40vh] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2 w-10">#</th>
                    <th className="px-3 py-2">Parts Number / Description</th>
                    <th className="px-3 py-2 text-center">{tForm.fromBranch} Stock</th>
                    <th className="px-3 py-2 text-center w-28">Dispatch Qty</th>
                    <th className="px-3 py-2 text-center">Balance After</th>
                    <th className="px-3 py-2 text-right w-14">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {dispatchReviewItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Upar search box se parts select karke <strong>+ Add Part</strong> dabayein (50+ parts ek hi challan me add kar sakte hain).
                      </td>
                    </tr>
                  ) : (
                    dispatchReviewItems.map((row, idx) => {
                      const isRowBad = row.qty <= 0 || row.qty > row.avail;
                      return (
                        <tr key={row.sku} className={isRowBad ? 'bg-rose-50/70' : 'hover:bg-slate-50'}>
                          <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <div className="font-mono text-[11px] font-bold text-slate-800">
                              {row.sku}
                              {row.hsnCode ? <span className="ml-1.5 text-slate-400">HSN: {row.hsnCode}</span> : null}
                            </div>
                            <div className="text-xs font-medium text-slate-700">{row.name}</div>
                          </td>
                          <td className="px-3 py-2 text-center font-bold text-slate-700">{row.avail} pcs</td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              min="1"
                              max={Math.max(1, row.avail)}
                              value={row.qty}
                              onChange={(e) => handleUpdateDispatchRowQty(row.sku, e.target.value)}
                              className={`w-20 rounded-lg border px-2 py-1 text-center text-xs font-bold ${
                                isRowBad ? 'border-rose-500 bg-rose-50 text-rose-700' : 'border-slate-300'
                              }`}
                            />
                          </td>
                          <td className={`px-3 py-2 text-center font-bold ${row.remaining < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {row.remaining} pcs
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveDispatchItem(row.sku)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              title="Remove from Dispatch List"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-600">
              Route: <strong className="text-slate-900">{BRANCH_NAMES[tForm.fromBranch]}</strong> → <strong className="text-emerald-700">{BRANCH_NAMES[tForm.toBranch]}</strong>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setShowTransfer(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">
                Cancel
              </button>
              <button
                type="submit"
                disabled={hasInvalidDispatchRow || (dispatchItems.length === 0 && availableFromStock < 1)}
                className="rounded-lg bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                Match Stock &amp; Dispatch ({dispatchReviewItems.length > 0 ? `${dispatchReviewItems.length} Parts · ${dispatchTotalQty} Pcs` : `${tForm.fromBranch} → ${tForm.toBranch}`})
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Stock Match Confirmation Popup before Final Dispatch */}
      <Modal
        open={showTransferConfirm}
        onClose={() => !dispatchSubmitting && setShowTransferConfirm(false)}
        size="max-w-4xl"
        title="Confirm Dispatch & Match Stock"
        subtitle="Final bhejne se pehle sabhi spare parts, current stock aur dispatch quantity match kar lein."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">From (Sender)</div>
              <div className="font-extrabold text-slate-900">{BRANCH_NAMES[tForm.fromBranch]}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">To (Receiver)</div>
              <div className="font-extrabold text-emerald-800">{BRANCH_NAMES[tForm.toBranch]}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Total Parts &amp; Qty</div>
              <div className="font-extrabold text-slate-900">{dispatchReviewItems.length} Parts · {dispatchTotalQty} Pcs</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Ref / Note</div>
              <div className="font-semibold text-slate-800 truncate">{tForm.note || '—'}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="max-h-[48vh] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Parts Number / Description</th>
                    <th className="px-3 py-2 text-center">Current {tForm.fromBranch} Stock</th>
                    <th className="px-3 py-2 text-center">Dispatch Qty</th>
                    <th className="px-3 py-2 text-center">Balance After Dispatch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {dispatchReviewItems.map((row, idx) => (
                    <tr key={row.sku} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] font-bold text-slate-900">{row.sku}</div>
                        <div className="text-xs text-slate-700">{row.name}</div>
                      </td>
                      <td className="px-3 py-2 text-center font-semibold text-slate-700">{row.avail} pcs</td>
                      <td className="px-3 py-2 text-center font-extrabold text-sky-700">{row.qty} pcs</td>
                      <td className="px-3 py-2 text-center font-bold text-emerald-700">{row.remaining} pcs</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={dispatchSubmitting}
              onClick={() => setShowTransferConfirm(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Cancel / Edit List
            </button>
            <button
              type="button"
              disabled={dispatchSubmitting}
              onClick={handleConfirmFinalDispatch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-800 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {dispatchSubmitting ? 'Dispatching...' : `OK — Confirm & Dispatch (${dispatchReviewItems.length} Parts)`}
            </button>
          </div>
        </div>
      </Modal>

      {/* Verify Receipt Modal (Supports both Single Part and Multi-Part Challan in 1 Transit) */}
      <Modal
        open={!!receiveTarget}
        onClose={() => { setReceiveTarget(null); setReceiveItems([]); }}
        size={receiveItems.length > 1 ? 'max-w-3xl' : 'max-w-xl'}
        title={`Verify Arrival — ${receiveTarget?.id}${receiveTarget?.batchId ? ` (${receiveTarget.batchId})` : ''}`}
        subtitle={receiveTarget ? `Transfer Route: ${BRANCH_NAMES[receiveTarget.fromBranch] || receiveTarget.fromBranch} → ${BRANCH_NAMES[receiveTarget.toBranch] || receiveTarget.toBranch}` : ''}
      >
        {receiveTarget && (
          <form onSubmit={confirmReceive} className="space-y-3">
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-1.5 text-xs text-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sky-900">From: {BRANCH_NAMES[receiveTarget.fromBranch] || receiveTarget.fromBranch}</span>
                <span className="font-bold text-emerald-800">To: {BRANCH_NAMES[receiveTarget.toBranch] || receiveTarget.toBranch}</span>
              </div>
              <div className="border-t border-sky-200/70 pt-1.5">
                {receiveItems.length > 1 ? (
                  <>
                    <strong>{receiveItems.length} Spare Parts</strong> · Total Dispatched: <strong>{receiveTarget.qtyDispatched} pcs</strong>
                  </>
                ) : (
                  <>
                    <strong>{receiveTarget.partName}</strong> ({receiveTarget.sku}) · Dispatched: <strong>{receiveTarget.qtyDispatched} pcs</strong>
                  </>
                )}
              </div>
            </div>

            {receiveItems.length > 1 ? (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="max-h-[45vh] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Parts Number / Description</th>
                        <th className="px-3 py-2 text-center">Dispatched</th>
                        <th className="px-3 py-2 text-center w-32">Received at {receiveTarget.toBranch}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {receiveItems.map((it, idx) => (
                        <tr key={`${it.sku}-${idx}`} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <div className="font-mono text-[11px] font-bold text-slate-900">{it.sku}</div>
                            <div className="text-xs text-slate-700">{it.partName}</div>
                          </td>
                          <td className="px-3 py-2 text-center font-bold text-slate-700">{it.qtyDispatched} pcs</td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              min="0"
                              max={it.qtyDispatched}
                              value={it.qtyReceived}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(it.qtyDispatched, Number(e.target.value || 0)));
                                setReceiveItems((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, qtyReceived: val } : row))
                                );
                              }}
                              className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-center text-xs font-bold"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <label className="block text-xs font-medium text-slate-700">
                Actual Physical Count Received at {receiveTarget.toBranch}
                <input type="number" min="0" max={receiveTarget.qtyDispatched} value={receiveQty} onChange={(e) => setReceiveQty(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold" />
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setReceiveTarget(null); setReceiveItems([]); }} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white">Confirm Verification</button>
            </div>
          </form>
        )}
      </Modal>

      {/* View All Parts Inside a Multi-Item Transit Challan */}
      <Modal
        open={!!viewTransferTarget}
        onClose={() => setViewTransferTarget(null)}
        size="max-w-3xl"
        title={`Transit Bill Items — ${viewTransferTarget?.id}${viewTransferTarget?.batchId ? ` (${viewTransferTarget.batchId})` : ''}`}
        subtitle={viewTransferTarget ? `${viewTransferTarget.fromBranch} → ${viewTransferTarget.toBranch} · ${viewTransferTarget.date} · ${viewTransferTarget.status}` : ''}
      >
        {viewTransferTarget && (
          <div className="space-y-3">
            <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Parts Number / Description</th>
                    <th className="px-3 py-2 text-center">Dispatched</th>
                    <th className="px-3 py-2 text-center">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(viewTransferTarget.items || []).map((it, idx) => (
                    <tr key={`${it.sku}-${idx}`}>
                      <td className="px-3 py-2 font-mono text-[11px] font-bold text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] font-bold text-slate-900">
                          {it.sku}
                          {it.hsnCode ? <span className="ml-1.5 text-slate-400">HSN: {it.hsnCode}</span> : null}
                        </div>
                        <div className="text-xs text-slate-700">{it.partName}</div>
                      </td>
                      <td className="px-3 py-2 text-center font-bold">{it.qtyDispatched} pcs</td>
                      <td className="px-3 py-2 text-center font-semibold text-emerald-700">
                        {it.qtyReceived !== null && it.qtyReceived !== undefined ? `${it.qtyReceived} pcs` : 'Pending'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-xs">
              <span>Total Parts: <strong>{(viewTransferTarget.items || []).length}</strong></span>
              <span>Total Dispatched: <strong>{viewTransferTarget.qtyDispatched} pcs</strong></span>
              <span>Status: <strong>{viewTransferTarget.status}</strong></span>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit / Add Company Stock & Price Modal (Parts Manager & Admin) */}
      <Modal
        open={!!editPartTarget}
        onClose={() => setEditPartTarget(null)}
        title={`Update Stock & Price — ${editPartTarget?.sku || ''}`}
        subtitle="Company se aaya naya stock add karein aur part ki price/MRP/HSN details update karein."
      >
        {editPartTarget && (
          <form onSubmit={handleSaveEditPart} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-700">
              Spare Part Name *
              <input
                required
                value={editPartForm.name}
                onChange={(e) => setEditPartForm({ ...editPartForm, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              HSN Code (Manual Entry)
              <input
                value={editPartForm.hsnCode || ''}
                onChange={(e) => setEditPartForm({ ...editPartForm, hsnCode: e.target.value.toUpperCase() })}
                placeholder="e.g. 84212300"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Category
              <select
                value={editPartForm.category}
                onChange={(e) => setEditPartForm({ ...editPartForm, category: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option>Parts</option>
                <option>General</option>
                <option>Transmission</option>
                <option>Electrical</option>
                <option>Lubricants</option>
                <option>Fuel System</option>
                <option>Hydraulics</option>
                <option>Filters</option>
                <option>Implements</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              MRP (₹) *
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={editPartForm.mrp}
                onChange={(e) => setEditPartForm({ ...editPartForm, mrp: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Purchase Cost / Current NDP (₹)
              <input
                type="number"
                step="0.01"
                min="0"
                value={editPartForm.purchaseCost}
                onChange={(e) => setEditPartForm({ ...editPartForm, purchaseCost: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Product Category
              <input
                value={editPartForm.productCategory || ''}
                onChange={(e) => setEditPartForm({ ...editPartForm, productCategory: e.target.value })}
                placeholder="e.g. Tractors"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              JD / Non-JD
              <select
                value={editPartForm.jdType || 'JD'}
                onChange={(e) => setEditPartForm({ ...editPartForm, jdType: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="JD">JD</option>
                <option value="Non-JD">Non-JD</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Consumable
              <select
                value={editPartForm.consumable || 'No'}
                onChange={(e) => setEditPartForm({ ...editPartForm, consumable: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-700">
              Branch Code
              <input
                value={editPartForm.branchCode || ''}
                onChange={(e) => setEditPartForm({ ...editPartForm, branchCode: e.target.value })}
                placeholder="e.g. 3P4779"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </label>
            {isOwner && (
              <label className="text-xs font-medium text-slate-700">
                Min Selling Price (₹)
                <input
                  type="number"
                  min="0"
                  value={editPartForm.minSellingPrice}
                  onChange={(e) => setEditPartForm({ ...editPartForm, minSellingPrice: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </label>
            )}
            <label className="text-xs font-medium text-slate-700">
              Supplier
              <input
                value={editPartForm.supplier}
                onChange={(e) => setEditPartForm({ ...editPartForm, supplier: e.target.value })}
                placeholder="John Deere OEM"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              Bin / Rack Location
              <input
                value={editPartForm.location}
                onChange={(e) => setEditPartForm({ ...editPartForm, location: e.target.value })}
                placeholder="Main Rack"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </label>

            <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3 text-xs font-extrabold text-emerald-900">
                + Add New Incoming Company Stock (Current stock me add hoga)
              </div>
              <label className="text-xs font-semibold text-slate-700">
                Main HQ (+ Add)
                <div className="text-[10px] text-slate-500">
                  Current: {editPartTarget.stock?.HQ || 0} → New: {(editPartTarget.stock?.HQ || 0) + Number(editPartForm.addStockHQ || 0)}
                </div>
                <input
                  type="number"
                  min="0"
                  value={editPartForm.addStockHQ}
                  onChange={(e) => setEditPartForm({ ...editPartForm, addStockHQ: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Branch 1 (+ Add)
                <div className="text-[10px] text-slate-500">
                  Current: {editPartTarget.stock?.B1 || 0} → New: {(editPartTarget.stock?.B1 || 0) + Number(editPartForm.addStockB1 || 0)}
                </div>
                <input
                  type="number"
                  min="0"
                  value={editPartForm.addStockB1}
                  onChange={(e) => setEditPartForm({ ...editPartForm, addStockB1: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Branch 2 (+ Add)
                <div className="text-[10px] text-slate-500">
                  Current: {editPartTarget.stock?.B2 || 0} → New: {(editPartTarget.stock?.B2 || 0) + Number(editPartForm.addStockB2 || 0)}
                </div>
                <input
                  type="number"
                  min="0"
                  value={editPartForm.addStockB2}
                  onChange={(e) => setEditPartForm({ ...editPartForm, addStockB2: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </label>
            </div>

            <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3 text-xs font-extrabold text-amber-900">
                Company In-Transit Pending (Company se aane wala maal — 0 ya adjust karein)
              </div>
              <label className="text-xs font-semibold text-slate-700">
                Main HQ In-Transit
                <input
                  type="number"
                  min="0"
                  value={editPartForm.inTransitHQ ?? 0}
                  onChange={(e) => setEditPartForm({ ...editPartForm, inTransitHQ: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Branch 1 In-Transit
                <input
                  type="number"
                  min="0"
                  value={editPartForm.inTransitB1 ?? 0}
                  onChange={(e) => setEditPartForm({ ...editPartForm, inTransitB1: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Branch 2 In-Transit
                <input
                  type="number"
                  min="0"
                  value={editPartForm.inTransitB2 ?? 0}
                  onChange={(e) => setEditPartForm({ ...editPartForm, inTransitB2: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </label>
            </div>

            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditPartTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">
                Update Part &amp; Stock
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Bulk Upload Spare Parts (Excel / CSV) — STRICTLY PARTS MANAGER ONLY */}
      {isPartsManager && (
        <Modal
          open={showBulkUpload}
          onClose={() => {
            if (!bulkUploading) setShowBulkUpload(false);
          }}
          title="Bulk Upload Spare Parts (Excel / CSV)"
          subtitle="1,000+ spare parts ek saath .xlsx, .xls ya .csv file se software aur MongoDB me upload karein."
        >
          <form onSubmit={handleConfirmBulkUpload} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="text-xs text-amber-950">
                <div className="font-bold">John Deere DMS Excel (.xlsx / .xls) &amp; CSV Supported</div>
                <div className="text-[11px] text-amber-800">
                  Teeno branch (<strong>Hazaribagh, Barkagaon, Chatra</strong>) ki individual stock sheet ek-ek karke upload karein — duplicate Part No ka stock sum aur Max MRP/NDP apply hoga. HSN baad me manually dal sakte hain.
                </div>
              </div>
              <button
                type="button"
                onClick={downloadPartsTemplateCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Download className="h-3.5 w-3.5" /> Download Sample CSV
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Target Office / Branch *
                <select
                  value={bulkTargetBranch}
                  onChange={async (e) => {
                    const nextBr = e.target.value;
                    setBulkTargetBranch(nextBr);
                    if (bulkFileObj) await runParseFile(bulkFileObj, nextBr);
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                >
                  <option value="AUTO">Auto-Detect from Excel Branch Name</option>
                  <option value="HQ">Main HQ (MAIN BRANCH - Hazaribagh)</option>
                  <option value="B1">Branch 1 (BARKAGAON)</option>
                  <option value="B2">Branch 2 (CHATRA)</option>
                  <option value="MULTI">Multi-Branch Sheet (HQ + B1 + B2)</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Select Excel (.xlsx / .xls) or CSV (.csv) *
                <input
                  ref={bulkFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.ods"
                  onChange={handleBulkFileChange}
                  className="mt-1.5 block w-full cursor-pointer rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-700 file:px-2.5 file:py-1 file:text-[11px] file:font-bold file:text-white hover:file:bg-emerald-800"
                />
              </label>
            </div>
            {bulkFileName && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Selected: {bulkFileName}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${bulkMode === 'add' ? 'border-emerald-500 bg-emerald-50/80 ring-1 ring-emerald-500/40' : 'border-slate-200'}`}>
                <input
                  type="radio"
                  name="bulkMode"
                  checked={bulkMode === 'add'}
                  onChange={() => setBulkMode('add')}
                  className="mt-0.5"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 font-extrabold text-slate-900">
                    <span>Naya Stock Add Karein (+)</span>
                    <Badge tone="green">Daily Use</Badge>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    Company se naya stock aaya hai: purane parts me quantity <strong>PLUS (+)</strong> hogi aur naye parts automatically add ho jayenge.
                  </div>
                </div>
              </label>
              <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${bulkMode === 'upsert' ? 'border-amber-500 bg-amber-50/80 ring-1 ring-amber-500/40' : 'border-slate-200'}`}>
                <input
                  type="radio"
                  name="bulkMode"
                  checked={bulkMode === 'upsert'}
                  onChange={() => setBulkMode('upsert')}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-slate-900">Full Branch Stock Reset (Overwrite)</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Sirf tab chunein jab branch ka poora purana stock hata kar Excel se naya total stock set karna ho.
                  </div>
                </div>
              </label>
            </div>

            {bulkParsing && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800">
                Reading Excel/CSV rows...
              </div>
            )}

            {bulkError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {bulkError}
              </div>
            )}

            {bulkParsed && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="blue">Target: {BRANCH_NAMES[bulkParsed.detectedBranch] || 'Multi-Branch'}</Badge>
                  <Badge tone="green">{bulkParsed.validItems.length.toLocaleString('en-IN')} Ready to Upload</Badge>
                  {bulkParsed.invalidRows.length > 0 && (
                    <Badge tone="red">{bulkParsed.invalidRows.length} Invalid Rows (Skipped)</Badge>
                  )}
                  {bulkParsed.duplicateCollapsed > 0 && (
                    <Badge tone="amber">{bulkParsed.duplicateCollapsed} Duplicate Parts Merged (Sum Stock + Max Rate)</Badge>
                  )}
                  <span className="text-[11px] text-slate-500">Sheet: {bulkParsed.sheetName}</span>
                </div>

                {bulkParsed.validItems.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-[11px]">
                      <thead className="border-b border-slate-200 bg-slate-100 text-[10px] font-bold uppercase text-slate-600">
                        <tr>
                          <th className="px-2.5 py-1.5">Part No</th>
                          <th className="px-2.5 py-1.5">Description</th>
                          <th className="px-2.5 py-1.5">JD / Cat</th>
                          <th className="px-2.5 py-1.5 text-center">Stock</th>
                          <th className="px-2.5 py-1.5 text-right">MRP</th>
                          <th className="px-2.5 py-1.5 text-right">Total MRP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bulkParsed.validItems.slice(0, 5).map((item) => (
                          <tr key={item.sku}>
                            <td className="px-2.5 py-1.5 font-mono font-bold text-slate-800">{item.sku}</td>
                            <td className="px-2.5 py-1.5 font-semibold text-slate-900">{item.name}</td>
                            <td className="px-2.5 py-1.5 text-slate-600">{item.jdType || item.category}</td>
                            <td className="px-2.5 py-1.5 text-center font-mono font-bold">
                              {bulkParsed.detectedBranch === 'MULTI'
                                ? `${item.stockHQ}/${item.stockB1}/${item.stockB2}`
                                : item.branchStock}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-bold">{formatINR(item.mrp)}</td>
                            <td className="px-2.5 py-1.5 text-right font-mono">{formatINR(item.totalAmountMrp)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {bulkParsed.validItems.length > 5 && (
                      <div className="border-t border-slate-100 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
                        + {(bulkParsed.validItems.length - 5).toLocaleString('en-IN')} more parts ready in file...
                      </div>
                    )}
                  </div>
                )}

                {bulkParsed.invalidRows.length > 0 && (
                  <div className="max-h-24 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50/70 p-2 text-[11px] text-rose-800">
                    {bulkParsed.invalidRows.slice(0, 5).map((err) => (
                      <div key={err.rowNumber}>
                        Row {err.rowNumber} ({err.sku}): {err.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={bulkUploading}
                onClick={() => setShowBulkUpload(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bulkParsing || bulkUploading || !bulkParsed?.validItems?.length}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {bulkUploading
                  ? 'Uploading to Software...'
                  : `Upload ${bulkParsed?.validItems?.length ? bulkParsed.validItems.length.toLocaleString('en-IN') : ''} Parts`}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Receive / Clear Company In-Transit Stock Modal */}
      <Modal
        open={!!companyTransitTarget}
        onClose={() => setCompanyTransitTarget(null)}
        title={`Company In-Transit — ${companyTransitTarget?.sku || ''}`}
        subtitle="Company (John Deere) se aane wala maal showroom me pahunchne par Stock me receive karein ya 0 karein."
      >
        {companyTransitTarget && (
          <form onSubmit={confirmReceiveCompanyTransit} className="space-y-3">
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 space-y-1">
              <div className="font-bold">{companyTransitTarget.name}</div>
              <div className="font-mono text-[11px]">
                Pending In-Transit → HQ: <strong>{companyTransitTarget.inTransit?.HQ || 0}</strong> · B1: <strong>{companyTransitTarget.inTransit?.B1 || 0}</strong> · B2: <strong>{companyTransitTarget.inTransit?.B2 || 0}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">
                Branch *
                <select
                  value={companyTransitForm.branch}
                  onChange={(e) => {
                    const br = e.target.value;
                    const maxQ = Number(companyTransitTarget.inTransit?.[br] || 0);
                    setCompanyTransitForm((f) => ({ ...f, branch: br, qtyReceived: maxQ }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
                >
                  {['HQ', 'B1', 'B2'].map((br) => (
                    <option key={br} value={br} disabled={Number(companyTransitTarget.inTransit?.[br] || 0) <= 0}>
                      {BRANCH_NAMES[br]} (Transit: {companyTransitTarget.inTransit?.[br] || 0})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-slate-700">
                Quantity *
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, Number(companyTransitTarget.inTransit?.[companyTransitForm.branch] || 1))}
                  required
                  value={companyTransitForm.qtyReceived}
                  onChange={(e) => setCompanyTransitForm((f) => ({ ...f, qtyReceived: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </label>
            </div>

            <div className="space-y-2">
              <label className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs ${companyTransitForm.addToStock ? 'border-emerald-500 bg-emerald-50/70' : 'border-slate-200'}`}>
                <input
                  type="radio"
                  name="transitAction"
                  checked={companyTransitForm.addToStock}
                  onChange={() => setCompanyTransitForm((f) => ({ ...f, addToStock: true }))}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-slate-900">Receive into Branch Stock (Recommended)</div>
                  <div className="text-[11px] text-slate-500">Maal aa gaya: In-Transit se kam hokar Stock me add ho jayega.</div>
                </div>
              </label>
              <label className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs ${!companyTransitForm.addToStock ? 'border-amber-500 bg-amber-50/70' : 'border-slate-200'}`}>
                <input
                  type="radio"
                  name="transitAction"
                  checked={!companyTransitForm.addToStock}
                  onChange={() => setCompanyTransitForm((f) => ({ ...f, addToStock: false }))}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-slate-900">Only Clear In-Transit (Stock me add mat karo)</div>
                  <div className="text-[11px] text-slate-500">Order cancel hua ya stock pehle se add hai — sirf In-Transit 0 karega.</div>
                </div>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCompanyTransitTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">
                Confirm
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
