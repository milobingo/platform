import {BingoError,assertShowNotCancelled,checkAccount} from './bingo-model.js';
import {birthAge} from './player-identity.js';
import {activeConsentProfile,callConsentDecision} from '../public/family-call-consent.js';

export function recordCallConsentChoice(game,entry,enabled,at){
 entry.callConsentChoice=enabled?'yes':'no';entry.callConsentChoiceAt=at;
 game.callConsentRevisions??={};game.callConsentRevisions[entry.accountId]=(game.callConsentRevisions[entry.accountId]||0)+1;
}
const ids=value=>Array.isArray(value)&&value.length<=30&&value.every(id=>typeof id==='string'&&id.length>0&&id.length<=180)&&new Set(value).size===value.length;
export function normalizeCallConsent(body){
 if(!['all','selection','none'].includes(body.choice)||!ids(body.profileIds)||!body.profileIds.length||!ids(body.selectedProfileIds)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)throw new BingoError('Kies voor welke spelers je beltoestemming geeft.',400,'call_consent_choice');
 const profileIds=[...body.profileIds].sort(),selectedProfileIds=[...body.selectedProfileIds].sort();
 if(selectedProfileIds.some(id=>!profileIds.includes(id))||body.choice==='all'&&selectedProfileIds.length!==profileIds.length||body.choice==='none'&&selectedProfileIds.length||body.choice==='selection'&&!selectedProfileIds.length)throw new BingoError('Controleer de gekozen spelers en bevestig opnieuw.',400,'call_consent_selection');
 return {choice:body.choice,profileIds,selectedProfileIds,parentConsent:body.parentConsent===true,expectedRevision:body.expectedRevision};
}
export function saveFamilyCallConsent(game,family,accountId,body,at){
 const profiles=(family.profiles||[]).filter(activeConsentProfile),actual=profiles.map(p=>p.id).sort();
 if(JSON.stringify(actual)!==JSON.stringify(body.profileIds)||(game.callConsentRevisions?.[accountId]||0)!==body.expectedRevision)throw new BingoError('De spelers of beltoestemming zijn op een ander apparaat gewijzigd. Bekijk de actuele keuze en bevestig opnieuw.',409,'call_consent_conflict');
 const selected=new Set(body.selectedProfileIds);
 if(selected.size){assertShowNotCancelled(game);if(!['draft','running'].includes(game.status))throw new BingoError('Deze show is afgelopen.',409,'call_consent_closed');checkAccount(family,game,at);}
 const child=profile=>{const age=profile.dateOfBirth?birthAge(profile.dateOfBirth):profile.age;return !Number.isInteger(age)||age<18||age>120;};
 if(profiles.some(profile=>selected.has(profile.id)&&child(profile))&&!body.parentConsent)throw new BingoError('Bevestig als ouder of verzorger de toestemming voor de geselecteerde kinderen.',400,'parent_consent');
 game.participation??=[];const withdrawn=[];
 for(const profile of profiles){
  let entry=game.participation.find(item=>item.accountId===accountId&&item.profileId===profile.id);
  if(!entry){entry={id:crypto.randomUUID(),accountId,profileId:profile.id,name:profile.name,child:child(profile),callStatus:'none',greeting:false};game.participation.push(entry);}
  const enabled=selected.has(profile.id),wasEnabled=callConsentDecision(entry)==='yes';
  Object.assign(entry,{name:profile.name,child:child(profile),callConsentEnabled:enabled,parentConsent:enabled&&body.parentConsent,callConsentChoice:enabled?'yes':'no',callConsentChoiceAt:at,updatedAt:at});
  if(enabled){entry.callConsentAt??=at;if(!wasEnabled)entry.callStatus='requested';}
  else{entry.callConsentAt=null;entry.callStatus='withdrawn';withdrawn.push(profile.id);}
  if(!enabled||!wasEnabled)Object.assign(entry,{micChecked:false,headphones:false,connectionChecked:false,technicalReadyAt:null,technicalContext:null,technicalGameId:null,callPresenceAt:null,callPresenceContext:null,acceptedAt:null});
 }
 game.callConsentRevisions??={};game.callConsentRevisions[accountId]=body.expectedRevision+1;
 return {choice:body.choice,profileIds:body.profileIds,selectedProfileIds:body.selectedProfileIds,revision:body.expectedRevision+1,withdrawn};
}
