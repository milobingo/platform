// Additional read-only checks on the already authenticated output poll.
// Neither signal is a credential, a game action or permission to go live.
const staging='https://milo-staging.dgwebservices.nl';
const production='https://milo.dgwebservices.nl';
export function windowsCallChecks({env,origin,role,clientId,game,call:c,entry:e,validBook,output,now}){
 if(![staging,production].includes(origin)||![origin,origin+'/'].includes(env?.APP_URL)||
    (origin===production?env?.MAIL_ENVIRONMENT!=='production':env?.MAIL_ENVIRONMENT==='production')||
    role!=='output'||!clientId||!c||!e||!validBook||game?.brandId!=='vlampie'||game.id!==c.gameId||
    game.status!=='running'||game.cancelledAt||game.production?.calls?.enabled!==true||
    output?.snapshot?.gameId!==c.gameId||output.producer?.id!==c.hostId||output.output?.id!==clientId||
    !(output.producer?.until>now&&output.output?.until>now)||!output.routing||!output.output.audioReady||
    game.state?.drawHold?.callId!==c.id||game.state.epoch!==c.checkpoint?.epoch||
    c.outputId!==clientId||c.brandId!=='vlampie'||c.characterId!=='vlampie'||c.secondPresenterId||
    c.callProfile!==undefined||c.privateProgramme||c.simulated||c.mode!=='ai'||c.speechEngine!=='gpt-live'||
    c.source!=='manual'||c.resumeTarget!=='draw'||c.transport!=='livekit'||!c.playerClientId||
    c.drawHeld!==true||c.holdConfirmed!==true||c.showCancelledAt||c.mediaRevokedAt||c.resourcesClosed||
    c.realtimeStopped||c.endedAt||!['backstage','staged','live'].includes(c.phase)||
    !Number.isSafeInteger(c.heardCheckpointAt)||!(c.createdAt<=c.heardCheckpointAt&&c.heardCheckpointAt<=now)||
    e.id!==c.entryId||e.callId!==c.id||!c.profileId||e.profileId!==c.profileId||!c.accountId||e.accountId!==c.accountId||
    e.micChecked!==true||e.headphones!==true||e.connectionChecked!==true||
    !['accepted','checked','released','available'].includes(e.callStatus)||e.callConsentEnabled===false||
    e.callConsentChoice!=='yes'||!Number.isSafeInteger(e.callConsentAt)||!(e.callConsentAt>0&&e.callConsentAt<=c.createdAt)||
    (e.child!==false&&e.parentConsent!==true))return {};
 if(c.phase==='live'&&(c.switchingLive||!c.activeContext||!c.issuedRooms?.includes('backstage')||
    c.checks?.soundChecked!==true||c.checks.explanationGiven!==true||
    !(c.heardCheckpointAt<=c.liveAt&&c.liveAt<=now&&now<c.liveUntil)))return {};
 // Separate public-name consent is optional. Do not send the name, profile,
 // age or any other private data in these flags, even on a successful poll.
 const name=e.greeting===true&&e.greetingApproved===true&&Number.isSafeInteger(e.greetingConsentAt)&&
   e.greetingConsentAt>0&&e.greetingConsentAt<=now&&e.name===(c.activeContext||c.context)?.callName;
 return {windowsCallChecked:true,...(name?{windowsNameChecked:true}:{})};
}
