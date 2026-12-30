// Neutral technical PCM only. No real OBS/received-audio proof.
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
// Unchanged PCM fingerprints captured from cfc0586, Node24.18.0.
const fingerprint=pcm=>createHash('sha256').update(Buffer.from(pcm.buffer,pcm.byteOffset,pcm.byteLength)).digest('hex');
const rehearsal='17234863-d8fd-4b38-95d4-2604c33ee600';
const origin='https://milo-staging.dgwebservices.nl';
function setup({url=origin,game=rehearsal,rate=96000,obs=true}={}){
 const src=fs.readFileSync(new URL('../public/output-bridge.js',import.meta.url),'utf8');
 let poll,timer,meter=0,stopped=false,closed=false,played=0,node;
 const C=vm.runInNewContext(src.replace(/^import .*$/gm,'').replace('export class OutputBridge','class OutputBridge')+'\nOutputBridge',{
  location:{origin:url},setInterval:fn=>{poll=fn;return 1},clearInterval(){},setTimeout:fn=>{timer=fn;return 2},clearTimeout(){}
 });
 const ctx={sampleRate:rate,state:'running',currentTime:0,createBuffer:(c,n,sr)=>{
  assert.equal(c,1);const pcm=new Float32Array(n);return {getChannelData:()=>pcm,pcm,sr};
 },createBufferSource:()=>node={connect(){},start(){played++},stop(){stopped=true},disconnect(){closed=true}}};
 const now=Date.now();
 const b=Object.assign(Object.create(C.prototype),{context:ctx,isOutput:true,obs,active:true,audioReady:true,analyser:{fftSize:256,getFloatTimeDomainData:a=>a.fill(meter)},gain:{gain:{value:1}},id:'local',
   receivedGeneration:7,targetGameId:game,latest:{routing:true,output:{id:'local',audioReady:true,until:now+30000,seq:4,generation:7},producer:{gameId:game,generation:7,until:now+30000},snapshot:{gameId:game},publishedAt:now},meter:()=>meter});
 return {b,ctx,get n(){return node},play:manual=>b.playProgramTest({id:'abc',manual}),tick:(t,level)=>{ctx.currentTime=t;meter=level;poll()},
   end:t=>{ctx.currentTime=t;node.onended?.()},late:()=>timer(),state:()=>({stopped,closed,played})};
}
test('exacte 48k toon na een halve seconde, geen vroege bevestiging',async()=>{
 const x=setup(),a=x.play(true);
 assert.equal(x.n.buffer.sr,48000);const pcm=x.n.buffer.pcm;
 assert.equal(pcm.length,54720);assert.equal(fingerprint(pcm.subarray(24000)),'d4831ccbca8cb3c7c81bfe664daf7342f82bc10c6591dd49635e8945f0aba082');
 const peak=pcm.subarray(0,24000).reduce((m,v)=>Math.max(m,Math.abs(v)),0);
 assert(peak<.001001&&peak>.000999);
 x.tick(.3,1);assert(!x.b.testAck);x.tick(.58,.12);x.tick(.79,.12);x.tick(1,.12);x.end(1.14);
 assert.equal((await a).status,'played');
 assert.deepEqual(x.state(),{stopped:true,closed:true,played:1});
});
test('aanloop bewijst geen toon',async()=>{const x=setup(),p=x.play(true);x.tick(.25,.2);x.tick(.6,0);x.end(1.14);await assert.rejects(p);assert.equal(x.b.testAck.status,'error')});
test('alle overige doelen en activering zijn exact gelijk',async()=>{
 for(const [opt,manual] of [[{game:'other'},true],[{url:'https://example.invalid'},true],[{obs:false},true],[{},false]]){
   const x=setup(opt),a=x.play(manual);
   assert.equal(x.n.buffer.sr,96000);assert.equal(fingerprint(x.n.buffer.pcm),'dd7b6583f3f02b80687cb1c7c35d7d35159696e11a850e00aa22e335e03af151');
   x.tick(.1,.1);x.end(.64);await a;
 }
});
for(const [name,mutate] of Object.entries({
 expired:b=>b.latest.producer.until=0,owner:b=>b.latest.producer.generation++,session:b=>b.latest.output.id='another',
 epoch:b=>b.accessEpoch=1,muted:b=>b.mixer={voice:0},call:b=>b.liveCallActive=true,voice:b=>b.source={},
 hold:b=>b.publicationHold=true,disabled:b=>b.latest.routing=false,closed:b=>b.disposed=true,cancel:b=>b.latest.cancelledAt=Date.now()
})){
 test('stop bij '+name,async()=>{const x=setup(),p=x.play(true);mutate(x.b);x.tick(.23,.05);x.end(1.14);await assert.rejects(p);assert.equal(x.b.testAck.status,'error');assert(x.state().closed)});
}
test('te late afronding telt niet',async()=>{const x=setup(),p=x.play(true);x.late();x.end(1.14);await assert.rejects(p);assert.equal(x.b.testAck.status,'error')});
test('afgeronde 127-byteteller van de aanloop is geen bewijs, ook niet precies op de grens',async()=>{
 const x=setup(),p=x.play(true);x.b.meter=()=>.016;
 x.tick(.50001,1);x.tick(.531,.15);x.tick(.57,-.001);x.tick(.79,-.001);x.tick(1,-.001);x.end(1.14);
 await assert.rejects(p);assert.equal(x.b.testAck.status,'error');
});
for(const missing of [0,1,2])test('reeks zonder toon '+(missing+1)+' geeft een foutmelding',async()=>{
 const x=setup(),p=x.play(true);for(let n=0;n<3;n++)x.tick(.58+n*.21,n===missing?0:.1);x.end(1.14);
 await assert.rejects(p);assert.equal(x.b.testAck.status,'error');
});
test('zachte aanloop alleen is nooit voldoende, ook met vol byte-niveau',async()=>{
 const x=setup(),p=x.play(true);x.b.meter=()=>1;
 for(let i=0;i<115;i++)x.tick(i/100,i<=50?1:0);
 x.end(1.14);await assert.rejects(p);
});
