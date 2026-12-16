'use strict';
const assert=require('node:assert/strict'),C=require('../src/aging-core.js');
let tests=0;
const check=(name,fn)=>{fn();tests++;console.log('OK '+tests+' '+name);};
const time=s=>Math.floor(Date.parse(s)/1000);
const early=time('2026-12-16T09:23:34-03:00'),late=time('2026-12-16T13:55:30-03:00');
const single=(ts,rest={})=>({id:ts,status:10,timestamp:ts,station_id:5459,
  station_name:'LM Hub_SC_Itajaí_Espinheiros',
  message:'Pedido chegou ao Last Mile Hub para entrega',tags:['Single'],...rest});
const wrap=(...nodes)=>({retcode:0,data:{tracking_list:nodes}});
check('ordem e duplicados',()=>{const p=C.parseBRs('br261234567890a BR261234567890B BR261234567890A');assert.deepEqual(p.ids,['BR261234567890A','BR261234567890B']);assert.equal(p.duplicates,1);});
check('inválidos',()=>assert.equal(C.parseBRs('AAA BR261234567890A').invalid.length,1));
check('limite 2000',()=>assert.equal(C.parseBRs(Array.from({length:2001},(_,i)=>'BR'+String(i).padStart(9,'0')).join('\n')).tooMany,true));
check('primeiro Single fora de ordem',()=>{const r=C.firstHubSingle(wrap(single(late),single(early)));assert.equal(r.timestamp,early);assert.equal(r.matchingReceipts,2);});
check('segundo Single não reinicia',()=>assert.equal(C.firstHubSingle(wrap(single(early),single(late))).timestamp,early));
check('dia seguinte não reinicia',()=>assert.equal(C.firstHubSingle(wrap(single(late+86400),single(early))).timestamp,early));
check('ignora outro hub',()=>assert.equal(C.firstHubSingle(wrap(single(early,{station_id:5422}),single(late))).timestamp,late));
check('sem receipt no hub',()=>assert.equal(C.firstHubSingle(wrap(single(early,{station_id:5422}))),null));
check('hub configurável',()=>assert.equal(C.firstHubSingle(wrap(single(early,{station_id:5422})),'5422').timestamp,early));
check('ignora Mass',()=>assert.equal(C.firstHubSingle(wrap(single(early,{tags:['Mass']}))),null));
check('ignora tag vazia',()=>assert.equal(C.firstHubSingle(wrap(single(early,{tags:null}))),null));
check('Single escalar',()=>assert.equal(C.firstHubSingle(wrap(single(early,{tags:null,tag:'Single'}))).timestamp,early));
check('Return pelo estado',()=>{const r=C.firstHubSingle(wrap(single(early,{status_name:'Retorno_Recebido_LMHub',message:'Pedido em devolução'})));assert.equal(r.timestamp,early);assert.equal(r.receiptType,'return');});
check('Return 10 com mensagem comprovada',()=>assert.equal(C.firstHubSingle(wrap(single(early,{message:'Pedido em devolução'}))).receiptType,'return'));
check('status normal PT',()=>assert.equal(C.firstHubSingle(wrap(single(early,{status_name:'LMHub_Recebido',message:'-'}))).timestamp,early));
check('status normal EN',()=>assert.equal(C.firstHubSingle(wrap(single(early,{event_name:'LMHub_Received',message:'-'}))).timestamp,early));
check('children',()=>assert.equal(C.firstHubSingle(wrap({status:1006,children:[single(early)]})).timestamp,early));
check('event_children',()=>assert.equal(C.firstHubSingle(wrap({status:1006,event_children:[single(early)]})).timestamp,early));
check('ignora sem timestamp',()=>assert.equal(C.firstHubSingle(wrap(single(early,{timestamp:0}))),null));
check('ms timestamp',()=>assert.equal(C.firstHubSingle(wrap(single(early,{timestamp:early*1000}))).timestamp,early));
check('fuso São Paulo',()=>assert.match(C.formatReceived(early),/16\/12\/2026.*09:23:34/));
check('aging exato',()=>assert.equal(C.agingFrom(early,(early+2*86400+3*3600+19*60)*1000),'2d 3h 19min'));
check('não mostra negativo',()=>assert.equal(C.agingFrom(early,(early-1000)*1000),'Data futura'));
check('cidade comprador',()=>assert.equal(C.buyerCity({data:{buyer_info:{buyer_city:'Itajaí'}}}),'Itajaí'));
check('cidade comprador aninhada',()=>assert.equal(C.buyerCity({data:{buyer_info:{address:{city:'Navegantes'}}}}),'Navegantes'));
check('não usa cidade da estação',()=>assert.equal(C.buyerCity({data:{station:{city:'Itajaí'}}}),''));
check('não usa cidade do vendedor',()=>assert.equal(C.buyerCity({data:{seller_info:{city:'Blumenau'}}}),''));
check('cópia TSV',()=>assert.equal(C.copyTSV([{br:'BR261234567890A',timestamp:early,city:'Itajaí'}],(early+3600)*1000),'BR261234567890A\t0d 1h 0min\tItajaí'));
check('linhas sem resultado',()=>assert.equal(C.copyTSV([{br:'BR261234567890B',timestamp:0,city:''}]),'BR261234567890B\t\t'));
const rt=time('2026-12-13T04:15:24-03:00');
const ret=(timestamp,extra={})=>single(timestamp,{status:10,message:'Pedido em devolução',tags:['Single'],...extra});
check('Return 13/12 04:15:24',()=>assert.equal(C.formatReceived(C.firstHubSingle(wrap(ret(rt))).timestamp),'13/12/2026, 04:15:24'));
check('Single Return seguinte não reinicia',()=>{const r=C.firstHubSingle(wrap(ret(rt+3600),ret(rt)));assert.equal(r.timestamp,rt);assert.equal(r.matchingReceipts,2);});
check('Return selecionado após Forward antigo',()=>{const r=C.firstHubSingle(wrap(single(rt-86400),ret(rt)));assert.equal(r.timestamp,rt);assert.equal(r.receiptType,'return');});
check('Return de outro Hub não substitui Forward',()=>assert.equal(C.firstHubSingle(wrap(single(rt-86400),ret(rt,{station_id:5422}))).receiptType,'normal'));
check('Return Mass não substitui Forward',()=>assert.equal(C.firstHubSingle(wrap(single(rt-86400),ret(rt,{tags:['Mass']}))).receiptType,'normal'));
check('Return sem tag Single é ignorado',()=>assert.equal(C.firstHubSingle(wrap(ret(rt,{tags:null}))),null));
check('status 10 sem indicação de recebimento é ignorado',()=>assert.equal(C.firstHubSingle(wrap(single(rt,{message:'-'}))),null));
check('Return pelo status textual sem mensagem',()=>assert.equal(C.firstHubSingle(wrap(ret(rt,{status:999,status_name:'Retorno_Recebido_LMHub',message:'-'}))).receiptType,'return'));
check('Return pelo status inglês',()=>assert.equal(C.firstHubSingle(wrap(ret(rt,{status:999,event_name:'Return_Received_LMHub',message:'-'}))).timestamp,rt));
check('Return aninhado em children',()=>assert.equal(C.firstHubSingle(wrap({children:[ret(rt)]})).timestamp,rt));
check('Return sozinho em outro Hub é ignorado',()=>assert.equal(C.firstHubSingle(wrap(ret(rt,{station_id:4300}))),null));
check('Missing não conta como recebimento',()=>assert.equal(C.firstHubSingle(wrap(single(rt,{status:999,message:'Order marked as missing'}))),null));
check('primeiro Return entre dois dias',()=>assert.equal(C.firstHubSingle(wrap(ret(rt+86400),ret(rt))).timestamp,rt));
check('aging do retorno pelo primeiro Single',()=>assert.equal(C.agingFrom(rt,(rt+3*86400+7*3600)*1000),'3d 7h 0min'));

