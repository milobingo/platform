import {BingoStore} from './bingo-store.js';
import {projectedGameRules} from './game-rules.js';
import {automaticRules,patternRequirement} from './standard-show.js';
import {isPrivateVlampieV5Record} from './vlampie-v5-fixture.js';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function patternOverview(contract){
 if(!contract?.rounds)return '';
 return '<section aria-label="Rondes, patronen en prijzen"><h2>Jullie patronen en prijzen</h2>'+contract.rounds.map(round=>'<h3>'+escape(round.title)+'</h3>'+round.goals.map(goal=>{
  const pattern=goal.pattern;if(!pattern)return '';
  const explanation=patternRequirement(pattern);
  const selected=new Set(pattern.cells);
  const cells=Array.from({length:25},(_,index)=>'<span class="'+(selected.has(index)?'required ':'')+(index===12?'free':'')+'" aria-label="'+(index===12?'Vrij middenvak':'Rij '+(Math.floor(index/5)+1)+', kolom '+(index%5+1)+(selected.has(index)?', vereist':', niet vereist'))+'">'+(index===12?'★':selected.has(index)?'●':'·')+'</span>').join('');
  return '<article class="rule-goal"><h4>'+escape(pattern.title)+' → '+escape(goal.prize?.title||'')+'</h4><p>'+explanation+' Het middenvak is altijd vrij.</p><div class="rule-card" role="group" aria-label="'+escape(pattern.title)+'">'+cells+'</div>'+(goal.prize?.description?'<p>'+escape(goal.prize.description)+'</p>':'')+'</article>';
 }).join('')).join('')+'</section>';
}
export async function handlePublicRules(request,env){
 const url=new URL(request.url),html=url.pathname==='/spelregels';
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 if(!['GET','HEAD'].includes(request.method))return Response.json({error:{code:'method',message:'Alleen lezen is toegestaan.'}},{status:405,headers});
 const id=url.searchParams.get('game')||url.searchParams.get('spel')||'';
 let data,status=200;
 try{
  if(!/^[a-f0-9-]{36}$/.test(id))throw Object.assign(new Error('Kies eerst een show in de familieplek.'),{status:400});
  const row=await new BingoStore(env.DB).game(id);
  if(isPrivateVlampieV5Record(row?.data))throw Object.assign(new Error('Deze show bestaat niet.'),{status:404});
  if(!row?.data||!row.data.rulesPublication&&!automaticRules(row.data))throw Object.assign(new Error('Voor deze show zijn nog geen bindende regels gepubliceerd.'),{status:404});
  const rules=projectedGameRules(row.data);
  data={gameId:id,title:row.data.title,brandId:row.data.brandId,...rules};
 }catch(error){status=error.status||503;data={error:{code:'rules_unavailable',message:error.status?error.message:'De spelregels zijn tijdelijk niet beschikbaar.'}};}
 if(!html)return new Response(request.method==='HEAD'?null:JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
 const body=data.error?`<h1>Spelregels</h1><p>${escape(data.error.message)}</p>`:`<h1>${escape(data.title)}</h1><p>${data.published?`Bindende spelregels · versie ${data.version} · gepubliceerd ${escape(new Intl.DateTimeFormat('nl-NL',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Amsterdam'}).format(data.publishedAt))} (Europe/Amsterdam)`:'Spelregels vooraf · de server legt deze afspraken automatisch vast vóór deelname en bij de start.'}</p>${data.current||data.provisional?'':'<p role="alert">De voorbereiding is gewijzigd. Nieuwe deelname wacht op gecontroleerde publicatie van de actuele regels.</p>'}${data.rules.map(r=>`<article><h2>${escape(r.title)}</h2><p>${escape(r.text)}</p></article>`).join('')}${patternOverview(data.contract)}`;
 const vlampie=data.brandId==='vlampie'||data.error;
 const logo=vlampie?'<img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo">':'';
 const page=`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Bindende spelregels · ${vlampie?'Vlampie’s Oudejaarsbingo':'BingoShow'}</title>
 <style>
 @font-face{font-display:swap;font-family:'DM Sans';font-weight:100 1000;src:url('/assets/brand/dm-sans.woff2') format('woff2')}
 @font-face{font-display:swap;font-family:Manrope;font-weight:200 800;src:url('/assets/brand/manrope.woff2') format('woff2')}
 *{box-sizing:border-box}
 body{font:16px/1.6 'DM Sans',system-ui,sans-serif;margin:0;background:#f4f7fc;color:#0c1c3e}
 main{width:min(760px,94%);margin:40px auto;background:#fff;border-radius:24px;padding:clamp(24px,4vw,60px);box-shadow:0 15px 50px #1939640c;overflow-wrap:anywhere}
 main>img{display:block;width:min(186px,100%);margin:0 auto 30px}
 h1,h2{font:800 clamp(30px,3.8vw,52px)/1.15 Manrope,system-ui,sans-serif;letter-spacing:-.052em;margin:6px 0 32px}
 h2{font-size:20px;letter-spacing:-.03em;margin:16px 0}
 article,section{border-top:1px solid #dee5f5;padding:6px 0}
 p{white-space:pre-line;color:#536483}a{color:#194de5;font-weight:700}
 .rule-card{display:grid;grid-template-columns:repeat(5,minmax(0,32px));gap:4px;margin:16px 0}
 .rule-card span{display:grid;place-items:center;min-height:32px;border:1px solid #dee5f5;border-radius:5px}
 .rule-card .required{background:#194de5;color:white}.rule-card .free{background:#ffcf60;color:#0c1c3e}
 .rule-goal h4{font-size:1.1em;margin-bottom:0}
 @media print{body{background:white}main{width:100%;margin:0;box-shadow:none}article{break-inside:avoid}a{display:none}.rule-card{print-color-adjust:exact}}
 </style><main>${logo}${body}<p><a href="/spelen${id?'?spel='+encodeURIComponent(id):''}">Naar de familie-app</a></p></main></html>`;
 return new Response(request.method==='HEAD'?null:page,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; img-src 'self'; font-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
}
