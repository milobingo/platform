import {isP6BFixture} from './vlampie-p6b-fixture.js';
import {p6bReturnCandidates} from '../public/p6b-return-cue.js';
import {v51ImportedClipKey} from './vlampie-v51-call-media.js';
import {v51PresenterConfiguration} from './vlampie-v51-presenter-scope.js';
import {LIVE_CALL_REACTIONS,V51_CALL_LINES,V51_CALL_REACTIONS} from '../public/vlampie-v51-call-script.js';
import {isNativePresentationFixture} from './native-presentation-fixture.js';
import {BingoStore} from './bingo-store.js';
import {CharacterSettingsStore} from './character-settings.js';
import {characterVoiceKey,voicePath,fixedSpeechFor} from './voice-cache.js';
import {splitSpeechText} from '../public/speech-text.js';
import {SPEECH_POLICY_VERSION,showSpeechOptions,roundSpeech,prizeSpeech,MILO_BANTER,NUMBER_NINE_AUDIENCE} from '../public/bingo-speech.js';
import {showBrand} from './show-brands.js';
import {MAGIC_CUES} from './magic-cues.js';
import {CHARACTER_IDS} from './characters.js';
import {LIVE_CALL_LINES} from '../public/live-call-script.js';
import {vlampieV22Profile} from './vlampie-v5-minigames.js';
import {assertVlampieV5FixtureAccess} from './vlampie-v5-fixture.js';
import {v51WinnerSpeechCandidates,v51WinnerSpeechBinding,V51_WINNER_SPEECH_VERSION} from './vlampie-v51-winner-speech.js';

