const HEADER_ALIASES = {
  branchcode: 'branchCode',
  branchco: 'branchCode',

  branchsapcode: 'branchSapCode',
  branchsap: 'branchSapCode',
  branchsa: 'branchSapCode',
  sapcode: 'branchSapCode',

  branchname: 'branchName',

  productcategory: 'productCategory',
  productca: 'productCategory',

  partsnumber: 'sku',
  partnumber: 'sku',
  partno: 'sku',
  partsno: 'sku',
  sku: 'sku',
  partsku: 'sku',
  itemcode: 'sku',
  code: 'sku',

  hsncode: 'hsnCode',
  hsn: 'hsnCode',
  hsnsac: 'hsnCode',
  sac: 'hsnCode',

  partdescription: 'name',
  sparepartname: 'name',
  partname: 'name',
  name: 'name',
  itemname: 'name',
  productname: 'name',
  description: 'name',
  particulars: 'name',

  category: 'category',
  group: 'category',
  partcategory: 'category',

  jdnonjd: 'jdType',
  jdtype: 'jdType',
  jd: 'jdType',

  consumable: 'consumable',

  instock: 'inStock',
  stock: 'inStock',
  qty: 'inStock',
  closingstock: 'inStock',
  availablestock: 'inStock',
  availableqty: 'inStock',
  balqty: 'inStock',
  balanceqty: 'inStock',
  currentstock: 'inStock',
  quantity: 'inStock',
  totalstock: 'inStock',
  physicalstock: 'inStock',
  onhand: 'inStock',

  intransit: 'inTransit',
  transit: 'inTransit',

  purchasecost: 'purchaseCost',
  ratendp: 'purchaseCost',
  ndp: 'purchaseCost',
  ndprate: 'purchaseCost',
  cost: 'purchaseCost',
  costprice: 'purchaseCost',
  buyingprice: 'purchaseCost',
  purchaserate: 'purchaseCost',

  minsellingprice: 'minSellingPrice',
  minprice: 'minSellingPrice',
  minsell: 'minSellingPrice',
  minrate: 'minSellingPrice',
  minimumsellingprice: 'minSellingPrice',
  sellingprice: 'minSellingPrice',

  ratemrp: 'mrp',
  mrp: 'mrp',
  listprice: 'mrp',
  price: 'mrp',
  maxretailprice: 'mrp',

  totalamountndp: 'totalAmountNdp',
  totalndp: 'totalAmountNdp',
  amountndp: 'totalAmountNdp',

  totalamountmrp: 'totalAmountMrp',
  totalmrp: 'totalAmountMrp',
  amountmrp: 'totalAmountMrp',

  mainhqopeningstock: 'stockHQ',
  mainhqstock: 'stockHQ',
  hqopeningstock: 'stockHQ',
  hqstock: 'stockHQ',
  mainhq: 'stockHQ',
  hq: 'stockHQ',
  stockhq: 'stockHQ',
  openingstock: 'stockHQ',

  branch1openingstock: 'stockB1',
  branch1stock: 'stockB1',
  b1stock: 'stockB1',
  branch1: 'stockB1',
  b1: 'stockB1',
  stockb1: 'stockB1',
  barkagaonstock: 'stockB1',

  branch2openingstock: 'stockB2',
  branch2stock: 'stockB2',
  b2stock: 'stockB2',
  branch2: 'stockB2',
  b2: 'stockB2',
  stockb2: 'stockB2',
  chatrastock: 'stockB2',

  highvalue: 'highValue',
  highvaluepart: 'highValue',
  oldpartlock: 'highValue',

  location: 'location',
  bin: 'location',
  rack: 'location',
  binrack: 'location',

  supplier: 'supplier',
  vendor: 'supplier',
};

function normalizeHeader(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function parseNumber(val, fallback = 0) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const cleaned = String(val ?? '')
    .replace(/[₹,\s]/g, '')
    .trim();
  if (!cleaned) return fallback;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function parseBoolean(val) {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '')
    .trim()
    .toLowerCase();
  return ['true', 'yes', 'y', '1', 'high'].includes(s);
}

