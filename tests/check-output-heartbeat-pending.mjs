// Real OutputBridge + obsFetch with a controlled pending local transport.
// The clock/state/bytes are synthetic; no provider, account or audio is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {OutputBridge} from '../public/output-bridge.js';

const GAME='11111111-1111-4111-8111-111111111111',OUTPUT='22222222-2222-4222-8222-222222222222',TOKEN='a'.repeat(43)+'.'+'b'.repeat(43);
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t){
 const prior=Object.fromEntries(['location','window','fetch'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)])),clock={at:1700000000000},held=deferred(),calls=[],stops=[];
 t.mock.method(Date,'now',()=>clock.at);
 const panel={hidden:true,querySelector:()=>({hidden:false,textContent:''})},bridge=Object.assign(Object.create(OutputBridge.prototype),{id:OUTPUT,isOutput:true,obs:true,enabled:true,active:true,audioReady:true,offset:0,accessEpoch:0,targetGameId:GAME,lastHeartbeat:clock.at,context:{state:'running'},panel,seen:new Set(),mixer:{voice:100,music:25,effects:50},receive:event=>stops.push(event),showAudio:{meters:{},setMuted(){},stop(){},setLevels(){},enableBackground(){}},programMedia:{stop:()=>stops.push('programme-stop'),dispose(){}},scheduleAutomaticActivation(){},preloadOutputAudio(){},channel:null});
 const packet=()=>({producer:{id:'producer',instanceId:'instance',gameId:GAME,generation:1,until:1700000015000},seq:1,publishedAt:1700000000000,snapshot:{gameId:GAME},output:{id:OUTPUT,generation:1,seq:1,audioReady:true,until:1700000007000},routing:true,events:[],voice:null});
 bridge.latest=packet();const window=new EventTarget(),lost=()=>bridge.loseOutput('fixture capability revoked');window.addEventListener('milo-obs-access-lost',lost);
 Object.defineProperties(globalThis,{location:{configurable:true,value:{origin:'https://heartbeat.invalid',pathname:'/uitzending',search:'?show='+GAME,hash:'#obs='+TOKEN}},window:{configurable:true,value:window},fetch:{configurable:true,value:async(path,init)=>{calls.push({path,init});return held.promise;}}});
 t.after(()=>{window.removeEventListener('milo-obs-access-lost',lost);for(const [k,v]of Object.entries(prior))if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k];});
 return {bridge,window,held,calls,stops,clock,packet,advance:ms=>{clock.at+=ms;}};
}

test('one pending heartbeat at 5.5s keeps the still-valid seven-second output lease and never starts a parallel request',async t=>{
 const h=fixture(t),pending=h.bridge.tick();await flush();assert.equal(h.calls.length,1);h.advance(5500);await h.bridge.tick();assert.equal(h.calls.length,1);assert.equal(h.bridge.active,true);assert.equal(h.bridge.audioReady,true);assert(!h.stops.includes('programme-stop'));
 h.held.resolve(Response.json({state:h.packet(),serverTime:Date.now()}));await pending;assert.equal(h.bridge.active,true);assert.equal(h.bridge.audioReady,true);assert.equal(h.bridge.busy,false);assert.equal(h.calls[0].path,'/api/obs/output');assert.equal(h.calls[0].init.signal.aborted,false);
});

for(const cause of ['output-expired','producer-expired','publication-stale','different-output','different-generation','different-show','context-suspended'])test('a pending heartbeat still stops on '+cause,async t=>{
 const h=fixture(t),pending=h.bridge.tick();await flush();h.advance(5500);const s=h.bridge.latest;
 if(cause==='output-expired')s.output.until=Date.now();if(cause==='producer-expired')s.producer.until=Date.now();if(cause==='publication-stale')s.publishedAt=Date.now()-8001;if(cause==='different-output')s.output.id='another-output';if(cause==='different-generation')s.output.generation=2;if(cause==='different-show')s.snapshot.gameId='another-show';if(cause==='context-suspended')h.bridge.context.state='suspended';
 await h.bridge.tick();assert.equal(h.bridge.active,false);assert.equal(h.bridge.audioReady,false);assert(h.stops.includes('programme-stop'));assert.equal(h.calls.length,1);h.held.reject(Error('synthetic pending request failed'));await pending;
});

test('an actual authentication failure during the pending request immediately invalidates audio',async t=>{
 const h=fixture(t),pending=h.bridge.tick();await flush();h.advance(5500);h.held.resolve(Response.json({error:'revoked'},{status:403}));await pending;assert.equal(h.bridge.active,false);assert.equal(h.bridge.audioReady,false);assert(h.bridge.accessEpoch>0);assert(h.stops.includes('programme-stop'));
});

test('a late successful old heartbeat cannot undo an explicitly revoked OBS capability',async t=>{
 const h=fixture(t),pending=h.bridge.tick();await flush();h.advance(5500);h.window.dispatchEvent(new Event('milo-obs-access-lost'));const epoch=h.bridge.accessEpoch;h.held.resolve(Response.json({state:h.packet(),serverTime:Date.now()}));await pending;assert.equal(h.bridge.active,false);assert.equal(h.bridge.audioReady,false);assert.equal(h.bridge.accessEpoch,epoch);assert.equal(h.calls.length,1);assert(h.stops.includes('programme-stop'));
});

test('the busy watchdog stops at the original seven-second lease without extending it to the request timeout',async t=>{
 const h=fixture(t),pending=h.bridge.tick();await flush();h.advance(6999);await h.bridge.tick();assert.equal(h.bridge.active,true);h.advance(1);await h.bridge.tick();assert.equal(h.bridge.active,false);assert.equal(h.bridge.latest.output.until,1700000007000);assert.equal(h.calls.length,1);h.held.reject(Error('synthetic timeout'));await pending;
});
