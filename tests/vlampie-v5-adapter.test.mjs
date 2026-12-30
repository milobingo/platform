import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile,readFile,rm,mkdtemp,readdir,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {atomicJson,DuindorpProjection,createAdapter,fileNativeReceiver,filePrivateResultReceiver,validateNativeReceipt,nativeCapabilities,DUINDORP_CAPABILITIES} from '../scripts/vlampie-v5/adapter.mjs';
import {FakeDuindorpNative,startFakeNative,fakeHttpApply} from '../scripts/vlampie-v5/fake-native.mjs';
import {startSidecar,nativePacket} from '../scripts/studio-3d/sidecar.mjs';
import {V22_RESULT_GAMES,canonicalPrivateResult,resultFingerprint,resultEntrantOrderHash,inspectV22Geometry,loadResultArtifact,resultSourceCapabilities} from '../scripts/vlampie-v5/result-artifacts.mjs';
import {validateNativeControl,validateNativeFraming,validateNativeMove,NATIVE_MOVES,NATIVE_TYPES} from '../scripts/vlampie-v5/native-controls.mjs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {duplicateDigest} from '../scripts/vlampie-v5/duplicate-result-probe.mjs';
import {grantFixtureEveryoneRead,makeStudioPrivateFixture} from './helpers/studio-private-fixture.mjs';

test('Windows native IPC retries a sharing collision with the same staged bytes and sequence', async t => {
 const folder=await mkdtemp(join(tmpdir(),'vlampie-native-json-'));
 t.after(()=>rm(folder,{recursive:true,force:true}));
 const target=join(folder,'platform-v5.json'), staged=new Set();
 await atomicJson(target,{sequence:1});
 const failures=['EPERM','EACCES','EBUSY'];
 await atomicJson(target,{sequence:2},{platform:'win32',replace:async(src,dst)=>{
  staged.add(src);
  assert.equal(await readFile(dst,'utf8'),'{"sequence":1}');
  assert.equal(await readFile(src,'utf8'),'{"sequence":2}');
  if(failures.length)throw Object.assign(Error('reader active'),{code:failures.shift()});
  await rename(src,dst);
 }});
 assert.equal(staged.size,1);
 assert.equal(await readFile(target,'utf8'),'{"sequence":2}');
 assert.deepEqual(await readdir(folder),['platform-v5.json']);
});

test('permanent native IPC failures keep the last packet, bound retries and leave no partial files', async t => {
 const folder=await mkdtemp(join(tmpdir(),'vlampie-native-json-'));
 t.after(()=>rm(folder,{recursive:true,force:true}));
 const target=join(folder,'binding-v5.json');
 await atomicJson(target,{sequence:10});
 for(const [platform,code,expected] of [['win32','EPERM',6],['win32','ENOSPC',1],['linux','EBUSY',1]]){
  let attempts=0;
  await assert.rejects(atomicJson(target,{sequence:11},{platform,replace:async()=>{
   attempts++;throw Object.assign(Error('sharing failure'),{code});
  }}),{code});
  assert.equal(attempts,expected);
  assert.equal(await readFile(target,'utf8'),'{"sequence":10}');
  assert.deepEqual(await readdir(folder),['binding-v5.json']);
 }
});
const B={gameId:'10000000-0000-4000-8000-000000000001',engineId:'10000000-0000-4000-8000-000000000002',generation:3,environment:'https://staging.example.test'};
function packet(b=B,now=Date.now()){return {version:1,gameId:b.gameId,environment:b.environment,generation:b.generation,serverTime:now,grant:{role:'engine',expiresAt:now+3600000},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:b.gameId,environment:b.environment,generation:b.generation,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[],lastNumber:null,commitId:null,phase:'playing',hold:null,scene:'drawing',programme:{source:'2d',camera:'wide'},preview:{camera:null},audio:{owner:'existing-output',speaking:false,mouth:0},replayEffects:false},commands:[]};}
function commit(p,n){p.snapshot.drawn.push(n);p.snapshot.lastNumber=n;p.snapshot.commitId=randomUUID();p.snapshot.version.game++;p.serverTime=Date.now();return p;}

