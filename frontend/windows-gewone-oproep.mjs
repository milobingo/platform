// Ordinary Vlampie calls have no V5 call profile and no V5 consent event.
// The server must have rechecked the actual ordinary family permissions.
export function gewoneOproep(c){
 return !!c&&c.callProfile===undefined&&!c.privateProgramme&&!c.secondPresenterId&&
   c.mode==='ai'&&c.source==='manual'&&c.resumeTarget==='draw'&&c.speechEngine==='gpt-live'&&
   c.characterId==='vlampie'&&c.brandId==='vlampie'&&c.transport==='livekit'&&c.simulated===false&&
   !c.mediaRevokedAt&&!c.endedAt&&!c.resourcesClosed&&!c.realtimeStopped&&
   ['backstage','staged','live'].includes(c.phase)&&Number.isSafeInteger(c.heardCheckpointAt);
}
export function gewoneToestemming(api,c,now,{naam=false,live=false}={}){
 const t=api?.windowsCheck;
 return ['https://milo-staging.dgwebservices.nl','https://milo.dgwebservices.nl'].includes(globalThis.location?.origin)&&gewoneOproep(c)&&
   api?.role==='output'&&!api.disposed&&api.call===c&&api.gameId===c.gameId&&!!t&&api.clientId===t.clientId&&
   t.epoch===api.epoch&&t.id===c.id&&t.gameId===c.gameId&&t.entryId===c.entryId&&t.profileId===c.profileId&&
   t.heard===c.heardCheckpointAt&&t.server>=t.heard&&now>=t.at&&now-t.at<=3000&&
   Number.isSafeInteger(t.server)&&Math.abs(t.server-t.at)<=5000&&
   (!live||c.phase==='live'&&t.liveAt===c.liveAt&&t.server>=c.liveAt&&!c.switchingLive)&&
   (!naam||t.name===c.context?.callName&&!!t.name);
}
export function gewoneBron(out,c,now){
 const {media,audio,peer,api,sessionCall:s}=out;
 const t=media?.remoteTracks?.size===1?[...media.remoteTracks.values()][0]:null;
 if(!gewoneToestemming(api,c,now,{live:true})||!gewoneOproep(s)||s.phase!=='live'||
   s.entryId!==c.entryId||s.heardCheckpointAt!==c.heardCheckpointAt||
   !(c.heardCheckpointAt<=c.liveAt)||c.realtimeStatus==='uncertain'||c.realtimeStatus==='failed'||
   !out.realtimeId||peer?.connectionState!=='connected'||out.channel?.readyState!=='open'||
   !t||t.target!=='live'||t.kind!=='participant'||t.removed||!t.playbackReady||!t.forwarded||
   t.identity!==c.participantIdentity||t.identity!=='guest-'+c.id||t.track!==audio.guestTrack||
   !media.session?.allowed?.has(t.identity)||media.state?.target!=='live'||
   !audio.presenterTrack||audio.presenterTrack===t.track)return false;
 const receivers=peer.getReceivers().filter(r=>r.track?.kind==='audio');
 return receivers.length===1&&receivers[0].track===audio.presenterTrack;
}
