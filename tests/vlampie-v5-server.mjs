import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,activateBlock,playerGame} from '../server/bingo-model.js';
import {handleBingo} from '../server/bingo.js';
import {handleOutput,publicOutputState} from '../server/output.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {handleVlampieV5,vlampieV5Configuration,assertVlampieV5ExternalRequest} from '../server/vlampie-v5.js';
import {officialBallBinding,officialVoiceMatches} from '../public/official-audio.js';
import {bingoNumberText} from '../public/bingo-speech.js';
import {dispatchNodeRequest} from '../server/node-runtime.js';

const origin='https://milo-staging.dgwebservices.nl';
const capabilities={functions:[{id:'camera.prepare',label:'Camera voorbereiden'},{id:'camera.take',label:'Camera nemen'},{id:'actor.action',label:'Actie'}],cameras:[{id:'wide',label:'Duindorp totaal'},{id:'machine',label:'Bingomolen'}],actors:[{id:'vlampie',label:'Vlampie'}],actions:[{id:'wave',label:'Zwaaien'}],preview:{kind:'none'},programme:{kind:'none'}};
async function fixture(t){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());
 const owner=crypto.randomUUID(),regieId=crypto.randomUUID(),instanceId=crypto.randomUUID(),outputId=crypto.randomUUID(),engineId=crypto.randomUUID(),store=new BingoStore(DB),game=makeGame({brandId:'vlampie',title:'V5 · fictieve besloten proefshow',date:'2026-12-15T17:00:00Z'},owner,origin),now=Date.now();
 game.status='running';activateBlock(game,game.plan.blocks.findIndex(block=>block.type==='round'),0,now);
 // The fixed source is seeded only in this isolated SQLite fixture. No HTTP
 // endpoint accepts a deck, number, participant or winner supplied by V5.
 game.state.deck=[1,15,16,31,...Array.from({length:75},(_,i)=>i+1).filter(n=>![1,15,16,31].includes(n))];
 game.state.control={id:regieId,until:now+120000};await store.create(game);
 const config={version:1,enabled:true,environment:origin,ownerId:owner,gameId:game.id,profile:'duindorp-v22'},env={DB,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify(config)};
 const read=async()=>(await store.game(game.id)).data;
 const response=async(promise,status=200)=>{const r=await promise,data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 const request=(path,body,headers={})=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...headers},...(body?{body:JSON.stringify(body)}:{})});
 const action=(name,body={},status=200,overrides={})=>response(handleBingo(request('/api/bingo/games/'+game.id+'/'+name,{regieId,requestId:crypto.randomUUID(),...body},{'X-Vlampie-Bingo':'1'}),{...env,...overrides}),status);
 const view=(status=200,overrides={},id=game.id)=>response(handleVlampieV5(request('/api/vlampie-v5?game='+id+'&regieId='+regieId),{...env,...overrides}),status);
 const out=(body,status=200)=>response(handleOutput(request('/api/output',{clientId:regieId,instanceId,...body},{'X-Vlampie-Output':'1'}),env),status);
 const studio=(body,status=200,overrides={})=>response(handleStudio3D(request('/api/studio-3d?game='+game.id,body?{clientId:regieId,instanceId,generation:1,requestId:crypto.randomUUID(),...body}:undefined,{'X-Milo-Studio-3D':'1'}),{...env,...overrides}),status);
 let engineSequence=0,publishSequence=0;
 const engine=(token,body={},status=200)=>response(handleStudio3DEngine(request('/api/studio-3d/engine',{action:'poll',engineId,sequence:++engineSequence,...body},{Authorization:'Bearer '+token}),env),status);
 const claimProducer=()=>out({action:'producer-claim',expectedGeneration:0,gameId:game.id});
 const connect=async()=>{await claimProducer();await studio({action:'configure',enabled:true});const {token}=await studio({action:'pair',role:'engine'});await engine(token,{capabilities,build:'Duindorp-V22-protocol-fixture'});return token;};
 const loadOutput=async()=>JSON.parse((await DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(owner).first()).document);
 const publish=async current=>{const ball=officialBallBinding(current),voice=ball?{id:'official-'+ball.commitId,clip:'a'.repeat(64),text:bingoNumberText(ball.number,'vlampie'),officialBall:ball,preparedOnly:true,phase:'play'}:null;
  await out({action:'publish',gameId:game.id,generation:1,seq:++publishSequence,snapshot:{production:'vlampie',gameId:game.id,drawn:[...current.state.drawn],lastNumber:ball?.number??null,officialBall:ball},show:{},voice,routing:true});
  await out({action:'output-heartbeat',clientId:outputId,generation:1,seq:publishSequence,audioReady:true});
  return voice;
 };
 const startAudio=(voice,status=200)=>out({action:'output-audio-start',clientId:outputId,voiceId:voice.id,commitId:voice.officialBall.commitId},status);
 return {DB,store,game,config,env,owner,regieId,instanceId,outputId,request,response,read,action,view,out,studio,engine,connect,claimProducer,publish,startAudio,loadOutput};
}

