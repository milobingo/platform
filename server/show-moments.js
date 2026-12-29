import {bookDigitallyEligible} from './book-eligibility.js';
import {BingoError,assertShowNotCancelled,assertDrawAvailable,bookCanParticipate} from './bingo-model.js';
import {assertVlampieV5FixtureAccess,assertVlampieV5ProfileAccess,isPrivateVlampieV5Record} from './vlampie-v5-fixture.js';
import {isProgrammeTestFixture} from './programme-test-fixture.js';
import {decodeV5ChatBody} from './vlampie-v5-chat-body.js';
import {expireLiveCall,isVlampieCall} from './live-call-model.js';
import {lotteryActionError,plannedLottery,plannedPrizeId} from '../momenten/rundown.js';
import {fresh,change,approvedChat,ledText,personId,screenName,rolling} from '../momenten/model.js';
import {applyPreShow,assertPreShowAvailable,preShowDisplay,preShowState} from './preshow.js';

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const key=v=>typeof v==='string'&&/^[\w-]{1,100}$/.test(v)&&!Object.hasOwn(Object.prototype,v);
const round=v=>Number.isInteger(v)&&v>=1&&v<=3;
const fields=(v,allowed)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
function requireValue(ok,message='Controleer de gegevens van dit showmoment.',status=400,code='moment_input'){
 if(!ok)throw new BingoError(message,status,code);
}
const forbidden=()=>{throw new BingoError('Dit showmoment is niet voor dit account beschikbaar.',403,'moment_forbidden');};
const available=(ok,msg)=>requireValue(ok,msg,409,'moment_state');
const isName=v=>typeof v==='string'&&!/[\x00-\x1f\x7f\u202a-\u202e]/u.test(v);
const shapes={
 invite:['round'],arm:['round','nonce'],end:['round','nonce'],timeout:['round','nonce'],
 press:['round','nonce','sequence','clientId'],reveal:['round','nonce'],manual:['round','reason','confirm'],
 hold:['round'],skip:['round','confirm'],resume:['round'],configure:['round','data'],
 display:['value','save'],screen:['screen','title','line'],approve:['id','on'],art:['id','value'],preshow:['command','expectedRevision']
};
function validate(body,admin){
 requireValue(fields(body,['action','requestId','regieId'])&&typeof body.requestId==='string'&&/^[\w-]{8,100}$/.test(body.requestId));
 const a=body.action;
 requireValue(typeof a?.type==='string'&&Object.hasOwn(shapes,a.type)&&fields(a,['type',...shapes[a.type]]));
 if((a.type==='press')===admin)forbidden();
 if(admin)requireValue(key(body.regieId));
 else requireValue(body.regieId===undefined&&uuid(a.clientId)&&uuid(a.sequence));
 if(shapes[a.type].includes('round'))requireValue(round(a.round));
 if(shapes[a.type].includes('nonce'))requireValue(uuid(a.nonce));
 if(a.type==='manual')requireValue(['onbereikbaar','geen-beller','storing'].includes(a.reason)&&a.confirm===true);
 if(a.type==='skip')requireValue(a.confirm===true);
 if(a.type==='configure'){
  requireValue(fields(a.data,['theme','prizeId','enabled'])&&Object.keys(a.data).length>0);
  if('theme' in a.data)requireValue(typeof a.data.theme==='string');
 }
 if(a.type==='approve')requireValue(uuid(a.id)&&typeof a.on==='boolean');
 if(a.type==='art')requireValue(key(a.id)&&typeof a.value==='string'&&(a.value===''||a.value.startsWith('/api/planner/images/')&&uuid(a.value.slice('/api/planner/images/'.length))));
 const screen=d=>requireValue(typeof d.screen==='string'&&['start','pauze','einde'].includes(d.screen)&&isName(d.title)&&isName(d.line));
 if(a.type==='screen')screen(a);
 if(a.type==='display'){
  const d=a.value;
  requireValue(a.save===undefined||typeof a.save==='boolean');
  if(d===null)return a;
  if(d?.type==='screen'){
   requireValue(fields(d,['type','screen','title','line','end'])&&(d.end==null||Number.isSafeInteger(d.end)));
   screen(d);
  }else if(d?.type==='chat'){
   requireValue(fields(d,['type','ids','until'])&&Array.isArray(d.ids)&&d.ids.length<=3&&d.ids.every(uuid)&&Number.isSafeInteger(d.until));
  }else if(d?.type==='prize')requireValue(fields(d,['type','id'])&&key(d.id));
  else requireValue(d?.type==='draw'&&fields(d,['type','round'])&&round(d.round));
 }
 return a;
}
function prize(game,id){
 const item=key(id)&&game.plan.prizes.find(p=>p.id===id);
 available(item,'Kies een bestaande prijs van deze show.');
 return item;
}

