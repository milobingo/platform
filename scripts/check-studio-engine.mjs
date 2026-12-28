import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {makeGame,generateBooks,activateBlock,reserveBall,commitBall,beginBingo,claimBook,forceCancelGame} from '../server/bingo-model.js';
import {LiveCallRuntime} from '../frontend/live-call-runtime.js';
import {getShowRuntime} from '../frontend/show-runtime.js';
import {handleBingo} from '../server/bingo.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';

const intervals=globalThis.setInterval,clearIntervals=globalThis.clearInterval;
globalThis.crypto??=webcrypto;
globalThis.setInterval=()=>0;globalThis.clearInterval=()=>{};
globalThis.location={origin:'https://studio.example',pathname:'/'};
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
const session=new Map();globalThis.sessionStorage={getItem:k=>session.get(k)||null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)};
globalThis.document={body:{dataset:{brand:'milo'},classList:{contains:()=>false}}};
globalThis.BroadcastChannel=class{postMessage(){}close(){}};
const utterances=[];
globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
globalThis.speechSynthesis={getVoices:()=>[{lang:'nl-NL'}],speak:u=>{utterances.push(u);u.onstart?.();},cancel(){},pause(){},resume(){}};
let router;
globalThis.fetch=async(url,options={})=>{
 if(url==='/api/auth/session')return Response.json({localAvailable:true});
 if(url==='/api/bingo/games'&&(!options.method||options.method==='GET'))return Response.json({games:[]});
 if(url==='/api/characters')return Response.json({characters:Object.values((await import('../server/characters.js')).CHARACTERS),revision:0});
 if(url==='/api/openai/status')return Response.json({configured:false});
 if(url==='/api/auth/session')return Response.json({authenticated:true,role:'regie',localAvailable:true});
 if(router)return router(url,options);
 throw Error('Unexpected request '+url);
};
const {StudioEngine}=await import('../frontend/engine.js');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const hostCopy=g=>{const h=structuredClone(g);delete h.state.deck;return h;};
const noAudio={unlock:async()=>true,duck(){},pause(){},resume(){},stop(){},cue(){},dispose(){},setMuted(){},setLevels(){}};
async function rig({live=false,goal=0}={}){
 router=null;const e=new StudioEngine();await flush();e.audio=noAudio;e.bridge.showAudio=noAudio;e.director.configure({voice:false,sound:false,comments:false});
 const server=makeGame({brandId:'milo',title:'Integration show',timeZone:'Europe/Amsterdam',date:'2026-11-01T14:00',roundCount:2},'test',location.origin);server.revision=3;server.status='running';server.plan.cohostId='stella';
 const round=server.plan.blocks.findIndex(b=>b.type==='round');activateBlock(server,round,goal);
 e.game=live?hostCopy(server):server;e.demo=!live;e.loading=false;e.voiceMode=live?'ai':'browser';e.apiStatus={configured:live};e.syncGame();e.speakerId=e.hostId='milo';
 const calls=[];router=async(url,opts)=>{
  const action=url.split('/').at(-1),body=opts.body?JSON.parse(opts.body):{};if(action==='show-audio')return Response.json({fingerprint:'isolated-engine-audio-fixture',items:[]});calls.push({action,body});
  if(action===server.id&&(!opts.method||opts.method==='GET'))return Response.json({game:hostCopy(server)});
  let result;
  if(action==='activate')activateBlock(server,body.blockIndex,body.goalIndex);
  else if(action==='start'){server.status='running';server.state.phase='interlude';}
  else if(action==='reserve')result={pending:reserveBall(server)};
  else if(action==='commit')result={commit:commitBall(server,body.token)};
  else if(action==='pause')server.state.paused=!!body.paused;
  else if(action==='heartbeat')return Response.json({ok:true});
  else if(action==='finish-result'){const r=server.results.find(r=>r.id===body.resultId);result={applied:!r.acknowledged};r.acknowledged=true;server.state.resultId=null;server.state.phase='running';}
  else throw Error('Unexpected test action '+action);
  server.revision++;return Response.json({...result,...(action==='reserve'?{}:{game:hostCopy(server)})});
 };
 if(live)await e.prepareShowAudio();
 const tick=async(seconds=.5)=>{e.director.tick(seconds,{voiceBusy:e.voicePhase!=='idle'});e.runner.tick(seconds);await flush();};
 const until=async predicate=>{for(let i=0;i<250&&!predicate();i++)await tick();assert(predicate(),'show did not reach expected phase');};
 return {e,server,calls,round,tick,until};
}
function cachedAudio(e,{ready=true,beforeClip=async()=>{}}={}){
 const original=router,requests=[],speaker=e.characters.find(character=>character.id==='milo'),item={key:'a'.repeat(64),clip:'a'.repeat(64),text:'Bernhard vijftien! Vijftien!',characterId:'milo',speed:speaker.speed,durationMs:100},state={ready};
 router=async(url,options={})=>{
  if(url==='/api/openai/show-audio'){requests.push({action:'manifest',body:JSON.parse(options.body)});return Response.json({version:1,gameId:e.game.id,fingerprint:'engine-restored-cache',items:[{...item,ready:state.ready}],total:1,ready:state.ready?1:0,complete:state.ready});}
  if(url==='/api/openai/speech'){const body=JSON.parse(options.body);requests.push({action:'clip',body});assert.equal(body.cacheOnly,true,'live recovery must never generate audio');assert.equal(body.expectedKey,item.key);await beforeClip();return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/wav','X-Vlampie-Clip':item.key,'X-Milo-Audio-Duration-Ms':'100'}});}
  return original(url,options);
 };
 return {state,requests,item};
}
after(()=>{globalThis.setInterval=intervals;globalThis.clearInterval=clearIntervals;});

test('stage restores cohost and all saved settings, mouth follows the active audio owner, magic uses renderer milliseconds',async()=>{
 const {e}=await rig();try{
 assert.equal(e.stage().cohostId,'stella');assert.equal(e.stage().characterSettings,e.characters);assert.equal(e.stage().mouth,undefined);
 e.voiceMode='ai';e.outputRouting=true;assert.equal(e.stage().mouth,undefined);
 e.isOutput=true;e.remoteStage={voiceMode:'ai',outputRouting:true,mouth:0};e.bridge.meter=()=>.64;assert.equal(e.stage().mouth,.64);
 e.isOutput=false;e.magic={id:'star-hat',elapsed:3.5};assert.equal(e.stage().magic.elapsed,3500);
 }finally{e.dispose();}
});
test('starting a real draft requires configured AI and never silently falls back to a browser voice',async()=>{
 const {e,server,calls}=await rig({live:true});try{
 server.status='draft';e.game=hostCopy(server);
 e.voiceMode='browser';await assert.rejects(()=>e.start(),/centrale personagestem/);assert.equal(calls.some(call=>call.action==='start'),false);
 e.voiceMode='ai';e.apiStatus.configured=false;await assert.rejects(()=>e.start(),/centrale personagestem/);assert.equal(calls.some(call=>call.action==='start'),false);assert.equal(server.status,'draft');
 }finally{e.dispose();}
});
test('an audio route acknowledgement for the old show cannot update the selected show',async()=>{
 const {e}=await rig({live:true});try{
  let release,entered;const gate=new Promise(resolve=>{release=resolve;}),arrived=new Promise(resolve=>{entered=resolve;});
  e.outputRouting=false;e.bridge.route=async()=>{entered();await gate;e.bridge.routing=true;};
  const pending=e.routeOutput(true);await arrived;e.game={...e.game,id:'different-selected-show'};release();
  await assert.rejects(pending,/gekozen uitzending is gewijzigd/);assert.equal(e.outputRouting,false);
 }finally{e.dispose();}
});
test('draft start requires explicit audio preparation while live resume restores only the existing server cache',async()=>{
 const {e,server,calls}=await rig({live:true});try{
  const cache=cachedAudio(e,{ready:false});
  e.preparedAudio.reset(null);e.emit();server.status='draft';e.game=hostCopy(server);
  await assert.rejects(e.start(),/klik op ‘Audio voorbereiden’/);assert.equal(cache.requests.length,0);assert.equal(calls.some(call=>call.action==='start'),false);assert.equal(server.status,'draft');
  server.status='running';server.state.paused=true;e.game=hostCopy(server);assert.equal(await e.pause(false),false);assert.deepEqual(cache.requests.map(request=>request.action),['manifest']);assert.equal(calls.some(call=>call.action==='pause'&&call.body.paused===false),false);assert.equal(server.state.paused,true);
  cache.state.ready=true;assert.equal(await e.pause(false),true);assert.equal(e.preparedAudio.state.complete,true);assert.equal(server.state.paused,false);assert.deepEqual(cache.requests.map(request=>request.action),['manifest','manifest','clip']);assert.equal(cache.requests.at(-1).body.cacheOnly,true);
  e.characterRevision++;e.emit();await assert.rejects(e.preparedAudio.ensure(),/Gewijzigde audio voorbereiden/);assert.equal(cache.requests.length,3);
 }finally{e.dispose();}
});
test('two resume-regie clicks share cache-only recovery and preserve every existing game hold without starting or drawing',async()=>{
 const {e,server,calls,round}=await rig({live:true,goal:1});let release;
 try{
  let arrived;const entered=new Promise(resolve=>arrived=resolve),gate=new Promise(resolve=>release=resolve);
  Object.assign(server.state,{paused:true,drawn:[7,15],lastCommit:{number:15,index:2,at:Date.now()-20000},drawHold:{id:'durable-call-hold',reason:'Wacht op terugkeer'},resultId:'official-result',window:{id:'official-window',status:'open',endsAt:Date.now()+60000}});server.audioCues={nine:{at:123}};e.game=hostCopy(server);e.preparedAudio.reset(null);e.emit();
  const cache=cachedAudio(e,{beforeClip:async()=>{arrived();await gate;}}),before=structuredClone(server),a=e.resumeRegie(),b=e.resumeRegie();assert.equal(a,b);await entered;assert.equal(e.runner.active,false);assert.equal(e.preparedAudio.state.complete,false);release();await a;
  assert.equal(e.preparedAudio.state.complete,true);assert.deepEqual(cache.requests.map(request=>request.action),['manifest','clip']);assert.equal(cache.requests[1].body.cacheOnly,true);assert.equal(e.runner.index,round);assert.equal(e.runner.goal,1);assert.equal(e.director.paused,true);assert.equal(e.director.externalHold,true);assert.equal(e.director.drawBlocked,true);assert.equal(e.autoDrawBlocked,true);assert.equal(e.localDrawNextAt,0);assert.deepEqual(server,before);assert.deepEqual(calls.map(call=>call.action),[server.id,'heartbeat']);
 }finally{release?.();e.dispose();}
});
test('missing cached live audio leaves regie and server untouched and does not start a paid request',async()=>{
 const {e,server,calls}=await rig({live:true});try{
  server.state.paused=true;server.state.drawHold={id:'existing-call-hold'};e.game=hostCopy(server);e.preparedAudio.reset(null);e.emit();const cache=cachedAudio(e,{ready:false}),before=structuredClone(server);
  await assert.rejects(e.resumeRegie(),/audio|fragment/i);assert.equal(e.runner.active,false);assert.equal(e.preparedAudio.state.complete,false);assert.deepEqual(server,before);assert.deepEqual(cache.requests.map(request=>request.action),['manifest']);assert.deepEqual(calls.map(call=>call.action),[server.id,'heartbeat']);
 }finally{e.dispose();}
});
test('changing shows during cached resume cannot release the next show or resume its local director',async()=>{
 const {e,server,calls}=await rig({live:true});let release;
 try{
  let arrived;const entered=new Promise(resolve=>arrived=resolve),gate=new Promise(resolve=>release=resolve);server.state.paused=true;e.game=hostCopy(server);e.preparedAudio.reset(null);e.emit();const cache=cachedAudio(e,{beforeClip:async()=>{arrived();await gate;}}),pending=e.pause(false);await entered;
  const next=makeGame({brandId:'milo',title:'Andere show',date:'2027-11-01T14:00',timeZone:'Europe/Amsterdam'},'test',location.origin);next.status='running';next.state.paused=true;e.game=next;e.director.pause();e.emit();release();assert.equal(await pending,false);assert.equal(next.state.paused,true);assert.equal(e.director.paused,true);assert.equal(server.state.paused,true);assert.equal(calls.some(call=>call.action==='pause'),false);assert.deepEqual(cache.requests.map(request=>request.action),['manifest','clip']);
 }finally{release?.();e.dispose();}
});
test('a bingo window observed while cached audio loads prevents resume from releasing the pause',async()=>{
 const {e,server,calls}=await rig({live:true});let release;
 try{
  let arrived;const entered=new Promise(resolve=>arrived=resolve),gate=new Promise(resolve=>release=resolve);server.state.paused=true;e.game=hostCopy(server);e.preparedAudio.reset(null);e.emit();cachedAudio(e,{beforeClip:async()=>{arrived();await gate;}});const pending=e.pause(false);await entered;
  server.state.window={id:'newly-opened-window',status:'open',endsAt:Date.now()+60000};e.acceptGame(hostCopy(server));e.emit();release();assert.equal(await pending,false);assert.equal(server.state.paused,true);assert.equal(e.director.paused,true);assert.equal(e.game.state.window.id,'newly-opened-window');assert.match(e.error,/meldvenster/);assert.equal(calls.some(call=>call.action==='pause'),false);
 }finally{release?.();e.dispose();}
});
test('only a deliberately added unplanned call presenter invalidates preparation; finishing cues preserves the bank',async()=>{
 const {e,calls}=await rig({live:true});try{
  const identity=e.audioPreparationContext().identity;assert.equal(e.preparedAudio.state.complete,true);const beforeRequests=calls.length;
  e.game.callCues=[{id:'winner-milo',characterId:'milo',status:'waiting-announcement'},{id:'cohost-stella',characterId:'stella',status:'planned'}];e.emit();assert.equal(e.audioPreparationContext().identity,identity);assert.equal(e.preparedAudio.state.complete,true);
  const unused=e.characters.find(character=>character.id!=='vlampie'&&!JSON.stringify(e.game.plan).includes(character.id)).id;
  e.game.callCues.push({id:'manual-other',characterId:unused,status:'planned'});e.emit();assert.notEqual(e.audioPreparationContext().identity,identity);assert.equal(e.preparedAudio.state.phase,'stale');await assert.rejects(e.preparedAudio.ensure(),/Gewijzigde audio voorbereiden/);assert.equal(calls.length,beforeRequests,'choosing a presenter does not start audio generation');
  await e.prepareShowAudio();const prepared=e.audioPreparationContext().identity;assert.equal(e.preparedAudio.state.complete,true);
  e.game.callCues.at(-1).status='completed';e.game.callCues.push({id:'manual-same',characterId:unused,status:'skipped'});e.emit();assert.equal(e.audioPreparationContext().identity,prepared);assert.equal(e.preparedAudio.state.complete,true);
 }finally{e.dispose();}
});
test('a manual speaking card checks fresh server state and uses prepared audio without unpausing or mutating the show',async()=>{
 const {e,server,calls}=await rig({live:true});try{
  const cue={id:'manual-ready',title:'Een gezellige reservetekst',condition:'always',text:'Wat gezellig dat jullie er zijn!',speakerId:'milo'};
  server.plan.manualCues=[cue];server.state.paused=true;e.game=hostCopy(server);e.emit();await e.prepareShowAudio();
  // The local state is intentionally older than the server: the fresh GET,
  // rather than a stale UI decision, must determine whether this cue is safe.
  e.game.state.paused=false;const spoken=[],requests=[],original=router;router=(url,options)=>{requests.push({url,method:options.method||'GET'});return original(url,options);};e.speak=(...args)=>spoken.push(args);
  const before=JSON.stringify(server);assert.equal(await e.playManualCue(cue.id),true);
  assert.deepEqual(requests,[{url:'/api/bingo/games/'+server.id,method:'GET'}]);assert.deepEqual(spoken,[[cue.text,'milo','ai',false,{preparedOnly:true}]]);assert.equal(JSON.stringify(server),before);assert.equal(e.game.state.paused,true);assert.equal(calls.some(call=>['start','activate','pause'].includes(call.action)),false);
 }finally{e.dispose();}
});
test('a missing cached manual speaking card requests no generated audio and keeps the show paused',async()=>{
 const {e,server}=await rig({live:true});try{
  server.plan.manualCues=[{id:'manual-not-ready',condition:'always',text:'Deze tekst is nog niet voorbereid.',speakerId:'milo'}];server.state.paused=true;e.game=hostCopy(server);e.preparedAudio.reset(null);e.emit();
  const cache=cachedAudio(e,{ready:false});
  const requests=[],original=router;router=(url,options)=>{requests.push({url,method:options.method||'GET'});return original(url,options);};e.speak=()=>assert.fail('An unprepared cue must stay silent');
  await assert.rejects(e.playManualCue('manual-not-ready'),/audio|fragment/i);assert.deepEqual(requests,[{url:'/api/bingo/games/'+server.id,method:'GET'},{url:'/api/openai/show-audio',method:'POST'}]);assert.deepEqual(cache.requests.map(request=>request.action),['manifest']);assert.equal(server.state.paused,true);
 }finally{e.dispose();}
});
test('a confirmed finale can deliberately pause, choose prepared B7, and advance only after an explicit resume',async()=>{
 const {e,server,calls,tick}=await rig({live:true});try{
  const blockIndex=server.plan.blocks.map((block,index)=>block.type==='round'?index:-1).filter(index=>index>=0).at(-1);activateBlock(server,blockIndex,0);server.state.drawn=[7,15,27];server.state.lastCommit={number:27,index:3,at:Date.now()};
  const goal=server.plan.blocks[blockIndex].goals[0],prize=server.plan.prizes.find(item=>item.id===goal.prizeId),cue={id:'finale-B7',title:'Officiële finaleprijs bekend',condition:'confirmed-finale',text:'De finale-bingo is bevestigd! Een groot applaus voor iedereen.',speakerId:'milo'},result={id:'manual-finale-result',type:'bingo',roundIndex:server.state.roundIndex,goalIndex:0,epoch:server.state.epoch,acknowledged:false,winner:{name:'Geen naam in deze voorbereide tekst'},prize,entrants:[{name:'Een deelnemer'}],consolations:[]};server.plan.manualCues=[cue];server.results=[result];Object.assign(server.state,{resultId:result.id,goalWon:true,phase:'result',window:{status:'closed',epoch:server.state.epoch,claims:[{status:'valid'}]}});e.game=hostCopy(server);e.runner.plan=structuredClone(server.plan);Object.assign(e.runner,{active:true,index:blockIndex,goal:0,phase:'drawing',approvalBase:0});e.director.drawn=[...server.state.drawn];e.director.externalHold=true;e.director.lastWinner='Een oude naam';e.director.claim={name:'Een oude melding'};e.emit();await e.prepareShowAudio();
  const spoken=[];e.speak=(...args)=>{spoken.push(args);e.voicePhase='playing';e.director.narrationHold=true;};const beforeDrawn=[...server.state.drawn];
  const [chosen]=await Promise.all([e.resultNext({manual:true}),e.resultNext({manual:true})]);assert.equal(chosen.manualCueId,cue.id);assert.equal(server.state.paused,true);assert.equal(e.director.paused,true);assert.equal(server.results[0].acknowledged,true);assert.equal(server.state.resultId,null);assert.equal(e.director.approvals,1);assert.equal(e.director.lastWinner,'');assert.equal(e.director.claim,null);assert.equal(e.stage().show.scene,'winner');assert.equal(e.stage().show.prize,prize.title);assert.deepEqual(spoken,[]);assert.deepEqual(calls.filter(call=>['pause','finish-result'].includes(call.action)).map(call=>call.action),['pause','finish-result']);assert.equal(calls.some(call=>call.action==='activate'),false);
  for(let i=0;i<6;i++)await tick();assert.equal(e.runner.index,blockIndex);assert.deepEqual(server.state.drawn,beforeDrawn);
  await e.playManualCue(cue.id);assert.deepEqual(spoken,[[cue.text,'milo','ai',false,{preparedOnly:true}]]);e.speechEnded();for(let i=0;i<6;i++)await tick();assert.equal(e.runner.index,blockIndex);assert.equal(server.state.paused,true);assert.equal(e.director.paused,true);assert.deepEqual(server.state.drawn,beforeDrawn);
  assert.equal(await e.pause(false),true);await tick();await flush();assert.equal(server.state.paused,false);assert.ok(e.runner.index>blockIndex);assert.equal(e.director.approvals,1);
 }finally{e.dispose();}
});
test('a failed server pause leaves the official result unacknowledged and the prepared-result route silent',async()=>{
 const {e,server,calls}=await rig({live:true});try{
  server.plan.manualCues=[{id:'manual-B4',title:'Bevestigde prijsstap',condition:'confirmed-bingo',text:'Deze prijsstap is bevestigd.',speakerId:'milo'}];const result={id:'pause-failure-result',type:'bingo',roundIndex:server.state.roundIndex,goalIndex:server.state.goalIndex,epoch:server.state.epoch,acknowledged:false,winner:{name:'Deelnemer'}};server.results=[result];Object.assign(server.state,{resultId:result.id,goalWon:true,phase:'result',window:{status:'closed',epoch:server.state.epoch,claims:[{status:'valid'}]}});e.game=hostCopy(server);e.emit();await e.prepareShowAudio();const original=router;router=(url,options)=>url.endsWith('/pause')?Response.json({error:{code:'pause_failed',message:'Pauze tijdelijk niet bevestigd.'}},{status:503}):original(url,options);e.speak=()=>assert.fail('No speech before a confirmed pause');
  await assert.rejects(e.resultNext({manual:true}),/serverpauze/);assert.equal(server.results[0].acknowledged,false);assert.equal(server.state.resultId,result.id);assert.equal(calls.some(call=>call.action==='finish-result'),false);assert.equal(e.director.approvals,0);assert.equal(e.director.paused,true);
 }finally{e.dispose();}
});
test('an open official bingo window permits its prepared announcement while paused is false and preserves the whole hold',async()=>{
 const {e,server}=await rig({live:true});try{
  const cue={id:'manual-open-window',condition:'window-open',text:'De ballen wachten even. Meld je bingo in de app.',speakerId:'milo'};server.plan.manualCues=[cue];server.state.paused=false;server.state.phase='window';server.state.window={id:'manual-official-window',status:'open',endsAt:Date.now()+60000,epoch:server.state.epoch,frozenAt:server.state.drawn.length,claims:[]};e.game=hostCopy(server);e.emit();await e.prepareShowAudio();
  const spoken=[],requests=[],original=router;router=(url,options)=>{requests.push({url,method:options.method||'GET'});return original(url,options);};e.speak=(...args)=>spoken.push(args);const before=JSON.stringify(server);
  assert.equal(await e.playManualCue(cue.id),true);assert.deepEqual(spoken,[[cue.text,'milo','ai',false,{preparedOnly:true}]]);assert.deepEqual(requests,[{url:'/api/bingo/games/'+server.id,method:'GET'}]);assert.equal(JSON.stringify(server),before);assert.equal(e.game.state.paused,false);assert.deepEqual(e.game.state.window,server.state.window);assert.equal(e.game.state.phase,'window');
 }finally{e.dispose();}
});
test('manual speaking cards reject unpaused, active draw, cancelled and expired server conditions before speech',async t=>{
 for(const reason of ['unpaused','active-draw','voice-busy','cancelled','expired-window'])await t.test(reason,async()=>{
  const {e,server}=await rig({live:true});try{
   const cue={id:'manual-guard',condition:reason==='expired-window'?'window-open':'always',text:'Alleen op het juiste moment.',speakerId:'milo'};server.plan.manualCues=[cue];server.state.paused=true;e.game=hostCopy(server);e.emit();await e.prepareShowAudio();
   if(reason==='unpaused')server.state.paused=false;
   if(reason==='active-draw')e.director.flow={kind:'draw',index:0,steps:[],age:0};
   if(reason==='voice-busy')e.voicePhase='playing';
   if(reason==='cancelled'){server.status='finished';server.cancelledAt=Date.now();}
   if(reason==='expired-window')server.state.window={id:'expired-manual-window',status:'open',endsAt:Date.now()-1,epoch:server.state.epoch};
   e.speak=()=>assert.fail('An unavailable manual card must stay silent');const before=JSON.stringify(server),requests=[],original=router;router=(url,options)=>{requests.push({url,method:options.method||'GET'});return original(url,options);};
   await assert.rejects(e.playManualCue(cue.id));assert.equal(JSON.stringify(server),before);assert.deepEqual(requests,[{url:'/api/bingo/games/'+server.id,method:'GET'}]);
  }finally{e.dispose();}
 });
});
test('manual cue conditions are checked again after audio activation; late expiry, unpause and draw stay silent',async t=>{
 for(const change of ['expiry','unpause','draw'])await t.test(change,async()=>{
  const {e,server}=await rig({live:true});try{
   const cue={id:'manual-late',condition:change==='expiry'?'window-open':'always',text:'Deze tekst mag alleen nu.',speakerId:'milo'};server.plan.manualCues=[cue];server.state.paused=true;if(change==='expiry')server.state.window={id:'late-manual-window',status:'open',endsAt:Date.now()+60000,epoch:server.state.epoch};e.game=hostCopy(server);e.emit();await e.prepareShowAudio();
   let release,activated;const activation=new Promise(resolve=>{activated=resolve;});e.audio={...noAudio,unlock:()=>{activated();return new Promise(resolve=>{release=resolve;});}};e.speak=()=>assert.fail('A stale condition must be rechecked after audio unlock');
   const pending=e.playManualCue(cue.id);await activation;if(change==='expiry')e.game.state.window.endsAt=Date.now()-1;else if(change==='unpause')e.game.state.paused=false;else e.director.flow={kind:'draw',index:0,steps:[],age:0};release();await assert.rejects(pending);
  }finally{e.dispose();}
 });
});
test('the premiere attachment creates a separate saved draft and preserves every existing game and book',async()=>{
 const {e,server}=await rig(),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];try{
  server.status='draft';server.title='Bestaand draaiboek blijft bewaard';generateBooks(server,1,'premiere-existing-book');await store.create(server);const before=structuredClone((await store.game(server.id)).data);e.game=hostCopy(before);e.demo=true;e.production='milo';e.dirty=false;
  router=async(url,options)=>{requests.push({url,method:options.method||'GET'});return handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'test',email:'host@example.test',admin:true}});};
  await e.createPremiereShow();const saved=(await store.game(e.game.id)).data;assert.notEqual(saved.id,before.id);assert.equal(saved.status,'draft');assert.equal(saved.plan.blocks.length,28);assert.equal(saved.plan.manualCues.length,20);assert.equal(saved.plan.blocks.filter(block=>block.type==='round').length,4);assert.equal(saved.plan.blocks.filter(block=>block.type==='round').reduce((sum,round)=>sum+round.goals.length,0),10);assert.equal(saved.books.length,0);assert.deepEqual((await store.game(before.id)).data,before);assert.equal(e.demo,false);assert.deepEqual(requests,[{url:'/api/bingo/games',method:'POST'}]);assert.equal(e.preparedAudio.state.phase,'idle');assert.equal(e.preparedAudio.state.complete,false);
 }finally{e.dispose();await db.close();}
});
test('duplicating a running source coalesces clicks and leaves its director, game and prepared audio untouched',async()=>{
 const {e,server}=await rig({live:true}),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];try{
  server.state.paused=false;server.state.drawn=[7,23];await store.create(server);e.game=hostCopy(server);e.games=[{id:server.id,title:server.title,status:'running'}];e.runner.active=true;e.runner.phase='drawing';e.director.paused=false;
  const before=structuredClone((await store.game(server.id)).data),active=e.game,audio=e.preparedAudio.state,director=e.director;let release,arrived;const gate=new Promise(resolve=>{release=resolve;}),entered=new Promise(resolve=>{arrived=resolve;});
  router=async(url,options)=>{requests.push({url,method:options.method,body:JSON.parse(options.body)});arrived();await gate;return handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'test',email:'host@example.test',admin:true}});};
  e.stop=()=>assert.fail('Duplicating must never stop the live source');e.selectGame=()=>assert.fail('Duplicating must never select another game');
  const args=[server.id,'Nieuwe showkopie','2027-02-04T18:30',{requestId:'engine-copy-running-one'}],first=e.duplicateShow(...args),second=e.duplicateShow(...args);assert.equal(first,second);await entered;assert.equal(e.snapshot().working,false);assert.equal(e.runner.active,true);assert.equal(e.director.paused,false);release();const copy=await first;
  assert.notEqual(copy.id,server.id);assert.equal(copy.status,'draft');assert.deepEqual((await store.game(server.id)).data,before);assert.equal(e.game,active);assert.equal(e.director,director);assert.equal(e.runner.active,true);assert.equal(e.director.paused,false);assert.deepEqual(e.preparedAudio.state,audio);assert.equal(e.games.filter(game=>game.id===copy.id).length,1);assert.deepEqual(requests.map(request=>[request.method,request.url]),[['POST','/api/bingo/games/'+server.id+'/duplicate']]);
  assert.equal(await e.duplicateShow(...args),copy);assert.equal(requests.length,1,'the same modal intent replays success without another mutation');
  const another=await e.duplicateShow(server.id,args[1],args[2],{requestId:'engine-copy-running-two'});assert.notEqual(another.id,copy.id);assert.equal(e.games.filter(game=>[copy.id,another.id].includes(game.id)).length,2);assert.deepEqual((await store.game(server.id)).data,before);
 }finally{e.dispose();await db.close();}
});
test('duplicating the current concept flushes the final edit and sends its confirmed preparation revision',async()=>{
 const {e}=await rig({live:true}),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];try{
  const source=makeGame({brandId:'milo',title:'Concept met laatste wijzigingen',date:'2027-01-01T18:00:00Z'},'test',location.origin);await store.create(source);e.acceptGame(hostCopy(source),true);e.demo=false;
  router=async(url,options)=>{requests.push({url,method:options.method||'GET',body:options.body?JSON.parse(options.body):null});return handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'test',email:'host@example.test',admin:true}});};
  const lastText='De allerlaatste bewerkte welkomsttekst hoort ook in de kopie.';e.editPlan(plan=>{plan.blocks.find(block=>block.type==='welcome').text=lastText;});const copy=await e.duplicateShow(source.id,'Conceptkopie','2027-03-06T15:00',{requestId:'engine-copy-draft-latest'}),saved=(await store.game(source.id)).data;
  assert.equal(copy.plan.blocks.find(block=>block.type==='welcome').text,lastText);assert.equal(e.game.id,source.id);assert.equal(e.game.status,'draft');assert.equal(e.dirty,false);assert.deepEqual(requests.map(request=>[request.method,request.url]),[['PUT','/api/bingo/games/'+source.id],['POST','/api/bingo/games/'+source.id+'/duplicate']]);assert.equal(requests[1].body.expectedPreparationRevision,saved.preparationRevision);assert.deepEqual(copy.plan,{...saved.plan,title:'Conceptkopie'});assert.equal(copy.books.length,0);assert.equal(e.preparedAudio.state.complete,false);assert.equal(requests.some(request=>request.url.startsWith('/api/openai/')),false);
 }finally{e.dispose();await db.close();}
});
test('an uncertain duplicate keeps the exact request for retry and a new default action can create another copy',async()=>{
 const {e,server}=await rig({live:true}),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];try{
  await store.create(server);e.game=hostCopy(server);const before=structuredClone(server);let loseResponses=3;
  router=async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});const response=await handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'test',email:'host@example.test',admin:true}});if(loseResponses-->0)throw Error('Simulated lost response after the server commit');return response;};
  const args=[server.id,'Mijn behouden kopie-invoer','2027-04-07T13:30'];await assert.rejects(e.duplicateShow(...args),/verbinding is onderbroken/i);assert.equal(e.games.length,0);assert.equal(e.game.title,server.title);assert.deepEqual((await store.game(server.id)).data,before);const firstRequest=requests[0].body;assert.equal(requests.length,3);assert(requests.every(request=>JSON.stringify(request.body)===JSON.stringify(firstRequest)));
  const recovered=await e.duplicateShow(...args);assert.equal(requests[3].body.requestId,firstRequest.requestId);assert.equal((await store.games()).length,2);assert.equal(e.games.filter(game=>game.id===recovered.id).length,1);const second=await e.duplicateShow(...args);assert.notEqual(second.id,recovered.id);assert.notEqual(requests.at(-1).body.requestId,firstRequest.requestId);assert.equal((await store.games()).length,3);assert.deepEqual((await store.game(server.id)).data,before);
 }finally{e.dispose();await db.close();}
});
test('a failed save before duplication preserves the concept input and sends no duplicate until retry succeeds',async()=>{
 const {e}=await rig({live:true}),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];try{
  const source=makeGame({brandId:'milo',title:'Een concept bewaren',date:'2027-01-01T18:00:00Z'},'test',location.origin);await store.create(source);e.acceptGame(hostCopy(source),true);e.demo=false;let failed=true;
  router=async(url,options)=>{requests.push({url,method:options.method});if(options.method==='PUT'&&failed)return Response.json({error:{code:'storage_failure',message:'Opslag even niet beschikbaar.'}},{status:500});return handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'test',email:'host@example.test',admin:true}});};
  const text='Deze laatste invoer blijft ook bij een kopieerfout behouden.';e.editPlan(plan=>{plan.blocks.find(block=>block.type==='welcome').text=text;});const input=structuredClone(e.game.plan),args=[source.id,'Mijn kopie-invoer','2027-06-06T16:00',{requestId:'engine-copy-save-retry'}];await assert.rejects(e.duplicateShow(...args),/Niet opgeslagen/);assert.deepEqual(e.game.plan,input);assert.equal(e.dirty,true);assert.equal(e.preparationAutosave.state.status,'error');assert.equal(requests.some(request=>request.url.endsWith('/duplicate')),false);assert.equal((await store.games()).length,1);
  failed=false;const copy=await e.duplicateShow(...args);assert.equal(copy.plan.blocks.find(block=>block.type==='welcome').text,text);assert.equal(e.game.id,source.id);assert.equal(e.dirty,false);assert.equal((await store.games()).length,2);
 }finally{e.dispose();await db.close();}
});
test('a rehearsal copy sends preparation allowlists and never includes demo players, history or runtime state',async()=>{
 const {e,server}=await rig(),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];try{
  server.status='draft';generateBooks(server,2,'duplicate-demo-books');server.plan.blocks.find(block=>block.type==='welcome').text='Deze eigen oefentekst moet mee.';server.production={lobby:{startAt:new Date(Date.parse(server.date)-15*60000).toISOString()},levels:{voice:80,music:13,effects:42},calls:{enabled:true,instructions:'Een eigen veilige instructie.',requirements:{hostMic:true}},checks:{sound:true}};server.presentationSelection={profileId:'grand-show',ruleIds:['regel-bingo']};server.ordering={enabled:true,unitPriceCents:250,maxQuantity:5,description:'Een eigen bestelomschrijving.',deadline:new Date(Date.parse(server.date)-86400000).toISOString()};server.participation=[{accountId:'demo-private-account',greeting:'Persoonlijke demo-invoer'}];e.game=hostCopy(server);e.demo=true;e.dirty=false;
  router=async(url,options)=>{requests.push({url,method:options.method,body:JSON.parse(options.body)});return handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'test',email:'host@example.test',admin:true}});};const original=structuredClone(e.game),copy=await e.duplicateShow(e.game.id,'Mijn oefenduplicaat','2027-05-02T14:00',{requestId:'engine-rehearsal-copy'});
  assert.equal(e.demo,true);assert.deepEqual(e.game,original);assert.deepEqual(requests.map(request=>[request.method,request.url]),[['POST','/api/bingo/games']]);const body=requests[0].body;assert.deepEqual(Object.keys(body).sort(),['brandId','date','ordering','plan','presentationSelection','production','requestId','roundCount','settings','timeZone','title'].sort());assert.equal(body.plan.blocks.find(block=>block.type==='welcome').text,'Deze eigen oefentekst moet mee.');assert.deepEqual(copy.plan,body.plan);assert.equal(copy.production.levels.music,13);assert.equal(copy.production.calls.instructions,'Een eigen veilige instructie.');assert.deepEqual(copy.presentationSelection,server.presentationSelection);assert.equal(copy.ordering.unitPriceCents,250);assert.equal(copy.ordering.description,'Een eigen bestelomschrijving.');assert.equal(Date.parse(copy.date)-Date.parse(copy.ordering.deadline),86400000);assert.equal(Date.parse(copy.date)-Date.parse(copy.production.lobby.startAt),15*60000);assert.equal(copy.production.checks.sound,false);assert.equal(copy.production.calls.requirements.hostMic,false);assert.equal(copy.books.length,0);assert.equal(copy.results.length,0);assert.equal(copy.state.drawn.length,0);assert.equal(copy.participation?.length||0,0);assert.equal(requests.some(request=>request.url.startsWith('/api/openai/')),false);
 }finally{e.dispose();await db.close();}
});
test('an explicit successful retry clears the failed-start error while preserving input and never starts the show',async()=>{
 const {e}=await rig({live:true}),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];
 try{
  const game=makeGame({brandId:'milo',title:'Opslag opnieuw proberen',date:'2027-01-01T18:00:00Z'},'retry-host',location.origin);await store.create(game);e.acceptGame(hostCopy(game),true);let failStorage=true;
  router=async(url,options)=>{requests.push({path:url,method:options.method});if(options.method==='PUT'&&failStorage)return Response.json({error:{code:'storage_failure',message:'De opslag is tijdelijk niet bereikbaar.'}},{status:500});return handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'retry-host',email:'host@example.test',admin:true}});};
  e.editPlan(plan=>{plan.blocks.find(block=>block.type==='welcome').text='Deze eigen welkomsttekst moet behouden blijven.';});const input=structuredClone(e.game.plan);
  try{await e.start();assert.fail('The failed storage must reject the start');}catch(error){assert.match(error.message,/Niet opgeslagen/);e.fail(error.message);}
  assert.match(e.error,/Niet opgeslagen/);assert.equal(e.preparationAutosave.state.status,'error');assert.equal(e.dirty,true);assert.deepEqual(e.game.plan,input);assert.equal(e.working,false);
  failStorage=false;await e.retryPreparation();
  assert.equal(e.error,'');assert.equal(e.preparationAutosave.state.status,'saved');assert.equal(e.dirty,false);assert.equal(e.working,false);assert.deepEqual(e.game.plan,input);assert.deepEqual((await store.game(game.id)).data.plan,input);assert.equal((await store.game(game.id)).data.status,'draft');assert.equal(requests.some(request=>request.path.endsWith('/start')),false);
 }finally{e.dispose();await db.close();}
});
test('a second tab keeps its unsaved input when the show starts elsewhere and adopts the live state only explicitly',async t=>{
 for(const held of ['bingo-window','call-hold'])await t.test(held,async()=>{
  const {e}=await rig({live:true}),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];
  try{
   const game=makeGame({brandId:'milo',title:'Twee regievensters',date:'2027-01-01T18:00:00Z'},'two-tab-host',location.origin);generateBooks(game,1,'second-tab-book');game.books[0].accountId='family';game.books[0].profileId='fictieve-noor';game.books[0].name='Noor';await store.create(game);await store.editFamily('family','family@example.test',family=>{family.profiles=[{id:'fictieve-noor',name:'Noor',age:9}];});e.acceptGame(hostCopy(game),true);
   const request=async(path,options={})=>handleBingo(new Request(location.origin+path,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'two-tab-host',email:'host@example.test',admin:true}});
   const post=async(action,body={})=>{const response=await request('/api/bingo/games/'+game.id+'/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({...body,regieId:'other-tab',requestId:crypto.randomUUID()})});assert.equal(response.status,200);};
   await post('start');await post('activate',{blockIndex:game.plan.blocks.findIndex(block=>block.type==='round'),goalIndex:0});
   await store.mutate(game.id,held==='bingo-window'?{accountId:'family'}:{},(current,family,now)=>{
    current.state.drawn=current.state.deck.slice(0,3);current.state.lastCommit={number:current.state.drawn.at(-1),index:3,at:now-15000};
    if(held==='bingo-window'){beginBingo(current,family,'family','existing-announcement',now);claimBook(current,family,'family',current.books[0].id,now);}
    else current.state.drawHold={id:'existing-call-hold',reason:'Wacht op bevestigde terugkeer',checkpoint:{roundIndex:0,goalIndex:0}};
   });
   const liveBefore=structuredClone((await store.game(game.id)).data);router=async(url,options)=>{requests.push({path:url,method:options.method});return request(url,options);};
   e.editPlan(plan=>{plan.blocks.find(block=>block.type==='welcome').text='Mijn invoer uit het tweede venster blijft bewaard.';});const input=structuredClone(e.game.plan);
   try{await e.start();assert.fail('The stale draft must not start a running show');}catch(error){assert.equal(error.code,'preparation_locked');e.fail(error.message);}
   assert.deepEqual(e.game.plan,input);assert.equal(e.game.status,'draft');assert.equal(e.dirty,true);assert.equal(e.preparationAutosave.state.conflict,true);assert.match(e.error,/show is gestart/i);assert.match(e.error,/invoer blijft/i);assert.match(e.error,/hervat.*regie/i);assert.equal(requests.length,1);assert.equal(requests[0].method,'PUT');assert.deepEqual((await store.game(game.id)).data,liveBefore);
   await e.loadSavedPreparation();
   assert.equal(e.error,'');assert.equal(e.dirty,false);assert.equal(e.preparationAutosave.state.status,'saved');assert.equal(e.game.status,'running');assert.deepEqual(e.game.plan,liveBefore.plan);assert.deepEqual(e.game.state.drawn,liveBefore.state.drawn);assert.deepEqual(e.game.state.window,liveBefore.state.window);assert.deepEqual(e.game.state.drawHold,liveBefore.state.drawHold);assert.deepEqual((await store.game(game.id)).data,liveBefore);assert.equal(e.runner.active,false);
   assert.deepEqual(requests.map(item=>item.method),['PUT','GET']);assert.equal(requests.some(item=>/\/(?:start|activate|pause)$/.test(item.path)),false);
  }finally{e.dispose();await db.close();}
 });
});
test('live recovery restores the current goal and keeps the server and local director paused until explicit resume',async()=>{
 const {e,server,calls,round}=await rig({live:true,goal:1});try{
 server.state.paused=true;e.game=hostCopy(server);e.hostId=e.speakerId='bruno';const epoch=server.state.epoch;
 await e.resumeRegie();await flush();await flush();
 assert.equal(e.hostId,'milo');assert.equal(e.speakerId,'milo');assert.equal(e.runner.index,round);assert.equal(e.runner.goal,1);assert.equal(server.state.paused,true);assert.equal(e.director.paused,true);assert.equal(server.state.epoch,epoch);
 assert.equal(calls.filter(c=>c.action==='activate'||c.action==='start'||c.action==='pause').length,0);assert.deepEqual(calls.map(call=>call.action),[server.id,'heartbeat']);
 }finally{e.dispose();}
});
test('real reserve and commit stay authoritative; pausing the spin cannot commit or duplicate a number',async()=>{
 const {e,server,calls,until,tick}=await rig({live:true});try{
 await e.start();await flush();await until(()=>e.runner.phase==='drawing');await e.draw();await until(()=>!!server.state.pending);
 assert.equal(server.state.drawn.length,0);await e.pause(true);for(let i=0;i<25;i++)await tick();assert.equal(server.state.drawn.length,0);
 await e.pause(false);await until(()=>server.state.drawn.length===1);await until(()=>!e.director.flow);
 assert.equal(calls.filter(c=>c.action==='reserve').length,1);assert.equal(calls.filter(c=>c.action==='commit').length,1);assert.deepEqual(e.director.drawn,server.state.drawn);assert.deepEqual(e.game.state.drawn,server.state.drawn);
 }finally{e.dispose();}
});
test('a delayed official reveal rechecks cancellation and every local hold before sending a commit',async t=>{
 for(const kind of ['pause','cancel','minigame','show-cue','window'])await t.test(kind,async()=>{
  const {e,calls}=await rig({live:true});try{
   e.game.settings.rulesProfile='milo-standard-v1';e.game.state.drawClock={intervalMs:15000,nextAt:Date.now()+30};e.director.flow={kind:'draw',index:0,steps:[{scene:'draw',duration:4.3}],age:0};
   const committing=e.director.requestCommit('not-yet-committed');
   if(kind==='pause')e.director.pause();
   if(kind==='cancel')e.director.cancel(false);
   if(kind==='minigame')e.showRuntime={holding:true,visual:value=>value,dispose(){}};
   if(kind==='show-cue')e.showCues.active={source:'manual',elapsed:0,duration:10,id:'star-shower',restore:{camera:e.camera,motion:e.motion}};
   if(kind==='window')e.game.state.window={status:'open'};
   await assert.rejects(committing,/veilig hervatten/);assert.equal(calls.some(call=>call.action==='commit'),false);assert.deepEqual(e.game.state.drawn,[]);
  }finally{e.dispose();}
 });
});
test('acknowledging a claim cancels the interrupted draw and advances only after winner speech ends',async()=>{
 const {e,server,round,tick}=await rig();try{
 await e.start();await flush();e.runner.phase='drawing';e.director.cancel(false);e.director.draw();e.director.drawn=[11];server.state.drawn=[11];
 const result={id:'result-1',type:'bingo',winner:{name:'Noor'},acknowledged:false};server.results.push(result);server.state.resultId=result.id;server.state.phase='result';server.state.goalWon=true;e.director.externalHold=true;
 await Promise.all([e.resultNext(),e.resultNext()]);assert.equal(e.director.flow,null);assert.equal(e.director.approvals,1);assert.equal(e.director.narrationHold,true);assert.deepEqual(server.state.drawn,[11]);assert.equal(e.runner.index,round);
 for(let i=0;i<5;i++)await tick();assert.equal(e.runner.goal,0);utterances.at(-1).onend();await tick();await tick();await flush();assert.equal(e.runner.goal,1);assert.equal(server.state.goalIndex,1);
 }finally{e.dispose();}
});
test('a failed browser phrase is retried on resume and stale callbacks cannot end its replacement',async()=>{
 const {e}=await rig();try{
 e.speak('Probeer deze zin','milo','browser',true);const old=utterances.at(-1);old.onerror({error:'audio-busy'});assert.equal(e.director.paused,true);assert.equal(e.failedSpeech.text,'Probeer deze zin');
 await e.pause(false);const replacement=utterances.at(-1);assert.notEqual(replacement,old);assert.equal(replacement.text,old.text);assert.equal(e.voicePhase,'playing');assert.equal(e.director.paused,false);
 old.onend();assert.equal(e.voicePhase,'playing');replacement.onend();assert.equal(e.voicePhase,'idle');
 }finally{e.dispose();}
});
test('cast cue timing pauses, ends cleanly, preserves cohost, and Vlampie keeps native cameras',async()=>{
 const {e}=await rig();try{
 e.event({type:'cast-cue',action:'start',magicId:'silk-stars',guestId:'kora',duration:16});e.lastFrame=performance.now()-250;e.tick();const elapsed=e.magic.elapsed;assert(elapsed>.1);
 await e.pause(true);for(let i=0;i<10;i++){e.lastFrame=performance.now()-300;e.tick();}assert.equal(e.magic.elapsed,elapsed);assert.equal(e.stage().magic.elapsed,elapsed*1000);
 e.event({type:'cast-cue',action:'end',returnSpeakerId:'milo'});assert.equal(e.magic,null);assert.equal(e.guestId,null);assert.equal(e.speakerId,'milo');assert.equal(e.cohostId,'stella');
 e.production='vlampie';e.event({type:'camera',camera:'machine'});assert.equal(e.camera,'machine');
 }finally{e.dispose();}
});
test('an old polling response cannot rewind a newer commit',async()=>{
 const {e,server}=await rig({live:true});try{
 const old=hostCopy(server);let resolve;router=()=>new Promise(r=>resolve=r);const poll=e.refresh();await flush();server.revision+=2;server.state.drawn=[33];e.acceptGame(hostCopy(server));resolve(Response.json({game:old}));await poll;
 assert.deepEqual(e.game.state.drawn,[33]);assert.equal(e.game.revision,server.revision);
 }finally{e.dispose();}
});
test('a confirmed forced cancellation defeats late start and recovery acknowledgements',async t=>{
 for(const action of ['start','heartbeat'])await t.test(action,async()=>{
  const {e,server}=await rig({live:true});let release;
  try{
   if(action==='start'){server.status='draft';e.acceptGame(hostCopy(server),true);}
   let entered;const arrived=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve),normal=router;
   router=async(url,options)=>{
    if(url.endsWith('/force-cancel')){
     const body=JSON.parse(options.body);assert.equal(body.confirm,true);assert.equal(body.expectedTitle,server.title);
     forceCancelGame(server,{by:'test',reason:'Regression check',requestId:body.requestId,binding:'engine-test'},Date.now());server.revision++;
     return Response.json({game:hostCopy(server),applied:true,cleanup:{pending:false}});
    }
    const response=await normal(url,options);
    if(url.endsWith('/'+action)){const acknowledged=action==='heartbeat'?Response.json({game:hostCopy(server)}):response;entered();await gate;return acknowledged;}
    return response;
   };
   const pending=assert.rejects(action==='start'?e.start():e.resumeRegie(),/geannuleerd/);await arrived;
   // A poll can observe the committed start before its original response arrives.
   if(action==='start')e.acceptGame(hostCopy(server));
   await e.forceCancel({expectedTitle:server.title,requestId:crypto.randomUUID()});
   assert(e.game.cancelledAt);assert.equal(e.runner.active,false);assert.equal(e.director.flow,null);
   release();await pending;await flush();e.tick();
   assert.equal(e.game.status,'finished');assert.equal(e.runner.active,false);assert.equal(e.director.flow,null);assert.equal(e.director.paused,true);assert.equal(e.voicePhase,'idle');assert.deepEqual(e.game.state.drawn,server.state.drawn);
  }finally{release?.();e.dispose();}
 });
});
test('call responses preserve unsaved preparation while accepting cancellation and rejecting stale state',async()=>{
 const {e,server}=await rig({live:true});let runtime;
 try{
  runtime=new LiveCallRuntime(e,{timers:false});e.liveCalls=runtime;
  e.dirty=true;e.game.plan.blocks[0].text='Mijn onopgeslagen invoer';const input=structuredClone(e.game.plan),stale=hostCopy(server);
  forceCancelGame(server,{by:'test',reason:'Regression check',requestId:crypto.randomUUID(),binding:'engine-test'},Date.now());server.revision++;
  runtime.acceptResponse({game:hostCopy(server)});
  assert.equal(e.game.status,'finished');assert(e.game.cancelledAt);assert.deepEqual(e.game.plan,input);assert.equal(e.dirty,true);assert.equal(e.runner.active,false);
  runtime.acceptResponse({game:stale});assert.equal(e.game.status,'finished');assert(e.game.cancelledAt);assert.deepEqual(e.game.plan,input);
 }finally{runtime?.dispose();e.liveCalls=null;e.dispose();}
});
test('forced cancellation binds the authoritative shown title while retaining an unsaved local title',async()=>{
 const {e,server}=await rig({live:true});
 try{
  e.dirty=true;e.game.title='Mijn onopgeslagen concepttitel';e.acceptGame(hostCopy(server));assert.equal(e.game.title,'Mijn onopgeslagen concepttitel');assert.equal(e.snapshot().serverGameTitle,server.title);
  router=async(url,options)=>{assert(url.endsWith('/force-cancel'));const body=JSON.parse(options.body);assert.equal(body.expectedTitle,server.title);forceCancelGame(server,{by:'test',reason:'Regression check',requestId:body.requestId,binding:'engine-test'},Date.now());server.revision++;return Response.json({game:hostCopy(server),applied:true,cleanup:{pending:false}});};
  await e.forceCancel({expectedTitle:e.snapshot().serverGameTitle,requestId:crypto.randomUUID()});assert(e.game.cancelledAt);assert.equal(e.game.title,'Mijn onopgeslagen concepttitel');assert.equal(e.snapshot().serverGameTitle,server.title);
 }finally{e.dispose();}
});
test('cancellation during audio activation cannot reopen a manual show scene',async()=>{
 const {e,server}=await rig({live:true});let release;
 try{
  const runtime=getShowRuntime(e);let entered;const arrived=new Promise(resolve=>entered=resolve);
  e.audio={...noAudio,unlock:()=>{entered();return new Promise(resolve=>release=resolve);}};
  const pending=assert.rejects(runtime.scene('pause'),/geannuleerd/);await arrived;
  forceCancelGame(server,{by:'test',reason:'Regression check',requestId:crypto.randomUUID(),binding:'engine-test'},Date.now());server.revision++;
  e.acceptGame(hostCopy(server));release();await pending;assert.equal(runtime.manual,null);assert.equal(e.runner.active,false);assert.equal(e.director.paused,true);
 }finally{release?.();e.dispose();}
});
test('a cancelled show preserves unsaved preparation and allows another or a new show without a terminal PUT',async t=>{
 for(const operation of ['select','create'])await t.test(operation,async()=>{
  const {e,server}=await rig({live:true}),db=createSqliteDatabase(':memory:'),store=new BingoStore(db),requests=[];
  try{
   const other=makeGame({brandId:'milo',title:'Volgende show',date:'2027-01-01T18:00:00Z'},'test',location.origin);await store.create(other);await store.create(server);e.acceptGame(hostCopy(server),true);
   e.dirty=true;e.game.plan.blocks[0].text='Bewaarde lokale welkomsttekst';e.preparationAutosave.mark({schedule:false});const input=structuredClone(e.game.plan),key=e.preparationBackupKey();
   const cancelled=(await store.mutate(server.id,{},game=>forceCancelGame(game,{by:'test',reason:'Regression check',requestId:crypto.randomUUID(),binding:'engine-test'},Date.now()))).game;e.acceptGame(hostCopy(cancelled));
   assert.equal(e.dirty,true);assert.deepEqual(e.game.plan,input);assert.equal(e.preparationAutosave.timer,null);assert.deepEqual(JSON.parse(session.get(key)).plan,input);
   router=async(url,options)=>{requests.push({url,method:options.method||'GET'});return handleBingo(new Request(location.origin+url,{...options,headers:{...options.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'test',email:'host@example.test',admin:true}});};
   if(operation==='select')await e.selectGame(other.id);else await e.createShow('Nog een nieuwe show','2027-02-01T18:00:00Z','milo');
   assert.equal(e.game.status,'draft');assert.notEqual(e.game.id,server.id);assert.equal(e.runner.active,false);assert.equal(requests.some(request=>request.method==='PUT'||request.url.startsWith('/api/bingo/games/'+server.id)),false);assert.deepEqual(JSON.parse(session.get(key)).plan,input);assert.equal((await store.game(server.id)).data.cancelledAt,cancelled.cancelledAt);
  }finally{e.dispose();await db.close();}
 });
});
test('stop waits for pending activation before pausing the server and never leaves the old block running',async()=>{
 const {e,server,round}=await rig({live:true});try{
 server.status='draft';e.game=hostCopy(server);
 let resolve;const normal=router;router=async(url,opts)=>{if(url.endsWith('/activate'))await new Promise(r=>resolve=r);return normal(url,opts);};
 await e.start({blockIndex:round,goalIndex:0});await flush();assert(resolve);const stopping=e.stop();await flush();resolve();await stopping;await flush();assert.equal(server.state.paused,true);assert.equal(e.runner.active,false);assert.equal(e.director.flow,null);
 }finally{e.dispose();}
});

test('output snapshots retain the authoritative director scene through the bridge show channel',async()=>{
 const {e}=await rig();try{
 e.production='vlampie';e.director.setScene('board','led');const state=e.bridge.state();assert.equal(state.snapshot.show,undefined);assert.equal(state.show.scene,'board');
 e.isOutput=true;e.receive({kind:'snapshot',payload:state.snapshot});e.receive({kind:'show',payload:state.show});assert.equal(e.stage().scene,'board');assert.equal(e.stage().show.scene,'board');assert.equal(e.stage().show.drawnCount,e.director.drawn.length);assert.deepEqual(e.stage().drawn,e.game.state.drawn);
 }finally{e.dispose();}
});

test('saved rehearsal survives reload and production switches, then becomes a real show with edited plan/settings and no demo players',async()=>{
 storage.clear();const {e}=await rig();let reloaded,db;
 try{
 e.editPlan(plan=>{plan.leadId='stella';plan.cohostId='milo';plan.blocks.find(b=>b.type==='welcome').text='Stella opent onze eigen première.';});e.game.settings.claimSeconds=90;e.game.title='Onze eigen première';await e.savePlan();assert.equal(e.dirty,false);e.dispose();
 reloaded=new StudioEngine();await flush();reloaded.audio=noAudio;reloaded.bridge.showAudio=noAudio;
 assert.equal(reloaded.game.plan.blocks.find(b=>b.type==='welcome').text,'Stella opent onze eigen première.');assert.equal(reloaded.hostId,'stella');assert.equal(reloaded.cohostId,'milo');assert.equal(reloaded.game.settings.claimSeconds,90);assert.equal(reloaded.game.title,'Onze eigen première');
 await reloaded.productionSwitch('vlampie');assert.equal(reloaded.production,'vlampie');await reloaded.productionSwitch('milo');assert.equal(reloaded.hostId,'stella');assert.equal(reloaded.game.settings.claimSeconds,90);
 const requests=[];db=createSqliteDatabase(':memory:');router=async(url,opts)=>{const body=opts.body&&JSON.parse(opts.body);requests.push({url,method:opts.method,body});return handleBingo(new Request(location.origin+url,{...opts,headers:{...opts.headers,Origin:location.origin}}),{DB:db,AUTH_IDENTITY:{user:'real-owner',email:'owner@example.test',admin:true}});};
 await reloaded.savePremiere();assert.equal(reloaded.demo,false);assert.equal(reloaded.dirty,false);assert.equal(reloaded.game.status,'draft');assert.equal(reloaded.game.plan.leadId,'stella');assert.equal(reloaded.game.plan.cohostId,'milo');assert.equal(reloaded.game.plan.blocks.find(b=>b.type==='welcome').text,'Stella opent onze eigen première.');assert.equal(reloaded.game.plan.blocks.filter(b=>b.type==='round').length,2);assert.equal(reloaded.game.settings.claimSeconds,90);assert.equal(reloaded.game.books.length,0);assert.equal(reloaded.game.batches.length,0);assert.equal(reloaded.game.results.length,0);assert.equal(requests.length,1);assert.equal(requests[0].method,'POST');assert(requests.every(({body})=>!('books'in body)&&!('state'in body)&&!('results'in body)));const real=(await new BingoStore(db).game(reloaded.game.id)).data;assert.equal(real.plan.leadId,'stella');assert.equal(real.settings.claimSeconds,90);assert.equal(real.books.length,0);assert.equal(real.rulesPublication.automatic,true);
 }finally{e.dispose();reloaded?.dispose();storage.clear();await db?.close();}
});

test('stop during a pending result acknowledgement cannot start late winner speech or progression',async()=>{
 const {e,server}=await rig({live:true});try{
  const r={id:'late-result',type:'bingo',winner:{name:'Noor'},acknowledged:false};server.results.push(r);server.state.resultId=r.id;server.state.phase='result';e.game=hostCopy(server);
  const post=e.post.bind(e);let release;e.post=(action,body)=>action==='finish-result'?new Promise(resolve=>{release=()=>post(action,body).then(resolve);}):post(action,body);
  const ack=e.resultNext();await flush();await e.stop();release();await ack;
  assert.equal(server.results[0].acknowledged,true);assert.equal(e.voicePhase,'idle');assert.equal(e.director.paused,true);assert.equal(e.runner.active,false);assert.equal(e.director.approvals,0);
 }finally{e.dispose();}
});


test('the local call demonstration is explicitly reachable without replacing real books or bypassing an active hold',async()=>{
 const {e,server,calls}=await rig({live:true});try{
  server.state.paused=false;e.game=hostCopy(server);await assert.rejects(e.openRehearsal(),/Pauzeer eerst/);
  e.game.state.drawHold={id:'held-call'};await assert.rejects(e.openRehearsal(),/belmoment/);e.game.state.drawHold=null;
  server.state.paused=true;e.game=hostCopy(server);const before=structuredClone(server);await e.openRehearsal();
  assert.equal(e.demo,true);assert.equal(e.voiceMode,'browser');assert.notEqual(e.game.id,server.id);assert(e.game.books.some(b=>b.profileId));assert.deepEqual(server,before);assert.equal(calls.length,0);
 }finally{e.dispose();}
});

test('manual show cue holds automatic drawing, publishes the same clock, and restores without unpausing an idle show',async()=>{
 const {e,until}=await rig();try{
  await e.start();await flush();await until(()=>e.runner.phase==='drawing');e.runner.autoDraw=true;e.runner.age=e.runner.block.interval+1;
  const before=[...e.game.state.drawn],priorCamera=e.camera;await e.playShowCue('welcome-wave');
  for(let i=0;i<5;i++){e.lastFrame=performance.now()-300;e.tick();}
  assert.deepEqual(e.game.state.drawn,before);assert.equal(e.director.flow,null);assert.equal(e.runner.autoDraw,true);assert.equal(e.stage().showCue.source,'manual');
  const packet=e.bridge.state();assert.deepEqual(packet.snapshot.showCue,e.stage().showCue);assert.equal(packet.snapshot.movement,null);
  await e.pause(true);const age=e.stage().showCue.elapsed;for(let i=0;i<5;i++){e.lastFrame=performance.now()-300;e.tick();}assert.equal(e.stage().showCue.elapsed,age);assert.equal(e.stage().paused,true);
  await e.pause(false);assert.equal(e.stage().paused,false);e.showCues.tick(10);assert.equal(e.stage().showCue,null);assert.equal(e.camera,priorCamera);
  e.runner.autoDraw=false;e.director.paused=true;e.setMotion('clap');assert.equal(e.stage().paused,false);assert.equal(e.stage().movement.id,'clap');e.showCues.tick(6);assert.equal(e.motion,'idle');assert.equal(e.director.paused,true);
 }finally{e.dispose();}
});

test('rundown show cue can feature another friend, clears previews, and stopping it does not draw',async()=>{
 const {e}=await rig();try{
  e.game.plan.blocks=[{id:'friend-spotlight',type:'show',title:'Stella schittert',showCueId:'star-shower',speakerId:'stella'}];
  await e.start({blockIndex:0,goalIndex:0});await flush();await flush();
  assert.equal(e.stage().hostId,'stella');assert.equal(e.stage().speakerId,'stella');assert.equal(e.stage().cohostId,null);assert.equal(e.stage().showCue.source,'rundown');assert.equal(e.previewStage().showCue,null);assert.equal(e.previewStage().movement,null);
  e.stopShowCue();assert.equal(e.stage().showCue,null);assert.equal(e.hostId,'milo');assert.equal(e.stage().cohostId,'stella');assert.equal(e.director.paused,true);assert.equal(e.director.flow,null);assert.deepEqual(e.game.state.drawn,[]);
 }finally{e.dispose();}
});

test('manual speech animates the presenter above a paused rundown without releasing game state',async()=>{
 const {e,server}=await rig();try{
  await e.pause(true);const drawn=structuredClone(server.state.drawn);
  e.speak('Een rustig praatje terwijl de trekking wacht.','milo','browser');
  assert.equal(e.stage().paused,true);assert.equal(e.stage().speechActive,true);
  const utterance=utterances.at(-1);utterance.onpause();
  assert.equal(e.stage().speechActive,false);assert.equal(e.voicePhase,'paused');
  utterance.onresume();assert.equal(e.stage().speechActive,true);
  e.stopSpeech();assert.equal(e.stage().speaking,false);assert.equal(e.stage().speechActive,false);
  assert.equal(server.state.paused,true);assert.deepEqual(server.state.drawn,drawn);
 }finally{e.dispose();}
});

test('slow voice design survives the normal settings deadline and saves the returned profile once',async t=>{
 const {e}=await rig();try{
  t.mock.timers.enable({apis:['setTimeout']});
  t.mock.method(AbortSignal,'timeout',ms=>{const controller=new AbortController();setTimeout(()=>controller.abort(new DOMException('signal timed out','TimeoutError')),ms);return controller.signal;});
  let requests=0,failure;const saved=e.characters.map(c=>c.id==='milo'?{...c,customVoiceId:'voice_slow_milo'}:c);
  router=async(url,options)=>{assert.equal(url,'/api/openai/design-voice');assert.deepEqual(JSON.parse(options.body),{characterId:'milo',revision:e.characterRevision});requests++;
   return new Promise((resolve,reject)=>{options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});setTimeout(()=>resolve(Response.json({characters:saved,revision:12})),70000);});
  };
  const pending=e.designVoice('milo').catch(error=>{failure=error;});
  assert.equal(e.working,true);t.mock.timers.tick(15001);await flush();assert.equal(failure,undefined);assert.equal(e.working,true);
  t.mock.timers.tick(54999);await pending;assert.equal(failure,undefined);assert.equal(e.characterRevision,12);assert.equal(e.characters.find(c=>c.id==='milo').customVoiceId,'voice_slow_milo');assert.equal(requests,1);assert.equal(e.working,false);
 }finally{e.dispose();}
});
test('voice design timeout gives a recovery message and never automatically creates another voice',async t=>{
 const {e}=await rig();try{
  t.mock.timers.enable({apis:['setTimeout']});
  t.mock.method(AbortSignal,'timeout',ms=>{const controller=new AbortController();setTimeout(()=>controller.abort(new DOMException('signal timed out','TimeoutError')),ms);return controller.signal;});
  let requests=0;router=async(url,options)=>{requests++;return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true}));};
  const revision=e.characterRevision,pending=assert.rejects(e.designVoice('milo'),/Herlaad eerst het profiel/);
  t.mock.timers.tick(195000);await pending;assert.equal(requests,1);assert.equal(e.characterRevision,revision);assert.equal(e.working,false);assert.doesNotMatch(e.error,/signal timed out/);
 }finally{e.dispose();}
});