test('V5 is default off and admits exactly one private Vlampie owner/show/environment; production is always refused',async t=>{
 const h=await fixture(t);assert.equal(vlampieV5Configuration({...h.env,VLAMPIE_V5_REHEARSAL:undefined}),null);
 for(const change of [{enabled:false},{profile:'milo-grand-v2'},{ownerId:'arbitrary-owner'},{environment:'https://other-staging.example'},{extra:true}])assert.equal(vlampieV5Configuration({...h.env,VLAMPIE_V5_REHEARSAL:JSON.stringify({...h.config,...change})}),null);
 await h.view(404,{VLAMPIE_V5_REHEARSAL:undefined});await h.view(404,{},crypto.randomUUID());await h.view(404,{AUTH_IDENTITY:{user:crypto.randomUUID(),admin:true}});await h.view(403,{AUTH_IDENTITY:{user:h.owner,admin:false}});
 const production={...h.env,APP_URL:'https://milo.dgwebservices.nl',VLAMPIE_V5_REHEARSAL:JSON.stringify({...h.config,environment:'https://milo.dgwebservices.nl'})};assert.equal(vlampieV5Configuration(production),null);assert.equal(vlampieV5Configuration({...h.env,MAIL_ENVIRONMENT:'production'}),null);
 const local={...h.env,APP_URL:'http://localhost:4173',NODE_ENV:'development',MILO_LOCAL_AUTH:'true',VLAMPIE_V5_REHEARSAL:JSON.stringify({...h.config,environment:'http://localhost:4173',ownerId:'local-regie'})};assert.equal(vlampieV5Configuration(local).ownerId,'local-regie');assert.equal(vlampieV5Configuration({...local,NODE_ENV:'production'}),null);
 const before=(await h.store.game(h.game.id)).document,view=await h.view();assert.equal(view.profile,'duindorp-v22');assert.equal(view.control.active,true);assert.equal(view.studio.programme.source,'2d');assert.equal((await h.store.game(h.game.id)).document,before);
 await h.store.mutate(h.game.id,{},game=>{game.brandId='milo';});await h.view(404);
});

