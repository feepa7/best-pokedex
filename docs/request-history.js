import { HISTORY_STATUS, snapshot, endpointLabel } from './history-utils.js?v=c0e8a6bd4334';

const $ = (id) => document.getElementById(id);
function node(tag, text, className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

export function mountRequestHistory({ client }) {
  let userId = null;
  let epoch = 0;
  let loading = false;
  let offset = 0;
  let hasMore = false;
  let readVersion = 0;
  const pageSize = 20;
  const columns = 'request_id,created_at,duration_ms,http_status,status,endpoint_url,request_payload,response_payload';
  function buttons() {
    $('history-refresh').disabled = loading || !userId;
    $('history-more').disabled = loading || !userId;
    $('history-more').hidden = !hasMore;
  }
  function render(row) {
    const card = document.createElement('details');
    card.className = 'history-entry';
    const heading = document.createElement('summary');
    const date = new Date(row.created_at).toLocaleString('pt-BR');
    heading.append(node('strong', HISTORY_STATUS[row.status] || 'Resultado desconhecido'), node('span', date), node('span', `${row.http_status ? `HTTP ${row.http_status}` : 'Sem status HTTP'} · ${row.duration_ms == null ? 'duração não confirmada' : `${(row.duration_ms / 1000).toFixed(2)} s`}`));
    card.append(heading, node('p', `request_id: ${row.request_id}`, 'history-id'), node('p', row.endpoint_url, 'field-help'));
    if (['pending', 'timeout', 'connection_error'].includes(row.status)) card.append(node('p', 'A execução pode ter ocorrido. Confira sua coleção e os logs da integração antes de reenviar.', 'field-help'));
    const content = node('div', '', 'history-json-grid');
    for (const [label, value] of [['Dados enviados', row.request_payload], ['Resposta recebida', row.response_payload]]) {
      const section = document.createElement('section');
      section.append(node('h3', label), node('pre', value == null ? 'Nenhuma resposta registrada.' : JSON.stringify(value, null, 2), 'json-preview'));
      content.append(section);
    }
    card.append(content);
    $('history-list').append(card);
  }
  async function refresh(more = false) {
    if (!userId || loading) return;
    const loadEpoch = epoch;
    const version = ++readVersion;
    loading = true;
    if (!more) { offset = 0; $('history-list').replaceChildren(); }
    buttons();
    $('history-message').textContent = 'Carregando solicitações…';
    try {
      const { data, error } = await client.from('request_history').select(columns).eq('user_id', userId).order('created_at', { ascending: false }).order('request_id', { ascending: false }).range(offset, offset + pageSize).abortSignal(AbortSignal.timeout(10000));
      if (loadEpoch !== epoch || version !== readVersion) return;
      if (error) throw error;
      const rows = data || [];
      hasMore = rows.length > pageSize;
      rows.slice(0, pageSize).forEach(render);
      offset += Math.min(rows.length, pageSize);
      $('history-message').textContent = offset ? `${offset} solicitação(ões) exibida(s). Abra uma tentativa para ver os detalhes.` : 'Nenhuma solicitação registrada. Os próximos envios pelo formulário aparecerão aqui.';
    } catch {
      if (loadEpoch === epoch) $('history-message').textContent = 'Não foi possível carregar o histórico. Tente atualizar novamente.';
    } finally {
      if (loadEpoch === epoch) { loading = false; buttons(); }
    }
  }
  $('history-refresh').addEventListener('click', () => void refresh());
  $('history-more').addEventListener('click', () => void refresh(true));

  async function persist(row, saveEpoch) {
    if (saveEpoch !== epoch || row.user_id !== userId) return false;
    try {
      const { error } = await client.from('request_history').upsert(row, { onConflict: 'user_id,request_id' }).abortSignal(AbortSignal.timeout(5000));
      if (error) throw error;
      return true;
    } catch { return false; }
  }
  return {
    refresh,
    setUser(id) {
      userId = id; epoch++; readVersion++; loading = false; offset = 0; hasMore = false;
      $('history-list').replaceChildren(); $('history-message').textContent = ''; $('history-save-message').textContent = ''; buttons();
    },
    begin(payload, target) {
      const saveEpoch = epoch;
      const started = performance.now();
      const row = { user_id: userId, request_id: payload.request_id, created_at: new Date().toISOString(), endpoint_url: endpointLabel(target), request_payload: snapshot(payload), response_payload: null, http_status: null, duration_ms: null, status: 'pending' };
      $('history-save-message').textContent = '';
      // Save concurrently: history availability must not delay the webhook.
      const initialSave = persist(row, saveEpoch);
      return {
        finish({ status, httpStatus = null, raw = null }) {
          const finished = { ...row, duration_ms: Math.max(0, Math.round(performance.now() - started)), http_status: httpStatus, response_payload: snapshot(raw), status };
          void (async () => {
            await initialSave;
            if (saveEpoch !== epoch) return;
            const saved = await persist(finished, saveEpoch);
            if (saveEpoch !== epoch) return;
            $('history-save-message').textContent = saved ? 'Tentativa salva no Histórico.' : 'Não foi possível salvar esta tentativa no Histórico. O envio ao endpoint não será repetido.';
            if (!$('view-history').hidden) void refresh();
          })();
        },
      };
    },
  };
}
