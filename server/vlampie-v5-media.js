import {createHash} from 'node:crypto';
import {ordinaryPreShowMedia,assertPreShowMediaAction} from './preshow-media-scope.js';
import {BingoStore} from './bingo-store.js';
import {platformIdentity} from './player-identity.js';
import {assertVlampieV5Show,vlampieV5Configuration} from './vlampie-v5-policy.js';
import {vlampieV5MediaHold} from './vlampie-v5-media-state.js';
import {prepareProgramMedia,controlProgramMedia,programMediaClock} from './vlampie-v5-program-media.js';
import {handleVlampieV5ProgramMedia,requireProgramMediaOutput,assertProgramMediaGame} from './vlampie-v5-program-media-api.js';
import {assertV5PresenterMedia} from './vlampie-v5-presenter.js';
export {vlampieV5MediaHold,holdVlampieV5Media} from './vlampie-v5-media-state.js';

const MAX_MEDIA_BYTES=24*1024*1024,MAX_IMAGE_BYTES=5*1024*1024;
const HASH=/^[a-f0-9]{64}$/,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,CUE=/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/;
const HEADER={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const MIME=Object.freeze({'image/png':'image','image/jpeg':'image','image/webp':'image','audio/wav':'audio','audio/mpeg':'audio','audio/ogg':'audio','video/mp4':'video','video/webm':'video'});
const problem=(message,status=409,code='vlampie_media')=>Object.assign(Error(message),{status,code});
const json=(data,status=200)=>Response.json(data,{status,headers:HEADER});
const text=(bytes,a,b)=>new TextDecoder().decode(bytes.slice(a,b));
export function validVlampieMedia(bytes,mime){
 if(!(bytes instanceof Uint8Array)||bytes.length<12||!Object.hasOwn(MIME,mime))return false;
 if(mime==='image/png')return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 if(mime==='image/jpeg')return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==='image/webp')return text(bytes,0,4)==='RIFF'&&text(bytes,8,12)==='WEBP';
 if(mime==='audio/wav')return bytes.length>=44&&text(bytes,0,4)==='RIFF'&&text(bytes,8,12)==='WAVE'&&text(bytes,12,16)==='fmt ';
 if(mime==='audio/mpeg')return text(bytes,0,3)==='ID3'||bytes[0]===255&&(bytes[1]&224)===224;
 if(mime==='audio/ogg')return text(bytes,0,4)==='OggS';
 if(mime==='video/webm')return [26,69,223,163].every((v,i)=>bytes[i]===v)&&text(bytes,4,Math.min(bytes.length,4096)).includes('webm');
 if(mime==='video/mp4')return bytes.length>=24&&text(bytes,4,8)==='ftyp'&&['isom','iso2','iso4','iso5','iso6','mp41','mp42','avc1','dash','M4V '].includes(text(bytes,8,12));
 return false;
}
async function readBytes(request,max){
 const advertised=request.headers.get('content-length');if(advertised&&(!/^\d+$/.test(advertised)||Number(advertised)>max))throw problem('Het bestand is te groot.',413,'media_size');
 const reader=request.body?.getReader();if(!reader)throw problem('Kies een bestand.',400,'media_empty');const chunks=[];let size=0,timer;
 const deadline=new Promise((_,bad)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});bad(problem('De upload duurde te lang. Probeer opnieuw.',408,'media_timeout'));},15000);});
 try{for(;;){const {done,value}=await Promise.race([reader.read(),deadline]);if(done)break;size+=value.length;if(size>max){void reader.cancel().catch(()=>{});throw problem('Gebruik maximaal 24 MB voor audio/video en 5 MB voor beeld.',413,'media_size');}chunks.push(value);}}
 finally{clearTimeout(timer);reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}return bytes;
}
const cleanName=value=>String(value||'Mediabestand').replace(/[\p{Cc}]/gu,' ').trim().slice(0,100)||'Mediabestand';
const key=(owner,game,id)=>`vlampie-v5/media/${encodeURIComponent(owner)}/${game}/${id}`;
function assertMediaAccess(env,game,owner,url,config=vlampieV5Configuration(env,game.id)){
 if(ordinaryPreShowMedia(game,owner)){
  if(game.origin!==url.origin)throw problem('Open de intro vanuit de eigen showstudio.',403,'origin');
  return;
 }
 if(!config||owner!==config.ownerId||game.id!==config.gameId||url.origin!==config.environment)throw problem('Deze proefshow is niet beschikbaar.',404,'vlampie_v5_unavailable');
 assertVlampieV5Show(env,game,owner);
}
const programAsset=(game,id,output)=>game.vlampieV5Media?.queue?.some(c=>c.target==='program'&&c.assetId===id&&(game.vlampieV5Media.programme?.previewCueId===c.id||game.vlampieV5Media.programme?.activeCueId===c.id)&&c.preparation?.outputId===output.id&&c.preparation?.generation===output.generation);
function mediaState(game){return game.vlampieV5Media??={version:1,assets:[],queue:[]};}
function view(game){
 const media=game.vlampieV5Media||{version:1,assets:[],queue:[]},hold=vlampieV5MediaHold(game);
 return {version:1,clock:programMediaClock(game),programme:media.programme||null,gameId:game.id,revision:game.revision||1,scope:'local-preview',broadcast:false,hold,limits:{maxMediaBytes:MAX_MEDIA_BYTES,maxImageBytes:MAX_IMAGE_BYTES,mimeTypes:Object.keys(MIME)},assets:media.assets.map(a=>({...a,url:`/api/vlampie-v5/media/assets/${a.id}?game=${game.id}`})),queue:media.queue.map(c=>({...c,effectiveStatus:hold&&c.status==='playing'?'paused':c.status,needsStop:!!hold||['paused','skipped','aborted','ended'].includes(c.status),broadcast:false}))};
}
async function requireProducer(env,game,body,now=Date.now()){
 const row=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),p=row?JSON.parse(row.document).producer:null;
 if(!p||p.id!==body.clientId||p.instanceId!==body.instanceId||p.gameId!==game.id||p.generation!==body.generation||p.until<=now)throw problem('Dit venster kijkt mee. Verbind de regie of neem die bewust over.',409,'producer_required');
 if(body.regieId!==undefined&&body.regieId!==body.clientId||(game.state.control?.id!==body.clientId||game.state.control.until<=now))throw problem('Het bedienrecht is verlopen. Verbind dezelfde show opnieuw.',409,'control_required');
 if(game.cancelledAt||game.status==='finished')throw problem('Deze show is afgelopen. De bestanden blijven beschikbaar.',409,'show_finished');
 return {ownerId:game.ownerId,revision:row.revision};
}
function validateBinding(body){if(!body||typeof body!=='object'||Array.isArray(body)||!UUID.test(body.clientId||'')||!UUID.test(body.instanceId||'')||!UUID.test(body.requestId||'')||!Number.isSafeInteger(body.generation)||body.generation<1)throw problem('De media-aanvraag heeft geen geldige regiebinding.',400,'media_binding');}
function cue(queue,id){if(!CUE.test(id||''))throw problem('Kies een geldig showmoment.',400,'media_cue');const c=queue.find(c=>c.cueId===id);if(!c)throw problem('Dit mediamoment is niet gevonden.',404,'media_cue');return c;}
function applyQueue(game,body,now){
 const media=mediaState(game),hold=vlampieV5MediaHold(game);
 if(body.action==='queue'){
  if(!CUE.test(body.cueId||'')||!HASH.test(body.assetId||''))throw problem('Kies een opgeslagen bestand en uniek showmoment.',400,'media_cue');
  const asset=media.assets.find(x=>x.id===body.assetId);if(!asset)throw problem('Dit bestand hoort niet bij deze show.',404,'media_asset');
  const old=media.queue.find(x=>x.cueId===body.cueId);if(old){if(old.assetId!==asset.id||(old.target||'preview')!==(body.target||'preview'))throw problem('Dit moment is al aan een ander bestand gekoppeld.',409,'media_cue_conflict');return {cueId:old.cueId,id:old.id};}
  if(media.queue.length>=100)throw problem('Gebruik maximaal 100 mediamomenten per proefshow.',409,'media_capacity');
  const entry={id:crypto.randomUUID(),cueId:body.cueId,assetId:asset.id,kind:asset.kind,target:body.target||'preview',status:'queued',requestedStatus:null,playbackId:null,confirmed:false,createdAt:now,updatedAt:now,observed:null};media.queue.push(entry);return {cueId:entry.cueId,id:entry.id};
 }
 const c=cue(media.queue,body.cueId);
 if(c.target==='program'&&['play','ack'].includes(body.action))throw problem('Gebruik voorbereiden en TAKE in het bestaande uitzendvenster voor dit programmamoment.',409,'media_program_only');
 if(body.action==='play'){
  if(hold)throw problem('Media blijft gepauzeerd tijdens deze spelblokkade. Hervat daarna bewust de lokale proef.',409,'media_hold');
  if(['skipped','aborted','ended'].includes(c.status))throw problem('Dit moment is afgerond. Voeg een nieuw moment toe voor een bewuste herhaling.',409,'media_terminal');
  if(media.queue.some(x=>x.id!==c.id&&(x.status==='playing'||x.requestedStatus==='playing')))throw problem('Pauzeer of sluit het vorige mediamoment eerst af.',409,'media_playing');
  if(c.requestedStatus==='playing')return {cueId:c.cueId,playbackId:c.playbackId};
  Object.assign(c,{requestedStatus:'playing',playbackId:crypto.randomUUID(),confirmed:false,updatedAt:now,control:{clientId:body.clientId,instanceId:body.instanceId,generation:body.generation},holdReason:null});return {cueId:c.cueId,playbackId:c.playbackId};
 }
 if(['pause','skip','abort'].includes(body.action)){
  if(c.status!=='ended'&&['skip','abort'].includes(body.action)&&!c.operatorStop)c.operatorStop={action:body.action,at:now,requestId:body.requestId};
  if(['skipped','aborted','ended'].includes(c.status))return {cueId:c.cueId,status:c.status};
  Object.assign(c,{status:body.action==='pause'?'paused':body.action==='skip'?'skipped':'aborted',requestedStatus:'paused',confirmed:false,updatedAt:now});return {cueId:c.cueId};
 }
 if(body.action==='ack'){
  const o=body.observed;
  if(!c.playbackId||c.playbackId!==body.playbackId||c.control?.clientId!==body.clientId||c.control?.instanceId!==body.instanceId||c.control?.generation!==body.generation||!o||!['playing','paused','ended','failed'].includes(o.state)||!Number.isFinite(o.currentTime)||o.currentTime<0||o.currentTime>86400||o.duration!==null&&(!Number.isFinite(o.duration)||o.duration<0||o.duration>86400))throw problem('Deze afspeelmelding hoort niet bij de actieve lokale proef.',409,'media_ack');
  if(o.state==='playing'&&(hold||c.requestedStatus!=='playing'||['skipped','aborted','ended'].includes(c.status)))throw problem('Spelen is niet vrijgegeven. Pauzeer het lokale mediavenster.',409,'media_hold');
  if(o.state==='ended'&&(c.status!=='playing'||c.requestedStatus!=='playing'))throw problem('Een einde is pas geldig na bevestigd afspelen.',409,'media_ack');
  c.observed={state:o.state,currentTime:o.currentTime,duration:o.duration,at:now,source:'browser-media-event'};c.confirmed=true;c.updatedAt=now;
  if(o.state==='playing')c.status='playing';
  else if(o.state==='ended'){c.status='ended';c.requestedStatus=null;}
  else if(o.state==='failed'){c.status='aborted';c.requestedStatus='paused';}
  else if(!['skipped','aborted','ended'].includes(c.status)){c.status='paused';c.requestedStatus='paused';}
  return {cueId:c.cueId,status:c.status};
 }
 throw problem('Deze mediaactie is niet beschikbaar.',400,'media_action');
}
export async function handleVlampieV5Media(request,env={}){
 if(new URL(request.url).pathname==='/api/vlampie-v5/media/program')return handleVlampieV5ProgramMedia(request,env);
 try{
  const url=new URL(request.url),access=env.OBS_ACCESS,identity=access?{user:access.ownerId,admin:false}:platformIdentity(request,env),origin=request.headers.get('origin'),write=!['GET','HEAD'].includes(request.method),config=vlampieV5Configuration(env,url.searchParams.get('game')),gameId=url.searchParams.get('game');
  if(!identity.user)throw problem('Log in bij de showstudio.',401,'sign_in');if(!identity.admin&&!access)throw problem('Alleen de bevoegde regie kan deze media openen.',403,'owner_only');
  if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin||write&&(origin!==url.origin||request.headers.get('x-vlampie-v5')!=='1'))throw problem('Gebruik media vanuit de eigen showstudio.',403,'origin');
  if(!env.DB?.prepare||!env.SETTINGS?.get||!env.SETTINGS?.put)throw problem('De private mediaopslag is niet beschikbaar.',503,'media_storage');
  const store=new BingoStore(env.DB),row=await store.game(gameId);if(!row)throw problem('Deze show bestaat niet.',404,'game_missing');const game=row.data;game.revision=row.revision;assertMediaAccess(env,game,identity.user,url,config);
  const path=url.pathname.slice('/api/vlampie-v5/media'.length),assetMatch=path.match(/^\/assets\/([a-f0-9]{64})$/);
  if(access&&(!assetMatch||!['GET','HEAD'].includes(request.method)))throw problem('Deze uitvoermachtiging kan uitsluitend de gebonden programmamedia lezen.',403,'media_program_access');
  if(assetMatch&&['GET','HEAD'].includes(request.method)){
   if(access||url.searchParams.has('outputId')){const output=await requireProgramMediaOutput(env,game,{outputId:url.searchParams.get('outputId'),generation:Number(url.searchParams.get('generation'))});if(!programAsset(game,assetMatch[1],output))throw problem('Dit bestand is niet voor het huidige programmavenster klaargezet.',403,'media_program_asset');}
   const asset=game.vlampieV5Media?.assets?.find(a=>a.id===assetMatch[1]);if(!asset)throw problem('Dit bestand hoort niet bij deze show.',404,'media_asset');
   const object=await env.SETTINGS.get(key(identity.user,gameId,asset.id));if(!object||object.size!==asset.size||object.httpMetadata?.contentType!==asset.mime)throw problem('Het opgeslagen bestand kon niet worden gecontroleerd.',404,'media_asset');
   const stored=new Uint8Array(await object.arrayBuffer());if(stored.length!==asset.size||createHash('sha256').update(stored).digest('hex')!==asset.id)throw problem('Het opgeslagen bestand wijkt af van de gecontroleerde inhoud. Upload het bestand opnieuw.',503,'media_integrity');
   // Blob I/O can outlive a producer/output replacement. Recheck the private
   // show and lease immediately before releasing bytes to this output.
   const current=await store.game(gameId);if(!current)throw problem('Deze show bestaat niet.',404,'game_missing');assertMediaAccess(env,current.data,identity.user,url);
   if(access||url.searchParams.has('outputId')){const output=await requireProgramMediaOutput(env,current.data,{outputId:url.searchParams.get('outputId'),generation:Number(url.searchParams.get('generation'))});if(!programAsset(current.data,assetMatch[1],output))throw problem('De programmavoorbereiding is tijdens het laden gewijzigd.',409,'media_program_asset');}
   const headers={...HEADER,'Content-Type':asset.mime,'Content-Length':String(asset.size),'Accept-Ranges':'bytes','Content-Security-Policy':"default-src 'none'; sandbox",ETag:'"'+asset.id+'"'};let start=0,end=asset.size-1,status=200;
   if(request.headers.has('range')){const match=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range'));if(!match||!match[1]&&!match[2])return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+asset.size,'Content-Length':'0'}});if(match[1]){start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),end):end;}else start=Math.max(0,asset.size-Number(match[2]));if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=asset.size)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+asset.size,'Content-Length':'0'}});status=206;headers['Content-Range']=`bytes ${start}-${end}/${asset.size}`;headers['Content-Length']=String(end-start+1);}
   const bytes=request.method==='HEAD'?null:stored.slice(start,end+1);return new Response(bytes,{status,headers});
  }
  if(path===''&&request.method==='GET')return json(view(game));
  let body;
  if(path==='/assets'&&request.method==='PUT'){
   try{body=JSON.parse(request.headers.get('x-vlampie-v5-control')||'');}catch{throw problem('De upload heeft geen geldige regiebinding.',400,'media_binding');}validateBinding(body);await requireProducer(env,game,body);assertPreShowMediaAction(game,{action:'upload'});
   const mime=(request.headers.get('content-type')||'').toLowerCase();if(ordinaryPreShowMedia(game)&&MIME[mime]!=='video')throw problem('Kies voor de intro een MP4- of WebM-video.',400,'preshow_media_video');if(!Object.hasOwn(MIME,mime))throw problem('Kies PNG, JPG, WebP, WAV, MP3, OGG, MP4 of WebM.',400,'media_type');
   const bytes=await readBytes(request,MIME[mime]==='image'?MAX_IMAGE_BYTES:MAX_MEDIA_BYTES);if(!validVlampieMedia(bytes,mime))throw problem('Bestandsinhoud en bestandstype komen niet overeen.',400,'media_magic');
   const id=createHash('sha256').update(bytes).digest('hex');let name;try{name=decodeURIComponent(request.headers.get('x-vlampie-media-name')||'Mediabestand');}catch{throw problem('De bestandsnaam is niet geldig.',400,'media_name');}name=cleanName(name);
   const objectKey=key(identity.user,gameId,id),saved=await env.SETTINGS.put(objectKey,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:mime,cacheControl:'private, no-store'},customMetadata:{sha256:id}});
   if(!saved){const existing=await env.SETTINGS.head?.(objectKey)||await env.SETTINGS.get(objectKey);if(!existing||existing.size!==bytes.length||existing.httpMetadata?.contentType!==mime)throw problem('Een bestaand bestand wijkt af. De upload is niet vervangen.',409,'media_immutable');}
   const result=await store.mutate(gameId,{requestId:body.requestId,binding:JSON.stringify({media:'upload',id,mime,name}),lockedOutputState:true,outputGuard:g=>requireProducer(env,g,body),authorize:async g=>{assertMediaAccess(env,g,identity.user,url);assertPreShowMediaAction(g,{action:'upload'});await requireProducer(env,g,body);}},(g,_f,now)=>{const media=mediaState(g),existing=media.assets.find(x=>x.id===id);if(!existing){if(media.assets.length>=50)throw problem('Gebruik maximaal 50 bestanden per proefshow.',409,'media_capacity');media.assets.push({id,name,mime,size:bytes.length,kind:MIME[mime],createdAt:now});}return {assetId:id};});
   return json({...view(result.game),result:result.result},201);
  }
  if(path===''&&request.method==='POST'){
   if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))throw problem('Gebruik een geldige media-aanvraag.',415,'media_body');try{body=JSON.parse(new TextDecoder().decode(await readBytes(request,16000)));}catch(e){if(e.status)throw e;throw problem('De media-aanvraag kon niet worden gelezen.',400,'media_body');}validateBinding(body);
   if(!['queue','play','pause','skip','abort','ack','prepare','take','schedule'].includes(body.action)||body.url!==undefined||body.broadcast!==undefined||body.target!==undefined&&!['preview','program'].includes(body.target))throw problem('Alleen opgeslagen media en lokale proefbediening zijn beschikbaar.',400,'media_action');
   const operation=JSON.stringify({media:'queue',action:body.action,cueId:body.cueId,assetId:body.assetId,playbackId:body.playbackId,observed:body.observed,target:body.target,preparationId:body.preparationId,atMs:body.atMs});
   const result=await store.mutate(gameId,{requestId:body.requestId,binding:operation,lockedOutputState:true,outputGuard:g=>requireProducer(env,g,body),authorize:async g=>{assertMediaAccess(env,g,identity.user,url);assertPreShowMediaAction(g,body);await requireProducer(env,g,body);}},async(g,_f,now)=>{if(['play','prepare','take','schedule'].includes(body.action)||body.action==='ack'&&body.observed?.state==='playing')await assertV5PresenterMedia(g,g.vlampieV5Media?.queue?.find(cue=>cue.cueId===body.cueId));if(body.target==='program'||['prepare','take','schedule'].includes(body.action))assertProgramMediaGame(env,g,identity.user);if(['prepare','take','schedule'].includes(body.action)){const outputRow=await env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(g.ownerId).first(),state=outputRow?JSON.parse(outputRow.document):null,output=await requireProgramMediaOutput(env,g,{outputId:state?.output?.id,generation:body.generation},now);return body.action==='prepare'?prepareProgramMedia(g,body,output,now):controlProgramMedia(g,body,output,now);}return applyQueue(g,body,now);});return json({...view(result.game),result:result.result});
  }
  throw problem('Deze media-aanvraag bestaat niet.',404,'not_found');
 }catch(error){return json({error:{code:error.code||'media_unavailable',message:error.status?error.message:'Media opslaan of afspelen is niet bevestigd. De show blijft behouden.'}},error.status||503);}
}
