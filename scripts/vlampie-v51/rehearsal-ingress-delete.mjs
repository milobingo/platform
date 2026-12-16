/** One unpublished stopped fixture only. Used on the existing staging host;
 * credentials remain in its protected configuration. No DB writes. */
import {hostname} from 'node:os';
import {createHash} from 'node:crypto';
import {readV51Runtime} from './fixture-host.mjs';
import {createPostgresDatabase} from '../../server/node-storage.js';
import {BingoStore} from '../../server/bingo-store.js';
import {broadcastConfiguration,programService} from '../../server/program-broadcast.js';
import {isVlampieV51BroadcastShow} from '../../server/vlampie-v51-policy.js';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const GAME='25adab81-caf4-4f25-b6c0-2cc3a30ba93a',OWNER='23258f80-b4b4-490b-84a3-81cf5ae0416e',MARKER='c5b67543-005d-42cc-9b80-1c0c36305683',EXPIRY=1797433053321,ROOM='programme-'+GAME,ORIGIN='https://milo-staging.dgwebservices.nl';
const get=(o,s,c)=>o?.[s]??o?.[c],hash=v=>createHash('sha256').update(v).digest('hex');
export function v51StoppedIngressScope(game,producer,now=Date.now()){
 check(game?.id===GAME&&game.ownerId===OWNER&&game.technicalFixture?.marker===MARKER&&game.technicalFixture.broadcastReadyVersion===51&&game.status==='running'&&!game.cancelledAt&&game.state?.paused===true&&game.state.roundIndex===-1&&game.state.epoch===''&&game.state.drawn?.length===0&&!game.state.pending&&!game.state.callId&&!game.state.drawHold&&!game.state.resultId&&game.results?.length===0&&game.programBroadcast?.version===1&&game.programBroadcast.profile==='duindorp-v22'&&game.programBroadcast.status==='stopped'&&!game.programBroadcast.control&&typeof game.programBroadcast.ingressId==='string'&&producer?.gameId===GAME&&producer.generation===6&&producer.until>now&&now<EXPIRY,'v51_ingress_delete_scope');return game.programBroadcast.ingressId;
}
export async function deleteStoppedV51Ingress({game,producer,service,now=Date.now()}={}){
 const ingressId=v51StoppedIngressScope(game,producer,now),listed=await service('Ingress','ListIngress',{room_name:ROOM});check(Array.isArray(listed?.items)&&listed.items.length===1,'v51_ingress_delete_unique');const found=listed.items[0];
 check(get(found,'ingress_id','ingressId')===ingressId&&get(found,'room_name','roomName')===ROOM&&get(found,'participant_identity','participantIdentity')===ROOM&&found.name==='vlampie-programme-'+GAME&&['WHIP_INPUT',1].includes(get(found,'input_type','inputType'))&&get(found,'enable_transcoding','enableTranscoding')!==true&&typeof get(found,'stream_key','streamKey')==='string'&&get(found,'stream_key','streamKey').length>=8,'v51_ingress_delete_binding');
 const priorKeySha256=hash(get(found,'stream_key','streamKey'));await service('Ingress','DeleteIngress',{ingress_id:ingressId});const after=await service('Ingress','ListIngress',{room_name:ROOM});check(Array.isArray(after?.items)&&after.items.length===0,'v51_ingress_delete_unconfirmed');
 return {version:1,gameId:GAME,generation:6,at:now,deletedOwnStoppedIngress:true,verifiedAbsent:true,priorIngressIdSha256:hash(ingressId),priorKeySha256,otherRoomsTouched:false,databaseWrites:0,credentialsPrinted:false};
}
export async function deleteV51StoppedIngressOnHost(){
 check(process.getuid?.()===0&&hostname()==='dg-nxttrack-01','v51_ingress_delete_host');const env=await readV51Runtime(),DB=await createPostgresDatabase(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});
 try{const row=await new BingoStore(DB).game(GAME),game=row?.data;check(isVlampieV51BroadcastShow(env,game),'v51_ingress_delete_fixture');const current=await DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(OWNER).first(),producer=current&&JSON.parse(current.document).producer;v51StoppedIngressScope(game,producer);const settings=await broadcastConfiguration({...env,MILO_BROADCAST_CONFIG:'/etc/milobingo-broadcast/staging.json'});check(settings?.url===ORIGIN.replace('https:','wss:'),'v51_ingress_delete_provider_origin');return await deleteStoppedV51Ingress({game,producer,service:(service,method,body)=>programService(settings,service,method,body)});}finally{await DB.close();}
}
