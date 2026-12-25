import {BingoError,cleanText,makeGame} from './bingo-model.js';
import {freshProduction} from './show-duplicate.js';
import {savePrizePng} from './show-moments.js';
import {change,fresh} from '../momenten/model.js';
import {plannedLottery,plannedPrizeId} from '../momenten/rundown.js';

const fail=message=>{throw new BingoError(message,409,'repetitie_configuratie');};
const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const key=id=>typeof id==='string'&&/^[\w-]{1,80}$/.test(id);
const objectKey=(owner,id)=>'show-prizes/'+encodeURIComponent(owner)+'/'+id;
const plannerPath='/api/planner/images/';
const ledPath=id=>'/api/bingo/games/'+id+'/moments/images/';

function keuze({profileId,ruleIds}){
 if(!key(profileId)||!Array.isArray(ruleIds)||ruleIds.length>40||!ruleIds.every(key)||new Set(ruleIds).size!==ruleIds.length)
  fail('Controleer het presentatieprofiel en de geselecteerde spelregels.');
 return {profileId,ruleIds:[...ruleIds]};
}

function momenten(game,input){
 const result=fresh();
 const cues=input?.cues??result.cues;
 if(!Array.isArray(cues)||cues.length!==result.cues.length)fail('Controleer de drie lotingen van de bronshow.');
 for(const [index,cue] of cues.entries()){
  const expected=result.cues[index];
  if(cue?.id!==expected.id||cue.round!==expected.round||typeof cue.prizeId!=='string')fail('Controleer de volgorde van de lotingen.');
  const {round,theme,enabled,prizeId}=cue;
  const id=plannedPrizeId(game,cue);
  if((id||enabled&&plannedLottery(game,round))&&!game.plan.prizes.some(p=>p.id===id))
   fail('De prijs voor loting '+round+' ontbreekt in het draaiboek.');
  change(result,{type:'configure',round,data:{theme,enabled,...(prizeId?{prizeId}:{})}});
 }
 for(const screen of Object.keys(result.screens)){
  const value=input?.screens?.[screen];
  if(value)change(result,{type:'screen',screen,title:value.title,line:value.line});
 }
 return result;
}

// Deduplicate shared prizes, while preserving a distinct LED photo when set.
// No storage key is taken directly from a URL or from a copied object.
function afbeeldingen(source,game){
 const files=new Map();
 function referenced(path,prefix,led){
  if(typeof path!=='string'||!path.startsWith(prefix)||!uuid(path.slice(prefix.length)))
   fail('De prijsafbeelding hoort niet bij deze show.');
  const old=path.slice(prefix.length);
  if(!files.has(old))files.set(old,{id:crypto.randomUUID(),led:false});
  const ref=files.get(old);
  if(led)ref.led=true;
  return ref.id;
 }
 for(const p of game.plan.prizes){
  if(p.image)p.image=plannerPath+referenced(p.image,plannerPath,false);
 }
 for(const [id,path] of Object.entries(source.showMoments?.art||{})){
  if(Object.hasOwn(Object.prototype,id)||!game.plan.prizes.some(p=>p.id===id))fail('De prijs bij de LED-afbeelding ontbreekt.');
  game.showMoments.art[id]=ledPath(game.id)+referenced(path,ledPath(source.id),true);
 }
 return files;
}

async function leesFoto(store,owner,old,led){
 const object=await store.get(objectKey(owner,old));
 const contentType=object?.httpMetadata?.contentType;
 if(!object||!['image/png','image/jpeg','image/webp'].includes(contentType)||led&&contentType!=='image/png')
  fail('Controleer de prijsfoto in de bronshow. Op het LED-scherm is een PNG vereist.');
 const bytes=new Uint8Array(await object.arrayBuffer());
 if(bytes.length>3*1024*1024)fail('Een prijsfoto is groter dan 3 MB.');
 if(contentType==='image/png'){
  // Use the ordinary server validator on the exact bytes that will be saved.
  const env={SETTINGS:{get:async()=>({httpMetadata:{contentType},arrayBuffer:async()=>bytes.buffer})}};
  await savePrizePng(env,{ownerId:owner,showMoments:{art:{}}},{prizes:[{id:'foto',image:plannerPath+old}]},'foto');
 }else if(contentType==='image/jpeg'){
  if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)fail('De prijsfoto is geen geldig JPEG-bestand.');
 }else if(String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP'){
  fail('De prijsfoto is geen geldig WebP-bestand.');
 }
 return {contentType,bytes};
}

async function kopieerFotos(files,sourceSettings,targetSettings,sourceOwner,targetOwner){
 if(!files.size)return;
 if(!sourceSettings?.get||!targetSettings?.put||targetSettings===sourceSettings)
  fail('Gebruik afzonderlijke opslag voor de prijsfoto’s van deze repetitie.');
 const written=[];
 try{
  for(const [old,{id,led}] of files){
   const {contentType,bytes}=await leesFoto(sourceSettings,sourceOwner,old,led);
   const path=objectKey(targetOwner,id);
   const saved=await targetSettings.put(path,bytes,{
    onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType,cacheControl:'private, no-store'},
   });
   if(saved===null)fail('Er bestaat al een prijsfoto op deze locatie.');
   written.push(path);
  }
 }catch(error){
  if(targetSettings.delete)await Promise.allSettled(written.map(async path=>targetSettings.delete(path)));
  throw error;
 }
}

// Server-only. The caller authorizes the source, then inserts the returned
// draft in the separate rehearsal DB. No source DB connection is needed.
export async function maakRepetitie({source,sourceSettings,targetSettings,ownerId,origin,title,date,timeZone='Europe/Amsterdam',now=Date.now()}){
 if(source?.brandId!=='vlampie'||!source.plan?.blocks||!source.id||!source.ownerId||!ownerId)
  fail('Kies een Vlampie-show en de eigenaar van de repetitie.');
 const name=cleanText(title,60,'repetitienaam');
 const game=makeGame({
  title:name,date,timeZone,brandId:'vlampie',roundCount:source.plan.blocks.filter(b=>b.type==='round').length,
  plan:{...source.plan,title:name},settings:{...source.settings,youtubeId:''},
 },ownerId,origin,now);
 game.testOnly=true;
 game.repetitie={version:1};
 game.ordering={enabled:false};
 game.production=freshProduction(source.production??undefined,{
  identity:source,sourceDate:source.date,date:game.date,timeZone:source.timeZone||timeZone,
 });
 game.production.calls.connection='';
 if(source.presentationSelection)game.presentationSelection=keuze(source.presentationSelection);
 game.showMoments=momenten(game,source.showMoments);
 const files=afbeeldingen(source,game);
 await kopieerFotos(files,sourceSettings,targetSettings,source.ownerId,ownerId);
 return game;
}
