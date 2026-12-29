import test from 'node:test';
import {parseHTML} from 'linkedom';
import {renderV5Announcement} from '../public/vlampie-v5-announcement.js';
import assert from 'node:assert/strict';
import {VlampieV5ProgramOutput,programMediaStagePatch} from '../public/vlampie-v5-program-output.js';
const origin='https://milo-staging.dgwebservices.nl';Object.defineProperty(globalThis,'location',{value:{origin},configurable:true});
const wait=async()=>{for(let n=0;n<12;n++)await new Promise(resolve=>setTimeout(resolve,1));};
function fixture(){
 const gameId=crypto.randomUUID(),id=crypto.randomUUID(),generation=2,requests=[],elements=[],connections=[],now=Date.now(),assetId='a'.repeat(64),preparationId=crypto.randomUUID(),playbackId=crypto.randomUUID();
 class Element extends EventTarget{constructor(tag){super();this.tag=tag;this.readyState=3;this.duration=2;this.currentTime=0;this.paused=true;this.style={};this.naturalWidth=640;this.naturalHeight=360;}load(){if(this.src)queueMicrotask(()=>this.dispatchEvent(new Event('loadeddata')));}async play(){this.paused=false;this.onplaying?.();}pause(){this.paused=true;}removeAttribute(){this.src='';}}
 const document={createElement(tag){const e=new Element(tag);elements.push(e);return e;}},bridge={id,isOutput:true,active:true,audioReady:true,targetGameId:gameId,context:{state:'running',createMediaElementSource(element){return {connect(gain){connections.push({element,gain});},disconnect(){}};}},gain:{existing:true},showAudio:{duck(){}},onNotice(message){bridge.notice=message;},latest:{routing:true,publishedAt:now,snapshot:{vlampieV5:{version:1,profile:'duindorp-v22',media:true}},producer:{gameId,generation,until:now+60000},output:{id,generation,until:now+60000,seq:1}}};
 const item={id:'cue-id',cueId:'opening',asset:{id:assetId,kind:'audio',mime:'audio/wav',url:`/api/vlampie-v5/media/assets/${assetId}?game=${gameId}&outputId=${id}&generation=${generation}`},preparationId,preparationStatus:'requested'},state={version:1,gameId,outputId:id,generation,preview:item,program:null,hold:null};
 let fail=0;const fetcher=async(url,init)=>{if(url.includes('/assets/')){requests.push({asset:url});return new Response(new Blob([new Uint8Array(100)],{type:'audio/wav'}));}const body=JSON.parse(init.body);requests.push(body);if(fail-->0)return Response.json({error:{message:'Simulated transient failure'}},{status:503});if(body.observed?.state==='ready')item.preparationStatus='ready';return Response.json(state);};
 const module=new VlampieV5ProgramOutput(bridge,{document,fetcher,frame:fn=>fn()});return {module,bridge,item,state,requests,elements,connections,playbackId,failNext(){fail=1;}};
}
test('ordinary output never polls V5 media or creates a second audio context',async()=>{const h=fixture();delete h.bridge.latest.snapshot.vlampieV5;await h.module.tick();assert.deepEqual(h.requests,[]);assert.equal(h.connections.length,0);h.module.dispose();});
test('ready is confirmed after loading; TAKE plays once through the existing programme gain and real event-shaped ACK order',async()=>{
 const h=fixture();await h.module.tick();await wait();assert.equal(h.connections.length,1);assert.equal(h.connections[0].gain,h.bridge.gain);assert(h.requests.some(r=>r.observed?.state==='ready'));assert(!h.requests.some(r=>r.observed?.state==='playing'));
 h.state.program={...h.item,playbackId:h.playbackId,status:'queued',requestedStatus:'playing',startOffset:0};await h.module.tick();await wait();assert.equal(h.elements[0].paused,false);await h.module.tick();assert.equal(h.requests.filter(r=>r.observed?.state==='playing').length,1);h.elements[0].currentTime=2;h.elements[0].onended();await wait();assert.deepEqual(h.requests.filter(r=>['playing','ended'].includes(r.observed?.state)).map(r=>r.observed.state),['playing','ended']);await h.module.tick();await wait();assert.equal(h.requests.filter(r=>r.observed?.state==='playing').length,1);h.module.dispose();
});
test('holds and a lost output stop media; restored polling cannot repeat an old playback',async()=>{
 const h=fixture();await h.module.tick();await wait();h.state.program={...h.item,playbackId:h.playbackId,status:'queued',requestedStatus:'playing',startOffset:0};await h.module.tick();await wait();h.state.hold='call';await h.module.tick();await wait();assert(h.elements[0].paused);assert(h.requests.some(r=>r.observed?.state==='paused'));h.state.hold=null;await h.module.tick();await wait();assert.equal(h.requests.filter(r=>r.observed?.state==='playing').length,1);h.bridge.latest.output.id=crypto.randomUUID();await h.module.tick();assert(h.elements[0].paused);h.module.dispose();
});
test('temporary native inactivity preserves the same decoded scope for a fresh deliberate playback without replay',async()=>{
 const h=fixture();await h.module.tick();await wait();const prepared=h.module.prepared;
 h.state.program={...h.item,playbackId:h.playbackId,status:'queued',requestedStatus:'playing'};await h.module.tick();await wait();
 assert.equal(h.requests.filter(request=>request.observed?.state==='playing').length,1);
 h.bridge.active=false;await h.module.tick();assert.equal(h.module.prepared,prepared);assert.equal(prepared.element.paused,true);assert.equal(h.module.binding(),null);
 h.bridge.active=true;await h.module.tick();await wait();assert.equal(h.module.prepared,prepared);assert.equal(h.requests.filter(request=>request.observed?.state==='playing').length,1);assert.equal(prepared.element.paused,true);
 h.state.program={...h.state.program,status:'paused',requestedStatus:'paused'};await h.module.tick();
 h.state.program={...h.state.program,playbackId:crypto.randomUUID(),status:'queued',requestedStatus:'playing'};await h.module.tick();await wait();
 assert.equal(h.requests.filter(request=>request.observed?.state==='playing').length,2);assert.equal(h.module.playing.playbackId,h.state.program.playbackId);assert.equal(prepared.element.paused,false);assert.equal(h.connections.length,1);
 h.bridge.active=false;h.bridge.latest.output.id=crypto.randomUUID();await h.module.tick();assert.equal(h.module.prepared,null);assert.equal(prepared.element.paused,true);h.module.dispose();
});
test('uncertain polls retry the same request identity and reject asset URLs outside the exact show/output scope',async()=>{
 const h=fixture();h.failNext();await h.module.tick();await h.module.tick();await wait();assert.equal(h.requests[0].requestId,h.requests[1].requestId);h.module.dispose();
 const bad=fixture();bad.item.asset.url='https://not-owned.example/private.wav';await bad.module.tick();await wait();assert(!bad.requests.some(r=>r.asset));assert.equal(bad.connections.length,0);assert(bad.requests.some(r=>r.observed?.state==='failed'));bad.module.dispose();
});


