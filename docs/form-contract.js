// Contratos do formulário e da resposta. Nenhuma regra de consulta da PokéAPI.
export const FIELD_TYPES = { text: 'Texto', number: 'Número', select: 'Lista de opções', info: 'Texto informativo' };
export function createField(type, existingFields = []) {
  if (!Object.hasOwn(FIELD_TYPES, type)) throw new Error('Tipo de campo inválido.');
  let suffix = 1;
  while (existingFields.some((field) => field.key === `campo_${suffix}`)) suffix++;
  return { id: crypto.randomUUID(), type, label: FIELD_TYPES[type], key: `campo_${suffix}`, required: false, defaultValue: '', options: [], content: '' };
}
export const STATUS_LABELS = { created: 'Cadastrado', ignored: 'Já existente / ignorado', not_found: 'Não encontrado', error: 'Falha' };
export function emptyConfig() { return { version: 1, webhook_url: '', fields: [] }; }
export function validateWebhook(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error();
    return url.href;
  } catch { throw new Error('Informe um Endpoint URL HTTPS válido, sem usuário, senha ou fragmento.'); }
}
export function validateConfig(config, requireWebhook = false) {
  if (!config || config.version !== 1 || !Array.isArray(config.fields) || config.fields.length > 20) throw new Error('Configuração do formulário inválida.');
  if (typeof config.webhook_url !== 'string') throw new Error('URL do webhook inválida.');
  if (requireWebhook || config.webhook_url.trim()) validateWebhook(config.webhook_url.trim());
  const keys = new Set();
  const ids = new Set();
  for (const field of config.fields) {
    if (!field || typeof field.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(field.id) || ids.has(field.id)) throw new Error('Cada campo deve ter uma identificação única e válida.');
    ids.add(field.id);
    if (!Object.hasOwn(FIELD_TYPES, field.type)) throw new Error('Tipo de campo inválido.');
    if (typeof field.label !== 'string' || !field.label.trim() || field.label.length > 100) throw new Error('Defina um rótulo de até 100 caracteres para cada campo.');
    if (field.type === 'info') {
      if (typeof field.content !== 'string' || !field.content.trim() || field.content.length > 4000) throw new Error('Preencha o texto informativo com até 4000 caracteres.');
      continue;
    }
    if (typeof field.key !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(field.key) || ['request_id', 'constructor', 'prototype', '__proto__'].includes(field.key)) throw new Error('Nome técnico inválido: use letras minúsculas, números e _. request_id é reservado.');
    if (keys.has(field.key)) throw new Error(`O nome técnico ${field.key} está repetido.`);
    keys.add(field.key);
    if (typeof field.required !== 'boolean' || typeof field.defaultValue !== 'string' || field.defaultValue.length > 2000) throw new Error('Obrigatoriedade ou valor inicial inválido.');
    if (field.type === 'number' && field.defaultValue !== '' && !Number.isFinite(Number(field.defaultValue))) throw new Error(`O valor inicial de ${field.key} deve ser numérico.`);
    if (field.type === 'select') {
      if (!Array.isArray(field.options) || !field.options.length || field.options.length > 40) throw new Error(`Defina de 1 a 40 opções para ${field.key}.`);
      const options = new Set();
      for (const option of field.options) {
        if (!option || typeof option.label !== 'string' || !option.label.trim() || typeof option.value !== 'string' || !option.value.trim() || option.label.length > 100 || option.value.length > 100 || options.has(option.value)) throw new Error(`Confira as opções de ${field.key}: rótulos e valores devem estar preenchidos e os valores não podem se repetir.`);
        options.add(option.value);
      }
      if (field.defaultValue && !options.has(field.defaultValue)) throw new Error(`O valor inicial de ${field.key} precisa corresponder a uma opção.`);
    }
  }
  return config;
}
export function buildPayload(fields, values, requestId) {
  const payload = { request_id: requestId };
  for (const field of fields) {
    if (field.type === 'info') continue;
    const raw = values[field.id] ?? '';
    // Campos opcionais vazios ficam ausentes. A obrigatoriedade por modalidade é do Tray.
    if (raw === '') {
      if (field.required) throw new Error(`Preencha ${field.label}.`);
      continue;
    }
    if (field.type === 'number') {
      const number = Number(raw);
      if (!Number.isFinite(number)) throw new Error(`${field.label} deve conter um número.`);
      payload[field.key] = number;
    } else {
      if (field.type === 'select' && !field.options.some((option) => option.value === raw)) throw new Error(`Escolha uma opção válida para ${field.label}.`);
      payload[field.key] = raw;
    }
  }
  return payload;
}
export function validateResult(body, requestId) {
  if (!body || typeof body !== 'object' || body.request_id !== requestId || typeof body.message !== 'string' || !Array.isArray(body.results) || !body.summary || typeof body.summary !== 'object') throw new Error('A resposta deve conter request_id da solicitação, message, summary e results.');
  const counts = { total: body.results.length, created: 0, ignored: 0, not_found: 0, error: 0 };
  for (const item of body.results) {
    if (!item || !Object.hasOwn(STATUS_LABELS, item.status) || typeof item.input !== 'string' || typeof item.message !== 'string') throw new Error('Cada resultado precisa conter input, status e message válidos.');
    if (item.pokemon_id != null && (!Number.isInteger(item.pokemon_id) || item.pokemon_id <= 0)) throw new Error('pokemon_id deve ser um inteiro positivo ou null.');
    if (item.name != null && typeof item.name !== 'string') throw new Error('name deve ser texto ou null.');
    counts[item.status]++;
  }
  for (const key of Object.keys(counts)) {
    if (!Number.isInteger(body.summary[key]) || body.summary[key] !== counts[key]) throw new Error(`summary.${key} não corresponde aos itens retornados.`);
  }
  return body;
}
