// Contratos do formulário e da resposta. Nenhuma regra de consulta da PokéAPI.
export const PRESETS = [
  { id: 'modalidade', type: 'select', label: 'Modalidade de busca', key: 'modalidade', required: true, defaultValue: 'nome_id', options: [{ label: 'Nome ou ID', value: 'nome_id' }, { label: 'Tipo', value: 'tipo' }] },
  { id: 'pokemons', type: 'text', label: 'Nomes ou IDs', key: 'pokemons', required: false, defaultValue: '', options: [] },
  { id: 'tipo', type: 'text', label: 'Tipo do Pokémon', key: 'tipo', required: false, defaultValue: '', options: [] },
  { id: 'quantidade', type: 'number', label: 'Quantidade', key: 'quantidade', required: false, defaultValue: '', options: [] },
  { id: 'ordenar_por', type: 'select', label: 'Ordenar por', key: 'ordenar_por', required: false, defaultValue: 'id', options: [{ label: 'ID', value: 'id' }, { label: 'Peso', value: 'peso' }, { label: 'Altura', value: 'altura' }] },
  { id: 'direcao', type: 'select', label: 'Direção', key: 'direcao', required: false, defaultValue: 'asc', options: [{ label: 'Crescente', value: 'asc' }, { label: 'Decrescente', value: 'desc' }] },
];
export const STATUS_LABELS = { created: 'Cadastrado', ignored: 'Já existente / ignorado', not_found: 'Não encontrado', error: 'Falha' };
export function emptyConfig() { return { version: 1, webhook_url: '', fields: [] }; }
export function referenceConfig() { return { version: 1, webhook_url: '', fields: structuredClone(PRESETS) }; }
export function validateWebhook(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error();
    return url.href;
  } catch { throw new Error('Informe uma URL HTTPS válida para o webhook, sem usuário, senha ou fragmento.'); }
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
    if (!['text', 'number', 'select'].includes(field.type)) throw new Error('Tipo de campo inválido.');
    if (typeof field.label !== 'string' || !field.label.trim() || field.label.length > 100) throw new Error('Defina um rótulo de até 100 caracteres para cada campo.');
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
