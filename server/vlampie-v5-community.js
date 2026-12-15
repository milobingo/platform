import {platformIdentity,digest} from './player-identity.js';
import {BingoStore} from './bingo-store.js';
import {ChatStore} from './chat-store.js';
import {handleChat} from './chat.js';
import {assertVlampieV5ProfileAccess} from './vlampie-v5-fixture.js';
import {vlampieV5Configuration} from './vlampie-v5-policy.js';
import {activeV5Announcement} from './vlampie-v5-community-model.js';
import {readV5ControlBody,remoteProducer} from './vlampie-v5-remote-model.js';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const problem=(message,code='community_invalid',status=409)=>Object.assign(Error(message),{status,code});
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export async function handleVlampieV5Community(request,env={}){
 try{
  const identity=platformIdentity(request,env),url=new URL(request.url),write=request.method==='POST',config=vlampieV5Configuration(env,url.searchParams.get('game')),origin=request.headers.get('origin'),gameId=url.searchParams.get('game');
  if(!identity.user||!identity.admin)throw problem('Meld je als bevoegde regie aan.','owner_only',403);
  if(!config||url.origin!==config.environment||gameId!==config.gameId||identity.user!==config.ownerId)throw problem('Deze werkruimte bestaat niet.','not_found',404);
  if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin||write&&(origin!==url.origin||request.headers.get('x-vlampie-v5')!=='1'))throw problem('Open meldingen vanuit de showstudio.','origin',403);
  if(!['GET','POST'].includes(request.method))throw problem('Deze handeling is niet beschikbaar.','method',405);
  const store=new BingoStore(env.DB),read=async()=>{const row=await store.game(gameId);if(!row)throw problem('Deze werkruimte bestaat niet.','not_found',404);assertVlampieV5ProfileAccess(env,row.data,identity);return row;},row=await read(),chat=new ChatStore(env.DB,{moderated:true,guard:async()=>{await read();}});
  const view=async game=>{const context=await chat.read(gameId,identity.user);game=(await read()).data;const messages=(context?.messages||[]).slice(-40);return {version:1,gameId,revision:game.revision,chatCursor:context?.cursor||0,queue:messages.filter(entry=>!entry.deleted&&entry.moderationState==='pending').map(entry=>({id:entry.id,name:entry.name,text:entry.text,moderation:'pending',at:entry.at})),approved:messages.filter(entry=>!entry.deleted&&entry.moderationState==='approved').map(entry=>({id:entry.id,name:entry.name,text:entry.text,at:entry.at})),messages:messages.map(entry=>({id:entry.id,name:entry.name,text:entry.text,at:entry.at,status:entry.deleted?'rejected':entry.moderationState})),announcements:(game.v5Operations?.announcements||[]).slice(-20).map(entry=>({id:entry.id,messageId:entry.messageId,name:entry.name,text:entry.text,target:entry.target,at:entry.at,expiresAt:entry.expiresAt,status:entry.status})),announcement:activeV5Announcement(game,'program'),playerAnnouncement:activeV5Announcement(game,'players')};};
  if(!write)return json(await view(row.data));
  const body=await readV5ControlBody(request);if(!uuid(body.requestId))throw problem('Bevestig de handeling opnieuw.','request_id',400);
  if(['approve','reject'].includes(body.action)){
   if(!uuid(body.messageId))throw problem('Kies een bestaand bericht.','message_id',400);
   const headers=new Headers(request.headers);headers.set('x-vlampie-bingo','1');
   return handleChat(new Request(url.origin+'/api/bingo/games/'+gameId+'/chat/messages/'+body.messageId+'/'+body.action,{method:'POST',headers,body:JSON.stringify({requestId:body.requestId}),signal:request.signal}),env);
  }
  if(!['announce','dismiss'].includes(body.action))throw problem('Deze meldingshandeling bestaat niet.','action',400);
  if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision!==row.revision&&!row.data.ops?.includes('v5-community:'+body.requestId))throw problem('De show is gewijzigd. Vernieuw vóór je publiceert.','community_stale');
  let source=null;
  if(body.action==='announce'){
   if(!uuid(body.messageId)||!['program','players','both'].includes(body.target)||body.durationSeconds!==undefined&&(!Number.isSafeInteger(body.durationSeconds)||body.durationSeconds<5||body.durationSeconds>120))throw problem('Kies een goedgekeurd bericht, bestemming en 5–120 seconden.','announcement_fields',400);
   source=await chat.message(gameId,body.messageId);if(!source||source.message.deleted||source.message.moderationState!=='approved'||!source.message.text.trim())throw problem('Alleen een goedgekeurd, niet-verwijderd bericht kan worden getoond.','announcement_unapproved');
   if([...source.message.text].length>500)throw problem('Een mededeling mag maximaal 500 tekens bevatten. Kies een korter goedgekeurd bericht.','announcement_fields',400);
  }else if(!uuid(body.announcementId))throw problem('Kies een bestaande mededeling.','announcement_id',400);
  const outputGuard=async game=>{
   const output=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first();
   remoteProducer(game,output?JSON.parse(output.document):null,body);return {ownerId:identity.user,revision:output.revision};
  };
  const programme=body.action==='announce'?body.target!=='players':row.data.v5Operations?.announcements?.find(entry=>entry.id===body.announcementId)?.target!=='players';
  const result=await store.mutate(gameId,{requestId:'v5-community:'+body.requestId,binding:await digest(JSON.stringify([body.action,body.messageId,body.target,body.durationSeconds??15,body.announcementId])),authorize:game=>{assertVlampieV5ProfileAccess(env,game,identity);if(game.revision!==body.expectedRevision&&!game.ops?.includes('v5-community:'+body.requestId))throw problem('De show is gewijzigd. Vernieuw de meldingen.','community_stale');},...(source?{chatGuard:{gameId,id:source.message.id,body:source.storedBody}}:{}),...(programme?{outputGuard}:{})},(game,_family,now)=>{
   game.v5Operations??={version:1};game.v5Operations.announcements??=[];
   if(body.action==='dismiss'){const entry=game.v5Operations.announcements.find(item=>item.id===body.announcementId);if(!entry)throw problem('Deze mededeling bestaat niet.','announcement_missing',404);if(entry.status==='active'){entry.status='stopped';entry.stoppedAt=now;}return {announcementId:entry.id};}
   for(const entry of game.v5Operations.announcements)if(entry.status==='active'&&(body.target==='both'||entry.target==='both'||entry.target===body.target)){entry.status='stopped';entry.stoppedAt=now;entry.reason='replaced';}
   const entry={id:body.requestId,gameId,messageId:source.message.id,moderation:'approved',name:String(source.message.name).slice(0,40),text:source.message.text,target:body.target,at:now,expiresAt:now+(body.durationSeconds??15)*1000,status:'active'};game.v5Operations.announcements=[...game.v5Operations.announcements,entry].slice(-20);return {announcementId:entry.id};
  });return json({...await view(result.game),result:result.result,replayed:!!result.replayed});
 }catch(error){return json({error:{code:error.code||'community_unavailable',message:error.status?error.message:'De meldingen konden niet worden bevestigd. Vernieuw en probeer opnieuw.'}},error.status||503);}
}
