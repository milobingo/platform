// Offline signal and role tests. No browser, real guest, provider or socket.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {LiveCallRuntime} from '../frontend/live-call-runtime.js';
import {LiveCallConnection} from '../frontend/live-call-api.js';
import {LiveCallOutput} from '../frontend/live-call-output.js';
import {LiveKitMedia} from '../frontend/livekit-media.js';
import {LiveCallAudio} from '../frontend/live-call-audio.js';
import {KlankModel} from '../frontend/klank.mjs';
import {windowsCallChecks} from '../server/windows-gesprek.js';
import {Context,Stream,Track,call,reaches} from './live-call-audio-fixtures.mjs';

const gameId='ace01e63-d392-42bc-9d51-673b85123c48',callId='bd48f2b4-9aa4-461c-b4c7-f1c5dbb20cab';
const now=1991000000000,rest=[0,0,0,0,0,0];
function tone(samples,rate){
 for(let i=0;i<samples.length;i++)samples[i]=.26*Math.sin(2*Math.PI*524*i/rate);
 return samples;
}
class Lab extends Context {
 constructor(rate){super();this.sampleRate=rate;}
 createAnalyser(){
  const node=super.createAnalyser();
  node.getFloatTimeDomainData=samples=>{
   assert.equal(samples.length,node.fftSize);
   const source=this.nodes.find(n=>n.edges.has(node));
   if(source?.speech)tone(samples,this.sampleRate);
   else samples.fill(0);
  };
  return node;
 }
 createMediaStreamSource(stream){
  const source=super.createMediaStreamSource(stream);
  source.disconnect=dest=>dest?source.edges.delete(dest):source.edges.clear();
  return source;
 }
 createBufferSource(){
  const src=this.createMediaStreamSource(new Stream());
  src.start=()=>{};src.stop=()=>{};src.speech=true;return src;
 }
 async decodeAudioData(){return {duration:2};}
}
async function setup(rate=48000){
 let at=now;
 const context=new Lab(rate),engine={isOutput:true,demo:false,remoteStage:{gameId},bridge:{active:true,audioReady:true,context,routing:true}};
 const c={...call(callId,'Fictief'),gameId,mode:'ai',brandId:'vlampie',characterId:'vlampie',characterName:'Vlampie',
  callProfile:'vlampie-v51-presenter-v1',simulated:false,holdConfirmed:true,drawHeld:true,version:4,
  liveAt:now-1200,liveUntil:now+40000,profileId:'fake',liveAgreement:{agreedAt:now-1300,profileId:'fake'},
  checks:{soundChecked:true,explanationGiven:true}};
 const api=new LiveCallConnection({role:'output',getGameId:()=>engine.remoteStage.gameId,now:()=>at,
  request:()=>{throw Error('Network calls forbidden');}});
 api.accept({call:c,serverTime:at});
 const media=new LiveKitMedia({role:'output',api,heartbeatMs:0,Stream});
 media.session={target:'live',callId,identity:c.outputIdentity};media.emit({connected:true,audioReady:true});
 const out=new LiveCallOutput({engine,media,api,Stream,now:()=>at});
 const audio=new LiveCallAudio({context,Stream});await audio.unlock();audio.setSession(c);
 const guest=new Track('guest'),presenter=new Track('presenter');
 audio.attachGuest(guest,{identity:c.guestIdentity});audio.attachPresenter(presenter);
 audio.presenterSource.speech=true;
 const original=audio.presenterStream.getAudioTracks()[0];
 media.presenter={original,clone:original.clone(),publication:{}};
 Object.assign(out,{audio,sessionReady:true,status:'live',call:c,sessionCall:{...c}});
 const runtime={engine,onAir:true,output:out},frames=[];
 const bind=(opts={})=>LiveCallRuntime.prototype.bindWindowsPresenter.call(runtime,{
  gameId,callId,onFrame:f=>{frames.push(f);},...opts});
 return {engine,c,out,audio,api,media,frames,bind,advance:ms=>{at+=ms;}};
}