test('canonical indices have one explicit boundary; goal change preserves the round register',()=>{
 const p=packet(),map=new DuindorpProjection(B);let q=map.translate(p);assert.equal(q.snapshot.round,1);assert.equal(q.snapshot.goal,1);assert.equal(q.recovery,true);
 commit(p,1);q=map.translate(p);assert.equal(q.reveal.number,1);p.snapshot.goalIndex=1;p.snapshot.epoch=randomUUID();p.snapshot.version.game++;q=map.translate(p);assert.equal(q.snapshot.goal,2);assert.deepEqual(q.snapshot.drawn,[1]);assert.equal(q.reveal,null);
 p.snapshot.roundIndex=1;p.snapshot.goalIndex=0;p.snapshot.epoch=randomUUID();p.snapshot.drawn=[];p.snapshot.lastNumber=null;p.snapshot.commitId=null;p.snapshot.version.game++;q=map.translate(p);assert.equal(q.snapshot.round,2);assert.equal(q.recovery,true);assert.deepEqual(q.snapshot.drawn,[]);
 const lobby=packet();lobby.snapshot.roundIndex=-1;assert.equal(new DuindorpProjection(B).translate(lobby).snapshot.round,null);
});
test('reservation and unrelated/private values never enter the native projection',()=>{
 const p=packet();p.snapshot.scene='spin';p.snapshot.pending={number:70,token:'secret-reservation'};p.snapshot.deck=[70,69];p.snapshot.parent={name:'private-name'};p.snapshot.providerKey='provider-secret';p.snapshot.result={winner:{name:'unreleased-winner'}};
 const q=new DuindorpProjection(B).translate(p);assert.equal(q.snapshot.scene,'spin');assert.equal(q.snapshot.lastNumber,null);assert.deepEqual(q.snapshot.drawn,[]);assert.equal(q.reveal,null);assert.equal(q.replayAudio,false);
 for(const value of ['secret-reservation','private-name','provider-secret','unreleased-winner'])assert.equal(JSON.stringify(q).includes(value),false);
 assert.equal(Object.hasOwn(q.snapshot,'pending'),false);assert.equal(Object.hasOwn(q.snapshot,'result'),false);
});
test('stale and foreign snapshots fail closed; altered commit content is rejected',()=>{
 const p=packet(),map=new DuindorpProjection(B);map.translate(p);commit(p,15);map.translate(p);
 for(const mutate of [s=>s.profile='milo',s=>s.brandId='milo',s=>s.generation=2,s=>s.environment='https://wrong.example',s=>s.version.game=0,s=>s.programme.source='3d',s=>s.roundIndex=1.5,s=>s.drawn=[15,15]]){const bad=structuredClone(p);mutate(bad.snapshot);assert.throws(()=>map.translate(bad));}
 const bad=structuredClone(p);bad.snapshot.lastNumber=16;bad.snapshot.drawn=[16];assert.throws(()=>map.translate(bad));
 const stale=structuredClone(p);stale.serverTime=Date.now()-11000;assert.throws(()=>map.translate(stale));
});
test('pause, reconnect and restart restore without reveal or audio replay',()=>{
 let clock=Date.now();const p=packet(),map=new DuindorpProjection(B,{now:()=>clock});map.translate(p);commit(p,16);p.snapshot.hold='pause';assert.equal(map.translate(p).reveal,null);p.snapshot.hold=null;p.snapshot.version.game++;assert.equal(map.translate(p).reveal,null);
 clock+=3000;commit(p,31);assert.equal(map.translate(p).reveal,null);const restarted=new DuindorpProjection(B,{journal:structuredClone(map.journal),now:()=>clock});const q=restarted.translate(p);assert.equal(q.reveal,null);assert.equal(q.recovery,true);assert.equal(q.replayAudio,false);assert.deepEqual(q.snapshot.drawn,[16,31]);
});
async function fixture(t,{now=()=>Date.now()}={}){
 const dir=await makeStudioPrivateFixture('vlampie-v5-adapter-');let p,sidecar,fake;const received=[];let privatePresentation=null,sidecarClock=0;
 const server=createServer(async(req,res)=>{const a=[];for await(const c of req)a.push(c);const body=JSON.parse(Buffer.concat(a).toString());received.push({body,headers:req.headers});assert.equal(req.url,'/api/studio-3d/engine');assert.equal(req.headers.cookie,undefined);res.writeHead(200,{'Content-Type':'application/json'});p.serverTime=now();res.end(JSON.stringify(body.action==='presentation'?{...p,privatePresentation}:p));});
 t.after(async()=>{await fake?.close();await sidecar?.close();server.closeAllConnections();if(server.listening)await new Promise(ok=>server.close(ok));await rm(dir,{recursive:true,force:true});});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const b={...B,environment:'http://127.0.0.1:'+server.address().port};p=packet(b,now());
 const localTokenFile=join(dir,'native-token');sidecar=await startSidecar({origin:b.environment,environment:b.environment,gameId:b.gameId,engineId:b.engineId,generation:b.generation,allowLocalHttp:true,port:0,grantTokenFile:join(dir,'grant'),localTokenFile,sequenceFile:join(dir,'sidecar-seq')},{grantToken:'isolated-fake-grant-token-1234567890',localToken:'isolated-private-loopback-token-123456',now:()=>now()+sidecarClock});
 fake=await startFakeNative(b,{now});const config={...b,sidecarUrl:'http://127.0.0.1:'+sidecar.port+'/bridge',localTokenFile,journalFile:join(dir,'adapter-journal'),nativeDirectory:join(dir,'native')};
 return {p,b,dir,received,fake,config,expireNativeLease:()=>{sidecarClock+=11000;},setPrivateResult:value=>{privatePresentation=value;},adapter:await createAdapter(config,{now,nativeApply:fakeHttpApply(fake)})};
}
test('real loopback sidecar → adapter → simulated native: 1,15,16,31 exactly once, N31 last',async t=>{
 let clock=Date.now();
 const f=await fixture(t,{now:()=>clock});
 await f.adapter.step();
 let officialAnnouncements=0;
 for(const n of [1,15,16,31]){
  clock+=100;
  f.p.snapshot.scene='spin';f.p.snapshot.pending={number:n,token:'not-for-native'};
  const spinning=await f.adapter.step();
  assert.equal(spinning.presentation.reveal,null);
  assert.equal(spinning.presentation.snapshot.lastNumber,f.p.snapshot.drawn.at(-1)??null);
  clock+=100;
  delete f.p.snapshot.pending;f.p.snapshot.scene='drawing';commit(f.p,n);
  officialAnnouncements++;
  await f.adapter.step();await f.adapter.step();
 }
 assert.deepEqual(f.fake.native.state.drawn,[1,15,16,31]);assert.equal(f.fake.native.state.lastNumber,31);assert.equal(f.fake.native.state.letter,'N');assert.equal(f.fake.native.state.reveals.length,4);assert.equal(new Set(f.fake.native.state.reveals).size,4);assert.equal(f.fake.native.state.playedAudio,0);assert.equal(officialAnnouncements,4);assert.equal(f.adapter.status.applied,true);assert.equal(f.adapter.status.programme,'2d-not-verified');assert.equal(f.fake.native.state.cells.filter(c=>c.drawn).length,4);
 assert.deepEqual(f.received[0].body.capabilities.functions,[]);assert.ok(f.received.some(x=>x.body.build==='Duindorp-V22-SIMULATED-receiver'));
 const sequences=f.received.map(x=>x.body.sequence);assert.equal(new Set(sequences).size,sequences.length);assert.equal(f.received.every(x=>!Object.hasOwn(x.body,'proof')),true);
});
test('camera received and engine applied are separate; renderer never claims an OBS frame',async t=>{
 const f=await fixture(t);await f.adapter.step();const id=randomUUID();f.p.commands=[{id,sequence:1,type:'camera.take',payload:{camera:'ball',transition:'cut',durationMs:0},gameId:f.b.gameId,generation:f.b.generation,version:f.p.snapshot.version,createdAt:Date.now(),expiresAt:Date.now()+10000}];
 const applied=await f.adapter.step();assert.equal(applied.receipt.programmeConfirmed,false);assert.equal(f.fake.native.state.camera,'ball');
 const a=f.received.filter(x=>x.body.action==='ack').map(x=>x.body);assert.deepEqual(a.map(x=>x.status),['accepted','applied']);assert.deepEqual(a[1].observed,{camera:'ball'});assert.equal(a.some(x=>x.proof),false);
});
test('real V22 rig catalog has bounded controls and no invented door or game authority',()=>{
 const allowed=[['camera.prepare',{camera:'sea'}],['camera.framing',{camera:'host',framing:{offset:{x:12,y:-15,z:25},fov:36}}],['camera.take',{camera:'sign',transition:'blend',durationMs:100}],['camera.reset',{}],['light.preset',{preset:'sign-steady'}],['light.intensity',{value:.6}],['light.pulse',{}],['light.mode',{mode:'auto'}],['actor.action',{actor:'vlampie',action:'wave'}],['actor.look',{actor:'vlampie',target:'machine'}],['actor.expression',{actor:'vlampie',expression:'warm'}],['actor.caption',{actor:'vlampie',text:'Fictieve regietekst'}],['actor.stop',{actor:'vlampie'}],['decor.visibility',{target:'prize-display',visible:false}],['effect.play',{effect:'confetti'}],['scene.cue',{cue:'rules'}]];
 const moveId=randomUUID();allowed.push(['camera.move.prepare',{move:'grand-opening',moveId}],['camera.move.take',{move:'grand-opening',moveId,durationMs:30000}],...['pause','resume','cancel'].map(verb=>['camera.move.'+verb,{moveId}]));assert.deepEqual(new Set(allowed.map(([type])=>type)),new Set(NATIVE_TYPES));for(const [type,payload]of allowed)assert.deepEqual(validateNativeControl(type,payload),payload);
 for(const [type,payload]of [['guest.door',{state:'open'}],['actor.expression',{actor:'vlampie',expression:'unknown'}],['actor.action',{actor:'parent',action:'wave'}],['actor.look',{actor:'vlampie',target:'guest'}],['light.intensity',{value:1.01}],['light.intensity',{value:NaN}],['scene.cue',{cue:'winner'}],['effect.play',{effect:'local-draw'}],['actor.caption',{actor:'vlampie',text:'x'.repeat(501)}],['light.pulse',{number:75}]])assert.throws(()=>validateNativeControl(type,payload));
 assert.deepEqual(DUINDORP_CAPABILITIES.expressions.map(x=>x.id),['warm','proud','excited','calm']);assert.deepEqual(DUINDORP_CAPABILITIES.minigames,[]);assert.equal(DUINDORP_CAPABILITIES.actions.find(x=>x.id==='wave').label,'Zwaaien');
});
test('rig projection restores selected state without private context, action or effect replay',()=>{
 const p=packet();p.snapshot.presentationScene='opening';p.snapshot.currentCue={id:'opening-cue',type:'opening',parentEmail:'private@example.test'};p.snapshot.prize={title:'Hoofdprijs',model:'cup',sponsor:'Fictieve sponsor',address:'private-address'};
 p.snapshot.studio={light:{mode:'manual',preset:'sign-steady',intensity:.3,providerKey:'never'},actors:{vlampie:{look:'machine',caption:'Hallo!',action:'wave',parent:'private-parent'}},decor:{sign:false,'prize-display':true,'secret-door':true}};
 const q=new DuindorpProjection(B).translate(p);assert.equal(q.recovery,true);assert.equal(q.reveal,null);assert.deepEqual(q.snapshot.rig.light,{mode:'manual',preset:'sign-steady',intensity:.3});assert.equal(q.snapshot.rig.scene,'opening');assert.equal(q.snapshot.rig.actor.look,'machine');assert.equal(q.snapshot.rig.decor.sign,false);
 for(const privateText of ['private@example.test','private-address','private-parent','never','secret-door','wave'])assert.equal(JSON.stringify(q.snapshot.rig).includes(privateText),false);
 p.snapshot.result={id:randomUUID(),roundIndex:0,goalIndex:0,winner:{name:'Hidden winner'},acknowledged:false};assert.equal(new DuindorpProjection(B).translate(p).snapshot.rig.officialResult,undefined);
});
test('rig actions use authenticated command ACKs and repeated effect commands never execute twice',async t=>{
 const f=await fixture(t);await f.adapter.step();const id=randomUUID();f.p.commands=[{id,sequence:1,type:'effect.play',payload:{effect:'sparks'},gameId:f.b.gameId,generation:f.b.generation,version:f.p.snapshot.version,createdAt:Date.now(),expiresAt:Date.now()+10000}];
 await f.adapter.step();await f.adapter.step();assert.equal(f.fake.native.state.appliedControls.filter(x=>x.type==='effect.play').length,1);const applied=f.received.filter(x=>x.body.action==='ack'&&x.body.status==='applied');assert.equal(applied.length,1);assert.equal(applied[0].body.observed,undefined);assert.equal(applied[0].body.proof,undefined);assert.equal(f.fake.native.state.playedAudio,0);
});
test('a queued momentary rig cue is not replayed by a cold or delayed connection',()=>{
 let clock=Date.now();const p=packet(),map=new DuindorpProjection(B,{now:()=>clock});
 p.commands=[{id:randomUUID(),sequence:1,type:'effect.play',payload:{effect:'confetti'},gameId:B.gameId,generation:B.generation,version:p.snapshot.version,expiresAt:clock+10000}];
 assert.equal(map.translate(p).commands[0].recovered,true);
 p.commands[0].id=randomUUID();assert.equal(map.translate(p).commands[0].recovered,false);
 clock+=3000;p.serverTime=clock;p.commands[0].id=randomUUID();assert.equal(map.translate(p).commands[0].recovered,true);
});
test('wrong native number stops further presentation; no new platform request on retry',async t=>{
 const f=await fixture(t),map=new DuindorpProjection(f.b),p=map.translate(f.p),r=f.fake.native.apply(p);r.lastNumber=31;assert.throws(()=>validateNativeReceipt(r,p));
 const adapter=await createAdapter({...f.config,journalFile:join(f.dir,'mismatch-journal')},{nativeApply:async p=>({...f.fake.native.apply(p),lastNumber:31})});await assert.rejects(adapter.step(),/differs/);const count=f.received.length;await assert.rejects(adapter.step(),/stopped/);assert.equal(f.received.length,count);assert.equal(adapter.status.applied,false);
});
test('file receiver uses the exact production IPC shape and waits for application evidence',async t=>{
 const dir=await makeStudioPrivateFixture('vlampie-v5-files-');
 t.after(()=>rm(dir,{recursive:true,force:true}));
 let expired=false;
 const receive=await fileNativeReceiver(dir,{timeoutMs:1000,now:()=>expired?Date.now():0});
 const p=new DuindorpProjection(B).translate(packet());
 const fake=new FakeDuindorpNative(B);
 let applied=false;
 const pending=receive(p).then(result=>{applied=true;return result;});
 pending.catch(()=>{});
 const watchdog=setTimeout(()=>{expired=true;},20000);
 try{
  let input;
  while(!expired&&!input){
   try{input=JSON.parse(await readFile(join(dir,'platform-v5.json'),'utf8'));}
   catch(error){if(error.code!=='ENOENT')throw error;await new Promise(ok=>setTimeout(ok,25));}
  }
  assert.ok(input,'The native projection must reach the private IPC directory.');
  assert.equal(JSON.parse(await readFile(join(dir,'binding-v5.json'),'utf8')).gameId,B.gameId);
  assert.equal(applied,false);
  await writeFile(join(dir,'response-v5.json'),JSON.stringify(fake.apply(input)),{mode:0o600});
  const result=await pending;
  assert.equal(result.status,'applied');assert.equal(result.programmeConfirmed,false);
 }finally{
  expired=true;clearTimeout(watchdog);await pending.catch(()=>{});
 }
});
test('fake receiver binds loopback and rejects browser/cookie or missing authentication',async t=>{
 const f=await startFakeNative(B);t.after(()=>f.close());for(const headers of [{},{Authorization:'Bearer '+f.token,Origin:'https://foreign.example'},{Authorization:'Bearer '+f.token,Cookie:'session=private'}]){const r=await fetch('http://127.0.0.1:'+f.port+'/platform',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,401);}
});
test('Milo legacy sidecar packet remains unchanged; only the explicit Vlampie profile passes',()=>{
 const p=packet(),config={...B};delete p.snapshot.profile;delete p.snapshot.brandId;const original=nativePacket(p,config);assert.equal(Object.hasOwn(original.snapshot,'profile'),false);assert.equal(Object.hasOwn(original.snapshot,'brandId'),false);
 p.snapshot.profile='duindorp-v22';p.snapshot.brandId='vlampie';assert.equal(nativePacket(p,config).snapshot.profile,'duindorp-v22');p.snapshot.profile='other';assert.throws(()=>nativePacket(p,config));
 assert.ok(DUINDORP_CAPABILITIES.functions.some(x=>x.id==='camera.take'));assert.equal(DUINDORP_CAPABILITIES.functions.some(x=>['guest.door','camera.move'].includes(x.id)),false);
});

