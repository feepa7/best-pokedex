import { PRESETS, STATUS_LABELS, emptyConfig, referenceConfig, validateConfig, validateWebhook, buildPayload, validateResult } from './form-contract.js';

const $ = (id) => document.getElementById(id);
const TYPE_LABELS = { text: 'Texto', number: 'Número', select: 'Seleção' };
function element(tag, properties = {}, text) {
  const node = document.createElement(tag);
  Object.assign(node, properties);
  if (text !== undefined) node.textContent = text;
  return node;
}
function showMessage(id, text = '', kind = '') {
  $(id).textContent = text;
  $(id).className = `message ${kind}`;
}

export function mountRequestBuilder({ client, refreshCollection }) {
  let userId = null;
  let epoch = 0;
  let config = emptyConfig();
  let ready = false;
  let dirty = false;
  let revision = 0;
  let saving = false;
  let sending = false;
  let activeController = null;
  let draggingId = null;

  function navigate(view) {
    const descriptions = {
      collection: ['Minha Pokédex', 'Os resultados das suas integrações, em uma coleção só sua.'],
      request: ['Solicitar Pokémon', 'Envie sua solicitação e acompanhe o retorno do workflow.'],
      builder: ['Meu formulário', 'Escolha a entrada, configure os campos e conecte seu workflow.'],
    };
    for (const button of document.querySelectorAll('[data-view]')) {
      const active = button.dataset.view === view;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    }
    for (const id of Object.keys(descriptions)) $(`view-${id}`).hidden = id !== view;
    $('page-title').replaceChildren(document.createTextNode(descriptions[view][0]), element('span', { className: 'heading-dot' }, '.'));
    $('page-subtitle').textContent = descriptions[view][1];
    $('refresh-button').hidden = view !== 'collection';
  }
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.view)));

  function updateButtons() {
    $('save-form').disabled = !ready || saving || sending;
    $('load-reference').disabled = !ready || saving || sending;
    $('webhook-url').disabled = !ready || saving || sending;
    $('submit-request').disabled = !ready || dirty || !config.fields.length || !config.webhook_url || sending || saving;
    document.querySelectorAll('.palette-item').forEach((button) => { button.disabled = !ready || saving || sending || config.fields.length >= 20; });
  }
  function edited() {
    dirty = true;
    revision++;
    showMessage('builder-message', 'Alterações não salvas. Salve a configuração antes de enviar uma solicitação.');
    showMessage('request-message', 'Há alterações no formulário. Abra Configurar formulário e salve antes de enviar.');
    $('request-result').hidden = true;
    updateButtons();
  }
  function valuesFromForm() {
    const values = Object.create(null);
    config.fields.forEach((field) => { values[field.id] = $(`request-${field.id}`)?.value ?? ''; });
    return values;
  }
  function updatePayload() {
    try {
      validateConfig(config);
      $('request-payload').textContent = JSON.stringify(buildPayload(config.fields, valuesFromForm(), 'gerado_ao_enviar'), null, 2);
    } catch (error) {
      $('request-payload').textContent = error.message;
    }
  }
  function renderRequest() {
    $('request-fields').replaceChildren();
    $('request-empty').hidden = Boolean(config.fields.length);
    $('request-form').hidden = !config.fields.length;
    for (const field of config.fields) {
      const container = element('div', { className: 'request-field' });
      const id = `request-${field.id}`;
      const label = element('label', { htmlFor: id }, field.label);
      if (field.required) label.append(element('span', { className: 'required-mark' }, '*'));
      label.append(element('span', { className: 'technical-name' }, field.key));
      let input;
      if (field.type === 'select') {
        input = element('select', { id, required: field.required });
        input.append(element('option', { value: '' }, 'Selecione…'));
        for (const option of field.options) input.append(element('option', { value: option.value }, option.label));
      } else {
        input = element('input', { id, type: field.type, required: field.required });
        if (field.type === 'number') input.step = 'any'; else input.maxLength = 2000;
      }
      input.value = field.defaultValue;
      input.addEventListener('input', updatePayload);
      container.append(label, input);
      $('request-fields').append(container);
    }
    updatePayload();
    updateButtons();
  }
  function moveField(id, targetIndex) {
    const oldIndex = config.fields.findIndex((field) => field.id === id);
    if (oldIndex < 0 || oldIndex === targetIndex || targetIndex < 0 || targetIndex >= config.fields.length) return;
    const [field] = config.fields.splice(oldIndex, 1);
    config.fields.splice(targetIndex, 0, field);
    edited();
    renderFields();
    renderRequest();
    $(`editor-${id}`)?.querySelector('button')?.focus();
  }
  function editorInput(field, property, labelText, options = {}) {
    const wrap = element('div');
    const id = `editor-${field.id}-${property}`;
    const label = element('label', { htmlFor: id }, labelText);
    const input = element('input', { id, type: 'text', maxLength: property === 'defaultValue' ? 2000 : 100, value: field[property], ...options });
    input.addEventListener('input', () => {
      field[property] = input.value;
      if (property === 'label') $(`editor-${field.id}`).querySelector('.field-title').textContent = input.value || 'Campo sem rótulo';
      edited();
      renderRequest();
    });
    wrap.append(label, input);
    return wrap;
  }
  function renderFields() {
    const container = $('builder-fields');
    container.replaceChildren();
    if (!config.fields.length) container.append(element('div', { className: 'inline-empty' }, ready ? 'Seu formulário começa aqui. Adicione campos pela lista ao lado ou carregue a referência.' : 'Aguardando a configuração do participante.'));
    config.fields.forEach((field, index) => {
      const card = element('article', { className: 'field-editor', id: `editor-${field.id}` });
      const heading = element('div', { className: 'field-heading' });
      const name = element('div', { className: 'field-name' });
      const drag = element('span', { className: 'drag-handle', draggable: true, title: 'Arraste para reordenar' }, '⠿');
      drag.setAttribute('aria-hidden', 'true');
      drag.addEventListener('dragstart', (event) => { draggingId = field.id; event.dataTransfer.setData('text/plain', field.id); event.dataTransfer.effectAllowed = 'move'; });
      drag.addEventListener('dragend', () => { draggingId = null; document.querySelectorAll('.drag-over').forEach((node) => node.classList.remove('drag-over')); });
      card.addEventListener('dragover', (event) => { if (draggingId) { event.preventDefault(); card.classList.add('drag-over'); } });
      card.addEventListener('dragleave', (event) => { if (!card.contains(event.relatedTarget)) card.classList.remove('drag-over'); });
      card.addEventListener('drop', (event) => { event.preventDefault(); card.classList.remove('drag-over'); if (draggingId) moveField(draggingId, index); draggingId = null; });
      name.append(drag, element('strong', { className: 'field-title' }, field.label));
      const actions = element('div', { className: 'field-actions' });
      for (const [text, action, disabled, label] of [
        ['↑', () => moveField(field.id, index - 1), index === 0, `Mover ${field.label} para cima`],
        ['↓', () => moveField(field.id, index + 1), index === config.fields.length - 1, `Mover ${field.label} para baixo`],
        ['×', () => { config.fields.splice(config.fields.findIndex((item) => item.id === field.id), 1); edited(); renderFields(); renderRequest(); }, false, `Remover ${field.label}`],
      ]) {
        const button = element('button', { type: 'button', className: `mini-button ${text === '×' ? 'remove-field' : ''}`, disabled }, text);
        button.setAttribute('aria-label', label);
        button.addEventListener('click', action);
        actions.append(button);
      }
      heading.append(name, actions);
      const grid = element('div', { className: 'field-editor-grid' });
      grid.append(editorInput(field, 'label', `Rótulo · ${TYPE_LABELS[field.type]}`), editorInput(field, 'key', 'Nome técnico', { maxLength: 40, spellcheck: false }), editorInput(field, 'defaultValue', 'Valor inicial (opcional)'));
      const required = element('label', { className: 'checkbox-label' });
      const checkbox = element('input', { type: 'checkbox', checked: field.required });
      checkbox.addEventListener('change', () => { field.required = checkbox.checked; edited(); renderRequest(); });
      required.append(checkbox, document.createTextNode('Campo obrigatório'));
      grid.append(required);
      card.append(heading, grid);
      if (field.type === 'select') {
        const id = `editor-${field.id}-options`;
        const label = element('label', { htmlFor: id }, 'Opções: uma por linha, no formato Rótulo | valor');
        const input = element('textarea', { id, rows: 3, spellcheck: false, maxLength: 8000, value: field.options.map((option) => `${option.label} | ${option.value}`).join('\n') });
        input.addEventListener('input', () => {
          field.options = input.value.split('\n').filter((line) => line.trim()).map((line) => {
            const parts = line.split('|');
            return { label: (parts[0] || '').trim(), value: parts.length === 2 ? (parts[1] || '').trim() : '' };
          });
          edited(); renderRequest();
        });
        card.append(label, input);
      }
      container.append(card);
    });
    updateButtons();
  }
  for (const preset of PRESETS) {
    const button = element('button', { className: 'palette-item', type: 'button', disabled: true });
    const label = element('span', {}, preset.label);
    label.append(element('small', {}, TYPE_LABELS[preset.type]));
    button.append(label, element('span', { className: 'add-sign' }, '+'));
    button.addEventListener('click', () => {
      if (!ready || config.fields.length >= 20) return;
      const field = structuredClone(preset);
      field.id = crypto.randomUUID();
      const originalKey = field.key;
      let suffix = 2;
      while (config.fields.some((item) => item.key === field.key)) field.key = `${originalKey}_${suffix++}`;
      config.fields.push(field);
      edited(); renderFields(); renderRequest();
    });
    $('field-palette').append(button);
  }
  $('webhook-url').addEventListener('input', () => { config.webhook_url = $('webhook-url').value.trim(); edited(); });
  $('load-reference').addEventListener('click', () => { $('reference-dialog').returnValue = ''; $('reference-dialog').showModal(); });
  $('reference-dialog').addEventListener('close', () => {
    if ($('reference-dialog').returnValue !== 'confirm' || !ready) return;
    const url = config.webhook_url;
    config = referenceConfig();
    config.webhook_url = url;
    edited(); renderFields(); renderRequest();
  });

  async function loadConfig() {
    if (!userId) return;
    const loadEpoch = epoch;
    ready = false;
    updateButtons();
    $('retry-form-load').hidden = true;
    showMessage('builder-message', 'Carregando configuração…');
    try {
      const { data, error } = await client.from('form_settings').select('config').eq('user_id', userId).maybeSingle();
      if (epoch !== loadEpoch) return;
      if (error) throw error;
      config = data ? structuredClone(validateConfig(data.config)) : emptyConfig();
      ready = true;
      dirty = false;
      $('webhook-url').value = config.webhook_url;
      renderFields(); renderRequest();
      showMessage('builder-message', data ? 'Configuração carregada.' : 'Adicione seus campos para montar o formulário.');
    } catch {
      if (epoch !== loadEpoch) return;
      showMessage('builder-message', 'Não foi possível carregar a configuração. Confira a conexão e se a tabela form_settings e suas permissões foram criadas no Supabase.', 'error');
      $('retry-form-load').hidden = false;
    }
  }
  $('retry-form-load').addEventListener('click', () => void loadConfig());
  $('save-form').addEventListener('click', async () => {
    if (!ready || saving || sending) return;
    const saveEpoch = epoch;
    const savedRevision = revision;
    try { validateConfig(config); } catch (error) { showMessage('builder-message', error.message, 'error'); return; }
    const snapshot = structuredClone(config);
    saving = true;
    updateButtons();
    $('save-form').textContent = 'Salvando…';
    try {
      const { error } = await client.from('form_settings').upsert({ user_id: userId, config: snapshot, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (saveEpoch !== epoch) return;
      if (error) throw error;
      dirty = revision !== savedRevision;
      if (!dirty) showMessage('request-message');
      showMessage('builder-message', dirty ? 'Configuração salva. Há novas alterações em edição que ainda precisam ser salvas.' : 'Configuração salva. Abra Solicitar Pokémon para preencher e enviar.', dirty ? '' : 'success');
    } catch {
      if (saveEpoch === epoch) showMessage('builder-message', 'Não foi possível salvar. Sua edição continua nesta página; tente novamente.', 'error');
    } finally {
      if (saveEpoch === epoch) { saving = false; $('save-form').textContent = 'Salvar configuração'; updateButtons(); }
    }
  });

  function showRawResponse(raw, status) {
    $('request-result').hidden = false;
    $('result-http').textContent = `HTTP ${status}`;
    $('result-raw').textContent = raw;
    $('result-title').textContent = 'Resposta recebida';
    $('result-message').textContent = '';
    $('result-counts').replaceChildren();
    $('result-items').replaceChildren();
    document.querySelector('.result-table-scroll').hidden = true;
  }
  function renderResult(body) {
    $('result-title').textContent = body.summary.error ? 'Solicitação com falhas' : 'Solicitação concluída';
    $('result-message').textContent = body.message;
    for (const status of Object.keys(STATUS_LABELS)) {
      const stat = element('div', { className: 'result-stat' });
      stat.append(element('strong', {}, String(body.summary[status])), element('span', {}, STATUS_LABELS[status]));
      $('result-counts').append(stat);
    }
    document.querySelector('.result-table-scroll').hidden = !body.results.length;
    for (const item of body.results) {
      const row = element('tr');
      const pokemon = [item.pokemon_id ? `#${item.pokemon_id}` : '', item.name || ''].filter(Boolean).join(' · ') || '—';
      const statusCell = element('td');
      statusCell.append(element('span', { className: `result-status ${item.status}` }, STATUS_LABELS[item.status]));
      row.append(element('td', {}, item.input), element('td', {}, pokemon), statusCell, element('td', {}, item.message));
      $('result-items').append(row);
    }
  }
  $('request-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!ready || dirty || sending || saving || !userId) return;
    let payload;
    let target;
    try {
      validateConfig(config, true);
      target = validateWebhook(config.webhook_url);
      payload = buildPayload(config.fields, valuesFromForm(), crypto.randomUUID());
    } catch (error) { showMessage('request-message', error.message, 'error'); return; }
    const sendEpoch = epoch;
    const controller = new AbortController();
    activeController = controller;
    sending = true;
    updateButtons();
    $('submit-request').textContent = 'Aguardando o Tray…';
    $('request-result').hidden = true;
    $('request-payload').textContent = JSON.stringify(payload, null, 2);
    showMessage('request-message', 'Solicitação enviada. Aguardando o resultado do workflow…');
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 120_000);
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = $('webhook-token').value.trim();
      if (token) headers['X-CSRF-TOKEN'] = token;
      const response = await fetch(target, { method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
      const raw = await response.text();
      if (sendEpoch !== epoch) return;
      showRawResponse(raw, response.status);
      let body;
      try { body = validateResult(JSON.parse(raw), payload.request_id); } catch (error) {
        $('result-message').textContent = `A resposta não segue o contrato: ${error.message}`;
        showMessage('request-message', `O workflow respondeu HTTP ${response.status}, mas o resultado não pôde ser interpretado. Consulte a resposta recebida e confira o Trigger Event Reply.`, 'error');
        return;
      }
      renderResult(body);
      if (!response.ok) {
        $('result-title').textContent = 'O workflow retornou um erro';
        showMessage('request-message', `O workflow respondeu HTTP ${response.status}. Confira os detalhes abaixo.`, 'error');
      } else {
        showMessage('request-message', body.summary.error ? 'Retorno recebido com falhas por item. Confira os detalhes abaixo.' : 'Retorno recebido. Confira os resultados abaixo e sua coleção.', body.summary.error ? 'error' : 'success');
      }
      void refreshCollection();
    } catch {
      if (sendEpoch !== epoch) return;
      showMessage('request-message', timedOut ? 'A espera de 120 segundos terminou. O workflow pode continuar executando: atualize a Pokédex e confira os logs antes de reenviar.' : 'Não foi possível ler a resposta do Tray. Confira a URL, a conexão e o CORS do webhook e do Trigger Event Reply. O workflow pode ter executado; confira a Pokédex antes de reenviar.', 'error');
    } finally {
      clearTimeout(timeout);
      if (sendEpoch === epoch) { sending = false; activeController = null; $('submit-request').textContent = 'Enviar para o Tray ↗'; updateButtons(); }
    }
  });

  $('response-example').textContent = JSON.stringify({ request_id: 'copie_o_request_id_recebido', message: '1 cadastrado, 1 já existente e 1 não encontrado.', summary: { total: 3, created: 1, ignored: 1, not_found: 1, error: 0 }, results: [
    { input: 'charizard', pokemon_id: 6, name: 'charizard', status: 'created', message: 'Adicionado à sua Pokédex.' },
    { input: 'pikachu', pokemon_id: 25, name: 'pikachu', status: 'ignored', message: 'Já cadastrado; registro mantido.' },
    { input: 'inexistente', pokemon_id: null, name: null, status: 'not_found', message: 'Pokémon não encontrado.' },
  ] }, null, 2);

  return {
    setUser(nextUserId) {
      epoch++;
      activeController?.abort();
      activeController = null;
      userId = nextUserId;
      config = emptyConfig();
      ready = false; dirty = false; saving = false; sending = false; revision = 0;
      $('webhook-url').value = '';
      $('webhook-token').value = '';
      $('request-result').hidden = true;
      $('result-items').replaceChildren();
      $('result-counts').replaceChildren();
      $('result-raw').textContent = '';
      $('result-message').textContent = '';
      $('submit-request').textContent = 'Enviar para o Tray ↗';
      $('save-form').textContent = 'Salvar configuração';
      showMessage('request-message');
      showMessage('builder-message');
      renderFields(); renderRequest(); navigate('collection');
      const loadEpoch = epoch;
      if (userId) setTimeout(() => { if (loadEpoch === epoch) void loadConfig(); }, 0);
    },
  };
}
