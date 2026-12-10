import { FIELD_TYPES, createField, STATUS_LABELS, emptyConfig, validateConfig, validateWebhook, buildPayload, validateResult } from './form-contract.js?v=fe26c4ceb7aa';
import { mountRequestHistory } from './request-history.js?v=2f620b8f30b7';
import { outcome } from './history-utils.js?v=c0e8a6bd4334';

const $ = (id) => document.getElementById(id);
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
  const history = mountRequestHistory({ client });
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
      history: ['Histórico', 'Consulte os envios do formulário e as respostas da sua integração.'],
      collection: ['Minha Pokédex', 'Os resultados das suas integrações, em uma coleção só sua.'],
      request: ['Solicitar Pokémon', 'Envie sua solicitação e acompanhe o resultado.'],
      builder: ['Configurações', 'Configure seu formulário, webhook e credencial de integração.'],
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
    if (view === 'history') void history.refresh();
  }
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.view)));

  function showSettings(view) {
    for (const button of document.querySelectorAll('[data-settings-view]')) {
      const active = button.dataset.settingsView === view;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    }
    $('settings-form').hidden = view !== 'form';
    $('settings-api').hidden = view !== 'api';
  }
  document.querySelectorAll('[data-settings-view]').forEach((button) => button.addEventListener('click', () => showSettings(button.dataset.settingsView)));

  function updateButtons() {
    $('save-form').disabled = !ready || saving || sending;
    $('webhook-url').disabled = !ready || saving || sending;
    $('submit-request').disabled = !ready || dirty || !config.fields.some((field) => field.type !== 'info') || !config.webhook_url || sending || saving;
    document.querySelectorAll('.palette-item').forEach((button) => { button.disabled = !ready || saving || sending || config.fields.length >= 20; });
  }
  function edited() {
    dirty = true;
    revision++;
    showMessage('builder-message', 'Alterações não salvas. Salve a configuração antes de enviar uma solicitação.');
    showMessage('request-message', 'Há alterações no formulário. Abra Configurações e salve antes de enviar.');
    $('request-result').hidden = true;
    updateButtons();
  }
  function valuesFromForm() {
    const values = Object.create(null);
    config.fields.filter((field) => field.type !== 'info').forEach((field) => { values[field.id] = $(`request-${field.id}`)?.value ?? ''; });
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
    $('request-empty').hidden = config.fields.some((field) => field.type !== 'info');
    $('request-form').hidden = !config.fields.length;
    for (const field of config.fields) {
      if (field.type === 'info') {
        const info = element('section', { className: 'request-info' });
        info.append(element('h3', {}, field.label), element('p', {}, field.content || ''));
        $('request-fields').append(info);
        continue;
      }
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
    if (!config.fields.length) container.append(element('div', { className: 'inline-empty' }, ready ? 'Seu formulário começa aqui. Adicione componentes e configure-os conforme seu mapeamento.' : 'Aguardando a configuração do participante.'));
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
      const typeWrap = element('div');
      const typeId = `editor-${field.id}-type`;
      const typeSelect = element('select', { id: typeId });
      for (const [value, title] of Object.entries(FIELD_TYPES)) typeSelect.append(element('option', { value }, title));
      typeSelect.value = field.type;
      typeSelect.addEventListener('change', () => {
        field.type = typeSelect.value;
        if (field.type === 'info') field.required = false;
        field.content ??= '';
        field.options ??= [];
        edited(); renderFields(); renderRequest();
        $(typeId).focus();
      });
      typeWrap.append(element('label', { htmlFor: typeId }, 'Tipo do componente'), typeSelect);
      grid.append(editorInput(field, 'label', field.type === 'info' ? 'Título da informação' : 'Rótulo'), typeWrap);
      if (field.type !== 'info') {
        grid.append(editorInput(field, 'key', 'Nome técnico', { maxLength: 40, spellcheck: false }), editorInput(field, 'defaultValue', 'Valor inicial (opcional)'));
        const required = element('label', { className: 'checkbox-label' });
        const checkbox = element('input', { type: 'checkbox', checked: field.required });
        checkbox.addEventListener('change', () => { field.required = checkbox.checked; edited(); renderRequest(); });
        required.append(checkbox, document.createTextNode('Campo obrigatório'));
        grid.append(required);
      }
      card.append(heading, grid);
      if (field.type === 'info') {
        const id = `editor-${field.id}-content`;
        const input = element('textarea', { id, rows: 3, maxLength: 4000, value: field.content || '' });
        input.addEventListener('input', () => { field.content = input.value; edited(); renderRequest(); });
        card.append(element('label', { htmlFor: id }, 'Texto exibido no formulário'), input, element('p', { className: 'field-help' }, 'Esta informação aparece no formulário e não é enviada no JSON.'));
      }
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
  for (const [type, title] of Object.entries(FIELD_TYPES)) {
    const button = element('button', { className: 'palette-item', type: 'button', disabled: true });
    const label = element('span', {}, title);
    label.append(element('small', {}, type === 'info' ? 'Instrução ou observação' : 'Campo livre'));
    button.append(label, element('span', { className: 'add-sign' }, '+'));
    button.addEventListener('click', () => {
      if (!ready || config.fields.length >= 20) return;
      config.fields.push(createField(type, config.fields));
      edited(); renderFields(); renderRequest();
    });
    $('field-palette').append(button);
  }
  $('webhook-url').addEventListener('input', () => { config.webhook_url = $('webhook-url').value.trim(); edited(); });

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
    const attempt = history.begin(payload, target);
    let historyStatus = 'connection_error';
    let historyHttp = null;
    let historyRaw = null;
    const controller = new AbortController();
    activeController = controller;
    sending = true;
    updateButtons();
    $('submit-request').textContent = 'Aguardando resposta…';
    $('request-result').hidden = true;
    $('request-payload').textContent = JSON.stringify(payload, null, 2);
    showMessage('request-message', 'Solicitação enviada. Aguardando o resultado…');
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 120_000);
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = $('webhook-token').value.trim();
      if (token) headers['X-CSRF-TOKEN'] = token;
      const response = await fetch(target, { method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
      historyHttp = response.status;
      const raw = await response.text();
      historyRaw = raw;
      if (sendEpoch !== epoch) return;
      showRawResponse(raw, response.status);
      let body;
      try { body = validateResult(JSON.parse(raw), payload.request_id); } catch (error) {
        historyStatus = outcome(response.status, null);
        $('result-message').textContent = `A resposta não segue o contrato: ${error.message}`;
        showMessage('request-message', `O endpoint respondeu HTTP ${response.status}, mas o resultado não pôde ser interpretado. Consulte a resposta recebida e confira o contrato.`, 'error');
        return;
      }
      renderResult(body);
      historyStatus = outcome(response.status, body);
      if (!response.ok) {
        $('result-title').textContent = 'O endpoint retornou um erro';
        showMessage('request-message', `O endpoint respondeu HTTP ${response.status}. Confira o painel de resultado.`, 'error');
      } else {
        showMessage('request-message', body.summary.error ? 'Retorno recebido com falhas por item. Confira o painel de resultado.' : 'Retorno recebido. Confira o painel de resultado e sua coleção.', body.summary.error ? 'error' : 'success');
      }
      void refreshCollection();
    } catch {
      if (sendEpoch !== epoch) return;
      historyStatus = timedOut ? 'timeout' : 'connection_error';
      showRawResponse('', historyHttp);
      $('result-http').textContent = historyHttp ? `HTTP ${historyHttp}` : 'Sem retorno confirmado';
      $('result-title').textContent = timedOut ? 'Tempo de espera excedido' : 'Falha de comunicação';
      $('result-message').textContent = 'A integração pode ter executado. Confira sua coleção e os logs antes de reenviar.';
      $('result-raw').textContent = 'Nenhuma resposta completa foi recebida.';
      showMessage('request-message', timedOut ? 'A espera de 120 segundos terminou. A integração pode continuar executando: atualize a Pokédex e confira os logs antes de reenviar.' : 'Não foi possível ler a resposta do endpoint. Confira a URL, a conexão e a permissão de chamadas do navegador (CORS). A integração pode ter executado; confira a Pokédex antes de reenviar.', 'error');
    } finally {
      clearTimeout(timeout);
      if (sendEpoch === epoch) attempt.finish({ status: historyStatus, httpStatus: historyHttp, raw: historyRaw });
      if (sendEpoch === epoch) { sending = false; activeController = null; $('submit-request').textContent = 'Enviar solicitação ↗'; updateButtons(); }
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
      history.setUser(nextUserId);
      config = emptyConfig();
      ready = false; dirty = false; saving = false; sending = false; revision = 0;
      $('webhook-url').value = '';
      $('webhook-token').value = '';
      $('request-result').hidden = true;
      $('result-items').replaceChildren();
      $('result-counts').replaceChildren();
      $('result-raw').textContent = '';
      $('result-message').textContent = '';
      $('submit-request').textContent = 'Enviar solicitação ↗';
      $('save-form').textContent = 'Salvar configuração';
      showMessage('request-message');
      showMessage('builder-message');
      renderFields(); renderRequest(); navigate('collection'); showSettings('form');
      const loadEpoch = epoch;
      if (userId) setTimeout(() => { if (loadEpoch === epoch) void loadConfig(); }, 0);
    },
  };
}