async function families(db,ids){
 const rows=new Map();
 for(let i=0;i<ids.length;i+=75){
  const batch=ids.slice(i,i+75);
  const query='SELECT account_id,document FROM bingo_families WHERE account_id IN ('+batch.map(()=>'?').join(',')+')';
  for(const row of (await db.prepare(query).bind(...batch).all()).results)rows.set(row.account_id,JSON.parse(row.document));
 }
 return rows;
}
function linked(game,book,family){return bookDigitallyEligible(game,book,family);}

async function allowFamily(db,game,user){
 const family=(await families(db,[user])).get(user);
 if(!game.books.some(b=>b.accountId===user&&linked(game,b,family)))forbidden();
}
async function drawGame(db,game){
 const rows=await families(db,[...new Set(game.books.map(b=>b.accountId).filter(Boolean))]);
 const books=game.books.filter(b=>linked(game,b,rows.get(b.accountId)));
 available(books.length&&books.every(b=>/^\d{4}$/.test(b.ticket)&&b.ticket!=='0000')&&
  new Set(books.map(b=>b.ticket)).size===books.length,'Controleer de geldige loten voordat je trekt.');
 return {...game,books};
}

// A message must still be present, moderated, unchanged and owned by a participant.
// Never send the member list, family records or the moderation envelope to browsers.
async function messagesFor(db,game,now,ids=null){
 if(ids&&!ids.length)return [];
 const visible=ids?' AND m.id IN ('+ids.map(()=>'?').join(',')+')':'';
 const rows=await db.prepare(`SELECT m.id,m.body,m.profile_id,c.account_id,f.document
  FROM bingo_chat_messages m JOIN bingo_chat_members c ON c.id=m.member_id AND c.game_id=m.game_id
  JOIN bingo_families f ON f.account_id=c.account_id
  WHERE m.game_id=? AND m.deleted_at=0 AND m.role='player' AND c.role='player' AND c.muted_until<=?${visible}
  ORDER BY m.seq DESC LIMIT 100`).bind(game.id,now,...(ids||[])).all();
 const output=[];
 for(const row of rows.results.reverse()){
  const body=decodeV5ChatBody(row.body);
  if(body.moderation!=='approved'||!uuid(row.id))continue;
  const family=JSON.parse(row.document),book=game.books.find(b=>b.accountId===row.account_id&&b.profileId===row.profile_id&&linked(game,b,family));
  if(!book)continue;
  const safe=ledText({role:'player',name:book.name,text:body.text});
  if(safe)output.push({id:row.id,role:'player',...safe,stored:row.body});
 }
 return output;
}
async function readPng(env,game,id){
 const object=uuid(id)&&await env.SETTINGS?.get('show-prizes/'+encodeURIComponent(game.ownerId)+'/'+id);
 requireValue(object&&object.httpMetadata?.contentType==='image/png','PNG niet gevonden.',404,'moment_image');
 const bytes=new Uint8Array(await object.arrayBuffer());
 const view=new DataView(bytes.buffer);
 const png=bytes.length>=57&&bytes.length<=3*1024*1024&&view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a&&
  view.getUint32(8)===13&&view.getUint32(12)===0x49484452&&view.getUint32(16)>0&&view.getUint32(16)<=4096&&
  view.getUint32(20)>0&&view.getUint32(20)<=4096&&view.getUint32(bytes.length-8)===0x49454e44;
 requireValue(png,'Gebruik een PNG tot 3 MB en maximaal 4096 bij 4096 pixels.',400,'moment_image');
 return bytes;
}
function imagePath(game,id){return '/api/bingo/games/'+game.id+'/moments/images/'+id;}
// Resolve the same owner-checked PNG for both the card and the LED screen.
export async function savePrizePng(env,game,plan,id){
 const item=key(id)&&plan.prizes.find(p=>p.id===id);
 requireValue(item?.image?.startsWith('/api/planner/images/'));
 const imageId=item.image.split('/').at(-1);
 await readPng(env,game,imageId);
 const m=game.showMoments;
 m.art[id]=imagePath(game,imageId);
 if(m.display?.type==='prize'&&m.display.id===id)m.display.image=m.art[id];
}
function visibleImage(m){
 const d=m.display;
 return d?.type==='draw'?m.art[d.prizeId]:d?.type==='prize'?d.image:null;
}

