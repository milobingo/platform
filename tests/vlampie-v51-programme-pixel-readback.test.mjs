// CPU canvas pixels only. No browser, media session, GPU, API or live fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas} from '@napi-rs/canvas';
import {CLOCK_EPOCH,drawFrameTime,readFrameTime} from '../scripts/load/timecode.mjs';
import {FULL_PROOF_READBACK_PROFILE,fullProofReadbackAllowed,fullProofReadbackConfig,readCroppedProgrammeTime,readCroppedProgrammeSource} from '../scripts/vlampie-v51/programme-pixel-readback.mjs';
import {runFullStripCandidate} from '../scripts/vlampie-v51/private-full-strip-candidate.mjs';
import {receivedProgrammeProof} from '../scripts/vlampie-v5/private-programme-contract.mjs';

const origin='https://milo-staging.dgwebservices.nl',gameId='25adab81-caf4-4f25-b6c0-2cc3a30ba93a';
const contexts=()=>({stripe:createCanvas(1280,1).getContext('2d'),marker:createCanvas(1,1).getContext('2d'),legacy:createCanvas(1280,720).getContext('2d')});
function frame(at,colour='#18d5b8'){
 const canvas=createCanvas(1280,720),context=canvas.getContext('2d');context.fillStyle='#452849';context.fillRect(0,0,1280,720);context.fillStyle=colour;context.fillRect(0,610,100,28);drawFrameTime(context,at);return canvas;
}
function legacySource(context,source){context.drawImage(source,0,0,1280,720);const p=context.getImageData(96,612,1,1).data;if(p[1]>p[0]+35&&p[1]>130)return '3d';if(p[0]>150&&p[1]>70&&p[0]>p[1]+20)return '2d';return null;}
const hash=canvas=>createHash('sha256').update(canvas.getContext('2d').getImageData(0,0,1280,720).data).digest('hex');

test('real cropped stripe pixels return the same canonical CRC time as the full image',()=>{
 const c=contexts();for(const at of [CLOCK_EPOCH,CLOCK_EPOCH+1,1797425106913,1797425106914,Date.UTC(2027,0,1),CLOCK_EPOCH+0xffffffffffff]){
  const source=frame(at),before=hash(source);assert.equal(readCroppedProgrammeTime(c.stripe,source),at);assert.equal(readCroppedProgrammeTime(c.stripe,source),readFrameTime(c.legacy,source));assert.equal(hash(source),before,'scratch reads never change programme pixels');
 }
});
test('damaged CRC and wrong source dimensions cannot turn into a timecode',()=>{
 const c=contexts(),source=frame(1797425106913),context=source.getContext('2d');context.fillStyle='white';context.fillRect(16,656,19,48);
 assert.equal(readFrameTime(c.legacy,source),null);assert.equal(readCroppedProgrammeTime(c.stripe,source),null);
 assert.equal(readCroppedProgrammeTime(c.stripe,createCanvas(640,360)),null);assert.equal(readCroppedProgrammeSource(c.marker,createCanvas(640,360)),null);
});
test('one actual marker pixel preserves every existing source threshold and ambiguous state',()=>{
 const c=contexts();for(const rgb of [[24,213,184],[217,154,34],[151,71,0],[150,71,0],[95,130,0],[96,132,0],[0,0,0],[130,130,130]]){
  const source=frame(1797425106913,'rgb('+rgb.join(',')+')');assert.equal(readCroppedProgrammeSource(c.marker,source),legacySource(c.legacy,source));
 }
});
test('candidate draw/read rectangles contain only1280+1 pixels; programme bytes stay intact',()=>{
 const c=contexts(),source=frame(1797425106913),before=hash(source),calls=[];
 const spy=context=>({drawImage:(...args)=>{calls.push(['draw',...args.slice(1)]);return context.drawImage(...args);},getImageData:(...args)=>{calls.push(['read',...args]);return context.getImageData(...args);}});
 readCroppedProgrammeTime(spy(c.stripe),source);readCroppedProgrammeSource(spy(c.marker),source);
 assert.deepEqual(calls,[['draw',0,680,1280,1,0,0,1280,1],['read',0,0,1280,1],['draw',96,612,1,1,0,0,1,1],['read',0,0,1,1]]);assert.equal(hash(source),before);
});
test('fresh/late/wrong-source TAKE proof is identical; cropped readback never weakens the existing proof policy',()=>{
 const now=1797425106913,c=contexts();
 for(const age of [100,600])for(const expected of ['2d','3d'])for(const colour of ['#18d5b8','#d99a22','#000']){
  const source=frame(now-age,colour),oldSource=legacySource(c.legacy,source),oldTime=readFrameTime(c.legacy,source),newSource=readCroppedProgrammeSource(c.marker,source),newTime=readCroppedProgrammeTime(c.stripe,source);
  const observation=(detected,time)=>({width:1280,height:720,source:detected,videoTrackId:'video',audioTrackId:'audio',sample:{connected:true,frames:40,lastFrameAt:now,timecodeSamples:[{sourceAtMs:time,displayAtMs:now}]}}),policy={now,source:expected,notBefore:now-500};
  assert.deepEqual(receivedProgrammeProof(observation(newSource,newTime),policy),receivedProgrammeProof(observation(oldSource,oldTime),policy));
 }
});
test('only an explicit full staging opt-in can enable the candidate; other old profiles and production refuse it',async()=>{
 const scope={origin,publisherIdentity:'programme-'+gameId,profile:FULL_PROOF_READBACK_PROFILE};assert.equal(fullProofReadbackAllowed(scope),true);assert.equal(fullProofReadbackConfig({origin,gameId}),true);
 const next='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6';assert.equal(fullProofReadbackAllowed({...scope,publisherIdentity:'programme-'+next}),true);assert.equal(fullProofReadbackConfig({origin,gameId:next}),true);
 for(const changed of [{origin:'https://milo.dgwebservices.nl'},{publisherIdentity:'programme-d4d434d0-1339-475c-b207-36c41fbbb735'},{profile:undefined},{profile:'default'}])assert.equal(fullProofReadbackAllowed({...scope,...changed}),false);
 for(const config of [{origin,gameId:'d4d434d0-1339-475c-b207-36c41fbbb735'},{origin:'https://milo.dgwebservices.nl',gameId}])await assert.rejects(runFullStripCandidate(config),/Only the separate full staging fixture/);
});
