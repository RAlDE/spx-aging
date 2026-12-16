// SPX AGING Loader v1.0.0. O GitHub recebe apenas consultas do catálogo/código, nunca os BRs.
'use strict';
const REPO='RAlDE/spx-aging';
const PREFIX='https://raw.githubusercontent.com/'+REPO+'/';
const API='https://api.github.com/repos/'+REPO+'/commits/main';
const SOURCE='modules/aging/module.js';
const SPX=/^https:\/\/spx\.shopee\.com\.br(?:\/|$)/;
const pending=new Set();
let cache=null;
async function request(url,json=false){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetch(url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',
      signal:controller.signal,headers:{Accept:json?'application/vnd.github+json':'text/plain'}});
    if(!response.ok)throw Error('GitHub HTTP '+response.status);
    const text=await response.text();
    if(text.length>180000)throw Error('Arquivo GitHub excede o limite permitido.');
    return json?JSON.parse(text):text;
  }finally{clearTimeout(timer);}
}
async function latest(){
  const head=await request(API,true);
  const sha=String(head?.sha||'');
  if(!/^[a-f0-9]{40}$/.test(sha))throw Error('SHA GitHub inválido.');
  if(cache?.sha===sha)return cache;
  const root=PREFIX+sha+'/';
  const cat=JSON.parse(await request(root+'catalog.json'));
  const m=cat?.module;
  if(cat?.schemaVersion!==1||cat?.name!=='SPX-AGING'||m?.id!=='aging'||
     m?.path!==SOURCE||m?.enabled!==true||!/^\d+\.\d+\.\d+$/.test(m?.version||'')||
     JSON.stringify(m?.matches)!==JSON.stringify(['https://spx.shopee.com.br/*']))
     throw Error('Catálogo inválido.');
  const code=await request(root+SOURCE);
  if(code.length>90000||!code.startsWith('// SPX-AGING-MODULE:'+m.version+'\n')||
    !code.includes('SPX-AGING-CORE:'+m.version)||!code.includes('SPX-AGING:'+m.version))
    throw Error('Módulo incompleto ou versão divergente.');
  cache={sha,version:m.version,code};
  return cache;
}
function wrap(module){
  const v=JSON.stringify(module.version);
  return '(function(){'+
    'if(location.origin!=="https://spx.shopee.com.br")return "outside";'+
    'const old=globalThis.__SPX_AGING_PANEL__;'+
    'if(old?.open&&old.version==='+v+'){old.open();return "ok";}'+
    'if(old?.open)return "reload";\n'+module.code+'\nreturn "ok";})()';
}
async function badge(tabId,label,title){
  await chrome.action.setBadgeText({tabId,text:label});
  await chrome.action.setBadgeBackgroundColor({tabId,color:label==='ERR'?'#b91c1c':'#b45309'});
  await chrome.action.setTitle({tabId,title});
}
chrome.action.onClicked.addListener(async tab=>{
  if(!Number.isInteger(tab?.id)||!SPX.test(tab.url||'')||pending.has(tab.id))return;
  pending.add(tab.id);
  try{
    if(!chrome.userScripts?.execute)throw Error('Habilite Permitir scripts de usuário no Chrome 138+.');
    await badge(tab.id,'…','SPX AGING: consultando versão GitHub');
    const module=await latest();
    const result=await chrome.userScripts.execute({
      target:{tabId:tab.id},world:'MAIN',js:[{code:wrap(module)}]
    });
    const state=result?.[0]?.result;
    if(result?.[0]?.error||!['ok','reload'].includes(state))throw Error('Execução não confirmada na aba SPX.');
    if(state==='reload')await badge(tab.id,'F5','SPX AGING '+module.version+': copie resultados e recarregue o SPX.');
    else await badge(tab.id,'','SPX AGING '+module.version+' — clique para abrir/ocultar');
  }catch(error){
    console.error('[SPX AGING] Não foi possível abrir o painel',error?.message||error);
    const msg=String(error?.message||'');
    await badge(tab.id,'ERR',msg.includes('Permitir scripts')?msg:'AGING: verifique conexão, GitHub e Permitir scripts de usuário.').catch(()=>{});
  }finally{pending.delete(tab.id);}
});
