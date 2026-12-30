import {V51_CALL_LINES,V51_CALL_REACTIONS,V51_CALL_SCRIPT_VERSION,CALL_LINE_LABELS,v51PreparedCallBudget} from '../public/vlampie-v51-call-script.js';
import {savedCharacter,CharacterSettingsStore} from './character-settings.js';
import {characterVoiceKey,voicePath,waveDurationMs} from './voice-cache.js';
import {SPEECH_POLICY_VERSION} from '../public/bingo-speech.js';
import {v51PresenterConfiguration} from './vlampie-v51-presenter-scope.js';
const problem=(message,code='v51_call_audio',status=409)=>Object.assign(Error(message),{code,status});
export const bytesHash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const textHash=text=>bytesHash(new TextEncoder().encode(text));
export async function v51ImportedClipKey(env,game,characterId,text,baseClip){
 if(!v51PresenterConfiguration(env,game))return {clip:baseClip,imported:false};
 const key=Object.entries({...V51_CALL_LINES,...V51_CALL_REACTIONS}).find(([,line])=>line===text.trim())?.[0],draft=game.v5Presenter?.callDrafts?.find(row=>row.characterId===characterId&&row.callKey===key);
 if(!key||!draft?.assetId)return {clip:baseClip,imported:false};
 return {clip:await textHash(JSON.stringify(['vlampie-v51-import-v1',game.id,key,baseClip,draft.assetId])),imported:true};
}
function callSpeechText(env,game,characterId,callKey){
 const config=v51PresenterConfiguration(env,game);if(!config||!config.presenters.includes(characterId))throw problem('Deze belspraak hoort niet bij deze besloten V5.1-show.','not_found',404);
 const text=V51_CALL_LINES[callKey]||V51_CALL_REACTIONS[callKey];if(!text)throw problem('Kies een vaste beltekst.');
 return text;
}
async function itemForCharacter(env,game,characterId,callKey,character){
 const text=callSpeechText(env,game,characterId,callKey),clip=await characterVoiceKey(game.ownerId,character,character.speed,text),hash=await textHash(text),resolved=await v51ImportedClipKey(env,game,characterId,text,clip);
 return {version:1,scriptVersion:V51_CALL_SCRIPT_VERSION,callKey,label:CALL_LINE_LABELS[callKey],text,textHash:hash,characterId,characterName:character.name,characterRevision:character.revision,speed:character.speed,clip:resolved.clip};
}
export async function callSpeechItem(env,game,characterId,callKey){
 callSpeechText(env,game,characterId,callKey);
 return itemForCharacter(env,game,characterId,callKey,await savedCharacter(env,game.ownerId,characterId));
}
export function callSpeechBinding(item,asset){return JSON.stringify([1,item.scriptVersion,item.callKey,item.textHash,item.characterId,item.characterRevision,item.speed,item.clip,asset.sha256,asset.durationMs,asset.size]);}
async function readBytes(object){const bytes=object?.arrayBuffer?new Uint8Array(await object.arrayBuffer()):object?.body?new Uint8Array(await new Response(object.body).arrayBuffer()):null;if(!bytes||bytes.length<44||bytes.length>6*1024*1024)throw problem('Gebruik een volledig WAV-fragment van maximaal 6 MiB.');return bytes;}
async function inspectAudio(env,game,item,draft){
 const imported=!!draft?.assetId,path=imported?`vlampie-v5/media/${encodeURIComponent(game.ownerId)}/${game.id}/${draft.assetId}`:voicePath(game.ownerId,item.clip),object=await env.SETTINGS?.get(path);
 if(!object)return null;
 if(imported&&!game.vlampieV5Media?.assets?.some(asset=>asset.id===draft.assetId&&asset.kind==='audio'&&asset.mime==='audio/wav'))throw problem('De geïmporteerde opname hoort niet bij deze show.');
 if(!imported&&(object.customMetadata?.scriptVerified!=='true'||object.customMetadata?.policyVersion!==SPEECH_POLICY_VERSION))return null;
 const bytes=await readBytes(object),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),sha256=await bytesHash(bytes),durationMs=waveDurationMs(bytes);
 if(view.getUint16(20,true)!==1||![1,2].includes(view.getUint16(22,true))||view.getUint16(34,true)!==16||view.getUint32(24,true)<16000||view.getUint32(24,true)>48000||view.getUint32(28,true)!==view.getUint32(24,true)*view.getUint16(22,true)*2||view.getUint16(32,true)!==view.getUint16(22,true)*2||view.getUint32(40,true)!==bytes.length-44||(bytes.length-44)%view.getUint16(32,true)!==0)throw problem('Gebruik een volledig PCM16 WAV-bestand op 16 tot 48 kHz.');
 let squared=0,peak=0,clipped=0;for(let offset=44;offset<bytes.length;offset+=2){const sample=view.getInt16(offset,true)/32768;squared+=sample*sample;peak=Math.max(peak,Math.abs(sample));if(Math.abs(sample)>=.999)clipped++;}const count=(bytes.length-44)/2,quality={rmsDbFS:Math.round(20*Math.log10(Math.max(1e-8,Math.sqrt(squared/count)))*100)/100,peakDbFS:Math.round(20*Math.log10(Math.max(1e-8,peak))*100)/100,clippedRatio:clipped/count};
 if(!durationMs||durationMs<100||durationMs>120000||imported&&sha256!==draft.assetId)throw problem('Het bestand, de WAV-lengte of de bestandshash klopt niet.');
 return {sha256,durationMs,size:bytes.length,quality,bytes,source:imported?'approved-import':'provider-script-verified'};
}
export async function v51CallSpeechView(env,game){
 const config=v51PresenterConfiguration(env,game);if(!config)return null;
 // One consistent settings snapshot for this view only. Approval and playback
 // continue to obtain their own fresh character and immutable WAV bindings.
 const {characters}=await new CharacterSettingsStore(env.DB).read(game.ownerId);
 const entries=[];
 for(const characterId of config.presenters)for(const callKey of [...Object.keys(V51_CALL_LINES),...Object.keys(V51_CALL_REACTIONS)]){
  const item=await itemForCharacter(env,game,characterId,callKey,characters.find(character=>character.id===characterId)),draft=game.v5Presenter?.callDrafts?.find(row=>row.characterId===characterId&&row.callKey===callKey);let asset=null,error='';
  try{asset=await inspectAudio(env,game,item,draft);}catch(cause){error=cause.message;}
  const approved=!!asset&&draft?.approval?.binding===await textHash(callSpeechBinding(item,asset));
  entries.push({...item,ready:!!asset,approved,status:error?'invalid':!asset?'missing':approved?'approved':'review',error,...(asset?{sha256:asset.sha256,durationMs:asset.durationMs,size:asset.size,quality:asset.quality,source:asset.source}:{}),assetId:draft?.assetId||null,url:draft?.assetId?`/api/vlampie-v5/media/assets/${draft.assetId}?game=${game.id}`:`/api/openai/clips/${item.clip}`});
 }
 if(!v51PresenterConfiguration(env,game))return null;
 const budgets=config.presenters.map(characterId=>v51PreparedCallBudget(entries,{characterId,secondPresenterId:config.presenters.find(id=>id!==characterId),maxSeconds:45}));
 return {version:1,scriptVersion:V51_CALL_SCRIPT_VERSION,available:true,allowAI:config.allowAI,...(config.cacheOnly?{cacheOnly:true}:{}),presenters:[...config.presenters],fixedCount:Object.keys(V51_CALL_LINES).length,entries,budgets,ready:entries.filter(item=>item.ready).length,approved:entries.filter(item=>item.approved).length,expiresAt:config.expiresAt};
}
export async function changeV51CallSpeech(env,game,body,now){
 if(game.state.drawHold||game.state.callId)throw problem('Rond eerst het actieve belmoment af voordat je belspraak wijzigt.');
 const item=await callSpeechItem(env,game,body.characterId,body.callKey),document=game.v5Presenter??={version:1,mode:'manual',revision:0,drafts:[],events:[]};document.callDrafts??=[];
 let draft=document.callDrafts.find(row=>row.characterId===item.characterId&&row.callKey===item.callKey);
 if(body.action==='call-bind'){
  if(body.assetId!==null&&(!/^[a-f0-9]{64}$/.test(body.assetId||'')||!game.vlampieV5Media?.assets?.some(asset=>asset.id===body.assetId&&asset.kind==='audio'&&asset.mime==='audio/wav')))throw problem('Upload eerst de bijbehorende WAV-opname bij Media.');
  const next={characterId:item.characterId,callKey:item.callKey,assetId:body.assetId,approval:null,updatedAt:now};document.callDrafts=document.callDrafts.filter(row=>row!==draft);document.callDrafts.push(next);document.revision++;return {bound:true};
 }
 if(body.action!=='call-approve'||body.listened!==true||body.textHash!==item.textHash||body.clip!==item.clip)throw problem('Beluister de volledige actuele opname en controleer tekst, spreker, uitspraak, volume en timing.');
 const asset=await inspectAudio(env,game,item,draft);if(!asset||body.sha256!==asset.sha256||body.durationMs!==asset.durationMs)throw problem('De opname is gewijzigd. Beluister de actuele versie opnieuw.');
 if(!draft){draft={characterId:item.characterId,callKey:item.callKey,assetId:null};document.callDrafts.push(draft);}
 draft.approval={binding:await textHash(callSpeechBinding(item,asset)),approvedAt:now,approvedBy:game.ownerId};draft.updatedAt=now;document.revision++;
 // A reviewed import enters the exact same immutable voice-cache key used by
 // the ordinary output preloader; there is no second player or audio owner.
 if(draft.assetId){await env.SETTINGS.put(voicePath(game.ownerId,item.clip),asset.bytes,{httpMetadata:{contentType:'audio/wav'},customMetadata:{policyVersion:SPEECH_POLICY_VERSION,scriptVerified:'true',durationMs:String(asset.durationMs),sha256:asset.sha256,source:'approved-v51-import',textHash:item.textHash,callKey:item.callKey,characterId:item.characterId,characterRevision:String(item.characterRevision)}});}
 return {approved:true,callKey:item.callKey,characterId:item.characterId};
}
export async function assertV51CallSpeech(env,game,characterId,callKey){
 const item=await callSpeechItem(env,game,characterId,callKey),draft=game.v5Presenter?.callDrafts?.find(row=>row.characterId===characterId&&row.callKey===callKey),asset=await inspectAudio(env,game,item,draft);
 if(!asset||draft?.approval?.binding!==await textHash(callSpeechBinding(item,asset)))throw problem('Deze vaste beltekst is nog niet beluisterd en goedgekeurd voor de actuele stem en tekst.');
 return {...item,sha256:asset.sha256,durationMs:asset.durationMs};
}
export async function assertV51PreparedCallBudget(env,game,{characterId,secondPresenterId,maxSeconds=45}){
 const entries=[];for(const callKey of Object.keys(V51_CALL_LINES))entries.push(await assertV51CallSpeech(env,game,characterId,callKey));
 if(secondPresenterId)for(const callKey of Object.keys(V51_CALL_REACTIONS))entries.push(await assertV51CallSpeech(env,game,secondPresenterId,callKey));
 const budget=v51PreparedCallBudget(entries,{characterId,secondPresenterId,maxSeconds});
 if(!budget.fits)throw problem('De voorbereide belspraak past niet binnen de gesprekstijd met 15 seconden ruimte voor verbinding en keuze. Maak kortere opnames en bereid de belspraak opnieuw voor.','v51_call_audio_budget');
 return budget;
}
