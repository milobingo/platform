import {BingoError} from './bingo-model.js';
import {disarmProgramMedia} from './vlampie-v5-program-media.js';
import {holdVlampieV5Media} from './vlampie-v5-media-state.js';

export const PRESHOW_COUNTDOWN_MS=300000;
export const PRESHOW_COMMANDS=Object.freeze(['wait','countdown-start','countdown-pause','countdown-resume','countdown-reset','intro']);
const id=value=>typeof value==='string'&&/^[\w-]{8,100}$/.test(value);
const cueId=value=>typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/.test(value);
const time=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const fail=(message,code='preshow_state',status=409)=>{throw new BingoError(message,status,code);};

export function preShowAvailable(game){
 return game?.brandId==='vlampie'&&game.status==='draft'&&!game.startedAt&&!game.cancelledAt&&!game.cancellation&&!game.v5Operations?.archive?.at;
}
export function assertPreShowAvailable(game){
 if(!preShowAvailable(game))fail('De voorfase is alleen beschikbaar vóór de officiële bingostart.','preshow_closed');
}

// Deadlines are server-owned. A GET derives elapsed time without writing a
// transition, moving the game clock or starting any part of the bingo.
export function preShowState(game,now=Date.now()){
 const raw=game.showMoments?.preShow,source=raw?.countdown||{};
 const remaining=Number.isSafeInteger(source.remainingMs)&&source.remainingMs>=0&&source.remainingMs<=PRESHOW_COUNTDOWN_MS?source.remainingMs:PRESHOW_COUNTDOWN_MS;
 let status=['idle','running','paused','elapsed'].includes(source.status)?source.status:'idle';
 const endsAt=status==='running'?time(source.endsAt):null;
 const remainingMs=status==='running'&&endsAt!==null?Math.min(PRESHOW_COUNTDOWN_MS,Math.max(0,endsAt-now)):status==='elapsed'?0:remaining;
 if(status==='running'&&(endsAt===null||remainingMs===0))status='elapsed';
 const storedIntro=raw?.intro,intro=id(storedIntro?.intentId)&&time(storedIntro.requestedAt)!==null?{
  intentId:storedIntro.intentId,requestedAt:storedIntro.requestedAt,
  status:['requested','playing','paused','ended','failed'].includes(storedIntro.status)?storedIntro.status:'requested',
  startedAt:time(storedIntro.startedAt),endedAt:time(storedIntro.endedAt)
 }:null;
 const available=preShowAvailable(game);
 return {version:1,revision:Number.isSafeInteger(raw?.revision)&&raw.revision>=0?raw.revision:0,
  mode:['wait','countdown','intro'].includes(raw?.mode)?raw.mode:'wait',
  available,active:available&&game.showMoments?.display?.preShow?.version===1,
  updatedAt:time(raw?.updatedAt),
  countdown:{durationMs:PRESHOW_COUNTDOWN_MS,status,remainingMs,endsAt:status==='running'?endsAt:null,startedAt:time(source.startedAt),pausedAt:time(source.pausedAt)},
  intro,introIntentId:intro?.intentId||null,introRequestedAt:intro?.requestedAt??null};
}

export function preShowDisplay(game,now=Date.now()){
 const display=game.showMoments?.display;
 if(display?.preShow?.version!==1)return display??null;
 const state=preShowState(game,now);
 // Stored pre-show intentions never cover the official running show.
 if(!state.available)return null;
 return {...display,end:state.mode==='countdown'&&state.countdown.status==='running'?state.countdown.endsAt:null,preShow:state};
}

