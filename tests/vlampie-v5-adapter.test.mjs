import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {DuindorpProjection,createAdapter,fileNativeReceiver,validateNativeReceipt,DUINDORP_CAPABILITIES} from '../scripts/vlampie-v5/adapter.mjs';
import {FakeDuindorpNative,startFakeNative,fakeHttpApply} from '../scripts/vlampie-v5/fake-native.mjs';
import {startSidecar,nativePacket} from '../scripts/studio-3d/sidecar.mjs';
const B={gameId:'10000000-0000-4000-8000-000000000001',engineId:'10000000-0000-4000-8000-000000000002',generation:3,environment:'https://staging.example.test'};
function packet(b=B){const now=Date.now();return {version:1,gameId:b.gameId,environment:b.environment,generation:b.generation,serverTime:now,grant:{role:'engine',expiresAt:now+3600000},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:b.gameId,environment:b.environment,generation:b.generation,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[],lastNumber:null,commitId:null,phase:'playing',hold:null,scene:'drawing',programme:{source:'2d',camera:'wide'},preview:{camera:null},audio:{owner:'existing-output',speaking:false,mouth:0},replayEffects:false},commands:[]};}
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
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'vlampie-v5-adapter-'));let p;const received=[];
 const server=createServer(async(req,res)=>{const a=[];for await(const c of req)a.push(c);const body=JSON.parse(Buffer.concat(a).toString());received.push({body,headers:req.headers});assert.equal(req.url,'/api/studio-3d/engine');assert.equal(req.headers.cookie,undefined);res.writeHead(200,{'Content-Type':'application/json'});p.serverTime=Date.now();res.end(JSON.stringify(p));});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const b={...B,environment:'http://127.0.0.1:'+server.address().port};p=packet(b);
 const localTokenFile=join(dir,'native-token'),sidecar=await startSidecar({origin:b.environment,environment:b.environment,gameId:b.gameId,engineId:b.engineId,generation:b.generation,allowLocalHttp:true,port:0,grantTokenFile:join(dir,'grant'),localTokenFile,sequenceFile:join(dir,'sidecar-seq')},{grantToken:'isolated-fake-grant-token-1234567890',localToken:'isolated-private-loopback-token-123456'});
 const fake=await startFakeNative(b);const config={...b,sidecarUrl:'http://127.0.0.1:'+sidecar.port+'/bridge',localTokenFile,journalFile:join(dir,'adapter-journal'),nativeDirectory:join(dir,'native')};
 t.after(async()=>{await fake.close();await sidecar.close();server.closeAllConnections();await new Promise(ok=>server.close(ok));await rm(dir,{recursive:true,force:true});});
 return {p,b,dir,received,fake,config,adapter:await createAdapter(config,{nativeApply:fakeHttpApply(fake)})};
}
test('real loopback sidecar → adapter → simulated native: 1,15,16,31 exactly once, N31 last',async t=>{
 const f=await fixture(t);await f.adapter.step();let officialAnnouncements=0;
 for(const n of [1,15,16,31]){f.p.snapshot.scene='spin';f.p.snapshot.pending={number:n,token:'not-for-native'};let x=await f.adapter.step();assert.equal(x.presentation.reveal,null);assert.equal(x.presentation.snapshot.lastNumber,f.p.snapshot.drawn.at(-1)??null);delete f.p.snapshot.pending;f.p.snapshot.scene='drawing';commit(f.p,n);officialAnnouncements++;await f.adapter.step();await f.adapter.step();}
 assert.deepEqual(f.fake.native.state.drawn,[1,15,16,31]);assert.equal(f.fake.native.state.lastNumber,31);assert.equal(f.fake.native.state.letter,'N');assert.equal(f.fake.native.state.reveals.length,4);assert.equal(new Set(f.fake.native.state.reveals).size,4);assert.equal(f.fake.native.state.playedAudio,0);assert.equal(officialAnnouncements,4);assert.equal(f.adapter.status.applied,true);assert.equal(f.adapter.status.programme,'2d-not-verified');assert.equal(f.fake.native.state.cells.filter(c=>c.drawn).length,4);
 assert.deepEqual(f.received[0].body.capabilities.functions,[]);assert.ok(f.received.some(x=>x.body.build==='Duindorp-V22-SIMULATED-receiver'));
 const sequences=f.received.map(x=>x.body.sequence);assert.equal(new Set(sequences).size,sequences.length);assert.equal(f.received.every(x=>!Object.hasOwn(x.body,'proof')),true);
});
test('camera received and engine applied are separate; renderer never claims an OBS frame',async t=>{
 const f=await fixture(t);await f.adapter.step();const id=randomUUID();f.p.commands=[{id,sequence:1,type:'camera.take',payload:{camera:'ball',transition:'cut',durationMs:0},gameId:f.b.gameId,generation:f.b.generation,version:f.p.snapshot.version,createdAt:Date.now(),expiresAt:Date.now()+10000}];
 const applied=await f.adapter.step();assert.equal(applied.receipt.programmeConfirmed,false);assert.equal(f.fake.native.state.camera,'ball');
 const a=f.received.filter(x=>x.body.action==='ack').map(x=>x.body);assert.deepEqual(a.map(x=>x.status),['accepted','applied']);assert.deepEqual(a[1].observed,{camera:'ball'});assert.equal(a.some(x=>x.proof),false);
});
test('wrong native number stops further presentation; no new platform request on retry',async t=>{
 const f=await fixture(t),map=new DuindorpProjection(f.b),p=map.translate(f.p),r=f.fake.native.apply(p);r.lastNumber=31;assert.throws(()=>validateNativeReceipt(r,p));
 const adapter=await createAdapter({...f.config,journalFile:join(f.dir,'mismatch-journal')},{nativeApply:async p=>({...f.fake.native.apply(p),lastNumber:31})});await assert.rejects(adapter.step(),/differs/);const count=f.received.length;await assert.rejects(adapter.step(),/stopped/);assert.equal(f.received.length,count);assert.equal(adapter.status.applied,false);
});
test('file receiver uses the exact production IPC shape and waits for application evidence',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'vlampie-v5-files-'));t.after(()=>rm(dir,{recursive:true,force:true}));const receive=await fileNativeReceiver(dir,{timeoutMs:1000}),p=new DuindorpProjection(B).translate(packet()),fake=new FakeDuindorpNative(B);
 const pending=receive(p);let input;for(let i=0;i<30;i++){try{input=JSON.parse(await readFile(join(dir,'platform-v5.json'),'utf8'));break;}catch{}await new Promise(ok=>setTimeout(ok,10));}
 assert.deepEqual(JSON.parse(await readFile(join(dir,'binding-v5.json'),'utf8')).gameId,B.gameId);assert.ok(input);await writeFile(join(dir,'response-v5.json'),JSON.stringify(fake.apply(input)),{mode:0o600});const result=await pending;assert.equal(result.status,'applied');assert.equal(result.programmeConfirmed,false);
});
test('fake receiver binds loopback and rejects browser/cookie or missing authentication',async t=>{
 const f=await startFakeNative(B);t.after(()=>f.close());for(const headers of [{},{Authorization:'Bearer '+f.token,Origin:'https://foreign.example'},{Authorization:'Bearer '+f.token,Cookie:'session=private'}]){const r=await fetch('http://127.0.0.1:'+f.port+'/platform',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,401);}
});
test('Milo legacy sidecar packet remains unchanged; only the explicit Vlampie profile passes',()=>{
 const p=packet(),config={...B};delete p.snapshot.profile;delete p.snapshot.brandId;const original=nativePacket(p,config);assert.equal(Object.hasOwn(original.snapshot,'profile'),false);assert.equal(Object.hasOwn(original.snapshot,'brandId'),false);
 p.snapshot.profile='duindorp-v22';p.snapshot.brandId='vlampie';assert.equal(nativePacket(p,config).snapshot.profile,'duindorp-v22');p.snapshot.profile='other';assert.throws(()=>nativePacket(p,config));
 assert.deepEqual(DUINDORP_CAPABILITIES.functions.map(x=>x.id),['camera.prepare','camera.take','camera.reset']);
});

test('private winner envelope uses a dedicated request; generic poll, snapshot and recovery stay clean',async()=>{
 const p=packet(),r=randomUUID(),id=randomUUID(),a=randomUUID(),b=randomUUID();p.privatePresentation={version:1,id,profile:'duindorp-v22',gameId:B.gameId,resultId:r,roundIndex:0,goalIndex:0,epoch:p.snapshot.epoch,gameCode:'midnight',mode:'announcement',fallbackReason:'native_game_unavailable',entrants:[{id:a,label:'Jo',ticket:'A1',accountEmail:'private@example.test'},{id:b,label:'Jo',ticket:'A2'}],winnerId:b,seed:123,preparedAt:Date.now(),providerKey:'never-forward'};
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
 assert.match(inl,/PlatformReplyV5\(true\)/);assert.match(inl,/programmeConfirmed[\s\S]*?false/);assert.match(inl,/Board\.Set\(Balls,!Recovery\)/);assert.match(inl,/if\(!Recovery&&Hold\.IsEmpty\(\)/);assert.match(inl,/Source!=TEXT\("2d"\)/);assert.match(board,/bool Set\(const TArray<int32>& Balls,bool bAnimate=true\)/);
});
