/** Shared call vocabulary. No configuration, provider or filesystem imports. */
export const livekitError=(message,status=409)=>Object.assign(new Error(message),{status,code:'livekit'});
export function callRooms(call){return {backstage:'bs-'+call.id,live:'live-'+call.id};}
export function callIdentities(call){return {participantIdentity:'guest-'+call.id,guestIdentity:'guest-'+call.id,outputIdentity:'output-'+call.id,hostIdentity:'host-'+call.id};}
