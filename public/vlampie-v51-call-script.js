import {LIVE_CALL_LINES} from './live-call-script.js';
export const V51_CALL_SCRIPT_VERSION='vlampie-call-v51-1';
export const LIVE_CALL_REACTIONS=Object.freeze({reactionStars:'Wat schitteren die sterren prachtig! Een groot applaus voor onze toverassistent en voor iedereen die thuis meedeed!',reactionBubbles:'Kijk eens naar al die vrolijke bubbels! Samen maken jullie er een feest van. Een groot applaus voor onze toverassistent!'});
export const callLineText=key=>LIVE_CALL_LINES[key]||LIVE_CALL_REACTIONS[key]||'';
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