async function journal(db,game){
 const row=await db.prepare('SELECT game_id,document FROM studio_calls WHERE owner_id = ?').bind(game.ownerId).first();
 const live=row?.game_id===game.id&&JSON.parse(row.document);
 return live?.gameId===game.id&&live.brandId==='vlampie'&&live.transport==='livekit'?live:null;
}
async function speaker(db,game,now){
 const c=await journal(db,game);
 if(!c||!uuid(c.id)||!uuid(c.hostId)||!uuid(c.outputId)||!uuid(c.playerClientId)||c.phase!=='live'||c.mediaRevokedAt||c.resourcesClosed||c.switchingLive||
    c.media?.player?.connected!==true||c.media?.output?.connected!==true||
    !c.heardCheckpointAt||!(c.liveUntil>now)||!c.checks?.soundChecked||!c.checks?.explanationGiven||
    !c.drawHeld||c.holdConfirmed===false||game.state.drawHold?.callId!==c.id||!game.production?.calls?.enabled||
    !c.seen||expireLiveCall(c,now))return null;
 const entry=game.participation?.find(e=>e.id===c.entryId&&e.accountId===c.accountId&&e.profileId===c.profileId&&e.callId===c.id);
 if(!entry||entry.blocked||entry.revokedAt||entry.callPermission===false||!entry.callConsentAt||entry.callConsentEnabled===false||entry.child&&!entry.parentConsent||
   !entry.micChecked||!entry.headphones||!entry.connectionChecked||!['accepted','checked','released','available'].includes(entry.callStatus))return null;
 if(isPrivateVlampieV5Record(game)?!isVlampieCall(c)||!c.liveAgreement?.agreedAt||c.liveAgreement.profileId!==entry.profileId||
    !entry.callConsentEnabled||!entry.parentConsent:!!c.callProfile)return null;
 const family=(await families(db,[c.accountId])).get(c.accountId);
 return game.books.some(b=>b.accountId===c.accountId&&b.profileId===c.profileId&&linked(game,b,family))?c:null;
}
function activeRound(game,roundNumber){
 const s=game.state,block=game.plan.blocks.filter(b=>b.type==='round')[roundNumber-1];
 available(game.status==='running'&&block&&s.roundIndex===roundNumber-1&&
   (s.paused||s.phase==='interlude'||s.goalWon&&s.goalIndex===block.goals.length-1)&&
   !s.pending&&s.window?.status!=='open'&&!s.callId&&!s.resultId&&s.phase!=='result'&&!game.results.some(r=>!r.acknowledged),
   'Pauzeer de juiste ronde en rond openstaande spelacties af.');
}
function attach(m,game,c,a,now){
 const cue=m.cues[a.round-1],id=personId(c);
 available(!m.call&&cue.enabled&&!rolling(m,now)&&!m.results[a.round]&&(!m.pending||m.pending===a.round),'De loting is niet beschikbaar.');
 available(!m.history.some(h=>h.id===id||h.liveCallId===c.id)&&m.history.length<100,'Kies een nieuwe beller voor deze loting.');
 // Never create a room, ring a phone or accept an invitation on a player's behalf.
 const book=game.books.find(b=>personId(b)===id&&bookCanParticipate(game,b));
 const link={id,name:screenName(book.name),round:a.round,nonce:crypto.randomUUID(),liveCallId:c.id};
 m.history.push({...link,at:now});
 m.call={...link,status:'talk',until:c.liveUntil};
 m.display={type:'call',round:a.round};
}

