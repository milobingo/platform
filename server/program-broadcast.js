import {bookDigitallyEligible} from './book-eligibility.js';
import {bookCanParticipate} from './bingo-model.js';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {lstat,open,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,isAbsolute,join,resolve} from 'node:path';
import {BingoStore} from './bingo-store.js';
import {playerIdentity} from './player-identity.js';
import {livekitJwt} from './livekit.js';
import {brandId} from './show-brands.js';
import {isVlampieV5Show,isVlampieV5BroadcastShow,vlampieV5Configuration} from './vlampie-v5-policy.js';
import {vlampieV22Profile} from './vlampie-v5-minigames.js';
import {isPrivateVlampieV5Record,isVlampieV5Fixture,assertVlampieV5FixtureAccess} from './vlampie-v5-fixture.js';
import {isP6BFixture,P6B_ORIGIN} from './vlampie-p6b-fixture.js';

// This distribution room never shares credentials, participants or tracks with
// the private backstage/live-call rooms. Only the programme encoder publishes.
export const PROGRAM_PROFILE=Object.freeze({width:1280,height:720,fps:30,videoBitrate:1186000,audioBitrate:64000,totalBitrate:1250000,simulcast:false});
// LiveKit 1.13.11 native WHIP bypass synthesizes these names in
// ParticipantImpl.synthesizeAddTrackRequests; CreateIngress track-name options
// are not forwarded by Ingress 1.6.0's proxy WHIP path. Keep one exact pair.
export const PROGRAM_TRACK_NAMES=Object.freeze({video:'synthesized-camera',audio:'synthesized-microphone'});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
const generation=value=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
const problem=(message,status=409,code='broadcast')=>Object.assign(Error(message),{status,code});
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Cookie'}});
const roomName=id=>'programme-'+id;
const publisherIdentity=id=>'programme-'+id;
const sourceName=(id,profile='milo')=>(profile==='duindorp-v22'?'vlampie':'milo')+'-programme-'+id;
export function programBroadcastProfile(game,env={}){
 if(!game)return null;
 if(isPrivateVlampieV5Record(game))return isVlampieV5Fixture(game)&&vlampieV22Profile(game)==='duindorp-v22'&&isVlampieV5Show(env,game,game.ownerId)?'duindorp-v22':null;
 return brandId(game)==='milo'?'milo':null;
}
const stateOf=game=>game.programBroadcast?.version===1?game.programBroadcast:null;
const field=(record,snake,camel)=>record?.[snake]??record?.[camel];
const list=data=>Array.isArray(data.items)?data.items:[];
const activeEgress=entry=>[undefined,0,1,2,'EGRESS_STARTING','EGRESS_ACTIVE','EGRESS_ENDING'].includes(entry.status);
const mediaStatuses=new Map();

