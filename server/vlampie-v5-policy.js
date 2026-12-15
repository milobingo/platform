import {brandId} from './show-brands.js';

export const VLAMPIE_V5_PROFILE='duindorp-v22';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const problem=(message='Deze werkruimte is niet beschikbaar.',status=404,code='vlampie_v5_unavailable')=>Object.assign(Error(message),{status,code});

// This is an environment capability, never a browser preference or a show-plan
// field. Exactly one owner/show pair can be admitted. Production has no route
// to enable this rehearsal, including when somebody copies a staging config.
export function vlampieV5Configuration(env={}){
 if(typeof env.VLAMPIE_V5_REHEARSAL!=='string'||env.VLAMPIE_V5_REHEARSAL.length>4096||env.MAIL_ENVIRONMENT==='production')return null;
 let config,origin;try{config=JSON.parse(env.VLAMPIE_V5_REHEARSAL);origin=new URL(env.APP_URL);}catch{return null;}
 const host=origin.hostname,local=['localhost','127.0.0.1','[::1]'].includes(host),staging=origin.origin==='https://milo-staging.dgwebservices.nl';
 if(local&&(env.NODE_ENV==='production'||env.MILO_LOCAL_AUTH!=='true')||!local&&!staging||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||(!local&&origin.protocol!=='https:')||!['https:','http:'].includes(origin.protocol))return null;
 const ownerValid=uuid(config?.ownerId)||local&&env.NODE_ENV!=='production'&&env.MILO_LOCAL_AUTH==='true'&&config?.ownerId==='local-regie';
 if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(key=>!['version','enabled','environment','ownerId','gameId','profile'].includes(key))||config.version!==1||config.enabled!==true||config.environment!==origin.origin||!ownerValid||!uuid(config.gameId)||config.profile!==VLAMPIE_V5_PROFILE)return null;
 return Object.freeze({version:1,enabled:true,environment:origin.origin,ownerId:config.ownerId,gameId:config.gameId,profile:VLAMPIE_V5_PROFILE});
}
export function isVlampieV5Show(env,game,owner=game?.ownerId){
 const config=vlampieV5Configuration(env);
 return !!config&&game?.id===config.gameId&&game.ownerId===config.ownerId&&owner===config.ownerId&&brandId(game)==='vlampie';
}
export function assertVlampieV5Show(env,game,owner=game?.ownerId){if(!isVlampieV5Show(env,game,owner))throw problem();return VLAMPIE_V5_PROFILE;}
