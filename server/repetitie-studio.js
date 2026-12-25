import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createStorageEnvironment} from './node-storage.js';
import {maakRepetitie} from './repetitie-kopie.js';
import {BingoStore} from './bingo-store.js';
import {generateBooks} from './bingo-model.js';
import {publishGameRules} from './game-rules.js';
import {isOudejaarsShow} from './vlampie-v5-minigames.js';
import {readCookie} from './player-identity.js';
import {repetitiePagina} from './repetitie-pagina.js';

const origin='https://milo-staging.dgwebservices.nl';
const root='/srv/sites/milobingo-staging/shared/priverepetitie';
const cookie='__Host-vlampie-oefenen';
const route='/api/repetitie';
const valid=/^(?:regie|gezin-(?:[1-9]|1[0-2]))$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const failure=(status=403,message='Open de besloten repetitie met het aangewezen regieaccount.')=>Object.assign(new Error(message),{status,code:'repetitie'});
const sessions=new Map();
const fictief=n=>'gezin-'+n;
const isStudio=(request,env)=>env.APP_URL===origin&&new URL(request.url).origin===origin;
const isRepetitie=g=>g.testOnly===true&&g.repetitie?.version===1&&isOudejaarsShow(g);

async function openStudio(){
 let config;
 try{config=JSON.parse(await readFile(join(root,'actief.json'),'utf8'));}
 catch(e){if(e.code==='ENOENT')return null;throw e;}
 const {workspace,owner}=config;
 if(!uuid.test(workspace)||!uuid.test(owner))throw failure(503);
 if(!sessions.has(workspace)){
  const dir=join(root,workspace);
  const opening=createStorageEnvironment({SQLITE_PATH:join(dir,'oefen.sqlite'),OBJECT_STORAGE_PATH:join(dir,'opslag')})
   .catch(err=>{sessions.delete(workspace);throw err;});
  sessions.set(workspace,opening);
 }
 return {owner,workspace,storage:await sessions.get(workspace)};
}

function environment(env,{storage}){
 // Only the isolated data stores are available to the rehearsal. Provider
 // credentials, delivery adapters and cloud endpoints are never inherited.
 return {DB:storage.DB,SETTINGS:storage.SETTINGS,APP_URL:origin,NODE_ENV:env.NODE_ENV,
  VLAMPIE_SETTINGS_KEY:env.VLAMPIE_SETTINGS_KEY,VLAMPIE_OEFENSTUDIO:true,
  MAIL_MODE:'disabled',MAIL_ENVIRONMENT:'staging',MAIL_PROVIDER_FETCH:async()=>new Response(null,{status:403}),
  MILO_BROADCAST_CONFIG:'/etc/milobingo-broadcast/staging.json'};
}

function checkAdmin(identity,owner){
 if(!identity?.admin||identity.method!=='supabase'||identity.user!==owner)throw failure();
}

export async function proefboeken(db,owner,id){
 if(!uuid.test(id))throw failure(400);
 const store=new BingoStore(db);
 const check=g=>{
  if(!g||g.ownerId!==owner||!isRepetitie(g)||g.status!=='draft'||g.books.length||g.batches.length||g.ordering?.enabled)
   throw failure(409,'Kies een lege repetitie die nog niet gestart is.');
 };
 check((await store.game(id))?.data);
 const people=[];
 for(let n=1;n<=12;n++){
  const accountId=fictief(n);
  const {family:data}=await store.editFamily(accountId,accountId+'@example.invalid',f=>{
   if(f.profiles.length)return;
   const name='Proefspeler '+String.fromCharCode(64+n);
   const p={id:crypto.randomUUID(),name,dateOfBirth:'1996-01-01',age:30};
   f.profiles.push(p);
   Object.assign(f,{accountProfileId:p.id,ownerName:name,onboardingComplete:true});
  });
  const p=data.profiles.find(p=>p.id===data.accountProfileId);
  if(!p)throw failure(409,'Controleer het testprofiel van gezin '+n+'.');
  people.push({accountId,profileId:p.id,name:p.name,age:p.age});
 }
 await store.mutate(id,{},g=>{
  check(g);
  publishGameRules(g);
  generateBooks(g,people.length,crypto.randomUUID());
  g.books.forEach((b,i)=>Object.assign(b,people[i]));
 });
}

function switchMode(context,modus,workspace){
 const off=modus==='uit';
 context.cookies.push(cookie+'='+(off?'':workspace+'.'+modus)+'; Path=/; HttpOnly; Secure; SameSite=Lax'+(off?'; Max-Age=0':''));
 return new Response(null,{status:303,headers:{Location:off?'/':modus==='regie'?route:'/spelen?tab=participate'}});
}

