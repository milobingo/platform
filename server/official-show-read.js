import {timingSafeEqual} from 'node:crypto';
import {platformIdentity,digest} from './player-identity.js';
import {brandId} from './show-brands.js';
import {officialBallBinding} from '../public/official-audio.js';
import {assertVlampieV5FixtureAccess,isPrivateVlampieV5Record,canAccessVlampieV5Fixture} from './vlampie-v5-fixture.js';
import {vlampieV5Configuration} from './vlampie-v5-policy.js';

export const OFFICIAL_SHOW_READ_CONTRACT='official-show-read-v1';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const failure=(status,code,message)=>Object.assign(Error(message),{status,code});
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const fail=(status,code,message)=>{throw failure(status,code,message);};
const text=(value,max=120)=>typeof value==='string'?value.slice(0,max):'';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const session=value=>value&&uuid(value.clientId)&&uuid(value.instanceId)&&Number.isSafeInteger(value.generation)&&value.generation>=1?{clientId:value.clientId,instanceId:value.instanceId,generation:value.generation}:null;
const releaseValue=value=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===3?{revision:value.revision,releaseId:value.releaseId,configVersion:value.configVersion}:null;
const countBooks=game=>{const issued=(game.books||[]).filter(book=>!book.revokedAt);return {issued:issued.length,linked:issued.filter(book=>!!book.accountId).length};};
const showMetadata=game=>({id:game.id,title:text(game.title),status:text(game.status,30),brandId:brandId(game),date:text(game.date,60),bookCounts:countBooks(game)});
function originFor(request,env){
 let app;try{app=new URL(env.APP_URL);}catch{fail(503,'release_unavailable','De leesomgeving is nog niet bevestigd.');}
 const local=env.NODE_ENV!=='production'&&env.MILO_LOCAL_AUTH==='true'&&['localhost','127.0.0.1','[::1]'].includes(app.hostname);
 if(!local&&!['https://milo-staging.dgwebservices.nl','https://milo.dgwebservices.nl'].includes(app.origin)||app.username||app.password||app.pathname!=='/'||app.search||app.hash)fail(503,'release_unavailable','De leesomgeving is nog niet bevestigd.');
 const url=new URL(request.url),origin=request.headers.get('origin');
 if(url.origin!==app.origin||request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==app.origin||request.method==='POST'&&(origin!==app.origin||request.headers.get('x-vlampie-presentation')!=='1'))fail(403,'origin','Open de leesstand vanuit de gekozen showstudio.');
 return app.origin;
}
function releaseFor(env){
 const release={revision:env.RELEASE_SHA,releaseId:env.RELEASE_ID,configVersion:env.CONFIG_VERSION};
 if(!/^[a-f0-9]{40}$/.test(release.revision||'')||!/^\d+-\d+$/.test(release.releaseId||'')||typeof release.configVersion!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(release.configVersion))fail(503,'release_unavailable','De actieve leesrelease is nog niet bevestigd.');
 return release;
}
function readGame(row,identity,env){
 let game;try{game=JSON.parse(row.game_document??row.document);}catch{fail(503,'storage_unavailable','De officiële showstand kon niet worden gelezen.');}
 if(game.id!==row.id||game.ownerId!==identity.user||row.owner_id!==identity.user)fail(404,'show_unavailable','Deze show is niet beschikbaar.');
 assertVlampieV5FixtureAccess(env,game,identity);return game;
}
const joinedSql='SELECT g.id,g.owner_id,g.revision AS game_revision,g.document AS game_document,o.revision AS output_revision,o.document AS output_document FROM bingo_games g JOIN studio_outputs o ON o.owner_id = g.owner_id WHERE g.id = ? AND g.owner_id = ?';
async function joined(env,gameId,identity){
 const row=await env.DB.prepare(joinedSql).bind(gameId,identity.user).first();
 if(!row){const game=await env.DB.prepare('SELECT id,owner_id,revision,document FROM bingo_games WHERE id = ? AND owner_id = ?').bind(gameId,identity.user).first();if(!game)fail(404,'show_unavailable','Deze show is niet beschikbaar.');readGame(game,identity,env);fail(409,'regie_session_required','Open eerst bewust de bestaande regie voor deze show.');}
 const game=readGame(row,identity,env);let state;try{state=JSON.parse(row.output_document);}catch{fail(503,'storage_unavailable','De regiesessie kon niet worden gelezen.');}
 return {row,game,state};
}
function currentSession(game,state,expected,now,code='regie_session_changed'){
 const p=state.producer;
 if(!expected||!p||p.id!==expected.clientId||p.instanceId!==expected.instanceId||p.generation!==expected.generation||p.gameId!==game.id||!Number.isSafeInteger(p.until)||p.until<=now||game.status==='running'&&(game.state?.control?.id!==p.id||!Number.isSafeInteger(game.state.control.until)||game.state.control.until<=now))fail(409,code,'De bevestigde regiesessie voor deze show ontbreekt of is gewijzigd.');
}
function grantMetadata(grant){return {id:grant.id,gameId:grant.gameId,environment:grant.environment,readOnly:true,expiresAt:grant.expiresAt,regieSession:grant.regieSession,release:grant.release};}
export function officialShowReadView(game,row,grant,environment,release,now=Date.now()){
 const s=game.state||{},official=officialBallBinding(game),round=(game.plan?.blocks||[]).filter(b=>b.type==='round')[s.roundIndex],goal=round?.goals?.[s.goalIndex],pattern=game.plan?.patterns?.find(p=>p.id===goal?.patternId),cue=game.plan?.blocks?.[s.blockIndex];
 const hold=game.cancelledAt?'cancelled':game.status==='finished'?'ended':s.drawHold||s.callId?'call':s.window?.status==='open'?'bingo-window':s.resultId||s.phase==='result'?'result':s.phase==='minigame'?'minigame':s.paused?'pause':null;
 const released=[...(game.results||[])].reverse().find(result=>result.acknowledged===true);
 return {version:1,contract:OFFICIAL_SHOW_READ_CONTRACT,readOnly:true,environment,release,readSession:{id:grant.id,expiresAt:grant.expiresAt},gameId:game.id,gameRevision:row.game_revision,serverTime:now,show:{title:text(game.title),status:text(game.status,30),brandId:brandId(game),date:text(game.date,60)},bookCounts:countBooks(game),state:{epoch:text(s.epoch,100),roundIndex:Number.isInteger(s.roundIndex)?s.roundIndex:-1,goalIndex:Number.isInteger(s.goalIndex)?s.goalIndex:0,phase:text(s.phase,40),paused:s.paused===true,hold,pending:!!s.pending,drawn:[...new Set((s.drawn||[]).filter(n=>Number.isInteger(n)&&n>=1&&n<=75))],lastNumber:official?.number??null,officialBall:official,pattern:pattern?{id:text(pattern.id,80),title:text(pattern.title),cells:(pattern.cells||[]).filter(n=>Number.isInteger(n)&&n>=0&&n<25),freeCenter:pattern.freeCenter!==false,variant:['fixed','rows','doubleRows'].includes(pattern.variant)?pattern.variant:'fixed'}:null},currentCue:cue?{id:text(cue.id,80),type:text(cue.type,40)}:null,releasedResult:released?{id:released.id,type:released.type,roundIndex:released.roundIndex,goalIndex:released.goalIndex,acknowledgedAt:released.acknowledgedAt||null}:null,replayEffects:false};
}
async function bodyOf(request){
 const reader=request.body?.getReader(),chunks=[];let size=0,timer,abort;
 if(!reader)fail(400,'invalid_request','De leesaanvraag ontbreekt.');
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(failure(408,'request_timeout','De leesaanvraag duurde te lang.'));},10000);});
 const cancelled=new Promise((_,reject)=>{abort=()=>{void reader.cancel().catch(()=>{});reject(failure(408,'request_timeout','De leesaanvraag is geannuleerd.'));};request.signal.addEventListener('abort',abort,{once:true});if(request.signal.aborted)abort();});
 try{for(;;){const item=await Promise.race([reader.read(),deadline,cancelled]);if(item.done)break;size+=item.value.length;if(size>6000){void reader.cancel().catch(()=>{});fail(400,'invalid_request','De leesaanvraag is te groot.');}chunks.push(item.value);}}
 finally{clearTimeout(timer);request.signal.removeEventListener('abort',abort);reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{fail(400,'invalid_request','De leesaanvraag is ongeldig.');}
 if(!body||typeof body!=='object'||Array.isArray(body)||!uuid(body.gameId)||!uuid(body.requestId)||!['grant','revoke'].includes(body.action)||!session(body.regieSession)||body.action==='revoke'&&!uuid(body.expectedGrantId))fail(400,'invalid_request','Controleer de show, leesvrijgave en regiesessie.');return body;
}
export async function handleOfficialShowRead(request,env={}){
 try{
  const identity=platformIdentity(request,env);if(!identity.user)fail(401,'sign_in','Meld je aan bij de gekozen showomgeving.');if(!identity.admin)fail(403,'owner_only','Alleen de bevoegde regie kan deze leesstand openen.');
  const url=new URL(request.url),access=url.pathname==='/api/studio-presentation/access',list=url.pathname==='/api/studio-presentation/shows';
  if(!access&&!list&&url.pathname!=='/api/studio-presentation')fail(404,'show_unavailable','Deze leesroute bestaat niet.');
  if(request.method!==(access?'POST':'GET'))return new Response(JSON.stringify({error:{code:'method',message:'Deze leesroute ondersteunt deze methode niet.'},serverTime:Date.now()}),{status:405,headers:{'Content-Type':'application/json','Allow':access?'POST':'GET','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
  const environment=originFor(request,env),release=releaseFor(env);if(!env.DB?.prepare)fail(503,'storage_unavailable','De officiële showstand is tijdelijk niet beschikbaar.');
  if(list){
   const after=url.searchParams.get('after')||'';if(after&&!uuid(after))fail(400,'invalid_request','De showlijst is ongeldig.');
   const rows=(await env.DB.prepare('SELECT id,owner_id,revision,document FROM bingo_games WHERE owner_id = ? AND id > ? ORDER BY id LIMIT 101').bind(identity.user,after).all()).results||[];
   const output=await env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first(),state=output?JSON.parse(output.document):{},p=state.producer,now=Date.now();
   const page=rows.slice(0,100),shows=[];for(const row of page){let game;try{game=JSON.parse(row.document);}catch{fail(503,'storage_unavailable','De showlijst kon niet worden gelezen.');}if(isPrivateVlampieV5Record(game)&&!canAccessVlampieV5Fixture(env,game,identity))continue;game=readGame(row,identity,env);const hint=session({clientId:p?.id,instanceId:p?.instanceId,generation:p?.generation});let regieSession=null;try{currentSession(game,state,hint,now);regieSession=hint;}catch{}shows.push({...showMetadata(game),regieSession});}
   return json({version:1,contract:OFFICIAL_SHOW_READ_CONTRACT,environment,release,serverTime:Date.now(),shows,nextCursor:rows.length>100?page.at(-1).id:null});
  }
  if(!access){
   const gameId=url.searchParams.get('game');if(!uuid(gameId))fail(400,'invalid_game','Kies een geldige show.');
   const token=request.headers.get('x-vlampie-presentation-read')||'';if(!token)fail(401,'read_grant_required','Geef deze leesstand eerst bewust vrij.');
   const parts=token.match(/^PR1\.([a-f0-9-]{36})\.([a-f0-9]{64})$/);if(!parts||!uuid(parts[1]))fail(401,'read_grant_invalid','De leesvrijgave is ongeldig.');
   const {row,game,state}=await joined(env,gameId,identity),grant=state.presentationRead,hash=await digest(token);
   if(!grant||grant.id!==parts[1]||grant.ownerId!==identity.user||grant.gameId!==gameId||grant.environment!==environment||typeof grant.tokenHash!=='string'||!/^[a-f0-9]{64}$/.test(grant.tokenHash)||!timingSafeEqual(Buffer.from(grant.tokenHash,'hex'),Buffer.from(hash,'hex')))fail(401,'read_grant_invalid','De leesvrijgave hoort niet bij deze show en sessie.');
   const now=Date.now();if(grant.revokedAt)fail(410,'read_grant_revoked','Deze leesvrijgave is ingetrokken.');if(!Number.isSafeInteger(grant.expiresAt)||grant.expiresAt<=now)fail(410,'read_grant_expired','Deze leesvrijgave is verlopen.');if(!same(grant.release,release))fail(409,'release_changed','De serverrelease is veranderd. Stem de leesstand opnieuw af.');
   currentSession(game,state,grant.regieSession,now);return json(officialShowReadView(game,row,grant,environment,release,now));
  }
  const body=await bodyOf(request),expectedRelease=releaseValue(body.expectedRelease),binding=JSON.stringify({action:body.action,gameId:body.gameId,regieSession:session(body.regieSession),expectedGrantId:body.expectedGrantId??null,expectedRelease,ttlSeconds:body.ttlSeconds??300,confirm:body.confirm===true});
  if(body.action==='grant'&&(body.confirm!==true||!same(expectedRelease,release)))fail(body.confirm!==true?400:409,body.confirm!==true?'invalid_request':'release_changed','Bevestig de gekozen show, regiesessie en exacte release.');
  const ttl=body.ttlSeconds??300;if(!Number.isInteger(ttl)||ttl<30||ttl>900)fail(400,'invalid_request','Kies een leestermijn van30 tot900seconden.');
  for(let attempt=0;attempt<8;attempt++){
   const {row,game,state}=await joined(env,body.gameId,identity),now=Date.now(),expected=session(body.regieSession);
   if(body.action==='grant')currentSession(game,state,expected,now,'regie_session_required');
   const previous=state.presentationRead;
   const history=state.presentationReadHistory,receipts=history&&same(history.regieSession,expected)&&same(history.release,release)?history.receipts:[],receipt=receipts?.find(entry=>entry.id===body.requestId);
   if(receipt){if(receipt.binding!==binding)fail(409,'request_conflict','Dit verzoek is al met andere invoer gebruikt.');return json({version:1,contract:OFFICIAL_SHOW_READ_CONTRACT,grant:receipt.grant,oneTime:true,replayed:true,...(receipt.revoked?{revoked:true}:{})});}
   if(body.action==='grant'&&receipts.length>=100)fail(409,'request_conflict','Deze regiesessie heeft de grens voor leesvrijgaven bereikt. Controleer de bestaande vrijgave.');
   if(body.action==='revoke'){
    if(!previous||previous.gameId!==game.id||!same(previous.regieSession,expected))fail(401,'read_grant_invalid','Er is geen bijbehorende leesvrijgave.');
    if(previous.id!==body.expectedGrantId)fail(409,'read_grant_changed','De leesvrijgave is inmiddels vervangen. De nieuwe vrijgave is niet ingetrokken.');
    state.presentationRead={...previous,revokedAt:previous.revokedAt||now,requestId:body.requestId,requestBinding:binding};
   }else{
    const id=crypto.randomUUID(),secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join(''),token='PR1.'+id+'.'+secret,fixture=vlampieV5Configuration(env,game.id),expiresAt=Math.min(now+ttl*1000,fixture?.expiresAt??Infinity);
    if(expiresAt<=now)fail(410,'read_grant_expired','Het vrijgegeven leesvenster is afgelopen.');
    state.presentationRead={version:1,id,ownerId:identity.user,gameId:game.id,environment,release,regieSession:expected,expiresAt,tokenHash:await digest(token),requestId:body.requestId,requestBinding:binding};
    state.presentationReadHistory={regieSession:expected,release,receipts:[...receipts,{id:body.requestId,binding,grant:grantMetadata(state.presentationRead)}]};
    const saved=await env.DB.prepare('UPDATE studio_outputs SET revision = ?,document = ? WHERE owner_id = ? AND revision = ? AND EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND owner_id = ? AND revision = ?) RETURNING revision').bind(row.output_revision+1,JSON.stringify(state),identity.user,row.output_revision,game.id,identity.user,row.game_revision).first();
    if(saved)return json({version:1,contract:OFFICIAL_SHOW_READ_CONTRACT,readToken:token,grant:grantMetadata(state.presentationRead)});continue;
   }
   state.presentationReadHistory={regieSession:expected,release,receipts:[...receipts.slice(-99),{id:body.requestId,binding,grant:grantMetadata(state.presentationRead),revoked:true}]};
   const saved=await env.DB.prepare('UPDATE studio_outputs SET revision = ?,document = ? WHERE owner_id = ? AND revision = ? AND EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND owner_id = ? AND revision = ?) RETURNING revision').bind(row.output_revision+1,JSON.stringify(state),identity.user,row.output_revision,game.id,identity.user,row.game_revision).first();
   if(saved)return json({version:1,contract:OFFICIAL_SHOW_READ_CONTRACT,revoked:true,grant:grantMetadata(state.presentationRead)});
  }
  fail(409,'request_conflict','De regie wordt tegelijk bijgewerkt. Controleer de bestaande aanvraag.');
 }catch(error){return json({error:{code:error.status?(error.code==='not_found'?'show_unavailable':error.code):'storage_unavailable',message:error.status?error.message:'De officiële leesstand kon niet worden bevestigd.'},serverTime:Date.now()},error.status||503);}
}