test('overview snapshot always exposes the active presenter identity',async()=>{
 const {e}=await rig();try{assert.equal(e.snapshot().hostId,'milo');e.setHost('stella');assert.equal(e.getSnapshot().hostId,'stella');assert.equal(e.getSnapshot().hostId,e.getSnapshot().stage.hostId);}finally{e.dispose();}
});
test('invalid character settings and voice-design calls cannot emit undefined API routes',async()=>{
 const {e}=await rig();try{router=()=>{throw Error('must not call the API');};await assert.rejects(e.saveCharacter('undefined',{}),/geldig personage/);await assert.rejects(e.designVoice(undefined),/geldig personage/);}finally{e.dispose();}
});
test('a server bingo window waits for the official number and announces once without moving the reporting deadline',async t=>{
 const {e}=await rig();try{
  e.runner.active=true;e.director.paused=false;const speech=[];t.mock.method(e,'speak',(text,...options)=>speech.push({text,options}));
  e.game.state.window={id:'one-official-window',status:'open',endsAt:Date.now()+30000,claims:[]};const state=structuredClone(e.game.state);
  e.voicePhase='playing';await e.announceServerWindow();assert.equal(speech.length,0,'A currently spoken official number must finish first');
  e.voicePhase='idle';e.officialAnnouncement='pending-number-claim';await e.announceServerWindow();assert.equal(speech.length,0);e.officialAnnouncement=null;
  await e.announceServerWindow();await e.announceServerWindow();assert.equal(speech.length,1);assert.match(speech[0].text,/BINGO-melding/);assert.doesNotMatch(speech[0].text,/winnaar|gewonnen/);assert.deepEqual(e.game.state,state);
  e.game.state.window.id='next-official-window';await e.announceServerWindow();assert.equal(speech.length,2);
 }finally{e.dispose();}
});
test('cue replay and previous-cue navigation only repeat presentation and retain the current official round and board',async()=>{
 const {e,round,calls}=await rig();try{
  e.runner.active=true;e.runner.plan=structuredClone(e.game.plan);e.runner.index=round;e.runner.goal=0;e.runner.phase='drawing';e.director.paused=false;e.game.state.drawn=[7,19,41];e.game.state.lastCommit={token:'stable-server-ball',number:41,index:3,at:Date.now()};e.syncGame();
  const before=structuredClone(e.game),current=e.runner.index;await e.replayCue(0);assert.equal(e.presentationReplay.index,0);assert.equal(e.runner.index,current);assert.equal(e.drawClock().blocked,true);assert.equal(e.director.flow?.steps.some(step=>step.commit||step.pick),undefined);assert.deepEqual(e.game,before);assert.equal(calls.length,0);
  assert.throws(()=>e.nextCue(),/Terug naar actuele cue/);await e.cue(Math.max(0,round-1));assert.equal(e.runner.index,current);assert.deepEqual(e.game,before);e.returnToCurrentCue();assert.equal(e.presentationReplay,null);assert.equal(e.runner.index,current);assert.equal(e.runner.phase,'drawing');assert.deepEqual(e.game,before);assert.equal(e.autoDrawBlocked,true);assert.equal(calls.length,0);
  e.game.state.window={id:'must-finish',status:'open'};const blocked=structuredClone(e.game);await assert.rejects(e.replayCue(0),/officiële bal/);assert.deepEqual(e.game,blocked);
 }finally{e.dispose();}
});
test('a missing Dutch browser voice blocks rehearsal speech instead of silently selecting an English voice',async t=>{
 const {e}=await rig();try{t.mock.method(globalThis.speechSynthesis,'getVoices',()=>[{lang:'en-US'}]);const before=utterances.length;e.speak('Dit is een Nederlandse proef.','milo','browser');assert.equal(utterances.length,before);assert.match(e.error,/geen Nederlandse browserstem/);assert.equal(e.voicePhase,'idle');assert.equal(e.director.paused,true);}finally{e.dispose();}
});