test('Windows klank model and per-frame output match the approved local model at three source rates',async()=>{
 const sha=createHash('sha256').update(readFileSync(new URL('../frontend/klank.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n')).digest('hex');
 assert.equal(sha,'302f143eddceba093e4a47bb8652caa4641d03bbfa1d1c983a2a7e31f47f634c');
 for(const rate of [24000,44100,48000]){
  const h=await setup(rate),model=new KlankModel(rate);
  const detach=h.bind(),frame=h.frames[0];
  assert.deepEqual(frame,{gameId,callId,seq:1,at:now,weights:model.frame(tone(new Float32Array(model.n),rate))});
  assert.notDeepEqual(frame.weights,rest);detach();
 }
});

test('only the separate presenter feeds the analyser, preserving the original programme and return',async()=>{
 const {audio,out,frames,bind}=await setup();
 const before=[...audio.presenterSource.edges];
 assert.equal(out.windowsMouth,undefined);
 const close=bind(),m=out.windowsMouth;
 assert.throws(()=>bind());
 assert(reaches(audio.presenterSource,m.analyser));assert(!reaches(audio.guestSource,m.analyser));
 assert(!reaches(m.analyser,audio.context.destination));assert(!reaches(m.analyser,audio.programDestination));
 audio.guestSource.speech=true;audio.presenterSource.speech=false;
 for(let i=0;i<4;i++)m.sample();
 assert.deepEqual(frames.at(-1).weights,rest);
 close();close();m.sample();
 assert.deepEqual([...audio.presenterSource.edges],before);
 assert.equal(frames.at(-1),null);assert.equal(frames.filter(x=>x===null).length,1);
});

test('first name is opt-in, exact and confined to the approved caller',async()=>{
 const {frames,bind,c,out}=await setup();
 for(const bad of ['Fictief 9','NietVrijgegeven','<Fictief>','Fictief Achternaam',''])assert.throws(()=>bind({approvedFirstName:bad}));
 c.context.callName='Óscar-Jan';
 const close=bind({approvedFirstName:'Óscar-Jan'});
 assert.equal(frames[0].firstName,'Óscar-Jan');
 c.context.callName='Nieuw';out.windowsMouth.sample();
 assert(!Object.hasOwn(frames.at(-1),'firstName'));close();
});

test('wrong scope, missing live agreement, changed profile, standby, or unconfirmed output never bind',async()=>{
 for(const alter of [
  h=>h.engine.isOutput=false,h=>h.engine.demo=true,h=>h.c.simulated=true,h=>h.c.brandId='milo',
  h=>h.c.characterId='other',h=>h.c.callProfile=null,h=>h.c.phase='backstage',h=>h.c.switchingLive=true,
  h=>h.c.holdConfirmed=false,h=>h.c.drawHeld=false,h=>h.c.checks.soundChecked=false,
  h=>h.c.liveAgreement=null,h=>h.c.liveAgreement.agreedAt=now,h=>h.c.liveAgreement.profileId='other',
  h=>h.c.mediaRevokedAt=now,h=>h.c.liveUntil=now,h=>h.media.session.target='backstage',
  h=>h.media.session.identity='guest-'+callId,h=>h.media.role='host',h=>h.media.presenter.publication=null,
  h=>h.media.presenter.original=h.audio.guestTrack,h=>h.media.presenter.clone.stop(),h=>h.audio.context.state='suspended'
 ]){
  const h=await setup();alter(h);assert.throws(()=>h.bind());assert.equal(h.frames.length,0);
 }
});

test('revoke, change of show, reconnect and loss of output clear once and never replay',async()=>{
 for(const alter of [
  h=>h.c.phase='returning',h=>h.c.liveAgreement=null,h=>h.c.mediaRevokedAt=now,
  h=>h.engine.remoteStage.gameId=callId,h=>h.engine.remoteStage.cancelledAt=now,
  h=>h.media.emit({connected:true,audioReady:false}),h=>h.media.presenter={...h.media.presenter},
  h=>h.c.media.player.audioReady=false,h=>h.out.epoch++,h=>h.audio.context.state='suspended'
 ]){
  const h=await setup();h.bind({approvedFirstName:'Fictief'});const mouth=h.out.windowsMouth;
  alter(h);mouth.sample();mouth.sample();
  assert.equal(h.frames.length,2);assert.equal(h.frames.at(-1),null);
 }
});

test('failed or delayed polls and older versions never extend permission',async()=>{
 const h=await setup();h.bind();h.advance(3100);
 h.api.accept({serverTime:now+3100});
 h.api.accept({call:{...h.c,version:1},serverTime:now+3100});
 h.out.windowsMouth.sample();assert.equal(h.frames.at(-1),null);
 h.api.accept({call:h.c,serverTime:now+3100});
 const stop=h.bind();h.advance(1500);h.api.accept({call:h.c,serverTime:now+4600});
 h.advance(2000);h.out.windowsMouth.sample();assert(h.frames.at(-1));stop();
});

test('prepared voice animates while chime, guest, muted speaker and second presenter do not',async()=>{
 const {out,audio,c,frames,bind}=await setup();
 c.mode='prepared';c.callProfile='vlampie-v5-prepared-v1';out.sessionCall={...c};audio.setSession(c);out.playing=true;
 const end=bind(),m=out.windowsMouth;
 {
  const playing=audio.playPrepared(new ArrayBuffer(16));await Promise.resolve();
  m.sample();assert.notDeepEqual(frames.at(-1).weights,rest);
  out.activeSpeakerId='other';m.sample();assert.deepEqual(frames.at(-1).weights,rest);
  out.activeSpeakerId='vlampie';c.aiMuted=true;m.sample();assert.deepEqual(frames.at(-1).weights,rest);
  c.aiMuted=false;audio.preparedSource.onended();await playing;
 }
 const chime=audio.playPreparedBuffer({duration:2});
 m.sample();assert.deepEqual(frames.at(-1).weights,rest);
 audio.preparedSource.onended();await chime;end();
});

test('optional callback errors cannot stop the underlying live session',async()=>{
 const {bind,out,audio}=await setup();
 bind({onFrame:()=>{throw Error('Offline');}});
 assert(!out.windowsMouth);assert.equal(out.status,'live');assert(audio.enabled);
 assert(reaches(audio.presenterSource,audio.presenterDestination));
 assert(reaches(audio.presenterSource,audio.programDestination));
});

test('a revoked call clears synchronously on official output sync',async()=>{
 const h=await setup();
 h.bind({approvedFirstName:'Fictief'});
 const revoked={...h.c,liveAgreement:null,version:5};
 h.api.accept({call:revoked,serverTime:now});
 const syncing=h.out.sync(revoked);
 assert.equal(h.frames.at(-1),null);assert(!h.out.windowsMouth);
 await syncing;
});

test('silence when a source identity aliases the guest and no fallback to guest level',async()=>{
 const h=await setup();
 h.audio.presenterTrack=h.audio.guestTrack;
 h.audio.guestSource.speech=true;h.c.voiceLevel=1;
 const close=h.bind();
 assert.deepEqual(h.frames[0].weights,rest);close();
});
const staging='https://milo-staging.dgwebservices.nl';
const production='https://milo.dgwebservices.nl';
function ordinaryContext(){
 const c={id:callId,gameId,brandId:'vlampie',characterId:'vlampie',source:'manual',resumeTarget:'draw',
  speechEngine:'gpt-live',transport:'livekit',mode:'ai',playerClientId:'player',outputId:'output',hostId:'producer',
  checkpoint:{epoch:13},drawHeld:true,holdConfirmed:true,createdAt:now-12000,heardCheckpointAt:now-4500,liveAt:now-1200,
  checks:{soundChecked:true,explanationGiven:true},activeContext:{callName:'Fictief'},issuedRooms:['backstage','live'],
  phase:'live',liveUntil:now+60000,entryId:'entry',profileId:'fake',accountId:'family'};
 const entry={id:'entry',callId,profileId:'fake',accountId:'family',micChecked:true,headphones:true,connectionChecked:true,
  child:true,parentConsent:true,callConsentChoice:'yes',callStatus:'accepted',callConsentAt:now-15000,
  greeting:true,greetingApproved:true,greetingConsentAt:now-20000,name:'Fictief'};
 const game={id:gameId,brandId:'vlampie',status:'running',production:{calls:{enabled:true}},state:{drawHold:{callId},epoch:13}};
 const output={snapshot:{gameId},producer:{id:c.hostId,until:now+1000},output:{id:'output',until:now+1000,audioReady:true},routing:true};
 return {env:{APP_URL:staging},origin:staging,role:'output',clientId:'output',game,call:c,entry,validBook:true,output,now};
}
test('ordinary poll requires matching approved site, actual draw hold, approved output, book and active family consent',()=>{
 const full={windowsCallChecked:true,windowsNameChecked:true};
 assert.deepEqual(windowsCallChecks(ordinaryContext()),full);
 const prod=ordinaryContext();prod.origin=production;prod.env={APP_URL:production,MAIL_ENVIRONMENT:'production'};
 assert.deepEqual(windowsCallChecks(prod),full);
 for(const change of [h=>delete h.env.MAIL_ENVIRONMENT,h=>h.env.MAIL_ENVIRONMENT='staging',h=>h.env.APP_URL=staging,
  h=>h.origin=staging,h=>{h.origin='https://other.invalid';h.env.APP_URL=h.origin;},h=>h.entry.callConsentChoice='no',
  h=>h.call.callProfile='vlampie-v51-presenter-v1']){
  const h=ordinaryContext();h.origin=production;h.env={APP_URL:production,MAIL_ENVIRONMENT:'production'};
  change(h);assert.deepEqual(windowsCallChecks(h),{},String(change));
 }
 for(const change of [
  h=>h.origin='https://milo.dgwebservices.nl',h=>h.env.MAIL_ENVIRONMENT='production',h=>h.env.APP_URL='http://localhost',
  h=>h.role='player',h=>h.role='host',h=>h.game.status='finished',h=>h.game.state.drawHold=null,
  h=>h.game.state.epoch++,h=>h.clientId='another',h=>h.output.snapshot.gameId='another',h=>h.output.output.until=now-1,
  h=>h.output.producer.id='other',h=>h.call.characterId='other',h=>h.call.callProfile='vlampie-v51-presenter-v1',
  h=>h.call.phase='returning',h=>h.call.mediaRevokedAt=now,h=>h.call.issuedRooms=[],h=>h.call.switchingLive=true,
  h=>h.call.liveUntil=now,h=>h.call.checks.soundChecked=false,h=>h.call.checks.explanationGiven=false,
  h=>h.call.playerClientId=null,h=>h.call.drawHeld=false,h=>h.entry.callId='different',
  h=>h.entry.callConsentAt=null,h=>h.entry.callConsentChoice='no',h=>h.entry.callStatus='declined',
  h=>h.entry.parentConsent=false,h=>h.entry.accountId='other',h=>h.entry.headphones=false,h=>h.validBook=false
 ]){
  const h=ordinaryContext();change(h);assert.deepEqual(windowsCallChecks(h),{},String(change));
 }
 for(const change of [h=>h.entry.name='Anders',h=>h.entry.greeting=false,h=>h.entry.greetingApproved=false,h=>h.entry.greetingConsentAt=null]){
  const h=ordinaryContext();change(h);assert.deepEqual(windowsCallChecks(h),{windowsCallChecked:true});
 }
});
async function regular(){
 const h=await setup();
 const {c,api,media,out,audio}=h;
 const {entryId,source,resumeTarget,speechEngine,heardCheckpointAt}=ordinaryContext().call;
 Object.assign(c,{entryId,source,resumeTarget,speechEngine,heardCheckpointAt,participantIdentity:c.guestIdentity});
 delete c.callProfile;delete c.liveAgreement;
 out.sessionCall={...c};
 media.session.allowed=new Set([c.guestIdentity]);media.emit({target:'live'});
 media.remoteTracks.set('guest',{target:'live',kind:'participant',track:audio.guestTrack,identity:c.guestIdentity,playbackReady:true,forwarded:true});
 out.peer={connectionState:'connected',getReceivers:()=>[{track:audio.presenterTrack}]};
 out.channel={readyState:'open'};out.realtimeId='in-memory';
 api.getClientId=()=> 'output';
 api.requester=async()=>({call:c,serverTime:api.clock(),...windowsCallChecks(ordinaryContext())});
 await api.poll();return h;
}
test('ordinary production speech uses the same checked sources and rejects unknown sites',async()=>{
 try{
  for(const origin of [staging,production]){
   globalThis.location={origin};const h=await regular(),end=h.bind();
   assert.notDeepEqual(h.frames.at(-1).weights,rest);end();
  }
  globalThis.location={origin:'https://other.invalid'};
  const h=await regular();assert.throws(()=>h.bind());
 }finally{delete globalThis.location;}
});
test('ordinary speech requires a live GPT-Live peer, actual public guest track and current checked GET',async()=>{
 globalThis.location={origin:staging};
 try{
  for(const change of [
   h=>h.api.windowsCheck=null,h=>h.api.windowsCheck.entryId='other',h=>h.api.windowsCheck.liveAt--,
   h=>h.api.windowsCheck.at-=3001,h=>h.c.callProfile='different',h=>h.c.phase='backstage',
   h=>h.media.session.target='backstage',h=>h.media.session.allowed.clear(),h=>h.media.remoteTracks.get('guest').target='backstage',
   h=>h.out.peer.connectionState='disconnected',h=>h.out.peer.getReceivers=()=>[{track:h.audio.guestTrack}],
   h=>h.out.realtimeId=null,h=>h.c.mediaRevokedAt=now,h=>h.c.endedAt=now
  ]){
   const h=await regular();change(h);assert.throws(()=>h.bind(),undefined,String(change));
  }
  const h=await regular(),end=h.bind({approvedFirstName:'Fictief'});
  assert.equal(h.frames.at(-1).firstName,'Fictief');assert.notDeepEqual(h.frames.at(-1).weights,rest);
  h.api.windowsCheck.name=undefined;h.out.windowsMouth.sample();
  assert.equal(h.frames.at(-1).firstName,undefined);
  h.advance(3001);h.api.accept({call:h.c,serverTime:h.api.clock(),windowsCallChecked:true});
  h.out.windowsMouth.sample();assert.equal(h.frames.at(-1),null);end();
  const b=await regular();b.bind();b.api.requester=async()=>{throw Error('offline');};
  await assert.rejects(b.api.poll());b.out.windowsMouth.sample();assert.equal(b.frames.at(-1),null);
  const a=await regular();a.bind();a.api.requester=async()=>({call:a.c,serverTime:now});
  await a.api.poll();a.out.windowsMouth.sample();assert.equal(a.frames.at(-1),null);
 }finally{delete globalThis.location;}
});
test('the Windows speech tap never takes the show chime or private return, and obeys the voice mute',async()=>{
 const {audio,c}=await setup()
 c.mode='prepared';c.callProfile='vlampie-v5-prepared-v1'
 audio.setSession(c,{voice:.67})
 const speech=audio.playPrepared(new ArrayBuffer(16));await Promise.resolve()
 const voice=audio.preparedSource
 assert(reaches(voice,audio.windowsSpeechGain))
 assert.equal(audio.windowsSpeechGain.gain.value,.67)
 assert(!reaches(audio.guestSource,audio.windowsSpeechGain))
 assert(!reaches(audio.presenterSource,audio.windowsSpeechGain))
 assert(!reaches(audio.windowsSpeechGain,audio.programBus))
 assert(!reaches(audio.windowsSpeechGain,audio.presenterDestination))
 voice.onended();await speech
 audio.context.createBuffer=(channels,length,rate)=>({duration:length/rate,getChannelData:()=>new Float32Array(length)})
 const chime=audio.playMagicEffect('stars')
 const sound=audio.preparedSource
 assert(reaches(sound,audio.preparedGain)&&reaches(sound,audio.presenterDestination))
 assert(!reaches(sound,audio.windowsSpeechGain))
 sound.onended();await chime
 c.aiMuted=true;audio.setSession(c);assert.equal(audio.windowsSpeechGain.gain.value,0)
 c.aiMuted=false;c.mode='ai';audio.setSession(c);assert.equal(audio.windowsSpeechGain.gain.value,0)
 await audio.dispose()
})

test('closing a pending offer cancels immediately and retires a late acknowledgement without ever sending audio',async()=>{
 const {koppelUitzending}=await import('../frontend/windows-gesprek.mjs')
 const {engine,api,c,out}=await setup()
 const prev=globalThis.fetch
 const fake=Object.assign(new EventTarget(),{location:{origin:staging}})
 globalThis.window=fake;globalThis.location=fake.location
 const context=engine.bridge.context,events=[],states=[]
 const opened=Promise.withResolvers(),reply=Promise.withResolvers()
 let stopped=false,peerClosed=false,exposed=false
 globalThis.RTCPeerConnection=class {
  constructor(){this.iceGatheringState='complete'}
  createDataChannel(){return {readyState:'connecting',close(){},send(){exposed=true}}}
  addTrack(t){t.stop=()=>{stopped=true}}
  createOffer(){return {sdp:'local-qa'}}
  setLocalDescription(d){this.localDescription=d}
  close(){peerClosed=true}
 }
 globalThis.fetch=async(_,options)=>{
  const data=JSON.parse(options.body);events.push(data)
  if(data.op==='offer'){opened.resolve();return reply.promise}
  assert.equal(options.keepalive,true)
  return Response.json({})
 }
 try{
  api.clock=Date.now;c.checkpoint={epoch:'qa',drawnCount:1,lastNumber:3}
  c.phase='backstage';api.accept({call:c,serverTime:Date.now()})
  const controller=new AbortController()
  const run=koppelUitzending({runtime:{engine,gameId,call:c,connection:api,output:out,
    bindWindowsPresenter(){exposed=true}},code:'x'.repeat(24),signal:controller.signal,onState:s=>states.push(s)})
  await opened.promise
  controller.abort()
  assert(stopped&&peerClosed&&!exposed)
  assert.deepEqual(states,['verbinden','gesloten'])
  assert.deepEqual(events.map(x=>x.op),['offer','cancel'])
  assert.equal(events[1].closure,events[0].closure)
  reply.resolve(Response.json({key:'late-qa-key'}))
  await assert.rejects(run)
  assert.deepEqual(events.map(x=>x.op),['offer','cancel','stop'])
  assert.equal(events[2].key,'late-qa-key')
  assert(!exposed);assert.equal(context.state,'running')
 }finally{
  globalThis.fetch=prev
  delete globalThis.window;delete globalThis.location;delete globalThis.RTCPeerConnection
 }
})

test('cold output installs once during demo, opens after activation and rechecks every operator gesture',async()=>{
 const {installeerBelkoppeling,mountBelkoppeling}=await import('../frontend/windows-gesprek.mjs');
 const keys=['window','location','document','fetch'],originals=keys.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
 let requests=0;
 const element=(doc,tag)=>({ownerDocument:doc,tag,children:[],style:{},append(...nodes){this.children.push(...nodes);},
  prepend(...nodes){this.children.unshift(...nodes);},setAttribute(){},replaceChildren(...nodes){this.children=nodes;},
  querySelectorAll(){return this.children.filter(node=>node.tag==='button'||node.tag==='input'&&node.type==='password');}});
 const documentFixture=()=>{const doc={createElement:tag=>element(doc,tag)};doc.body=element(doc,'body');return doc;};
 try{
  globalThis.fetch=async()=>{requests++;throw Error('Network forbidden');};
  for(const origin of [staging,production]){
   const events=new Map(),popups=[],program=documentFixture(),runtime={engine:{isOutput:true,demo:true}};
   const host={location:{origin},addEventListener:(type,fn)=>events.set(type,fn),removeEventListener:(type,fn)=>{if(events.get(type)===fn)events.delete(type);},
    open(){const popup={document:documentFixture(),closed:false,focus(){this.focused=true;},close(){this.closed=true;},addEventListener(){}};popups.push(popup);return popup;}};
   host.self=host.top=host;globalThis.window=host;globalThis.location=host.location;globalThis.document=program;
   const key=extra=>events.get('keydown')?.({isTrusted:true,ctrlKey:true,altKey:true,shiftKey:false,repeat:false,code:'KeyV',preventDefault(){},...extra});
   const dispose=installeerBelkoppeling(runtime);
   assert.equal(typeof events.get('keydown'),'function','demo at construction must not permanently suppress installation');
   key();assert.equal(popups.length,0,'demo must remain unable to open the control');
   assert.throws(()=>mountBelkoppeling(element(documentFixture(),'main'),runtime));
   runtime.engine.demo=false;
   for(const extra of [{isTrusted:false},{ctrlKey:false},{altKey:false},{shiftKey:true},{repeat:true},{code:'KeyB'}])key(extra);
   assert.equal(popups.length,0);
   key();assert.equal(popups.length,1);assert.equal(popups[0].document.title,'Gesprek naar Vlampie Studio');
   assert.equal(popups[0].document.body.children[0].children.find(node=>node.tag==='button').textContent,'Koppel uitvoer');
   key();assert.equal(popups.length,1);assert.equal(popups[0].focused,true);
   popups[0].close();
   for(const [object,field,value] of [[runtime.engine,'demo',true],[runtime.engine,'isOutput',false],[runtime,'disposed',true],[host.location,'origin','https://foreign.invalid']]){
    const before=object[field];object[field]=value;key();assert.equal(popups.length,1);object[field]=before;
   }
   key();assert.equal(popups.length,2);
   dispose();assert.equal(events.has('keydown'),false);assert.equal(popups[1].closed,true);key();assert.equal(popups.length,2);
  }
  assert.equal(requests,0,'installing or opening controls must not start a call or contact a receiver');
 }finally{for(const [key,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
});