test('only an approved actually playing presenter clip moves the mouth; music and stopped output stay neutral',()=>{
 const h=fixture();h.bridge.programMedia=h.module;h.bridge.meter=()=>.4;assert.deepEqual(programMediaStagePatch(h.bridge),{});
 const presenter={characterId:'vlampie',text:'Fictieve goedgekeurde tekst',expression:'warm',sceneId:'host'};h.module.lastPresenter=presenter;h.module.playing={presenter,element:{paused:false}};assert.equal(programMediaStagePatch(h.bridge).mouth,.4);assert.equal(programMediaStagePatch(h.bridge).caption,presenter.text);h.bridge.active=false;assert.equal(programMediaStagePatch(h.bridge).mouth,0);h.bridge.active=true;h.module.playing={asset:{kind:'audio'},element:{paused:false}};assert.equal(programMediaStagePatch(h.bridge).speaking,false);h.module.playing=null;assert.equal(programMediaStagePatch(h.bridge).caption,'');h.module.dispose();
});

test('a replaced image preparation cannot return after decode and overwrite the current output',async()=>{
 const h=fixture();let finishDecode;const fetcher=h.module.fetcher;
 h.item.asset={...h.item.asset,kind:'image',mime:'image/png'};
 h.module.fetcher=(url,init)=>url.includes('/assets/')?Promise.resolve(new Response(new Blob([new Uint8Array(100)],{type:'image/png'}))):fetcher(url,init);
 h.module.document={createElement(){const image=new EventTarget();Object.assign(image,{naturalWidth:640,naturalHeight:360,decode:()=>new Promise(resolve=>{finishDecode=resolve;}),removeAttribute(){},pause(){}});Object.defineProperty(image,'src',{set(){queueMicrotask(()=>image.dispatchEvent(new Event('load')));}});return image;}};
 await h.module.tick();await wait();assert.equal(typeof finishDecode,'function');h.module.reset();finishDecode();await wait();assert.equal(h.module.prepared,null);assert(!h.requests.some(r=>r.observed?.state==='ready'));h.module.dispose();
});

