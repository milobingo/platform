import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {generateBooks,makeGame} from '../server/bingo-model.js';
import {assertFamilyBooksOpen} from '../server/family-books.js';
import {publishGameRules} from '../server/game-rules.js';
import {handleBingo} from '../server/bingo.js';
import {obsShowMoment} from '../server/show-moments.js';
import {confirmPreShowIntro,preShowDisplay,preShowState,PRESHOW_COUNTDOWN_MS} from '../server/preshow.js';

const origin='https://preshow.example.invalid',uuid=()=>crypto.randomUUID();
async function database(t){
 const url=process.env.MILO_TEST_DATABASE_URL;
 if(!url){const db=createSqliteDatabase(':memory:');t.after(()=>db.close());return db;}
 const source=new URL(url);
 assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname),'Use only an isolated local test database');
 const admin=new Pool({connectionString:url}),schema='preshow_'+uuid().replaceAll('-','');let db;
 await admin.query('CREATE SCHEMA '+schema);
 t.after(async()=>{try{await db?.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}finally{await admin.end();}});
 const client=await admin.connect();
 try{
  await client.query('SET search_path TO '+schema);
  const migrations=new URL('../supabase/migrations/',import.meta.url);
  for(const name of (await readdir(migrations)).filter(n=>n.endsWith('.sql')).sort())await client.query((await readFile(new URL(name,migrations),'utf8')).replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));
 }finally{client.release();}
 source.searchParams.set('options','-c search_path='+schema);
 db=await createPostgresDatabase(source.toString(),{allowLoopback:true});return db;
}
async function fixture(t){
 const DB=await database(t),store=new BingoStore(DB),owner=uuid(),family=uuid(),profileId=uuid(),regieId=uuid();
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 const game=makeGame({title:'Fictieve voorfase',date:'2027-12-31T10:00:00Z',timeZone:'Europe/Amsterdam',brandId:'vlampie',roundCount:4},owner,origin);
 generateBooks(game,3,'fictieve-voorfase');
 publishGameRules(game);
 await store.editFamily(family,'fictief@example.invalid',f=>{f.profiles=[{id:profileId,name:'Fictieve speler',age:30}];});
 Object.assign(game.books[0],{accountId:family,profileId,name:'Fictieve speler',age:30});
 await store.create(game);
 const read=async()=>(await store.game(game.id)).data;
 const call=async(path,body,{status=200,user=owner,admin=user===owner,headers={},method=body?'POST':'GET'}={})=>{
  const request=new Request(origin+'/api/bingo/games/'+game.id+'/'+path,{method,headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1',...headers},...(body?{body:JSON.stringify(body)}:{})});
  const response=await handleBingo(request,{DB,AUTH_IDENTITY:{user,admin}}),value=await response.json();
  if(Array.isArray(status)){assert.ok(status.includes(response.status),JSON.stringify(value));return {...value,httpStatus:response.status};}
  assert.equal(response.status,status,JSON.stringify(value));return value;
 };
 const command=async(command,options={})=>{
  const revision=options.expectedRevision??preShowState(await read(),now).revision;
  return call('moments',{regieId,requestId:options.requestId||uuid(),action:{type:'preshow',command,expectedRevision:revision,...options.action}},options);
 };
 const obs=async()=>{
  const current=await read();return obsShowMoment({DB},{game:current,access:{gameId:game.id,ownerId:owner,state:{producer:{gameId:game.id,until:now+15000},snapshot:{gameId:game.id,production:'vlampie'}}}});
 };
 return {DB,store,owner,family,profileId,regieId,game,read,call,command,obs,tick:ms=>now+=ms,now:()=>now};
}
function official(game){
 const copy=structuredClone(game);
 for(const field of ['showMoments','ops','operationReceipts','lastOp','revision'])delete copy[field];
 delete copy.state.control;return copy;
}

test('default projection and every preshow action preserve the draft, deck, books, rules and registration',async t=>{
 const h=await fixture(t),before=await h.read();
 const initial=await h.call('moments');
 assert.equal(initial.moment.preShow.available,true);assert.equal(initial.moment.preShow.active,false);
 assert.equal(initial.moment.preShow.revision,0);assert.equal(initial.moment.preShow.countdown.remainingMs,300000);
 assert.equal(initial.moment.display,null);
 assert.equal((await h.read()).revision,before.revision);
 for(const command of ['wait','countdown-start','countdown-pause','countdown-resume','countdown-reset','intro','wait']){
  const result=await h.command(command),game=await h.read();
  assert.equal(result.serverTime,h.now());assert.equal(result.moment.preShow.available,true);
  assert.equal(result.moment.preShow.active,true);assert.equal(game.status,'draft');assert.equal(game.startedAt,undefined);
  assert.doesNotThrow(()=>assertFamilyBooksOpen(game));assert.deepEqual(official(game),official(before));
 }
});

test('countdown starts at exactly five minutes, pauses, resumes and expires only in the server projection',async t=>{
 const h=await fixture(t),started=await h.command('countdown-start'),start=h.now();
 assert.equal(PRESHOW_COUNTDOWN_MS,300000);assert.equal(started.moment.preShow.countdown.endsAt,start+300000);
 assert.equal(started.moment.display.end,start+300000);
 h.tick(12345);const paused=await h.command('countdown-pause');
 assert.equal(paused.moment.preShow.countdown.remainingMs,287655);assert.equal(paused.moment.display.end,null);
 h.tick(900000);const reloaded=await h.call('moments');
 assert.equal(reloaded.moment.preShow.countdown.remainingMs,287655);assert.equal(reloaded.moment.preShow.countdown.status,'paused');
 const resumed=await h.command('countdown-resume');assert.equal(resumed.moment.preShow.countdown.endsAt,h.now()+287655);
 const raw=await h.read();h.tick(287655);
 const elapsed=await h.call('moments');assert.equal(elapsed.moment.preShow.countdown.status,'elapsed');
 assert.equal(elapsed.moment.preShow.countdown.remainingMs,0);assert.equal(elapsed.moment.display.end,null);
 assert.deepEqual(await h.read(),raw);assert.equal((await h.read()).status,'draft');
 await h.command('countdown-resume',{status:409});await h.command('countdown-start',{status:409});
 const reset=await h.command('countdown-reset');assert.equal(reset.moment.preShow.countdown.remainingMs,300000);assert.equal(reset.moment.preShow.countdown.status,'idle');
});

test('wait and intro pause the timer and the existing programme queue in the same transaction',async t=>{
 const h=await fixture(t);await h.command('countdown-start');h.tick(5000);
 await h.store.mutate(h.game.id,{},g=>{g.vlampieV5Media={version:1,queue:[{target:'program',status:'playing',requestedStatus:'playing',confirmed:true,schedule:{armed:true},autoIntent:{armed:true}}]};});
 const waited=await h.command('wait'),raw=await h.read(),cue=raw.vlampieV5Media.queue[0];
 assert.equal(waited.moment.preShow.mode,'wait');assert.equal(waited.moment.preShow.countdown.status,'paused');
 assert.equal(waited.moment.preShow.countdown.remainingMs,295000);
 assert.equal(cue.status,'paused');assert.equal(cue.requestedStatus,'paused');assert.equal(cue.schedule.armed,false);assert.equal(cue.autoIntent.armed,false);
 h.tick(60000);const intro=await h.command('intro');assert.equal(intro.moment.preShow.countdown.remainingMs,295000);
 assert.equal(intro.moment.preShow.intro.status,'requested');assert.equal(intro.moment.preShow.intro.startedAt,null);
 assert.equal(intro.moment.preShow.introIntentId,intro.moment.preShow.intro.intentId);
 assert.equal(intro.moment.preShow.introRequestedAt,h.now());assert.equal((await h.read()).status,'draft');
});

test('request replay is idempotent while changed input and concurrent stale revisions cannot restart the countdown',async t=>{
 const h=await fixture(t),requestId=uuid();
 const started=await h.command('countdown-start',{requestId,expectedRevision:0}),before=await h.read();
 h.tick(1500);const replay=await h.command('countdown-start',{requestId,expectedRevision:0});
 assert.equal(replay.moment.preShow.countdown.endsAt,started.moment.preShow.countdown.endsAt);assert.deepEqual(await h.read(),before);
 assert.equal((await h.command('wait',{requestId,expectedRevision:0,status:409})).error.code,'request_conflict');
 const results=await Promise.all([
  h.command('countdown-pause',{expectedRevision:1,status:[200,409]}),
  h.command('wait',{expectedRevision:1,status:[200,409]})
 ]);
 assert.deepEqual(results.map(r=>r.httpStatus).sort(),[200,409]);
 assert.equal(results.find(r=>r.httpStatus===200).moment.preShow.revision,2);assert.equal(results.find(r=>r.httpStatus===409).error.code,'preshow_conflict');
 assert.equal((await h.read()).showMoments.preShow.revision,2);
});

test('only the current owner and control lease may change preshow, with strict existing schema and origins',async t=>{
 const h=await fixture(t),before=await h.read();
 await h.command('wait',{user:h.family,admin:false,status:403});await h.command('wait',{user:uuid(),admin:true,status:403});
 await h.command('wait',{user:null,admin:false,status:401});
 await h.command('wait',{headers:{Origin:'https://other.invalid'},status:403});
 await h.command('countdown-start',{action:{durationMs:1000},status:400});
 await h.command('countdown-start',{action:{expectedRevision:'0'},status:400});
 await h.command('invented',{status:400});assert.deepEqual(await h.read(),before);
 await h.command('wait');
 await h.call('moments',{regieId:uuid(),requestId:uuid(),action:{type:'preshow',command:'intro',expectedRevision:1}},{status:409});
 assert.equal((await h.read()).showMoments.preShow.mode,'wait');
});

test('registration still succeeds during the countdown and stopped preshow cannot be replayed after official start',async t=>{
 const h=await fixture(t),requestId=uuid();await h.command('countdown-start',{requestId,expectedRevision:0});
 const game=await h.read();
 await h.call('register',{requestId:uuid(),profileId:h.profileId,token:game.books[1].token},{user:h.family,admin:false});
 const linked=await h.read();assert.equal(linked.books[1].accountId,h.family);assert.equal(linked.status,'draft');assert.equal(linked.startedAt,undefined);
 const started=await h.call('start',{regieId:h.regieId,requestId:uuid()});assert.equal(started.game.status,'running');
 const after=await h.read();assert.equal(preShowState(after,h.now()).available,false);assert.equal(preShowDisplay(after,h.now()),null);
 await h.command('countdown-start',{requestId,expectedRevision:0,status:409});assert.deepEqual(await h.read(),after);
});

test('finished, cancelled, archived and historically started drafts cannot enter preshow',async t=>{
 for(const change of [g=>g.status='finished',g=>g.cancelledAt=Date.now(),g=>g.v5Operations={archive:{at:Date.now()}},g=>g.startedAt=Date.now()]){
  const h=await fixture(t);await h.store.mutate(h.game.id,{},change);const before=await h.read();
  await h.command('wait',{status:409});assert.deepEqual(await h.read(),before);assert.equal(preShowState(before,h.now()).available,false);
 }
});

test('OBS receives the projected countdown without restarting it, and running bingo never receives an old preshow display',async t=>{
 const h=await fixture(t);await h.command('countdown-start');h.tick(43210);
 const before=await h.read(),obs=await h.obs();assert.equal(obs.display.preShow.countdown.remainingMs,256790);
 assert.equal(obs.display.preShow.countdown.endsAt,before.showMoments.preShow.countdown.endsAt);assert.deepEqual(await h.read(),before);
 await h.command('countdown-pause');h.tick(10000);assert.equal((await h.obs()).display.preShow.countdown.remainingMs,256790);
 await h.store.mutate(h.game.id,{},g=>{g.status='running';g.startedAt=Date.now();});assert.equal(await h.obs(),null);
});

test('intro completion requires real matching output receipts and cannot be supplied by a host command',async t=>{
 const h=await fixture(t);const first=await h.command('intro'),intentId=first.moment.preShow.introIntentId;
 await h.command('intro',{action:{status:'ended'},status:400});
 const raw=await h.read(),receipt={intentId,cueId:'preshow-intro:'+intentId,playbackId:uuid(),outputId:uuid(),generation:1,state:'ended'};
 assert.throws(()=>confirmPreShowIntro(raw,receipt,h.now()),/eerder bevestigd/);
 assert.throws(()=>confirmPreShowIntro(raw,{...receipt,cueId:'foreign',state:'playing'},h.now()),/uitvoerbinding/);
 assert.equal(confirmPreShowIntro(raw,{...receipt,intentId:uuid(),state:'playing'},h.now()),false);
 assert.equal(confirmPreShowIntro(raw,{...receipt,state:'playing'},h.now()),true);
 const revision=raw.showMoments.preShow.revision;
 assert.equal(confirmPreShowIntro(raw,{...receipt,state:'playing'},h.now()+1000),true);assert.equal(raw.showMoments.preShow.revision,revision);
 assert.throws(()=>confirmPreShowIntro(raw,{...receipt,outputId:uuid()},h.now()),/andere uitvoer/);
 assert.equal(confirmPreShowIntro(raw,receipt,h.now()+4000),true);const view=preShowState(raw,h.now()+4000);
 assert.equal(view.intro.status,'ended');assert.equal(view.intro.endedAt,h.now()+4000);assert.equal('receipt' in view.intro,false);
 assert.equal(confirmPreShowIntro(raw,{...receipt,state:'playing'},h.now()+5000),false);
 assert.equal(preShowState(raw,h.now()).intro.status,'ended');
 const requestId=uuid();const next=await h.command('intro',{requestId});const stored=await h.read();
 await h.command('intro',{requestId,expectedRevision:next.moment.preShow.revision-1});assert.deepEqual(await h.read(),stored);
});
