import {hostDemoFetch} from './family-demo.js';
import {makeGame} from '../server/bingo-model.js';
import {localSnapshot,localSelection,localShowList,lastShow,existingRehearsal,initRehearsal,firstParticipant} from '../regie-api.js';
import {linkStudio} from '../studio-api.js';
import {linkLocalRound} from '../linked-round.js';
import {pauseForDraw,momentBlocked,send,current} from '../momenten/store.js';
import {personId,fresh as nieuweMomenten,keyFor} from '../momenten/model.js';
import {oudejaar,store} from '../development/storage.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {lotingPrijzen,verrassing} from './oudejaarsprijzen.js';

function rehearsal(brand, fresh) {
 const previous=existingRehearsal(brand);
 if(previous&&(!fresh||oudejaar)){
   if(previous.status==='running'){previous.state.paused=true;previous.state.pending=null;}
   return previous;
 }
 const input={timeZone:'Europe/Amsterdam',brandId:brand,title:'Vlampie’s Oudejaarsbingo',date:oudejaar?'2026-12-31T11:00':'2026-12-31T14:00',roundCount:4};
 const game=initRehearsal(makeGame(input,'rehearsal',location.origin));
 if(oudejaar){
   for(const blok of game.plan.blocks)if(blok.type==='round')blok.interval=14;
   game.plan=lotingPrijzen(maakOudejaarsplan(game.plan,{claimSeconds:game.settings.claimSeconds}));
   for(const prijs of game.plan.prizes)Object.assign(prijs,{title:verrassing,description:'',image:''});
   const momenten=nieuweMomenten();
   for(const cue of momenten.cues)cue.prizeId='v31-prijs-loting-'+cue.round;
   if(store.getItem(keyFor(game.id))===null)store.setItem(keyFor(game.id),JSON.stringify(momenten));
 }
 localSnapshot(game);
 return game;
}

function rememberGame(engine) {
 const g=engine.game;
 if(engine.loading||engine.isOutput||!engine.localPreviewAvailable||!engine.demo||!g||engine.dirty||
    g.ownerId==='unselected'||location.hash.includes('/screen/'))return;
 const s=g.state;
 const key=JSON.stringify([g.id,g.status,g.revision,g.preparationRevision,g.broadcastRevision,g.books.length,g.batches.length,g.results.length,s.blockIndex,s.roundIndex,s.goalIndex,s.phase,s.paused,s.drawn.length,s.lastCommit?.number,s.goalWon,s.resultId,s.window?.id,s.window?.status,s.window?.claims?.length]);
 if(key===engine.lastPreviewSave)return;
 engine.lastPreviewSave=key;
 localSnapshot(g);
 if(!g.siteRehearsal)engine.games=localShowList();
}

async function reserveCaller(game,entry) {
 const id=personId(entry);
 if(momentBlocked(game.id)||current(game.id).history.some(h=>h.id===id))
   throw Error('Deze speler is al gebeld of er is nog een loting bezig.');
 await send(game.id,{type:'remember',id,name:entry.name});
}

function demoReply(review,characterId){
  const {name,text:question,id:messageId,memberId}=review.source;
   const line=review.text?'Wat fijn dat je erbij bent! Speuren jullie thuis mee naar de vier hoeken? Kijk goed op je kaart, ook bij het volgende nummer.':/hoeken|patroon|bingo/i.test(question)?'We spelen voor de vier hoeken. Heb je ze alle vier? Druk dan op de bingoknop!':/verdween|sterretje|truc/i.test(question)?'Dat sterretje zit nog steeds verstopt. Kijk maar eens heel goed als we straks weer gaan toveren!':'Wat leuk dat je meespeelt! Hou je stift maar klaar voor het volgende nummer.';
   return {action:'reply',name,question,messageId,memberId,characterId,text:'Dank je wel, '+name+'! '+line};
}

export const preview = {
  demoReply,hostDemoFetch,
  linkStudio,linkLocalRound,rehearsal,rememberGame,localSnapshot,localSelection,localShowList,
  lastShow,firstParticipant,pauseForDraw,momentBlocked,reserveCaller,
  hasCalled:(game,entry)=>current(game.id).history.some(h=>h.id===personId(entry))
};