test('official API reserve/commit sequence 1,15,16,31 gives four unique balls and four one-time audio permissions; reserve is never shared',async t=>{
 const h=await fixture(t),token=await h.connect(),commits=[],announcements=[];let previous=[];
 for(const number of [1,15,16,31]){
  const reserveRequest=crypto.randomUUID(),[a,b]=await Promise.all([h.action('reserve',{requestId:reserveRequest}),h.action('reserve',{requestId:reserveRequest})]);assert.equal(a.pending.token,b.pending.token);assert.equal(a.pending.number,number);
  const reserved=await h.view(),studio=await h.engine(token),player=playerGame(await h.read(),'fictional-family');
  for(const shared of [reserved.state,studio.snapshot,player.state]){assert.deepEqual(shared.drawn,previous);assert.equal(shared.lastNumber??shared.drawn.at(-1)??null,previous.at(-1)??null);assert(!JSON.stringify(shared).includes(a.pending.token));assert(!('deck'in shared));assert(!(shared.pending&&typeof shared.pending==='object'&&'number'in shared.pending));}
  assert.equal(reserved.state.pending,true);assert.equal(studio.snapshot.scene,'spin');assert.equal(reserved.state.officialBall?.number??null,previous.at(-1)??null);
  await h.action('reserve',{regieId:crypto.randomUUID()},409);
  const commitRequest=crypto.randomUUID(),[first,retry]=await Promise.all([h.action('commit',{requestId:commitRequest,token:a.pending.token}),h.action('commit',{requestId:commitRequest,token:a.pending.token})]);assert.deepEqual(first.game.state.drawn,[...previous,number]);assert.deepEqual(retry.game.state.drawn,[...previous,number]);commits.push(first.commit.token);
  const current=await h.read(),ball=officialBallBinding(current),claims=await Promise.all([h.action('audio-cue',{cueId:'official-ball',commitId:ball.commitId,expectedEpoch:ball.epoch}),h.action('audio-cue',{cueId:'official-ball',commitId:ball.commitId,expectedEpoch:ball.epoch})]);assert.equal(claims.filter(entry=>entry.claimed).length,1);assert.equal(claims[0].text,bingoNumberText(number,'vlampie'));
  const voice=await h.publish(current);assert.equal(officialVoiceMatches(voice,(await h.loadOutput()).snapshot),true);
  const audio=await Promise.all([h.startAudio(voice),h.startAudio(voice)]);assert.equal(audio.filter(entry=>entry.audioStart.allowed).length,1);announcements.push(voice.text);
  const applied=await h.engine(token);assert.deepEqual(applied.snapshot.drawn,[...previous,number]);assert.equal(applied.snapshot.lastNumber,number);assert.equal(applied.snapshot.commitId,ball.commitId);assert.equal(applied.snapshot.profile,'duindorp-v22');assert.equal(applied.snapshot.brandId,'vlampie');assert.equal(applied.snapshot.programme.source,'2d');previous=[...previous,number];
 }
 assert.equal(new Set(commits).size,4);assert.deepEqual(previous,[1,15,16,31]);assert.equal(announcements.length,4);assert.equal(['B','I','N','G','O'][Math.floor((previous.at(-1)-1)/15)],'N');
 const output=await h.loadOutput();assert.equal(Object.keys(output.officialAudioStarted).length,4);assert(!JSON.stringify(publicOutputState(output)).includes('officialAudioStarted'));
 const lastVoice=output.voice;assert.equal((await h.startAudio(lastVoice)).audioStart.allowed,false);const reloaded=await h.view();assert.deepEqual(reloaded.state.drawn,[1,15,16,31]);assert.equal(reloaded.state.lastNumber,31);assert.equal((await h.engine(token)).snapshot.replayEffects,false);
});

test('connection loss after reservation recovers the same private token; later commits, delayed requests and old round cannot draw again',async t=>{
 const h=await fixture(t);await h.connect();const requestId=crypto.randomUUID(),first=await h.action('reserve',{requestId});
 // Discard the first response as if the connection closed after the write.
 const retry=await h.action('reserve',{requestId});assert.equal(retry.pending.token,first.pending.token);assert.deepEqual((await h.view()).state.drawn,[]);
 const committed=await h.action('commit',{token:retry.pending.token}),before=(await h.store.game(h.game.id)).document;
 const duplicate=await h.action('commit',{token:retry.pending.token});assert.deepEqual(duplicate.game.state.drawn,[1]);assert.equal(duplicate.commit.token,committed.commit.token);assert.equal((await h.read()).events.filter(event=>event.type==='ball-committed').length,1);
 assert.equal((await h.view()).state.lastNumber,1);assert.equal((await h.read()).state.drawn.length,1);
 await h.store.mutate(h.game.id,{},game=>{const rounds=game.plan.blocks.map((block,index)=>block.type==='round'?index:-1).filter(index=>index>=0);activateBlock(game,rounds[1],0,Date.now());});
 await h.action('commit',{token:retry.pending.token},409);assert.deepEqual((await h.read()).state.drawn,[]);assert.notEqual((await h.store.game(h.game.id)).document,before);
});