function apply(m,action,now){
 try{change(m,action,now);}
 catch(error){throw new BingoError(error.message,409,'moment_state');}
}
async function mutateMoment(db,game,a,actor,now){
 const m=game.showMoments??=fresh();
 if(a.type==='preshow')return applyPreShow(game,a,actor.requestId,now);
 const cue=m.cues[a.round-1];
 const blocked=lotteryActionError(game,m,a);
 available(!blocked,blocked);
 if(['invite','manual','reveal','hold','arm','press'].includes(a.type))activeRound(game,a.round);
 if(['invite','arm','press'].includes(a.type)){
  const c=await speaker(db,game,now);
  available(c&&c.hostId===(actor.admin?actor.regieId:game.state.control?.id),'Koppel eerst het actieve, opgenomen LiveKit-gesprek van deze show.');
  if(a.type==='invite'){
   const eligible=await drawGame(db,game);
   if(plannedLottery(game,a.round)){
    available(!game.callHistory?.some(h=>h.invitedAt&&h.callId!==c.id&&personId(h)===personId(c)),'Kies een nieuwe beller voor deze loting.');
   }
   attach(m,eligible,c,a,now);
   return;
  }
  const link=m.call;
  available(link&&link.liveCallId===c.id&&link.id===personId(c)&&link.nonce===a.nonce&&link.round===a.round,'Deze oproep is vervangen.');
  if(a.type==='press'){
   available(game.state.control?.until>now,'De regieverbinding moet eerst worden hersteld.');
   if(c.accountId!==actor.user||c.playerClientId!==a.clientId)forbidden();
   apply(m,{...a,id:link.id,device:c.playerClientId},now);
   // A button press never ends a call or starts a draw automatically.
   link.status='waiting';
   return;
  }
  apply(m,{...a,game},now);
  return;
 }
 if(a.type==='manual'||a.type==='reveal'){
  assertDrawAvailable(game);
  const c=await journal(db,game);
  if(c)available(c.phase==='completed'&&c.resourcesClosed===true&&!c.drawHeld,'Sluit eerst het actieve belmoment af.');
  if(a.type==='reveal'){
   const call=m.call;
   available(call?.status==='waiting'&&game.state.lastCallRelease?.callId===call.liveCallId&&
    (!c||c.id===call.liveCallId&&c.returnState?.hostConfirmedAt),'Bevestig de terugkeer en hervat eerst de trekking vanuit de belregie.');
  }
  const prizeId=plannedPrizeId(game,cue);
  const item=prizeId?prize(game,prizeId):game.plan.prizes[(a.round-1)%game.plan.prizes.length];
  available(item,'Kies een bestaande prijs voor deze loting.');
  apply(m,{...a,game:await drawGame(db,game),prize:item},now);
  return;
 }
 if(a.type==='configure'&&'prizeId' in a.data)prize(game,a.data.prizeId);
 if(a.type==='art'){
  prize(game,a.id);
  if(a.value)m.art[a.id]=imagePath(game,a.value.split('/').at(-1));
  else delete m.art[a.id];
  if(m.display?.type==='prize'&&m.display.id===a.id)m.display.image=m.art[a.id]||'';
  return;
 }
 if(a.type==='approve'&&a.on){
  const messages=await messagesFor(db,game,now),message=messages.find(x=>x.id===a.id);
  available(message,'Dit bericht kan niet op de LED-wand.');
  const current=approvedChat(m,messages,{type:'chat',ids:m.approved},now);
  for(const id of m.approved)if(!current.some(msg=>msg.id===id))apply(m,{type:'approve',id,on:false},now);
  apply(m,{...a,message},now);
  return;
 }
 if(a.type==='display'){
  const d=a.value;
  if(d?.type==='chat'){
   const messages=await messagesFor(db,game,now);
   available(approvedChat(m,messages,d,now).length===d.ids.length,'Controleer je berichtselectie opnieuw.');
  }
  if(d?.type==='prize'){
   const {id,title,description}=prize(game,d.id);
   apply(m,{...a,value:{type:'prize',id,title,description}},now);
   return;
  }
 }
 apply(m,a,now);
}