export function applyPreShow(game,action,requestId,now=Date.now()){
 assertPreShowAvailable(game);
 if(!id(requestId)||!PRESHOW_COMMANDS.includes(action.command)||!Number.isSafeInteger(action.expectedRevision)||action.expectedRevision<0)fail('Controleer de voorfasehandeling.','preshow_input',400);
 const current=preShowState(game,now);
 if(action.expectedRevision!==current.revision)fail('De voorfase is in een ander venster gewijzigd. Vernieuw de actuele stand.','preshow_conflict');
 const countdown={...current.countdown},command=action.command;
 if(command==='countdown-start'){
  if(countdown.status!=='idle')fail('Gebruik Hervat voor een gepauzeerde teller, of Reset voor een nieuwe vijf minuten.');
  Object.assign(countdown,{status:'running',remainingMs:PRESHOW_COUNTDOWN_MS,startedAt:now,endsAt:now+PRESHOW_COUNTDOWN_MS,pausedAt:null});
 }else if(command==='countdown-pause'){
  if(countdown.status!=='running')fail('Alleen een lopende aftelling kan worden gepauzeerd.');
  Object.assign(countdown,{status:'paused',endsAt:null,pausedAt:now});
 }else if(command==='countdown-resume'){
  if(countdown.status!=='paused'||!countdown.remainingMs)fail('Alleen een gepauzeerde aftelling kan worden hervat.');
  Object.assign(countdown,{status:'running',endsAt:now+countdown.remainingMs,pausedAt:null});
 }else if(command==='countdown-reset'){
  Object.assign(countdown,{status:'idle',remainingMs:PRESHOW_COUNTDOWN_MS,startedAt:null,endsAt:null,pausedAt:null});
 }else if(countdown.status==='running')Object.assign(countdown,{status:'paused',endsAt:null,pausedAt:now});
 const m=game.showMoments;
 const previousIntro=m.preShow?.intro;
 const intro=command==='intro'?{intentId:crypto.randomUUID(),requestedAt:now,status:'requested'}:previousIntro?structuredClone(previousIntro):null;
 if(command!=='intro'&&intro?.status==='playing')intro.status='paused';
 const state={version:1,revision:current.revision+1,mode:command==='wait'?'wait':command==='intro'?'intro':'countdown',updatedAt:now,countdown,intro};
 // The same game transaction pauses the existing media queue. Changing a
 // screen must not leave a previous intro or automatic media schedule playing.
 disarmProgramMedia(game,'preshow-change',now);
 holdVlampieV5Media(game,'preshow-change',now);
 m.preShow=state;
 const texts=m.screens?.start||{title:'Welkom bij de bingo!',line:'Pak je boekje en stift. We beginnen zo.'};
 m.display={type:'screen',screen:'start',title:command==='intro'?'Introfilm':command.startsWith('countdown-')?'We beginnen over':texts.title,
  line:command==='intro'?'Intro aangevraagd. Laden en afspelen wachten op bevestiging.':texts.line,end:countdown.status==='running'&&state.mode==='countdown'?countdown.endsAt:null,preShow:{version:1}};
 return preShowState(game,now);
}

// Internal hook for the existing validated programme-output ACK. This is not a
// host action. Calling code must first accept the real output/media receipt in
// the same transaction. No click can set an intro to playing or ended.
export function confirmPreShowIntro(game,receipt,now=Date.now()){
 const intro=game.showMoments?.preShow?.intro,state=game.showMoments?.preShow;
 if(!preShowAvailable(game)||state.mode!=='intro'||!intro||receipt.intentId!==intro.intentId)return false;
 if(!cueId(receipt.cueId)||receipt.cueId!=='preshow-intro:'+intro.intentId||!id(receipt.playbackId)||!id(receipt.outputId)||!Number.isSafeInteger(receipt.generation)||receipt.generation<1||!['playing','paused','ended','failed'].includes(receipt.state))fail('De introbevestiging heeft geen geldige uitvoerbinding.','preshow_receipt',400);
 const binding={cueId:receipt.cueId,playbackId:receipt.playbackId,outputId:receipt.outputId,generation:receipt.generation};
 const same=!!intro.receipt&&Object.keys(binding).every(key=>intro.receipt[key]===binding[key]);
 if(intro.receipt&&!same)fail('Deze introbevestiging hoort bij een andere uitvoer.','preshow_receipt');
 if(receipt.state==='ended'&&(!same||time(intro.startedAt)===null||!['playing','paused','ended'].includes(intro.status)))fail('Een intro-einde vereist eerder bevestigd afspelen door dezelfde uitvoer.','preshow_receipt');
 if(intro.status==='ended')return same&&receipt.state==='ended';
 if(intro.status===receipt.state&&same)return true;
 intro.receipt=binding;intro.status=receipt.state;
 if(receipt.state==='playing')intro.startedAt=now;
 if(receipt.state==='ended')intro.endedAt=now;
 state.revision++;state.updatedAt=now;
 return true;
}