test('private winner envelope uses a dedicated request; generic poll, snapshot and recovery stay clean',async()=>{
 const p=packet(),r=randomUUID(),id=randomUUID(),a=randomUUID(),b=randomUUID();p.privatePresentation={version:1,id,profile:'duindorp-v22',gameId:B.gameId,resultId:r,roundIndex:0,goalIndex:0,epoch:p.snapshot.epoch,gameCode:'midnight',mode:'announcement',fallbackReason:'native_game_unavailable',entrants:[{id:a,label:'Jo',ticket:'A1',accountEmail:'private@example.test'},{id:b,label:'Jo',ticket:'A2'}],winnerId:b,seed:123,durationSeconds:30,preparedAt:Date.now(),providerKey:'never-forward'};
 assert.throws(()=>nativePacket(p,B),/dedicated/);
 const privatePacket=nativePacket(p,B,{requestAction:'presentation'});assert.equal(privatePacket.privatePresentation.winnerId,b);assert.equal(privatePacket.privatePresentation.entrants[0].accountEmail,undefined);assert.equal(privatePacket.privatePresentation.providerKey,undefined);
 const nativeProjection=new DuindorpProjection(B).translate(privatePacket);assert.equal(Object.hasOwn(nativeProjection,'privatePresentation'),false);assert.equal(JSON.stringify(nativeProjection).includes('private@example.test'),false);assert.equal(JSON.stringify(nativeProjection).includes(b),false);
 const wrong=structuredClone(p);wrong.privatePresentation.winnerId=randomUUID();assert.throws(()=>nativePacket(wrong,B,{requestAction:'presentation'}));
});
test('private preparation is off for the first-ball rehearsal and cannot claim a native minigame',async t=>{
 const f=await fixture(t);await f.adapter.step();const before=f.received.length;await assert.rejects(f.adapter.prepareResult(randomUUID()),/disabled/);assert.equal(f.received.length,before);assert.deepEqual(DUINDORP_CAPABILITIES.minigames,[]);
});
test('real V22 source guards local transports and keeps native application distinct from OBS proof',async()=>{
 const read=name=>readFile(new URL('../unreal/DuindorpV22/Source/DuindorpLive/'+name,import.meta.url),'utf8');const [cpp,inl,player,board]=await Promise.all(['V13Regie.cpp','VlampiePlatformV5.inl','V22Speler.inl','FBord.h'].map(read));
 assert.ok(cpp.indexOf('if(bPlatformV5){TickPlatformV5(Dt);return;}')<cpp.indexOf('if(V22){Tick22(Dt);return;}'));
 assert.match(cpp,/void Load\(FDict D\)[\s\S]*?if\(bPlatformV5\)return/);assert.match(cpp,/void PlayAudio\(float T\)[\s\S]*?if\(bPlatformV5\)return/);assert.match(player,/bool StartTracks\(float T\)[\s\S]*?if\(bPlatformV5\)return false/);
 assert.match(inl,/PlatformReplyV5\(true\)/);assert.match(inl,/programmeConfirmed[\s\S]*?false/);assert.match(inl,/Board\.Set\(Balls,!Recovery\)/);assert.match(inl,/if\(!Recovery&&Hold\.IsEmpty\(\)/);assert.match(inl,/if\(Source==TEXT\("2d"\)\)return true/);assert.match(inl,/Source!=TEXT\("3d"\).*VlampiePrivateBroadcastV5/);assert.match(inl,/mode.*Mode\).*Mode!=TEXT\("private-rehearsal"\)/);assert.match(board,/bool Set\(const TArray<int32>& Balls,bool bAnimate=true\)/);
});

