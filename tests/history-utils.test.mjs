import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../docs/history-utils.js', import.meta.url), 'utf8');
const { snapshot, endpointLabel, outcome } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('histórico omite credenciais aninhadas e headers sem mudar o payload original', () => {
  const input = { request_id: 'uuid', pokemons: 'charizard', headers: { any: 'private' }, nested: { api_key: 'sensitive', token: 'sensitive', password: 'sensitive', list: [{ senha: 'sensitive' }] } };
  const safe = snapshot(input);
  assert.equal(safe.pokemons, 'charizard');
  assert.equal(safe.headers, '[oculto]');
  assert.equal(safe.nested.list[0].senha, '[oculto]');
  assert.equal(JSON.stringify(safe).includes('sensitive'), false);
  assert.equal(input.nested.token, 'sensitive');
});
test('respostas JSON ou texto ocultam chaves conhecidas e credenciais em URLs', () => {
  const key = 'best_' + 'a'.repeat(64);
  assert.equal(snapshot(JSON.stringify({ message: key })).message, '[oculto]');
  const safe = snapshot(`Bearer abc.def.ghi ${key} https://user:pass@example.com/hook?token=secret#hash`);
  assert.equal(safe.includes(key), false);
  assert.equal(safe.includes('user:pass'), false);
  assert.equal(safe.includes('?'), false);
});
test('histórico limita retornos grandes sem perder a indicação de truncamento', () => {
  const safe = snapshot({ output: 'á'.repeat(50000) });
  assert.equal(safe.truncated, true);
  assert.ok(safe.excerpt.length <= 24000);
});
test('endpoint registrado não carrega autenticação nem query string', () => {
  assert.equal(endpointLabel('https://user:pass@example.com/webhook?token=x#fragment'), 'https://example.com/webhook');
});
test('HTTP 200 não basta: histórico distingue contrato inválido e falha por item', () => {
  assert.equal(outcome(200, null), 'invalid_response');
  assert.equal(outcome(500, null), 'http_error');
  assert.equal(outcome(200, { summary: { error: 1 } }), 'partial');
  assert.equal(outcome(201, { summary: { error: 0 } }), 'completed');
});