export function detectBranchKeyFromName(branchName) {
  const s = String(branchName || '').toLowerCase();
  if (!s) return null;
  if (s.includes('barkagaon') || s.includes('branch 1') || s.includes('branch1')) return 'B1';
  if (s.includes('chatra') || s.includes('branch 2') || s.includes('branch2')) return 'B2';
  if (s.includes('hazaribagh') || s.includes('main branch') || s.includes('main office') || s.includes('main hq') || s === 'hq') {
    return 'HQ';
  }
  return null;
}

export function downloadPartsTemplateCsv() {
  const rows = [
    [
      'Branch Code',
      'Branch SAP Code',
      'Branch Name',
      'Product Category',
      'Category',
      'Part No',
      'Part Description',
      'JD / Non-JD',
      'Consumable',
      'In Stock',
      'In Transit',
      'Rate (MRP)',
      'Rate (NDP)',
      'Total Amount (NDP)',
      'Total Amount (MRP)',
      'HSN Code',
    ],
    [
      '3P4779',
      '10096355',
      'MAIN BRANCH - Hazaribagh',
      'Tractors',
      'Parts',
      '11M7009',
      'PIN, COTTER',
      'JD',
      'No',
      '107',
      '0',
      '2',
      '0.6',
      '64.2',
      '214',
      '',
    ],
    [
      '3P4779',
      '10096355',
      'MAIN BRANCH - Hazaribagh',
      'Tractors',
      'Parts',
      '12M6601',
      'WASHER, METALLIC, CONIC',
      'JD',
      'No',
      '18',
      '0',
      '20',
      '13',
      '234',
      '360',
      '',
    ],
  ];
  const csv = rows
    .map((r) =>
      r
        .map((cell) => {
          const s = String(cell ?? '');
          return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    )
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'jai_kisan_parts_template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parsePartsSpreadsheetFile(file, forcedBranch = 'AUTO') {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // .xlsx / .ods
  const isOle2 = bytes[0] === 0xd0 && bytes[1] === 0xcf; // .xls
  const isCsvName = String(file?.name || '').toLowerCase().endsWith('.csv');

  const workbook =
    isCsvName || (!isZip && !isOle2)
      ? XLSX.read(new TextDecoder('utf-8').decode(bytes), { type: 'string' })
      : XLSX.read(buf, { type: 'array' });

  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) {
    throw new Error('Spreadsheet me koi valid sheet nahi mili.');
  }
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    const row = Array.isArray(matrix[i]) ? matrix[i] : [];
    const nonEmpty = row.filter((c) => String(c ?? '').trim() !== '').length;
    if (nonEmpty >= 2) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) {
    throw new Error('File khali hai ya valid header columns nahi mile.');
  }

  const rawHeaders = matrix[headerIdx];
  const colIndexToField = {};
  rawHeaders.forEach((cell, idx) => {
    const norm = normalizeHeader(cell);
    if (HEADER_ALIASES[norm]) {
      colIndexToField[idx] = HEADER_ALIASES[norm];
    }
  });

  const mappedFields = new Set(Object.values(colIndexToField));
  if (!mappedFields.has('sku') || !mappedFields.has('name')) {
    throw new Error(
      'Required columns missing! File me "Part No / Parts Number" aur "Part Description / Spare Part Name" columns hona zaroori hai.'
    );
  }

  const hasMultiBranchCols = mappedFields.has('stockHQ') || mappedFields.has('stockB1') || mappedFields.has('stockB2');
  const hasSingleBranchStock = mappedFields.has('inStock');
  const hasPurchaseCostCol = mappedFields.has('purchaseCost');

  let detectedBranch = null;
  if (forcedBranch && forcedBranch !== 'AUTO') {
    detectedBranch = forcedBranch;
  } else if (hasSingleBranchStock && !hasMultiBranchCols) {
    for (let r = headerIdx + 1; r < Math.min(matrix.length, headerIdx + 25); r += 1) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      for (const [idxStr, field] of Object.entries(colIndexToField)) {
        if (field === 'branchName') {
          const found = detectBranchKeyFromName(row[Number(idxStr)]);
          if (found) {
            detectedBranch = found;
            break;
          }
        }
      }
      if (detectedBranch) break;
    }
    if (!detectedBranch) detectedBranch = detectBranchKeyFromName(file?.name) || 'HQ';
  } else {
    detectedBranch = 'MULTI';
  }

  const dedupMap = new Map();
  const invalidRows = [];
  let totalRows = 0;
  let duplicateMergedCount = 0;

  for (let r = headerIdx + 1; r < matrix.length; r += 1) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const hasData = row.some((c) => String(c ?? '').trim() !== '');
    if (!hasData) continue;
    totalRows += 1;

    const record = {};
    Object.entries(colIndexToField).forEach(([idxStr, field]) => {
      record[field] = row[Number(idxStr)];
    });

    const sku = String(record.sku ?? '').toUpperCase().trim();
    const hsnCode = String(record.hsnCode ?? '').toUpperCase().trim();
    const name = String(record.name ?? '').trim();

    if (!sku || !name) {
      const missing = [];
      if (!sku) missing.push('Part No / Parts Number');
      if (!name) missing.push('Part Description / Name');
      invalidRows.push({
        rowNumber: r + 1,
        sku: sku || '—',
        name: name || '—',
        reason: `Missing: ${missing.join(', ')}`,
      });
      continue;
    }

    const mrp = Math.max(0, round2(parseNumber(record.mrp, 0)));
    const minSellRaw = Math.max(0, round2(parseNumber(record.minSellingPrice, 0)));
    const minSellingPrice = minSellRaw > 0 ? minSellRaw : mrp;
    const ndpRaw = parseNumber(record.purchaseCost, NaN);
    const purchaseCost = hasPurchaseCostCol && Number.isFinite(ndpRaw)
      ? Math.max(0, round2(ndpRaw))
      : round2(minSellingPrice * 0.8);

    const singleInStock = Math.max(0, Math.round(parseNumber(record.inStock, 0)));
    const singleInTransit = Math.max(0, Math.round(parseNumber(record.inTransit, 0)));

    const stockHQ =
      detectedBranch === 'HQ'
        ? singleInStock
        : detectedBranch === 'MULTI'
        ? Math.max(0, Math.round(parseNumber(record.stockHQ, 0)))
        : 0;
    const stockB1 =
      detectedBranch === 'B1'
        ? singleInStock
        : detectedBranch === 'MULTI'
        ? Math.max(0, Math.round(parseNumber(record.stockB1, 0)))
        : 0;
    const stockB2 =
      detectedBranch === 'B2'
        ? singleInStock
        : detectedBranch === 'MULTI'
        ? Math.max(0, Math.round(parseNumber(record.stockB2, 0)))
        : 0;

    const totalNdpRaw = parseNumber(record.totalAmountNdp, NaN);
    const totalMrpRaw = parseNumber(record.totalAmountMrp, NaN);
    const totalAmountNdp = Number.isFinite(totalNdpRaw) ? Math.max(0, round2(totalNdpRaw)) : round2(singleInStock * purchaseCost);
    const totalAmountMrp = Number.isFinite(totalMrpRaw) ? Math.max(0, round2(totalMrpRaw)) : round2(singleInStock * mrp);

    const prev = dedupMap.get(sku);
    if (prev) {
      duplicateMergedCount += 1;
      const sumStockHQ = prev.stockHQ + stockHQ;
      const sumStockB1 = prev.stockB1 + stockB1;
      const sumStockB2 = prev.stockB2 + stockB2;
      const sumBranchStock = prev.branchStock + singleInStock;
      const sumTransit = prev.inTransit + singleInTransit;

      const maxMrp = Math.max(prev.mrp, mrp);
      const maxNdp = Math.max(prev.purchaseCost, purchaseCost);
      const maxMinSell = Math.max(prev.minSellingPrice, minSellingPrice);

      prev.stockHQ = sumStockHQ;
      prev.stockB1 = sumStockB1;
      prev.stockB2 = sumStockB2;
      prev.branchStock = sumBranchStock;
      prev.inTransit = sumTransit;
      prev.mrp = maxMrp;
      prev.purchaseCost = maxNdp;
      prev.minSellingPrice = maxMinSell > 0 ? maxMinSell : maxMrp;
      // Rule: Recalculate Total Amount (MRP & NDP) using Maximum Rate x Summed Stock
      prev.totalAmountMrp = round2((detectedBranch === 'MULTI' ? sumStockHQ + sumStockB1 + sumStockB2 : sumBranchStock) * maxMrp);
      prev.totalAmountNdp = round2((detectedBranch === 'MULTI' ? sumStockHQ + sumStockB1 + sumStockB2 : sumBranchStock) * maxNdp);
      if (hsnCode && !prev.hsnCode) prev.hsnCode = hsnCode;
      if (record.productCategory && !prev.productCategory) prev.productCategory = String(record.productCategory).trim();
      if (record.jdType && !prev.jdType) prev.jdType = String(record.jdType).trim();
      if (record.consumable && !prev.consumable) prev.consumable = String(record.consumable).trim();
    } else {
      dedupMap.set(sku, {
        sku,
        hsnCode,
        name,
        productCategory: String(record.productCategory ?? '').trim(),
        category: String(record.category ?? '').trim() || 'Parts',
        jdType: String(record.jdType ?? '').trim(),
        consumable: String(record.consumable ?? '').trim(),
        branchCode: String(record.branchCode ?? '').trim(),
        branchSapCode: String(record.branchSapCode ?? '').trim(),
        branchName: String(record.branchName ?? '').trim(),
        purchaseCost,
        minSellingPrice,
        mrp,
        stockHQ,
        stockB1,
        stockB2,
        branchStock: singleInStock,
        inTransit: singleInTransit,
        totalAmountNdp,
        totalAmountMrp,
        highValue: parseBoolean(record.highValue),
        location: String(record.location ?? '').trim(),
        supplier: String(record.supplier ?? '').trim(),
      });
    }
  }

  const validItems = Array.from(dedupMap.values());
  if (validItems.length === 0 && invalidRows.length === 0) {
    throw new Error('File me koi parts data row nahi mili.');
  }

  return {
    sheetName,
    detectedBranch,
    totalRows,
    validItems,
    invalidRows,
    duplicateCollapsed: duplicateMergedCount,
  };
}

