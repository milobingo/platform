import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,generateBooks,activateBlock,claimContext,playerGame,minigamesForBrand,enabledMinigameIds,gameSettings,normalizeBingoPlan} from '../server/bingo-model.js';
import {handleBingo} from '../server/bingo.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {handleOutput,publicOutputState} from '../server/output.js';
import {vlampieV22Profile,VLAMPIE_V22_GAMES} from '../server/vlampie-v5-minigames.js';

const origin='https://milo-staging.dgwebservices.nl';
async function fixture(t,{native=true,gameCode='race'}={}){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const store=new BingoStore(DB),owner=crypto.randomUUID(),regieId=crypto.randomUUID(),instanceId=crypto.randomUUID(),engineId=crypto.randomUUID(),game=makeGame({brandId:'vlampie',title:'V5 · fictieve beslisspelproef',date:'2026-12-15T17:00:00Z',roundCount:1,settings:{consolationEnabled:true}},owner,origin),now=Date.now();
 game.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:game.id,ownerId:owner};game.settings.minigames=[gameCode];const round=game.plan.blocks.find(block=>block.type==='round'),pattern=game.plan.patterns.find(pattern=>pattern.id===round.goals[0].patternId);pattern.cells=[0];pattern.variant='fixed';
 generateBooks(game,6,'fixture-only-books',now,{mode:'color'});const people=Array.from({length:5},()=>({accountId:crypto.randomUUID(),profileId:crypto.randomUUID()}));
 for(const [index,book] of game.books.entries()){
  const person=people[index===5?4:index===4?3:index],value=index===5?15:index+1,card=book.cards[0],found=card.findIndex((entry,position)=>position%5===0&&entry===value);if(found>=0)[card[0],card[found]]=[card[found],card[0]];else card[0]=value;
  Object.assign(book,person,{name:index===1||index===2?'Sam':'Fictief kind '+index,admitted:true});
  const family=await store.family(person.accountId,'fictief-'+index+'@example.invalid');await store.editFamily(person.accountId,family.data.email,data=>{if(!data.profiles.some(profile=>profile.id===person.profileId))data.profiles.push({id:person.profileId,name:book.name,age:10});});
 }
 // Match the supplied completeAt fixture: 16 is late; 17 ties; 18/19 are
 // two books of one later child; one card remains incomplete.
 game.books[2].cards[0][0]=2;game.books[3].cards[0][0]=3;game.books[4].cards[0][0]=4;
 game.status='running';activateBlock(game,game.plan.blocks.indexOf(round),0,now);game.state.drawn=[...Array.from({length:15},(_,i)=>16+i),1,2,3,4,5];game.state.lastCommit={token:crypto.randomUUID(),number:5,index:20,at:now};game.state.control={id:regieId,until:now+120000};await store.create(game);
 const env={DB,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:game.id,profile:'duindorp-v22'}),ORDER_MAIL_DELIVERY:{send(){throw Error('The rehearsal must never send a real message.');}}};
 const req=(path,body,header={})=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...header},...(body?{body:JSON.stringify(body)}:{})}),answer=async(promise,status=200)=>{const response=await promise,data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;};
 const call=(action,body={},status=200,identity=env.AUTH_IDENTITY)=>answer(handleBingo(req('/api/bingo/games/'+game.id+'/'+action,{requestId:crypto.randomUUID(),regieId,...body},{'X-Vlampie-Bingo':'1'}),{...env,AUTH_IDENTITY:identity}),status);
 const read=async()=>(await store.game(game.id)).data;
 const studio=(body,status=200)=>answer(handleStudio3D(req('/api/studio-3d?game='+game.id,body?{requestId:crypto.randomUUID(),clientId:regieId,instanceId,generation:1,...body}:undefined,{'X-Milo-Studio-3D':'1'}),env),status);
 const out=(body,status=200)=>answer(handleOutput(req('/api/output',{clientId:regieId,instanceId,...body},{'X-Vlampie-Output':'1'}),env),status);
 await out({action:'producer-claim',expectedGeneration:0,gameId:game.id});await studio({action:'configure',enabled:true});const {token}=await studio({action:'pair',role:'engine'});let sequence=0;
 const engine=(body={},status=200)=>answer(handleStudio3DEngine(req('/api/studio-3d/engine',{action:'poll',engineId,sequence:++sequence,...body},{Authorization:'Bearer '+token}),env),status);
 await engine({capabilities:{functions:[],actors:[{id:'vlampie',label:'Vlampie'}],minigames:native?[{id:gameCode,label:gameCode}]:[],preview:{kind:'none'},programme:{kind:'none'}}});
 const settle=async()=>{
  for(const book of game.books){const row=await read(),context=claimContext(row),identity={user:book.accountId,admin:false};await call('begin',{claimContext:context},200,identity);await call('claim',{bookId:book.id,claimContext:claimContext(await read())},200,identity);}
  await store.mutate(game.id,{},game=>{game.state.window.endsAt=Date.now()-1;});const response=await answer(handleBingo(req('/api/bingo/games/'+game.id),env));return response.game.results.at(-1);
 };
 return {DB,store,env,game,owner,regieId,instanceId,studio,engine,out,read,call,settle,answer,req};
}

