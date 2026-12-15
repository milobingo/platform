import {activateBlock} from '../../server/bingo-model.js';
import {programMediaHoldsDraw} from '../../server/vlampie-v5-program-media.js';
import {isVlampieV5Fixture,VLAMPIE_V5_BROADCAST_FIXTURE_TAG} from '../../server/vlampie-v5-fixture.js';
import {vlampieV22Profile} from '../../server/vlampie-v5-minigames.js';
import {CALL_AUDIO_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_ORIGIN,PRIVATE_FIXTURE_OWNER,privateFixtureBinding,PRIVATE_FIXTURE_ACCOUNTS} from './private-fixture-targets.mjs';
import {PRIVATE_2D_CALL_PROFILE} from './private-programme-contract.mjs';

const uuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||'');
const fail=()=>{throw Error('De afzonderlijke 2D-oproepproef is niet veilig bevestigd.');};
function exactFixture(game){return isVlampieV5Fixture(game)&&vlampieV22Profile(game)==='duindorp-v22'&&game.id===CALL_AUDIO_PRIVATE_FIXTURE_GAME&&game.ownerId===PRIVATE_FIXTURE_OWNER&&privateFixtureBinding(game.id,game.technicalFixture?.marker,game.ownerId)&&game.technicalFixture.broadcastTag===VLAMPIE_V5_BROADCAST_FIXTURE_TAG&&game.technicalFixture.callOnly2d===true;}
export function safeV5CallFixture(game,{now=Date.now(),authority=null}={}){
 if(!exactFixture(game)||game.status!=='running'||game.settings?.mode!=='manual'||game.state?.phase!=='running'||game.state.paused!==true||!Array.isArray(game.state.drawn)||game.state.drawn.length!==0||game.state.goalWon!==false||game.state.pending||game.state.window?.status==='open'||game.state.window?.claims?.length||game.state.resultId||game.state.callId||game.state.drawHold||game.results?.length||programMediaHoldsDraw(game)||game.orders?.length)return false;
 if(!Array.isArray(game.books)||game.books.length!==4||game.books.some(book=>!Array.isArray(book.cards)||book.cards.length!==1)||!PRIVATE_FIXTURE_ACCOUNTS.slice(1).every(account=>game.books.filter(book=>book.accountId===account.id&&book.profileId===account.profileId&&book.name===account.name).length===2)||!Array.isArray(game.technicalFixture.resultRehearsalSequence)||game.technicalFixture.resultRehearsalSequence.length!==0)return false;
 if(authority&&(game.state.control?.id!==authority.regieId||!Number.isSafeInteger(game.state.control.until)||game.state.control.until<=now))return false;
 return true;
}
/** Root-only initial fixture state. No HTTP start gate is changed, no ball,
 * claim, winner, result or prior fixture is created or copied by this action. */
export function seedV5CallFixture(game,now=Date.now()){
 if(!exactFixture(game)||game.orders?.length||game.results?.length||game.books?.length!==4||game.books.some(book=>!PRIVATE_FIXTURE_ACCOUNTS.slice(1).some(account=>book.accountId===account.id&&book.profileId===account.profileId&&book.name===account.name)))fail();
 if(game.technicalFixture.callFixtureSeededAt){if(!safeV5CallFixture(game,{now})||game.state.drawn.length)fail();return {seeded:false,balls:0,results:0};}
 if(game.status!=='draft'||game.state?.drawn?.length||game.state.pending||game.state.window||game.state.resultId||game.state.callId||game.state.drawHold||game.state.control?.until>now||programMediaHoldsDraw(game))fail();
 const index=game.plan.blocks.findIndex(block=>block.type==='round');if(index<0)fail();
 game.status='running';game.startedAt=now;game.settings.mode='manual';activateBlock(game,index,0,now);game.state.paused=true;game.technicalFixture.callFixtureSeededAt=now;
 if(!safeV5CallFixture(game,{now})||game.state.drawn.length||game.state.lastCommit)fail();return {seeded:true,balls:0,results:0};
}
function currentAuthority(game,producer,control,now){
 if(control?.profile!==PRIVATE_2D_CALL_PROFILE||control.gameId!==CALL_AUDIO_PRIVATE_FIXTURE_GAME||!uuid(control.regieId)||!uuid(control.instanceId)||!Number.isSafeInteger(control.generation)||control.generation<1||Object.hasOwn(control,'engineGrantId')||!safeV5CallFixture(game,{now,authority:control})||producer?.id!==control.regieId||producer.instanceId!==control.instanceId||producer.gameId!==control.gameId||producer.generation!==control.generation||!Number.isSafeInteger(producer.until)||producer.until<=now)fail();
}
/** Adopt only the real owner browser's current leases. This never acquires,
 * renews, takes over or fabricates a native-engine lease or receipt. */
