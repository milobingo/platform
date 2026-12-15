import {brandId} from './show-brands.js';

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
 return VLAMPIE_V22_GAMES.filter(entry=>selected.includes(entry.id)&&(count===null||Number.isInteger(count)&&count>=entry.minimumEntrants&&count<=entry.maximumEntrants));
}