test('hosted studio starts empty, ignores local rehearsal data and cannot operate an unsaved placeholder',async t=>{
 const original=globalThis.fetch;
 t.mock.method(globalThis,'fetch',(url,options)=>url==='/api/auth/session'?Promise.resolve(Response.json({localAvailable:false})):original(url,options));
 const e=new StudioEngine();
 try{
  assert.equal(e.game.title,'Nieuwe show');assert.deepEqual(e.game.books,[]);
  await flush();assert.equal(e.loading,false);assert.equal(e.localPreviewAvailable,false);assert.deepEqual(e.game.books,[]);assert.deepEqual(e.games,[]);
  assert.equal(e.getSnapshot().localPreviewAvailable,false);assert.equal(e.getSnapshot().gamesLoadError,'');
  await assert.rejects(e.openRehearsal(),/Maak of open/);await assert.rejects(e.start(),/Maak of open/);await assert.rejects(e.draw(),/Maak of open/);
  await assert.rejects(e.generate(1),/Maak of open/);assert.throws(()=>e.editPlan(plan=>plan.blocks.pop()),/Maak of open/);await assert.rejects(e.saveBroadcast({gameId:e.game.id,youtubeId:'dQw4w9WgXcQ'}),/Maak of open/);
  assert.equal(await e.pause(true),false);assert.equal(e.runner.active,false);assert.deepEqual(e.game.state.drawn,[]);assert.deepEqual(e.game.books,[]);
 }finally{e.dispose();}
});