export function validateBroadcastConfiguration(value){
 if(!value||value.version!==1||value.enabled!==true)return null;
 let url;try{url=new URL(value.url);}catch{throw problem('De eigen uitzendserver is nog niet volledig ingesteld.',503,'broadcast_configuration');}
 if(url.protocol!=='wss:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!url.hostname.includes('.')||/^\d+(?:\.\d+){3}$/.test(url.hostname))throw problem('De eigen uitzendserver vereist een beveiligde WSS-hostnaam.',503,'broadcast_configuration');
 if(!/^[A-Za-z0-9_-]{8,160}$/.test(value.apiKey||'')||typeof value.apiSecret!=='string'||value.apiSecret.length<32||value.apiSecret.length>500)throw problem('De eigen uitzendserver mist geldige serversleutels.',503,'broadcast_configuration');
 let hls=null;
 if(value.hls){
  const h=value.hls;
  if(!isAbsolute(h.root||'')||!isAbsolute(h.egressRoot||'')||!/^[a-f0-9]{64,128}$/.test(h.signingSecret||'')||h.root.includes('\0')||h.egressRoot.includes('\0'))throw problem('De tv-uitvoer is nog niet veilig ingesteld.',503,'broadcast_configuration');
  const receiverOrigins=[];if(h.receiverOrigins!==undefined){if(!Array.isArray(h.receiverOrigins)||h.receiverOrigins.length>8)throw problem('De tv-ontvangers zijn ongeldig ingesteld.',503,'broadcast_configuration');for(const value of h.receiverOrigins){let origin;try{origin=new URL(value);}catch{}if(!origin||origin.protocol!=='https:'||origin.origin!==value||origin.username||origin.password)throw problem('Gebruik alleen exacte HTTPS-origins voor tv-ontvangers.',503,'broadcast_configuration');receiverOrigins.push(value);}}
  hls={root:resolve(h.root),egressRoot:resolve(h.egressRoot),signingSecret:h.signingSecret,receiverOrigins,tokenSeconds:Math.max(300,Math.min(14400,Number.isSafeInteger(h.tokenSeconds)?h.tokenSeconds:14400))};
 }
 return {version:1,enabled:true,url:url.origin,apiKey:value.apiKey,apiSecret:value.apiSecret,hls,castAppId:/^[A-Fa-f0-9]{8}$/.test(value.castAppId||'')?value.castAppId:'CC1AD845'};
}
export async function broadcastConfiguration(env){
 // The path is set by the service, never by a request or show document. The
 // injected object is useful for isolated protocol tests, not a browser API.
 if(env.PROGRAM_BROADCAST_CONFIGURATION)return validateBroadcastConfiguration(env.PROGRAM_BROADCAST_CONFIGURATION);
 if(!env.MILO_BROADCAST_CONFIG)return null;
 if(!isAbsolute(env.MILO_BROADCAST_CONFIG))throw problem('De uitzendconfiguratie is niet beschikbaar.',503,'broadcast_configuration');
 let raw;try{
  if(await realpath(dirname(env.MILO_BROADCAST_CONFIG))!==dirname(env.MILO_BROADCAST_CONFIG))throw Error('no symlink ancestors');
  for(let parent=dirname(env.MILO_BROADCAST_CONFIG);;parent=dirname(parent)){const info=await lstat(parent);if(!info.isDirectory()||info.uid!==0||(info.mode&0o022))throw Error('root managed parents required');if(parent==='/')break;}
  const handle=await open(env.MILO_BROADCAST_CONFIG,constants.O_RDONLY|constants.O_NOFOLLOW);try{const info=await handle.stat();if(!info.isFile()||info.uid!==0||info.nlink!==1||info.size>16384||(info.mode&0o007)||(info.mode&0o022))throw Error('private configuration required');raw=await handle.readFile('utf8');}finally{await handle.close();}
 }catch{throw problem('De beschermde uitzendconfiguratie kan niet worden gelezen.',503,'broadcast_configuration');}
 try{return validateBroadcastConfiguration(JSON.parse(raw));}catch(error){if(error.status)throw error;throw problem('De uitzendconfiguratie is ongeldig.',503,'broadcast_configuration');}
}
export async function programService(settings,service,method,body,fetcher=fetch,{ignoreMissing=false}={}){
 const grants=service==='Ingress'?{ingressAdmin:true}:service==='Egress'?{roomRecord:true,room:body.room_name||''}:method==='ListRooms'?{roomList:true}:['CreateRoom','DeleteRoom'].includes(method)?{roomCreate:true}:{roomAdmin:true,room:body.room||body.name};
 const token=await livekitJwt(settings,{video:grants},{ttl:60});
 const response=await fetcher(settings.url.replace(/^wss:/,'https:')+'/twirp/livekit.'+service+'/'+method,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok){if(ignoreMissing){let code;try{code=(await response.json()).code;}catch{}if(['not_found','room_not_found','participant_not_found'].includes(code))return {};}throw problem('De uitzendserver bevestigt deze stap nog niet. Probeer opnieuw; de spelstand blijft behouden.',502,'broadcast_upstream');}
 try{return await response.json();}catch{throw problem('De uitzendserver gaf geen geldige bevestiging.',502,'broadcast_upstream');}
}
async function authorizedShow(request,env,id,{host=false}={}){
 const identity=await playerIdentity(request,env);if(!identity.user)throw problem('Log in om de uitzending te bekijken.',401,'sign_in');
 if(!env.DB?.prepare)throw problem('De showadministratie is tijdelijk niet beschikbaar.',503,'broadcast_storage');
 const store=new BingoStore(env.DB),row=await store.game(id);if(!row)throw problem('Deze show bestaat niet.',404,'show_missing');
 assertVlampieV5FixtureAccess(env,row.data,identity);
 const ownHost=identity.admin===true&&row.owner_id===identity.user,familyRow=ownHost?null:await env.DB.prepare('SELECT document FROM bingo_families WHERE account_id = ?').bind(identity.user).first(),family=familyRow?JSON.parse(familyRow.document):null;
 if(host&&!ownHost||!ownHost&&!row.data.books.some(book=>bookDigitallyEligible(row.data,book,family,identity.user)))throw problem('Deze uitzending hoort bij een geldig boekje voor deze show.',403,'broadcast_forbidden');
 if(!ownHost){const family=await env.DB.prepare('SELECT document FROM bingo_families WHERE account_id = ?').bind(identity.user).first();let data;try{data=JSON.parse(family?.document||'{}');}catch{throw problem('De toegang tot deze show kan niet worden bevestigd.',503,'broadcast_access');}if(data.blocked||data.blockedGames?.[id])throw problem('De toegang tot deze show is niet beschikbaar.',403,'broadcast_forbidden');}
 return {store,game:row.data,identity,ownHost};
}
function sameOrigin(request,write){const url=new URL(request.url),origin=request.headers.get('origin');if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin||write&&(origin!==url.origin||request.headers.get('x-milo-broadcast')!=='1'))throw problem('Open de uitzending vanuit de familie-app of regie.',403,'origin');}
async function bodyOf(request){const raw=await request.text();if(Buffer.byteLength(raw)>4096)throw problem('De uitzendaanvraag is te groot.',413,'body_too_large');let body;try{body=JSON.parse(raw||'{}');}catch{throw problem('De uitzendaanvraag is ongeldig.',400,'body_invalid');}if(!body||typeof body!=='object'||Array.isArray(body))throw problem('De uitzendaanvraag is ongeldig.',400,'body_invalid');return body;}
async function programmeParticipant(settings,id,fetcher){const response=await programService(settings,'RoomService','ListParticipants',{room:roomName(id)},fetcher);return (response.participants||[]).find(person=>person.identity===publisherIdentity(id))||null;}
const programmeTracks=participant=>{const tracks=Array.isArray(participant?.tracks)?participant.tracks:[],select=(name,types)=>{const matches=tracks.filter(track=>track.name===name&&types.includes(track.type)&&track.muted!==true);return matches.length===1?matches[0]:null;};return {video:select(PROGRAM_TRACK_NAMES.video,[1,'VIDEO']),audio:select(PROGRAM_TRACK_NAMES.audio,[undefined,0,'AUDIO'])};};
const trackSid=value=>typeof value==='string'&&/^TR_[A-Za-z0-9_-]{1,120}$/.test(value);
const usableTracks=tracks=>trackSid(tracks.video?.sid)&&trackSid(tracks.audio?.sid);
function hlsTrackBinding(egresses,tracks,room){
 if(egresses.length>1)return 'conflict';
 if(!egresses.length)return 'not-running';
 if([2,'EGRESS_ENDING'].includes(egresses[0].status))return 'stopping';
 if(!usableTracks(tracks))return 'programme-waiting';
 // EgressInfo.request is a protobuf oneof: its JSON field is `egress`,
 // containing the unified StartEgress request, not a `request` wrapper.
 const request=egresses[0].egress,media=request?.media,routes=media?.audio?.routes,captureAll=field(media?.audio,'capture_all','captureAll');
 if(field(egresses[0],'room_name','roomName')!==room||field(request,'room_name','roomName')!==room||!trackSid(field(media,'video_track_id','videoTrackId'))||!Array.isArray(routes)||routes.length!==1||!trackSid(field(routes[0],'track_id','trackId'))||field(routes[0],'participant_identity','participantIdentity')||routes[0].exclude===true||routes[0].track_name||routes[0].trackName||![undefined,0,'AUDIO_CHANNEL_BOTH'].includes(routes[0].channel)||captureAll!==undefined&&captureAll!==false)return 'unknown';
 return field(media,'video_track_id','videoTrackId')===tracks.video.sid&&field(routes[0],'track_id','trackId')===tracks.audio.sid?'current':'changed';
}
async function programmeMediaStatus(settings,game,fetcher){
 const [participant,egress]=await Promise.allSettled([programmeParticipant(settings,game.id,fetcher),settings.hls?programService(settings,'Egress','ListEgress',{room_name:roomName(game.id),active:true},fetcher):Promise.resolve({items:[]})]);
 const tracks=programmeTracks(participant.status==='fulfilled'?participant.value:null);
 return {state:participant.status==='rejected'?'reconnecting':usableTracks(tracks)?'live':'waiting',trackBinding:egress.status==='rejected'?'unverified':hlsTrackBinding(list(egress.value).filter(activeEgress),tracks,roomName(game.id))};
}
const changedHlsMessage='De tv-uitvoer hoort bij een vorige programmaverbinding. Stop de tv-uitvoer en start die daarna bewust opnieuw.';
const unknownHlsMessage='De beeld- en geluidsbron van de tv-uitvoer kan niet worden bevestigd. Controleer de status; stop en start de tv-uitvoer daarna bewust opnieuw.';
async function hlsFile(settings,game,file){
 const state=stateOf(game);if(!settings.hls||!state||!generation(state.generation))return null;
 const root=await realpath(settings.hls.root),directory=join(root,game.id,state.generation);
 // Egress alone writes this root. Reject symlinks at every path component;
 // opening a regular file with O_NOFOLLOW prevents a swapped final symlink.
 if(await realpath(directory)!==directory)throw problem('De tv-uitvoer kan niet veilig worden gelezen.',503,'hls_storage');
 const handle=await open(join(directory,file),constants.O_RDONLY|constants.O_NOFOLLOW);const info=await handle.stat();
 if(!info.isFile()||info.nlink!==1||info.size>(file.endsWith('.m3u8')?131072:8*1024*1024)){await handle.close();throw problem('De tv-uitvoer is ongeldig.',503,'hls_storage');}
 return {handle,info};
}
function completePlaylist(raw,prefix){
 const invalid=()=>problem('De tv-afspeellijst is ongeldig.',503,'hls_playlist');
 if(Buffer.byteLength(raw)>131072||raw.includes('\r'))throw invalid();
 if(!raw||'#EXTM3U\n'.startsWith(raw))return null;
 const lines=raw.split('\n');if(lines[0]!=='#EXTM3U')throw invalid();
 // The pinned Egress storage writer truncates and copies in place. A reader
 // can see an empty file or an unfinished final line, never serve that prefix.
 if(!raw.endsWith('\n')){
  const last=lines.pop();rewriteProgramPlaylist(lines.join('\n')+'\n',prefix);
  if(last.startsWith('#')){if(/URI\s*=/.test(last))throw invalid();}
  else if(!'segment_'.startsWith(last)&&!/^segment_[A-Za-z0-9_-]+(?:\.(?:t(?:s)?)?)?$/.test(last))throw invalid();
  return null;
 }
 const body=rewriteProgramPlaylist(raw,prefix);let target=false,sequence=false,pending=false,segments=0;
 for(const line of lines){
  if(line.startsWith('#EXT-X-TARGETDURATION:')){if(!/^#EXT-X-TARGETDURATION:[1-9]\d*$/.test(line))throw invalid();target=true;}
  else if(line.startsWith('#EXT-X-MEDIA-SEQUENCE:')){if(!/^#EXT-X-MEDIA-SEQUENCE:\d+$/.test(line))throw invalid();sequence=true;}
  else if(line.startsWith('#EXTINF:')){if(pending||!/^#EXTINF:(?:\d+(?:\.\d+)?),[^\r\n]*$/.test(line))throw invalid();pending=true;}
  else if(line&&!line.startsWith('#')){if(!pending)throw invalid();pending=false;segments++;}
 }
 return target&&sequence&&segments&&!pending?body:null;
}
export async function readProgramPlaylist(settings,game,prefix='',pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 for(let attempt=0;attempt<3;attempt++){
  const file=await hlsFile(settings,game,'live.m3u8');if(!file)return null;
  try{const raw=await file.handle.readFile('utf8'),body=completePlaylist(raw,prefix);if(body!==null)return {raw,body,info:file.info};}
  finally{await file.handle.close();}
  if(attempt<2)await pause(10);
 }
 throw problem('De tv-afspeellijst wordt bijgewerkt. Probeer opnieuw.',503,'hls_playlist');
}
async function hlsAvailable(settings,game){try{const file=await readProgramPlaylist(settings,game);return !!file&&file.info.mtimeMs>Date.now()-15000&&!file.raw.includes('#EXT-X-ENDLIST');}catch{return false;}}
async function status(settings,game,fetcher,{queryProvider=true,env={}}={}){
 const profile=programBroadcastProfile(game,env),privateRehearsal=profile==='duindorp-v22',privateBroadcast=isVlampieV5BroadcastShow(env,game),state=stateOf(game),enabled=!!settings&&!!profile&&state?.enabled===true&&(!privateRehearsal||state.profile==='duindorp-v22');
 const base={providerConfigured:!!settings,enabled,provider:enabled?'livekit':null,state:game.cancelledAt||game.status==='finished'||state?.status==='stopped'?'ended':'waiting',profile:PROGRAM_PROFILE,programTrackNames:PROGRAM_TRACK_NAMES,publisherIdentity:publisherIdentity(game.id),hls:{available:false,encoderActive:null,encoderStopping:false},castAppId:settings?.castAppId||'CC1AD845',serverTime:Date.now()};
 if(privateRehearsal){base.adapterProfile=profile;base.scope=privateBroadcast?'private-broadcast-rehearsal':'private-rehearsal';base.distributionEnabled=privateBroadcast;base.hls={available:false,restricted:true,encoderActive:null,encoderStopping:false};base.restriction=privateBroadcast?'Besloten uitzendproef: alleen de afzonderlijk toegelaten fictieve gezinnen. Ontvangerlinks verlopen na maximaal vijf minuten en zijn direct intrekbaar.':'De adapter is uitsluitend voor geïsoleerde proeven. Echte provideracties en publieke tv-toegang blijven voor deze besloten fixture gesloten.';if(privateBroadcast)base.rehearsalExpiresAt=vlampieV5Configuration(env,game.id).expiresAt;}
 if(!enabled||base.state==='ended')return base;
 let trackBinding='unverified';
 if(queryProvider){
  // Hundreds of viewers may poll together. One bounded provider query serves
  // them all; a failed query reports recovery, never a fabricated live state.
  const key=JSON.stringify([settings.url,settings.apiKey,game.id,state.generation,state.egressId]);let cached=mediaStatuses.get(key);
  if(!cached||cached.until<Date.now()){cached={until:Date.now()+2000,pending:programmeMediaStatus(settings,game,fetcher)};mediaStatuses.set(key,cached);while(mediaStatuses.size>64)mediaStatuses.delete(mediaStatuses.keys().next().value);}
  const media=await cached.pending;base.state=media.state;trackBinding=media.trackBinding;
 }
 const playable=await hlsAvailable(settings,game);base.hls.trackBinding=trackBinding;base.hls.encoderActive=trackBinding==='unverified'?null:trackBinding!=='not-running';base.hls.encoderStopping=trackBinding==='stopping';
 if(['changed','unknown'].includes(trackBinding)){base.hls.recoveryAction='stop-hls-then-start-hls';base.hls.message=trackBinding==='changed'?changedHlsMessage:unknownHlsMessage;}
 if(privateRehearsal)base.hls.prepared=playable&&trackBinding==='current';if(!privateRehearsal||privateBroadcast)base.hls.available=playable&&trackBinding==='current';return base;
}
export async function programViewerToken(settings,game,now=Date.now()){
 const identity='viewer-'+randomBytes(16).toString('hex');
 const token=await livekitJwt(settings,{sub:identity,video:{room:roomName(game.id),roomJoin:true,canSubscribe:true,canPublish:false,canPublishData:false,canPublishSources:[],canUpdateOwnMetadata:false}},{ttl:120,now});
 return {url:settings.url,token,room:roomName(game.id),identity,expiresAt:now+120000,publisherIdentity:publisherIdentity(game.id),programTrackNames:PROGRAM_TRACK_NAMES};
}
const capabilityBody=(game,expiresAt)=>Buffer.from(JSON.stringify({v:1,g:game.id,n:stateOf(game).generation,e:expiresAt})).toString('base64url');
const capabilitySignature=(settings,body)=>createHmac('sha256',Buffer.from(settings.hls.signingSecret,'hex')).update(body).digest('base64url');
export function programHlsCapability(settings,game,now=Date.now()){const expiresAt=now+settings.hls.tokenSeconds*1000,body=capabilityBody(game,expiresAt);return {capability:body+'.'+capabilitySignature(settings,body),expiresAt};}
export function verifyProgramHlsCapability(settings,token,now=Date.now()){
 if(!settings?.hls||typeof token!=='string'||token.length>512||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token))throw problem('De tv-link is ongeldig of verlopen.',401,'hls_access');
 const [body,sig]=token.split('.'),actual=Buffer.from(sig),expected=Buffer.from(capabilitySignature(settings,body));if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw problem('De tv-link is ongeldig of verlopen.',401,'hls_access');
 let claims;try{claims=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));}catch{}
 const privateClaims=claims?.v===2&&uuid(claims.a)&&uuid(claims.r)&&claims.e<=now+300000&&Object.keys(claims).every(key=>['v','g','n','e','a','r'].includes(key));
 if(!claims||claims.v!==1&&!privateClaims||!uuid(claims.g)||!generation(claims.n)||!Number.isSafeInteger(claims.e)||claims.e<=now||claims.e>now+14400000)throw problem('De tv-link is ongeldig of verlopen.',401,'hls_access');return claims;
}
async function privateReceiverAllowed(env,game,claims){
 if(!isVlampieV5BroadcastShow(env,game)||!isVlampieV5Fixture(game)||claims.v!==2)return false;
 const receiver=stateOf(game)?.receivers?.find(entry=>entry.id===claims.r&&entry.accountId===claims.a&&entry.expiresAt>=claims.e&&!entry.revokedAt);
 if(!receiver||receiver.expiresAt<=Date.now())return false;
 if(claims.a===game.ownerId)return true;
 if(!game.rehearsalAccounts.includes(claims.a)||!game.books.some(book=>book.accountId===claims.a&&bookCanParticipate(game,book)))return false;
 const row=await env.DB.prepare('SELECT document FROM bingo_families WHERE account_id = ?').bind(claims.a).first();let family;try{family=JSON.parse(row?.document||'{}');}catch{return false;}
 return game.books.some(book=>bookDigitallyEligible(game,book,family,claims.a));
}
async function privateReceiverCapability(store,env,game,identity,settings,body){
 const now=Date.now(),config=vlampieV5Configuration(env,game.id),expiresAt=Math.min(now+300000,config.expiresAt),receiverId=body.receiverId||crypto.randomUUID();
 if(!uuid(receiverId)||expiresAt-now<1000)throw problem('De besloten ontvanger is verlopen. Laat de regie de repetitie opnieuw vrijgeven.',409,'receiver_expired');
 const saved=await store.mutate(game.id,{authorize:current=>{assertVlampieV5FixtureAccess(env,current,identity);if(!isVlampieV5BroadcastShow(env,current)||stateOf(current)?.generation!==stateOf(game)?.generation||!stateOf(current)?.enabled||stateOf(current)?.status==='stopped')throw problem('De besloten uitzending is gewijzigd.',409,'receiver_changed');}},current=>{
  const state=stateOf(current),receivers=(state.receivers||[]).filter(entry=>entry.expiresAt>now),existing=receivers.find(entry=>entry.id===receiverId);
  if(existing&&(existing.accountId!==identity.user||existing.revokedAt))throw problem('Deze ontvanger is ingetrokken of hoort bij een ander gezin.',403,'receiver_revoked');
  if(!existing&&body.receiverId)throw problem('Deze ontvanger bestaat niet meer. Maak bewust een nieuwe verbinding.',409,'receiver_missing');
  if(!existing&&receivers.length>=10)throw problem('Er zijn al tien besloten ontvangers. Trek eerst een ongebruikte verbinding in.',409,'receiver_capacity');
  state.receivers=receivers.filter(entry=>entry.id!==receiverId);state.receivers.push({id:receiverId,accountId:identity.user,createdAt:existing?.createdAt||now,expiresAt});
 });
 const claims={v:2,g:game.id,n:stateOf(saved.game).generation,e:expiresAt,a:identity.user,r:receiverId},encoded=Buffer.from(JSON.stringify(claims)).toString('base64url');
 return {capability:encoded+'.'+capabilitySignature(settings,encoded),expiresAt,receiverId};
}
function hlsAssetName(value){return typeof value==='string'&&/^(?:live\.m3u8|segment_[A-Za-z0-9_-]+\.ts)$/.test(value);}
export function rewriteProgramPlaylist(raw,prefix){
 if(!raw.startsWith('#EXTM3U')||raw.includes('\r')||raw.length>131072)throw problem('De tv-afspeellijst is ongeldig.',503,'hls_playlist');
 return raw.split('\n').map(line=>{if(!line||line.startsWith('#')){if(/URI\s*=/.test(line))throw problem('De tv-afspeellijst bevat een niet ondersteunde verwijzing.',503,'hls_playlist');return line;}if(!hlsAssetName(line)||!line.endsWith('.ts'))throw problem('De tv-afspeellijst verwijst naar een onbekend bestand.',503,'hls_playlist');return prefix+line;}).join('\n');
}

export async function handleProgramHls(request,env){
 const cors={'Access-Control-Allow-Methods':'GET, HEAD, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Accept-Encoding, Range','Access-Control-Expose-Headers':'Content-Length, Content-Type','Cross-Origin-Resource-Policy':'cross-origin','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin'};
 try{
  const settings=await broadcastConfiguration(env),url=new URL(request.url),origin=request.headers.get('origin');
  const allowedOrigins=new Set([url.origin,'https://www.gstatic.com',...(settings?.hls?.receiverOrigins||[])]);
  if(origin&&!allowedOrigins.has(origin))throw problem('Deze tv-ontvanger is niet ingesteld voor de uitzending.',403,'hls_origin');
  cors['Access-Control-Allow-Origin']=origin||url.origin;
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(!['GET','HEAD'].includes(request.method))throw problem('Deze tv-route is alleen leesbaar.',405,'method');
  const match=url.pathname.match(/^\/api\/broadcast\/hls\/([A-Za-z0-9_.-]+)\/([^/]+)$/);if(!match||url.search||!hlsAssetName(match[2]))throw problem('Deze tv-uitvoer bestaat niet.',404,'hls_missing');
  const claims=verifyProgramHlsCapability(settings,match[1]);
  const game=(await new BingoStore(env.DB).game(claims.g))?.data;
  // The bearer route runs before platform Auth. A private technical fixture
  // never becomes a public receiver feed, even with a correctly signed link.
  const privateBroadcast=isPrivateVlampieV5Record(game);
  if(privateBroadcast&&!await privateReceiverAllowed(env,game,claims))throw problem('Deze tv-uitvoer bestaat niet.',404,'hls_missing');
  const state=stateOf(game||{});
  if(!game||!privateBroadcast&&brandId(game)!=='milo'||game.cancelledAt||state?.enabled!==true||state.status==='stopped'||state.generation!==claims.n||!privateBroadcast&&claims.v!==1)throw problem('Deze uitzending is gestopt of opnieuw ingesteld.',410,'hls_ended');
  const playlist=match[2].endsWith('.m3u8'),headers={...cors,'Cache-Control':playlist?'no-store, max-age=0':'private, max-age=60','Content-Type':playlist?'application/vnd.apple.mpegurl':'video/mp2t'};
  let opened;try{opened=playlist?await readProgramPlaylist(settings,game,url.origin+url.pathname.slice(0,url.pathname.lastIndexOf('/')+1)):await hlsFile(settings,game,match[2]);}catch(error){if(error.code==='ENOENT')throw problem('De tv-uitzending wordt voorbereid. Probeer opnieuw.',404,'hls_waiting');throw error;}if(!opened)throw problem('De tv-uitvoer staat nog niet klaar.',404,'hls_waiting');
  if(playlist){headers['Content-Length']=String(Buffer.byteLength(opened.body));return new Response(request.method==='HEAD'?null:opened.body,{headers});}
  const {handle,info}=opened;
  headers['Content-Length']=String(info.size);if(request.method==='HEAD'){await handle.close();return new Response(null,{headers});}
  return new Response(handle.readableWebStream({autoClose:true}),{headers});
 }catch(error){return Response.json({error:{code:error.code||'hls_unavailable',message:error.status?error.message:'De tv-uitzending is tijdelijk niet beschikbaar.'}},{status:error.status||503,headers:{...cors,'Cache-Control':'no-store'}});}
}

async function broadcastProducerGuard(env,game,body){
 const row=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),producer=row&&JSON.parse(row.document).producer,now=Date.now();
 if(!producer||producer.gameId!==game.id||producer.id!==body.clientId||producer.instanceId!==body.instanceId||producer.generation!==body.generation||producer.until<=now||game.status==='running'&&(game.state.control?.id!==body.clientId||game.state.control.until<=now))throw problem('Verbind de bevoegde regie voor deze besloten uitzendproef.',409,'broadcast_producer');
 return {ownerId:game.ownerId,revision:row.revision};
}
async function claimControl(store,selectedGame,user,action,requestId,env,body){
 const id=crypto.randomUUID(),result=await store.mutate(selectedGame.id,{lockedOutputState:isVlampieV5BroadcastShow(env,selectedGame),outputGuard:async game=>isVlampieV5BroadcastShow(env,game)?broadcastProducerGuard(env,game,body):null,authorize:game=>{assertVlampieV5FixtureAccess(env,game,{user,admin:true});if(game.ownerId!==user||!programBroadcastProfile(game,env))throw problem('Alleen de bevoegde regie van deze show kan de uitzending beheren.',403,'broadcast_forbidden');if((game.cancelledAt||game.status==='finished')&&!['stop','stop-hls'].includes(action))throw problem('Deze show is afgelopen.',409,'show_finished');}},(game,_family,now)=>{
  const prior=stateOf(game);if(programBroadcastProfile(game,env)==='duindorp-v22'&&prior&&prior.profile!=='duindorp-v22')throw problem('De bestaande uitzendconfiguratie hoort niet bij dit besloten profiel.',409,'broadcast_profile_conflict');const receipt=programBroadcastProfile(game,env)==='duindorp-v22'?prior?.receipts?.find(entry=>entry.requestId===requestId):null;if(receipt&&(receipt.action!==action||receipt.generation!==prior.generation||prior.status==='stopped'&&!['stop','stop-hls'].includes(action)))throw problem('Deze uitzendaanvraag hoort bij een eerdere stap. Controleer de actuele status en bevestig een nieuwe handeling.',409,'broadcast_request_stale');if(prior?.control?.until>now)throw problem('Een uitzendstap wordt al uitgevoerd. Herlaad de status.',409,'broadcast_busy');
  if(!prior)game.programBroadcast={version:1,enabled:false,generation:randomBytes(16).toString('hex'),status:'prepared',...(programBroadcastProfile(game,env)==='duindorp-v22'?{profile:'duindorp-v22',scope:'private-rehearsal'}:{})};
  game.programBroadcast.control={id,action,requestId,until:now+90000};return id;
 });return {id,game:result.game};
}
async function saveControl(store,selectedGame,id,update,{release=true,env={},body={}}={}){return store.mutate(selectedGame.id,{lockedOutputState:isVlampieV5BroadcastShow(env,selectedGame),outputGuard:async game=>isVlampieV5BroadcastShow(env,game)?broadcastProducerGuard(env,game,body):null},game=>{if(isPrivateVlampieV5Record(game)||stateOf(game)?.profile==='duindorp-v22'){assertVlampieV5FixtureAccess(env,game,{user:game.ownerId,admin:true});if(programBroadcastProfile(game,env)!=='duindorp-v22')throw problem('Dit besloten uitzendprofiel is niet beschikbaar.',403,'broadcast_forbidden');if((game.cancelledAt||game.status==='finished')&&!['stop','stop-hls'].includes(stateOf(game)?.control?.action))throw problem('Deze show is afgelopen.',409,'show_finished');}if(stateOf(game)?.control?.id!==id)throw problem('De uitzendstap is intussen gewijzigd.',409,'broadcast_conflict');Object.assign(game.programBroadcast,update);if(release){if(game.programBroadcast.profile==='duindorp-v22'&&!Object.hasOwn(update,'lastErrorAt')){const control=game.programBroadcast.control,receipts=game.programBroadcast.receipts||[];if(!receipts.some(entry=>entry.requestId===control.requestId))game.programBroadcast.receipts=[...receipts,{requestId:control.requestId,action:control.action,generation:game.programBroadcast.generation,completedAt:Date.now()}].slice(-50);}delete game.programBroadcast.control;}});}
async function controlBroadcast(store,game,identity,settings,body,fetcher,env){
 if(isVlampieV5BroadcastShow(env,game)){
  await broadcastProducerGuard(env,game,body);
  if(body.action==='revoke-receiver'){
   if(!uuid(body.receiverId))throw problem('Kies een geldige besloten ontvanger.',400,'receiver_invalid');
   const saved=await store.mutate(game.id,{lockedOutputState:true,authorize:current=>{if(!isVlampieV5BroadcastShow(env,current)||current.ownerId!==identity.user)throw problem('Deze besloten uitzending bestaat niet.',404,'not_found');},outputGuard:current=>broadcastProducerGuard(env,current,body)},current=>{const receiver=stateOf(current)?.receivers?.find(entry=>entry.id===body.receiverId);if(!receiver)throw problem('Deze besloten ontvanger bestaat niet.',404,'receiver_missing');receiver.revokedAt=Date.now();});
   return {status:await status(settings,saved.game,fetcher,{env,queryProvider:false}),revoked:true,receiverId:body.receiverId};
  }
 }
 if(!['prepare','start-hls','stop-hls','stop'].includes(body.action)||!/^[A-Za-z0-9_-]{8,100}$/.test(body.requestId||''))throw problem('Kies een geldige uitzendstap.',400,'broadcast_action');
 const lease=await claimControl(store,game,identity.user,body.action,body.requestId,env,body),id=game.id,profile=programBroadcastProfile(lease.game,env),save=(update,options={})=>saveControl(store,lease.game,lease.id,update,{...options,env,body}),state=(saved,options={})=>status(settings,saved,fetcher,{...options,env});
 try{
  if(body.action==='prepare'){
   // The shared SFU advertises its production hostname. The independently
   // verified staging Caddy /whip/* route reaches that same ingress service.
   // Only the exact private P6B lease can use this staging endpoint; never
   // change the shared SFU or ask a client to rewrite a production URL.
   const p6b=isP6BFixture(lease.game);
   if(p6b&&(env.APP_URL!==P6B_ORIGIN||settings.url!==P6B_ORIGIN.replace(/^https:/,'wss:')))throw problem('De besloten uitzendbron hoort niet bij deze stagingserver.',503,'broadcast_configuration');
   await programService(settings,'RoomService','CreateRoom',{name:roomName(id),empty_timeout:600,departure_timeout:30,max_participants:260},fetcher);
   const listed=list(await programService(settings,'Ingress','ListIngress',{room_name:roomName(id)},fetcher)),bound=item=>field(item,'participant_identity','participantIdentity')===publisherIdentity(id)&&item.name===sourceName(id,profile)&&field(item,'room_name','roomName')===roomName(id)&&typeof field(item,'ingress_id','ingressId')==='string'&&field(item,'ingress_id','ingressId').length>0;
   if(p6b&&(listed.length>1||listed.some(item=>!bound(item))))throw problem('De besloten uitzendbron is niet eenduidig aan deze proefshow gekoppeld.',409,'broadcast_source_conflict');
   const ingresses=listed.filter(item=>field(item,'participant_identity','participantIdentity')===publisherIdentity(id)&&item.name===sourceName(id,profile));
   if(ingresses.length>1)throw problem('Er bestaan meerdere uitzendbronnen. Laat de beheerder deze eerst controleren.',409,'broadcast_source_conflict');
   const ingress=ingresses[0]||await programService(settings,'Ingress','CreateIngress',{input_type:'WHIP_INPUT',name:sourceName(id,profile),room_name:roomName(id),participant_identity:publisherIdentity(id),participant_name:profile==='duindorp-v22'?'Vlampie programma':'Milo programma',enable_transcoding:false,audio:{name:PROGRAM_TRACK_NAMES.audio,source:'MICROPHONE'},video:{name:PROGRAM_TRACK_NAMES.video,source:'CAMERA'}},fetcher);
   const ingressId=field(ingress,'ingress_id','ingressId'),whipBase=ingress.url,streamKey=field(ingress,'stream_key','streamKey');let endpoint;try{endpoint=new URL(whipBase);}catch{}
   if(typeof ingressId!=='string'||!endpoint||endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.hash||endpoint.search||typeof streamKey!=='string'||!streamKey||streamKey.length>1024)throw problem('De uitzendbron gaf geen volledige WHIP-gegevens.',502,'broadcast_upstream');
   if(p6b&&(!bound(ingress)||![P6B_ORIGIN,'https://milo.dgwebservices.nl'].includes(endpoint.origin)||endpoint.pathname!=='/whip'||!/^[A-Za-z0-9_-]+$/.test(streamKey)))throw problem('De besloten uitzendbron gaf geen geldige stagingkoppeling.',502,'broadcast_upstream');
   // Ingress returns the base URL and key separately, but a WHIP encoder POSTs
   // to the complete /whip/<key> endpoint. A Bearer header at /whip alone does
   // not select the ingress. Treat the resulting entire URL as a secret.
   const whipUrl=(p6b?P6B_ORIGIN:endpoint.origin)+endpoint.pathname.replace(/\/$/,'')+'/'+encodeURIComponent(streamKey);
   if(ingresses.length&&stateOf(lease.game).status==='stopped')await programService(settings,'Ingress','UpdateIngress',{ingress_id:ingressId,enabled:true},fetcher);
   const saved=await save({enabled:true,status:'prepared',ingressId,...(stateOf(lease.game).status==='stopped'?{generation:randomBytes(16).toString('hex'),egressId:null,egressStartedAt:null}:{})});
   return {status:await state(saved.game,{queryProvider:false}),whip:{url:whipUrl,bearerToken:streamKey},encoder:{...PROGRAM_PROFILE,videoCodec:'H264',audioCodec:'opus',keyframeSeconds:2},note:'OBS blijft uitzenden wanneer de regietab sluit. Houd OBS en het uitzendvenster met programmabeeld en -geluid geopend.'};
  }
  const egresses=list(await programService(settings,'Egress','ListEgress',{room_name:roomName(id),active:true},fetcher)).filter(activeEgress);
  if(['stop','stop-hls'].includes(body.action)){
   for(const entry of egresses)await programService(settings,'Egress','StopEgress',{egress_id:field(entry,'egress_id','egressId')},fetcher);
   if(body.action==='stop-hls'){const saved=await save({egressId:null,egressStartedAt:null,generation:randomBytes(16).toString('hex')});return {status:await state(saved.game)};}
   if(stateOf(lease.game).ingressId)await programService(settings,'Ingress','UpdateIngress',{ingress_id:stateOf(lease.game).ingressId,enabled:false},fetcher,{ignoreMissing:true});
   await programService(settings,'RoomService','DeleteRoom',{room:roomName(id)},fetcher,{ignoreMissing:true});
   const saved=await save({enabled:true,status:'stopped',stoppedAt:Date.now()});return {status:await state(saved.game,{queryProvider:false})};
  }
  if(!settings.hls)throw problem('De eigen tv-uitvoer is nog niet ingesteld.',503,'hls_configuration');
  if(egresses.length>1)throw problem('Er lopen meerdere tv-uitvoeren. Laat de beheerder deze controleren.',409,'hls_conflict');
  const tracks=programmeTracks(await programmeParticipant(settings,id,fetcher));if(!usableTracks(tracks))throw problem('Start eerst OBS met het programmabeeld en de uitzendmix.',409,'broadcast_waiting');
  let egress=egresses[0];
  if(egress){
   if([2,'EGRESS_ENDING'].includes(egress.status))throw problem('De tv-uitvoer wordt nog gestopt. Wacht op de bevestiging voordat je opnieuw start.',409,'hls_stopping');
   const binding=hlsTrackBinding(egresses,tracks,roomName(id));
   if(binding!=='current')throw problem(binding==='changed'?changedHlsMessage:unknownHlsMessage,409,binding==='changed'?'hls_tracks_changed':'hls_tracks_unknown');
  }
  if(!egress){
   // A new encoder starts segment numbering again. Give it a fresh durable
   // namespace so a receiver cannot replay old cached segments after restart.
   const reserved=await save({generation:randomBytes(16).toString('hex'),egressId:null,egressStartedAt:null},{release:false});lease.game=reserved.game;
   const outputPath=join(settings.hls.egressRoot,id,stateOf(lease.game).generation);
   egress=await programService(settings,'Egress','StartEgress',{room_name:roomName(id),media:{video_track_id:tracks.video.sid,audio:{capture_all:false,routes:[{track_id:tracks.audio.sid,channel:'AUDIO_CHANNEL_BOTH'}]}},advanced:{width:1280,height:720,framerate:30,video_codec:'H264_MAIN',video_bitrate:1186,audio_codec:'AAC',audio_bitrate:64,key_frame_interval:1},outputs:[{segments:{protocol:'HLS_PROTOCOL',filename_prefix:outputPath+'/segment',playlist_name:outputPath+'/archive.m3u8',live_playlist_name:outputPath+'/live.m3u8',segment_duration:1,disable_manifest:true}}]},fetcher);
  }
  const egressId=field(egress,'egress_id','egressId');if(typeof egressId!=='string')throw problem('De tv-uitvoer gaf geen bevestiging.',502,'broadcast_upstream');
  const saved=await save({enabled:true,status:'prepared',egressId,egressStartedAt:stateOf(lease.game).egressStartedAt||Date.now()});return {status:await state(saved.game)};
 }catch(error){
  // Unknown upstream completion is reconciled by ListIngress/ListEgress on a
  // deliberate retry. Never generate a second encoder from a timeout alone.
  const safeToRetry=['broadcast_waiting','hls_configuration','hls_conflict','hls_tracks_changed','hls_tracks_unknown','hls_stopping','broadcast_source_conflict'].includes(error.code);
  await save({lastErrorAt:Date.now()},{release:safeToRetry}).catch(()=>{});
  if(!safeToRetry)error.retryAt=stateOf(lease.game).control.until;throw error;
 }
}
export async function handleProgramBroadcast(request,env,fetcher=fetch){
 try{
  const url=new URL(request.url),match=url.pathname.match(/^\/api\/broadcast\/([a-f0-9-]{36})\/(status|token|cast|control)$/);if(!match||!uuid(match[1]))throw problem('Deze uitzendroute bestaat niet.',404,'not_found');
  const write=request.method==='POST';if(request.method!==(match[2]==='status'?'GET':'POST'))throw problem('Deze uitzendaanvraag wordt niet ondersteund.',405,'method');sameOrigin(request,write);
  const {store,game,identity}=await authorizedShow(request,env,match[1],{host:match[2]==='control'}),settings=await broadcastConfiguration(env),profile=programBroadcastProfile(game,env);
  if(match[2]==='status')return json(await status(settings,game,fetcher,{env,queryProvider:profile!=='duindorp-v22'||isVlampieV5BroadcastShow(env,game)}));
  const body=await bodyOf(request);if(!settings||!profile)throw problem('De eigen uitzending staat voor deze show nog niet aan.',503,'broadcast_disabled');
  if(match[2]==='control')return json(await controlBroadcast(store,game,identity,settings,body,fetcher,env));
  const state=stateOf(game);if(profile==='duindorp-v22'&&state&&state.profile!=='duindorp-v22')throw problem('De uitzendconfiguratie hoort niet bij dit besloten profiel.',409,'broadcast_profile_conflict');if(!state?.enabled||state.status==='stopped'||game.cancelledAt||game.status==='finished')throw problem('De uitzending is nog niet gestart of is afgelopen.',409,'broadcast_waiting');
  if(match[2]==='token')return json(await programViewerToken(settings,game));
  // Admission is fresh even when a status poll still has its bounded cache.
  // An advancing old playlist cannot attest to the current publisher tracks.
  const media=await programmeMediaStatus(settings,game,fetcher);
  if(['changed','unknown','unverified'].includes(media.trackBinding))throw problem(media.trackBinding==='changed'?changedHlsMessage:unknownHlsMessage,409,media.trackBinding==='changed'?'hls_tracks_changed':'hls_tracks_unknown');
  if(media.trackBinding!=='current'||!await hlsAvailable(settings,game))throw problem('De tv-uitzending wordt nog voorbereid. Kijk intussen op dit scherm.',409,'hls_waiting');
  const privateBroadcast=isVlampieV5BroadcastShow(env,game),cap=privateBroadcast?await privateReceiverCapability(store,env,game,identity,settings,body):programHlsCapability(settings,game);return json({url:url.origin+'/api/broadcast/hls/'+cap.capability+'/live.m3u8',expiresAt:cap.expiresAt,...(cap.receiverId?{receiverId:cap.receiverId}:{}),mimeType:'application/vnd.apple.mpegurl',castAppId:settings.castAppId,...(profile==='duindorp-v22'?{scope:privateBroadcast?'private-broadcast-rehearsal':'private-rehearsal',distributionEnabled:privateBroadcast,restricted:true,bearerForwardable:privateBroadcast}:{})});
 }catch(error){return json({error:{code:error.code||'broadcast_unavailable',message:error.status?error.message:'De uitzending is tijdelijk niet beschikbaar. De spelstand blijft behouden.',...(Number.isSafeInteger(error.retryAt)?{retryAt:error.retryAt}:{})}},error.status||503);}
}
