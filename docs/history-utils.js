export const HISTORY_STATUS = {
  pending: 'Sem retorno confirmado',
  completed: 'Retorno válido',
  partial: 'Retorno com falhas por item',
  http_error: 'Erro HTTP',
  invalid_response: 'Resposta fora do contrato',
  connection_error: 'Falha de comunicação · resultado incerto',
  timeout: 'Tempo de espera excedido · resultado incerto',
};

const secretKey = /token|password|senha|secret|authorization|credential|credencial|api.?key|cookie/i;
export function redactText(value) {
  return String(value)
    .replace(/\bbest_[a-f0-9]{64}\b/gi, '[oculto]')
    .replace(/\bsb_(?:secret|publishable)_[\w-]+/gi, '[oculto]')
    .replace(/\bBearer\s+[\w.\-~+/=]+/gi, 'Bearer [oculto]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[oculto]')
    .replace(/((?:token|password|senha|secret|authorization|api[-_ ]?key|cookie)\s*[=:]\s*)[^\s,;"}]+/gi, '$1[oculto]')
    .replace(/https?:\/\/[^\s"<>]+/gi, (raw) => {
      try { const url = new URL(raw); url.username = ''; url.password = ''; url.search = ''; url.hash = ''; return url.href; } catch { return '[URL omitida]'; }
    });
}

// Stored snapshots omit credential fields/headers and bound large replies.
// Unknown secrets embedded in ordinary free text cannot be identified reliably.
export function snapshot(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { /* Plain text response. */ }
  }
  const clean = (input, depth = 0) => {
    if (depth > 12) return '[profundidade limitada]';
    if (typeof input === 'string') return redactText(input);
    if (Array.isArray(input)) return input.slice(0, 1000).map((item) => clean(item, depth + 1));
    if (input && typeof input === 'object') return Object.fromEntries(Object.entries(input).slice(0, 200).map(([key, item]) => [key, secretKey.test(key) || /^headers$/i.test(key) ? '[oculto]' : clean(item, depth + 1)]));
    return input ?? null;
  };
  const result = clean(value);
  const json = JSON.stringify(result);
  return json.length > 24000 ? { truncated: true, excerpt: json.slice(0, 24000), note: 'Registro limitado por tamanho.' } : result;
}

export function endpointLabel(raw) {
  try { const url = new URL(raw); return url.origin + url.pathname; } catch { return '[URL indisponível]'; }
}

export function outcome(httpStatus, body) {
  if (httpStatus < 200 || httpStatus >= 300) return 'http_error';
  if (!body) return 'invalid_response';
  return body.summary.error ? 'partial' : 'completed';
}