test('a late failed playing receipt cannot stop a newer programme cue',async()=>{
 const h=fixture();await h.module.tick();await wait();const fetcher=h.module.fetcher;let finishReceipt;
 h.module.fetcher=(url,init)=>{const body=init?.body&&JSON.parse(init.body);if(body?.observed?.state==='playing'&&!finishReceipt)return new Promise(resolve=>{finishReceipt=()=>resolve(Response.json({error:{message:'Simulated old ACK failure'}},{status:503}));});return fetcher(url,init);};
 const first={...h.item,playbackId:h.playbackId,status:'queued',requestedStatus:'playing'};await h.module.play(first,h.module.binding());await wait();assert.equal(typeof finishReceipt,'function');h.module.stop('Vervangen',false);
 const second={...first,playbackId:crypto.randomUUID()};await h.module.play(second,h.module.binding());await wait();finishReceipt();await wait();assert.equal(h.module.playing?.playbackId,second.playbackId);assert.equal(h.module.playing.element.paused,false);h.module.dispose();
});

test('an announcement expires and disappears on binding loss even while the next programme request is still in flight',async()=>{
 const h=fixture(),{document}=parseHTML('<html><body></body></html>');h.module.document=document;const announcement={id:crypto.randomUUID(),name:'Fictieve regie',text:'Kort bericht',target:'program',expiresAt:Date.now()+10000};h.module.state={announcement};h.module.key=JSON.stringify(h.module.binding());h.module.announcement=renderV5Announcement(document,null,announcement);h.module.busy=true;assert.equal(document.querySelectorAll('aside').length,1);announcement.expiresAt=Date.now()-1;await h.module.tick();assert.equal(document.querySelectorAll('aside').length,0);announcement.expiresAt=Date.now()+10000;h.module.announcement=renderV5Announcement(document,null,announcement);h.bridge.active=false;await h.module.tick();assert.equal(document.querySelectorAll('aside').length,0);h.module.dispose();
});

test('server-bound ordinary pre-show marker admits the same programme renderer without a native V5 grant',async()=>{
 const h=fixture();delete h.bridge.latest.snapshot.vlampieV5;
 h.bridge.latest.snapshot.preShowMedia={version:1,gameId:h.bridge.targetGameId,intentId:crypto.randomUUID()};
 await h.module.tick();await wait();assert.equal(h.connections.length,1);assert.equal(h.connections[0].gain,h.bridge.gain);assert(h.requests.some(request=>request.observed?.state==='ready'));
 h.state.program={...h.item,playbackId:h.playbackId,status:'queued',requestedStatus:'playing'};await h.module.tick();await wait();assert.equal(h.elements[0].paused,false);
 const preparedURL=h.module.prepared.objectURL,revoked=[];h.module.URL={revokeObjectURL(url){revoked.push(url);URL.revokeObjectURL(url);}};
 delete h.bridge.latest.snapshot.preShowMedia;const before=h.requests.length;await h.module.tick();assert.equal(h.elements[0].paused,true);assert.equal(h.requests.length,before);assert.equal(h.module.prepared,null);assert.deepEqual(revoked,[preparedURL]);h.module.dispose();
});
test('ordinary pre-show marker cannot cross show, use an invalid intent or survive an expired producer',async()=>{
 for(const mismatch of ['show','intent','producer']){
  const h=fixture();delete h.bridge.latest.snapshot.vlampieV5;h.bridge.latest.snapshot.preShowMedia={version:1,gameId:mismatch==='show'?crypto.randomUUID():h.bridge.targetGameId,intentId:mismatch==='intent'?'not-an-intent':crypto.randomUUID()};
  if(mismatch==='producer')h.bridge.latest.producer.until=Date.now()-1;
  await h.module.tick();assert.deepEqual(h.requests,[]);assert.equal(h.connections.length,0);h.module.dispose();
 }
});
test('withdrawing an ordinary pre-show marker aborts an in-flight private asset load without a ready receipt',async()=>{
 const h=fixture();delete h.bridge.latest.snapshot.vlampieV5;h.bridge.latest.snapshot.preShowMedia={version:1,gameId:h.bridge.targetGameId,intentId:crypto.randomUUID()};
 const fetcher=h.module.fetcher;let assetSignal;
 h.module.fetcher=(url,init)=>url.includes('/assets/')?new Promise((resolve,reject)=>{assetSignal=init.signal;assetSignal.addEventListener('abort',()=>reject(Object.assign(Error('Asset load cancelled'),{name:'AbortError'})),{once:true});}):fetcher(url,init);
 await h.module.tick();await wait();assert.equal(assetSignal.aborted,false);
 delete h.bridge.latest.snapshot.preShowMedia;await h.module.tick();await wait();assert.equal(assetSignal.aborted,true);assert.equal(h.module.prepared,null);assert.equal(h.connections.length,0);assert(!h.requests.some(request=>request.observed?.state==='ready'));h.module.dispose();
});
