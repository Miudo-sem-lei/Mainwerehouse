(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  let allRows = [];
  const filters = { branch: '', family: '', query: '' };
  function selectedRows() {
    const q = COS.normalize(filters.query);
    return allRows.filter(r => (!filters.branch || r.branch === filters.branch) && (!filters.family || r.family === filters.family) && (!q || COS.normalize(r.sku).includes(q) || COS.normalize(r.description).includes(q)));
  }
  function render() {
    const rows = selectedRows();
    $('#detailsCount').textContent = `${rows.length.toLocaleString()} artigos`;
    $('#filterInfo').textContent = `A mostrar ${rows.length.toLocaleString()} de ${allRows.length.toLocaleString()} registos`;
    if (!rows.length) {
      $('#detailsBody').innerHTML = '<tr><td colspan="15" class="muted-cell" style="text-align:center;padding:24px">Sem registos para os filtros selecionados.</td></tr>';
      return;
    }
    $('#detailsBody').innerHTML = rows.map(r => {
      const status = Math.abs(r.variance) < 0.000001 ? '<span class="status-chip">OK</span>' : '<span class="status-chip warn">Verificar</span>';
      return `<tr><td>${COS.esc(r.branch)}</td><td>${COS.esc(r.family)}</td><td class="sku-cell">${COS.esc(r.sku)}</td><td>${COS.esc(r.description)}</td><td>${COS.fmt(r.opening)}</td><td>${COS.fmt(r.receipts)}</td><td>${COS.fmt(r.sales)}</td><td>${COS.fmt(r.theoretical)}</td><td>${COS.fmt(r.closing)}</td><td class="${r.variance < 0 ? 'negative' : r.variance > 0 ? 'positive' : ''}">${COS.fmt(r.variance)}</td><td>${COS.fmt(r.cosQty)}</td><td class="${r.cosSalesDiff < 0 ? 'negative' : r.cosSalesDiff > 0 ? 'positive' : ''}">${COS.fmt(r.cosSalesDiff)}</td><td>${COS.fmt(r.average6)}</td><td>${r.average6 ? COS.fmt(r.cover) + 'x' : '—'}</td><td>${status}</td></tr>`;
    }).join('');
  }
  function fillSelect(id, values, label) {
    const select = $(id);
    const current = select.value;
    select.innerHTML = `<option value="">${label}</option>` + [...new Set(values)].sort().map(v => `<option value="${COS.esc(v)}">${COS.esc(v)}</option>`).join('');
    select.value = current;
  }
  async function init() {
    const result = await COS.getResults();
    if (!result?.rows?.length) { $('#detailsEmpty').classList.remove('hidden'); return; }
    allRows = result.rows;
    $('#detailsContent').classList.remove('hidden');
    fillSelect('#branchFilter', allRows.map(r => r.branch), 'Todas as filiais');
    fillSelect('#familyFilter', allRows.map(r => r.family), 'Todas as famílias');
    $('#branchFilter').addEventListener('change', e => { filters.branch = e.target.value; render(); });
    $('#familyFilter').addEventListener('change', e => { filters.family = e.target.value; render(); });
    $('#searchInput').addEventListener('input', e => { filters.query = e.target.value; render(); });
    $('#exportBtn').addEventListener('click', async () => {
      try { await COS.exportExcel(); }
      catch (err) { window.alert(err.message); }
    });
    render();
  }
  init().catch(err => { $('#detailsEmpty').classList.remove('hidden'); $('#detailsEmpty').querySelector('p').textContent = err.message; });
})();
