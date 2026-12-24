const HEADER_ALIASES = {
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

  purchasecost: 'purchaseCost',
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

  mrp: 'mrp',
  listprice: 'mrp',
  price: 'mrp',
  maxretailprice: 'mrp',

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

  branch2openingstock: 'stockB2',
  branch2stock: 'stockB2',
  b2stock: 'stockB2',
  branch2: 'stockB2',
  b2: 'stockB2',
  stockb2: 'stockB2',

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

export function downloadPartsTemplateCsv() {
  const rows = [
    [
      'Parts Number',
      'HSN Code',
      'Spare Part Name',
      'Category',
      'Purchase Cost',
      'Min Selling Price',
      'MRP',
      'Main HQ Stock',
      'Branch 1 Stock',
      'Branch 2 Stock',
      'High Value',
      'Location',
      'Supplier',
    ],
    [
      'RE504836',
      '84212300',
      'Hydraulic Oil Filter OEM',
      'Filters',
      '600',
      '800',
      '920',
      '12',
      '4',
      '4',
      'No',
      'Main Rack A1',
      'John Deere OEM',
    ],
    [
      'SJ11792',
      '84831099',
      'PTO Drive Shaft Heavy Duty',
      'Transmission',
      '4200',
      '5100',
      '5850',
      '5',
      '2',
      '2',
      'Yes',
      'Rack B2',
      'John Deere OEM',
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

export async function parsePartsSpreadsheetFile(file) {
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

  // Find the header row (first row with >= 2 non-empty cells)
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
  if (!mappedFields.has('sku') || !mappedFields.has('hsnCode') || !mappedFields.has('name')) {
    throw new Error(
      'Required columns missing! File me "Parts Number", "HSN Code" aur "Spare Part Name" columns hona zaroori hai (Download Sample CSV dekhein).'
    );
  }

  const dedupMap = new Map();
  const invalidRows = [];
  let totalRows = 0;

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
    const mrp = parseNumber(record.mrp, 0);
    const minSellRaw = parseNumber(record.minSellingPrice, 0);
    const minSellingPrice = minSellRaw > 0 ? minSellRaw : mrp;
    const purchaseCostRaw = parseNumber(record.purchaseCost, 0);
    const purchaseCost = purchaseCostRaw > 0 ? purchaseCostRaw : Math.round(minSellingPrice * 0.8);

    const missing = [];
    if (!sku) missing.push('Parts Number');
    if (!hsnCode) missing.push('HSN Code');
    if (!name) missing.push('Spare Part Name');
    if (mrp <= 0) missing.push('MRP (> 0)');

    if (missing.length > 0) {
      invalidRows.push({
        rowNumber: r + 1,
        sku: sku || '—',
        name: name || '—',
        reason: `Missing/Invalid: ${missing.join(', ')}`,
      });
      continue;
    }

    dedupMap.set(sku, {
      sku,
      hsnCode,
      name,
      category: String(record.category ?? '').trim() || 'General',
      purchaseCost: Math.max(0, Math.round(purchaseCost)),
      minSellingPrice: Math.max(0, Math.round(minSellingPrice)),
      mrp: Math.max(0, Math.round(mrp)),
      stockHQ: Math.max(0, Math.round(parseNumber(record.stockHQ, 0))),
      stockB1: Math.max(0, Math.round(parseNumber(record.stockB1, 0))),
      stockB2: Math.max(0, Math.round(parseNumber(record.stockB2, 0))),
      highValue: parseBoolean(record.highValue),
      location: String(record.location ?? '').trim(),
      supplier: String(record.supplier ?? '').trim(),
    });
  }

  const validItems = Array.from(dedupMap.values());
  if (validItems.length === 0 && invalidRows.length === 0) {
    throw new Error('File me koi parts data row nahi mili.');
  }

  return {
    sheetName,
    totalRows,
    validItems,
    invalidRows,
    duplicateCollapsed: totalRows - invalidRows.length - validItems.length,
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
      'Parts Number': p.sku || '',
      'HSN Code': p.hsnCode || '',
      'Spare Part Name': p.name || '',
      Category: p.category || 'General',
    };
    if (canSeeCost) row['Purchase Cost'] = Number(p.purchaseCost || 0);
    if (canSeeMinSell) row['Min Selling Price'] = Number(p.minSellingPrice || 0);
    row['MRP'] = Number(p.mrp || 0);
    row['Main HQ Stock'] = hq;
    if (canSeePh) row['Main HQ PH'] = Number(p.ph?.HQ ?? hq);
    row['Branch 1 Stock'] = b1;
    if (canSeePh) row['Branch 1 PH'] = Number(p.ph?.B1 ?? b1);
    row['Branch 2 Stock'] = b2;
    if (canSeePh) row['Branch 2 PH'] = Number(p.ph?.B2 ?? b2);
    row['Total Stock'] = hq + b1 + b2;
    row['In-Transit'] = inTrans;
    row['High Value'] = p.highValue ? 'Yes' : 'No';
    row['Location'] = p.location || '';
    row['Supplier'] = p.supplier || '';
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const headers = Object.keys(rows[0] || { 'Parts Number': '' });
  ws['!cols'] = headers.map((h) => ({
    wch: h === 'Spare Part Name' ? 34 : h.includes('Stock') || h.includes('Price') ? 16 : 14,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Full Stock');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `jai_kisan_full_stock_${today}.xlsx`);
  return rows.length;
}