function geometryFixture(frames){
 const parts=[];const i=n=>{const b=Buffer.alloc(4);b.writeInt32LE(n);parts.push(b);},f=n=>{const b=Buffer.alloc(4);b.writeFloatLE(n);parts.push(b);};
 [13009,30,frames,1,3,3].forEach(i);[1,.5,.1,0,0,0,.4,.3].forEach(f);
 [0,0,0,0,0,1, 1,0,0,0,0,1, 0,1,0,0,0,1].forEach(f);[0,1,2].forEach(i);
 for(let frame=0;frame<frames;frame++){[0,0,0,0,0,0].forEach(f);i(0);i(1);[0,0,0,0,0,0,1,1,1,1].forEach(f);i(-1);}return Buffer.concat(parts);
}
async function sourceFixture(directory){
 await mkdir(join(directory,'show'),{recursive:true,mode:0o700});const files=[];
 for(const name of ['regie.py','media22.py','control22.py','podium.js','machines.js','duels.js']){const raw=Buffer.from('SIMULATED SOURCE FIXTURE ONLY '+name);await writeFile(join(directory,'show',name),raw,{mode:0o600});files.push({path:'show/'+name,sha256:createHash('sha256').update(raw).digest('hex')});}
 await writeFile(join(directory,'source-v22.json'),JSON.stringify({version:1,profile:'duindorp-v22',sourceVersion:22,geometryOnly:true,localWinnerSelection:false,localAudio:false,files,games:V22_RESULT_GAMES.map(g=>g.id)}),{mode:0o600});
}
async function artifactFixture(directory,p){
 const spec=V22_RESULT_GAMES.find(g=>g.id===p.gameCode),bytes=geometryFixture((spec.seconds+22)*30),meta=inspectV22Geometry(bytes),target=join(directory,p.id);await mkdir(target,{recursive:true,mode:0o700});
 await writeFile(join(target,'geometry.bin'),bytes,{mode:0o600});await writeFile(join(target,'manifest.json'),JSON.stringify({version:1,profile:'duindorp-v22',sourceVersion:22,preparationHash:resultFingerprint(p),gameCode:p.gameCode,resultId:p.resultId,winnerId:p.winnerId,winnerIndex:p.entrants.findIndex(e=>e.id===p.winnerId),entrantOrderHash:resultEntrantOrderHash(p),seed:p.seed,localAudio:false,localWinnerSelection:false,durationSeconds:spec.seconds,totalSeconds:spec.seconds+22,title:'SIMULATED '+p.gameCode,rule:'Official result only',sha256:meta.sha256,objectCount:meta.objectCount}),{mode:0o600});return meta;
}
function privateFixture(f,gameCode='plingo',count=2){const entrants=Array.from({length:count},(_,i)=>({id:randomUUID(),label:'Fictief kind '+i,ticket:'TEST-'+i}));return {version:1,id:randomUUID(),profile:'duindorp-v22',gameId:f.b.gameId,resultId:randomUUID(),roundIndex:0,goalIndex:0,epoch:f.p.snapshot.epoch,gameCode,mode:'native',entrants,winnerId:entrants.at(-1).id,seed:123,durationSeconds:V22_RESULT_GAMES.find(g=>g.id===gameCode).seconds,preparedAt:Date.now()};}

test('seven V22 artifact routes preserve the official winner and enforce every capacity',async t=>{
 const dir=await makeStudioPrivateFixture('v22-private-artifacts-');t.after(()=>rm(dir,{recursive:true,force:true}));
 for(const game of V22_RESULT_GAMES){const f={b:B,p:packet()},raw=privateFixture(f,game.id,game.max),p=canonicalPrivateResult(raw,B,{roundIndex:0,goalIndex:0,epoch:raw.epoch});
  await artifactFixture(dir,p);const artifact=await loadResultArtifact(dir,p);assert.equal(artifact.frameCount,(game.seconds+22)*30);assert.equal(raw.winnerId,p.winnerId);
  for(const count of [1,game.max+1])assert.throws(()=>canonicalPrivateResult(privateFixture(f,game.id,count),B,{roundIndex:0,goalIndex:0,epoch:f.p.snapshot.epoch}),/capacity/);
  const changed={...p,winnerId:p.entrants[0].id};await assert.rejects(loadResultArtifact(dir,changed),/exact official result/);
 }
 const bad=geometryFixture(1);bad.writeFloatLE(NaN,24);assert.throws(()=>inspectV22Geometry(bad),/Nonfinite/);assert.throws(()=>inspectV22Geometry(Buffer.concat([geometryFixture(1),Buffer.from('extra')])),/trailing/);
});
test('missing or altered complete V22 source never advertises native games',async t=>{
 const dir=await makeStudioPrivateFixture('v22-source-');t.after(()=>rm(dir,{recursive:true,force:true}));assert.deepEqual(await resultSourceCapabilities(null),[]);await sourceFixture(dir);assert.equal((await resultSourceCapabilities(dir)).length,0,'Source hashes do not approve an integrated native rehearsal.');
 await writeFile(join(dir,'show','media22.py'),'changed',{mode:0o600});await assert.rejects(resultSourceCapabilities(dir),/hash differs/);
});
test('private geometry ACK precedes release; public reveal is once and restart restores an end still',async t=>{
 const clock=Date.now(),now=()=>clock,f=await fixture(t,{now}),source=join(f.dir,'source');await sourceFixture(source);const config={...f.config,allowPrivatePreparation:true,resultSourceDirectory:source,resultArtifactDirectory:join(f.config.nativeDirectory,'results')};
 const receive=async p=>{await mkdir(f.config.nativeDirectory,{recursive:true,mode:0o700});await writeFile(join(f.config.nativeDirectory,'private-result-v5.json'),JSON.stringify(p),{mode:0o600});return f.fake.native.prepareResult(p);};
 const options={now,nativeApply:fakeHttpApply(f.fake),nativePrepareResult:receive};const adapter=await createAdapter(config,options);await adapter.step();
 const raw=privateFixture(f),p=canonicalPrivateResult(raw,f.b,{roundIndex:0,goalIndex:0,epoch:raw.epoch});f.setPrivateResult(raw);await artifactFixture(config.resultArtifactDirectory,p);
 const prepared=await adapter.prepareResult(p.resultId);assert.equal(prepared.status,'loaded');assert.equal(prepared.visible,false);assert.equal(prepared.simulated,true);assert.equal(f.fake.native.state.result.visible,false);assert.equal(f.fake.native.state.playedAudio,0);
 const a=f.received.filter(x=>x.body.action==='presentation-ack').map(x=>x.body.status);assert.deepEqual(a,['accepted','applied']);
 const winner=p.entrants.at(-1);f.p.snapshot.result={id:p.resultId,roundIndex:0,goalIndex:0,minigame:p.gameCode,acknowledged:true,presenting:true,winner:{name:winner.label,ticket:winner.ticket},entrants:p.entrants.map(e=>({name:e.label,ticket:e.ticket}))};f.p.snapshot.version.game++;
 let step=await adapter.step();assert.equal(step.presentation.resultPresentation.mode,'start');assert.equal(f.fake.native.state.resultAnimations,1);step=await adapter.step();assert.equal(step.presentation.resultPresentation.mode,'continue');assert.equal(f.fake.native.state.resultAnimations,1);
 f.expireNativeLease();const restored=await createAdapter(config,options);step=await restored.step();assert.equal(step.presentation.resultPresentation.mode,'restore');await restored.step();assert.equal(f.fake.native.state.resultAnimations,1);assert.equal(f.fake.native.state.playedAudio,0);
});
test('pending private geometry keeps heartbeats alive and applies only after the actual artifact arrives',async t=>{
 const f=await fixture(t),source=join(f.dir,'source');await sourceFixture(source);const config={...f.config,allowPrivatePreparation:true,resultSourceDirectory:source,resultArtifactDirectory:join(f.config.nativeDirectory,'results')};
 const adapter=await createAdapter(config,{nativeApply:fakeHttpApply(f.fake),nativePrepareResult:p=>f.fake.native.prepareResult(p)});await adapter.step();
 const raw=privateFixture(f,'midnight',2),p=canonicalPrivateResult(raw,f.b,{roundIndex:0,goalIndex:0,epoch:raw.epoch});f.setPrivateResult(raw);
 assert.equal((await adapter.prepareResult(p.resultId)).status,'waiting-geometry');await adapter.step();assert.equal(f.received.filter(x=>x.body.action==='presentation-ack').length,1);assert.equal(f.fake.native.state.privateLoaded,undefined);
 await artifactFixture(config.resultArtifactDirectory,p);await adapter.step();assert.deepEqual(f.received.filter(x=>x.body.action==='presentation-ack').map(x=>x.body.status),['accepted','applied']);assert.equal(f.fake.native.state.result.visible,false);assert.equal(f.fake.native.state.resultAnimations,undefined);
});
test('a wrong native geometry receipt cannot become an applied server presentation',async t=>{
 const f=await fixture(t),source=join(f.dir,'source');await sourceFixture(source);const config={...f.config,allowPrivatePreparation:true,resultSourceDirectory:source,resultArtifactDirectory:join(f.config.nativeDirectory,'results')};
 const adapter=await createAdapter(config,{nativeApply:fakeHttpApply(f.fake),nativePrepareResult:p=>({...f.fake.native.prepareResult(p),geometrySha256:'0'.repeat(64)})});await adapter.step();
 const raw=privateFixture(f,'pusher'),p=canonicalPrivateResult(raw,f.b,{roundIndex:0,goalIndex:0,epoch:raw.epoch});f.setPrivateResult(raw);await artifactFixture(config.resultArtifactDirectory,p);
 assert.equal((await adapter.prepareResult(p.resultId)).status,'fallback-2d');assert.deepEqual(f.received.filter(x=>x.body.action==='presentation-ack').map(x=>x.body.status),['accepted','failed']);assert.equal(f.fake.native.state.result.visible,false);assert.equal(f.fake.native.state.resultAnimations,undefined);
});