test('V5 explicit operator takeover holds the same game and invalidates the old tab and machine grant; missing gate still refuses Vlampie takeover',async t=>{
 const h=await fixture(t),token=await h.connect();await h.store.mutate(h.game.id,{},game=>{game.state.drawHold={id:'private-call-hold'};game.state.pending={number:1,token:'private-reservation',epoch:game.state.epoch};});
 const prior=await h.read(),regieId=crypto.randomUUID(),body={regieId,confirm:true,expectedControlId:h.regieId,expectedControlUntil:prior.state.control.until,expectedEpoch:prior.state.epoch};
 await h.action('control-takeover',body,409,{VLAMPIE_V5_REHEARSAL:undefined});const transferred=await h.action('control-takeover',body);assert.equal(transferred.takenOver,true);assert.equal(transferred.game.state.paused,true);assert.deepEqual(transferred.game.state.drawHold,prior.state.drawHold);assert.deepEqual(transferred.game.state.pending,prior.state.pending);
 assert.equal((await h.view()).control.active,false);await h.action('heartbeat',{},409);await h.action('reserve',{},409);await h.engine(token,{},409);assert.deepEqual((await h.read()).state.drawn,[]);
});

test('V5 studio has native receipt/application separately while programme stays 2D; wrong owner/show/profile and revoked machine fail',async t=>{
 const h=await fixture(t),token=await h.connect(),queued=await h.studio({action:'command',type:'camera.prepare',payload:{camera:'machine'}}),packet=await h.engine(token),entry=packet.commands.find(value=>value.id===queued.result.commandId);assert(entry);
 await h.engine(token,{action:'ack',commandId:entry.id,status:'accepted',appliedVersion:packet.snapshot.version});let status=await h.studio();assert.equal(status.commands.find(value=>value.id===entry.id).status,'accepted');assert.equal(status.programme.source,'2d');
 await h.engine(token,{action:'ack',commandId:entry.id,status:'applied',appliedVersion:packet.snapshot.version});status=await h.studio();assert.equal(status.commands.find(value=>value.id===entry.id).status,'applied');assert.equal(status.preview.camera,'machine');assert.equal(status.programme.source,'2d');assert.equal(status.programme.outputStatus,'disconnected');
 await h.studio({action:'source-take',source:'3d',camera:'machine',transition:'cut',durationMs:0},409);
 await h.engine(token,{capabilities:{...capabilities,actors:[{id:'milo',label:'Milo'}]}},409);
 await h.studio(undefined,403,{VLAMPIE_V5_REHEARSAL:undefined});await h.studio(undefined,403,{AUTH_IDENTITY:{user:crypto.randomUUID(),admin:true}});
 await h.studio({action:'revoke',role:'engine'});await h.engine(token,{},401);
});

test('all official holds and lost control prevent drawing, and a prepared Vlampie voice cannot play a Milo number script',async t=>{
 const h=await fixture(t);await h.connect();
 for(const patch of [{paused:true},{window:{id:'bingo',status:'open',endsAt:Date.now()+30000,announcements:[],claims:[]}},{phase:'result',resultId:'result'},{phase:'minigame'},{drawHold:{id:'call'}}]){
  const baseline=(await h.read()).state;await h.store.mutate(h.game.id,{},game=>Object.assign(game.state,patch));await h.action('reserve',{},409);assert.deepEqual((await h.read()).state.drawn,[]);await h.store.mutate(h.game.id,{},game=>{game.state=baseline;});
 }
 const {pending}=await h.action('reserve'),{game}=await h.action('commit',{token:pending.token}),ball=officialBallBinding(game);await h.action('audio-cue',{cueId:'official-ball',commitId:ball.commitId,expectedEpoch:ball.epoch});const voice=await h.publish(game);
 assert.equal(officialVoiceMatches({...voice,text:bingoNumberText(ball.number,'milo')},(await h.loadOutput()).snapshot),false);await h.startAudio(voice,200);await h.store.mutate(h.game.id,{},game=>{game.state.control.until=Date.now()-1;});assert.equal((await h.view()).control.active,false);
});