test('failed hosted capability or show lookup stays empty and exposes the real load error',async t=>{
 const original=globalThis.fetch;
 t.mock.method(globalThis,'fetch',(url,options)=>{
  if(url==='/api/auth/session')return Promise.reject(Error('capability connection unavailable'));
  if(url==='/api/bingo/games')return Promise.resolve(Response.json({error:{message:'De opgeslagen shows zijn tijdelijk niet bereikbaar.'}},{status:503}));
  return original(url,options);
 });
 const e=new StudioEngine();
 try{
  await flush();assert.equal(e.localPreviewAvailable,false);assert.equal(e.loading,false);assert.equal(e.getSnapshot().gamesLoadError,'De opgeslagen shows zijn tijdelijk niet bereikbaar.');assert.deepEqual(e.game.books,[]);assert.equal(e.game.title,'Nieuwe show');await assert.rejects(e.openRehearsal(),/Maak of open/);
 }finally{e.dispose();}
});

test('direct 2D and 3D dossier links restore the exact authorised show without claiming control, pausing another show or changing its output',async()=>{
 const previousFetch=globalThis.fetch,previousHash=location.hash,previousProduction=storage.get('mf-production');
 const first=makeGame({brandId:'milo',title:'Other stored show',date:'2027-01-02T18:00:00Z'},'test',location.origin),linked=makeGame({brandId:'milo',title:'Linked dossier',date:'2027-01-03T18:00:00Z'},'test',location.origin);first.status='running';linked.status='running';linked.state.paused=true;linked.state.drawn=[9,27];linked.state.lastCommit={number:27,at:1};const before=structuredClone([first,linked]);
 try{
  storage.set('mf-production','milo');
  for(const workspace of ['live','live3d']){
   const requests=[];location.hash='#/'+workspace+'/'+linked.id;
   globalThis.fetch=async(url,options={})=>{requests.push({url,method:options.method||'GET'});if(url==='/api/bingo/games')return Response.json({games:[hostCopy(first),hostCopy(linked)]});if(url==='/api/bingo/games/'+linked.id)return Response.json({game:hostCopy(linked)});return previousFetch(url,options);};
   const e=new StudioEngine();try{for(let i=0;i<100&&e.loading;i++)await flush();assert.equal(e.loading,false);assert.equal(e.game.id,linked.id);assert.equal(e.runner.active,false);assert.deepEqual(e.game.state.drawn,[9,27]);assert.equal(e.game.state.paused,true);assert.equal(e.bridge.enabled,false);assert.equal(requests.some(request=>request.method!=='GET'),false);assert.equal(requests.some(request=>request.url==='/api/bingo/games/'+first.id),false);}finally{e.dispose();}
  }
  assert.deepEqual([first,linked],before);
 }finally{globalThis.fetch=previousFetch;if(previousHash===undefined)delete location.hash;else location.hash=previousHash;if(previousProduction===undefined)storage.delete('mf-production');else storage.set('mf-production',previousProduction);}
});
