import {makeV5Fixture} from '../vlampie-v5/staging-fixture.mjs';
import {publishGameRules} from '../../server/game-rules.js';
import {createBlock} from '../../server/plan-model.js';
import {PRIVATE_FIXTURE_ACCOUNTS,privateFixtureAccountsMatch,PRIVATE_FIXTURE_ORIGIN,PRIVATE_FIXTURE_OWNER} from '../vlampie-v5/private-fixture-targets.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';

export const V51_REHEARSAL_TARGETS=Object.freeze({
 'd4d434d0-1339-475c-b207-36c41fbbb735':Object.freeze({gameId:'d4d434d0-1339-475c-b207-36c41fbbb735',marker:'1a01ef1f-20c2-4bab-bcdb-744dde6cd6c2',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,kind:'plingo82',root:'/var/lib/milobingo-v51-private-broadcast-20261216'}),
 '25adab81-caf4-4f25-b6c0-2cc3a30ba93a':Object.freeze({gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a',marker:'c5b67543-005d-42cc-9b80-1c0c36305683',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,kind:'complete-show',root:'/var/lib/milobingo-v51-full-show-20261216'}),
 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6':Object.freeze({gameId:'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',marker:'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,kind:'complete-show',root:'/var/lib/milobingo-v51-full-show-r2-20261216'}),
 'fe57ac30-6154-4f65-8c5a-59709715438b':Object.freeze({gameId:'fe57ac30-6154-4f65-8c5a-59709715438b',marker:'b2a9ee00-4733-4992-b3c3-497dc70d7112',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,kind:'complete-show',root:'/var/lib/milobingo-v51-full-show-r3-20261216'}),
 '6927c706-5b2c-4170-8499-9d9a90af449e':Object.freeze({gameId:'6927c706-5b2c-4170-8499-9d9a90af449e',marker:'c8d8db91-117d-4ff4-89f0-7531a088f4e2',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,kind:'complete-show',root:'/var/lib/milobingo-v51-full-show-r4-20261216'})
});
const sequence=Object.freeze(['plingo','race','stack','wheel','case','pusher','midnight','plingo','race','midnight']);
/** New isolated draft only. No DB/Auth/network/clock/official-result writes.
 * Cards are deliberately identical within a round so two fictitious families
 * can submit a controlled tie. Each actual claim/window/winner remains normal
 * server work. Old fixtures and their cards/results are never inputs. */
export function makeV51RehearsalFixture({gameId,marker,accounts},now=Date.now()){
 const target=V51_REHEARSAL_TARGETS[gameId];check(target&&marker===target.marker&&privateFixtureAccountsMatch(accounts),'v51_factory_binding');
 const {game}=makeV5Fixture({gameId,marker,accounts,roundCount:target.kind==='plingo82'?1:4},now),rounds=game.plan.blocks.filter(block=>block.type==='round');
 game.title=target.kind==='plingo82'?'Besloten V5.1 · Plingo 82 seconden':'Besloten V5.1 · volledige show';
 game.technicalFixture.broadcastTag='vlampie-v5-private-broadcast-v1';game.technicalFixture.broadcastReadyVersion=51;game.technicalFixture.capabilities=['presenter','gpt-live','rehearsal'];
 game.production={...(game.production||{}),calls:{...(game.production?.calls||{}),enabled:true}};
 game.settings.mode='manual';game.settings.minigames=target.kind==='plingo82'?['plingo']:[...new Set(sequence)];
 const full=game.plan.patterns.find(pattern=>pattern.variant==='fixed'&&pattern.freeCenter===true&&pattern.cells.length===25);
 check(full,'v51_factory_full_pattern');
 if(target.kind==='plingo82'){
  const goal=rounds[0].goals.find(goal=>goal.patternId===full.id);check(goal,'v51_factory_full_goal');rounds[0].goals=[goal];
 }else{
  const expected=[[0,4,20,24],[0,1,2,3,4,20,21,22,23,24],Array.from({length:25},(_,index)=>index)];
  check(rounds.length===4&&rounds.every((round,index)=>round.goals.length===(index===3?1:3)&&round.goals.every((goal,goalIndex)=>{const pattern=game.plan.patterns.find(pattern=>pattern.id===goal.patternId);return pattern?.variant==='fixed'&&pattern.freeCenter===true&&JSON.stringify(pattern.cells)===JSON.stringify(expected[index===3?2:goalIndex]);})),'v51_factory_standard_patterns');
 }
 const minigamePlan=[];let cursor=0;
 for(const [index,round]of rounds.entries()){
  round.interval=15;round.newBoard=true;
  for(const goal of round.goals)minigamePlan.push({roundId:round.id,goalId:goal.id,gameCode:target.kind==='plingo82'?'plingo':sequence[cursor++]});
  const card=structuredClone(game.books[0].cards[index]);for(const book of game.books)book.cards[index]=structuredClone(card);
 }
 for(const [index,account]of PRIVATE_FIXTURE_ACCOUNTS.slice(1).entries())for(const book of game.books.slice(index*2,index*2+2)){book.accountId=account.id;book.profileId=account.profileId;book.name=account.name;book.age=9;}
 if(target.kind==='complete-show'){
  const after=new Set([rounds[0].id,rounds[2].id]);
  game.plan.blocks=game.plan.blocks.flatMap(block=>after.has(block.id)?[block,{...createBlock('call',game.plan,'vlampie'),title:'Besloten magisch belmoment',seconds:45,unit:'seconds'}]:[block]);
 }
 game.technicalFixture.v51={version:1,kind:target.kind,minigamePlan};
 // This unpublished in-memory factory has not left the root provisioner.
 // Bind the final immutable four-round/one-round profile before provisioning.
 delete game.rulesPublication;publishGameRules(game,now);
 check(game.status==='draft'&&game.state.drawn.length===0&&game.results.length===0&&!game.orders&&game.books.length===4,'v51_factory_initial_state');
 return {game};
}
