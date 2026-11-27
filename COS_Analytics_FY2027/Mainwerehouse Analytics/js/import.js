(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const types = COS.TYPES;
  const labels = COS.LABELS;

  async function refreshImportStatus() {
    const statuses = await COS.getStatuses();
    const done = types.filter(t => statuses[t]?.records?.length).length;
    $('#importProgress').style.width = `${done / types.length * 100}%`;
    types.forEach(type => {
      const record = statuses[type];
      const card = $(`[data-card="${type}"]`);
      const check = $(`#check-${type}`);
      const state = $(`#state-${type}`);
      const step = $(`[data-step="${type}"]`);
      card.classList.toggle('loaded', !!record?.records?.length);
      check.textContent = record?.records?.length ? '✓' : '○';
      step.classList.toggle('done', !!record?.records?.length);
      if (record?.records?.length) {
        state.className = 'file-state ok';
        state.textContent = `${record.fileName} · ${record.sourceRows.toLocaleString()} linhas · ${record.records.length.toLocaleString()} combinações`;
      } else {
        state.className = 'file-state';
        state.textContent = 'Nenhum ficheiro carregado';
      }
    });
    $('#processBtn').disabled = done !== types.length;
    if (done === types.length) {
      $('#importMessage').className = 'status-message success';
      $('#importMessage').textContent = 'Os quatro ficheiros foram carregados. Podes processar o COS.';
    } else {
      $('#importMessage').className = 'status-message';
      $('#importMessage').textContent = `Ficheiros carregados: ${done}/4. Falta importar ${types.filter(t => !statuses[t]?.records?.length).map(t => labels[t]).join(', ')}.`;
    }
  }

  document.querySelectorAll('[data-template]').forEach(button => {
    button.addEventListener('click', async () => {
      try { await COS.template(button.dataset.template); }
      catch (err) { showMessage(err.message, true); }
    });
  });

  document.querySelectorAll('input[data-kind]').forEach(input => {
    input.addEventListener('change', async event => {
      const type = input.dataset.kind;
      const file = event.target.files?.[0];
      if (!file) return;
      const old = await COS.getDataset(type);
      if (old?.records?.length && !window.confirm(`Já existe um ficheiro ${labels[type]} carregado. Pretendes substituí-lo por “${file.name}”?`)) {
        input.value = '';
        return;
      }
      const state = $(`#state-${type}`);
      const card = $(`[data-card="${type}"]`);
      state.className = 'file-state';
      state.textContent = 'A ler e validar ficheiro…';
      card.classList.remove('invalid');
      input.disabled = true;
      try {
        const info = await COS.importFile(type, file);
        state.className = 'file-state ok';
        state.textContent = `${info.fileName} · ${info.sourceRows.toLocaleString()} linhas · folha: ${info.sheetName}`;
        showMessage(`${labels[type]} importado com sucesso. Foram consolidadas ${info.records.toLocaleString()} combinações por armazém e SKU.`, false, true);
      } catch (err) {
        card.classList.add('invalid');
        state.className = 'file-state error';
        state.textContent = err.message || 'Erro ao importar ficheiro.';
        showMessage(`${labels[type]}: ${err.message || 'Erro ao importar.'}`, true);
      } finally {
        input.disabled = false;
        input.value = '';
        await refreshImportStatus();
      }
    });
  });

  function showMessage(message, error = false, success = false) {
    const el = $('#importMessage');
    el.textContent = message;
    el.className = `status-message${error ? ' error' : success ? ' success' : ''}`;
  }

  $('#processBtn').addEventListener('click', async () => {
    const button = $('#processBtn');
    button.disabled = true;
    button.textContent = 'A processar…';
    try {
      const result = await COS.processAll();
      showMessage(`COS processado: ${result.count.toLocaleString()} linhas de reconciliação. A abrir o Dashboard…`, false, true);
      window.location.href = 'dashboard.html';
    } catch (err) {
      showMessage(err.message || 'Não foi possível processar os dados.', true);
      button.disabled = false;
      button.innerHTML = 'Processar COS <span>→</span>';
    }
  });

  refreshImportStatus().catch(err => showMessage(err.message, true));
})();
