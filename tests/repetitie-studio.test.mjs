import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,normalizeBingoPlan} from '../server/bingo-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {lotingPrijzen} from '../frontend/oudejaarsprijzen.js';
import {kiesRepetitie,obsRepetitie,proefboeken} from '../server/repetitie-studio.js';
import {handleObsAccess,verifyObsAccess} from '../server/node-obs-access.js';
import {handlePlayerAuth} from '../server/player-auth.js';
import {dispatchNodeRequest} from '../server/node-runtime.js';

const origin='https://milo-staging.dgwebservices.nl',page='/api/repetitie';
async function fixture(t){
 const owner=crypto.randomUUID(),workspace=crypto.randomUUID();
 const env={APP_URL:origin,DB:createSqliteDatabase(':memory:'),MAIL_MODE:'allowlist',LIVEKIT_URL:'wrong',ORDER_MAIL_DELIVERY:()=>assert.fail()};
 const storage={DB:createSqliteDatabase(':memory:')};
 t.after(()=>{storage.DB.close();env.DB.close();});
 for(const db of [storage.DB,env.DB])await db.prepare("INSERT INTO app_user_roles(user_id,role) VALUES(?,'regie')").bind(owner).run();
 const open=async()=>({storage,owner,workspace});
 const store=new BingoStore(storage.DB);
 const id=async()=>{
  const game=makeGame({title:'Test',date:'2026-12-28T11:00',brandId:'vlampie',timeZone:'Europe/Amsterdam'},owner,origin);
  game.plan=normalizeBingoPlan(lotingPrijzen(maakOudejaarsplan(game.plan)),game);
  game.testOnly=true;game.repetitie={version:1};await store.create(game);return game.id;
 };
 const context={cookies:[],identity:{admin:true,method:'supabase',user:owner}};
 const req=(role,path=page,body)=>new Request(origin+path,{method:body?'POST':'GET',headers:{origin,cookie:role?'__Host-vlampie-oefenen='+workspace+'.'+role:''},body:body&&new URLSearchParams(body)});
 const visit=(...args)=>kiesRepetitie(req(...args),env,context,open);
 return {storage,owner,workspace,store,env,open,context,req,visit,id};
}
test('Repetitie blijft afgeschermd op staging en controleert het regieaccount per bezoek',async t=>{
 const h=await fixture(t);
 assert.equal(await h.visit(null,'/api/bingo/games'),null);
 assert.equal(await kiesRepetitie(h.req('regie'),{APP_URL:'https://milo.dgwebservices.nl'},h.context,h.open),null);
 for(const patch of [{admin:false},{method:'local'},{user:crypto.randomUUID()}])
  await assert.rejects(kiesRepetitie(h.req('regie'),h.env,{identity:{...h.context.identity,...patch}},h.open),{status:403});
 await assert.rejects(h.visit('gezin-13','/api/bingo/games'),{status:409});
 await assert.rejects(h.visit(null,page,{modus:'gezin-0'}),{status:400});
 const cross=new Request(origin+page,{method:'POST',headers:{origin:'https://example.invalid'},body:new URLSearchParams({modus:'regie'})});
 const res=await dispatchNodeRequest(cross,{env:h.env});
 assert.equal(res.status,403);
 assert.equal((await h.visit(null,page,{modus:'regie'})).response.headers.get('location'),page);
 assert.match(h.context.cookies.at(-1),/HttpOnly; Secure/);
 assert.equal((await h.visit('regie',page,{modus:'uit'})).response.status,303);
 assert.match(h.context.cookies.at(-1),/Max-Age=0/);
});
test('Geen bestellingen of mail, eigen media, nieuw gezinsprofiel en 12 unieke boekjes per oefenshow',async t=>{
 const h=await fixture(t),db=h.storage.DB;
 const id=await h.id(),second=await h.id();
 for(const path of ['/api/mail/send','/api/resend/settings','/api/livekit/settings','/api/broadcast/control','/api/bingo/games/'+id+'/orders','/api/bingo/games/'+id+'/duplicate'])
  await assert.rejects(h.visit('regie',path,{}),{status:403});
 const host=await h.visit('regie','/api/bingo/games');
 assert.equal(host.env.DB,db);assert.equal(host.env.MAIL_MODE,'disabled');assert.equal(host.env.LIVEKIT_URL,undefined);
 assert.equal(host.env.ORDER_MAIL_DELIVERY,undefined);
 assert.throws(()=>host.project({...h.context.identity,admin:false}),{status:403});
 const family=await h.visit('gezin-12','/api/livekit/preflight',{});
 assert.equal(family.project(h.context.identity).admin,false);
 assert.equal(family.identity.user,'gezin-12');
 assert.match(await (await h.visit('regie')).response.text(),/Maak 12 testboekjes/);
 await assert.rejects(h.visit('gezin-1',page,{proefboeken:id}),{status:403});
 assert.equal((await h.store.game(id)).data.books.length,0);
 const clicks=await Promise.allSettled([h.visit('regie',page,{proefboeken:id}),proefboeken(db,h.owner,id)]);
 assert.equal(clicks.filter(r=>r.status==='fulfilled').length,1);
 await assert.rejects(proefboeken(db,h.owner,id),{status:409});
 await proefboeken(db,h.owner,second);
 const g=(await h.store.game(id)).data;
 assert.equal(g.books.length,12);assert.equal(g.books.every(b=>b.admitted),true);
 assert.equal(new Set(g.books.map(b=>b.accountId)).size,12);
 await h.visit('regie',page,{kopie:id});
 const fresh=(await h.store.games()).find(row=>![id,second].includes(row.id)).data;
 assert.equal(fresh.books.length,0);assert.equal(fresh.repetitie.version,1);
 assert.deepEqual(fresh.plan.blocks,g.plan.blocks);
 const player=await handlePlayerAuth(h.req('gezin-12','/api/player/session'),{...family.env,AUTH_IDENTITY:family.identity});
 const info=await player.json();
 assert(!info.needsOnboarding&&info.authenticated&&!info.host);
 assert.equal((await db.prepare('select count(distinct code) as n from bingo_codes').first()).n,24);
 assert.equal((await h.env.DB.prepare('select count(*) as n from bingo_games').first()).n,0);
});
test('OBS vindt alleen de eigen repetitie en controleert de geheime helft, vervaldatum en bevoegdheid',async t=>{
 const h=await fixture(t),gameId=await h.id(),r=await h.visit('regie','/api/obs/access');
 const res=await handleObsAccess(new Request(origin+'/api/obs/access',{method:'POST',headers:{origin,'content-type':'application/json','x-milo-obs-manage':'1'},body:JSON.stringify({gameId,action:'create',expectedAccessId:null})}),{...r.env,AUTH_IDENTITY:r.identity});
 const {token}=await res.json();assert(token);
 const req=x=>new Request(origin+'/api/obs/session',{headers:{'x-milo-obs-token':x}});
 const target=await obsRepetitie(req(token),h.env,h.open);
 assert.equal(target.DB,h.storage.DB);
 assert.equal((await verifyObsAccess(req(token),target)).gameId,gameId);
 await assert.rejects(verifyObsAccess(req(token.slice(0,44)+'a'.repeat(43)),target),{status:401});
 await h.env.DB.prepare("UPDATE app_user_roles SET role='player'").run();
 await assert.rejects(obsRepetitie(req(token),h.env,h.open),{status:403});
});
