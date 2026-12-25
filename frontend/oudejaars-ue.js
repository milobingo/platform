import {VLAMPIE_V22_GAMES,isOudejaarsShow} from '../server/vlampie-v5-minigames.js';

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
export function laatsteSpel(game){
 if(!isOudejaarsShow(game))return null;
 return game.results.findLast(r=>r.type==='bingo'&&r.oudejaarsSpel&&r.acknowledged===true)??null;
}

// The operator can only export a saved decision. Never include a profile,
// ticket, name, book, account, QR code or contact address.
export function oudejaarsExport(game,resultId){
 const result=game.results.find(r=>r.id===resultId);
 const fail=()=>{throw Error('Geen passende vastgelegde uitslag. Vernieuw de regie.');};
 if(!isOudejaarsShow(game)||game.cancelledAt||!result||result.type!=='bingo')fail();
 const r=result,round=game.plan.blocks.filter(b=>b.type==='round')[r.roundIndex];
 if(!round||r.roundId!==round.id||!Number.isInteger(r.roundIndex)||!Number.isInteger(r.goalIndex)||
   !r.goalId||round.goals[r.goalIndex]?.id!==r.goalId||!Number.isSafeInteger(r.createdAt)||r.createdAt<=0)fail();
 if(r.acknowledged===false){
  const state=game.state;
  if(state.resultId!==r.id||state.epoch!==r.epoch||state.roundIndex!==r.roundIndex||state.goalIndex!==r.goalIndex||state.phase!=='result')fail();
 }else if(r.acknowledged!==true||laatsteSpel(game)!==r)fail();
 const spec=VLAMPIE_V22_GAMES.find(g=>g.id===r.oudejaarsSpel);
 const entrantIds=r.entrants?.map(c=>c.id);
 if(!spec||!entrantIds||entrantIds.length<spec.minimumEntrants||entrantIds.length>spec.maximumEntrants||
    new Set(entrantIds).size!==entrantIds.length||!entrantIds.includes(r.winner?.id)||
    ![game.id,r.id,r.epoch,...entrantIds].every(uuid))fail();
 return {version:1,gameId:game.id,resultId:r.id,roundIndex:r.roundIndex,goalIndex:r.goalIndex,epoch:r.epoch,
  gameCode:spec.id,preparedAt:r.createdAt,entrantIds,winnerId:r.winner.id,acknowledged:r.acknowledged};
}

// A separate synthetic session shared by the seven local practice files.
const trialId='00000000-0000-4000-8000-000000000031';
export function oefenExport(gameCode){
 const index=VLAMPIE_V22_GAMES.findIndex(g=>g.id===gameCode);
 if(index<0)throw Error('Onbekend oefenspel.');
 const entrantIds=Array.from({length:4},()=>crypto.randomUUID());
 return {version:1,gameId:trialId,resultId:crypto.randomUUID(),roundIndex:0,goalIndex:0,epoch:crypto.randomUUID(),
   gameCode,preparedAt:Date.now(),entrantIds,winnerId:entrantIds[index%4],acknowledged:true};
}
