import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, RECEIVER_URL } from './config.js?v=8cfa8071ce80';
import { mountRequestBuilder } from './request-builder.js?v=b25808385f42';
import { comparePokemon } from './collection-utils.js?v=4d8e32524012';

const $ = (id) => document.getElementById(id);
const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const state = { userId: null, epoch: 0, loadId: 0, rows: [], loaded: false, failed: false, loading: false, generatedKey: '' };
const formatNumber = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const formatTime = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const requestBuilder = mountRequestBuilder({ client, refreshCollection });

function message(id, text = '', kind = '') {
  $(id).textContent = text;
  $(id).className = `message ${kind}`;
}

function clearKey() {
  state.generatedKey = '';
  $('api-key').value = '';
  $('key-result').hidden = true;
}

function collectionState(title, description) {
  const container = $('collection-state');
  container.querySelector('h2').textContent = title;
  container.querySelector('p').textContent = description;
  container.hidden = false;
  $('pokemon-grid').hidden = true;
}

function createCard(row) {
  const card = document.createElement('article');
  card.className = 'pokemon-card';
  const art = document.createElement('div');
  art.className = 'pokemon-art';
  const id = document.createElement('span');
  id.className = 'pokemon-id';
  id.textContent = `#${String(row.pokemon_id).padStart(3, '0')}`;
  const fallback = document.createElement('span');
  fallback.className = 'pokemon-fallback';
  fallback.textContent = id.textContent;
  fallback.hidden = true;
  const img = document.createElement('img');
  img.alt = row.name;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${row.pokemon_id}.png`;
  img.addEventListener('error', () => { img.hidden = true; fallback.hidden = false; }, { once: true });
  art.append(id, img, fallback);
  const info = document.createElement('div');
  info.className = 'pokemon-info';
  const title = document.createElement('h2');
  title.textContent = row.name;
  const types = document.createElement('div');
  types.className = 'types';
  for (const type of String(row.types).split('|')) {
    const badge = document.createElement('span');
    badge.className = `type-badge type-${type.replace(/[^a-z]/g, '')}`;
    badge.textContent = type;
    types.append(badge);
  }
  const measures = document.createElement('div');
  measures.className = 'pokemon-measures';
  for (const [label, value, unit] of [['Peso', row.weight_kg, 'kg'], ['Altura', row.height_m, 'm']]) {
    const item = document.createElement('div');
    const caption = document.createElement('span');
    caption.textContent = label;
    const number = document.createElement('strong');
    number.textContent = `${formatNumber.format(Number(value))} ${unit}`;
    item.append(caption, number);
    measures.append(item);
  }
  info.append(title, types, measures);
  card.append(art, info);
  return card;
}

function renderCollection() {
  const search = $('search').value.trim().toLowerCase();
  const [field, direction] = $('sort').value.split(':');
  const rows = state.rows.filter((row) =>
    row.name.toLowerCase().includes(search) || String(row.pokemon_id).includes(search.replace(/^#/, '')),
  ).sort((a, b) => comparePokemon(a, b, field, direction));
  $('total-count').textContent = state.loaded ? String(state.rows.length) : '—';
  const grid = $('pokemon-grid');
  grid.replaceChildren();
  if (!state.loaded) {
    collectionState(state.failed ? 'Não foi possível carregar a coleção' : 'Carregando sua coleção', state.failed ? 'Confira sua conexão e clique em Atualizar coleção para tentar novamente.' : 'Buscando os Pokémon cadastrados.');
    return;
  }
  if (!state.rows.length) {
    collectionState('Sua primeira descoberta está a caminho', 'Envie um Pokémon pela integração e clique em Atualizar coleção para vê-lo aqui.');
  } else if (!rows.length) {
    collectionState('Nenhum Pokémon nesta pesquisa', 'Tente outro nome ou ID para buscar na sua coleção.');
  } else {
    $('collection-state').hidden = true;
    grid.hidden = false;
    const fragment = document.createDocumentFragment();
    rows.forEach((row) => fragment.append(createCard(row)));
    grid.append(fragment);
  }
  $('collection-footer').textContent = `${rows.length} de ${state.rows.length} Pokémon exibidos`;
}

async function refreshCollection() {
  if (!state.userId) return;
  const userId = state.userId;
  const epoch = state.epoch;
  const loadId = ++state.loadId;
  state.loading = true;
  $('refresh-button').disabled = true;
  $('refresh-button').textContent = 'Atualizando…';
  message('collection-message');
  try {
    const rows = [];
    let cursor = 0;
    // Percorre todas as páginas, sem limitar a coleção ao limite padrão da API.
    while (true) {
      const { data, error } = await client.from('pokedex_entries')
        .select('pokemon_id,name,types,weight_kg,height_m,created_at')
        .eq('user_id', userId)
        .gt('pokemon_id', cursor)
        .order('pokemon_id', { ascending: true })
        .limit(500);
      if (epoch !== state.epoch || loadId !== state.loadId) return;
      if (error) throw error;
      if (!data.length) break;
      rows.push(...data);
      cursor = data[data.length - 1].pokemon_id;
    }
    state.rows = rows;
    state.loaded = true;
    state.failed = false;
    renderCollection();
    message('collection-message', `Coleção atualizada às ${formatTime.format(new Date())}.`, 'success');
  } catch {
    if (epoch !== state.epoch || loadId !== state.loadId) return;
    state.failed = true;
    renderCollection();
    message('collection-message', state.loaded ? 'Não foi possível atualizar. Os dados abaixo são da última consulta bem-sucedida.' : 'Não foi possível consultar sua coleção. Confira a conexão e as permissões de acesso.', 'error');
  } finally {
    if (epoch === state.epoch && loadId === state.loadId) {
      state.loading = false;
      $('refresh-button').disabled = false;
      $('refresh-button').textContent = '↻ Atualizar coleção';
    }
  }
}

function applySession(session) {
  const user = session?.user;
  const userId = user?.id || null;
  const changed = state.userId !== userId;
  $('login-screen').hidden = Boolean(user);
  $('app-screen').hidden = !user;
  document.querySelector('.skip-link').href = user ? '#collection-main' : '#main';
  $('user-email').textContent = user?.email || '';
  if (!changed) return;
  state.userId = userId;
  requestBuilder.setUser(userId);
  state.epoch++;
  state.loadId++;
  state.rows = [];
  state.loaded = false;
  state.failed = false;
  state.loading = false;
  clearKey();
  $('generate-key-button').disabled = false;
  $('generate-key-button').textContent = 'Gerar API Key';
  $('refresh-button').disabled = false;
  $('refresh-button').textContent = '↻ Atualizar coleção';
  $('password').value = '';
  $('search').value = '';
  $('sort').value = 'pokemon_id:asc';
  $('pokemon-grid').replaceChildren();
  $('collection-footer').textContent = '';
  message('key-message');
  message('collection-message');
  if (user) {
    renderCollection();
    // Adia a consulta para fora do callback do Supabase Auth.
    setTimeout(() => { if (state.userId === userId) void refreshCollection(); }, 0);
  } else {
    $('email').focus();
  }
}

$('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('login-button').disabled = true;
  $('login-button').textContent = 'Entrando…';
  message('login-message');
  try {
    const { data, error } = await client.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
    if (error) throw error;
    applySession(data.session);
  } catch {
    message('login-message', 'Não foi possível entrar. Confira e-mail, senha e conexão. Se precisar, fale com o facilitador.', 'error');
  } finally {
    $('password').value = '';
    $('login-button').disabled = false;
    $('login-button').textContent = 'Entrar na Pokédex →';
  }
});

$('logout-button').addEventListener('click', async () => {
  $('logout-button').disabled = true;
  try {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    clearKey();
    applySession(null);
    message('login-message', 'Você saiu da sua conta.');
  } catch {
    message('collection-message', 'Não foi possível sair. Tente novamente.', 'error');
  } finally { $('logout-button').disabled = false; }
});

$('refresh-button').addEventListener('click', () => void refreshCollection());
$('search').addEventListener('input', renderCollection);
$('sort').addEventListener('change', renderCollection);

async function generateKey() {
  const epoch = state.epoch;
  $('generate-key-button').disabled = true;
  $('generate-key-button').textContent = 'Gerando…';
  clearKey();
  message('key-message');
  try {
    const { data, error } = await client.functions.invoke('pokedex-api-key', { body: {} });
    if (epoch !== state.epoch) return;
    if (error) {
      const status = error.context?.status;
      throw new Error(status === 401 ? 'Sua sessão não foi aceita. Saia e entre novamente. Se continuar, informe o erro 401 ao facilitador.' : 'Não foi possível gerar a chave. Tente novamente; se continuar, avise o facilitador.');
    }
    if (!/^best_[0-9a-f]{64}$/.test(data?.api_key || '')) throw new Error('A resposta de geração da chave não foi reconhecida. Avise o facilitador.');
    state.generatedKey = data.api_key;
    $('api-key').value = state.generatedKey;
    $('key-result').hidden = false;
    $('api-key').focus();
    $('api-key').select();
    message('key-message', 'Chave gerada. Copie e guarde para configurar sua integração.', 'success');
  } catch (error) {
    if (epoch === state.epoch) message('key-message', error.message || 'Não foi possível gerar a chave.', 'error');
  } finally {
    if (epoch === state.epoch) {
      $('generate-key-button').disabled = false;
      $('generate-key-button').textContent = 'Gerar nova API Key';
    }
  }
}

$('generate-key-button').addEventListener('click', () => {
  $('rotate-dialog').returnValue = '';
  $('rotate-dialog').showModal();
});
$('rotate-dialog').addEventListener('close', () => {
  if ($('rotate-dialog').returnValue === 'confirm' && state.userId) void generateKey();
});

async function copyText(value, successMessage, fallbackElement) {
  const epoch = state.epoch;
  try {
    await navigator.clipboard.writeText(value);
    if (epoch === state.epoch) message('key-message', successMessage, 'success');
  } catch {
    if (epoch !== state.epoch) return;
    if (fallbackElement) { fallbackElement.focus(); fallbackElement.select(); }
    message('key-message', 'A cópia automática não está disponível. Selecione o texto e copie manualmente.');
  }
}
$('copy-key-button').addEventListener('click', () => {
  if (state.generatedKey) void copyText(state.generatedKey, 'API Key copiada.', $('api-key'));
});
$('copy-url-button').addEventListener('click', () => void copyText(RECEIVER_URL, 'URL da API copiada.'));
$('receiver-url').textContent = RECEIVER_URL;

client.auth.onAuthStateChange((_event, session) => applySession(session));
try {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  applySession(data.session);
  message('login-message');
} catch {
  message('login-message', 'Não foi possível recuperar a sessão. Tente entrar novamente.', 'error');
} finally {
  $('login-button').disabled = false;
  $('login-button').textContent = 'Entrar na Pokédex →';
}