const base=time('2026-12-16T20:00:00-03:00');
const now=(base+60)*1000;
const entries=[
  {br:'BR1H',timestamp:base-3600,city:'Penha'},
  {br:'BR2D',timestamp:base-2*86400,city:'Itajaí'},
  {br:'BR1D',timestamp:base-86400,city:'Navegantes'}
];
check('ordem decrescente 2d > 1d > 1h',()=>assert.deepEqual(C.sortByAging(entries,now).map(r=>r.br),['BR2D','BR1D','BR1H']));
check('copy TSV em aging decrescente',()=>assert.deepEqual(C.copyTSV(entries,now).split('\n').map(row=>row.split('\t')[0]),['BR2D','BR1D','BR1H']));
check('copy mantém cidade vinculada ao BR',()=>{const v=C.copyTSV(entries,now).split('\n');assert.equal(v[0].split('\t')[2],'Itajaí');assert.equal(v[1].split('\t')[2],'Navegantes');assert.equal(v[2].split('\t')[2],'Penha');});
check('aging copia valores numericamente corretos',()=>{const a=C.copyTSV(entries,now).split('\n');assert.deepEqual(a.map(v=>v.split('\t')[1]),['2d 0h 1min','1d 0h 1min','0d 1h 1min']);});
check('ordem de input original preservada',()=>{const before=entries.map(r=>r.br);C.sortByAging(entries,now);C.copyTSV(entries,now);assert.deepEqual(entries.map(r=>r.br),before);});
check('sem timestamp fica no fim',()=>{const e=[{br:'EMPTY',timestamp:0},entries[0],entries[1]];assert.deepEqual(C.sortByAging(e,now).map(r=>r.br),['BR2D','BR1H','EMPTY']);});
check('erros e pendentes ficam abaixo de idades conhecidas',()=>{const e=[{br:'ERROR',status:'Erro',timestamp:0},entries[2],{br:'PEND',status:'Pendente',timestamp:0}];assert.deepEqual(C.sortByAging(e,now).map(r=>r.br),['BR1D','ERROR','PEND']);});
check('datas futuras ficam após idades válidas',()=>{const e=[{br:'FUTURE',timestamp:base+3600},entries[0]];assert.deepEqual(C.sortByAging(e,now).map(r=>r.br),['BR1H','FUTURE']);});
check('timestamps iguais mantêm a ordem colada',()=>{const e=[{br:'B',timestamp:base-3600},{br:'A',timestamp:base-3600}];assert.deepEqual(C.sortByAging(e,now).map(r=>r.br),['B','A']);});
check('sem timestamp mantém a ordem colada',()=>{const e=[{br:'B',timestamp:0},{br:'A',timestamp:null}];assert.deepEqual(C.sortByAging(e,now).map(r=>r.br),['B','A']);});
check('não apaga nem cria BRs',()=>{const e=[...entries,{br:'NONE',timestamp:0}];const result=C.sortByAging(e,now);assert.equal(result.length,e.length);assert.deepEqual([...result].map(r=>r.br).sort(),e.map(r=>r.br).sort());});
check('vazio é válido',()=>assert.deepEqual(C.sortByAging([],now),[]));
console.log(tests+' testes aprovados');