test('prepared V5 presenter mouth follows only approved active program media and the current output meter',async()=>{
 const {studio3dProjection,initialStudioShow}=await import('../server/studio-3d-model.js'),gameId=randomUUID(),outputId=randomUUID(),now=Date.now(),scene={id:'welcome',type:'host',text:'Fictieve welkomsttekst',speakerId:'vlampie'},assetId='a'.repeat(64),cueId=randomUUID();
 const draft={sceneId:scene.id,revision:1,text:'Fictief gesproken fragment',voice:'vlampie-v22',speed:1,emotion:'warm',assetId,sourceKey:JSON.stringify([scene.id,scene.text,scene.speakerId,null])};draft.approval={binding:createHash('sha256').update(JSON.stringify([1,draft.sceneId,draft.text,draft.voice,draft.speed,draft.emotion,draft.assetId,draft.sourceKey])).digest('hex')};
 const g={id:gameId,brandId:'vlampie',studioProfile:'duindorp-v22',status:'running',plan:{blocks:[scene],patterns:[]},state:{blockIndex:0,roundIndex:0,goalIndex:0,epoch:randomUUID(),phase:'running',paused:false,drawn:[]},results:[],v5Presenter:{drafts:[draft]},vlampieV5Media:{version:1,assets:[{id:assetId,kind:'audio'}],programme:{activeCueId:cueId},queue:[{id:cueId,cueId:'voice-test',assetId,target:'program',status:'playing',requestedStatus:'playing',confirmed:true,presenterSceneId:scene.id,presenterDraftRevision:1,presenterBinding:draft.approval.binding,preparation:{id:randomUUID(),status:'ready',outputId,generation:3},outputBinding:{outputId,generation:3},observed:{state:'playing',outputId,generation:3,at:now}}]}};
 const state={producer:{id:randomUUID(),gameId,generation:3,until:now+7000},snapshot:{gameId,mouth:.99},routing:true,output:{id:outputId,generation:3,until:now+7000,at:now,seq:4,audioReady:true,meters:{voice:.42,music:.9}}},show=initialStudioShow(),project=(game=g,s=state)=>studio3dProjection(game,s,show,B.environment).audio;
 assert.deepEqual(project(),{owner:'existing-output',speaking:true,mouth:.42});
 const changes=[x=>x.vlampieV5Media.assets[0].kind='video',x=>x.vlampieV5Media.programme.activeCueId=randomUUID(),x=>x.vlampieV5Media.queue[0].target='preview',x=>x.vlampieV5Media.queue[0].confirmed=false,x=>x.vlampieV5Media.queue[0].status='queued',x=>x.vlampieV5Media.queue[0].requestedStatus='paused',x=>x.vlampieV5Media.queue[0].observed.state='ended',x=>x.vlampieV5Media.queue[0].observed.outputId=randomUUID(),x=>x.vlampieV5Media.queue[0].outputBinding.generation=2,x=>x.vlampieV5Media.queue[0].preparation.status='requested',x=>x.v5Presenter.drafts[0].approval=null,x=>x.v5Presenter.drafts[0].revision++,x=>x.v5Presenter.drafts[0].text='Changed without approval',x=>x.v5Presenter.drafts[0].speed=1.2,x=>x.v5Presenter.drafts[0].emotion='excited',x=>x.plan.blocks[0].text='Changed scene',x=>x.state.paused=true,x=>x.state.window={status:'open'}];
 for(const change of changes){const bad=structuredClone(g);change(bad);assert.deepEqual(project(bad),{owner:'existing-output',speaking:false,mouth:0});}
 for(const change of [x=>x.producer.gameId=randomUUID(),x=>x.producer.until=now-1,x=>x.output.until=now-1,x=>x.output.at=now-2000,x=>x.output.audioReady=false,x=>x.output.seq=0,x=>x.output.generation=2,x=>x.routing=false]){const bad=structuredClone(state);change(bad);assert.deepEqual(project(g,bad),{owner:'existing-output',speaking:false,mouth:0});}
 const music=structuredClone(g);delete music.vlampieV5Media.queue[0].presenterBinding;assert.deepEqual(project(music),{owner:'existing-output',speaking:false,mouth:0});const noMeter=structuredClone(state);delete noMeter.output.meters.voice;assert.equal(project(g,noMeter).mouth,0,'Never copy a regie-mouth fallback into prepared program speech.');
 const legacy={...g,studioProfile:undefined},legacyState=structuredClone(state);delete legacyState.output.at;legacyState.output.voiceAck={id:'legacy',status:'playing'};legacyState.voice={id:'legacy'};delete legacyState.output.meters.voice;assert.equal(project(legacy,legacyState).mouth,.99,'Existing Milo fallback stays unchanged.');
});

test('camera framing stays isolated in preview, is bounded and restores without a TAKE',async t=>{
 const framing={offset:{x:150,y:-150,z:0},fov:15};assert.deepEqual(validateNativeFraming(framing),framing);
 for(const value of [null,{}, {...framing,fov:101},{...framing,fov:NaN},{...framing,offset:{x:151,y:0,z:0}},{...framing,offset:{x:0,y:0,z:0,relative:true}},{...framing,token:'never'}])assert.throws(()=>validateNativeFraming(value));
 const f=await fixture(t);await f.adapter.step();
 const command=(type,payload)=>({id:randomUUID(),sequence:1,type,payload,gameId:f.b.gameId,generation:f.b.generation,version:f.p.snapshot.version,createdAt:Date.now(),expiresAt:Date.now()+10000});
 f.p.commands=[command('camera.framing',{camera:'host',framing})];await f.adapter.step();assert.equal(f.fake.native.state.camera,'wide');assert.equal(f.fake.native.state.framing,null);assert.equal(f.fake.native.state.preview,'host');assert.deepEqual(f.fake.native.state.previewFraming,framing);
 f.p.commands=[command('camera.take',{camera:'host',framing,transition:'cut',durationMs:0})];await f.adapter.step();assert.equal(f.fake.native.state.camera,'host');assert.deepEqual(f.fake.native.state.framing,framing);
 f.p.snapshot.programme={source:'2d',camera:'host',framing};f.p.snapshot.preview={camera:'board',framing:{offset:{x:0,y:10,z:30},fov:50}};f.p.commands=[];
 const restored=new DuindorpProjection(f.b).translate(f.p);assert.equal(restored.recovery,true);assert.equal(restored.reveal,null);assert.deepEqual(restored.snapshot.framing,framing);assert.equal(restored.snapshot.preview,'board');assert.equal(restored.snapshot.previewFraming.fov,50);
 assert.equal(restored.replayAudio,false);assert.equal(restored.programmeSource,'2d');
 f.p.commands=[command('camera.reset',{})];await f.adapter.step();assert.equal(f.fake.native.state.camera,'wide');assert.equal(f.fake.native.state.framing,null);
 const legacy=structuredClone(f.p);delete legacy.snapshot.profile;delete legacy.snapshot.brandId;const packetLegacy=nativePacket(legacy,f.b);assert.deepEqual(packetLegacy.snapshot.programme.framing,framing);assert.equal(packetLegacy.snapshot.preview.framing.fov,50);
});

test('native-reported protocol and functions bound capabilities across binary/adapter versions',()=>{
 assert.deepEqual(nativeCapabilities({}).functions,[]);assert.deepEqual(nativeCapabilities({controlProtocolVersion:1,supportedFunctions:['camera.framing']}).functions,[]);
 assert.deepEqual(nativeCapabilities({controlProtocolVersion:2,supportedFunctions:['camera.prepare','camera.take']}).functions.map(x=>x.id),['camera.prepare','camera.take']);
 const current=nativeCapabilities({controlProtocolVersion:2,supportedFunctions:['camera.prepare','camera.framing','camera.take','future.unimplemented']});assert.equal(current.functions.some(x=>x.id==='camera.framing'),true);assert.equal(current.functions.some(x=>x.id==='future.unimplemented'),false);
 assert.deepEqual(nativeCapabilities({controlProtocolVersion:2,supportedFunctions:['camera.framing','camera.framing']}).functions,[]);
 assert.deepEqual(nativeCapabilities({controlProtocolVersion:2,supportedFunctions:[null]}).functions,[]);
});
test('a new adapter paired to a legacy native receipt never advertises framing support',async t=>{
 const f=await fixture(t);const adapter=await createAdapter({...f.config,journalFile:join(f.dir,'legacy-native-journal')},{nativeApply:async p=>{const r=f.fake.native.apply(p);delete r.supportedFunctions;delete r.controlProtocolVersion;return r;}});
 await adapter.step();await adapter.step();const heartbeat=f.received.filter(x=>x.body.action==='heartbeat').at(-1).body;assert.deepEqual(heartbeat.capabilities.functions,[]);assert.equal(heartbeat.capabilities.minigames.length,0);
});

