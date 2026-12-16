import {v51R4RuntimeScope} from './rehearsal-r4-binding.mjs';
/** Exact R4 variant, prepared offline. Original R2 implementation remains unchanged. */
import {v51FullRehearsalTarget} from './rehearsal-targets.mjs';
import {randomUUID} from 'node:crypto';
import {completionIndex} from '../../server/bingo-model.js';
import {privateFixtureTarget,privateFixtureAccountsMatch,PRIVATE_FIXTURE_ORIGIN} from '../vlampie-v5/private-fixture-targets.mjs';
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';
import {isVlampieV51Fixture,V51_REHEARSAL_TARGETS} from '../../server/vlampie-v51-policy.js';
import {v51ExpectedInterruption,assertV51InterruptedEighth} from './rehearsal-r4-eighth-interruption.mjs';

const sleepDefault=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const INCIDENTS=Object.freeze(['network-loss','unreal-loss','adapter-restart','programme-loss','duplicate-command','pause-resume','reload','second-tab','call-live-network-loss','call-backstage-network-loss']);
export function v51RehearsalHooks(config){
 const result={afterGoal:[],afterRound:[],afterCall:[]},seen=new Set();for(const kind of Object.keys(result)){const hooks=config[kind]??[];check(Array.isArray(hooks)&&hooks.length<=10,'v51_hook_plan');for(const hook of hooks){const call=kind==='afterCall';check(v51FullRehearsalTarget(config.gameId)&&hook&&Object.keys(hook).every(key=>(call?['callIndex','incidents']:['roundIndex','goalIndex','incidents']).includes(key))&&(call?hook.callIndex===1:Number.isInteger(hook.roundIndex)&&hook.roundIndex>=0&&hook.roundIndex<4&&(kind==='afterRound'?hook.goalIndex===undefined:Number.isInteger(hook.goalIndex)&&hook.goalIndex>=0&&hook.goalIndex<(hook.roundIndex===3?1:3)))&&Array.isArray(hook.incidents)&&hook.incidents.length>0&&hook.incidents.length<=5&&new Set(hook.incidents).size===hook.incidents.length&&hook.incidents.every(name=>INCIDENTS.includes(name)),'v51_hook_plan');for(const name of hook.incidents){check((!call||name.startsWith('call-'))&&(!name.startsWith('call-')||call||kind==='afterGoal'&&hook.roundIndex===3&&hook.goalIndex===0),'v51_hook_call_position');check(!seen.has(name),'v51_hook_duplicate');seen.add(name);}result[kind].push(structuredClone(hook));}}return result;
}
export function rehearsalBinding(config,{now=Date.now()}={}){
 check(v51R4RuntimeScope(config,{now}),'v51_r4_scope_not_pinned');
 const target=privateFixtureTarget(config?.gameId);
 check(config?.version===1&&config.origin===PRIVATE_FIXTURE_ORIGIN&&Object.hasOwn(V51_REHEARSAL_TARGETS,config?.gameId||'')&&target&&config.marker===target.marker&&config.ownerId===target.ownerId&&config.testOnly===true&&config.realParticipants===0&&config.environment==='staging'&&Number.isSafeInteger(config.expiresAt)&&config.expiresAt>now&&config.expiresAt<=now+4*3600000&&Number.isSafeInteger(config.generation)&&config.generation>0&&UUID.test(config.clientId||'')&&UUID.test(config.instanceId||'')&&privateFixtureAccountsMatch(config.accounts),'v51_scope');
 return {gameId:target.gameId,marker:target.marker,ownerId:target.ownerId,origin:config.origin,generation:config.generation,clientId:config.clientId,instanceId:config.instanceId,expiresAt:config.expiresAt};
}
/** Ordinary show orchestration. No DB, provider SDK, seed, winner selection or
 * clock mutation. Ports must perform actual playback/calls/recording and return
 * measured evidence; absence blocks that step instead of marking it passed. */
