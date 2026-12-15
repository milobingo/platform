import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeObserverExpected,verifyNativeResultObserver} from '../unreal/DuindorpV22/tests/verify-native-result-observer.mjs';
import {PRIVATE_NATIVE_BUILD} from '../scripts/vlampie-v5/private-native-targets.mjs';

const id=n=>`${String(n).padStart(8,'0')}-1111-2222-3333-444444444444`;
const expected={version:1,gameId:'c71bcd73-bc2b-4e05-b98a-34fc8b844a40',environment:'https://milo-staging.dgwebservices.nl',engineId:id(1),generation:2,epoch:id(2),nativeBuildSha256:PRIVATE_NATIVE_BUILD,sessionId:id(3),captureId:id(4),presentationId:id(5),resultId:id(6),gameCode:'plingo',geometrySha256:'a'.repeat(64),preparationHash:'b'.repeat(64),drawn:Array.from({length:24},(_,i)=>i+1),lastNumber:24,frameCount:2460,expectedFinalVisibleMeshes:0};
function event(index,{frame=0,hold=null,released=true,visibleMeshes=3,mode='start'}={}){
 const at=100000+index*1100,version={game:10+index,studio:5},result={id:expected.resultId,acknowledged:true,presenting:true},state={loaded:true,visible:released,released,frame,frameCount:expected.frameCount,gameCode:expected.gameCode,presentationId:expected.presentationId,resultId:expected.resultId,geometrySha256:expected.geometrySha256,preparationHash:expected.preparationHash,visibleMeshes,objectCount:20,localAudio:false};
 return {version:1,capturedAt:at,sourceModifiedAt:at-30,projectionIssuedAt:at-40,epoch:expected.epoch,stage:released?'playing':'hidden',receiptFileSha256:'c'.repeat(64),receipt:{gameId:expected.gameId,environment:expected.environment,engineId:expected.engineId,generation:2,nativeBuildSha256:PRIVATE_NATIVE_BUILD,sessionId:expected.sessionId,sequence:index+1,status:'applied',appliedVersion:version,drawn:[...expected.drawn],lastNumber:24,audioOwner:'existing-output',captureId:expected.captureId,programmeSource:'3d',localAudio:false,programmeConfirmed:false,resultState:state},projection:{sessionId:expected.sessionId,sequence:index+1,issuedAt:at-40,programmeSource:'3d',recovery:false,resultPresentation:released?{id:expected.presentationId,resultId:expected.resultId,mode}:null,snapshot:{epoch:expected.epoch,roundIndex:0,goalIndex:0,version,phase:'ready',hold,scene:'checking',camera:'wide',drawn:[...expected.drawn],lastNumber:24,audio:{owner:'existing-output',speaking:false,mouth:0},result:released?result:null}},nativeCapture:{captureId:expected.captureId,sequence:100+index,capturedAt:at-10,pixelFormat:'BGRA8',width:1280,height:720,gameId:expected.gameId,engineId:expected.engineId,generation:2,epoch:expected.epoch,appliedVersion:version,nativeBuildSha256:PRIVATE_NATIVE_BUILD,metadataSha256:'d'.repeat(64)},programmeReceived:false,network:false,ipcWrites:false};
}
const fixture=()=>[event(0,{released:false,visibleMeshes:0}),event(1,{frame:50}),event(2,{frame:300,hold:'result'}),event(3,{frame:450,hold:'pause'}),event(4,{frame:450,hold:'pause'}),event(5,{frame:490,hold:'minigame'}),event(6,{frame:2459,visibleMeshes:0})];
const fails=(events,code)=>assert.throws(()=>verifyNativeResultObserver(events,expected),error=>error.safeCode===code);

test('selects actual hidden, motion, >=1s native frame freeze, resume and terminal still without a programme or approval claim',()=>{
 const proof=verifyNativeResultObserver(fixture(),expected);assert.equal(proof.passed,true);assert.equal(proof.pauseObservedMs,1100);assert.equal(proof.points.pauseStable.frame,450);assert.equal(proof.points.end.visibleMeshes,0);assert.equal(proof.points.beforePause.hold,'result');assert.equal(proof.points.resumed.hold,'minigame');for(const key of ['officialWinnerValidated','programmeReceived','duplicateValidated','restartValidated','approvalGranted','physicalDevices','network','ipcWrites'])assert.equal(proof[key],false);
});