export async function kiesRepetitie(request,env,context,open=openStudio){
 if(!isStudio(request,env))return null;
 const path=new URL(request.url).pathname;
 const value=readCookie(request,cookie);
 if(path!==route&&!value)return null;
 if(!context.identity.user){
  if(path===route&&request.method==='GET')return {response:new Response('<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Vlampie • Repetitie</title><body style="font:1.15rem/1.6 system-ui;max-width:36rem;margin:10vh auto;padding:1rem"><h1>Besloten repetitie</h1><p><a href="/" target="_blank" rel="noopener">Log in op staging met je regieaccount</a> en kom daarna hier terug.</p><a href="/api/repetitie">Open de repetitie</a></body></html>',{headers:{'Content-Type':'text/html; charset=utf-8'}})};
  return null;
 }
 if(!context.identity.admin||context.identity.method!=='supabase')throw failure();
 const studio=await open();
 if(!studio)throw failure(503,'Er is nog geen repetitie klaargezet.');
 const {owner,workspace,storage}=studio;
 checkAdmin(context.identity,owner);
 const [selected,role,...extra]=value.split('.');
 const modus=selected===workspace&&!extra.length&&valid.test(role)?role:'uit';
 if(path===route){
  if(request.method==='POST'){
   if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))throw failure(415);
   const data=new URLSearchParams(await request.text());
   if(data.size!==1)throw failure(400);
   const next=data.get('modus');
   if(next!==null&&next!=='uit'&&!valid.test(next))throw failure(400);
   if(next==='uit'||valid.test(next))return {response:switchMode(context,next,workspace)};
   if(modus!=='regie')throw failure();
   if(data.has('proefboeken'))await proefboeken(storage.DB,owner,data.get('proefboeken'));
   else if(data.has('kopie')){
    const store=new BingoStore(storage.DB);
    const source=(await store.game(data.get('kopie')))?.data;
    if(!source||source.ownerId!==owner||!isRepetitie(source))throw failure();
    const count=(await store.games()).length;
    if(count>=30)throw failure(409,'Er zijn al dertig oefenshows.');
    // Read-only view of this rehearsal's photos. The new show gets independent
    // object IDs, including when duplicating a show after its last round.
    const copy=await maakRepetitie({source,sourceSettings:{get:k=>storage.SETTINGS.get(k)},targetSettings:storage.SETTINGS,
     ownerId:owner,origin,title:'Oudejaarsbingo · Repetitie '+(count+1),date:source.date});
    publishGameRules(copy);
    await store.create(copy);
   }else throw failure(400);
   return {response:new Response(null,{status:303,headers:{Location:route}})};
  }
  if(request.method!=='GET')throw failure(405);
  const shows=modus==='uit'?[]:(await new BingoStore(storage.DB).games())
   .filter(r=>r.owner_id===owner&&isRepetitie(r.data))
   .map(({data:g})=>({id:g.id,title:g.title,books:g.books.length,status:g.status})).sort((a,b)=>a.title.localeCompare(b.title,'nl'));
  const html=repetitiePagina({modus,shows});
  return {response:new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}})};
 }
 if(modus==='uit')throw failure(409,'De repetitie is vernieuwd. Kies je rol via /api/repetitie.');
 const write=!['HEAD','GET'].includes(request.method);
 if(write&&path!=='/api/livekit/preflight'&&(/^\/api\/(?:mail|resend|broadcast|livekit)(?:\/|$)/.test(path)||/\/(?:orders|duplicate)(?:\/|$)/.test(path)||path==='/api/bingo/games'))
  throw failure(403,'Deze handeling is uitgeschakeld in de repetitie.');
 const project=identity=>{
  checkAdmin(identity,owner);
  return modus==='regie'?{...identity,email:'regie@example.invalid'}:
   {user:modus,method:'supabase',email:modus+'@example.invalid',role:'player',admin:false};
 };
 return {env:environment(env,studio),identity:project(context.identity),project};
}

// OBS has no browser login. A locator can only select the store, the normal
// scope, secret, revocation and expiry checks still apply to every request.
export async function obsRepetitie(request,env,open=openStudio){
 if(!isStudio(request,env))return env;
 const token=request.headers.get('x-milo-obs-token')||'';
 if(!/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(token))return env;
 const studio=await open();
 if(!studio)return env;
 const hit=await studio.storage.DB.prepare("SELECT owner_id FROM studio_outputs WHERE json_extract(document,'$.obsAccess.id') = ?").bind(token.split('.')[0]).first();
 if(!hit||hit.owner_id!==studio.owner)return env;
 const role=await env.DB.prepare('SELECT role FROM app_user_roles WHERE user_id = ?').bind(studio.owner).first();
 if(role?.role!=='regie')throw failure();
 return environment(env,studio);
}