export function createV51ShowRehearsal({config,probes,read,write,ports={},now=Date.now,sleep=sleepDefault,signal,log=()=>{}}){
 const binding=rehearsalBinding(config,{now:now()}),expectedInterruption=v51ExpectedInterruption(config),hooks=v51RehearsalHooks(config),gamePath='/api/bingo/games/'+binding.gameId,api=probes?.[0]?.api;
 check(probes?.length===3&&typeof api==='function'&&typeof read==='function'&&typeof write==='function','v51_dependencies');
 let journal;
 const live=()=>check(!signal?.aborted&&now()<binding.expiresAt,'v51_expired_or_interrupted');
 const save=()=>write('rehearsal',journal);
 const report=(type,fields={})=>log({version:1,gameId:binding.gameId,type,...fields,credentialsPrinted:false,simulatedEvents:false});
 async function initialize(){
  live();if(journal)return;
  try{journal=await read('rehearsal');}catch(error){if(error.code!=='ENOENT')throw error;journal={version:1,binding,expectedInterruption:expectedInterruption?'eighth-unreal-loss':null,startedAt:now(),requests:{},steps:{},officialResults:{},failures:[]};await save();}
  check(journal.version===1&&rehearsalHash(journal.binding)===rehearsalHash(binding)&&(journal.expectedInterruption??null)===(expectedInterruption?'eighth-unreal-loss':null)&&journal.requests&&journal.steps&&journal.officialResults&&Array.isArray(journal.failures),'v51_journal_binding');
 }
 async function game(){
  live();const value=(await api(gamePath)).game;
  check(isVlampieV51Fixture(value)&&value.id===binding.gameId&&value.ownerId===binding.ownerId&&value.origin===config.origin&&value.brandId==='vlampie'&&value.technicalFixture.marker===binding.marker&&['plingo82','complete-show'].includes(value.technicalFixture.v51?.kind)&&value.technicalFixture.v51.version===1&&(!value.orders||Array.isArray(value.orders)&&value.orders.length===0),'v51_game_binding');
  check(value.state?.control?.id===binding.clientId&&value.state.control.until>now(),'v51_control_changed');
  for(const [id,digest]of Object.entries(journal.officialResults)){const result=value.results?.find(item=>item.id===id);check(result&&rehearsalHash(result)===digest,'v51_official_result_changed');}
  return value;
 }
 async function studio(){
  const view=await api('/api/studio-3d?game='+binding.gameId);live();
  check(view.gameId===binding.gameId&&view.producer?.id===binding.clientId&&view.producer.instanceId===binding.instanceId&&view.producer.generation===binding.generation&&view.producer.until>now(),'v51_producer_changed');return view;
 }
 async function request(key,path,body={},index=0,header='X-Vlampie-Bingo'){
  live();let intent=journal.requests[key];
  if(!intent){intent={requestId:randomUUID(),path,body:structuredClone(body),index,header,at:now()};journal.requests[key]=intent;await save();}
  check(intent.path===path&&intent.index===index&&intent.header===header&&rehearsalHash(intent.body)===rehearsalHash(body),'v51_intent_changed');
  live();const result=await probes[index].api(path,{...intent.body,requestId:intent.requestId,...(index===0?{regieId:binding.clientId}:{})},header);
  intent.completedAt??=now();await save();return result;
 }
 async function wait(ms){live();check(ms>=0&&now()+ms<binding.expiresAt,'v51_insufficient_time');while(ms>0){const part=Math.min(ms,500);await sleep(part);ms-=part;live();}}
 async function poll(code,timeout,predicate){const deadline=Math.min(binding.expiresAt,now()+timeout);while(now()<deadline){live();const value=await predicate();if(value)return value;const remaining=deadline-now();if(remaining<=1)break;await wait(Math.min(500,remaining-1));}check(false,code);}
 function snapshot(value){return {gameId:value.id,epoch:value.state.epoch,roundIndex:value.state.roundIndex,goalIndex:value.state.goalIndex,drawn:[...value.state.drawn],lastCommit:value.state.lastCommit?{token:value.state.lastCommit.token,number:value.state.lastCommit.number,at:value.state.lastCommit.at}:null,paused:value.state.paused,goalWon:value.state.goalWon===true,resultId:value.state.resultId||null,callId:value.state.callId||null,holdId:value.state.drawHold?.id||null,results:value.results.map(result=>({id:result.id,acknowledged:result.acknowledged,winnerBookId:result.acknowledged?result.winner.bookId:null})),booksSha256:rehearsalHash(value.books),orders:0};}
 async function measured(name,input){
  live();check(typeof ports[name]==='function','v51_port_'+name+'_unavailable');
  const evidence=await ports[name]({...input,binding,signal});live();
  check(evidence?.version===1&&evidence.gameId===binding.gameId&&evidence.generation===binding.generation&&evidence.simulated===false&&evidence.passed===true&&Number.isSafeInteger(evidence.measuredAt)&&evidence.measuredAt<=now()+500&&evidence.measuredAt>=input.notBefore,'v51_port_'+name+'_unconfirmed');
  return evidence;
 }
 async function step(key,action){
  if(journal.steps[key]?.status==='geslaagd')return journal.steps[key].evidence;
  const entry=journal.steps[key]??={status:'niet uitgevoerd',startedAt:now()};await save();
  try{const evidence=await action(entry);entry.evidence=evidence;entry.status='geslaagd';entry.finishedAt=now();await save();report('step-complete',{key,status:entry.status});return evidence;}
  catch(error){entry.status=error.safeCode?.includes('unavailable')?'geblokkeerd':'mislukt';entry.code=/^[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_step_failed';journal.failures.push({key,at:now(),status:entry.status,code:entry.code});await save();report('step-stopped',{key,status:entry.status,code:entry.code,automaticRecovery:false});throw error;}
 }
 async function cards(){return step('cards',async()=>{
  let value=await game();check(value.status==='draft'&&value.results.length===0&&value.state.drawn.length===0,'v51_cards_not_draft');
  if(!value.books.length){await request('generate-four',gamePath+'/generate',{count:4,printMode:'mono'});value=await game();}
  const roundCount=value.plan.blocks.filter(block=>block.type==='round').length;
  check(value.books.length===4&&value.books.every(book=>book.cards?.length===roundCount),'v51_cards_count');
  for(let index=1;index<=2;index++)for(const book of value.books.slice((index-1)*2,index*2)){
   await request('register-'+book.id,gamePath+'/register',{code:book.code,profileId:config.accounts[index].profileId},index);
  }
  value=await game();check(value.books.every(book=>config.accounts.slice(1).some(account=>book.accountId===account.id&&book.profileId===account.profileId)),'v51_cards_not_issued');
  const pdf=await measured('pdf',{bookIds:value.books.map(book=>book.id),notBefore:now()});return {count:4,roundCards:4*roundCount,pdf,cardHashes:value.books.map(book=>({id:book.id,sha256:rehearsalHash(book.cards)}))};
 });}
 async function start(){return step('start',async()=>{const before=await game();check(before.status==='draft','v51_start_not_draft');await studio();await request('start-show',gamePath+'/start');const after=await game();check(after.status==='running','v51_start_not_confirmed');return snapshot(after);});}
 async function block(index){return step('block-'+index,async()=>{
  const before=await game(),block=before.plan.blocks[index];check(block&&block.type!=='round','v51_block_type');await request('activate-block-'+index,gamePath+'/activate',{blockIndex:index});
  const at=now(),evidence=await measured(block.type==='call'?'call':'rundown',{blockIndex:index,block,notBefore:at});
  const after=await game();check(rehearsalHash(before.state.drawn)===rehearsalHash(after.state.drawn),'v51_block_drew_ball');return evidence;
 });}
 async function goal(blockIndex,goalIndex){return step('goal-'+blockIndex+'-'+goalIndex,async entry=>{
  let value=await game();const round=value.plan.blocks[blockIndex],roundIndex=value.plan.blocks.slice(0,blockIndex+1).filter(block=>block.type==='round').length-1;
  check(round?.type==='round'&&round.interval===15&&round.goals[goalIndex],'v51_round_plan');
  const prior=value.results.find(result=>result.roundIndex===roundIndex&&result.goalIndex===goalIndex);
  if(prior?.acknowledged){check(entry.resultId===prior.id,'v51_unexpected_prior_result');return await finishMeasuredResult(entry,prior);}
  if(value.state.roundIndex!==roundIndex||value.state.goalIndex!==goalIndex){const previousRound=value.state.roundIndex,previousDrawn=[...value.state.drawn];await request('activate-goal-'+blockIndex+'-'+goalIndex,gamePath+'/activate',{blockIndex,goalIndex});value=await game();check(previousRound===roundIndex?rehearsalHash(value.state.drawn)===rehearsalHash(previousDrawn):value.state.drawn.length===0,'v51_board_reset');}
  check(!value.state.drawHold&&!value.state.callId,'v51_goal_call_hold');entry.epoch??=value.state.epoch;check(entry.epoch===value.state.epoch,'v51_epoch_changed');await save();
  if(roundIndex===0&&goalIndex===0&&!entry.invalidClaimCheckedAt){
   await invalidClaim(entry);value=await game();
  }
  if(!value.state.resultId){
   const pattern=value.plan.patterns.find(pattern=>pattern.id===round.goals[goalIndex].patternId);check(pattern,'v51_pattern');
   // A committed ball is never skipped because its playback failed. The
   // pending intent is durable before playback. Adopt an old pending playback
   // only when both existing journals bind it to our exact official commit.
   if(!entry.pendingBall&&value.state.lastCommit&&value.state.epoch===entry.epoch){
    const commit=value.state.lastCommit,key='draw-'+entry.epoch+'-'+value.state.drawn.length,owned=journal.requests[key+'-commit'];
    if(owned?.completedAt&&owned.body.token===commit.token){let saved;try{saved=await read('full-show-ports');}catch(error){if(error.code!=='ENOENT')throw error;}const pending=saved?.ball?.['ball-'+entry.epoch+'-'+commit.token];
     if(pending&&!pending.evidence){check(rehearsalHash(saved.binding)===rehearsalHash(binding)&&pending.commitId===commit.token&&pending.number===commit.number,'v51_pending_ball_journal');entry.pendingBall={commit:structuredClone(commit),epoch:entry.epoch,notBefore:commit.at,...(entry.firstQualifyingBall?.commit.token===commit.token?{firstQualifyingBall:true}:{})};entry.pendingBallRecoveredFromLegacyJournal=true;await save();}
    }
   }
   async function finishPendingBall(){
    if(!entry.pendingBall)return;const input=structuredClone(entry.pendingBall),commit=value.state.lastCommit;check(input.epoch===entry.epoch&&input.epoch===value.state.epoch&&rehearsalHash(input.commit)===rehearsalHash(commit)&&value.state.drawn.at(-1)===commit.number&&!value.state.pending&&!value.state.drawHold&&!value.state.callId&&value.state.window?.status!=='open'&&!value.state.resultId,'v51_pending_ball_changed');
    const played=await measured('ball',input);entry.ballPlaybackEvidence??={};entry.ballPlaybackEvidence[commit.token]=played;if(input.firstQualifyingBall)entry.firstQualifyingBallEvidence=played;if(played.recoveredOfficialBall===true){check(Number.isSafeInteger(played.resumedAt)&&played.resumedAt>=commit.at&&played.resumedAt<=now(),'v51_ball_resume_anchor');entry.resumeAnchorAt=Math.max(entry.resumeAnchorAt||0,played.resumedAt);}entry.pendingBall=null;await save();value=await game();
   }
   await finishPendingBall();
   // A winning draw is not guessed or inserted. Draw until at least one real
   // issued card qualifies; a controlled fixture may make two cards identical.
   while(!value.books.some(book=>completionIndex(book.cards[roundIndex],pattern,value.state.drawn)!==null)){
    check(value.state.window?.status!=='open'&&!value.state.resultId&&!value.state.goalWon&&!value.state.paused,'v51_draw_held');
    const last=Math.max(value.state.lastCommit?.at||0,entry.activatedAt??(entry.activatedAt=now()),entry.resumeAnchorAt||0,value.state.window?.closedAt||0);await save();await wait(Math.max(0,last+15000-now()));
    const numberIndex=value.state.drawn.length+1,key='draw-'+entry.epoch+'-'+numberIndex;
    check(!value.state.pending||journal.requests[key+'-reserve'],'v51_foreign_reservation');
    const reserved=await request(key+'-reserve',gamePath+'/reserve');check(reserved.pending?.token,'v51_reservation');
    const committed=await request(key+'-commit',gamePath+'/commit',{token:reserved.pending.token});value=await game();
    check(value.state.drawn.length===numberIndex&&value.state.lastCommit.token===reserved.pending.token&&committed.commit?.number===value.state.drawn.at(-1),'v51_commit_mismatch');
    const firstQualifyingBall=roundIndex===0&&goalIndex===0&&value.books.some(book=>completionIndex(book.cards[roundIndex],pattern,value.state.drawn)!==null),input={commit:structuredClone(value.state.lastCommit),epoch:entry.epoch,notBefore:value.state.lastCommit.at,...(firstQualifyingBall?{firstQualifyingBall:true}:{})};
    if(firstQualifyingBall){entry.firstQualifyingBall=input;await save();report('qualifying-ball-committed',{commitId:input.commit.token,epoch:entry.epoch,drawIndex:numberIndex});}
    entry.pendingBall=input;await save();await finishPendingBall();
   }
   // A failed read-only decoder gate may leave the already committed card
   // qualifying. A conscious resume must finish that same one-time ball cue
   // before it can enter the ordinary claim window.
   if(entry.firstQualifyingBall&&!entry.firstQualifyingBallEvidence){entry.firstQualifyingBallEvidence=await measured('ball',structuredClone(entry.firstQualifyingBall));await save();}
   for(let index=1;index<=2;index++){
    const player=(await probes[index].api(gamePath)).game,book=player.books.find(book=>completionIndex(book.cards[roundIndex],pattern,player.state.drawn)!==null);
    if(!book)continue;const prefix='goal-'+roundIndex+'-'+goalIndex+'-family-'+index;
    const beginBody=journal.requests[prefix+'-begin']?.body||{claimContext:player.state.claimContext};await request(prefix+'-begin',gamePath+'/begin',beginBody,index);
    const fresh=(await probes[index].api(gamePath)).game,claimBody=journal.requests[prefix+'-claim']?.body||{bookId:book.id,claimContext:fresh.state.claimContext};
    const claimed=await request(prefix+'-claim',gamePath+'/claim',claimBody,index);check(claimed.claim?.status==='valid','v51_valid_claim_rejected');
   }
   value=await game();const window=value.state.window;check(window?.status==='open'&&window.endsAt-window.startedAt===30000,'v51_claim_window');entry.window={id:window.id,startedAt:window.startedAt,endsAt:window.endsAt};await save();
   value=await poll('v51_window_timeout',45000,async()=>{const g=await game();return g.state.window?.status==='closed'?g:null;});check(value.state.window.id===window.id&&value.state.window.closedAt>=window.endsAt,'v51_window_early');
  }
  const result=value.results.find(result=>result.id===value.state.resultId);check(result&&result.type==='bingo'&&result.epoch===entry.epoch&&result.roundIndex===roundIndex&&result.goalIndex===goalIndex,'v51_result_missing');entry.resultId=result.id;await save();
  return finishMeasuredResult(entry,result);
 });}
 async function invalidClaim(entry){
  let value=await game();check(value.state.drawn.length===0&&!value.state.resultId&&(!value.state.window||journal.requests['invalid-begin']&&journal.requests['invalid-claim']),'v51_invalid_claim_not_initial');
  const player=(await probes[1].api(gamePath)).game,book=player.books[0];check(book,'v51_invalid_claim_book');
  const begin=journal.requests['invalid-begin']?.body||{claimContext:player.state.claimContext};await request('invalid-begin',gamePath+'/begin',begin,1);
  const fresh=(await probes[1].api(gamePath)).game,claim=journal.requests['invalid-claim']?.body||{bookId:book.id,claimContext:fresh.state.claimContext},result=await request('invalid-claim',gamePath+'/claim',claim,1);check(result.claim?.status==='false','v51_invalid_claim_accepted');
  value=await game();const window=value.state.window;check(['open','closed'].includes(window?.status)&&window.endsAt-window.startedAt===30000,'v51_invalid_window');
  const after=await poll('v51_invalid_window_timeout',45000,async()=>{const value=await game();return value.state.window?.status==='closed'?value:null;});check(!after.state.resultId&&after.results.length===0&&after.state.drawn.length===0&&after.state.phase==='running','v51_invalid_claim_result');entry.invalidClaimCheckedAt=now();await save();
 }
 async function incident(name){return step('incident-'+name,async()=>{
  check(INCIDENTS.includes(name),'v51_incident_name');
  const before=await game();check(before.state.paused===true&&!before.state.pending&&!before.state.callId&&!before.state.drawHold&&before.state.window?.status!=='open'&&!before.state.resultId,'v51_incident_unsafe');
  const evidence=await measured('incident',{name,before:snapshot(before),notBefore:now()});const after=await game(),a=snapshot(before),b=snapshot(after);
  for(const key of ['epoch','roundIndex','goalIndex','drawn','results','booksSha256'])check(rehearsalHash(a[key])===rehearsalHash(b[key]),'v51_incident_changed_'+key);
  check(after.state.paused===true&&evidence.actualFault===true&&evidence.recoveredVia2D===true&&evidence.oldCueReplayed===false,'v51_incident_not_recovered');return evidence;
 });}
 async function finishMeasuredResult(entry,result){
  const at=now();
  const presentation=entry.presentationEvidence||await measured('result',{resultId:result.id,recoveryOnly:result.acknowledged===true,entry:structuredClone(entry),notBefore:at});
  entry.presentationEvidence=presentation;await save();
  let after=await game(),official=after.results.find(value=>value.id===result.id);check(official?.acknowledged===true&&after.state.goalWon===true&&!after.state.resultId&&!after.state.pending,'v51_result_unpublished');
  // The result port must return genuine received A/V and 2D→3D→2D evidence.
  check(presentation.officialResultId===official.id&&presentation.winnerBookId===official.winner.bookId&&presentation.recordingSha256?.match(/^[a-f0-9]{64}$/)&&presentation.returned2D===true,'v51_result_recording');
  if(presentation.fullAnimation!==true)assertV51InterruptedEighth({config,game:after,result:official,evidence:presentation,priorPresentations:Object.fromEntries(Object.values(journal.steps).map(step=>step.evidence?.presentation).filter(Boolean).map(evidence=>[evidence.officialResultId,{evidence}]))});
  else check(!(expectedInterruption&&after.results.findIndex(r=>r.id===official.id)===7),'v51_expected_eighth_fault_missing');
  const delivery=await request('delivery-'+official.id,gamePath+'/delivery',{resultId:official.id,delivered:true});check(delivery.game?.results.find(value=>value.id===official.id)?.delivered===true,'v51_prize_not_confirmed');
  after=await game();official=after.results.find(value=>value.id===result.id);journal.officialResults[official.id]=rehearsalHash(official);await save();
  return {resultId:official.id,gameCode:official.minigame,winnerBookId:official.winner.bookId,presentation,delivered:true};
 }
 async function finish(){return step('finish',async()=>{const before=await game();check(before.results.length===10&&before.results.every(result=>result.acknowledged&&result.delivered)&&!before.state.callId&&!before.state.drawHold&&!before.state.resultId,'v51_finale_not_ready');await request('finish-show',gamePath+'/finish');const after=await game();check(after.status==='finished'&&after.state.phase==='complete','v51_finish_not_confirmed');return snapshot(after);});}
 async function runHooks(kind,roundIndex,goalIndex,callIndex){for(const hook of hooks[kind].filter(hook=>kind==='afterCall'?hook.callIndex===callIndex:hook.roundIndex===roundIndex&&(kind==='afterRound'||hook.goalIndex===goalIndex))){const value=await game(),view=await studio();check(value.status==='running'&&value.state.roundIndex===roundIndex&&value.state.goalIndex===goalIndex&&value.state.paused===true&&view.programme?.source==='2d'&&view.programme.outputStatus==='verified','v51_hook_unsafe');if(kind==='afterCall'){const calls=value.plan.blocks.filter(block=>block.type==='call');check(callIndex===1&&calls.length===2&&roundIndex===2&&goalIndex===2&&value.results.length===9&&value.results.every(result=>result.acknowledged===true)&&value.plan.blocks[value.state.blockIndex]?.id===calls[1].id&&journal.steps['block-'+value.state.blockIndex]?.status==='geslaagd','v51_hook_call_checkpoint');}for(const name of hook.incidents)await incident(name);}}
 async function run(){await initialize();const value=await game();check(value.plan.blocks.filter(block=>block.type==='round').length===4,'v51_four_rounds');await cards();await start();let roundIndex=-1,callIndex=-1;for(let index=0;index<value.plan.blocks.length;index++){const blockValue=value.plan.blocks[index];if(blockValue.type==='round'){roundIndex++;for(let goalIndex=0;goalIndex<blockValue.goals.length;goalIndex++){await goal(index,goalIndex);await runHooks('afterGoal',roundIndex,goalIndex);}await runHooks('afterRound',roundIndex,blockValue.goals.length-1);}else{await block(index);if(blockValue.type==='call')await runHooks('afterCall',roundIndex,value.plan.blocks.slice(0,index).filter(block=>block.type==='round').at(-1).goals.length-1,++callIndex);}}await finish();return {version:1,gameId:binding.gameId,status:'geslaagd',startedAt:journal.startedAt,finishedAt:now(),steps:Object.keys(journal.steps).length,requestedIncidentHooks:hooks,...(expectedInterruption?{expectedInterruption:'eighth-unreal-loss',uninterruptedAnimations:9,allTenAnimationsUninterrupted:false}:{}),source:'ordinary-server-api',clockManipulated:false,operatorRehearsal:false};}
 return {run,initialize,cards:async()=>{await initialize();return cards();},start:async()=>{await initialize();return start();},goal:async(...args)=>{await initialize();return goal(...args);},incident:async name=>{await initialize();return incident(name);},inspect:async()=>{await initialize();return {binding,snapshot:snapshot(await game()),steps:structuredClone(journal.steps),failures:structuredClone(journal.failures)};}};
}
