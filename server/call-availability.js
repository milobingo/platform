// Invalidate outstanding family/technical submissions without changing the
// family's general consent decision, its timestamp or any sibling's choice.
export function declineCallAvailability(game,entry,at){
 if(entry.callStatus==='withdrawn'||entry.callStatus==='declined')return;
 entry.callStatus='declined';
 entry.updatedAt=at;
 const revisions=game.callConsentRevisions??={};
 revisions[entry.accountId]=(revisions[entry.accountId]||0)+1;
}

// Only called inside the existing, guarded resume-draw transaction.
// A finished call and a family's availability are separate states.
export function finishCallAvailability(game,call,entry,modern){
 if(!entry||entry.callStatus==='withdrawn')return;
 if(modern||game.brandId!=='vlampie'||call.callProfile||call.source!=='manual'){
  entry.callStatus='done';
  return;
 }
 if(call.gameId!==game.id||entry.id!==call.entryId||entry.accountId!==call.accountId||
    entry.profileId!==call.profileId||entry.callId!==call.id)return;
 // A preparation is not an invitation. Preserve any previous actual invitation
 // for the lottery exclusion, including when a second preparation timed out.
 if(!call.ringUntil&&!call.heardCheckpointAt&&Object.hasOwn(call,'previousInvitationId')){
  if(call.previousInvitationId)entry.callId=call.previousInvitationId;
  else delete entry.callId;
 }
 if(call.outcome==='declined'){
  // New calls persisted refusal at the moment of decline. The family may
  // already have explicitly signed up again while the return was checked.
  // Only older in-flight calls can still need the original refusal applied.
  if(!call.availabilityDeclined&&!(entry.callConsentAt>call.endedAt))
   declineCallAvailability(game,entry,Date.now());
  return;
 }
 // Never opt a player in, refresh technical checks or undo a withdrawal.
 // Leave the original checked/available status untouched for the next manual call.
 if(!['ended','failed','missed','cancelled'].includes(call.outcome)||
    !entry.callConsentAt||entry.callConsentEnabled===false||entry.callConsentChoice==='no'||
    entry.blocked||entry.revokedAt||entry.callPermission===false||
    game.blockedAccounts?.includes(entry.accountId)||(entry.child&&entry.parentConsent!==true)){
  if(['accepted','checked','released','available'].includes(entry.callStatus))entry.callStatus='done';
 }
}