test('a delayed official number cannot start speaking during a later claim window, result or minigame',async t=>{
 const h=await fixture(t);await h.connect();const {pending}=await h.action('reserve'),{game}=await h.action('commit',{token:pending.token}),ball=officialBallBinding(game);await h.action('audio-cue',{cueId:'official-ball',commitId:ball.commitId,expectedEpoch:ball.epoch});const voice=await h.publish(game);
 for(const patch of [{phase:'window',window:{id:'bingo',status:'open',endsAt:Date.now()+30000,announcements:[],claims:[]}},{phase:'result',resultId:'result'},{phase:'minigame'}]){const original=(await h.read()).state;await h.store.mutate(h.game.id,{},game=>Object.assign(game.state,patch));await h.startAudio(voice,409);await h.store.mutate(h.game.id,{},game=>{game.state=original;});}
 assert.equal((await h.startAudio(voice)).audioStart.allowed,true);
});

test('external provider, communication, commerce and public broadcast operations are denied for the rehearsal even through old routes',async t=>{
 const h=await fixture(t);
 for(const [path,body,headers] of [
  ['/api/openai/speech',{gameId:h.game.id,text:'Dit mag niet extern spreken.'},{}],
  ['/api/live-calls',{gameId:h.game.id,action:'prepare'},{}],
  ['/api/broadcast/'+h.game.id+'/control',{action:'prepare'},{'X-Vlampie-V5':'1'}],
  ['/api/broadcast/'+h.game.id+'/control',{action:'prepare'},{}],
  ['/api/mail/send',{gameId:h.game.id},{}],
  ['/api/bingo/games/'+h.game.id+'/orders',{},{}],
 ])await assert.rejects(assertVlampieV5ExternalRequest(h.request(path,body,headers),h.env),error=>error.status===403&&error.code==='vlampie_v5_external_disabled');
 await assert.doesNotReject(assertVlampieV5ExternalRequest(h.request('/api/openai/speech',{gameId:crypto.randomUUID(),text:'Andere bestaande show.'}),h.env));
 await assert.doesNotReject(assertVlampieV5ExternalRequest(h.request('/api/bingo/games/'+h.game.id+'/reserve',{}),h.env));
 const malformed=h.request('/api/openai/speech',{gameId:h.game.id},{'Content-Length':'400001'});await assert.rejects(assertVlampieV5ExternalRequest(malformed,h.env),error=>error.status===413);
 const noType=new Request(origin+'/api/live-calls',{method:'POST',headers:{Origin:origin},body:JSON.stringify({gameId:h.game.id,action:'prepare'})});await assert.rejects(assertVlampieV5ExternalRequest(noType,h.env),error=>error.status===403);
});

test('the real Node dispatcher verifies Auth and private SQL role before opening V5; forged browser roles cannot open it or reach a provider',async t=>{
 const h=await fixture(t),env={...h.env,SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',NODE_ENV:'production'},path='/api/vlampie-v5?game='+h.game.id;
 let currentUser={id:h.owner,email:'fictieve-regie@example.invalid',user_metadata:{role:'regie'},app_metadata:{role:'regie'}},providerRequests=0;
 const authClientFactory=()=>({auth:{getUser:async()=>({data:{user:currentUser},error:null})}}),providerFetch=async()=>{providerRequests++;throw Error('An external provider must never be reached.');};
 const invoke=(request,status)=>h.response(dispatchNodeRequest(request,{env,authClientFactory,providerFetch}),status);
 await invoke(h.request(path,undefined,{'X-Milo-Role':'regie','X-Milo-User':h.owner,'OAI-Authenticated-User-Id':h.owner}),403);
 await h.DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(h.owner,'regie').run();
 const before=(await h.store.game(h.game.id)).document,view=await invoke(h.request(path),200);assert.equal(view.profile,'duindorp-v22');assert.equal((await h.store.game(h.game.id)).document,before);
 await invoke(h.request('/api/openai/speech',{gameId:h.game.id,text:'Dit blijft lokaal.'}),403);assert.equal(providerRequests,0);
 currentUser=null;await invoke(h.request(path,undefined,{'X-Milo-Role':'regie','X-Milo-User':h.owner}),401);
});
