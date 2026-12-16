import {LIVE_CALL_LINES} from './live-call-script.js';
export const V51_CALL_SCRIPT_VERSION='vlampie-call-v51-2-short';
export const LIVE_CALL_REACTIONS=Object.freeze({reactionStars:'Wat schitteren die sterren prachtig! Een groot applaus voor onze toverassistent en voor iedereen die thuis meedeed!',reactionBubbles:'Kijk eens naar al die vrolijke bubbels! Samen maken jullie er een feest van. Een groot applaus voor onze toverassistent!'});
// Only the explicitly authorized V5.1 call profile uses this shorter edition.
// Ordinary Milo and the earlier Vlampie fixtures keep their original scripts.
export const V51_CALL_LINES=Object.freeze({
 winnerGreeting:'Gefeliciteerd met je bevestigde bingo en prijs!',
 winnerQuestion:'Hoe voelt dat? Vertel maar!',
 winnerThank:'Geniet van je prijs! Dank je wel! Dag!',
 greeting:'Hoi toverassistent! Ben je klaar?',
 choice:'Kies maar: sterren of bubbels?',
 stars:'Sterren! Tovervingers klaar!',
 bubbles:'Bubbels! Tovervingers klaar!',
 countdown:'Drie, twee, één! Toverpret!',
 thank:'Wat mooi! Dank je wel! Kijk en speel weer mee. Dag!',
 fallback:'Geen probleem! We toveren samen. Drie, twee, één! Toverpret!'
});
export const V51_CALL_REACTIONS=Object.freeze({reactionStars:'Wauw, wat fonkelt dat!',reactionBubbles:'Ha, wat een bellenfeest!'});
export const V51_CALL_PROFILE='vlampie-v51-presenter-v1';
export const callLineText=(key,profile)=>profile===V51_CALL_PROFILE?(V51_CALL_LINES[key]||V51_CALL_REACTIONS[key]||''):(LIVE_CALL_LINES[key]||LIVE_CALL_REACTIONS[key]||'');
export const V51_CALL_OPERATOR_RESERVE_MS=15000;
export const V51_CALL_MAGIC_VISUAL_MS=Object.freeze({stars:9000,bubbles:6000});
/** Use measured cached WAV durations, including their real silence tails.
 * No estimated word count, time compression or extension of liveUntil. */
export function v51PreparedCallBudget(entries,{characterId,secondPresenterId,maxSeconds=45}={}){
 const routes=['stars','bubbles'].map(choice=>{
  const keys=['greeting','choice',choice,'countdown','thank'].map(callKey=>({callKey,characterId}));
  if(secondPresenterId)keys.push({callKey:choice==='stars'?'reactionStars':'reactionBubbles',characterId:secondPresenterId});
  const clips=keys.map(key=>{const matches=entries.filter(item=>item.characterId===key.characterId&&item.callKey===key.callKey);return matches.length===1&&Number.isFinite(matches[0].durationMs)&&matches[0].durationMs>0?matches[0]:null;}),ready=clips.every(Boolean),effectMs=V51_CALL_MAGIC_VISUAL_MS[choice],audioEffectMs=choice==='stars'?1300:1050,speechMs=ready?clips.reduce((n,item)=>n+item.durationMs,0):null,totalMs=ready?speechMs+effectMs+V51_CALL_OPERATOR_RESERVE_MS:null;
  return {choice,ready,speechMs,effectMs,audioEffectMs,visualMs:effectMs,operatorReserveMs:V51_CALL_OPERATOR_RESERVE_MS,totalMs,fits:ready&&Number.isInteger(maxSeconds)&&maxSeconds>=30&&maxSeconds<=45&&totalMs<=maxSeconds*1000};
 });
 return {version:1,scriptVersion:V51_CALL_SCRIPT_VERSION,characterId,secondPresenterId:secondPresenterId||null,maxSeconds,routes,ready:routes.every(route=>route.ready),fits:routes.every(route=>route.fits)};
}
export const CALL_LINE_LABELS=Object.freeze({winnerGreeting:'Winnaar feliciteren',winnerQuestion:'Winnaar aan het woord',winnerThank:'Winnaar bedanken',greeting:'Toverassistent begroeten',choice:'Keuze uitleggen',stars:'Sterren bevestigen',bubbles:'Bubbels bevestigen',countdown:'Samen aftellen',thank:'Bedanken en terugkijken',fallback:'Geen antwoord · brug',reactionStars:'Tweede presentator · sterren',reactionBubbles:'Tweede presentator · bubbels'});
// Spoken input is a proposal for the operator. Ambiguous or negated input
// never selects an effect, and a model response is never treated as input.
export function magicChoiceProposal(text){
 if(typeof text!=='string'||text.length>300)return null;
 const words=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
 if(/\b(?:niet|geen|nee|misschien|weet niet|allebei|beide)\b/u.test(words))return null;
 const stars=/\b(?:ster|sterren)\b/u.test(words),bubbles=/\b(?:bubbel|bubbels|bellen|zeepbellen)\b/u.test(words);
 return stars!==bubbles?(stars?'stars':'bubbles'):null;
}