test('only the protected V5 marker enables the seven V22 codes and exact finalist capacities; all other brand catalogs stay unchanged',()=>{
 const base={id:crypto.randomUUID(),ownerId:crypto.randomUUID(),brandId:'vlampie',settings:{minigames:VLAMPIE_V22_GAMES.map(game=>game.id)}};base.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:base.id,ownerId:base.ownerId};
 assert.equal(vlampieV22Profile(base),'duindorp-v22');assert.equal(minigamesForBrand(base).length,7);assert.equal(minigamesForBrand('vlampie').length,12);assert.equal(minigamesForBrand('milo').length,16);
 const expected={2:['plingo','wheel','race','stack','case','pusher','midnight'],8:['race','case','midnight'],12:['race','midnight'],13:['midnight'],128:['midnight'],129:[]};for(const [count,ids] of Object.entries(expected))assert.deepEqual(enabledMinigameIds(base,{entrantCount:Number(count)}),ids);
 assert.deepEqual(enabledMinigameIds({...base,settings:{minigames:['wheel']}},{entrantCount:8}),[],'No unselected replacement game may be started.');
 for(const copy of [{...base,id:crypto.randomUUID()},{...base,ownerId:crypto.randomUUID()},{...base,brandId:'milo'},{...base,vlampieV5:{...base.vlampieV5,rehearsal:false}}]){assert.equal(vlampieV22Profile(copy),null);assert(!minigamesForBrand(copy).some(game=>['stack','case','pusher','midnight'].includes(game.id)));}
 for(const id of ['race','stack','case','pusher','midnight']){assert.deepEqual(gameSettings({minigames:[id]},base).minigames,[id]);assert.throws(()=>gameSettings({minigames:[id]},'vlampie'));}
});

test('official claim window retains early/late/false decisions, two distinct same-name finalists and one consolation; reload never rerolls',async t=>{
 const h=await fixture(t),result=await h.settle(),game=await h.read(),claims=game.state.window.claims;
 assert.deepEqual(claims.map(claim=>[claim.completeAt,claim.status]),[[16,'late'],[17,'valid'],[17,'valid'],[18,'valid'],[19,'valid'],[null,'false']]);assert.equal(result.completeAt,17);assert.equal(result.entrants.length,2);assert.equal(result.entrants[0].name,'Sam');assert.equal(result.entrants[1].name,'Sam');assert.notEqual(result.entrants[0].profileId,result.entrants[1].profileId);assert.notEqual(result.entrants[0].bookId,result.entrants[1].bookId);assert.equal(result.consolations.length,1);assert.equal(result.consolations[0].completeAt,18);assert.equal(result.minigame,'race');assert.equal(result.acknowledged,false);
 for(let i=0;i<3;i++){await h.answer(handleBingo(h.req('/api/bingo/games/'+h.game.id),h.env));assert.deepEqual((await h.read()).results.at(-1),result);}
 assert.equal(playerGame(await h.read(),game.books[0].accountId).results.length,0);assert.equal((await h.engine()).snapshot.result,null);await h.call('reserve',{},409);
});

