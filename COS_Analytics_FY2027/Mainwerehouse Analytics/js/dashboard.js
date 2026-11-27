(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  let branchChart = null, familyChart = null;
  const aggregate = (rows, key) => {
    const map = new Map();
    rows.forEach(r => {
      const label = r[key] || 'Sem classificação';
      if (!map.has(label)) map.set(label, { label, opening: 0, receipts: 0, sales: 0, theoretical: 0, closing: 0, variance: 0, cosQty: 0 });
      const t = map.get(label);
      ['opening', 'receipts', 'sales', 'theoretical', 'closing', 'variance', 'cosQty'].forEach(k => t[k] += Number(r[k] || 0));
    });
    return [...map.values()].sort((a,b) => a.label.localeCompare(b.label));
  };

  function renderSummary(rows) {
    const totals = rows.reduce((a,r) => {
      ['opening','receipts','sales','theoretical','closing','variance','cosQty','cosSalesDiff'].forEach(k => a[k] += r[k] || 0);
      return a;
    }, { opening:0,receipts:0,sales:0,theoretical:0,closing:0,variance:0,cosQty:0,cosSalesDiff:0 });
    const values = { dOpen: totals.opening, dReceipts: totals.receipts, dSales: totals.sales, dTheoretical: totals.theoretical, dClose: totals.closing, dVariance: totals.variance, dCos: totals.cosQty, dDiff: totals.cosSalesDiff };
    Object.entries(values).forEach(([id, value]) => { $( `#${id}` ).textContent = COS.fmt(value); });
    $('#dVariance').classList.toggle('negative', totals.variance < 0);
    $('#dDiff').classList.toggle('negative', totals.cosSalesDiff < 0);
  }

  function drawCharts(rows) {
    if (!window.Chart) return;
    if (branchChart) branchChart.destroy();
    if (familyChart) familyChart.destroy();
    const branches = aggregate(rows, 'branch');
    const families = aggregate(rows, 'family');
    branchChart = new Chart($('#branchChart'), {
      type: 'bar', data: { labels: branches.map(r => r.label), datasets: [
        { label: 'COS Qty', data: branches.map(r => r.cosQty), backgroundColor: '#1d6845', borderRadius: 5 },
        { label: 'Sales', data: branches.map(r => r.sales), backgroundColor: '#d8b568', borderRadius: 5 }
      ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 9, usePointStyle: true, font: { size: 10 } } } }, scales: { x: { grid: { display: false }, ticks: { font: { size: 9 } } }, y: { grid: { color: '#edf1ee' }, ticks: { font: { size: 9 } } } } }
    });
    familyChart = new Chart($('#familyChart'), {
      type: 'bar', data: { labels: families.map(r => r.label), datasets: [
        { label: 'Variance (Actual − Theoretical)', data: families.map(r => r.variance), backgroundColor: families.map(r => r.variance < 0 ? '#bd6661' : '#5b9a75'), borderRadius: 5 }
      ] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { color: '#edf1ee' }, ticks: { font: { size: 9 } } }, y: { grid: { display: false }, ticks: { font: { size: 9 } } } } }
    });
    $('#familySummaryBody').innerHTML = families.map(r => `<tr><td class="sku-cell">${COS.esc(r.label)}</td><td>${COS.fmt(r.opening)}</td><td>${COS.fmt(r.receipts)}</td><td>${COS.fmt(r.sales)}</td><td>${COS.fmt(r.theoretical)}</td><td>${COS.fmt(r.closing)}</td><td class="${r.variance < 0 ? 'negative' : r.variance > 0 ? 'positive' : ''}">${COS.fmt(r.variance)}</td><td>${COS.fmt(r.cosQty)}</td></tr>`).join('');
  }

  async function init() {
    const result = await COS.getResults();
    if (!result?.rows?.length) { $('#dashEmpty').classList.remove('hidden'); return; }
    $('#dashContent').classList.remove('hidden');
    $('#dashPeriod').textContent = result.latestSourceDate ? `SALES ATÉ ${result.latestSourceDate}` : 'PERÍODO NÃO IDENTIFICADO';
    renderSummary(result.rows);
    drawCharts(result.rows);
  }
  init().catch(err => { $('#dashEmpty').classList.remove('hidden'); $('#dashEmpty').querySelector('p').textContent = err.message; });
})();
