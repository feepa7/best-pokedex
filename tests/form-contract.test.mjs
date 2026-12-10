import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
// Importa o módulo do navegador sem dependências ou configuração de build.
const source = await readFile(new URL('../docs/form-contract.js', import.meta.url), 'utf8');
const { referenceConfig, validateConfig, validateWebhook, buildPayload, validateResult } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('entrada preserva a lista bruta e converte somente componentes numéricos', () => {
  const config = referenceConfig();
  const body = buildPayload(config.fields, { modalidade: 'nome_id', pokemons: 'Pikachu, 25, inexistente', quantidade: '3', ordenar_por: 'peso', direcao: 'desc' }, 'request-1');
  assert.deepEqual(body, { request_id: 'request-1', modalidade: 'nome_id', pokemons: 'Pikachu, 25, inexistente', quantidade: 3, ordenar_por: 'peso', direcao: 'desc' });
  assert.equal('tipo' in body, false);
});
test('obrigatoriedade condicional fica para o workflow', () => {
  const config = referenceConfig();
  assert.doesNotThrow(() => buildPayload(config.fields, { modalidade: 'tipo' }, 'r'));
  assert.throws(() => buildPayload(config.fields, {}, 'r'), /Preencha/);
});
test('nomes reservados e nomes técnicos duplicados são recusados', () => {
  const config = referenceConfig();
  config.fields[0].key = 'request_id';
  assert.throws(() => validateConfig(config), /reservado/);
  config.fields[0].key = config.fields[1].key;
  assert.throws(() => validateConfig(config), /repetido/);
});
test('uma seleção não aceita valores fora das opções', () => {
  assert.throws(() => buildPayload(referenceConfig().fields, { modalidade: 'outro' }, 'r'), /opção válida/);
});
test('valores iniciais e opções da seleção são consistentes', () => {
  const config = referenceConfig();
  config.fields[0].defaultValue = 'outro';
  assert.throws(() => validateConfig(config), /valor inicial/);
});
test('webhook exige HTTPS e rejeita credenciais na URL', () => {
  assert.equal(validateWebhook('https://example.com/webhook'), 'https://example.com/webhook');
  for (const url of ['http://example.com', 'javascript:alert(1)', 'https://user:pass@example.com', 'https://example.com/#token']) assert.throws(() => validateWebhook(url));
});
function result() {
  return { request_id: 'r', message: 'Sucesso parcial.', summary: { total: 4, created: 1, ignored: 1, not_found: 1, error: 1 }, results: [
    { input: 'charizard', pokemon_id: 6, name: 'charizard', status: 'created', message: 'Cadastrado.' },
    { input: 'pikachu', pokemon_id: 25, name: 'pikachu', status: 'ignored', message: 'Já existe.' },
    { input: 'inexistente', pokemon_id: null, status: 'not_found', message: 'Não encontrado.' },
    { input: '7', status: 'error', message: 'Falha na consulta.' },
  ] };
}
test('sucesso parcial distingue inexistência, duplicidade e falha técnica', () => { assert.equal(validateResult(result(), 'r').summary.error, 1); });
test('resposta de outra execução não é apresentada como resultado atual', () => { assert.throws(() => validateResult(result(), 'outra'), /request_id/); });
test('contagens inconsistentes são recusadas', () => {
  const body = result(); body.summary.created = 2;
  assert.throws(() => validateResult(body, 'r'), /summary.created/);
});
test('resposta automática 200 sem contrato não confirma a execução', () => { assert.throws(() => validateResult({ ok: true }, 'r')); });
test('zero resultados é válido e mantém a mensagem definida pelo workflow', () => {
  const body = { request_id: 'r', message: 'Nenhum pokemon encontrado conforme a busca', summary: { total: 0, created: 0, ignored: 0, not_found: 0, error: 0 }, results: [] };
  assert.equal(validateResult(body, 'r').message, body.message);
});
