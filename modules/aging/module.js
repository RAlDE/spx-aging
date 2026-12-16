// SPX-AGING-MODULE:0.1.2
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

/* SPX-AGING:0.1.2 — interface interna ao SPX, somente consultas GET. */
(() => {
  'use strict';
  const EXISTING_KEY = '__SPX_AGING_PANEL__';
  const C = globalThis.__SPX_AGING_CORE__;
  if (!C || C.version !== '0.1.2') {
    console.warn('[SPX-AGING] Módulo core indisponível ou incompatível.');
    return;
  }
  if (globalThis[EXISTING_KEY]?.open) {
    globalThis[EXISTING_KEY].open();
    return;
  }
  if (location.origin !== 'https://spx.shopee.com.br') return;

  const host = document.createElement('div');
  host.id = 'spx-aging-overlay-v010';
  host.style.cssText = 'position:fixed;z-index:2147483645;top:145px;left:18px;width:840px;max-width:calc(100vw - 36px);pointer-events:auto';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      :host{all:initial}*,*::before,*::after{box-sizing:border-box}
      .shell{background:#0a0b0e;border:1px solid #ff710a;color:#f4f5f8;border-radius:12px;box-shadow:0 14px 45px #000a;font:13px/1.38 Arial,sans-serif;overflow:hidden;min-width:290px;}
      header{background:#ff710a;color:#130f0d;display:flex;align-items:center;gap:12px;padding:10px 13px;cursor:move;user-select:none}
      header b{font-size:18px;letter-spacing:.2px}header small{font-size:11px;opacity:.7}header .grow{flex:1}header button{background:#111;color:white;border:none;border-radius:6px;cursor:pointer;font:bold 15px Arial;width:28px;height:28px}
      .main{padding:13px;display:grid;gap:9px}.hint{color:#b0b3bd;font-size:12px}label{display:flex;align-items:center;gap:6px;color:#e7e7e7;font-weight:bold}
      textarea,input{background:#171a20;border:1px solid #3d424a;color:#f3f3f3;padding:9px;border-radius:6px;font:12px Arial;outline:none}
      textarea{width:100%;height:86px;resize:vertical;line-height:1.5}input[type=text]{min-width:60px;width:100%}textarea:focus,input:focus{border-color:#ff710a}
      .tools{display:grid;grid-template-columns:130px 1fr;gap:10px;align-items:end}.controls{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
      button.action{background:#ff710a;border:1px solid #ff710a;color:#17110d;padding:8px 13px;cursor:pointer;border-radius:6px;font:700 12px Arial;min-height:33px}
      button.action.secondary{color:#eee;background:#20232a;border-color:#424751}button.action:disabled{opacity:.45;cursor:not-allowed}
      .stats{display:flex;flex-wrap:wrap;gap:10px;padding:7px 0;color:#ccc}.stats strong{color:#ffb269}
      .list{max-height:320px;min-height:70px;overflow:auto;border:1px solid #292d33;border-radius:6px}
      table{border-collapse:collapse;width:100%;font:12px Arial,sans-serif;white-space:nowrap}
      th{background:#24272e;color:#ffbc81;text-align:left;position:sticky;top:0;z-index:1;font-size:11px;padding:9px;border-bottom:1px solid #444}
      td{padding:7px 9px;border-bottom:1px solid #282b30}tr:nth-child(even){background:#111319}td:nth-child(1){font-weight:700;color:#f5f6f8}
      .muted{color:#9ba1ae}.ok{color:#a4e7b8}.warn{color:#ffbf71}.error{color:#ff9090}
      .notice{background:#1a1b1e;color:#c5b8a8;border-left:2px solid #ff710a;padding:7px 9px;font-size:11px}
      .collapsed .main{display:none}.collapsed{width:100%}
      .footer{color:#9499a5;font-size:11px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .feedback{min-height:18px;font-size:12px;color:#edb278}
      @media(max-width:700px){.tools{grid-template-columns:1fr}th,td{font-size:10px;padding:6px}}
    </style>
    <div class="shell" id="shell">
      <header id="drag"><b>SPX AGING</b><small>v0.1.2</small><span class="grow"></span><button id="collapse" title="Minimizar">−</button><button id="hide" title="Ocultar">×</button></header>
      <div class="main">
        <div class="hint">Cole os BRs. O aging começa no <b>primeiro Single</b> do Hub escolhido (normal ou retorno). <b>Resultados e cópia: maior aging primeiro.</b></div>
        <textarea id="brs" placeholder="BR261234567890A&#10;BR261234567890B&#10;..." spellcheck="false" aria-label="Lista de BRs"></textarea>
        <div class="tools">
          <div><label for="hub">ID do LM Hub</label><input id="hub" type="text" value="5459" inputmode="numeric" maxlength="9" title="Estação do recebimento: 5459 para Itajaí/Espinheiros" /></div>
          <div><label for="filter">Pesquisar nos resultados</label><input id="filter" type="text" placeholder="BR ou cidade" /></div>
        </div>
        <div class="controls">
          <button class="action" id="start">Pesquisar aging</button>
          <button class="action secondary" id="stop" disabled>Parar</button>
          <button class="action secondary" id="copy" disabled>Copiar BR + Aging + Cidade</button>
          <button class="action secondary" id="clear">Limpar</button>
        </div>
        <div class="stats" id="stats">Nenhuma pesquisa iniciada.</div>
        <div class="feedback" id="feedback" role="status"></div>
        <div class="list"><table><thead><tr><th>BR</th><th>1º Single no Hub</th><th>Aging ↓</th><th>Cidade</th><th>Situação</th></tr></thead><tbody id="rows"></tbody></table></div>
        <div class="notice">Consulta apenas os dados permitidos à sua sessão SPX. Não envia planilhas, não altera pedidos nem modifica cookies. Cidade aparece somente se um campo confiável estiver disponível. Máximo: 2.000 BRs; até 4 consultas simultâneas. Uso e volume devem ser autorizados.</div>
        <div class="footer"><span>Fuso: America/Sao_Paulo • Idade atualizada a cada minuto</span><span>Resultados apenas nesta aba, até recarregar</span></div>
      </div>
    </div>`;

  (document.documentElement || document.body).appendChild(host);
  const $ = id => root.getElementById(id);
  const state = {running:false, stop:false, rows:[], done:0, cityCount:0, noReceipt:0, generation:0};
  const setFeedback = message => { $('feedback').textContent = String(message || ''); };
  const NOW = () => Date.now();
  function renderStats() {
    const count = state.rows.length;
    if (!count) { $('stats').textContent = 'Nenhuma pesquisa iniciada.'; return; }
    $('stats').innerHTML = '';
    for (const [label, value] of [['BRs', count], ['Consultados', state.done], ['Sem Single', state.noReceipt], ['Com cidade', state.cityCount]]) {
      const span = document.createElement('span');span.append(label+': ');
      const strong = document.createElement('strong'); strong.textContent = String(value);span.append(strong); $('stats').append(span);
    }
  }
  function cell(text) { const td=document.createElement('td');td.textContent=String(text??'');return td; }
  function drawTable() {
    const fragment = document.createDocumentFragment();
    for (const row of state.rows) {
      const tr = document.createElement('tr');
      const cells = [cell(row.br),cell('—'),cell('—'),cell('—'),cell('Pendente')];
      for (const td of cells) tr.append(td);
      row.elements = {tr,cells};fragment.append(tr);
    }
    $('rows').replaceChildren(fragment);
    filterResults();
  }
  function sortDisplayedRows() {
    // Só reorganiza as linhas ao fim da consulta: evita movimentar milhares
    // de elementos DOM a cada conclusão dos quatro workers.
    const ordered = C.sortByAging(state.rows, NOW());
    $('rows').replaceChildren(...ordered.map(row => row.elements?.tr).filter(Boolean));
    filterResults();
  }
  function drawRow(row) {
    if (!row.elements) return;
    const t = row.elements.cells;
    t[1].textContent = C.formatReceived(row.timestamp) || '—';
    t[2].textContent = C.agingFrom(row.timestamp, NOW()) || '—';
    t[3].textContent = row.city || '—';
    t[4].textContent = row.status === 'Concluído' && row.receiptType === 'return'
      ? 'Concluído · Retorno' : (row.status || 'Pendente');
    t[4].className = row.status === 'Concluído' ? 'ok' : row.status === 'Sem Single no Hub' ? 'warn' : row.status === 'Pendente' ? 'muted' : 'error';
  }
  function filterResults() {
    const q=C.normalize($('filter').value).replace(/_/g,'');
    for (const row of state.rows) {
      if (!row.elements) continue;
      row.elements.tr.hidden = Boolean(q) && !C.normalize(row.br+' '+row.city).replace(/_/g,'').includes(q);
    }
  }
  function setBusy(value) {
    state.running=value;
    $('start').disabled=value;
    $('stop').disabled=!value;
    $('clear').disabled=value;
    $('hub').disabled=value;
    $('brs').disabled=value;
    $('copy').disabled=!state.rows.length;
  }
  class QueryError extends Error { constructor(message,blocked=false){super(message);this.blocked=blocked;} }
  async function getJson(path) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    try {
      const response=await fetch(path, {method:'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal});
      if ([401,403,429].includes(response.status)) throw new QueryError('SPX respondeu HTTP '+response.status+'; pesquisa interrompida.',true);
      if (!response.ok) throw new QueryError('HTTP '+response.status);
      const result=await response.json();
      if (result?.retcode !== undefined && result.retcode !== 0) {
        throw new QueryError('SPX retornou código '+String(result.retcode),[401,403,429].includes(Number(result.retcode)));
      }
      return result;
    } catch(error) {
      if(error?.name==='AbortError')throw new QueryError('Tempo de consulta excedido');
      throw error;
    } finally {clearTimeout(timer);}
  }
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function lookupRow(row, stationId) {
    const endpoint='/api/fleet_order/order/detail/';
    const suffix='?shipment_id='+encodeURIComponent(row.br);
    const tracking=await getJson(endpoint+'tracking_info'+suffix);
    const list=tracking?.data?.tracking_list ?? tracking?.tracking_list;
    if (!Array.isArray(list))throw new QueryError('Rastreio sem lista de eventos');
    const first=C.firstHubSingle(tracking,stationId);
    row.timestamp=first?.timestamp||0;
    row.receiptType=first?.receiptType||'';
    row.matchingReceipts=first?.matchingReceipts||0;
    row.status=first?'Concluído':'Sem Single no Hub';
    // Cidade opcional e não interfere no cálculo do aging.
    try {
      const trade=await getJson(endpoint+'trade_info'+suffix);
      row.city=C.buyerCity(trade);
    } catch(error) {
      if(error?.blocked) throw error;
      row.city='';
    }
  }
  async function startSearch() {
    if (state.running) return;
    const p=C.parseBRs($('brs').value,2000);
    if (!p.ids.length) {setFeedback('Cole pelo menos um BR válido para pesquisar.');return;}
    if (p.tooMany) {setFeedback('Limite de 2.000 BRs únicos por consulta. Nenhuma requisição enviada.');return;}
    if (p.invalid.length) {setFeedback('Existem '+p.invalid.length+' entradas inválidas (ex.: '+p.invalid.slice(0,3).join(', ')+'). Corrija antes de pesquisar.');return;}
    const hub=$('hub').value.trim();
    if (!/^\d{1,9}$/.test(hub)) {setFeedback('Informe o ID numérico do LM Hub.');return;}
    // Preserva deduplicação/ordem do input; a exibição e a cópia são ordenadas pelo aging.
    state.rows=p.ids.map(br=>({br, timestamp:0,city:'',status:'Pendente'}));
    state.done=0;state.cityCount=0;state.noReceipt=0;state.stop=false;
    const current=++state.generation;
    drawTable();renderStats();setBusy(true);
    setFeedback('Consultando... '+p.ids.length+' BRs únicos'+(p.duplicates?' ('+p.duplicates+' duplicados removidos)':'')+'.');
    let next=0;
    const worker=async()=>{
      while (!state.stop && current===state.generation) {
        const i=next++;
        if(i>=state.rows.length)break;
        const row=state.rows[i];
        try {
          await lookupRow(row,hub);
        } catch(error) {
          row.status='Erro: '+String(error?.message||'Consulta indisponível').slice(0,70);
          if(error?.blocked){state.stop=true;setFeedback('Consulta interrompida por recusa/limite do SPX. Nenhuma tentativa automática de contorno.');}
        } finally {
          state.done++;
          if(!row.timestamp && row.status==='Sem Single no Hub')state.noReceipt++;
          if(row.city)state.cityCount++;
          drawRow(row);renderStats();
        }
        if (!state.stop) await delay(140);
      }
    };
    try { await Promise.all(Array.from({length:Math.min(4,state.rows.length)},worker)); }
    finally {
      const stopped=state.stop;
      sortDisplayedRows();
      setBusy(false);
      $('stop').disabled=true;
      if(!stopped)setFeedback('Pesquisa concluída: '+state.done+' / '+state.rows.length+' BRs.');
      else if(!$('feedback').textContent.includes('interrompida'))setFeedback('Pesquisa interrompida: '+state.done+' / '+state.rows.length+' BRs concluídos.');
    }
  }
  async function copyResults() {
    if (!state.rows.length) return;
    const content=C.copyTSV(state.rows,NOW());
    try { await navigator.clipboard.writeText(content);setFeedback('Copiados '+state.rows.length+' BRs por aging decrescente: BR, Aging, Cidade (sem cabeçalho).'); }
    catch(error) {
      const input=document.createElement('textarea');input.value=content;
      document.body.append(input); input.select();
      const ok=document.execCommand('copy'); input.remove();
      setFeedback(ok?'Dados copiados.':'Não foi possível copiar automaticamente; verifique as permissões do navegador.');
    }
  }
  $('start').addEventListener('click',startSearch);
  $('stop').addEventListener('click',()=>{state.stop=true;setFeedback('Parada solicitada. As consultas já iniciadas serão concluídas.');});
  $('copy').addEventListener('click',copyResults);
  $('filter').addEventListener('input',filterResults);
  $('clear').addEventListener('click',()=>{state.rows=[];state.done=0;state.noReceipt=0;state.cityCount=0;$('brs').value='';$('filter').value='';$('rows').replaceChildren();renderStats();setFeedback('Dados locais limpos.');$('copy').disabled=true;});
  $('collapse').addEventListener('click',()=>{const collapsed=$('shell').classList.toggle('collapsed');$('collapse').textContent=collapsed?'+':'−';});
  $('hide').addEventListener('click',()=>{host.style.display='none';});
  globalThis[EXISTING_KEY]={open(){host.style.display='block';$('shell').classList.remove('collapsed');$('collapse').textContent='−';},version:'0.1.2'};
  // Evita mover a caixa além da tela e preserva os campos dos outros módulos.
  let drag=null;
  $('drag').addEventListener('pointerdown',event=>{
    if(event.button!==0||event.target.closest('button'))return;
    const rect=host.getBoundingClientRect();
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top};
    $('drag').setPointerCapture(event.pointerId);event.preventDefault();
  });
  $('drag').addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const left=Math.max(0,Math.min(window.innerWidth-70,drag.left+event.clientX-drag.x));
    const top=Math.max(0,Math.min(window.innerHeight-40,drag.top+event.clientY-drag.y));
    host.style.left=left+'px';host.style.top=top+'px';
  });
  const endDrag=()=>{drag=null;};
  $('drag').addEventListener('pointerup',endDrag);
  $('drag').addEventListener('pointercancel',endDrag);
  setInterval(()=>{
    for(const row of state.rows) if(row.timestamp && row.elements)row.elements.cells[2].textContent=C.agingFrom(row.timestamp,NOW());
  },60000);
})();
