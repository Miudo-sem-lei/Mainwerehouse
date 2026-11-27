/* COS Analytics FY 2027 - shared data, formula and export layer */
(() => {
  'use strict';

  const DB_NAME = 'irvines-cos-analytics-fy2027';
  const DB_VERSION = 1;
  const TYPES = ['open', 'receipts', 'close', 'sales'];
  const LABELS = { open: 'Open Balance', receipts: 'Receipts', close: 'Close Balance', sales: 'Sales' };
  const PREFERRED_SHEETS = { open: ['OPEN BALL', 'OPEN BALANCE'], receipts: ['RECIPIENTS', 'RECEIPTS'], close: ['CLOSE BALL', 'CLOSE BALANCE'], sales: ['SALES'] };
  let dbPromise;

  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanText = value => String(value ?? '').trim();
  const safeNumber = value => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (value === null || value === undefined || value === '') return 0;
    let s = String(value).trim().replace(/\s/g, '');
    if (!s) return 0;
    if (s.includes(',') && s.includes('.')) {
      s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (s.includes(',')) {
      s = s.replace(',', '.');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  };
  const fmt = (value, digits = 2) => Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: digits });
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const isTotalLabel = value => /^(grand total|total geral|total|subtotal|\(blank\))$/i.test(cleanText(value));

  function openDB() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('Este navegador não suporta armazenamento local IndexedDB.'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('datasets')) db.createObjectStore('datasets', { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Não foi possível abrir a base de dados local.'));
      });
    }
    return dbPromise;
  }

  async function dbGet(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('datasets', 'readonly');
      const req = tx.objectStore('datasets').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(value, invalidateResults = false) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('datasets', 'readwrite');
      const store = tx.objectStore('datasets');
      store.put(value);
      if (invalidateResults) store.delete('results');
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Falha ao guardar os dados.'));
      tx.onabort = () => reject(tx.error || new Error('Gravação cancelada.'));
    });
  }

  async function getDataset(type) { return dbGet(type); }
  async function getResults() { return dbGet('results'); }
  async function getStatuses() {
    const out = {};
    for (const type of TYPES) out[type] = await getDataset(type);
    return out;
  }

  function findIndex(headers, aliases) {
    const normalized = headers.map(normalize);
    for (const alias of aliases) {
      const ix = normalized.indexOf(normalize(alias));
      if (ix >= 0) return ix;
    }
    return -1;
  }

  function getColumnIndexes(headers, type) {
    const skuAliases = type === 'sales' ? ['Cod', 'Código', 'Artigo', 'SKU', 'Item'] : ['Artigo', 'Cod', 'Código', 'SKU', 'Item'];
    const qtyAliases = type === 'open' || type === 'close' ? ['Stock', 'Quantidade', 'Qtd'] : type === 'receipts' ? ['Qtd. Mov.', 'Quantidade Mov.', 'Quantidade', 'Qtd'] : ['Quantidade', 'Qtd', 'Qtd. Mov.'];
    const descAliases = type === 'sales' ? ['Artigo', 'Descrição', 'Descricao', 'Produto'] : ['Descrição', 'Descricao', 'Produto', 'Artigo'];
    return {
      sku: findIndex(headers, skuAliases),
      qty: findIndex(headers, qtyAliases),
      branch: findIndex(headers, ['Armazém', 'Armazem', 'Arm.', 'Arm', 'Filial', 'Branch', 'Warehouse', 'Store']),
      family: findIndex(headers, ['Família', 'Familia', 'Family', 'Product Family']),
      description: findIndex(headers, descAliases),
      date: findIndex(headers, ['Data', 'Date'])
    };
  }

  function validHeader(headers, type) {
    const ix = getColumnIndexes(headers, type);
    return ix.sku >= 0 && ix.qty >= 0 && ix.branch >= 0;
  }

  function monthFromDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`;
    if (typeof value === 'number' && value > 20000 && value < 80000 && window.XLSX?.SSF?.parse_date_code) {
      const p = XLSX.SSF.parse_date_code(value);
      if (p && p.y && p.m) return `${p.y}-${String(p.m).padStart(2, '0')}`;
    }
    const s = cleanText(value);
    if (!s) return '';
    const iso = s.match(/(20\d{2})[-/.](\d{1,2})/);
    if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, '0')}`;
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return '';
  }

  function addMonths(month, delta) {
    const [year, mon] = month.split('-').map(Number);
    const d = new Date(Date.UTC(year, mon - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  function aggregateRows(matrix, headerRow, type) {
    const headers = matrix[headerRow] || [];
    const ix = getColumnIndexes(headers, type);
    const map = new Map();
    const ignored = new Set(['', 'undefined', 'null']);
    let validRows = 0;
    for (let r = headerRow + 1; r < matrix.length; r++) {
      const row = matrix[r] || [];
      const sku = cleanText(row[ix.sku]);
      if (ignored.has(sku.toLowerCase()) || isTotalLabel(sku)) continue;
      const qtyRaw = row[ix.qty];
      if (qtyRaw === '' || qtyRaw === null || qtyRaw === undefined) continue;
      const branchRaw = cleanText(row[ix.branch]);
      const branch = branchRaw || 'Sem armazém';
      const family = ix.family >= 0 ? cleanText(row[ix.family]) : '';
      const description = ix.description >= 0 ? cleanText(row[ix.description]) : '';
      const qty = safeNumber(qtyRaw);
      const key = `${normalize(branch)}\u001f${normalize(sku)}`;
      let item = map.get(key);
      if (!item) {
        item = { branch, sku, family, description, qty: 0, months: {} };
        map.set(key, item);
      }
      item.qty += qty;
      if (!item.family && family) item.family = family;
      if (!item.description && description) item.description = description;
      if (type === 'sales' && ix.date >= 0) {
        const month = monthFromDate(row[ix.date]);
        if (month) item.months[month] = (item.months[month] || 0) + qty;
      }
      validRows++;
    }
    return { records: [...map.values()], validRows, headerRow, headers: headers.map(cleanText) };
  }

  async function readWorkbookFile(file, type) {
    if (!window.XLSX) throw new Error('A biblioteca de leitura Excel não foi carregada. Verifica a ligação à Internet e tenta novamente.');
    const buffer = await file.arrayBuffer();
    let workbook;
    try {
      workbook = XLSX.read(buffer, { type: 'array', cellDates: true, dense: true, WTF: false });
    } catch (err) {
      throw new Error('Não foi possível abrir o ficheiro. Confirma que é um Excel ou CSV válido.');
    }
    const names = [...workbook.SheetNames];
    const preferred = PREFERRED_SHEETS[type] || [];
    names.sort((a, b) => {
      const ai = preferred.findIndex(n => normalize(n) === normalize(a));
      const bi = preferred.findIndex(n => normalize(n) === normalize(b));
      return (ai < 0 ? 100 : ai) - (bi < 0 ? 100 : bi);
    });
    let chosen = null;
    for (const name of names) {
      const sheet = workbook.Sheets[name];
      if (!sheet) continue;
      const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true, blankrows: false });
      const searchLimit = Math.min(matrix.length, 35);
      for (let h = 0; h < searchLimit; h++) {
        const headers = matrix[h] || [];
        if (validHeader(headers, type)) {
          const parsed = aggregateRows(matrix, h, type);
          if (parsed.records.length) { chosen = { ...parsed, sheetName: name }; break; }
        }
      }
      if (chosen) break;
    }
    if (!chosen) {
      const expectation = type === 'open' || type === 'close' ? 'Artigo, Armazém e Stock' : type === 'receipts' ? 'Artigo, Armazém e Qtd. Mov.' : 'Cod/Artigo, Arm. e Quantidade';
      throw new Error(`Cabeçalhos não reconhecidos. Esperava encontrar: ${expectation}. Baixa e usa o modelo desta página.`);
    }
    if (!chosen.validRows) throw new Error('O ficheiro foi lido, mas não foram encontradas linhas de dados válidas.');
    return chosen;
  }

  async function importFile(type, file) {
    if (!TYPES.includes(type)) throw new Error('Tipo de importação inválido.');
    const parsed = await readWorkbookFile(file, type);
    const saved = {
      id: type,
      label: LABELS[type],
      fileName: file.name,
      sheetName: parsed.sheetName,
      records: parsed.records,
      sourceRows: parsed.validRows,
      importedAt: new Date().toISOString()
    };
    await dbPut(saved, true);
    return { records: parsed.records.length, sourceRows: parsed.validRows, sheetName: parsed.sheetName, fileName: file.name };
  }

  function inferFamily(sku) {
    const prefix = cleanText(sku).match(/^[A-Za-z]{3,5}/);
    return prefix ? prefix[0].toUpperCase() : 'Sem família';
  }

  function calculateResults(datasets) {
    const familyBySku = new Map();
    const descriptionBySku = new Map();
    const latestMonths = new Set();
    for (const type of ['sales', 'receipts', 'open', 'close']) {
      const records = datasets[type]?.records || [];
      for (const rec of records) {
        const skuKey = normalize(rec.sku);
        if (rec.family && (!familyBySku.has(skuKey) || type === 'sales')) familyBySku.set(skuKey, rec.family);
        if (rec.description && !descriptionBySku.has(skuKey)) descriptionBySku.set(skuKey, rec.description);
        if (type === 'sales') Object.keys(rec.months || {}).forEach(m => latestMonths.add(m));
      }
    }
    const latestMonth = [...latestMonths].sort().at(-1) || '';
    const monthsInWindow = latestMonth ? Array.from({ length: 6 }, (_, i) => addMonths(latestMonth, i - 5)) : [];
    const union = new Map();
    const ensure = (rec) => {
      const branch = rec.branch || 'Sem armazém';
      const key = `${normalize(branch)}\u001f${normalize(rec.sku)}`;
      if (!union.has(key)) {
        const family = familyBySku.get(normalize(rec.sku)) || rec.family || inferFamily(rec.sku);
        union.set(key, { branch, family, sku: rec.sku, description: descriptionBySku.get(normalize(rec.sku)) || rec.description || '', opening: 0, receipts: 0, closing: 0, sales: 0, salesMonths: {} });
      }
      const item = union.get(key);
      if ((!item.family || item.family === 'Sem família') && rec.family) item.family = rec.family;
      if (!item.description && rec.description) item.description = rec.description;
      return item;
    };
    for (const type of TYPES) {
      for (const rec of (datasets[type]?.records || [])) {
        const item = ensure(rec);
        if (type === 'open') item.opening += rec.qty;
        if (type === 'receipts') item.receipts += rec.qty;
        if (type === 'close') item.closing += rec.qty;
        if (type === 'sales') {
          item.sales += rec.qty;
          Object.entries(rec.months || {}).forEach(([m, q]) => item.salesMonths[m] = (item.salesMonths[m] || 0) + q);
        }
      }
    }
    return [...union.values()].map(item => {
      const theoretical = item.opening + item.receipts - item.sales;
      const variance = item.closing - theoretical;
      const cosQty = item.opening + item.receipts - item.closing;
      const cosSalesDiff = cosQty - item.sales;
      const average6 = monthsInWindow.reduce((sum, m) => sum + (item.salesMonths[m] || 0), 0) / 6;
      const cover = average6 ? item.closing / average6 : 0;
      return {
        branch: item.branch, family: item.family || inferFamily(item.sku), sku: item.sku, description: item.description,
        opening: item.opening, receipts: item.receipts, sales: item.sales, theoretical, closing: item.closing,
        variance, cosQty, cosSalesDiff, average6, toBeReceived: 0, cover,
        state: Math.abs(variance) < 0.000001 ? 'OK' : 'Verificar'
      };
    }).sort((a, b) => a.branch.localeCompare(b.branch) || a.family.localeCompare(b.family) || a.sku.localeCompare(b.sku));
  }

  async function processAll() {
    const statuses = await getStatuses();
    const missing = TYPES.filter(type => !statuses[type]?.records?.length);
    if (missing.length) throw new Error(`Faltam ficheiros: ${missing.map(t => LABELS[t]).join(', ')}.`);
    const rows = calculateResults(statuses);
    const latestSourceDate = (() => {
      const months = new Set();
      (statuses.sales.records || []).forEach(r => Object.keys(r.months || {}).forEach(m => months.add(m)));
      return [...months].sort().at(-1) || '';
    })();
    const record = { id: 'results', rows, processedAt: new Date().toISOString(), latestSourceDate, count: rows.length };
    await dbPut(record, false);
    return record;
  }

  async function template(type) {
    if (!window.XLSX) throw new Error('A biblioteca Excel não foi carregada.');
    const configs = {
      open: { file: 'Modelo_Open_Balance.xlsx', sheet: 'OPEN BALANCE', headers: ['Artigo', 'Descrição', 'Armazém', 'Stock', 'Família'], notes: [['Campo', 'Descrição'], ['Artigo', 'Código do produto / SKU (obrigatório).'], ['Descrição', 'Descrição do produto.'], ['Armazém', 'Código do armazém; será usado como agrupador de filial.'], ['Stock', 'Quantidade de stock inicial.'], ['Família', 'Opcional; se ficar vazio, o sistema tenta obter a família a partir de Sales/Receipts ou do prefixo do SKU.']] },
      receipts: { file: 'Modelo_Receipts.xlsx', sheet: 'RECIPIENTS', headers: ['Data', 'Família', 'Artigo', 'Descrição', 'Armazém', 'Qtd. Mov.'], notes: [['Campo', 'Descrição'], ['Data', 'Data do movimento; necessária para histórico de vendas apenas no ficheiro Sales.'], ['Família', 'Família do produto (ex.: EQUI, RACA, MEDI).'], ['Artigo', 'Código do produto / SKU.'], ['Descrição', 'Descrição do produto.'], ['Armazém', 'Código do armazém.'], ['Qtd. Mov.', 'Quantidade do movimento; mantém o sinal original do movimento.']] },
      close: { file: 'Modelo_Close_Balance.xlsx', sheet: 'CLOSE BALANCE', headers: ['Artigo', 'Descrição', 'Armazém', 'Stock', 'Família'], notes: [['Campo', 'Descrição'], ['Artigo', 'Código do produto / SKU (obrigatório).'], ['Descrição', 'Descrição do produto.'], ['Armazém', 'Código do armazém; será usado como agrupador de filial.'], ['Stock', 'Quantidade de stock final.'], ['Família', 'Opcional; pode ser obtida a partir de Sales/Receipts.']] },
      sales: { file: 'Modelo_Sales.xlsx', sheet: 'SALES', headers: ['Data', 'Familia', 'Cod', 'Artigo', 'Arm.', 'Quantidade'], notes: [['Campo', 'Descrição'], ['Data', 'Data do documento / venda. Para Average Last 6 Months, inclui pelo menos os últimos seis meses.'], ['Familia', 'Família do produto.'], ['Cod', 'Código do produto / SKU.'], ['Artigo', 'Descrição do produto.'], ['Arm.', 'Código do armazém.'], ['Quantidade', 'Quantidade vendida, mantendo os sinais de devoluções/estornos.']] }
    };
    const config = configs[type];
    if (!config) throw new Error('Modelo não encontrado.');
    const wb = XLSX.utils.book_new();
    const data = XLSX.utils.aoa_to_sheet([config.headers]);
    data['!cols'] = config.headers.map(h => ({ wch: Math.max(14, Math.min(29, h.length + 8)) }));
    data['!autofilter'] = { ref: `A1:${XLSX.utils.encode_col(config.headers.length - 1)}1` };
    data['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };
    XLSX.utils.book_append_sheet(wb, data, config.sheet);
    const instructions = XLSX.utils.aoa_to_sheet([['MODELO COS ANALYTICS · FY 2027'], ['Preenche a primeira folha sem alterar os cabeçalhos. Uma linha por artigo / movimento.'], [], ...config.notes]);
    instructions['!cols'] = [{ wch: 23 }, { wch: 105 }];
    XLSX.utils.book_append_sheet(wb, instructions, 'INSTRUÇÕES');
    XLSX.writeFile(wb, config.file);
  }

  async function exportExcel() {
    if (!window.XLSX) throw new Error('A biblioteca Excel não foi carregada.');
    const result = await getResults();
    if (!result?.rows?.length) throw new Error('Não existem resultados processados para exportar.');
    const headers = ['Filial / Armazém', 'Família', 'Cod', 'Artigo', 'Opening Stock', 'Receipts', 'Sales', 'Theoretical C/S', 'Actual C/S', 'Var', 'COS Qty', 'COS vs Sales', 'Ave Last 6 Months', 'To be Received', 'Cover', 'Estado'];
    const aoa = [headers];
    result.rows.forEach(r => aoa.push([r.branch, r.family, r.sku, r.description, r.opening, r.receipts, r.sales, r.theoretical, r.closing, r.variance, r.cosQty, r.cosSalesDiff, r.average6, r.toBeReceived, r.cover, r.state]));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    result.rows.forEach((r, i) => {
      const n = i + 2;
      const setFormula = (col, formula, value) => { const addr = `${col}${n}`; ws[addr] = { t: 'n', f: formula, v: Number(value || 0) }; };
      setFormula('H', `E${n}+F${n}-G${n}`, r.theoretical);
      setFormula('J', `I${n}-H${n}`, r.variance);
      setFormula('K', `E${n}+F${n}-I${n}`, r.cosQty);
      setFormula('L', `K${n}-G${n}`, r.cosSalesDiff);
      setFormula('O', `IFERROR((I${n}+N${n})/M${n},0)`, r.cover);
    });
    ws['!cols'] = [
      { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 36 },
      ...Array.from({ length: 12 }, () => ({ wch: 16 }))
    ];
    ws['!autofilter'] = { ref: `A1:P${aoa.length}` };
    ws['!freeze'] = { xSplit: 4, ySplit: 1, topLeftCell: 'E2', activePane: 'bottomRight', state: 'frozen' };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'COS Details');
    const totals = result.rows.reduce((a, r) => {
      ['opening', 'receipts', 'sales', 'theoretical', 'closing', 'variance', 'cosQty', 'cosSalesDiff'].forEach(k => a[k] += r[k] || 0);
      return a;
    }, { opening: 0, receipts: 0, sales: 0, theoretical: 0, closing: 0, variance: 0, cosQty: 0, cosSalesDiff: 0 });
    const summary = XLSX.utils.aoa_to_sheet([
      ['COS ANALYTICS · FY 2027'], ['Último mês incluído no ficheiro Sales', result.latestSourceDate || 'Não identificado'], ['Linhas de reconciliação', result.rows.length], [],
      ['Indicador', 'Quantidade'], ['Opening Stock', totals.opening], ['Receipts', totals.receipts], ['Sales', totals.sales], ['Theoretical C/S', totals.theoretical], ['Actual C/S', totals.closing], ['Variance', totals.variance], ['COS Qty', totals.cosQty], ['COS vs Sales', totals.cosSalesDiff]
    ]);
    summary['!cols'] = [{ wch: 34 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, summary, 'Resumo');
    XLSX.writeFile(wb, 'COS_Analytics_FY2027_Resultados.xlsx');
  }

  async function totals(rows) {
    return (rows || []).reduce((a, r) => {
      ['opening', 'receipts', 'sales', 'theoretical', 'closing', 'variance', 'cosQty', 'cosSalesDiff'].forEach(k => a[k] += Number(r[k] || 0));
      return a;
    }, { opening: 0, receipts: 0, sales: 0, theoretical: 0, closing: 0, variance: 0, cosQty: 0, cosSalesDiff: 0 });
  }

  window.COS = {
    TYPES, LABELS, normalize, fmt, esc, importFile, getDataset, getResults, getStatuses, processAll, template, exportExcel, totals,
    async isReady() { const s = await getStatuses(); return TYPES.every(t => s[t]?.records?.length); },
    familySort(rows) { return [...rows].sort((a, b) => String(a.family).localeCompare(String(b.family))); }
  };
})();