const problem=(message,status=409,code='show_audio_unavailable')=>Object.assign(new Error(message),{status,code});
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),byte=>byte.toString(16).padStart(2,'0')).join('');
export const MAX_SHOW_AUDIO_ITEMS=3000;
export function showCallPresenters(game,{presenterIds=[]}={}){
 const plan=game.plan,presenters=new Set(),v5=!!vlampieV22Profile(game),add=id=>{if(v5?id==='vlampie'||presenterIds.includes(id):CHARACTER_IDS.includes(id))presenters.add(id);};
 add(plan.leadId||(v5?'vlampie':'milo'));add(plan.cohostId);for(const id of presenterIds)add(id);
 for(const block of plan.blocks){add(block.speakerId);for(const turn of block.dialogue||[])add(turn.speakerId);}
 for(const cue of plan.manualCues||[])add(cue.speakerId);
 // Keep deliberately chosen presenters for the rest of this show, including
 // completed/skipped cues: closing a conversation must never invalidate the
 // prepared bank. Available but unused profiles do not add preparation work.
 for(const cue of game.callCues||[])add(cue.characterId);
 return [...presenters];
}
export function showAudioScripts(game,{presenterIds=[]}={}){
 const plan=game.plan,lead=plan.leadId||(game.brandId==='vlampie'?'vlampie':'milo'),brand=game.brandId==='vlampie'?'vlampie':'milo',scripts=[],roundSpeakers=new Set([lead]),v51=presenterIds.length>0&&isNativePresentationFixture(game);
 const add=(text,characterId=lead,kind='plan',id=null)=>{if(typeof text==='string'&&text.trim())for(const [chunkIndex,chunk] of splitSpeechText(text).entries())scripts.push({text:chunk.trim(),characterId,kind,id,chunkIndex});};
 add(showBrand(brand).intro,lead,'opening','brand-opening');
 for(const block of plan.blocks){
  const speaker=block.speakerId||lead;
  if(block.type==='round'){
   roundSpeakers.add(speaker);
   for(const goal of block.goals){const pattern=plan.patterns.find(item=>item.id===goal.patternId),prize=plan.prizes.find(item=>item.id===goal.prizeId);if(pattern)add(roundSpeech(block.title,pattern.title),speaker,'round',goal.id);if(prize)add(plan.prizeSpeeches?.find(x=>x.roundId===block.id&&x.goalId===goal.id)?.text||prizeSpeech(prize.title),speaker,'prize',goal.id);}
  }else if(block.type==='explanation'&&block.explanationSteps?.length){for(const [index,step]of block.explanationSteps.entries())add(step.text,speaker,'explanation',block.id+'-'+index);}
  else if(block.type!=='show')add(block.text,speaker,'plan',block.id);
  if(block.type==='random-call'){add(block.fallbackText,speaker,'call-fallback',block.id);for(const [key,text] of Object.entries(block.preparedCallLines||{}))add(text,speaker,'live-call-block',block.id+':'+key);}
  if(block.type==='guest')for(const [index,turn] of (block.dialogue||[]).entries())add(turn.text,turn.speakerId||speaker,'dialogue',block.id+'-'+index);
 }
 for(const cue of plan.manualCues||[])add(cue.text,cue.speakerId||lead,'manual',cue.id);
 for(const speaker of roundSpeakers){for(const item of fixedSpeechFor(brand,showSpeechOptions(game)))add(item.text,speaker,item.id.startsWith('ball-')?'number':'fixed',item.id);if(brand==='milo'){for(const cue of MILO_BANTER)add(cue.text,speaker,'banter',cue.id);add(NUMBER_NINE_AUDIENCE.text,speaker,'banter',NUMBER_NINE_AUDIENCE.id);}}
 if(brand==='milo')for(const cue of MAGIC_CUES)add(cue.intro,'milo','magic',cue.id);
 // Prepare only this show's chosen cast, including a deliberately scheduled
  // manual presenter. Other profiles remain available for an explicit change.
 // These scripts never contain a child's name or information from backstage.
 if(brand==='milo'||vlampieV22Profile(game))for(const speaker of showCallPresenters(game,{presenterIds}))for(const [key,text] of Object.entries(v51?V51_CALL_LINES:LIVE_CALL_LINES))add(text,speaker,'live-call',key);
 if(presenterIds.length)for(const speaker of presenterIds)for(const [key,text]of Object.entries(v51?V51_CALL_REACTIONS:LIVE_CALL_REACTIONS))add(text,speaker,'live-call-reaction',key);
 if(isP6BFixture(game))for(const [index,text]of p6bReturnCandidates().entries())add(text,lead,'return-cue','p6b-return:'+index);
 if(v51)for(const [index,text]of v51WinnerSpeechCandidates(game).entries())add(text,lead,'official-winner',V51_WINNER_SPEECH_VERSION+':'+index);
 return scripts;
}
export async function buildShowAudioManifest(env,owner,gameId,{includeReadiness=true}={}){
 if(typeof gameId!=='string'||!gameId||gameId.length>100)throw problem('Kies eerst de juiste opgeslagen show.',400,'invalid_game');
 const row=await new BingoStore(env.DB).game(gameId);if(!row||row.owner_id!==owner)throw problem('Deze show hoort niet bij jouw regie.',403,'forbidden');
 const game=row.data;assertVlampieV5FixtureAccess(env,game,{user:owner,admin:true});if(game.cancelledAt||game.status==='finished')throw problem('Deze show is beëindigd. De presentator blijft stil.',409,'show_cancelled');
 const settings=await new CharacterSettingsStore(env.DB).read(owner),characters=new Map(settings.characters.map(character=>[character.id,character])),items=[],seen=new Map();
 for(const script of showAudioScripts(game,{presenterIds:v51PresenterConfiguration(env,game)?.presenters||[]})){
  const character=characters.get(script.characterId);if(!character)throw problem('Een spreker uit het draaiboek is niet beschikbaar.',400,'invalid_character');
  const speed=character.speed,baseKey=await characterVoiceKey(owner,character,speed,script.text),resolved=await v51ImportedClipKey(env,game,character.id,script.text,baseKey),key=resolved.clip,previous=seen.get(key);
  if(previous){previous.sources.push({kind:script.kind,id:script.id,chunkIndex:script.chunkIndex});continue;}
  const item={key,clip:key,characterId:character.id,characterRevision:character.revision,speed,text:script.text,kind:script.kind,id:script.id,sources:[{kind:script.kind,id:script.id,chunkIndex:script.chunkIndex}],ready:false,durationMs:null,...(resolved.imported?{requiresImportApproval:true}:{})};seen.set(key,item);items.push(item);
  if(items.length>MAX_SHOW_AUDIO_ITEMS)throw problem('Het draaiboek bevat te veel verschillende stemfragmenten. Verdeel het over meerdere shows.',413,'show_audio_capacity');
 }
 const winnerBinding=v51WinnerSpeechBinding(game),fingerprint=await hash([SPEECH_POLICY_VERSION,game.id,game.preparationRevision||0,items.map(item=>[item.key,item.sources]),...(winnerBinding?[winnerBinding]:[])]);
 if(includeReadiness){
  let index=0;await Promise.all(Array.from({length:Math.min(6,items.length)},async()=>{while(index<items.length){const item=items[index++],path=voicePath(owner,item.key),file=env.SETTINGS?.head?await env.SETTINGS.head(path):await env.SETTINGS?.get(path);item.ready=!!file&&file.customMetadata?.policyVersion===SPEECH_POLICY_VERSION&&file.customMetadata?.scriptVerified==='true';const duration=Number(file?.customMetadata?.durationMs);if(item.ready&&Number.isFinite(duration)&&duration>0&&duration<=120000)item.durationMs=duration;}}));
 }
 const ready=items.filter(item=>item.ready).length;
 return {version:1,gameId:game.id,policyVersion:SPEECH_POLICY_VERSION,fingerprint,items,total:items.length,ready,complete:includeReadiness&&ready===items.length};
}
export function scopedShowAudioManifest(manifest){return {version:manifest.version,gameId:manifest.gameId,policyVersion:manifest.policyVersion,fingerprint:manifest.fingerprint,total:manifest.total,ready:manifest.ready,complete:manifest.complete,items:manifest.items.map(({key,clip,durationMs,ready,characterId,sources})=>{const call=sources.find(source=>['live-call','live-call-reaction'].includes(source.kind)),callBindings=sources.filter(source=>source.kind==='live-call-block').map(source=>{const split=source.id.lastIndexOf(':');return {callBlockId:source.id.slice(0,split),callKey:source.id.slice(split+1),characterId};}),number=sources.find(source=>source.kind==='number'&&/^ball-\d+$/.test(source.id||''));return {key,clip,durationMs,ready,...(callBindings.length?{callBindings}:{}),...(number?{officialNumber:Number(number.id.slice(5))}:{}),...(call?{callKey:call.id,characterId}: {})};})};}