export async function adoptV5CallBroadcastSession(probe,{gameId,now=Date.now,saveControl}={}){
 if(gameId!==CALL_AUDIO_PRIVATE_FIXTURE_GAME||typeof saveControl!=='function')fail();
 const {api}=probe,game=(await api('/api/bingo/games/'+gameId)).game,current=await api('/api/output'),producer=current.state?.producer;
 const control={profile:PRIVATE_2D_CALL_PROFILE,gameId,regieId:producer?.id,instanceId:producer?.instanceId,generation:producer?.generation,createdAt:now()};currentAuthority(game,producer,control,now());
 const before=await api('/api/studio-3d?game='+gameId);if(before.programme?.source!=='2d'||before.grants?.engine||before.engine)fail();
 await api('/api/studio-3d?game='+gameId,{clientId:control.regieId,instanceId:control.instanceId,generation:control.generation,action:'configure',enabled:true},'X-Milo-Studio-3D');
 const after=await api('/api/studio-3d?game='+gameId);if(after.programme?.source!=='2d'||after.grants?.engine||after.engine)fail();
 await saveControl(control);return control;
}
/** Revoke the exact limited compositor/output scopes after the ordinary
 * broadcast stop. There is deliberately no engine session to invent or close. */
export async function closeV5CallBroadcastSession(api,control,{now=Date.now,onConfirmed=async()=>{}}={}){
 // OBS access uses a 32-byte base64url locator, as issued by node-obs-access.
 // It is distinct from the UUID used by the compositor grant.
 if(!uuid(control?.compositorGrantId)||typeof control.outputAccessId!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(control.outputAccessId))fail();
 const game=(await api('/api/bingo/games/'+control.gameId)).game,current=await api('/api/output');currentAuthority(game,current.state?.producer,control,now());
 const studio=await api('/api/studio-3d?game='+control.gameId),output=await api('/api/obs/access?gameId='+control.gameId);
 if(studio.programme?.source!=='2d'||studio.grants?.engine||studio.engine||studio.grants?.compositor?.id!==control.compositorGrantId||output.currentAccessId!==control.outputAccessId)fail();
 const body={clientId:control.regieId,instanceId:control.instanceId,generation:control.generation};
 await api('/api/broadcast/'+control.gameId+'/control',{action:'stop',requestId:crypto.randomUUID(),...body},'X-Milo-Broadcast');
 await api('/api/studio-3d?game='+control.gameId,{action:'revoke',role:'compositor',expectedGrantId:control.compositorGrantId,...body},'X-Milo-Studio-3D');
 await api('/api/obs/access',{action:'revoke',gameId:control.gameId,expectedAccessId:control.outputAccessId},'X-Milo-OBS-Manage');
 const after=await api('/api/studio-3d?game='+control.gameId),access=await api('/api/obs/access?gameId='+control.gameId),state=(await api('/api/bingo/games/'+control.gameId)).game;
 if(after.programme?.source!=='2d'||after.grants?.engine||after.engine||after.grants?.compositor||access.currentAccessId!==null||!safeV5CallFixture(state,{now:now(),authority:control}))fail();
 await onConfirmed();return {closed:true,programme:'2d',nativeEngineRequired:false,enginePaired:false,limitedScopesRevoked:true,origin:PRIVATE_FIXTURE_ORIGIN};
}
