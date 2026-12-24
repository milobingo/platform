import {store as localStorage} from './storage.js';
// Private Sites prototype. The simulated producer has no server credentials.
import {makeGame, generateBooks, familyDefault, assertBookAccountLimit, bookCanParticipate} from '../server/bingo-model.js';
import {ALL_CHARACTER_IDS,CHARACTERS,normaliseCharacterSettings} from '../server/characters.js';
import {normalizeProduction} from '../server/production-model.js';

const prefix='mf-studio-prototype-v1:';
const memory=new Map();
const copy=data=>structuredClone(data);
const showKey=id=>'game:'+id;
function read(key,fallback=null){
  let raw=memory.get(key);
  if(raw==null)try{raw=localStorage.getItem(prefix+key);}catch{}
  try{return raw==null?copy(fallback):JSON.parse(raw);}catch{return copy(fallback);}
}
function write(key,value){
  const raw=JSON.stringify(value);
  try{localStorage.setItem(prefix+key,raw);memory.delete(key);}
  catch(err){
    // Private mode / full storage: keep this tab usable and flag temporary changes.
    memory.set(key,raw);
    if(!window.__bingoStorageWarning){
      window.__bingoStorageWarning=true;
      const notice=document.createElement('div');
      notice.role='alert';
      notice.textContent='Er is geen lokale opslagruimte meer. Nieuwe wijzigingen blijven alleen in dit tabblad.';
      notice.style.cssText='position:fixed;bottom:15px;left:15px;right:15px;background:#622e0a;color:white;padding:12px;border-radius:12px;z-index:9999;font:16px system-ui;';
      document.body.appendChild(notice);
    }
  }
}
function summary(g){
  return {id:g.id,title:g.title,brandId:g.brandId,timeZone:g.timeZone,date:g.date,status:g.status,
    bookCount:g.books.length,roundCount:g.plan.blocks.filter(b=>b.type==='round').length,
    archivedAt:g.archivedAt,cancelledAt:g.cancelledAt,createdAt:g.createdAt,preparationRevision:g.preparationRevision};
}
export function localShowList(){return read('catalog',[]).filter(game=>game.brandId==='vlampie');}
export function lastShow(brand){return read('active:'+brand,'');}
export function localSelection(g){
  if(g?.id){
    write('active:'+g.brandId,g.siteRehearsal?'':g.id);
    try{localStorage.setItem('mf-production',g.brandId);}catch{}
  }
}
export function localSnapshot(g){
  if(!g?.id||g.ownerId==='unselected')return;
  write(g.siteRehearsal?'rehearsal:'+g.brandId:showKey(g.id),g);
  if(g.siteRehearsal)return;
  const list=localShowList(),index=list.findIndex(item=>item.id===g.id);
  if(index>=0)list[index]=summary(g);else list.unshift(summary(g));
  write('catalog',list);
}
export function existingRehearsal(brand){return read('rehearsal:'+brand);}
function localShow(id){
  const stored=read(showKey(id));
  if(stored?.brandId==='vlampie')return stored;
  const rehearsal=existingRehearsal('vlampie');
  if(rehearsal?.id===id)return rehearsal;
  throw Error('Deze oefenshow is niet meer beschikbaar. Open Mijn shows om een andere te kiezen.');
}
function households(){
  return [
    ['Jansen','Noor','Sem'],['Bakker','Mila','Daan'],['Vermeer','Luna','Finn'],['Visser','Yara','Tess']
  ].map(([last,...names],index)=>({
    ...familyDefault('familie.'+last.toLowerCase()+'@example.invalid'),
    accountId:'demo-'+index,ownerName:'Familie '+last,
    profiles:names.map((name,i)=>({id:'demo-person-'+(2*index+i),name,age:6+(i+2*index)%6}))
  }));
}
function assignBook(g,book,accountId,profileId){
  const family=households().find(f=>f.accountId===accountId);
  const player=family?.profiles.find(p=>p.id===profileId);
  if(!player)throw Error('Kies een speler uit de voorbeeldgezinnen.');
  assertBookAccountLimit(g,accountId,book.id);
  Object.assign(book,{accountId,profileId,name:player.name,age:player.age,issueStatus:'assigned'});
}
export function initRehearsal(game){
  game.siteRehearsal=true;
  game.plan.title=game.title;
  const welcome=game.plan.blocks.find(row=>row.type==='welcome');
  if(welcome)Object.assign(welcome,{title:'Welkom bij de Oudejaarsbingo',
    text:'Hallo allemaal, welkom bij '+game.title+'! Heb je je kaarten en een stift bij de hand? Dan gaan we samen beginnen.'});
  game.plan.blocks.filter(row=>row.type==='pause'&&row.title==='Pakjespauze').forEach(row=>row.title='Even pauze');
  // A brief opening makes the rehearsal easy to try while preserving all rounds.
  const countdown=game.plan.blocks.find(row=>row.type==='countdown');
  if(countdown){countdown.seconds=10;countdown.unit='seconds';}
  generateBooks(game,12,crypto.randomUUID());
  game.books.slice(0,4).forEach((b,i)=>assignBook(game,b,'demo-'+Math.floor(i/2),'demo-person-'+i));
  return game;
}
export function firstParticipant(g){return g.books.find(b=>b.accountId&&b.profileId&&bookCanParticipate(g,b));}
function buildGame(input){
  const brandId='vlampie';
  const date=input.date||'2026-12-31T14:00';
  const roundCount=input.plan?input.plan.blocks.filter(b=>b.type==='round').length:input.roundCount||4;
  const game=makeGame({...input,brandId,roundCount,date,timeZone:input.timeZone||'Europe/Amsterdam'},'demo-studio',location.origin);
  game.plan.title=game.title;
  if(input.presentationSelection)game.presentationSelection=copy(input.presentationSelection);
  if(input.production)game.production=normalizeProduction(input.production);
  if(input.ordering)game.ordering=copy(input.ordering);
  return game;
}
// The design view may supply its own complete proposal plan or use the basic
// structure for a local briefing. No request goes to an AI service.
export function createDemoDesign(title,date,theme='',brandId='vlampie',options={}){
  const game=buildGame({brandId,date,title:String(title||theme||'Nieuwe oefenshow').slice(0,60),
    plan:options.plan,settings:options.settings,roundCount:options.roundCount});
  if(!options.plan){
    const welcome=game.plan.blocks.find(row=>row.type==='welcome');
    const lead=game.brandId;
    game.plan.leadId=lead;
    if(welcome)Object.assign(welcome,{speakerId:lead,title:'Welkom bij '+game.title.slice(0,48),
      text:'Welkom bij '+game.title+'! '+(theme?'Ons thema is '+String(theme).slice(0,160)+'. ':'')+'Pak je bingokaart erbij. We beginnen met de eerste ronde.'});
  }
  const normalized=buildGame({...game,plan:game.plan});
  localSnapshot(normalized);return normalized;
}
function editBook(game,action,body){
  const book=game.books.find(b=>b.id===body.bookId);
  if(!book)throw Error('Dit boekje hoort niet bij deze oefenshow.');
  if(book.revokedAt)throw Error('Dit boekje is al ingetrokken.');
  if(action==='admit')book.admitted=!!body.admitted;
  else if(body.operation==='assign')assignBook(game,book,body.accountId,body.profileId);
  else if(body.operation==='issue'){
    if(!['generated','issued','sold'].includes(body.issueStatus))throw Error('Kies een geldige uitgiftestatus.');
    book.issueStatus=body.issueStatus;
  }else if(body.operation==='revoke'){
    const reason=String(body.reason||'').trim();
    if(!reason)throw Error('Vul de reden voor het intrekken in.');
    Object.assign(book,{admitted:false,revokedAt:Date.now(),revokedReason:reason.slice(0,500)});
  }else throw Error('Onbekende boekjesactie.');
}
function characters(path,body,method){
  const state=read('characters',{revision:0,characters:ALL_CHARACTER_IDS.map(id=>({...CHARACTERS[id]}))});
  if(method==='PUT'){
    const id=path.split('/').pop(),index=state.characters.findIndex(c=>c.id===id);
    if(index<0)throw Error('Dit personage is niet beschikbaar.');
    state.characters[index]=normaliseCharacterSettings(id,body.settings,state.characters[index]);
    state.revision++;write('characters',state);
  }
  return state;
}
export async function regieApi(path,method='GET',body={},url){
  if(/^\/api\/characters(?:\/[a-z\d_-]+)?$/.test(path))return characters(path,body,method);
  if(path==='/api/bingo/families')return {families:households()};
  if(path==='/api/bingo/games'){
    if(method==='GET')return {games:localShowList()};
    if(method==='POST'){
      const game=buildGame(body);localSnapshot(game);return {game};
    }
    return;
  }
  const match=path.match(/^\/api\/bingo\/games\/([\w-]+)(?:\/(duplicate|book-state|admit|delivery|production|unblock|recovery|presentation-recover|heartbeat|generate|broadcast))?$/);
  if(!match)return;
  const [,id,action]=match;
  const game=localShow(id);
  if(!action&&method==='GET')return {game};
  if(action==='duplicate'){
    const next=buildGame({...game,date:body.date,timeZone:body.timeZone||game.timeZone,title:body.title});
    localSnapshot(next);return {game:next};
  }
  if(action==='heartbeat')return {game};
  if(action==='book-state'||action==='admit')editBook(game,action,body);
  else if(action==='production'){
    const production=normalizeProduction(body.production);
    game.production={...production,revision:(game.production?.revision||0)+1};
  }else if(action==='delivery'){
    const result=game.results.find(r=>r.id===body.resultId);
    const award=body.awardId?result?.consolations?.find(a=>a.id===body.awardId):result;
    if(!award)throw Error('De gekozen prijs is niet beschikbaar.');
    Object.assign(award,{delivered:!!body.delivered,deliveredAt:body.delivered?Date.now():null});
  }else if(action==='unblock')return {game};
  else if(action==='generate')generateBooks(game,body.count,body.requestId||crypto.randomUUID(),Date.now(),{mode:body.printMode,layout:body.printLayout});
  else if(action==='recovery'||action==='presentation-recover'){game.state.paused=true;game.state.pending=null;}
  else if(action==='broadcast'){game.settings.youtubeId=body.youtubeId||'';game.broadcastRevision=(game.broadcastRevision||0)+1;}
  else if(!action&&method==='PUT'){
    if(body.presentationSelection)game.presentationSelection=copy(body.presentationSelection);
    if(body.plan||body.settings||body.title||body.date){
      const validated=buildGame({...game,...body});
      for(const field of ['title','date','plan','settings','timeZone'])game[field]=validated[field];
      game.preparationRevision=(game.preparationRevision||0)+1;
    }
  }else return;
  game.revision=(game.revision||0)+1;
  localSnapshot(game);
  return {game,recovered:true,broadcast:{youtubeId:game.settings.youtubeId,revision:game.broadcastRevision||0}};
}