test('native rig simulation also fails momentary actions closed during every canonical hold',()=>{
 for(const hold of ['pause','call','bingo-window','result','minigame','cancelled','ended'])for(const [type,payload]of [['actor.action',{actor:'vlampie',action:'wave'}],['effect.play',{effect:'confetti'}],['light.pulse',{}],['scene.cue',{cue:'opening'}]]){
  const p=packet(),map=new DuindorpProjection(B),native=new FakeDuindorpNative(B);native.apply(map.translate(p));p.snapshot.hold=hold;
  p.commands=[{id:randomUUID(),sequence:1,type,payload,gameId:B.gameId,generation:B.generation,version:p.snapshot.version,expiresAt:Date.now()+10000}];const r=native.apply(map.translate(p));assert.equal(r.commands[0].status,'failed');assert.equal(native.state.playedAudio,0);
 }
});
test('native command deduplication rejects a repeated effect even before the adapter marks recovery',()=>{
 const p=packet(),map=new DuindorpProjection(B),native=new FakeDuindorpNative(B);native.apply(map.translate(p));p.commands=[{id:randomUUID(),sequence:1,type:'effect.play',payload:{effect:'sparks'},gameId:B.gameId,generation:B.generation,version:p.snapshot.version,expiresAt:Date.now()+10000}];
 assert.equal(native.apply(map.translate(p)).commands[0].status,'applied');assert.equal(native.apply(map.translate(p)).commands[0].status,'failed');assert.equal(native.state.appliedControls.filter(x=>x.type==='effect.play').length,1);
});

test('Grand camera commands and snapshots are bounded and their native capabilities need protocol three',()=>{
 const moveId=randomUUID();
 for(const [move,durationMs]of Object.entries(NATIVE_MOVES)){
  assert.deepEqual(validateNativeControl('camera.move.prepare',{moveId,move}),{moveId,move});
  assert.deepEqual(validateNativeControl('camera.move.take',{moveId,move,durationMs}),{moveId,move,durationMs});
  for(const verb of ['pause','resume','cancel'])assert.deepEqual(validateNativeControl('camera.move.'+verb,{moveId}),{moveId});
  assert.throws(()=>validateNativeControl('camera.move.take',{moveId,move,durationMs:durationMs+1}));
  const preview={id:moveId,move,positionMs:0,durationMs},running={...preview,status:'paused',positionMs:2500,pauseReason:'show-hold'};
  assert.deepEqual(validateNativeMove(preview,{preview:true}),preview);assert.deepEqual(validateNativeMove(running),running);
  for(const bad of [{...running,positionMs:durationMs+1},{...running,id:'wrong'},{...running,status:'auto-resume'},{...running,localClock:true}])assert.throws(()=>validateNativeMove(bad));
 }
 const supportedMoves=Object.entries(NATIVE_MOVES).map(([id,durationMs])=>({id,durationMs})),supportedFunctions=NATIVE_TYPES;
 assert.deepEqual(nativeCapabilities({controlProtocolVersion:2,supportedMoves,supportedFunctions}).moves,[]);assert.equal(nativeCapabilities({controlProtocolVersion:2,supportedMoves,supportedFunctions}).functions.some(x=>x.id.startsWith('camera.move.')),false);
 assert.equal(nativeCapabilities({controlProtocolVersion:3,supportedMoves,supportedFunctions}).moves.length,3);assert.deepEqual(nativeCapabilities({controlProtocolVersion:3,supportedMoves:[{id:'grand-opening',durationMs:1}],supportedFunctions}).moves,[]);
 const p=packet(),map=new DuindorpProjection(B);map.translate(p);p.snapshot.preview.move={id:moveId,move:'grand-opening',positionMs:0,durationMs:30000};p.snapshot.cameraMove={...p.snapshot.preview.move,status:'paused',positionMs:9000};
 const projected=map.translate(p);assert.equal(projected.snapshot.camera,'wide');assert.deepEqual(projected.snapshot.previewMove,p.snapshot.preview.move);assert.deepEqual(projected.snapshot.cameraMove,p.snapshot.cameraMove);assert.equal(projected.reveal,null);
 const recovered=new DuindorpProjection(B).translate(p);assert.equal(recovered.recovery,true);assert.equal(recovered.snapshot.cameraMove.positionMs,9000);assert.equal(recovered.snapshot.cameraMove.status,'paused');assert.equal(recovered.replayAudio,false);
});

test('private 3D broadcast needs a separate opt-in and exact unexpired show/engine permission',()=>{
 const p=packet(),permission={version:1,id:randomUUID(),gameId:B.gameId,engineId:B.engineId,generation:B.generation,mode:'private-rehearsal',expiresAt:Date.now()+60000};
 p.snapshot.privateBroadcast=permission;p.snapshot.programme.source='3d';assert.throws(()=>new DuindorpProjection(B).translate(p),/Private broadcast/);
 const configured={...B,allowPrivateBroadcast:true},result=new DuindorpProjection(configured).translate(p);assert.deepEqual({...result.privateBroadcast,expiresAt:permission.expiresAt},permission);assert.equal(result.privateBroadcast.expiresAt,result.expiresAt);assert.equal(result.programmeSource,'3d');assert.equal(result.replayAudio,false);
 for(const change of [x=>x.gameId=randomUUID(),x=>x.engineId=randomUUID(),x=>x.generation++,x=>x.expiresAt=Date.now()-1,x=>x.expiresAt=p.grant.expiresAt+1,x=>x.mode='public',x=>x.providerKey='never-copy']){const bad=structuredClone(p);change(bad.snapshot.privateBroadcast);assert.throws(()=>new DuindorpProjection(configured).translate(bad));}
 delete p.snapshot.privateBroadcast;assert.throws(()=>new DuindorpProjection(configured).translate(p));p.snapshot.programme.source='2d';assert.equal(new DuindorpProjection(configured).translate(p).programmeSource,'2d');
});
test('a multi-hour server broadcast grant is narrowed to the native packet lifetime, never extended or stripped of binding',()=>{let clock=Date.now();const p=packet();p.serverTime=clock;p.grant.expiresAt=clock+8*3600000;p.snapshot.privateBroadcast={version:1,id:randomUUID(),gameId:B.gameId,engineId:B.engineId,generation:B.generation,mode:'private-rehearsal',expiresAt:clock+4*3600000};p.snapshot.programme.source='3d';const projection=new DuindorpProjection({...B,allowPrivateBroadcast:true},{now:()=>clock}),q=projection.translate(p);assert.equal(q.privateBroadcast.expiresAt,clock+10000);assert.equal(q.privateBroadcast.expiresAt,q.expiresAt);assert.deepEqual({...q.privateBroadcast,expiresAt:p.snapshot.privateBroadcast.expiresAt},p.snapshot.privateBroadcast);p.snapshot.privateBroadcast.expiresAt=clock+750;const short=projection.translate(p);assert.equal(short.privateBroadcast.expiresAt,clock+750);p.snapshot.privateBroadcast.expiresAt=clock;assert.throws(()=>projection.translate(p),/expired/);});

test('a source-only rehearsal catalog never changes approved game availability',()=>{
 const receipt={resultProtocolVersion:1,supportedResultGames:V22_RESULT_GAMES.map(g=>g.id),nativeBuildSha256:'a'.repeat(64)},rehearsalMinigames=V22_RESULT_GAMES.map(g=>({id:g.id,label:g.id}));
 const ready=nativeCapabilities(receipt,{rehearsalMinigames});assert.equal(ready.rehearsalMinigames.length,7);assert.deepEqual(ready.minigames,[]);
 assert.deepEqual(nativeCapabilities({...receipt,simulated:true},{rehearsalMinigames}).rehearsalMinigames,[]);assert.deepEqual(nativeCapabilities({...receipt,resultProtocolVersion:0},{rehearsalMinigames}).rehearsalMinigames,[]);assert.deepEqual(nativeCapabilities({...receipt,nativeBuildSha256:null},{rehearsalMinigames}).rehearsalMinigames,[]);
});

