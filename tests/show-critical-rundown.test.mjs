import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {activeGoal,claimContext,completionIndex,generateBooks,makeGame} from '../server/bingo-model.js';
import {publishGameRules} from '../server/game-rules.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {handleBingo} from '../server/bingo.js';
import {fresh} from '../momenten/model.js';

const origin='https://critical-show.example.invalid',uuid=()=>crypto.randomUUID();
const rounds=game=>game.plan.blocks.filter(block=>block.type==='round');
async function database(t){
 const url=process.env.MILO_TEST_DATABASE_URL;
 if(!url){const db=createSqliteDatabase(':memory:');t.after(()=>db.close());return db;}
 const source=new URL(url);
 assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname),'Use only an isolated local test database');
 const admin=new Pool({connectionString:url}),schema='critical_rundown_'+uuid().replaceAll('-','');let db;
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
 const DB=await database(t),store=new BingoStore(DB),owner=uuid(),regieId=uuid();let now=Date.now();
 t.mock.method(Date,'now',()=>now);
 let providerRequests=0;t.mock.method(globalThis,'fetch',async()=>{providerRequests++;throw Error('No external provider belongs in a fictional rundown test');});
 const game=makeGame({title:'Fictieve volledige Oudejaarsbingo',brandId:'vlampie',date:'2026-12-31T10:00:00Z',roundCount:4},owner,origin);
 const originalRounds=structuredClone(rounds(game)),originalPatterns=structuredClone(game.plan.patterns);
 game.plan=maakOudejaarsplan(game.plan);game.showMoments=fresh();game.production={calls:{enabled:true}};
 let prizeNumber=0;
 for(const round of rounds(game))for(const goal of round.goals){
  const prize={id:'fixture-bingo-prize-'+(++prizeNumber),title:'Fictieve bingoprijs '+prizeNumber,description:'Bewaarde prijsomschrijving',image:''};
  game.plan.prizes.push(prize);goal.prizeId=prize.id;
 }
 for(const cue of game.showMoments.cues){cue.prizeId='v31-prijs-loting-'+cue.round;game.plan.prizes.push({id:cue.prizeId,title:'Fictieve lotingprijs '+cue.round,description:'Bewaarde lotingprijs',image:''});}
 generateBooks(game,3,'fictieve-testuitgifte');
 const families=[];
 for(let i=0;i<3;i++){
  const accountId=uuid(),profileId=uuid(),profile={id:profileId,name:'Proefspeler '+(i+1),age:i===2?9:30};
  await store.editFamily(accountId,'fictief'+i+'@example.invalid',family=>{family.profiles=[profile];});
  Object.assign(game.books[i],{accountId,profileId,name:profile.name,age:profile.age});families.push({accountId,profileId,bookId:game.books[i].id});
 }
 // Two independently owned fictional books deliberately share the same board
 // to exercise a deterministic tie. No real print or issued identity is used.
 game.books[1].cards=structuredClone(game.books[0].cards);
 const firstPattern=game.plan.patterns.find(p=>p.id===rounds(game)[0].goals[0].patternId);
 const firstNumbers=new Set(firstPattern.cells.map(cell=>game.books[0].cards[0][cell]));
 game.books[2].cards[0][0]=Array.from({length:15},(_,i)=>i+1).find(n=>!firstNumbers.has(n));
 publishGameRules(game);await store.create(game);
 const read=async()=>(await store.game(game.id)).data;
 const api=async(action='',body,{user=owner,admin=user===owner,status=200,requestId=uuid(),method=body?'POST':'GET'}={})=>{
  const payload=body?{requestId,...(admin?{regieId}:{}),...body}:undefined;
  const request=new Request(origin+'/api/bingo/games/'+game.id+(action?'/'+action:''),{method,headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},...(payload?{body:JSON.stringify(payload)}:{})});
  const response=await handleBingo(request,{DB,AUTH_IDENTITY:{user,admin}}),value=await response.json();
  if(Array.isArray(status)){assert.ok(status.includes(response.status),JSON.stringify(value));return {...value,httpStatus:response.status};}
  assert.equal(response.status,status,JSON.stringify(value));return value;
 };
 const moment=(action,options={})=>api('moments',{action},options);
 const activate=async(blockId,goalIndex=0)=>{
  const current=await read(),blockIndex=current.plan.blocks.findIndex(b=>b.id===blockId);
  return api('activate',{blockIndex,goalIndex});
 };
 const start=()=>api('start',{});
 async function drawGoal(){
  const current=await read(),goal=activeGoal(current),card=current.books[0].cards[current.state.roundIndex];
  const cells=goal.pattern.variant==='rows'?[0,1,2,3,4]:goal.pattern.variant==='doubleRows'?Array.from({length:10},(_,i)=>i):goal.pattern.cells;
  const required=[...new Set(cells.filter(cell=>cell!==12).map(cell=>card[cell]))].filter(n=>!current.state.drawn.includes(n));
  // Only arrange the unplayed fictional deck. Every observed new number below
  // is still reserved and committed through the existing official API.
  await store.mutate(game.id,{},g=>{const used=new Set([...g.state.drawn,...required]);g.state.deck=[...g.state.drawn,...required,...Array.from({length:75},(_,i)=>i+1).filter(n=>!used.has(n))];});
  for(const number of required){
   const reserved=await api('reserve',{});assert.equal(reserved.pending.number,number);
   const requestId=uuid(),committed=await api('commit',{token:reserved.pending.token},{requestId});
   const replay=await api('commit',{token:reserved.pending.token},{requestId});assert.equal(replay.commit.token,committed.commit.token);
  }
  const drawn=await read();assert.notEqual(completionIndex(drawn.books[0].cards[drawn.state.roundIndex],activeGoal(drawn).pattern,drawn.state.drawn),null);
 }
 return {DB,store,owner,regieId,game,families,originalRounds,originalPatterns,read,api,moment,activate,start,drawGoal,tick:ms=>now+=ms,providerRequests:()=>providerRequests};
}

