import {brandId} from './show-brands.js';

export const VLAMPIE_V5_PROFILE='duindorp-v22';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const problem=(message='Deze werkruimte is niet beschikbaar.',status=404,code='vlampie_v5_unavailable')=>Object.assign(Error(message),{status,code});

// This is an environment capability, never a browser preference or a show-plan
// field. Exactly one owner/show pair can be admitted. Production has no route
// to enable this rehearsal, including when somebody copies a staging config.
function configuration(env,key){
 if(typeof env[key]!=='string'||env[key].length>4096||env.MAIL_ENVIRONMENT==='production')return null;
 let config,origin;try{config=JSON.parse(env[key]);origin=new URL(env.APP_URL);}catch{return null;}
 const host=origin.hostname,local=['localhost','127.0.0.1','[::1]'].includes(host),staging=origin.origin==='https://milo-staging.dgwebservices.nl';
 if(local&&(env.NODE_ENV==='production'||env.MILO_LOCAL_AUTH!=='true')||!local&&!staging||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||(!local&&origin.protocol!=='https:')||!['https:','http:'].includes(origin.protocol))return null;
 const ownerValid=uuid(config?.ownerId)||local&&env.NODE_ENV!=='production'&&env.MILO_LOCAL_AUTH==='true'&&config?.ownerId==='local-regie';
 const broadcast=key==='VLAMPIE_V5_BROADCAST_REHEARSAL',fields=['version','enabled','environment','ownerId','gameId','profile',...(broadcast?['marker','expiresAt']:[])];
 if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(key=>!fields.includes(key))||Object.keys(config).length!==fields.length||config.version!==1||config.enabled!==true||config.environment!==origin.origin||!ownerValid||!uuid(config.gameId)||config.profile!==VLAMPIE_V5_PROFILE)return null;
 if(broadcast&&(!uuid(config.marker)||!Number.isSafeInteger(config.expiresAt)||config.expiresAt<=Date.now()))return null;
 return Object.freeze({version:1,enabled:true,environment:origin.origin,ownerId:config.ownerId,gameId:config.gameId,profile:VLAMPIE_V5_PROFILE,...(broadcast?{mode:'private-broadcast',marker:config.marker,expiresAt:config.expiresAt}:{})});
}
export function vlampieV5Configurations(env={}){
 const ordinary=configuration(env,'VLAMPIE_V5_REHEARSAL'),broadcast=configuration(env,'VLAMPIE_V5_BROADCAST_REHEARSAL');
 // A conflicting copy must never upgrade the original read-only fixture.
 return [ordinary,broadcast&&broadcast.gameId!==ordinary?.gameId?broadcast:null].filter(Boolean);
}
export function vlampieV5Configuration(env={},gameId){
 const configs=vlampieV5Configurations(env);return (gameId?configs.find(value=>value.gameId===gameId):configs[0])||null;
}
export function isVlampieV5Show(env,game,owner=game?.ownerId){
 const config=vlampieV5Configuration(env,game?.id);
 const fixture=game?.technicalFixture,broadcastBinding=config?.mode!=='private-broadcast'||game.testOnly===true&&fixture?.tag==='vlampie-v5-rehearsal-v1'&&fixture.broadcastTag==='vlampie-v5-private-broadcast-v1'&&fixture.hidden===true&&fixture.marker===config.marker&&fixture.ownerId===game.ownerId&&fixture.gameId===game.id&&game.vlampieV5?.profile===VLAMPIE_V5_PROFILE&&game.vlampieV5?.gameId===game.id&&game.vlampieV5?.ownerId===game.ownerId&&game.vlampieV5?.rehearsal===true;
 return !!config&&game?.id===config.gameId&&game.ownerId===config.ownerId&&owner===config.ownerId&&brandId(game)==='vlampie'&&broadcastBinding;
}
export function isVlampieV5BroadcastShow(env,game){
 const config=vlampieV5Configuration(env,game?.id),fixture=game?.technicalFixture;
 return config?.mode==='private-broadcast'&&isVlampieV5Show(env,game)&&game.testOnly===true&&fixture?.tag==='vlampie-v5-rehearsal-v1'&&fixture.broadcastTag==='vlampie-v5-private-broadcast-v1'&&fixture.hidden===true&&fixture.marker===config.marker&&fixture.ownerId===game.ownerId&&fixture.gameId===game.id&&game.vlampieV5?.profile===VLAMPIE_V5_PROFILE&&game.vlampieV5?.gameId===game.id&&game.vlampieV5?.ownerId===game.ownerId&&game.vlampieV5?.rehearsal===true;
}
export function assertVlampieV5Show(env,game,owner=game?.ownerId){if(!isVlampieV5Show(env,game,owner))throw problem();return VLAMPIE_V5_PROFILE;}