export async function exportPartsStockExcel(parts, role) {
  const XLSX = await import('xlsx');
  const canSeeCost = role === 'owner' || role === 'accountant';
  const canSeeMinSell = ['owner', 'accountant', 'manager'].includes(role);
  const canSeePh = ['owner', 'accountant', 'manager'].includes(role);

  const rows = (parts || []).map((p) => {
    const hq = Number(p.stock?.HQ || 0);
    const b1 = Number(p.stock?.B1 || 0);
    const b2 = Number(p.stock?.B2 || 0);
    const inTrans = Number(p.inTransit?.HQ || 0) + Number(p.inTransit?.B1 || 0) + Number(p.inTransit?.B2 || 0);

    const row = {
      'Branch Code': p.branchCode || '',
      'Parts Number': p.sku || '',
      'HSN Code': p.hsnCode || '',
      'Spare Part Name': p.name || '',
      'Product Category': p.productCategory || '',
      Category: p.category || 'General',
      'JD / Non-JD': p.jdType || '',
      Consumable: p.consumable || '',
    };
    if (canSeeCost) row['Rate (NDP) / Purchase Cost'] = Number(p.purchaseCost || 0);
    if (canSeeMinSell) row['Min Selling Price'] = Number(p.minSellingPrice || 0);
    row['Rate (MRP)'] = Number(p.mrp || 0);
    row['Main HQ (Hazaribagh) Stock'] = hq;
    if (canSeePh) row['Main HQ PH'] = Number(p.ph?.HQ ?? hq);
    row['Branch 1 (Barkagaon) Stock'] = b1;
    if (canSeePh) row['Branch 1 PH'] = Number(p.ph?.B1 ?? b1);
    row['Branch 2 (Chatra) Stock'] = b2;
    if (canSeePh) row['Branch 2 PH'] = Number(p.ph?.B2 ?? b2);
    row['Total Stock'] = hq + b1 + b2;
    row['In-Transit'] = inTrans;
    row['Total Amount (MRP)'] = round2((hq + b1 + b2) * Number(p.mrp || 0));
    if (canSeeCost) row['Total Amount (NDP)'] = round2((hq + b1 + b2) * Number(p.purchaseCost || 0));
    row['High Value'] = p.highValue ? 'Yes' : 'No';
    row['Location'] = p.location || '';
    row['Supplier'] = p.supplier || '';
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const headers = Object.keys(rows[0] || { 'Parts Number': '' });
  ws['!cols'] = headers.map((h) => ({
    wch: h === 'Spare Part Name' ? 34 : h.includes('Stock') || h.includes('Amount') ? 18 : 14,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Full Stock');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `jai_kisan_full_stock_${today}.xlsx`);
  return rows.length;
}