test('four rounds retain ten bingo steps, three separate lotteries, their patterns and configured prize titles',async t=>{
 const h=await fixture(t),game=await h.read(),rs=rounds(game);
 assert.equal(rs.length,4);assert.deepEqual(rs.map(r=>r.goals.length),[3,3,3,1]);
 assert.deepEqual(rs.map(r=>({id:r.id,goals:r.goals.map(g=>({id:g.id,patternId:g.patternId}))})),h.originalRounds.map(r=>({id:r.id,goals:r.goals.map(g=>({id:g.id,patternId:g.patternId}))})));
 assert.deepEqual(game.plan.patterns,h.originalPatterns);
 const stops=game.plan.blocks.filter(b=>/^v31-(bel-winnaar|bel-loting|loting)-/.test(b.id));
 assert.equal(stops.filter(b=>/^v31-bel-/.test(b.id)).length,7);assert.equal(stops.filter(b=>/^v31-loting-/.test(b.id)).length,3);
 const before=structuredClone(game.plan);await h.api('moments',{action:{type:'preshow',command:'wait',expectedRevision:0}});
 await h.api('moments',{action:{type:'preshow',command:'countdown-start',expectedRevision:1}});
 assert.deepEqual((await h.read()).plan,before);assert.equal((await h.read()).status,'draft');assert.equal(h.providerRequests(),0);
});

test('fictional full rundown commits all balls, settles ten simultaneous tie claims and awards each lottery once without excluding earlier winners',async t=>{
 const h=await fixture(t),initial=await h.read(),plan=structuredClone(initial.plan);await h.start();
 let awardCount=0;
 for(const [roundIndex,round] of rounds(initial).entries()){
  for(let goalIndex=0;goalIndex<round.goals.length;goalIndex++){
   await h.activate(round.id,goalIndex);await h.drawGoal();
   const before=await h.read(),context=claimContext(before),claimants=h.families.slice(0,2);
   await Promise.all(claimants.map(f=>h.api('begin',{claimContext:context},{user:f.accountId,admin:false})));
   const current=await h.read(),bound=claimContext(current),requests=claimants.map(()=>uuid());
   const claims=await Promise.all(claimants.map((f,i)=>h.api('claim',{bookId:f.bookId,claimContext:bound},{user:f.accountId,admin:false,requestId:requests[i]})));
   assert(claims.every(value=>value.claim.status==='valid'));
   const repeated=await h.api('claim',{bookId:claimants[0].bookId,claimContext:bound},{user:claimants[0].accountId,admin:false,requestId:requests[0]});
   assert.equal(repeated.claim.id,claims[0].claim.id);assert.equal((await h.read()).state.window.claims.length,2);
   h.tick(current.settings.claimSeconds*1000+1);
   await Promise.all([h.api(),h.api()]);const settled=await h.read(),result=settled.results.at(-1);
   assert.equal(settled.results.length,++awardCount);assert.equal(result.goalId,round.goals[goalIndex].id);assert.equal(result.entrants.length,2);
   assert.equal(result.prize.title,plan.prizes.find(p=>p.id===round.goals[goalIndex].prizeId).title);
   const requestId=uuid();await h.api('finish-result',{resultId:result.id},{requestId});await h.api('finish-result',{resultId:result.id},{requestId});
   assert.equal((await h.read()).results.length,awardCount);
  }
  if(roundIndex<3){
   const number=roundIndex+1;
   for(const name of ['bel-winnaar','tussenverhaal','bel-loting','loting'])await h.activate('v31-'+name+'-'+number);
   await h.moment({type:'hold',round:number});
   const requestId=uuid(),manual={type:'manual',round:number,reason:'geen-beller',confirm:true};
   const [first,repeated]=await Promise.all([h.moment(manual,{requestId}),h.moment(manual,{requestId})]);
   assert.equal(first.moment.results[number].id,repeated.moment.results[number].id);
   await h.moment(manual,{status:409});
   assert.equal(first.moment.results[number].prize,'Fictieve lotingprijs '+number);
   h.tick(13000);await h.moment({type:'resume',round:number});
  }
 }
 const final=await h.read();assert.equal(final.results.length,10);assert.equal(Object.keys(final.showMoments.results).length,3);
 assert.equal(new Set(final.results.map(r=>r.goalKey)).size,10);assert.equal(new Set(final.results.map(r=>r.id)).size,10);
 assert.equal(new Set([...final.results.map(r=>r.prize.id),...Object.values(final.showMoments.results).map(r=>r.prizeId)]).size,13);
 assert.equal(final.results.reduce((max,r)=>Math.max(max,final.results.filter(other=>other.winner.accountId===r.winner.accountId).length),0)>=5,true);
 assert.deepEqual(final.plan,plan);assert.deepEqual(final.plan.patterns,initial.plan.patterns);assert.equal(h.providerRequests(),0);
});

