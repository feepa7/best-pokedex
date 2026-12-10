import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const asUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const utils = asUrl(readFileSync(new URL('../docs/history-utils.js', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../docs/request-history.js', import.meta.url), 'utf8').replace(/'\.\/history-utils\.js(?:\?v=[\w-]+)?'/, JSON.stringify(utils));
const { mountRequestHistory } = await import(asUrl(source));
const tick = () => new Promise((resolve) => setImmediate(resolve));
function setup(errors = []) {
  const elements = new Map();
  globalThis.document = { getElementById(id) { if (!elements.has(id)) elements.set(id, { hidden: true, textContent: '', disabled: false, addEventListener() {}, replaceChildren() {} }); return elements.get(id); } };
  const writes = [];
  const client = { from(table) { assert.equal(table, 'request_history'); return { upsert(row) { return { async abortSignal() { writes.push(structuredClone(row)); return { error: errors.shift() || null }; } }; } }; } };
  const history = mountRequestHistory({ client });
  history.setUser('owner-A');
  return { history, writes, elements };
}
test('histórico registra início e final com o mesmo dono, sem atrasar o envio', async () => {
  const { history, writes, elements } = setup();
  const attempt = history.begin({ request_id: 'request-1', pokemons: 'pikachu', token: 'private' }, 'https://example.com/hook?token=private');
  attempt.finish({ status: 'partial', httpStatus: 200, raw: '{"message":"ok","api_key":"private"}' });
  await tick();
  assert.equal(writes.length, 2);
  assert.equal(writes[0].status, 'pending');
  assert.equal(writes[1].status, 'partial');
  assert.equal(writes[1].user_id, 'owner-A');
  assert.equal(writes[1].request_id, 'request-1');
  assert.equal(writes[1].response_payload.api_key, '[oculto]');
  assert.ok(!JSON.stringify(writes).includes('private'));
  assert.match(elements.get('history-save-message').textContent, /salva/);
});
test('troca de usuário impede salvar retorno na sessão seguinte', async () => {
  const { history, writes } = setup();
  const attempt = history.begin({ request_id: 'request-2' }, 'https://example.com');
  history.setUser('owner-B');
  attempt.finish({ status: 'completed', httpStatus: 200, raw: '{}' });
  await tick();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].user_id, 'owner-A');
  assert.equal(writes[0].status, 'pending');
});
test('falha de persistência é informada e não provoca novo webhook', async () => {
  const { history, writes, elements } = setup([new Error('offline'), new Error('offline')]);
  const attempt = history.begin({ request_id: 'request-3' }, 'https://example.com');
  attempt.finish({ status: 'connection_error' });
  await tick();
  assert.equal(writes.length, 2);
  assert.match(elements.get('history-save-message').textContent, /Não foi possível salvar/);
  assert.match(elements.get('history-save-message').textContent, /não será repetido/);
});