async function projection(db,game,actor,clientId,now){
 const m=game.showMoments??fresh(),d=preShowDisplay(game,now);
 const ids=actor.admin?null:d?.type==='chat'&&d.until>now?d.ids:[];
 const messages=(await messagesFor(db,game,now,ids)).map(({stored,...msg})=>msg);
 const approved=approvedChat(m,messages,{type:'chat',ids:m.approved},now);
 const visible=approvedChat(m,messages,d,now);
 const shown=d?.type==='chat'?(visible.length?{...d,ids:visible.map(x=>x.id)}:null):d;
 const chosen=actor.admin?approved:visible;
 const chat={messages:actor.admin?messages:visible.map(msg=>({...msg,role:'player'})),approved:chosen.map(msg=>msg.id),
  reviewed:Object.fromEntries(chosen.map(({id,...text})=>[id,text]))};
 if(actor.admin)return {...m,display:shown,preShow:preShowState(game,now),...chat};
 const view={...chat,display:shown,preShow:preShowState(game,now),art:{},call:null};
 if(d?.type==='draw'){
  const {type,round,theme,ticket,winner,prize,prizeId,startedAt}=d;
  view.display={type,round,theme,ticket,winner,prize,prizeId,startedAt};
  if(m.art[prizeId])view.art[prizeId]=m.art[prizeId];
 }
 if(d?.type==='call'){
  // Only the accepted, still connected device receives a button capability.
  // Never send another family the speaker's account, profile or call history.
  view.display=null;
  const call=m.call,c=call&&await speaker(db,game,now);
  if(c&&!lotteryActionError(game,m,{type:'press',round:call.round})&&game.status==='running'&&game.state.control?.id===c.hostId&&game.state.control.until>now&&c.accountId===actor.user&&c.playerClientId===clientId&&c.id===call.liveCallId&&call.id===personId(c)&&now<call.until){
   const {name,nonce,status,round,until,liveCallId,sequence}=call;
   view.call={name,nonce,status,round,until,liveCallId,...(status==='armed'?{sequence}:{})};
   view.cues=m.cues.map(({theme})=>({theme}));
   view.display={type:'call',round};
  }
 }
 return view;
}

export async function showMoments({request,env,row,store,user,admin,id,action,body,scopedId,control,json,digest}){
 const db=store.db,url=new URL(request.url),clientId=url.searchParams.get('clientId');
 const actor={user,admin,regieId:body.regieId,requestId:body.requestId};
 const authorize=async game=>{
  requireValue(game.id===id&&game.ownerId===row.owner_id&&game.brandId==='vlampie'&&!isProgrammeTestFixture(game),'Show niet gevonden.',404,'not_found');
  if(admin&&game.ownerId!==user)forbidden();
  assertVlampieV5FixtureAccess(env,game,actor);
  if(isPrivateVlampieV5Record(game))assertVlampieV5ProfileAccess(env,game,actor);
  assertShowNotCancelled(game);
  available(!game.cancelledAt,'Deze show is geannuleerd.');
  if(!admin)await allowFamily(db,game,user);
 };
 let game=row.data;
 await authorize(game);
 if(action!=='moments'){
  const imageId=action.slice('moments/images/'.length);
  requireValue(request.method==='GET'&&uuid(imageId),'Afbeelding niet gevonden.',404,'moment_image');
  const path=imagePath(game,imageId),m=game.showMoments;
  requireValue(m&&(admin?Object.values(m.art).includes(path):visibleImage(m)===path),'Afbeelding niet gevonden.',404,'moment_image');
  return new Response(await readPng(env,game,imageId),{headers:{'Cache-Control':'private, no-store','Content-Type':'image/png','X-Content-Type-Options':'nosniff'}});
 }
 requireValue(['GET','POST'].includes(request.method),'Onbekende aanvraag.',405,'method');
 if(request.method==='POST'){
  requireValue(/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''),'Verstuur de gegevens als JSON.',415,'content_type');
  const a=validate(body,admin);
  const options={authorize:async current=>{await authorize(current);if(a.type==='preshow')assertPreShowAvailable(current);},requestId:scopedId,binding:await digest(JSON.stringify([body.regieId,a])),serializeLocal:true};
  if(a.type==='art'&&a.value)await readPng(env,game,a.value.split('/').at(-1));
  if(a.type==='approve'&&a.on){
   const msg=(await messagesFor(db,game,Date.now())).find(m=>m.id===a.id);
   available(msg,'Dit bericht kan niet op de LED-wand.');
   options.chatGuard={gameId:id,id:a.id,body:msg.stored};
  }
  if(['invite','arm','press','manual','reveal','approve','display'].includes(a.type)){
   // Use BingoStore's serializable guard for cross-record checks. Never claim
   // control of studio output or change its lease as part of this operation.
   options.outputGuard=async current=>{
    if(['invite','arm','press'].includes(a.type)){
     const c=await speaker(db,current,Date.now());
     available(c&&(!current.showMoments?.call||current.showMoments.call.liveCallId===c.id),'De live spreker is intussen niet meer beschikbaar.');
     if(!admin&&(c.accountId!==user||c.playerClientId!==a.clientId))forbidden();
    }
    return null;
   };
  }
  const result=await store.mutate(id,options,async(g,_family,now)=>{
   if(admin)control(g,now);
   available(['draft','running'].includes(g.status),'Deze show is afgelopen.');
   await mutateMoment(db,g,a,actor,now);
  });
  game=result.game;
 }
 const now=Date.now();
 return json({moment:await projection(db,game,actor,admin?null:body.action?.clientId??clientId,now),serverTime:now});
}