test('private preparation is durable across two tabs and repeated requests; temporary entrant IDs, winner and seed never enter generic outputs',async t=>{
 const h=await fixture(t),result=await h.settle(),requestId=crypto.randomUUID(),[first,retry]=await Promise.all([h.studio({action:'prepare-result',resultId:result.id,requestId}),h.studio({action:'prepare-result',resultId:result.id,requestId})]);assert.equal(first.result.presentationId,retry.result.presentationId);assert.equal(first.state.resultPresentation.nativeStatus,'prepared');assert.equal(first.state.resultPresentation.mode,'native');
 const privatePacket=await h.engine({action:'presentation',resultId:result.id}),prep=privatePacket.privatePresentation;assert.equal(prep.entrants.length,2);assert.notEqual(prep.entrants[0].id,prep.entrants[1].id);assert.equal(prep.entrants[0].label,'Sam');assert.equal(prep.entrants[1].label,'Sam');assert(prep.entrants.some(entry=>entry.id===prep.winnerId));assert.equal(prep.gameCode,'race');
 assert.deepEqual((await h.engine({action:'presentation',resultId:result.id})).privatePresentation,prep);
 for(const response of [await h.studio(),await h.engine()]){const raw=JSON.stringify(response);assert(!raw.includes('winnerId'));assert(!raw.includes('privatePresentation'));assert(!raw.includes('"seed"'));assert(!raw.includes(prep.winnerId));for(const entry of prep.entrants)assert(!raw.includes(entry.id));}
 await h.out({action:'publish',gameId:h.game.id,generation:1,seq:1,snapshot:{gameId:h.game.id,production:'vlampie',privatePresentation:prep,drawn:[1,75],lastNumber:75,scene:'winner',caption:'Private winner '+prep.winnerId,show:{gameStage:{result}}},show:{scene:'minigame',gameStage:{result},winner:result.winner.name},voice:{id:'private',phase:'play',text:result.winner.name},routing:true});
 const state=JSON.parse((await h.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(h.owner).first()).document),visible=publicOutputState(state);assert.equal(visible.voice,null);assert.equal(visible.show.scene,'checking');assert.equal(visible.show.gameStage,null);assert.equal(visible.snapshot.lastNumber,5);assert(!JSON.stringify(visible).includes(prep.winnerId));assert(!JSON.stringify(visible).includes('privatePresentation'));
 assert.deepEqual((await h.read()).results.at(-1),result);
});

test('native application needs a separate receipt before release; explicit finish publishes the same canonical winner once and sends no mail',async t=>{
 const h=await fixture(t),result=await h.settle();await h.call('finish-result',{resultId:result.id},409);const prepared=await h.studio({action:'prepare-result',resultId:result.id}),presentationId=prepared.result.presentationId;
 await h.call('finish-result',{resultId:result.id,v5PresentationId:presentationId,revealConfirmed:true},409);
 await h.engine({action:'presentation-ack',presentationId,resultId:result.id,status:'applied'},409);await h.engine({action:'presentation-ack',presentationId,resultId:result.id,status:'accepted'});assert.equal((await h.studio()).resultPresentation.nativeStatus,'accepted');assert.equal((await h.read()).results.at(-1).acknowledged,false);
 await h.engine({action:'presentation-ack',presentationId,resultId:result.id,status:'applied'});await h.engine({action:'presentation-ack',presentationId,resultId:result.id,status:'failed',error:'Late response'},409);
 const requestId=crypto.randomUUID(),[released,replay]=await Promise.all([h.call('finish-result',{requestId,resultId:result.id,v5PresentationId:presentationId,revealConfirmed:true}),h.call('finish-result',{requestId,resultId:result.id,v5PresentationId:presentationId,revealConfirmed:true})]);
 const final=await h.read();assert.equal(final.results.at(-1).acknowledged,true);assert.equal(final.events.filter(event=>event.type==='result-announced').length,1);assert.deepEqual(final.results.at(-1).winner,result.winner);assert.equal(final.results.at(-1).mailEvent,undefined);assert.equal(final.callCues?.length||0,0);assert.equal(playerGame(final,final.books[0].accountId).results.length,1);assert.equal((await h.studio()).resultPresentation.released,true);assert(released.game.results.at(-1).acknowledged&&replay.game.results.at(-1).acknowledged);
 await h.engine({action:'presentation',resultId:result.id},409);const nativeReleased=(await h.engine()).snapshot.result;assert.equal(nativeReleased.id,result.id);assert.equal(nativeReleased.presenting,true,'V5 native release follows the confirmed result, without requiring a browser gameStage.');
 await h.store.mutate(h.game.id,{},game=>{game.state.epoch=crypto.randomUUID();});assert.equal((await h.engine()).snapshot.result.presenting,false,'A different epoch cannot reactivate the prior presentation.');
});

