import {makeV51RehearsalFixture,V51_REHEARSAL_TARGETS} from '../../scripts/vlampie-v51/rehearsal-fixture.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../../scripts/vlampie-v5/private-fixture-targets.mjs';
import {activateBlock} from '../../server/bingo-model.js';
import {prepareVlampieV5Result} from '../../server/vlampie-v5-results.js';

export function fixture(){
 const now=Date.now(),target=V51_REHEARSAL_TARGETS['25adab81-caf4-4f25-b6c0-2cc3a30ba93a'],game=makeV51RehearsalFixture({...target,accounts:PRIVATE_FIXTURE_ACCOUNTS},now).game;
 game.status='running';game.studioProfile='duindorp-v22';game.privateBroadcast=true;game.privateBroadcastExpiresAt=now+3600000;activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'),0,now);
 const entrants=game.books.slice(0,2).map(b=>({bookId:b.id,name:b.name,ticket:b.ticket})),result={id:crypto.randomUUID(),type:'bingo',epoch:game.state.epoch,roundIndex:0,goalIndex:0,minigame:'plingo',winner:entrants[0],entrants,prize:{title:'Prijs'},acknowledged:false};game.results=[result];game.state.resultId=result.id;game.state.phase='result';game.state.goalWon=true;game.state.paused=true;
 const clientId=crypto.randomUUID(),instanceId=crypto.randomUUID(),generation=6;game.state.control={id:clientId,until:now+3600000};
 const show={enabled:true,revision:0,commands:[],log:[],grants:{engine:{generation,expiresAt:now+3600000}},engine:{id:crypto.randomUUID(),lastSeen:now-20000,capabilities:{minigames:[],rehearsalMinigames:[{id:'plingo'}]}},programme:{source:'2d'},preview:{camera:'wide'}};
 const prep=prepareVlampieV5Result(game,show,result.id,now),state={producer:{id:clientId,instanceId,generation,gameId:game.id,until:now+3600000},voice:{id:'unchanged'},routing:true,output:{audioReady:true},studio3d:{shows:{[game.id]:show}}},env={APP_URL:game.origin,VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:game.origin,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22',marker:game.technicalFixture.marker,expiresAt:now+3600000})},body={action:'recover-native-result',requestId:crypto.randomUUID(),clientId,instanceId,generation,resultId:result.id,presentationId:prep.id,confirmed:true,reason:'Studio opnieuw verbonden.'};
 return {now,game,show,prep,result,state,env,body,context:{env,operator:game.ownerId,generation}};
}

export function failedNativeFixture(){
 const h=fixture();h.prep.mode='native';h.prep.nativeStatus='failed';h.prep.receivedAt=h.now;h.prep.error='De native voorbereiding is vóór toepassing mislukt.';h.show.engine.lastSeen=h.now;h.show.grants.compositor={generation:h.context.generation,expiresAt:h.now+3600000};h.show.compositor={id:crypto.randomUUID(),lastSeen:h.now,outputProof:{at:h.now,source:'2d',videoActive:true,audioOwner:'existing-output'}};return h;
}
