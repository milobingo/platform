import {store as localStorage,oudejaar} from './storage.js';
import {normalizedEntry} from '../server/site-entry.js';
import {defaultPresentation} from '../server/presentation-model.js';
import {regieApi} from './regie-api.js';
import {familieApi} from './familie-api.js';
import {studioApi} from './studio-api.js';
import {designApi} from './concepts.js';
import {broadcastApi} from './broadcast.js';

const current=new URL(location.href);
current.pathname=current.pathname.replace(/\/index\.html$|\/$/,'')||'/';
const normalized=normalizedEntry(current.href)||current;
if(normalized.pathname==='/mail/afmelden'){normalized.pathname='/spelen';normalized.searchParams.set('voorkeuren','1')}
if(normalized.pathname.startsWith('/spelen'))normalized.searchParams.set('demo','1');
localStorage.setItem('mf-production','vlampie');
if(normalized.pathname.startsWith('/spelen'))normalized.searchParams.set('brand','vlampie');
else normalized.searchParams.delete('brand');
for(const key of ['spel','show','game'])if(/^milo/i.test(normalized.searchParams.get(key)||''))normalized.searchParams.delete(key);
if(normalized.href!==location.href)history.replaceState(null,'',normalized.href);
window.__MILO_LOCAL_PREVIEW_AVAILABLE__=true;
document.documentElement.dataset.workspace='react-sterrenplein';
const original=globalThis.fetch.bind(globalThis);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const read=(key,fallback)=>JSON.parse(localStorage.getItem(key)||'null')??fallback;
async function endpoint(path,method,body,url){
 if(path==='/api/auth/session')return {configured:true,localAvailable:true,authenticated:location.pathname!=='/login',role:'regie',user:{name:'Demo',email:'studio@example.invalid'},googleConfigured:false};
 if(path==='/auth/verify'&&body.token!=='123456')throw Error('Gebruik de oefencode 123456.');
 if(['/auth/otp','/auth/local','/auth/google','/auth/verify','/auth/logout'].includes(path)){
  const target=new URL(body.next||'/',location.origin);
  const next=target.origin===location.origin&&!target.pathname.startsWith('//')
    ?target.pathname+target.search+target.hash:'/';
  return {ok:true,next,url:next};
 }
 if(path==='/api/presentation/document'){
  let data=read('mf-demo-presentations',{document:defaultPresentation(),revision:1});
  if(body.document){data={document:body.document,revision:data.revision+1};localStorage.setItem('mf-demo-presentations',JSON.stringify(data))}
  return data;
 }
 if(['/api/openai/status','/api/livekit/settings','/api/resend/settings','/api/livekit/preflight','/api/calls/settings'].includes(path))return {configured:false,canManage:false,disabled:true,keyConfigured:false,source:'disabled',revision:1,deliveryMode:'disabled',allowedRecipients:[],connectionTest:{tested:false},settingsConfigured:false};
 if(path==='/api/show-design')return designApi(method,body,url);
 if(path==='/api/output'||path.startsWith('/api/broadcast/')||path==='/api/obs/access')return broadcastApi(path,method,body,url);
 if(path.startsWith('/api/vlampie-v5')||path.startsWith('/api/studio-3d'))return studioApi(path,method,body,url);
 if(location.pathname.startsWith('/spelen')||path.startsWith('/api/player/')){
  const family=await familieApi(path,method,body,url);
  if(family!==undefined)return family;
 }
 if(path.startsWith('/api/characters')||path.startsWith('/api/bingo'))return regieApi(path,method,body,url);
 if(path.startsWith('/api/live-calls'))return {calls:[],status:'idle',available:false,configured:false,simulated:true};
}
globalThis.fetch=async (input,init={})=>{
 const u=new URL(input instanceof Request?input.url:input,location.href);
 const method=(init.method||input?.method||'GET').toUpperCase();
 if(['blob:','data:'].includes(u.protocol))return original(input,init);
 if(u.origin!==location.origin)return json({error:{message:'Externe verbindingen staan uit in deze oefenomgeving.'}},403);
 if(!/^\/(api|auth)\//.test(u.pathname)&&method==='GET')return original(input,init);
 init.signal?.throwIfAborted?.();
 let body=init.body??{};
 if(typeof body==='string'){try{body=JSON.parse(body)}catch{}}
 try{
  const result=await endpoint(u.pathname,method,body,u);
  if(result instanceof Response)return result;
  if(result instanceof Blob||result instanceof ArrayBuffer)return new Response(result);
  if(result!==undefined)return json(result);
  return json({error:{message:'Dit onderdeel gebruikt een externe dienst. Er is niets verstuurd.'}},400);
 }catch(e){if(e.name==='AbortError')throw e;return json({error:{message:e.message,code:e.code||'demo'}},e.status>=400&&e.status<600?e.status:400)}
};
document.addEventListener('click',event=>{
 const anchor=event.target.closest('a[href]');if(!anchor)return;
 const url=new URL(anchor.href,location.href);
 if(url.origin!==location.origin)return;
 const match=url.pathname.match(/^\/api\/bingo\/games\/([^/]+)\/(.+)$/);
 if(match&&match[2].startsWith('report'))anchor.href='/verslag?spel='+match[1];
 else if(match&&match[2].endsWith('pdf')){
  const mode=url.searchParams.get('mode')==='mono'?'mono':'color';
  const layout=url.searchParams.get('layout')==='staple'?'staple':'fold';
  anchor.href='/assets/vlampie-print/'+layout+'-'+mode+'.pdf';
 }else if(url.pathname==='/spelen'&&!url.searchParams.has('brand')){
  url.searchParams.set('brand','vlampie');url.searchParams.set('demo','1');anchor.href=url.href;
 }
 if(oudejaar){
  const next=new URL(anchor.href);
  if(['/','/spelen','/regie','/uitzending','/verslag','/spelregels','/bingo','/bingo/'].includes(next.pathname)&&!next.searchParams.has('oudejaar')){
   next.searchParams.set('oudejaar','1');
   anchor.href=next.href;
  }
 }
},true);