test('each of the five new codes has a tested ordinary announcement fallback; unavailable engines and oversized groups never drop a finalist',async t=>{
 for(const gameCode of ['race','stack','case','pusher','midnight'])await t.test(gameCode,async child=>{
  const h=await fixture(child,{native:false,gameCode}),result=await h.settle(),prepared=await h.studio({action:'prepare-result',resultId:result.id}),summary=prepared.state.resultPresentation;assert.equal(summary.mode,'announcement');assert.equal(summary.entrantCount,2);
  await h.call('finish-result',{resultId:result.id,v5PresentationId:summary.id,revealConfirmed:true},409);await h.call('finish-result',{resultId:result.id,v5PresentationId:summary.id,revealConfirmed:true,fallbackConfirmed:true});assert.deepEqual((await h.read()).results.at(-1).winner,result.winner);
 });
 const h=await fixture(t,{gameCode:'wheel'});await h.store.mutate(h.game.id,{},game=>{const template={...game.books[1]};game.books=Array.from({length:8},(_,i)=>({...template,id:crypto.randomUUID(),code:'FIXTURE-'+crypto.randomUUID(),ticket:String(i+1).padStart(4,'0'),accountId:crypto.randomUUID(),profileId:crypto.randomUUID()}));game.state.window={id:crypto.randomUUID(),status:'open',startedAt:1,endsAt:2,frozenAt:20,epoch:game.state.epoch,announcements:[],claims:game.books.map(book=>({id:crypto.randomUUID(),bookId:book.id,accountId:book.accountId,profileId:book.profileId,name:'Sam',ticket:book.ticket,status:'valid',completeAt:17,at:1}))};game.state.phase='window';});await h.answer(handleBingo(h.req('/api/bingo/games/'+h.game.id),h.env));const result=(await h.read()).results.at(-1);assert.equal(result.entrants.length,8);assert.equal(result.minigame,null);assert.equal(result.presentationFallback.mode,'announcement');const prepared=await h.studio({action:'prepare-result',resultId:result.id});assert.equal(prepared.state.resultPresentation.entrantCount,8);assert.equal(prepared.state.resultPresentation.mode,'announcement');
});

test('failed native preparation can be explicitly changed to 2D without reroll; trusted profile permits per-cue metadata only for that game',async t=>{
 const h=await fixture(t),result=await h.settle(),prepared=await h.studio({action:'prepare-result',resultId:result.id}),presentationId=prepared.result.presentationId,original=(await h.engine({action:'presentation',resultId:result.id})).privatePresentation;
 await h.engine({action:'presentation-ack',presentationId,resultId:result.id,status:'accepted'});await h.engine({action:'presentation-ack',presentationId,resultId:result.id,status:'failed',error:'capability_missing'});await h.studio({action:'fallback-result',resultId:result.id,presentationId});
 const fallback=(await h.engine({action:'presentation',resultId:result.id})).privatePresentation;assert.equal(fallback.id,original.id);assert.equal(fallback.winnerId,original.winnerId);assert.equal(fallback.seed,original.seed);assert.equal(fallback.mode,'announcement');await h.call('finish-result',{resultId:result.id,v5PresentationId:presentationId,revealConfirmed:true,fallbackConfirmed:true});
 const plan=structuredClone(h.game.plan);plan.leadId='vlampie';plan.blocks[0].studio3d={camera:'wide',light:'warm'};assert.equal(normalizeBingoPlan(plan,h.game).blocks[0].studio3d.camera,'wide');assert.throws(()=>normalizeBingoPlan(plan),/3D-regiewerkruimte/);assert.throws(()=>normalizeBingoPlan(plan,{...h.game,id:crypto.randomUUID()}),/3D-regiewerkruimte/);
});
