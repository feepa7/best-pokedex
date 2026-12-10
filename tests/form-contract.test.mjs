import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
// Importa o módulo do navegador sem dependências ou configuração de build.
const source = await readFile(new URL('../docs/form-contract.js', import.meta.url), 'utf8');
const { createField, validateConfig, validateWebhook, buildPayload, validateResult } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const sorting = await readFile(new URL('../docs/collection-utils.js', import.meta.url), 'utf8');
const { comparePokemon } = await import(`data:text/javascript;base64,${Buffer.from(sorting).toString('base64')}`);
// Dados de teste: não são fornecidos pelo construtor ao participante.
function referenceConfig() {
  return { version: 1, webhook_url: '', fields: [
    { id: 'modalidade', type: 'select', label: 'Modalidade', key: 'modalidade', required: true, defaultValue: 'nome_id', options: [{ label: 'Nome/ID', value: 'nome_id' }, { label: 'Tipo', value: 'tipo' }] },
    { id: 'pokemons', type: 'text', label: 'Nomes ou IDs', key: 'pokemons', required: false, defaultValue: '', options: [] },
    { id: 'tipo', type: 'text', label: 'Tipo', key: 'tipo', required: false, defaultValue: '', options: [] },
    { id: 'quantidade', type: 'number', label: 'Quantidade', key: 'quantidade', required: false, defaultValue: '', options: [] },
    { id: 'ordenar_por', type: 'select', label: 'Ordenação', key: 'ordenar_por', required: false, defaultValue: '', options: [{ label: 'Peso', value: 'peso' }] },
    { id: 'direcao', type: 'select', label: 'Direção', key: 'direcao', required: false, defaultValue: '', options: [{ label: 'Decrescente', value: 'desc' }] },
  ] };
}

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

test('componentes novos são genéricos e têm nomes técnicos únicos', () => {
  const a = createField('text');
  const b = createField('number', [a]);
  assert.equal(a.key, 'campo_1');
  assert.equal(b.key, 'campo_2');
  assert.notEqual(a.id, b.id);
  assert.deepEqual(createField('select').options, []);
});
test('texto informativo não cria propriedade nem campo obrigatório na solicitação', () => {
  const info = { ...createField('info'), content: 'Separe os valores por vírgula.', required: true };
  assert.doesNotThrow(() => validateConfig({ version: 1, webhook_url: '', fields: [info] }));
  assert.deepEqual(buildPayload([info], {}, 'r'), { request_id: 'r' });
});
test('observação precisa de conteúdo e não exige um nome técnico', () => {
  const info = { ...createField('info'), key: '', content: '' };
  const config = { version: 1, webhook_url: '', fields: [info] };
  assert.throws(() => validateConfig(config), /texto informativo/);
  info.content = 'Use o separador definido no mapeamento.';
  assert.doesNotThrow(() => validateConfig(config));
});
test('formulários antigos continuam válidos sem conteúdo informativo', () => {
  const previous = referenceConfig();
  const before = JSON.stringify(previous);
  validateConfig(previous);
  assert.equal(JSON.stringify(previous), before);
});
test('ordenação alfabética por tipos desempata por ID crescente nos dois sentidos', () => {
  const rows = [{ pokemon_id: 25, types: 'electric' }, { pokemon_id: 6, types: 'fire|flying' }, { pokemon_id: 4, types: 'fire' }, { pokemon_id: 7, types: 'water' }, { pokemon_id: 5, types: 'fire' }];
  assert.deepEqual([...rows].sort((a,b) => comparePokemon(a,b,'types','asc')).map(x => x.pokemon_id), [25,4,5,6,7]);
  assert.deepEqual([...rows].sort((a,b) => comparePokemon(a,b,'types','desc')).map(x => x.pokemon_id), [7,6,4,5,25]);
});
test('ordenação numérica continua correta', () => {
  const rows = [{ pokemon_id: 1, weight_kg: 10 }, { pokemon_id: 2, weight_kg: 2 }, { pokemon_id: 3, weight_kg: 2 }];
  assert.deepEqual(rows.sort((a,b) => comparePokemon(a,b,'weight_kg','desc')).map(x => x.pokemon_id), [1,2,3]);
});