test('preserves an original start on hidden frame zero and subsequent continue-motion as distinct observations',()=>{
 const rows=[event(0,{released:false,visibleMeshes:0}),event(1,{frame:0,visibleMeshes:0}),event(2,{frame:40,mode:'continue'}),event(3,{frame:300,mode:'continue'}),event(4,{frame:450,hold:'pause',mode:'continue'}),event(5,{frame:450,hold:'pause',mode:'continue'}),event(6,{frame:490,mode:'continue'}),event(7,{frame:2459,visibleMeshes:0,mode:'continue'})];
 const proof=verifyNativeResultObserver(rows,expected);assert.equal(proof.points.originalStart.frame,0);assert.equal(proof.points.originalStart.visibleMeshes,0);assert.equal(proof.points.moving.frame,40);assert.equal(proof.originalStartAckValidated,false);
 rows[2].projection.recovery=true;rows[3].projection.recovery=true;fails(rows,'native_observer_pause_resume_end_not_proven');
});

test('keeps within-event binding strict while ordinary authoritative versions advance',()=>{
 assert(verifyNativeResultObserver(fixture(),expected).passed);
 for(const change of [e=>{e.receipt.generation=3;},e=>{e.receipt.captureId=id(20);},e=>{e.projection.sessionId=id(21);},e=>{e.projection.snapshot.epoch=id(22);},e=>{e.nativeCapture.appliedVersion={game:99,studio:99};},e=>{e.receipt.sequence=100;},e=>{e.receipt.drawn[0]=75;},e=>{e.projection.snapshot.lastNumber=75;}]){const rows=fixture();change(rows[4]);assert.throws(()=>verifyNativeResultObserver(rows,expected));}
});

test('requires fresh independently advancing native capture throughout the frozen result',()=>{
 for(const change of [e=>{e.nativeCapture.capturedAt-=1000;},e=>{e.sourceModifiedAt-=3000;},e=>{e.projectionIssuedAt-=3000;e.projection.issuedAt=e.projectionIssuedAt;},e=>{e.nativeCapture.sequence=102;},e=>{e.nativeCapture.metadataSha256='bad';},e=>{e.receipt.localAudio=true;},e=>{e.receipt.programmeConfirmed=true;},e=>{e.projection.snapshot.audio.mouth=.2;}]){const rows=fixture();change(rows[4]);assert.throws(()=>verifyNativeResultObserver(rows,expected));}
});

test('two matching screenshots, brief pause, resumed terminal freeze, or a changing paused frame are insufficient',()=>{
 let rows=fixture();rows[4].receipt.resultState.frame=451;fails(rows,'native_observer_pause_resume_end_not_proven');
 rows=fixture();rows[4].capturedAt=rows[3].capturedAt+500;rows[4].sourceModifiedAt=rows[4].capturedAt-30;rows[4].projectionIssuedAt=rows[4].capturedAt-40;rows[4].projection.issuedAt=rows[4].projectionIssuedAt;rows[4].nativeCapture.capturedAt=rows[4].capturedAt-10;fails(rows,'native_observer_pause_resume_end_not_proven');
 rows=fixture();rows[5].receipt.resultState.frame=450;fails(rows,'native_observer_pause_resume_end_not_proven');
 rows=fixture();for(const i of [3,4])rows[i].receipt.resultState.frame=2459;fails(rows,'native_observer_pause_resume_end_not_proven');
});

test('does not turn a restore, hidden mesh leak, wrong hash or unacknowledged result into original motion',()=>{
 for(const change of [rows=>{rows[1].projection.resultPresentation.mode='restore';},rows=>{rows[0].receipt.resultState.visibleMeshes=1;},rows=>{rows[2].receipt.resultState.geometrySha256='e'.repeat(64);},rows=>{rows[2].receipt.resultState.preparationHash='e'.repeat(64);},rows=>{rows[5].projection.snapshot.result.acknowledged=false;},rows=>{rows[3].projection.snapshot.hold='call';rows[4].projection.snapshot.hold='call';}]){const rows=fixture();change(rows);assert.throws(()=>verifyNativeResultObserver(rows,expected));}
});

test('ignores a different result but refuses a corrupt event naming this result, reversed order or arbitrary fixture configuration',()=>{
 const other=event(9);other.receipt.resultState.presentationId=id(30);other.receipt.resultState.resultId=id(31);other.projection.resultPresentation.id=id(30);other.projection.resultPresentation.resultId=id(31);
 const proof=verifyNativeResultObserver([other,...fixture()],expected);assert.equal(proof.ignoredEvents,1);
 const bad=structuredClone(other);bad.receipt.resultState.resultId=expected.resultId;assert.throws(()=>verifyNativeResultObserver([bad,...fixture()],expected));
 const rows=fixture();[rows[2],rows[3]]=[rows[3],rows[2]];fails(rows,'native_observer_order_or_capture_stopped');
 for(const change of [e=>{e.gameId=id(40);},e=>{e.nativeBuildSha256='0'.repeat(64);},e=>{e.drawn.pop();},e=>{e.drawn[1]=e.drawn[0];},e=>{e.frameCount=1;},e=>{e.minimumPauseMs=0;}]){const e=structuredClone(expected);change(e);assert.throws(()=>nativeObserverExpected(e));}
});