test('invalid, foreign and stale-context claims cannot create a valid award, while an exact claim retry remains one claim',async t=>{
 const h=await fixture(t);await h.start();const round=rounds(h.game)[0];await h.activate(round.id);await h.drawGoal();
 const before=await h.read(),invalid=h.families[2],context=claimContext(before);
 await h.api('begin',{claimContext:context},{user:invalid.accountId,admin:false});
 const current=await h.read(),bound=claimContext(current),requestId=uuid();
 const result=await h.api('claim',{bookId:invalid.bookId,claimContext:bound},{user:invalid.accountId,admin:false,requestId});
 assert.equal(result.claim.status,'false');
 const retry=await h.api('claim',{bookId:invalid.bookId,claimContext:bound},{user:invalid.accountId,admin:false,requestId});
 assert.equal(retry.claim.id,result.claim.id);assert.equal((await h.read()).state.window.claims.length,1);
 await h.api('claim',{bookId:h.families[0].bookId,claimContext:bound},{user:invalid.accountId,admin:false,status:403});
 await h.api('claim',{bookId:h.families[0].bookId,claimContext:{...bound,epoch:uuid()}},{user:h.families[0].accountId,admin:false,status:409});
 h.tick(current.settings.claimSeconds*1000+1);await h.api();assert.equal((await h.read()).results.length,0);assert.equal(h.providerRequests(),0);
});

test('child call consent is explicit and revocable and cannot be inferred from owning a valid book',async t=>{
 const h=await fixture(t),child=h.families[2],base={profileId:child.profileId,kind:'call',enabled:true,micChecked:true,headphones:true,connectionChecked:true};
 for(const missing of [{consent:false,parentConsent:true},{consent:true,parentConsent:false}]){
  await h.api('participation',{...base,...missing},{user:child.accountId,admin:false,status:400});assert.equal(((await h.read()).participation||[]).length,0);
 }
 await h.api('participation',{...base,consent:true,parentConsent:true},{user:child.accountId,admin:false});
 const entry=(await h.read()).participation[0];assert.equal(entry.callStatus,'accepted');assert.equal(entry.parentConsent,true);assert.ok(entry.callConsentAt);
 h.tick(2500);await h.api('participation',{profileId:child.profileId,kind:'call',enabled:false},{user:child.accountId,admin:false});
 const withdrawn=(await h.read()).participation[0];assert.equal(withdrawn.callStatus,'withdrawn');assert.equal(withdrawn.callConsentAt,null);assert.equal(withdrawn.parentConsent,false);
 assert.equal(h.providerRequests(),0);
});

test('pause and resume preserve official numbers and cannot clear a call hold or unlock the manual no-caller route',async t=>{
 const h=await fixture(t);await h.start();await h.activate(rounds(h.game)[0].id);const reserved=await h.api('reserve',{});
 await h.api('pause',{paused:true});await h.api('commit',{token:reserved.pending.token},{status:409});
 const paused=await h.read();await h.api('pause',{paused:false});
 const committed=await h.api('commit',{token:reserved.pending.token});assert.equal(committed.game.state.drawn.length,paused.state.drawn.length+1);
 const callId=uuid();await h.store.mutate(h.game.id,{},g=>{g.state.drawHold={id:callId,callId};g.state.paused=true;});
 await h.api('pause',{paused:false});const held=await h.read();
 await h.api('reserve',{}, {status:409});
 await h.store.mutate(h.game.id,{},g=>{g.state.blockIndex=g.plan.blocks.findIndex(b=>b.id==='v31-loting-1');g.state.goalIndex=2;g.state.phase='interlude';});
 const blocked=await h.moment({type:'manual',round:1,reason:'geen-beller',confirm:true},{status:409});
 assert.match(blocked.error.message,/gesprek|belregie/);
 assert.deepEqual((await h.read()).state.drawHold,held.state.drawHold);assert.deepEqual((await h.read()).state.drawn,held.state.drawn);
 assert.deepEqual((await h.read()).showMoments.results,{});assert.equal(h.providerRequests(),0);
});
