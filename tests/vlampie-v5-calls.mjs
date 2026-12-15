// Real handlers and SQL CAS, fictitious accounts and provider stubs only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {CallStore} from '../server/calls.js';
import {handleBingo} from '../server/bingo.js';
import {showAudioScripts} from '../server/show-audio-manifest.js';
import {LIVE_CALL_LINES} from '../public/live-call-script.js';
import {handleLiveCalls} from '../server/live-calls.js';
import {productionDefaults} from '../server/production-model.js';
import {reserveBall} from '../server/bingo-model.js';
import {makeV5Fixture,makeV5BroadcastFixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {writePrivateSetting} from '../server/secrets.js';
import {assertVlampieV5ExternalRequest} from '../server/vlampie-v5.js';

const origin='https://milo-staging.dgwebservices.nl';
async function fixture(t,{privateBroadcast=false}={}){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const files=new Map();let revision=0;
 const accounts=['regie','player','player'].map((role,index)=>({id:crypto.randomUUID(),role,email:'v5-call-'+index+'@example.invalid'})),gameId=crypto.randomUUID(),marker=crypto.randomUUID(),{game,families}=(privateBroadcast?makeV5BroadcastFixture:makeV5Fixture)({gameId,marker,accounts,...(privateBroadcast?{mode:'private-broadcast'}:{})});
 const ids={host:crypto.randomUUID(),player:crypto.randomUUID(),output:crypto.randomUUID()},owner=accounts[0].id,account=accounts[1].id,profile=families[0].family.profiles[0],entryId=crypto.randomUUID(),now=Date.now();
 game.status='running';game.production=productionDefaults();game.production.calls.enabled=true;game.state.phase='running';game.state.blockIndex=game.plan.blocks.findIndex(block=>block.type==='round');game.state.roundIndex=0;game.state.goalIndex=0;game.state.drawn=[1,15,16,31];game.state.control={id:ids.host,until:now+900000};
 game.participation=[{id:entryId,accountId:account,profileId:profile.id,name:profile.name,child:true,parentConsent:true,callConsentEnabled:true,callConsentAt:now,callPresenceAt:now,technicalReadyAt:now,callStatus:'accepted',micChecked:true,headphones:true,connectionChecked:true}];
 const env={DB,APP_URL:origin,VLAMPIE_SETTINGS_KEY:'01'.repeat(32),VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId,profile:'duindorp-v22'}),SETTINGS:{get:async key=>{const value=files.get(key);return value?{etag:value.etag,json:async()=>JSON.parse(value.data)}:null;},put:async(key,data,options)=>{const prior=files.get(key);if(options?.onlyIf?.etagMatches&&options.onlyIf.etagMatches!==prior?.etag||options?.onlyIf?.etagDoesNotMatch==='*'&&prior)return null;const value={etag:'e'+(++revision),data};files.set(key,value);return {etag:value.etag};}}};
 if(privateBroadcast){delete env.VLAMPIE_V5_REHEARSAL;env.VLAMPIE_V5_BROADCAST_REHEARSAL=JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId,profile:'duindorp-v22',marker,expiresAt:Date.now()+3600000});env.PROGRAM_BROADCAST_CONFIGURATION={version:1,enabled:true,url:'wss://isolated-self-hosted.example.invalid',apiKey:'PRIVATE_CALL_TEST_KEY',apiSecret:'PRIVATE_CALL_TEST_SECRET_NOT_REAL_123456789'};}
 const bingo=new BingoStore(DB),calls=new CallStore(DB);await bingo.create(game);for(const family of families)await bingo.editFamily(family.accountId,family.family.email,current=>Object.assign(current,family.family));
 await DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES (?,0,?)').bind(owner,JSON.stringify({generation:1,producer:{id:ids.host,instanceId:crypto.randomUUID(),generation:1,gameId,until:now+900000},output:{id:ids.output,generation:1,seq:1,audioReady:true,until:now+900000},routing:true,snapshot:{gameId}})).run();
 await writePrivateSetting(env,'livekit-cloud',{url:'wss://isolated-v5.livekit.cloud',apiKey:'API_TEST_ONLY',apiSecret:'TEST_ONLY_SECRET_NOT_REAL_123456789',connectionTest:{tested:true,testedAt:now}},null);
 const upstream=[];let provider=async(url,options)=>{upstream.push({url,options});assert(url.includes('/twirp/'),'Only stubbed LiveKit room operations allowed');return Response.json(url.endsWith('/ListRooms')?{rooms:[]}:{});};
 const request=(role,body,path='/api/live-calls',extra={})=>new Request(origin+path+(body?'':'?'+new URLSearchParams({role,clientId:ids[role],gameId})),{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Call':'1','X-Vlampie-Bingo':'1'},...(body?{body:JSON.stringify({role,clientId:ids[role],gameId,requestId:crypto.randomUUID(),...body,...extra})}:{})});
 const invoke=async(role,body,{status=200,path='/api/live-calls',environment=env,extra={}}={})=>{const response=await handleLiveCalls(request(role,body,path,extra),{...environment,AUTH_IDENTITY:{user:role==='player'?account:owner,admin:role!=='player'}},(...args)=>provider(...args));const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;};
 const current=async()=>(await calls.get(owner))?.data,step=async(role,action,body={},options)=>invoke(role,{action,callId:(await current())?.id,...body},options),prepareBody={action:'prepare',entryId,mode:'prepared',characterId:'vlampie',context:{callName:'Proefkind',reason:'Een voorbereid gesprek',note:'Privé voor regie'}};
 const prepare=body=>invoke('host',{...prepareBody,...body});
 const backstage=async()=>{await prepare();await step('host','ring');const call=await current();await step('player','answer',{checkpointId:call.checkpoint.id,heardLastNumber:31,cardsUpdated:true,youtubeMuted:true});await step('host','heartbeat',{target:'backstage',connected:true,micReady:true});await step('player','heartbeat',{target:'backstage',connected:true,micReady:true});await step('host','backstage-ready',{soundChecked:true,explanationGiven:true});await step('host','stage');};
 const live=async()=>{await backstage();await step('player','agree-live',{agreed:true});await step('host','go-live',{contextConfirmed:true});};
 return {DB,env,bingo,calls,game,ids,owner,account,entryId,upstream,request,invoke,current,step,prepare,prepareBody,backstage,live,setProvider:fn=>provider=fn};
}
const jwt=token=>JSON.parse(Buffer.from(token.split('.')[1],'base64url'));

test('scoped Vlampie manual prepared calls are durable, idempotent and never need OpenAI; staging guard still blocks real writes',async t=>{
 const h=await fixture(t),requestId=crypto.randomUUID();const first=await h.prepare({requestId});assert.equal(first.call.callProfile,'vlampie-v5-prepared-v1');assert.equal(first.call.mode,'prepared');assert.equal(first.call.characterId,'vlampie');assert.equal(first.call.checkpoint.lastNumber,31);assert.equal(first.call.context.callName,'Proefkind');
 const again=await h.prepare({requestId});assert.equal(again.call.id,first.call.id);assert.equal((await h.current()).id,first.call.id);assert.equal((await h.bingo.game(h.game.id)).data.callHistory.length,1);assert.equal(h.upstream.length,0);
 await h.invoke('host',{...h.prepareBody,requestId,context:{callName:'Ander kind',reason:'Andere controlekaart'}},{status:409});
 const held=(await h.bingo.game(h.game.id)).data;assert.throws(()=>reserveBall(held),{code:'call_draw_hold'});
 await assert.rejects(assertVlampieV5ExternalRequest(h.request('host',h.prepareBody),h.env),{code:'vlampie_v5_external_disabled'});
 const before=(await h.calls.get(h.owner)).document;await h.invoke('host',null,{status:404,environment:{...h.env,VLAMPIE_V5_REHEARSAL:''}});assert.equal((await h.calls.get(h.owner)).document,before);
});

test('Vlampie prepared call uses isolated rooms, explicit family live agreement and no AI/whisper route',async t=>{
 const h=await fixture(t);await h.backstage();await h.step('host','go-live',{contextConfirmed:true},{status:409});
 const host=await h.step('host',undefined,{target:'backstage'},{path:'/api/live-calls/token'}),player=await h.step('player',undefined,{target:'backstage'},{path:'/api/live-calls/token'});assert.equal(host.room,player.room);assert.deepEqual(host.allowedRemoteIdentities,[player.identity]);await h.step('output',undefined,{target:'backstage'},{path:'/api/live-calls/token',status:403});
 await h.step('player','agree-live',{agreed:true});await h.step('host','go-live',{contextConfirmed:true});const liveHost=await h.step('host',undefined,{target:'live'},{path:'/api/live-calls/token'}),livePlayer=await h.step('player',undefined,{target:'live'},{path:'/api/live-calls/token'}),output=await h.step('output',undefined,{target:'live'},{path:'/api/live-calls/token'});assert.notEqual(liveHost.room,host.room);assert.equal(jwt(liveHost.token).video.canPublish,false);assert.deepEqual(livePlayer.allowedRemoteIdentities,[output.identity]);assert.deepEqual(output.allowedRemoteIdentities,[livePlayer.identity]);
 await h.step('output',undefined,{sdp:'v=0\r\n'},{path:'/api/live-calls/realtime',status:403});await h.step('host',undefined,{text:'privé'},{path:'/api/live-calls/whisper',status:403});assert(h.upstream.every(item=>!item.url.includes('openai.com')));
});

test('prepared choice/effect is claimed once; finish retains hold until real return proof and deliberate resume',async t=>{
 const h=await fixture(t);await h.live();await h.step('output','magic-ready');await h.step('player','magic-choice',{choice:'stars'});const magic=(await h.current()).magic,one=await h.step('output','magic-claim',{magicId:magic.id,effectId:magic.effectId}),two=await h.step('output','magic-claim',{magicId:magic.id,effectId:magic.effectId});assert.equal(one.effectGranted,true);assert.equal(two.effectGranted,false);await h.step('output','magic-played',{magicId:magic.id,effectId:magic.effectId});
 await h.step('host','thank');await h.step('output','finish');assert((await h.current()).resourcesClosed);assert((await h.bingo.game(h.game.id)).data.state.drawHold);await h.step('host','resume-draw',{}, {status:409});await h.step('host','confirm-return',{confirmed:true},{status:409});await h.step('player','player-returned',{confirmed:true},{status:409});
 await h.step('host','confirm-return',{confirmed:true,manual:true,note:'Fictieve ouder bevestigt normale uitzending en hoorbaar geluid.'});await h.step('host','resume-draw');const game=(await h.bingo.game(h.game.id)).data;assert.equal((await h.current()).phase,'completed');assert.equal(game.state.drawHold,null);assert.deepEqual(game.state.drawn,[1,15,16,31]);assert.equal(game.state.pending,null);
});

test('V5 adapter rejects stale presence, AI mode, wrong presenter, expired operator lease and withdrawal before live',async t=>{
 const h=await fixture(t);await h.invoke('host',{...h.prepareBody,mode:'ai'},{status:400});await h.invoke('host',{...h.prepareBody,characterId:'milo'},{status:400});await h.bingo.mutate(h.game.id,{},game=>{game.participation[0].callPresenceAt=Date.now()-45001;});await h.invoke('host',h.prepareBody,{status:409});await h.bingo.mutate(h.game.id,{},game=>{game.participation[0].callPresenceAt=Date.now();game.state.control.until=1;});await h.invoke('host',h.prepareBody,{status:409});await h.bingo.mutate(h.game.id,{},game=>{game.state.control.until=Date.now()+900000;});await h.backstage();await h.step('player','withdraw-consent');assert.equal((await h.current()).phase,'returning');assert((await h.bingo.game(h.game.id)).data.state.drawHold);await h.step('host','go-live',{contextConfirmed:true},{status:409});assert(h.upstream.every(item=>!item.url.includes('openai.com')));
});

test('second host tab cannot act and failed room cleanup never releases a Vlampie call hold',async t=>{
 const h=await fixture(t);await h.live();await h.invoke('host',{action:'finish',callId:(await h.current()).id},{status:409,extra:{clientId:crypto.randomUUID()}});
 await h.step('output',undefined,{target:'live'},{path:'/api/live-calls/token'});
 h.setProvider(async(url)=>{assert(url.includes('/twirp/'));return Response.json({code:'unavailable'},{status:503});});await h.step('host','finish');assert.equal((await h.current()).resourcesClosed,false);assert((await h.bingo.game(h.game.id)).data.state.drawHold);
 await h.step('host','confirm-return',{confirmed:true,manual:true,note:'Deze fictieve bevestiging is geen provider-sluitingsbewijs.'},{status:409});await h.step('host','resume-draw',{}, {status:409});assert((await h.bingo.game(h.game.id)).data.state.drawHold);
});


test('scoped production consent, technical check, presence and withdrawal feed the same prepared call; fixed audio includes Vlampie only',async t=>{
 const h=await fixture(t),technicalContext=crypto.randomUUID();await h.bingo.mutate(h.game.id,{},game=>{const entry=game.participation[0];entry.callConsentEnabled=false;entry.callConsentAt=null;entry.parentConsent=false;entry.callPresenceAt=null;entry.technicalReadyAt=null;});
 const participation=async body=>{const request=h.request('player',body,'/api/bingo/games/'+h.game.id+'/participation'),response=await handleBingo(request,{...h.env,AUTH_IDENTITY:{user:h.account,email:'fictief@example.invalid',admin:false}}),data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;};
 const profileId=h.game.participation[0].profileId;await participation({kind:'call',profileId,enabled:true,consent:true,parentConsent:true,micChecked:true,headphones:true,connectionChecked:true,technicalContext});await participation({kind:'presence',profileId,visible:true,technicalContext});
 let game=(await h.bingo.game(h.game.id)).data,entry=game.participation[0];assert.equal(entry.callConsentEnabled,true);assert.equal(entry.technicalContext,technicalContext);assert.equal(entry.callPresenceContext,technicalContext);assert.equal(entry.technicalGameId,game.id);await h.prepare();await h.step('host','ring');await participation({kind:'call',profileId,enabled:false});assert.equal((await h.current()).phase,'returning');assert((await h.bingo.game(h.game.id)).data.state.drawHold);assert.equal((await h.bingo.game(h.game.id)).data.participation[0].callConsentEnabled,false);
 game=(await h.bingo.game(h.game.id)).data;const scripts=showAudioScripts(game).filter(script=>script.kind==='live-call');assert.equal(scripts.length,Object.keys(LIVE_CALL_LINES).length);assert(scripts.every(script=>script.characterId==='vlampie'));const ordinary=structuredClone(game);delete ordinary.vlampieV5;assert.equal(showAudioScripts(ordinary).filter(script=>script.kind==='live-call').length,0);assert(h.upstream.every(item=>!item.url.includes('openai.com')));
});


test('the separate private broadcast fixture uses only the existing self-hosted server for private/live/return, never paid AI or unrelated families',async t=>{
 const h=await fixture(t,{privateBroadcast:true});await assert.doesNotReject(assertVlampieV5ExternalRequest(h.request('host',h.prepareBody),h.env));await h.backstage();
 const backstage=await h.step('host',undefined,{target:'backstage'},{path:'/api/live-calls/token'});await h.step('player','agree-live',{agreed:true});await h.step('host','go-live',{contextConfirmed:true});const live=await h.step('output',undefined,{target:'live'},{path:'/api/live-calls/token'});assert.equal(backstage.url,'wss://isolated-self-hosted.example.invalid');assert.equal(live.url,backstage.url);assert.notEqual(live.room,backstage.room);assert(h.upstream.length>0);assert(h.upstream.every(item=>item.url.startsWith('https://isolated-self-hosted.example.invalid/twirp/')));
 await h.step('host','thank');await h.step('output','finish');assert((await h.current()).resourcesClosed);assert((await h.bingo.game(h.game.id)).data.state.drawHold);await h.step('host','confirm-return',{confirmed:true,manual:true,note:'Fictieve operator controleert de teruggekeerde programma-ontvangst met beeld en geluid.'});await h.step('host','resume-draw');assert.equal((await h.current()).phase,'completed');assert.equal((await h.bingo.game(h.game.id)).data.state.drawHold,null);
 await h.bingo.mutate(h.game.id,{},game=>{const foreign=crypto.randomUUID();game.participation[0].accountId=foreign;game.participation[0].callPresenceAt=Date.now();for(const book of game.books)if(book.accountId===h.account)book.accountId=foreign;});await h.invoke('host',h.prepareBody,{status:403});assert(h.upstream.every(item=>!item.url.includes('openai.com')));
});
test('only the protected own-programme V5 call accepts fresh decoded programme return proof, never a timer or an unclosed call',async t=>{
 const h=await fixture(t,{privateBroadcast:true});await h.bingo.mutate(h.game.id,{},game=>{game.programBroadcast={version:1,enabled:true,status:'live'};});
 const configuration=(await h.invoke('host',null)).privateConfiguration;assert.equal(configuration.scope,'private-broadcast-rehearsal');assert.equal(configuration.configured,true);assert.equal(configuration.connectionTest.tested,true);assert(!JSON.stringify(configuration).includes('PRIVATE_CALL_TEST'));assert.equal((await h.invoke('player',null)).privateConfiguration,undefined);
 await h.prepare();let c=await h.current();assert.equal(c.privateProgramme,true);await h.step('host','ring');await h.step('player','answer',{checkpointId:c.checkpoint.id,heardLastNumber:31,cardsUpdated:true,youtubeMuted:true},{status:409});await h.step('player','answer',{checkpointId:c.checkpoint.id,heardLastNumber:31,cardsUpdated:true,programmeSilenced:true});
 await h.step('host','finish');c=await h.current();assert(c.resourcesClosed);assert((await h.bingo.game(h.game.id)).data.state.drawHold);
 const now=Date.now(),proof={source:'private-livekit-programme-and-parent-confirmation',normalShowConfirmed:true,ready:true,audible:true,framePresent:true,roomConnected:true,audioPlaying:true,muted:false,volume:80,decodedFrames:50,lastDecodedFrameAt:now,observedAt:now,simulated:false},body={checkpointId:c.checkpoint.id,confirmed:true,playbackInfo:proof};
 for(const change of [{decodedFrames:0},{lastDecodedFrameAt:c.endedAt-1},{audioPlaying:false},{roomConnected:false},{observedAt:now-6000},{muted:true},{source:'timer'},{simulated:true}])await h.step('player','player-returned',{...body,playbackInfo:{...proof,...change}},{status:409});
 await h.step('player','player-returned',body);assert.equal((await h.current()).returnState.method,'private-livekit-playback-and-parent');await h.step('host','confirm-return',{confirmed:true});assert((await h.bingo.game(h.game.id)).data.state.drawHold);await h.step('host','resume-draw');assert.equal((await h.current()).phase,'completed');assert.equal((await h.bingo.game(h.game.id)).data.state.drawHold,null);
 const old=await fixture(t);await old.prepare({privateProgramme:true});assert.equal((await old.current()).privateProgramme,undefined);
});
