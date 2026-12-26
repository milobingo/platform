import {BingoError} from './bingo-model.js';
import {birthAge,refreshAges} from './player-identity.js';

const limit=30;
const reject=(message,status=400,code='profile_invalid')=>{throw new BingoError(message,status,code);};
function details(input,{legacy=false}={}){
 const name=typeof input?.name==='string'?input.name.trim():'';
 if(!name||name.length>40||/[<>\x00-\x1f]/.test(name))reject('Vul een voornaam of roepnaam van maximaal 40 tekens in.');
 // Date input is accepted only from old single-player clients, never stored.
 let age=legacy&&input.dateOfBirth?birthAge(input.dateOfBirth):input.age;
 if(typeof age==='string'&&/^\d{1,3}$/.test(age))age=Number(age);
 if(!Number.isInteger(age)||age<0||age>120)reject('Vul de leeftijd in hele jaren in, van 0 tot en met 120.');
 return {name,age};
}
function member(family,id){
 const profile=family.profiles.find(p=>p.id===id);
 if(!profile)reject('Deze speler hoort niet bij jouw gezin.',403,'profile_forbidden');
 return profile;
}
function add(family,data){
 if(family.profiles.length>=limit)reject('Je kunt maximaal 30 spelers aan je gezin toevoegen.');
 const profile={id:crypto.randomUUID(),...data};
 family.profiles.push(profile);
 return profile;
}

// Run these checks *inside* editFamily's revision loop. Book registrations,
// order assignments and participation changes also update that family's
// revision, so any concurrent change forces a new check before committing.
async function assertRemovable(db,account,id){
 const book=await db.prepare(`SELECT 1 FROM bingo_games g,json_each(g.document,'$.books') b
   WHERE json_extract(b.value,'$.accountId')=? AND json_extract(b.value,'$.profileId')=?
   AND json_extract(b.value,'$.revokedAt') IS NULL LIMIT 1`).bind(account,id).first();
 if(book)reject('Aan deze speler is nog een boekje gekoppeld. Vraag de organisatie om hulp bij het omzetten.',409,'profile_book');
 const orders=await db.prepare(`SELECT json_extract(o.value,'$.profileIds') AS ids
   FROM bingo_games g,json_each(COALESCE(json_extract(g.document,'$.orders'),'[]')) o
   WHERE json_extract(o.value,'$.accountId')=?
   AND json_extract(o.value,'$.status') NOT IN ('cancelled','rejected','fulfilled')`).bind(account).all();
 if(orders.results.some(row=>JSON.parse(row.ids||'[]').includes(id)))
  reject('Deze speler staat in een openstaande bestelling. Rond die eerst af.',409,'profile_order');
}
async function checkConsent(db,account,id){
 const found=await db.prepare(`SELECT 1 FROM bingo_games g,json_each(COALESCE(json_extract(g.document,'$.participation'),'[]')) e
   WHERE json_extract(g.document,'$.status')<>'finished' AND json_extract(e.value,'$.accountId')=?
   AND json_extract(e.value,'$.profileId')=? AND (
    CAST(json_extract(e.value,'$.greeting') AS TEXT) IN ('1','true')
    OR CAST(json_extract(e.value,'$.callConsentEnabled') AS TEXT) IN ('1','true')
    OR (json_extract(e.value,'$.callConsentAt') IS NOT NULL AND COALESCE(json_extract(e.value,'$.callStatus'),'') NOT IN ('withdrawn','declined','done'))
   ) LIMIT 1`).bind(account,id).first();
 if(found)reject('Meld deze speler eerst af voor de begroeting en het bellen via Meedoen. Daarna kun je de speler aanpassen.',409,'profile_consent');
}
async function update(db,account,profile,data){
 const age=profile.dateOfBirth?birthAge(profile.dateOfBirth):profile.age;
 if(profile.name!==data.name||!Number.isInteger(age)||(age<18)!==(data.age<18))await checkConsent(db,account,profile.id);
 delete profile.dateOfBirth;
 Object.assign(profile,data);
 return profile;
}

export async function registerFamily(store,{user,email},body,onWelcome){
 const list=Object.hasOwn(body,'players');
 if(list&&(!Array.isArray(body.players)||!body.players.length||body.players.length>limit))
  reject('Voeg minimaal één en maximaal 30 spelers toe.');
 const rows=(list?body.players:[body]).map(row=>({...details(row,{legacy:!list}),profileId:list?row.profileId:row.profileId||undefined}));
 const ids=rows.map(r=>r.profileId).filter(id=>id!==undefined);
 if(new Set(ids).size!==ids.length)reject('Deze speler staat twee keer in de lijst.');
 const requestId=typeof body.requestId==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(body.requestId)?body.requestId:null;
 return store.editFamily(user,email,async family=>{
  if(list&&family.onboardingComplete){
   if(requestId&&family.onboardingRequestId===requestId)return;
   reject('Je gezin is al aangemeld. Vernieuw de pagina om je spelers te bekijken.',409,'profile_onboarded');
  }
  const main=family.profiles.find(p=>p.id===family.accountProfileId);
  let first;
  for(const {profileId,...data} of rows){
   const id=profileId===undefined&&!list?main?.id:profileId;
   const player=id===undefined?add(family,data):await update(store.db,user,member(family,id),data);
   first??=player;
  }
  const primary=list&&main?main:first;
  family.ownerName=primary.name;
  family.accountProfileId=primary.id;
  family.onboardingComplete=true;
  if(list&&requestId)family.onboardingRequestId=requestId;
  onWelcome(family);
 });
}

export async function editProfile(store,{user,email},body,requestId){
 const action=body.operation===undefined?'add':body.operation;
 if(!['add','update','delete'].includes(action))reject('Kies een geldige spelersactie.');
 const data=action==='delete'?null:details(body,{legacy:action==='add'});
 const {family,result}=await store.editFamily(user,email,async f=>{
  // A retried HTTP request must not recreate a removed profile or overwrite
  // a later edit. Receipts contain only operation IDs and profile IDs.
  const prior=f.profileOperations?.find(x=>x.requestId===requestId);
  if(prior){
   if(prior.action!==action||action!=='add'&&prior.id!==body.profileId)reject('Deze wijziging is al gebruikt.',409,'profile_retry');
   return prior.id;
  }
  let profile;
  if(action==='add'){
   profile=f.profiles.find(p=>p.createRequestId===requestId)||add(f,{...data,createRequestId:requestId});
  }else{
   profile=member(f,body.profileId);
   if(action==='delete'){
    if(f.profiles.length===1)reject('Voeg eerst een andere speler toe. Je gezin heeft minstens één speler nodig.',409,'profile_last');
    await assertRemovable(store.db,user,profile.id);
    await checkConsent(store.db,user,profile.id);
    f.profiles=f.profiles.filter(p=>p.id!==profile.id);
    if(f.accountProfileId===profile.id)f.accountProfileId=f.profiles[0].id;
   }else await update(store.db,user,profile,data);
   const main=f.profiles.find(p=>p.id===f.accountProfileId);
   if(main)f.ownerName=main.name;
  }
  f.profileOperations=[...(f.profileOperations||[]).slice(-63),{requestId,id:profile.id,action}];
  return profile.id;
 });
 const view=refreshAges(family);
 return {family:view,result:action==='delete'?{id:result}:view.profiles.find(p=>p.id===result)||null};
}
