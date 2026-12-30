import {brandId} from './show-brands.js';
import {isP6BFixture} from './vlampie-p6b-fixture.js';
import {isVlampieV51Fixture} from './vlampie-v51-fixture.js';

// Set only by the protected fixture provisioner. makeGame, duplication and
// preparation PUT never copy an incoming browser value into this marker.
export function vlampieV22Profile(game){
 const marker=game?.vlampieV5;
 return brandId(game)==='vlampie'&&marker?.version===1&&marker.rehearsal===true&&marker.profile==='duindorp-v22'&&marker.gameId===game.id&&marker.ownerId===game.ownerId?'duindorp-v22':null;
}
export const VLAMPIE_V22_GAMES=Object.freeze([
 {id:'plingo',name:'Plingo',kind:'pegboard',minimumEntrants:2,maximumEntrants:6,durationSeconds:[45,90]},
 {id:'wheel',name:'Rad van Vlampie',kind:'wheel',minimumEntrants:2,maximumEntrants:6,durationSeconds:[30,60]},
 {id:'race',name:'Bingoballenrace',kind:'race',minimumEntrants:2,maximumEntrants:12,durationSeconds:[45,60]},
 {id:'stack',name:'Stapelstrijd',kind:'stack',minimumEntrants:2,maximumEntrants:6,durationSeconds:[60,90]},
 {id:'case',name:'Gouden Koffer',kind:'case',minimumEntrants:2,maximumEntrants:8,durationSeconds:[45,90]},
 {id:'pusher',name:'Muntschuiver',kind:'pusher',minimumEntrants:2,maximumEntrants:4,durationSeconds:[60,90]},
 {id:'midnight',name:'Poort van Middernacht',kind:'midnight',minimumEntrants:2,maximumEntrants:128,durationSeconds:[30,60]},
].map(game=>Object.freeze({...game,durationSeconds:Object.freeze(game.durationSeconds),profile:'duindorp-v22',fallback:'announcement',description:'Presentatie van de vooraf door de spelserver vastgelegde winnaar. Bij ontbrekende studio-uitvoer volgt een gewone 2D-bekendmaking.'})));
export function vlampieV22Eligible(game,count=null){
 if(!vlampieV22Profile(game))return [];
 const selected=Array.isArray(game.settings?.minigames)?game.settings.minigames:VLAMPIE_V22_GAMES.map(game=>game.id);
 const planned=vlampieV51PlannedMinigame(game);
 return VLAMPIE_V22_GAMES.filter(entry=>selected.includes(entry.id)&&(planned===null||entry.id===planned)&&(count===null||Number.isInteger(count)&&count>=entry.minimumEntrants&&count<=entry.maximumEntrants));
}

/** Only the protected fixture provisioner writes technicalFixture. This fixes
 * the presentation order in a published private rehearsal, never its winner,
 * finalist order or seed. Historical V5 fixtures and ordinary shows keep their
 * existing random selection. Malformed V5.1 plans fail closed with no native
 * game rather than selecting a different presentation by accident. */
export function vlampieV51PlannedMinigame(game){
 const fixture=game?.technicalFixture,plan=fixture?.v51;
 if(!plan)return null;
 if(!isVlampieV51Fixture(game)||!vlampieV22Profile(game)||game.brandId!=='vlampie'||game.origin!=='https://milo-staging.dgwebservices.nl'||plan.version!==1||!['plingo82','complete-show'].includes(plan.kind)||!Array.isArray(plan.minigamePlan)||plan.minigamePlan.length<1||plan.minigamePlan.length>32)return '';
 const rounds=game.plan?.blocks?.filter(block=>block.type==='round')||[],goals=rounds.flatMap(round=>(round.goals||[]).map(goal=>({roundId:round.id,goalId:goal.id}))),seen=new Set();
 if(goals.length!==plan.minigamePlan.length||plan.minigamePlan.some((entry,index)=>!entry||Object.keys(entry).sort().join(',')!=='gameCode,goalId,roundId'||entry.roundId!==goals[index].roundId||entry.goalId!==goals[index].goalId||!VLAMPIE_V22_GAMES.some(game=>game.id===entry.gameCode)||seen.has(entry.roundId+':'+entry.goalId)||!seen.add(entry.roundId+':'+entry.goalId)))return '';
 const round=rounds[game.state?.roundIndex],goal=round?.goals?.[game.state?.goalIndex];
 return plan.minigamePlan.find(entry=>entry.roundId===round?.id&&entry.goalId===goal?.id)?.gameCode||'';
}

// An ordinary show with a local studio export. It has no V5 rehearsal
// capabilities. A presentation is chosen only after the winner is saved.
export function isOudejaarsShow(game){
 const plan=game?.plan,blocks=plan?.blocks;
 return game?.brandId==='vlampie'&&(!game.technicalFixture&&!game.vlampieV5||isP6BFixture(game))&&plan?.leadId==='vlampie'&&Array.isArray(blocks)&&
   blocks.filter(b=>b.type==='round').length===4&&
   ['v31-intro','v31-loting-1','v31-loting-2','v31-loting-3','v31-outro'].every(id=>blocks.some(b=>b.id===id));
}
export function oudejaarsSpel(game,count){
 if(!isOudejaarsShow(game)||!Number.isInteger(count))return null;
 const eligible=VLAMPIE_V22_GAMES.filter(g=>count>=g.minimumEntrants&&count<=g.maximumEntrants);
 if(!eligible.length)return null;
 if(game.state.roundIndex===3)return 'midnight';
 // Least used first, in catalogue order for ties. Never truncate the field.
 const uses=g=>game.results.filter(r=>r.type==='bingo'&&r.oudejaarsSpel===g.id).length;
 return eligible.sort((a,b)=>uses(a)-uses(b))[0].id;
}