// OBS receives a projection of the saved programme, never a browser-supplied
// snapshot, family view, or controller state. Resolve the visible PNG separately.
function obsDisplay({game,access},now){
 const {producer,snapshot,cancelledAt}=access.state;
 if(game.id!==access.gameId||game.ownerId!==access.ownerId||game.brandId!=='vlampie'||game.cancelledAt||game.cancellation||
   isProgrammeTestFixture(game)||cancelledAt||snapshot?.cancelledAt||snapshot?.gameId!==game.id||
   snapshot.production&&snapshot.production!=='vlampie'||producer?.gameId!==game.id||!(producer.until>now))return null;
 const d=preShowDisplay(game,now);
 if(game.status==='running'||d?.type==='screen'&&(game.status==='draft'&&d.screen==='start'||game.status==='finished'&&d.screen==='einde'))return d;
 return null;
}
function obsImageId(game){
 const path=visibleImage(game.showMoments),id=typeof path==='string'&&path.split('/').at(-1);
 return uuid(id)&&path===imagePath(game,id)?id:null;
}
export function assertObsMomentImage(selection,id){
 const d=obsDisplay(selection,Date.now());
 requireValue(['draw','prize'].includes(d?.type)&&uuid(id)&&obsImageId(selection.game)===id,'Afbeelding niet gevonden.',404,'moment_image');
}
export async function obsMomentImage(env,selection,id){
 assertObsMomentImage(selection,id);
 return readPng(env,selection.game,id);
}
export async function obsShowMoment(env,selection){
 const now=Date.now(),d=obsDisplay(selection,now),{game}=selection;
 if(!d)return null;
 const view={art:{},messages:[],approved:[],reviewed:{}};
 if(d.type==='screen'){
  const {type,screen,title,line,end,preShow}=d;
  view.display={type,screen,title,line,end,...(preShow?{preShow}:{})};
 }else if(d.type==='chat'){
  if(!(d.until>now))return null;
  const messages=await messagesFor(env.DB,game,now,d.ids);
  for(const {name,text} of approvedChat(game.showMoments,messages,d,now)){
   const id='led-'+view.approved.length;
   view.approved.push(id);
   view.reviewed[id]={name,text};
   view.messages.push({id,role:'player',name,text});
  }
  if(!view.messages.length)return null;
  view.display={type:'chat',ids:view.approved,until:d.until};
 }else if(d.type==='draw'||d.type==='prize'){
  const id=obsImageId(game),image=id?'/api/obs/output?momentImage='+id:'';
  if(d.type==='prize')view.display={type:'prize',title:d.title,description:(d.description||'').slice(0,80),image};
  else{
   const {type,theme,ticket,winner,prize,startedAt}=d;
   view.display={type,theme,ticket,winner,prize,startedAt,prizeId:'prijs'};
   if(image)view.art.prijs=image;
  }
 }else return null;
 return view;
}
