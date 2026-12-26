#!/usr/bin/env node
/** Explicit simulator: protocol/ordering evidence, never evidence of Unreal, OBS or audio playback. */
import {createServer} from 'node:http';
import {randomUUID,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {NATIVE_TYPES,NATIVE_CAMERAS,validateNativeControl} from './native-controls.mjs';
import {PROFILE,binding,validateNativeReceipt} from './adapter.mjs';
import {canonicalPrivateResult,validateResultReceipt} from './result-artifacts.mjs';
const TYPES=new Set(NATIVE_TYPES);
const CAMERAS=new Set(NATIVE_CAMERAS);
const equal=(a,b)=>{const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length&&timingSafeEqual(x,y);};
export class FakeDuindorpNative {
 constructor(expected,{now=()=>Date.now()}={}){this.binding=binding(expected);this.now=now;this.session=null;this.sequence=0;this.seen=new Set();this.seenCommands=new Set();this.state={simulated:true,nativeBuild:null,programmeSource:'2d',camera:'wide',preview:null,drawn:[],lastNumber:null,reveals:[],playedAudio:0};}
 prepareResult(packet){
  if(packet.gameId!==this.binding.gameId||packet.engineId!==this.binding.engineId||packet.generation!==this.binding.generation||packet.sessionId!==this.session||packet.expiresAt<=this.now())throw Error('Wrong private preparation binding.');
  const p=canonicalPrivateResult(packet.privateResult,this.binding,this.last);this.prepared={...packet,privateResult:p};this.state.privateLoaded=true;
  this.state.result={id:p.resultId,gameCode:p.gameCode,visible:false};
  return validateResultReceipt({version:1,profile:PROFILE,...this.binding,sessionId:packet.sessionId,sequence:packet.sequence,presentationId:p.id,resultId:p.resultId,status:'loaded',preparationHash:packet.artifact.preparationHash,geometrySha256:packet.artifact.sha256,frame:0,visible:false,localAudio:false,programmeConfirmed:false,simulated:true},packet);
 }
 apply(p){
  const b=this.binding;
  if(p.version!==1||p.profile!==PROFILE||p.brandId!=='vlampie'||p.gameId!==b.gameId||p.environment!==b.environment||p.engineId!==b.engineId||p.generation!==b.generation||p.expiresAt<=this.now()||p.replayAudio!==false||p.programmeSource!=='2d')throw Error('Incorrect or expired native binding.');
  const newSession=p.sessionId!==this.session;
  if(!newSession&&p.sequence<=this.sequence)throw Error('Stale native delivery.');
  this.session=p.sessionId;this.sequence=p.sequence;
  const s=p.snapshot;
  if(s.round!==(s.roundIndex<0?null:s.roundIndex+1)||s.goal!==s.goalIndex+1||s.lastNumber!==(s.drawn.at(-1)??null))throw Error('Round/register translation differs.');
  this.state.drawn=[...s.drawn];this.state.lastNumber=s.lastNumber;this.state.round=s.round;this.state.goal=s.goal;
  this.state.cells=Array.from({length:75},(_,i)=>({number:i+1,drawn:s.drawn.includes(i+1)}));
  this.state.letter=s.lastNumber?'BINGO'[Math.floor((s.lastNumber-1)/15)]:null;
  this.state.camera=s.camera;this.state.framing=structuredClone(s.framing??null);this.state.previewFraming=structuredClone(s.previewFraming??null);this.state.rig=structuredClone(s.rig||{});this.last={...s};
  if(p.resultPresentation&&this.prepared?.privateResult.id===p.resultPresentation.id&&s.result?.acknowledged===true&&s.result.id===this.prepared.privateResult.resultId){
   const x=this.prepared.privateResult,winner=x.entrants.find(e=>e.id===x.winnerId);
   if(winner.label!==s.result.winner.name||winner.ticket!==s.result.winner.ticket)throw Error('Released winner changed.');
   this.state.result={id:x.resultId,gameCode:x.gameCode,winnerId:x.winnerId,visible:true,mode:p.resultPresentation.mode};
   if(p.resultPresentation.mode==='start'&&!this.resultPlayed?.has(x.resultId)){this.resultPlayed??=new Set();this.resultPlayed.add(x.resultId);this.state.resultAnimations=(this.state.resultAnimations||0)+1;}
  }
  if(!newSession&&!p.recovery&&p.reveal&&!this.seen.has(p.reveal.commitId)){
   if(s.hold||p.reveal.number!==s.lastNumber||p.reveal.commitId!==s.commitId)throw Error('Reveal differs from confirmed state.');
   this.seen.add(p.reveal.commitId);this.state.reveals.push(p.reveal.commitId);
  }
  const commands=(p.commands||[]).map(c=>{
   validateNativeControl(c.type,c.payload);if(!TYPES.has(c.type))return {id:c.id,status:'failed',error:'unsupported'};
   if(c.recovered||this.seenCommands.has(c.id))return {id:c.id,status:'failed',error:'recovery-does-not-replay'};
   if(s.hold&&(['actor.action','effect.play','light.pulse'].includes(c.type)||c.type==='scene.cue'&&c.payload.cue!=='pause'))return {id:c.id,status:'failed',error:'show-hold'};
   if(['camera.prepare','camera.framing'].includes(c.type)){this.state.preview=c.payload.camera;this.state.previewFraming=structuredClone(c.payload.framing??null);}
   if(c.type==='camera.take'){this.state.camera=c.payload.camera;this.state.framing=structuredClone(c.payload.framing??null);}
   if(c.type==='camera.reset'){this.state.camera='wide';this.state.framing=null;}
   if(!CAMERAS.has(this.state.camera))throw Error('Unsupported camera.');this.state.appliedControls??=[];this.state.appliedControls.push({type:c.type,payload:c.payload});this.seenCommands.add(c.id);
   return {id:c.id,status:'applied',camera:this.state.camera};
  });
  return {version:1,profile:PROFILE,...b,sessionId:p.sessionId,sequence:p.sequence,status:'applied',appliedVersion:s.version,drawn:[...s.drawn],lastNumber:s.lastNumber,audioOwner:'existing-output',localAudio:false,programmeConfirmed:false,commands,controlProtocolVersion:2,supportedFunctions:[...NATIVE_TYPES],simulated:true};
 }
}
export async function startFakeNative(expected,{token='fake-only-'+randomUUID(),port=0,now}={}){
 const native=new FakeDuindorpNative(expected,{now});
 const server=createServer(async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
  try{
   if(req.method!=='POST'||req.url!=='/platform')return reply(404,{error:'not-found'});
   if(req.headers.origin||req.headers.cookie||!equal(req.headers.authorization,'Bearer '+token))return reply(401,{error:'native-authorization-required'});
   if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415,{error:'json-required'});
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>65536)return reply(413,{error:'too-large'});chunks.push(chunk);}
   reply(200,native.apply(JSON.parse(Buffer.concat(chunks).toString('utf8'))));
  }catch{reply(409,{error:'projection-not-applied',simulated:true});}
 });
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
 return {native,port:server.address().port,token,close:async()=>{server.closeAllConnections();await new Promise(ok=>server.close(ok));}};
}
export function fakeHttpApply({port,token}){
 return async p=>{const r=await fetch('http://127.0.0.1:'+port+'/platform',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('Simulated native receiver refused the projection.');return validateNativeReceipt(await r.json(),p);};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==3)throw Error('config');const c=JSON.parse(await readFile(resolve(process.argv[2]),'utf8')),fake=await startFakeNative(c,{token:c.testToken,port:c.port||18722});process.stdout.write('SIMULATED Duindorp receiver on 127.0.0.1:'+fake.port+'; no Unreal/OBS/audio.\n');for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{void fake.close().then(()=>process.exit(0));});}
 catch{process.stderr.write('Fake receiver startup failed. Use an isolated loopback test binding.\n');process.exitCode=1;}
}
