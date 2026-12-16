/** Exact NEW R3 issuer metadata. No scope is inferred from a renderer name. */
import {V51_R3,v51R3RuntimeScope} from './rehearsal-r3-binding.mjs';
import {v51FullRuntimeScope} from './rehearsal-targets.mjs';
const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||''),fields=c=>({gameId:c?.gameId,origin:c?.environment,marker:c?.fixtureMarker,ownerId:c?.ownerId,generation:c?.generation,expiresAt:c?.expiresAt});
/** Recognition is time independent so the adapter's explicit post-await expiry
 * checks still run AFTER expiry. This predicate authorizes no retry or start. */
export const nativeR3IssuedBinding=c=>uuid(c?.engineId)&&c.gameId===V51_R3.gameId&&c.environment===V51_R3.origin&&c.fixtureMarker===V51_R3.marker&&c.ownerId===V51_R3.ownerId&&v51FullRuntimeScope(fields(c));
export function nativeR3ScopeBinding(config,{now=Date.now(),grantExpiresAt=config?.expiresAt,requireGrant=true}={}){return nativeR3IssuedBinding(config)&&v51R3RuntimeScope(fields(config),{now})&&(!requireGrant||grantExpiresAt===config.expiresAt);}
