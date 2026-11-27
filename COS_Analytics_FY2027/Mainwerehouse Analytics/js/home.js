(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  let allRows = [];
  const sum = rows => rows.reduce((a, r) => {
    ['opening', 'receipts', 'closing', 'cosQty', 'sales', 'variance'].forEach(k => a[k] += Number(r[k] || 0));
    return a;
  }, { opening: 0, receipts: 0, closing: 0, cosQty: 0, sales: 0, variance: 0 });

  function setKpis(rows) {
    const t = sum(rows);
    $('#homeOpen').textContent = COS.fmt(t.opening);
    $('#homeReceipts').textContent = COS.fmt(t.receipts);
    $('#homeClose').textContent = COS.fmt(t.closing);
    $('#homeCos').textContent = COS.fmt(t.cosQty);
    $('#homeSales').textContent = COS.fmt(t.sales);
    const v = $('#homeVariance');
    v.textContent = COS.fmt(t.variance);
    v.classList.toggle('negative', t.variance < 0);
  }

  function renderGroups() {
    const branchFilter = $('#homeBranchFilter').value;
    const rows = allRows.filter(r => !branchFilter || r.branch === branchFilter);
    const container = $('#homeGroups');
    if (!rows.length) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon">▦</div><h3>${allRows.length ? 'Nenhum resultado para este filtro' : 'Ainda não existem dados processados'}</h3><p>${allRows.length ? 'Seleciona outra filial/armazém.' : 'Descarrega os modelos Excel, preenche cada ficheiro e importa-os separadamente.'}</p>${allRows.length ? '' : '<a href="import.html" class="btn btn-primary">Ir para Importar</a>'}</div>`;
      return;
    }
    const branches = new Map();
    rows.forEach(r => {
      if (!branches.has(r.branch)) branches.set(r.branch, []);
      branches.get(r.branch).push(r);
    });
    container.innerHTML = [...branches.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([branch, branchRows], branchIndex) => {
      const bt = sum(branchRows);
      const families = new Map();
      branchRows.forEach(r => {
        if (!families.has(r.family)) families.set(r.family, []);
        families.get(r.family).push(r);
      });
      const familyHTML = [...families.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([family, familyRows]) => {
        const ft = sum(familyRows);
        const itemRows = familyRows.map(r => `<tr><td class="sku-cell">${COS.esc(r.sku)}</td><td>${COS.esc(r.description)}</td><td>${COS.fmt(r.opening)}</td><td>${COS.fmt(r.receipts)}</td><td>${COS.fmt(r.sales)}</td><td>${COS.fmt(r.theoretical)}</td><td>${COS.fmt(r.closing)}</td><td class="${r.variance < 0 ? 'negative' : r.variance > 0 ? 'positive' : ''}">${COS.fmt(r.variance)}</td><td>${COS.fmt(r.cosQty)}</td></tr>`).join('');
        return `<div class="family-block"><div class="family-head"><span><strong>${COS.esc(family)}</strong> <span class="muted-cell">· ${familyRows.length.toLocaleString()} artigos</span></span><span>Opening <b>${COS.fmt(ft.opening)}</b> &nbsp; Receipts <b>${COS.fmt(ft.receipts)}</b> &nbsp; COS <b>${COS.fmt(ft.cosQty)}</b></span></div><div class="table-wrap"><table><thead><tr><th>SKU</th><th>Descrição</th><th>Opening</th><th>Receipts</th><th>Sales</th><th>Theoretical C/S</th><th>Actual C/S</th><th>Variance</th><th>COS Qty</th></tr></thead><tbody>${itemRows}</tbody></table></div></div>`;
      }).join('');
      return `<details class="branch-card" ${branchIndex === 0 ? 'open' : ''}><summary class="branch-head"><span class="branch-title"><span class="branch-symbol">${COS.esc(branch.slice(0,2).toUpperCase())}</span><span><strong>${COS.esc(branch)}</strong><small>${branchRows.length.toLocaleString()} combinações SKU</small></span></span><span class="branch-totals"><span>Opening <b>${COS.fmt(bt.opening)}</b></span><span>Receipts <b>${COS.fmt(bt.receipts)}</b></span><span>COS Qty <b>${COS.fmt(bt.cosQty)}</b></span></span></summary><div class="branch-content">${familyHTML}</div></details>`;
    }).join('');
  }

  async function init() {
    const result = await COS.getResults();
    const statuses = await COS.getStatuses();
    const ready = COS.TYPES.filter(t => statuses[t]?.records?.length).length;
    const status = $('#homeStatus');
    if (!result?.rows?.length) {
      status.innerHTML = `<span class="status-dot"></span>${ready}/4 ficheiros importados. ${ready === 4 ? 'Processa os ficheiros na página Importar.' : 'Importa os quatro ficheiros para criar o resumo.'}`;
      $('#homeGroups').innerHTML = `<div class="empty-state"><div class="empty-icon">▦</div><h3>${ready === 4 ? 'Ficheiros prontos para processamento' : 'Ainda não existem dados processados'}</h3><p>${ready === 4 ? 'Todos os ficheiros foram carregados. Abre Importar e seleciona Processar COS.' : 'Descarrega os modelos Excel, preenche cada ficheiro e importa-os separadamente.'}</p><a href="import.html" class="btn btn-primary">Ir para Importar</a></div>`;
      return;
    }
    allRows = result.rows;
    status.innerHTML = `<span class="status-dot"></span>Último processamento: ${new Date(result.processedAt).toLocaleString('pt-PT')} · ${result.count.toLocaleString()} linhas de reconciliação`;
    setKpis(allRows);
    const branches = [...new Set(allRows.map(r => r.branch))].sort();
    $('#homeBranchFilter').innerHTML = '<option value="">Todas</option>' + branches.map(v => `<option value="${COS.esc(v)}">${COS.esc(v)}</option>`).join('');
    renderGroups();
    $('#homeBranchFilter').addEventListener('change', renderGroups);
  }
  init().catch(err => { $('#homeStatus').textContent = err.message; });
})();