/** No sockets or UDP: explicit protocol simulation, never an actual native claim. */
async function recoveryFixture(t){
 const dir=await makeStudioPrivateFixture('v5-native-recovery-');t.after(()=>rm(dir,{recursive:true,force:true}));let clock=Date.now(),offline=false,native=new FakeDuindorpNative(B,{now:()=>clock}),captureId=randomUUID(),privatePresentation=null,totalAnimations=0;const received=[],deliveries=[],privateDeliveries=[];
 const source=join(dir,'source'),nativeDirectory=join(dir,'native');await sourceFixture(source);await mkdir(nativeDirectory,{mode:0o700});const localTokenFile=join(dir,'token');await writeFile(localTokenFile,'simulation-only-private-native-token-1234567890',{mode:0o600});const p=packet(),grantExpiry=clock+3600000,config={...B,localTokenFile,nativeDirectory,journalFile:join(dir,'journal'),allowPrivatePreparation:true,resultSourceDirectory:source,resultArtifactDirectory:join(nativeDirectory,'results')};
 const options={now:()=>clock,fetchImpl:async(_url,request)=>{const body=JSON.parse(request.body);received.push(body);p.serverTime=clock;p.grant.expiresAt=grantExpiry;return new Response(JSON.stringify(body.action==='presentation'?{...p,privatePresentation}:p));},nativeApply:async q=>{deliveries.push(structuredClone(q));if(offline)throw Object.assign(Error('SIMULATED native startup wait'),{retryableNative:true});const previous=native.state.resultAnimations||0,r=native.apply(q);totalAnimations+=(native.state.resultAnimations||0)-previous;return {...r,captureId,resultState:{loaded:!!native.prepared,presentationId:native.prepared?.privateResult.id||''}};},nativePrepareResult:async q=>{privateDeliveries.push(structuredClone(q));await writeFile(join(nativeDirectory,'private-result-v5.json'),JSON.stringify(q),{mode:0o600});if(offline)throw Object.assign(Error('SIMULATED private native startup wait'),{retryableNative:true});return native.prepareResult(q);}};
 const adapter=await createAdapter(config,options);return {p,config,dir,adapter,received,deliveries,privateDeliveries,get native(){return native;},get animations(){return totalAnimations;},get clock(){return clock;},advance(ms){clock+=ms;},offline(value){offline=value;},restart(){captureId=randomUUID();native=new FakeDuindorpNative(B,{now:()=>clock});},setPrivate(value){privatePresentation=value;}};
}
test('native six-minute cold start uses bounded backoff until the same grant expires, without replay or lease claims',async t=>{
 const f=await recoveryFixture(t);await f.adapter.step();const commandId=randomUUID();f.p.commands=[{id:commandId,sequence:1,type:'effect.play',payload:{effect:'sparks'},gameId:B.gameId,generation:B.generation,version:{...f.p.snapshot.version},createdAt:f.clock,expiresAt:f.clock+600000}];f.offline(true);
 let result=await f.adapter.step();assert.equal(result.status.waitingNative,true);assert.equal(result.status.applied,false);const requests=f.received.length;result=await f.adapter.step();assert.equal(f.received.length,requests,'backoff does not hot-loop the authenticated endpoint');assert.ok(result.status.retryAfterMs>0);
 for(let i=0;i<90;i++){f.advance(4000);result=await f.adapter.step();assert.equal(result.status.waitingNative,true);assert.ok(result.status.retryAfterMs<=4000);}
 f.p.snapshot.hold='pause';commit(f.p,31);f.offline(false);f.advance(4000);result=await f.adapter.step();assert.equal(result.presentation.recovery,true);assert.equal(result.presentation.reveal,null);assert.equal(result.presentation.commands[0].recovered,true);assert.equal(result.presentation.snapshot.hold,'pause');assert.equal(result.presentation.programmeSource,'2d');assert.deepEqual(f.native.state.drawn,[31]);assert.equal(f.native.state.reveals.length,0);assert.equal(f.native.state.appliedControls?.length||0,0);assert.equal(f.native.state.playedAudio,0);assert.equal(result.status.recoveryRequired,true);
 assert.ok(f.received.every(body=>!['claim','takeover','source-take','resume-draw'].includes(body.action)));assert.ok(f.received.filter(b=>b.action==='heartbeat').slice(-2,-1).every(b=>b.capabilities.functions.length===0));
 f.offline(true);await f.adapter.step();f.advance(3600000);const before=f.received.length;await assert.rejects(f.adapter.step(),/grant expired/);assert.equal(f.received.length,before);
});
test('UE-only capture change reloads the same released artifact and restores an end still without a second animation',async t=>{
 const f=await recoveryFixture(t);await f.adapter.step();const raw=privateFixture({b:B,p:f.p},'midnight'),p=canonicalPrivateResult(raw,B,{roundIndex:0,goalIndex:0,epoch:raw.epoch});f.setPrivate(raw);await artifactFixture(f.config.resultArtifactDirectory,p);await f.adapter.prepareResult(p.resultId);const canonicalHash=f.privateDeliveries[0].artifact.preparationHash;
 const winner=p.entrants.at(-1);f.p.snapshot.result={id:p.resultId,roundIndex:0,goalIndex:0,minigame:p.gameCode,acknowledged:true,presenting:true,winner:{name:winner.label,ticket:winner.ticket},entrants:p.entrants.map(e=>({name:e.label,ticket:e.ticket}))};f.p.snapshot.version.game++;
 await f.adapter.step();assert.equal(f.animations,1);await f.adapter.step();f.restart();await f.adapter.step();assert.equal(f.privateDeliveries.length,2);assert.equal(f.privateDeliveries[1].privateResult.id,p.id);assert.equal(f.privateDeliveries[1].artifact.preparationHash,canonicalHash);assert.equal(f.privateDeliveries[1].artifact.sha256,f.privateDeliveries[0].artifact.sha256);const restored=await f.adapter.step();assert.equal(restored.presentation.resultPresentation.mode,'restore');assert.equal(restored.receipt.programmeConfirmed,false);assert.equal(f.native.state.result.mode,'restore');assert.equal(f.native.state.result.winnerId,p.winnerId);assert.equal(f.animations,1);assert.equal(f.native.state.playedAudio,0);assert.equal(restored.status.recoveryRequired,true);
 assert.deepEqual(f.received.filter(b=>b.action==='presentation-ack').map(b=>b.status),['accepted','applied']);
});
test('hidden preparation survives a process restart only after the server reconfirms the identical private canonical result',async t=>{
 const f=await recoveryFixture(t);await f.adapter.step();const raw=privateFixture({b:B,p:f.p},'midnight'),p=canonicalPrivateResult(raw,B,{roundIndex:0,goalIndex:0,epoch:raw.epoch});f.setPrivate(raw);await artifactFixture(f.config.resultArtifactDirectory,p);await f.adapter.prepareResult(p.resultId);f.p.snapshot.hold='result';f.restart();let result=await f.adapter.step();assert.equal(result.presentation.resultPresentation,undefined);assert.equal(f.native.state.result.visible,false);assert.equal(f.privateDeliveries.length,2);assert.equal(f.privateDeliveries[1].privateResult.winnerId,p.winnerId);assert.equal(f.animations,0);assert.equal(result.presentation.snapshot.hold,'result');
 f.setPrivate({...raw,seed:raw.seed+1});f.restart();const count=f.privateDeliveries.length;await assert.rejects(f.adapter.step(),/same hidden preparation/);assert.equal(f.privateDeliveries.length,count);assert.equal(f.native.state.privateLoaded,undefined);assert.equal(f.native.state.playedAudio,0);assert.equal(f.adapter.status.applied,false);
});
test('explicit duplicate hook uses the original start cue once through the normal writer and preserves the synthetic end frame',async t=>{
 const b={gameId:'e3a59cb6-f6f5-4a92-aad8-24561316915c',environment:'https://milo-staging.dgwebservices.nl',engineId:randomUUID(),generation:1},dir=await makeStudioPrivateFixture('v5-duplicate-protocol-SIMULATED-');t.after(()=>rm(dir,{recursive:true,force:true}));
 const nativeDirectory=join(dir,'native'),source=join(dir,'source'),tokenFile=join(dir,'token');await mkdir(nativeDirectory,{mode:0o700});await sourceFixture(source);await writeFile(tokenFile,'SIMULATED-private-adapter-token-1234567890',{mode:0o600});const clock=Date.now(),now=()=>clock,p=packet(b,clock),native=new FakeDuindorpNative(b,{now}),captureId=randomUUID(),deliveries=[];let privatePresentation,atEnd=false;
 const config={...b,localTokenFile:tokenFile,nativeDirectory,journalFile:join(dir,'journal'),allowPrivatePreparation:true,allowPrivateBroadcast:true,allowDuplicateResultProbe:true,duplicateResultRequestFile:join(nativeDirectory,'duplicate-result-request-v5.json'),resultSourceDirectory:source,resultArtifactDirectory:join(nativeDirectory,'results')};
 const adapter=await createAdapter(config,{now,fetchImpl:async(_url,request)=>{const body=JSON.parse(request.body);p.serverTime=clock;return Response.json(body.action==='presentation'?{...p,privatePresentation}:p);},nativeApply:async q=>{deliveries.push(structuredClone(q));const r=native.apply(q),prepared=native.prepared;return {...r,simulated:false,controlProtocolVersion:3,captureId,nativeBuildSha256:'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0',programmeSource:'2d',resultState:prepared?{loaded:true,released:!!native.state.result.visible,presentationId:prepared.privateResult.id,resultId:prepared.privateResult.resultId,preparationHash:prepared.artifact.preparationHash,geometrySha256:prepared.artifact.sha256,frameCount:prepared.artifact.frameCount,frame:atEnd?prepared.artifact.frameCount-1:0,visible:!!native.state.result.visible,visibleMeshes:atEnd?0:1}:{loaded:false}};},nativePrepareResult:async q=>{await writeFile(join(nativeDirectory,'private-result-v5.json'),JSON.stringify(q),{mode:0o600});return native.prepareResult(q);}});
 await adapter.step();privatePresentation=privateFixture({b,p},'midnight');const canonical=canonicalPrivateResult(privatePresentation,b,{roundIndex:0,goalIndex:0,epoch:p.snapshot.epoch});await artifactFixture(config.resultArtifactDirectory,canonical);await adapter.prepareResult(canonical.resultId);const winner=canonical.entrants.at(-1);p.snapshot.result={id:canonical.resultId,roundIndex:0,goalIndex:0,minigame:'midnight',acknowledged:true,presenting:true,winner:{name:winner.label,ticket:winner.ticket},entrants:canonical.entrants.map(e=>({name:e.label,ticket:e.ticket}))};p.snapshot.version.game++;
 await adapter.step();let journal=JSON.parse(await readFile(config.journalFile));const original=journal.results[canonical.id].originalPlay;assert.equal(original.cue.mode,'start');assert.ok(original.acceptedAt);assert.equal(native.state.resultAnimations,1);
 atEnd=true;p.snapshot.hold='pause';p.snapshot.version.game++;await adapter.step();const latest=deliveries.at(-1),request={version:1,id:randomUUID(),gameId:b.gameId,engineId:b.engineId,generation:1,epoch:p.snapshot.epoch,sessionId:latest.sessionId,captureId,presentationId:canonical.id,resultId:canonical.resultId,preparationHash:resultFingerprint(canonical),manifestSha256:original.manifestSha256,originalCueSha256:original.cueSha256,preparedBodySha256:original.preparedBodySha256,expiresAt:clock+5000};await writeFile(config.duplicateResultRequestFile,JSON.stringify(request),{mode:0o600});
 const count=deliveries.length;await adapter.step();assert.equal(deliveries.length,count+2,'normal projection plus exactly one requested duplicate');const duplicate=deliveries.at(-1);assert.deepEqual(duplicate.resultPresentation,original.cue);assert.equal(duplicateDigest(duplicate.resultPresentation),original.cueSha256);assert.ok(duplicate.sequence>deliveries.at(-2).sequence);assert.equal(duplicate.programmeSource,'2d');assert.equal(duplicate.snapshot.hold,'pause');assert.equal(duplicate.reveal,null);assert.deepEqual(duplicate.commands,[]);assert.equal(native.state.resultAnimations,1);
 journal=JSON.parse(await readFile(config.journalFile));const proof=journal.results[canonical.id].duplicateProbe;assert.equal(proof.status,'applied');assert.equal(proof.mode,'start');assert.equal(proof.before.frame,proof.after.frame);assert.equal(proof.after.visibleMeshes,0);assert.equal(proof.originalCueReused,true);const beforeRepeat=deliveries.length;await adapter.step();assert.equal(deliveries.length,beforeRepeat+1,'same request cannot trigger a second duplicate');assert.equal(native.state.resultAnimations,1);
 // This unit fixture forges only the receipt shape inside a local simulation; no actual native/GPU proof is claimed.
});
test('file IPC timeout is recoverable waiting; explicit native rejection remains fatal',async t=>{
 const dir=await makeStudioPrivateFixture('v5-native-wait-');t.after(()=>rm(dir,{recursive:true,force:true}));const receive=await fileNativeReceiver(dir,{timeoutMs:20}),privateReceive=await filePrivateResultReceiver(dir,{timeoutMs:20}),p=new DuindorpProjection(B).translate(packet());await assert.rejects(receive(p),error=>error.retryableNative===true);await assert.rejects(privateReceive({sessionId:p.sessionId,sequence:100}),error=>error.retryableNative===true);await writeFile(join(dir,'response-v5.json'),JSON.stringify({sessionId:p.sessionId,sequence:p.sequence,status:'failed'}),{mode:0o600});await assert.rejects(receive(p),error=>!error.retryableNative);
});
test('Windows native IPC rejects an existing broad directory even when files would not inherit its ACE', {skip: process.platform!=='win32'}, async t=>{
 const dir=await makeStudioPrivateFixture('v5-native-broad-');t.after(()=>rm(dir,{recursive:true,force:true}));
 await grantFixtureEveryoneRead(dir);
 await assert.rejects(fileNativeReceiver(dir),/broad or untrusted Windows ACL/);
 await assert.rejects(filePrivateResultReceiver(dir),/broad or untrusted Windows ACL/);
});
test('a private-load timeout preserves the accepted canonical preparation and retries only the identical hidden artifact',async t=>{
 const f=await recoveryFixture(t);await f.adapter.step();const raw=privateFixture({b:B,p:f.p},'midnight'),p=canonicalPrivateResult(raw,B,{roundIndex:0,goalIndex:0,epoch:raw.epoch});f.setPrivate(raw);await artifactFixture(f.config.resultArtifactDirectory,p);f.offline(true);const waiting=await f.adapter.prepareResult(p.resultId);assert.equal(waiting.status,'waiting-native');assert.equal(f.adapter.status.applied,false);assert.equal(f.adapter.status.waitingNative,true);assert.deepEqual(f.received.filter(b=>b.action==='presentation-ack').map(b=>b.status),['accepted']);f.offline(false);f.advance(4000);await f.adapter.step();assert.equal(f.privateDeliveries.length,2);assert.equal(f.privateDeliveries[1].artifact.preparationHash,f.privateDeliveries[0].artifact.preparationHash);assert.equal(f.native.state.result.visible,false);assert.equal(f.animations,0);assert.deepEqual(f.received.filter(b=>b.action==='presentation-ack').map(b=>b.status),['accepted','applied']);
});
test('the actual adapter CLI stays alive through missing IPC and resumes only snapshot delivery when a simulated receiver appears',async t=>{
 const f=await fixture(t);await mkdir(f.config.nativeDirectory,{recursive:true,mode:0o700});const path=join(f.dir,'cli-config.json');await writeFile(path,JSON.stringify({...f.config,nativeTimeoutMs:500,pollMs:100}),{mode:0o600});const child=spawn(process.execPath,[fileURLToPath(new URL('../scripts/vlampie-v5/adapter.mjs',import.meta.url)),path],{stdio:['ignore','pipe','pipe'],windowsHide:true}),closed=new Promise(resolve=>child.once('close',resolve));let stderr='',writer,writing=false,lastSequence=0;child.stderr.on('data',chunk=>{stderr+=chunk;});t.after(async()=>{clearInterval(writer);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');await closed;});await once(child,'spawn');
 const until=Date.now()+10000;let journal;while(Date.now()<until&&child.exitCode===null){try{journal=JSON.parse(await readFile(f.config.journalFile,'utf8'));if(journal.runtime?.waitingNative)break;}catch(error){if(error.code!=='ENOENT')throw error;}await new Promise(r=>setTimeout(r,25));}assert.equal(journal?.runtime?.waitingNative,true,stderr);assert.equal(child.exitCode,null,'missing native IPC did not terminate the CLI');
 writer=setInterval(async()=>{if(writing)return;writing=true;try{const p=JSON.parse(await readFile(join(f.config.nativeDirectory,'platform-v5.json'),'utf8'));if(p.sequence>lastSequence){lastSequence=p.sequence;await writeFile(join(f.config.nativeDirectory,'response-v5.json'),JSON.stringify(f.fake.native.apply(p)),{mode:0o600});}}catch{}finally{writing=false;}},25);
 const recoverUntil=Date.now()+5000;while(Date.now()<recoverUntil){journal=JSON.parse(await readFile(f.config.journalFile,'utf8'));if(journal.runtime?.waitingNative===false)break;await new Promise(r=>setTimeout(r,25));}assert.equal(journal.runtime.waitingNative,false);assert.equal(journal.runtime.recoveryRequired,true);assert.equal(f.fake.native.state.playedAudio,0);assert.equal(f.fake.native.state.reveals.length,0);assert.equal(stderr,'');
});
