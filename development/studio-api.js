import {store as localStorage} from './storage.js';
// The private Site runs without a studio server. Everything here stays on this device.
import {V5_MEDIA_BANK} from '../server/vlampie-v5-bank-catalog.js';
import {VLAMPIE_V22_GAMES} from '../server/vlampie-v5-minigames.js';
import {V5_REHEARSAL_ITEMS,updateV5Operations} from '../server/vlampie-v5-operations-model.js';
let owner;
export function linkStudio(engine){owner=engine}
const uuid=()=>crypto.randomUUID();
const memory=new Map(),sessionAssets=new Map();
const get=(key,init)=>{try{return JSON.parse(localStorage.getItem('mf-studio-sim:'+key))??memory.get(key)??init}catch{return memory.get(key)??init}};
const put=(key,value)=>{memory.set(key,value);try{localStorage.setItem('mf-studio-sim:'+key,JSON.stringify(value))}catch{}};
const choices=map=>Object.entries(map).map(([id,label])=>({id,label}));
const vlampieCameras=[
 ['wide','Studio totaal','wide'],['desk','Showdesk','stage'],['portrait','Vlampie','host'],
 ['machine','Bingomolen','balls'],['led','Showklok','clock'],['audience','Publiek','crowd']
].map(([id,label,image])=>({id,label,image}));
const classicCameras=choices({wide:'Studio totaal',host:'Vlampie',portrait:'Close-up',board:'Nummerbord',duo:'Duo',guest:'Gast',crane:'Kraan',magic:'Magie',orbit:'Rondom',dolly:'Dolly',establish:'Opening'});
const lights={warm:'Warm wit',ocean:'IJsblauw',party:'Feest',gold:'Finale'};
const rigActions={wave:'Zwaaien',point:'Wijzen',clap:'Applaus',cheer:'Juichen',bow:'Buigen',idle:'Rust'};
const expressions={smile:'Lachen',surprise:'Verrast',proud:'Trots',curious:'Nieuwsgierig'};
const scenes={opening:'Opening',present:'Presentatie',draw:'Trekking',finale:'Finale'};
const capabilities=['camera.prepare','camera.take','camera.reset','camera.framing','camera.move','camera.move.prepare','camera.move.take','camera.move.pause','camera.move.resume','camera.move.cancel','light.preset','light.mode','light.intensity','light.pulse','decor.visibility','guest.door','actor.look','actor.action','actor.expression','actor.stop','actor.caption','effect.play','scene.cue'];
const readRig=(id,v5)=>get('rig:'+Number(v5)+id,{preview:{camera:v5?'portrait':'host'},programme:{source:'3d',camera:'wide',outputStatus:'simulatie'},enabled:true,connected:true,compositor:{connected:true},log:[],commands:[],lighting:'warm',level:.8,decor:{}});
const camName=(camera,v5)=>(v5?vlampieCameras:classicCameras).find(c=>c.id===camera)?.label||camera;
function feed(rig,slot,v5){
 const image=slot.camera||'wide',match=(v5?vlampieCameras:classicCameras).find(c=>c.id===image);
 const classicImages={host:'host',portrait:'host',board:'balls',duo:'stage',guest:'crowd',magic:'clock'};
 const source='/assets/vlampie-v5/bank/img/'+(match?.image||classicImages[match?.id]||'wide')+'.webp';
 const filter={warm:'none',ocean:'hue-rotate(25deg) saturate(.82)',party:'saturate(1.7) hue-rotate(-22deg)',gold:'sepia(.52) saturate(1.35)'}[rig.lighting];
 const frame=slot.framing,zoom=frame?Math.max(1,50/frame.fov+frame.offset.z/450):1;
 return {kind:'still',url:source,style:{filter:'brightness('+(.2+rig.level)+') '+(filter==='none'?'':filter),transform:'scale('+zoom+')',transformOrigin:frame?(50+frame.offset.x/4)+'% '+(50-frame.offset.y/4)+'%':'center',transition:'filter .3s,transform .3s'},caption:rig.caption||'',note:rig.lastAt>Date.now()-5000?rig.lastAction:''};
}
function project(rig,id,v5,game){
 const now=Date.now(),move=rig.cameraMove;
 if(move?.status==='running'){
  move.positionMs=Math.min(move.durationMs,now-move.started);
  if(move.positionMs===move.durationMs)move.status='finished';
  const sequence={'grand-intro':['audience','wide','desk','portrait'],'grand-opening':['wide','audience','portrait','desk'],'grand-finale':['machine','portrait','audience','wide']};
  rig.programme.camera=(sequence[move.move]||sequence['grand-opening'])[Math.min(3,Math.floor(move.positionMs/3000))];
 }
 const producer={id:owner?.clientId||'demo',instanceId:owner?.bridge?.id||'demo',generation:1,until:now+3600000};
 return {...rig,gameId:id,simulated:true,available:true,producer,serverTime:now,
  engine:{build:v5?'V22 · lokale simulatie':'Grand Studio · lokale simulatie',lastSeen:now,connected:rig.enabled&&rig.connected,appliedVersion:game?.revision||0,capabilities:{
   cameras:v5?vlampieCameras:classicCameras,programme:feed(rig,rig.programme,v5),preview:feed(rig,rig.preview,v5),
   moves:v5?['grand-opening','grand-intro','grand-finale']:choices({crane:'Kraan',orbit:'Rondom',dolly:'Dolly'}),
   lights:choices(lights),functions:capabilities,decor:choices({'guest-door':'Gastendeur',stars:'Sterren'}),actors:choices({vlampie:'Vlampie'}),
   actions:choices(rigActions),expressions:choices(expressions),scenes:choices(scenes),effects:choices({confetti:'Confetti',stars:'Sterrenregen'}),minigames:[],
  }}
 };
}
function applyRig(r,body,v5,game){
 const {action,type,payload:p={}}=body,now=Date.now(),move=r.cameraMove;
 let message='Lokale simulatie',pair;
 const cut=(camera,source='3d',framing=null)=>{
  r.programme={...r.programme,camera,source,framing,confirmedAt:now,transition:{status:'confirmed',nativeStatus:'Gesimuleerd'}};
  r.cameraMove=null;
  message='Programma · '+(source==='2d'?'2D':camName(camera,v5));
 };
 if(action==='configure'){r.enabled=!!body.enabled;message=r.enabled?'Studio ingeschakeld':'Studio uitgeschakeld';if(!r.enabled)cut('wide','2d')}
 if(action==='pair'||action==='revoke'){
  const connected=action==='pair';
  if(body.role==='engine')r.connected=connected;else r.compositor.connected=connected;
  if(connected)pair={token:'DEMO-'+uuid().slice(0,8),expiresAt:now+900000};else cut('wide','2d');
  message=(body.role==='engine'?'Studio':'OBS')+(connected?' gekoppeld':' ontkoppeld')+' · simulatie';
 }
 if(action==='source-take')cut(body.camera||r.preview.camera,body.source,r.preview.framing);
 if(action==='prepare-result'||action==='recover-native-result'||action==='fallback-result'){
  r.resultPresentation={id:uuid(),mode:'announcement',resultId:body.resultId,gameCode:'2D',nativeStatus:'gesimuleerd',entrantCount:game?.state?.result?.entrants?.length||1,fallbackReason:'Demo met lokale 2D-bekendmaking.'};message='Uitslag voorbereid';
 }
 if(type==='camera.prepare'||type==='camera.reset'||type==='camera.move'){
  r.preview={camera:p.camera||p.move||'wide',framing:p.framing||null};message='Preview · '+camName(r.preview.camera,v5)
 }
 if(type==='camera.take')cut(p.camera||r.preview.camera,'3d',p.framing||r.preview.framing);
 if(type==='camera.move.prepare'){r.preview={camera:'wide',move:{id:p.moveId,move:p.move}};message='Beweging voorbereid'}
 if(type==='camera.move.take'&&r.preview.move){
  cut('wide');r.cameraMove={...r.preview.move,started:now,durationMs:12000,positionMs:0,status:'running'};r.preview={camera:'wide'};message='Camerabeweging gestart'
 }
 if(move&&type==='camera.move.pause'){move.positionMs=now-move.started;move.status='paused';message='Camerabeweging gepauzeerd'}
 if(move&&type==='camera.move.resume'){move.started=now-move.positionMs;move.status='running';message='Camerabeweging hervat'}
 if(move&&type==='camera.move.cancel'){move.status='cancelled';message='Camerabeweging gestopt'}
 if(type==='light.preset'){r.lighting=p.preset;message='Licht · '+lights[p.preset]}
 if(type==='light.intensity'){r.level=p.value;message='Licht · '+Math.round(p.value*100)+'%'}
 if(type==='light.mode'){if(p.mode==='auto'){r.lighting='warm';r.level=.8}message='Licht · '+p.mode}
 if(type==='light.pulse')message='Lichtpuls';
 if(type==='actor.caption'){r.caption=p.text;message=p.text?'Caption ingesteld':'Caption verwijderd'}
 if(type==='actor.stop'){r.caption='';message='Acteur in rust'}
 if(type==='actor.action'){message=(p.actor||'')+' · '+rigActions[p.action];if(owner?.demo&&p.action!=='idle')try{owner.setMotion(p.action)}catch{}}
 if(type==='actor.look')message='Blik · '+p.target;
 if(type==='actor.expression')message=expressions[p.expression];
 if(type==='decor.visibility'){r.decor[p.target]=p.visible;message=(p.target==='stars'?'Sterren':'Gastendeur')+(p.visible?' zichtbaar':' verborgen')}
 if(type==='guest.door')message=p.state==='open'?'Gastendeur geopend':'Gastendeur gesloten';
 if(type==='effect.play')message=p.effect==='stars'?'Sterrenregen':'Confetti';
 if(type==='scene.cue'){cut(({opening:'wide',present:'portrait',draw:v5?'machine':'board',finale:v5?'audience':'duo'})[p.cue]);message='Scène · '+scenes[p.cue]}
 const entry={id:uuid(),at:now,category:type?.split('.')[0]||'connection',type:type||action,message,status:'applied'};
 r.lastAction=message;r.lastAt=now;r.log=[...r.log,entry].slice(-50);r.commands=r.log.slice(-12);return pair
}
function operation(id,g,b){
 const key='operations:'+id,document=get(key,{}),sourceKey=JSON.stringify((g?.plan?.blocks||[]).map(block=>block.id));
 const game={title:g?.title,status:g?.status,state:g?.state||{},v5Operations:document};
 if(b.action){updateV5Operations(game,b,{sourceKey,actor:'Demoregie',release:'c19cc1e'});put(key,game.v5Operations)}
 const {revision=0,reviews={},archive,events,shots=[]}=game.v5Operations;
 const items=V5_REHEARSAL_ITEMS.map(item=>({...item,review:reviews[item.id]?{...reviews[item.id],stale:reviews[item.id].sourceKey!==sourceKey}:null}));
 return {gameId:id,revision,items,archive,events,shots,sourceKey,reviewed:items.filter(i=>i.review?.reviewedAt&&!i.review.stale).length}
}
function community(id,b){
 const key='community:'+id,data=get(key,{gameId:id,revision:0,chatCursor:0,queue:[{name:'Noor',id:'noor',text:'Ik heb er nog twee nodig!'},{name:'Sem',id:'sem',text:'Groetjes aan Vlampie!'}],approved:[{name:'Isa',id:'isa',text:'We spelen met de hele familie mee.'}],announcements:[]});
 if(!b.action)return data;
 const message=data.queue.find(m=>m.id===b.messageId);
 if(b.action==='approve'&&message)data.approved.push(message);
 if(message)data.queue=data.queue.filter(m=>m.id!==b.messageId);
 if(b.action==='announce')data.announcements.push({...data.approved.find(m=>m.id===b.messageId),id:uuid(),status:'active',target:b.target,at:Date.now(),expiresAt:Date.now()+b.durationSeconds*1000});
 if(b.action==='dismiss')data.announcements=data.announcements.filter(a=>a.id!==b.announcementId);
 data.revision++;data.chatCursor++;put(key,data);return data
}
function screenState(game){
 const state=game?.state||{},now=Date.now();
 return {title:game?.title,revision:game?.revision||0,at:now,
  plan:{blocks:(game?.plan?.blocks||[]).map(({id,type,title,text})=>({id,type,title,text}))},
  state:{paused:!!state.paused,hold:state.paused?'pause':state.drawHold,pending:!!state.pending,drawn:state.drawn||[],lastNumber:state.lastCommit?.number??state.lastNumber,blockIndex:Math.max(0,state.blockIndex??0)},window:state.window||{},
  participants:(game?.books||[]).filter(book=>book.name).map((book,index)=>({id:book.id||index,name:book.name,ticket:book.ticket||book.number||book.code||index+1,blocked:!!book.blocked,cooldownUntil:book.cooldownUntil}))}
}
function remote(id,b,snapshot){
 const key='remote:'+id,r=get(key,{commands:[],grant:null}),now=Date.now(),a=b.action;
 const info=community(id,{}),chat=info.queue.map(m=>({...m,status:'te beoordelen'}));
 const active=()=>r.grant&&r.grant.expiresAt>now&&!r.grant.revokedAt;
 let token,command;
 if(a==='grant'){r.secret=token=uuid().slice(0,8).toUpperCase();r.grant={expiresAt:now+15*60*1000};r.commands=[]}
 if(a==='revoke'&&r.grant)r.grant.revokedAt=now;
 if(['redeem','return','heartbeat','command'].includes(a)){
  if(!active()||!r.secret||r.secret!==b.token?.trim()||r.grant.deviceId&&r.grant.deviceId!==b.deviceId)throw Error('Controleer de democode en houd de regietafel open in dezelfde browser.');
  if(a==='redeem')r.grant.deviceId=b.deviceId;
  if(a==='return')r.grant.revokedAt=now;
  if(a==='command')r.commands=[...r.commands.slice(-15),{action:b.command,payload:b.payload,id:uuid(),status:'queued'}];
  r.lastAt=now;
 }
 if(a==='claim'||a==='ack'){
  command=r.commands.find(c=>c.id===b.commandId);
  if(command&&a==='claim'&&command.status==='queued')command.status='applying';
  else if(command&&a==='ack'){command.status=b.outcome;command.reason=b.reason}
 }
 if(a)put(key,r);
 return {...snapshot,commands:r.commands,grant:r.grant,total:snapshot.participants.length,chat,token,result:{command},connected:!!(active()&&r.grant.deviceId&&now-r.lastAt<12000)}
}
const bankById=new Map(V5_MEDIA_BANK.map(a=>[a.sha256,a]));
const asMedia=item=>({...item,id:item.sha256});
function readMedia(id,g){
 const m=get('media:'+id,{version:1,gameId:id,revision:0,queue:[],imported:[]});
 m.assets=[...m.imported.map(hash=>bankById.get(hash)).filter(Boolean).map(asMedia),...(sessionAssets.get(id)||[])];
 m.revision=Math.max(m.revision,Number(g?.revision)||0);
 m.queue=m.queue.filter(c=>m.assets.some(a=>a.id===c.assetId));
 m.hold=g?.state?.paused?'Pauze':null;
 const now=Date.now(),running=g?.status==='running'&&!m.hold;
 m.clock={running,elapsedMs:(m.clock?.elapsedMs||0)+(m.clock?.running&&running&&m.lastAt?Math.min(5000,now-m.lastAt):0)};
 m.lastAt=now;
 return m
}
function writeMedia(m){
 const {assets,...persist}=m;
 put('media:'+m.gameId,persist);return m
}
async function mediaUpload(m,body){
 const bytes=body instanceof Blob?await body.arrayBuffer():body;
 if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>25165824||!bytes.byteLength)throw Error('Kies een lokaal mediabestand tot 24 MiB.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join(''),known=bankById.get(hash);
 if(!m.assets.some(a=>a.id===hash)){
  if(m.assets.length>=50)throw Error('Deze oefenshow heeft al 50 bestanden.');
  if(known)m.imported.push(hash);
  else {
   const mime=body.type||'';
   if(!/^(?:image\/(?:png|jpeg|webp)|audio\/(?:mpeg|ogg|mp4|wav|x-wav|webm|aac)|video\/(?:mp4|webm))$/.test(mime))throw Error('Kies een ondersteund beeld-, audio- of videobestand.');
   const asset={id:hash,url:URL.createObjectURL(body),mime,size:bytes.byteLength,kind:mime.split('/')[0],name:body.name||'Lokaal bestand'};
   sessionAssets.set(m.gameId,[...(sessionAssets.get(m.gameId)||[]),asset])
  }
 }
 m.revision++;writeMedia(m);return {result:{assetId:hash}}
}
function updateMedia(m,b){
 if(b.action==='queue'){
  if(!m.assets.some(a=>a.id===b.assetId))throw Error('Kies eerst een mediabestand voor deze show.');
  m.queue=[...m.queue.filter(c=>c.cueId!==b.cueId).slice(-99),{cueId:b.cueId,id:uuid(),assetId:b.assetId,target:b.target,status:'queued'}]
 }
 const entry=m.queue.find(c=>c.cueId===b.cueId);
 if(entry){
  if(b.action==='play')Object.assign(entry,{playbackId:uuid(),status:'ready'});
  if(b.action==='ack'&&entry.playbackId===b.playbackId&&!['skipped','aborted'].includes(entry.status)){entry.observed={...b.observed,at:Date.now()};entry.status=b.observed.state}
  if(b.action==='prepare')entry.preparation={id:uuid(),status:'ready'};
  if(b.action==='take'){entry.status='simulatie';entry.schedule=null}
  if(b.action==='schedule')entry.schedule={atMs:b.atMs,armed:true};
  if(['pause','skip','abort'].includes(b.action)){entry.status={pause:'paused',skip:'skipped',abort:'aborted'}[b.action];entry.schedule=null}
 }
 for(const cue of m.queue)if(cue.schedule?.armed&&m.clock.elapsedMs>=cue.schedule.atMs){cue.schedule.armed=false;cue.status='simulatie';m.revision++}
 if(b.action)m.revision++;return writeMedia(m)
}
function presenter(id,g,b,m){
 const key='presenter:'+id,content=get(key,{gameId:id,revision:0,mode:'manual',drafts:[]}),scenes=(g?.plan?.blocks||[]).map(({id,title,text})=>({id,title,text:text||''}));
 const scene=scenes.find(s=>s.id===b.sceneId),draft=content.drafts.find(d=>d.sceneId===b.sceneId),result={};
 if(b.action==='local-proposal')result.proposal={text:'Hoi allemaal, Vlampie hier! '+(scene?.text||'Pak je bingoboekje erbij. Laten we samen beginnen met '+(scene?.title||'de show')+'.')};
 if(b.action==='save')content.drafts=[...content.drafts.filter(d=>d.sceneId!==b.sceneId),{sceneId:b.sceneId,text:b.text,assetId:b.assetId,emotion:b.emotion,speed:b.speed,voice:b.voice,revision:content.revision+1,approved:false}];
 if(b.action==='approve'&&draft&&b.listened&&draft.revision===b.draftRevision)draft.approved=true;
 if(b.action==='mode')content.mode=b.mode;
 if(b.action==='interrupt')content.mode='manual';
 if(b.action==='queue'&&draft?.approved){result.cueId=b.sceneId+':voice:'+b.target;updateMedia(m,{action:'queue',cueId:result.cueId,assetId:draft.assetId,target:b.target})}
 if(b.action){content.revision++;put(key,content)}
 return {...content,result,scenes,assets:m.assets.filter(a=>a.kind==='audio')}
}
export async function studioApi(path,method,body,url){
 if(path!=='/api/studio-3d'&&!path.startsWith('/api/vlampie-v5'))return;
 const query=url instanceof URL?url.searchParams:new URL(url||path,location.origin).searchParams;
 const id=query.get('game')||owner?.game?.id||'oefenshow',g=owner?.game?.id===id?owner.game:null,b=body||{},v5=path!=='/api/studio-3d'||owner?.production==='vlampie'||get('v5:'+id,false)&&!g;
 if(path==='/api/studio-3d'||path==='/api/vlampie-v5'){
  const rig=readRig(id,v5),isScreen=location.hash.includes('/screen/');
  let pair;
  if(b.action){pair=applyRig(rig,b,v5,g);put('rig:'+Number(v5)+id,rig)}
  const studio=project(rig,id,v5,g);
  if(path==='/api/studio-3d')return {state:studio,...pair,result:pair};
  if(!get('v5:'+id,false))put('v5:'+id,true);
  if(g&&!isScreen)put('screen:'+id,screenState(g));
  const announcement=community(id,{}).announcements.filter(a=>a.status==='active'&&a.target!=='players'&&a.expiresAt>Date.now()).at(-1);
  return {available:true,simulated:true,profile:'duindorp-v22',gameId:id,gameRevision:g?.revision||0,brandId:'vlampie',scope:'private-rehearsal',
   control:studio.producer,studio,capabilities:{sourceTake3D:true},minigames:VLAMPIE_V22_GAMES,announcement,screen:isScreen?get('screen:'+id,null):null}
 }
 const route=path.slice('/api/vlampie-v5/'.length);
 if(route==='prizes'){
  const key='prizes:'+id;
  const awards=get(key,[{name:'Noor',ticket:'1041',kind:'winner',prize:{title:'Spellenpakket'},resultId:'voorbeeld-a',deliveryRevision:0},{name:'Sem',ticket:'1042',kind:'consolation',prize:{title:'Verrassingszakje'},resultId:'voorbeeld-b',deliveryRevision:0}]);
  if(!b.action)return {awards};
  const tokenFor=a=>'VP1.DEMO.'+id+'.'+a.resultId;
  const award=awards.find(a=>b.action==='issue'?a.resultId===b.resultId:tokenFor(a)===b.token);
  if(!award)throw Error('Dit prijsbewijs hoort niet bij deze oefenshow.');
  if(b.action==='confirm'){
   const applied=!award.delivered;award.delivered=true;award.deliveryRevision=1;put(key,awards);
   return {applied};
  }
  return {award,token:tokenFor(award)};
 }
 if(route==='operations')return operation(id,g,b);
 if(route==='community')return community(id,b);
 if(route==='remote'||route==='screens')return remote(id,b,get('screen:'+id,screenState(g)));
 const media=readMedia(id,g);
 if(route==='media/assets'&&method==='PUT')return mediaUpload(media,body);
 if(route==='bank')return {version:1,gameId:id,profile:'duindorp-v22',total:V5_MEDIA_BANK.length,assets:V5_MEDIA_BANK.map(a=>({...a,imported:media.imported.includes(a.sha256)})),limitPerShow:50,importedCount:media.assets.length};
 if(route==='media')return updateMedia(media,b);
 if(route==='presenter')return presenter(id,g,b,media);
}
