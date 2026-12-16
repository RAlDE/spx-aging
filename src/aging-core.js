/* SPX-AGING-CORE:0.1.2 — regras puras, sem chamadas de rede. */
(() => {
  'use strict';
  const VERSION = '0.1.2';
  const VERSION_KEY = '__SPX_AGING_CORE__';
  if (globalThis[VERSION_KEY]?.version === VERSION) return;

  const normalize = value => String(value ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_').replace(/_+/g, '_').trim().toLowerCase();

  const normalizeBR = value => String(value || '').trim().toUpperCase();
  const isBR = value => /^BR[A-Z0-9]{8,}$/.test(normalizeBR(value));

  function parseBRs(raw, max = 2000) {
    const tokens = String(raw || '').split(/[\s,;]+/).map(normalizeBR).filter(Boolean);
    const ids = [], invalid = [], seen = new Set();
    let duplicates = 0;
    for (const value of tokens) {
      if (!isBR(value)) { invalid.push(value); continue; }
      if (seen.has(value)) { duplicates++; continue; }
      seen.add(value); ids.push(value);
    }
    return { ids, invalid, duplicates, tooMany: ids.length > max, max };
  }

  function routeTimestamp(value) {
    if (value === undefined || value === null || value === '') return 0;
    if (typeof value === 'object') {
      if (Array.isArray(value)) return 0;
      return routeTimestamp(value.seconds ?? value.timestamp ?? value.time);
    }
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) {
      const seconds = numeric > 1e12 ? Math.floor(numeric / 1000) : Math.floor(numeric);
      return seconds >= 1577836800 && seconds <= 4102444800 ? seconds : 0;
    }
    const date = Date.parse(String(value));
    const seconds = Math.floor(date / 1000);
    return Number.isFinite(seconds) && seconds >= 1577836800 && seconds <= 4102444800 ? seconds : 0;
  }

  function eventTimestamp(node) {
    const values = [node?.timestamp, node?.ctime, node?.event_time, node?.create_time,
      node?.created_at, node?.created_time, node?.event_timestamp, node?.time];
    for (const value of values) { const ts = routeTimestamp(value); if (ts) return ts; }
    return 0;
  }

  function flattenTracking(tracking) {
    const top = tracking?.data?.tracking_list ?? tracking?.tracking_list;
    if (!Array.isArray(top)) return [];
    const out = [], seen = new WeakSet();
    function visit(list, depth) {
      if (!Array.isArray(list) || depth > 16) return;
      for (const node of list) {
        if (!node || typeof node !== 'object' || seen.has(node)) continue;
        seen.add(node); out.push(node);
        visit(node.children, depth + 1);
        visit(node.event_children, depth + 1);
      }
    }
    visit(top, 0);
    return out;
  }

  const RECEIVED_STATES = new Set([
    'lmhub_recebido', 'lm_hub_recebido', 'lmhub_received',
    'lm_hub_received', 'last_mile_hub_received'
  ]);
  const RETURN_STATES = new Set([
    'retorno_recebido_lmhub', 'retorno_lmhub_recebido',
    'return_received_lmhub', 'return_lmhub_received'
  ]);

  // O nome exibido no rastreio pode existir apenas como tradução no frontend;
  // por isso a mensagem EXATA observada é um segundo identificador seguro.
  function isNormalHubReceipt(node) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
    const stateKeys = ['status_name', 'state_name', 'event_name', 'event_code',
      'status_desc', 'status_description', 'title', 'state', 'status'];
    const states = stateKeys.map(key => normalize(node[key])).filter(Boolean);
    if (states.some(s => RETURN_STATES.has(s))) return false;
    const msg = normalize(node.message).replace(/_+$/, '');
    if (msg.includes('pedido_em_devolucao') || msg.includes('parcel_return')) return false;
    if (states.some(s => RECEIVED_STATES.has(s))) return true;
    return msg === 'pedido_chegou_ao_last_mile_hub_para_entrega' ||
      msg === 'parcel_arrived_at_last_mile_hub_for_delivery';
  }


  // Return Single pode ter status 10 e mensagem exata de devolução;
  // 10 isolado não confirma recebimento. Hub e Single são validados à parte.
  function isReturnHubReceipt(node) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
    const keys=['status_name','state_name','event_name','event_code',
      'status_desc','status_description','title','state','status'];
    const states=keys.map(key=>normalize(node[key])).filter(Boolean);
    if(states.some(x=>RECEIVED_STATES.has(x)))return false;
    if(states.some(x=>RETURN_STATES.has(x)))return true;
    return String(node.status??'').trim()==='10' &&
      normalize(node.message).replace(/_+$/,'')==='pedido_em_devolucao';
  }

  function isSingle(node) {
    const tags = Array.isArray(node?.tags) ? node.tags : [];
    const values = [...tags, node?.tag, node?.scan_type, node?.receive_type, node?.scan_mode];
    return values.some(value => normalize(value) === 'single');
  }

  function matchesHub(node, stationId) {
    const station = String(node?.station_id ?? '').trim();
    const expected = String(stationId ?? '').trim();
    // Com ID de Hub configurado, jamais pegar recebimento de outra estação.
    if (expected) return station === expected;
    const stationName = normalize(node?.station_name);
    return /^lm_?hub/.test(stationName) || stationName.includes('last_mile_hub');
  }

  function firstHubSingle(tracking, stationId = '5459') {
    const forward=[],returning=[];
    for(const node of flattenTracking(tracking)){
      if(!isSingle(node)||!matchesHub(node,stationId))continue;
      const timestamp=eventTimestamp(node);
      if(!timestamp)continue;
      const item={timestamp,eventId:String(node?.id??'')};
      if(isReturnHubReceipt(node))returning.push(item);
      else if(isNormalHubReceipt(node))forward.push(item);
    }
    // No Return, não herdar a entrada Forward antiga do mesmo BR.
    const receiptType=returning.length?'return':'normal';
    const receipts=returning.length?returning:forward;
    if(!receipts.length)return null;
    receipts.sort((a,b)=>a.timestamp-b.timestamp||a.eventId.localeCompare(b.eventId));
    return {...receipts[0],receiptType,matchingReceipts:receipts.length};
  }

  function agingFrom(timestamp, nowMs = Date.now()) {
    if (!timestamp) return '';
    const delta = Math.floor(nowMs / 1000) - timestamp;
    if (!Number.isFinite(delta) || delta < 0) return 'Data futura';
    const days = Math.floor(delta / 86400);
    const hours = Math.floor((delta % 86400) / 3600);
    const minutes = Math.floor((delta % 3600) / 60);
    return `${days}d ${hours}h ${minutes}min`;
  }

  function formatReceived(timestamp) {
    if (!timestamp) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      day:'2-digit', month:'2-digit', year:'numeric',
      hour:'2-digit', minute:'2-digit', second:'2-digit',
      hour12:false, timeZone:'America/Sao_Paulo'
    }).format(new Date(timestamp * 1000));
  }

  // Dados de cidade autorizados, caso a própria resposta já exponha um campo textual.
  // Não derivar cidade de station_name, bairro, CEP, coordenadas ou agência.
  function buyerCity(tradeResponse) {
    const root = tradeResponse?.data ?? tradeResponse ?? {};
    const buyer = root.buyer_info || root.trade_info?.buyer_info || root.order_info?.buyer_info;
    const receiver = root.receiver_info || root.recipient_info;
    const cityKeys = ['buyer_city_name','buyer_city','receiver_city_name','receiver_city',
      'recipient_city_name','recipient_city','city_name','city'];
    const candidates = [buyer, buyer?.address, buyer?.buyer_address,
      receiver, receiver?.address, root.order_info?.receiver_info,
      root.order_info?.buyer_info, root.order_info?.recipient_info];
    for (const obj of candidates) {
      if (!obj || typeof obj !== 'object') continue;
      for (const key of cityKeys) {
        const value = obj[key];
        if (typeof value !== 'string') continue;
        const city = value.trim();
        if (city && city.length <= 100 && !/\*{2,}|^\d+$/.test(city)) return city;
      }
    }
    return '';
  }


  // Aging maior vem primeiro: comparar timestamps reais, não os textos "Xd Yh Zmin".
  // A ordenação retorna nova lista, não muda a ordem original da pesquisa.
  function sortByAging(rows, nowMs = Date.now()) {
    const nowSeconds = Math.floor(nowMs / 1000);
    return (Array.isArray(rows) ? rows : [])
      .map((row, originalIndex) => ({row, originalIndex}))
      .sort((a, b) => {
        const aTime = Number(a.row?.timestamp);
        const bTime = Number(b.row?.timestamp);
        const aValid = Number.isFinite(aTime) && aTime > 0 && aTime <= nowSeconds;
        const bValid = Number.isFinite(bTime) && bTime > 0 && bTime <= nowSeconds;
        if (aValid !== bValid) return aValid ? -1 : 1;
        if (aValid && bValid && aTime !== bTime) return aTime - bTime;
        return a.originalIndex - b.originalIndex;
      })
      .map(item => item.row);
  }

  function copyTSV(rows, nowMs = Date.now()) {
    return sortByAging(rows, nowMs).map(row => [row.br, agingFrom(row.timestamp, nowMs), row.city || '']
      .map(value => String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim()).join('\t')).join('\n');
  }

  const api = Object.freeze({version: VERSION, normalize, parseBRs, routeTimestamp, eventTimestamp,
    flattenTracking, isNormalHubReceipt, isReturnHubReceipt, isSingle, matchesHub, firstHubSingle,
    agingFrom, formatReceived, buyerCity, sortByAging, copyTSV});
  globalThis[VERSION_KEY] = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();