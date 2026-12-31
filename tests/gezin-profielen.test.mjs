import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {generateBooks,makeGame} from '../server/bingo-model.js';
import {publishGameRules} from '../server/game-rules.js';
import {editProfile} from '../server/family-profiles.js';
import {handleBingo} from '../server/bingo.js';
import {handlePlayerAuth} from '../server/player-auth.js';
import {familieMetLeeftijden} from '../server/player-identity.js';

const origin='https://spelen.example.invalid';
const uuid=()=>crypto.randomUUID();

async function database(t){
 const url=process.env.MILO_TEST_DATABASE_URL;
 if(!url){
  const db=createSqliteDatabase(':memory:');
  t.after(()=>db.close());
  return db;
 }
 const source=new URL(url);
 assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname),'Use a local test database only');
 const admin=new Pool({connectionString:url}),schema='familie_'+uuid().replaceAll('-','');
 let db;
 await admin.query('CREATE SCHEMA '+schema);
 t.after(async()=>{
  try{await db?.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}
  finally{await admin.end();}
 });
 const client=await admin.connect();
 try{
  await client.query('SET search_path TO '+schema);
  const migrations=new URL('../supabase/migrations/',import.meta.url);
  for(const name of (await readdir(migrations)).filter(n=>n.endsWith('.sql')).sort()){
   const sql=await readFile(new URL(name,migrations),'utf8');
   await client.query(sql.replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));
  }
 }finally{client.release();}
 source.searchParams.set('options','-c search_path='+schema);
 db=await createPostgresDatabase(source.toString(),{allowLoopback:true});
 return db;
}

async function fixture(t){
 const DB=await database(t),store=new BingoStore(DB),user=uuid(),email='gezin@example.invalid';
 const call=async(path,body,status=200,account=user)=>{
  const request=new Request(origin+'/api/'+path,{method:body===undefined?'GET':'POST',
   headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Player':'1','X-Vlampie-Bingo':'1'},
   body:body===undefined?undefined:JSON.stringify(body)});
  const handler=path.startsWith('player/')?handlePlayerAuth:handleBingo;
  const response=await handler(request,{DB,AUTH_IDENTITY:account?{user:account,email,method:'supabase'}:null});
  const data=await response.json();
  assert.equal(response.status,status,data.error?.message);
  assert.match(response.headers.get('cache-control'),/no-store/);
  return data;
 };
 return {store,user,email,call,
  onboard:(players,status=200,requestId=uuid())=>call('player/onboarding',{brandId:'vlampie',players,requestId},status),
  edit:(body,status,account)=>call('bingo/profiles',{requestId:uuid(),...body},status,account),
  saved:async()=>(await store.family(user,email)).data};
}

test('geboortedatum wordt één keer omgerekend op de Amsterdamse kalender, ook op een schrikkeldag',()=>{
 const source={ownerName:'Test',profiles:[
  {id:'a',age:15,dateOfBirth:'2008-02-29',extra:{ok:true}},
  {id:'b',age:29,dateOfBirth:null},{id:'c',age:0},{id:'d',age:11,dateOfBirth:''}
 ],blocked:true,ops:[{id:'behoud'}]};
 const original=structuredClone(source);
 assert.equal(familieMetLeeftijden(source,new Date('2024-02-28T22:59Z')).profiles[0].age,15);
 const after=familieMetLeeftijden(source,new Date('2024-02-28T23:00Z'));
 assert.deepEqual(after,{...source,profiles:[{id:'a',age:16,extra:{ok:true}},{id:'b',age:29},{id:'c',age:0},{id:'d',age:11}]});
 assert.deepEqual(source,original);
 assert.deepEqual(familieMetLeeftijden(after,new Date('2030-01-01')),after);
 for(const dateOfBirth of ['2025-02-29','2099-01-01','geen datum',null])
  assert.throws(()=>familieMetLeeftijden({profiles:[{dateOfBirth}]},new Date('2026-12-01')),{code:'birth_date'});
});

test('alle gezinsleden worden samen geregistreerd, een herhaalde aanvraag voegt niemand toe',async t=>{
 const {call,onboard,saved}=await fixture(t);
 const players=[{name:'  Noor  ',age:'30'},{name:'Luca',age:5},{name:'Zoë',age:0},{name:'Jo',age:120}];
 await call('player/onboarding',{players},401,null);
 const requestId=uuid(),{family}=await onboard(players,200,requestId);
 assert.equal(family.accountProfileId,family.profiles[0].id);
 assert.equal(family.ownerName,'Noor');
 assert.equal(new Set(family.profiles.map(p=>p.id)).size,4);
 assert.deepEqual(family.profiles.map(p=>[p.name,p.age]),[['Noor',30],['Luca',5],['Zoë',0],['Jo',120]]);
 assert.deepEqual((await onboard(players,200,requestId)).family,family);
 await onboard(players,409);
 assert.deepEqual(await saved(),family);
 const session=await call('player/session');
 assert.equal(session.needsOnboarding,false);
 assert.equal(JSON.stringify(session).includes('dateOfBirth'),false);
 assert.deepEqual((await call('bingo/me',undefined,200,uuid())).family.profiles,[]);
});

test('ongeldige of vreemde invoer laat bestaande spelers intact, ook bij hervatten',async t=>{
 const {user,email,store,onboard,saved,edit}=await fixture(t);
 const id=uuid(),other=uuid(),foreign=uuid();
 const existing={id,name:'Noor',age:30},second={id:other,name:'Ella',age:8};
 await store.editFamily(user,email,f=>Object.assign(f,{profiles:[existing,second],accountProfileId:id}));
 const initial=await saved(),valid={name:'Luca',age:4};
 for(const age of [null,undefined,'',' ',1.5,'1.5',-1,121,true,[],{}])await onboard([valid,{name:'Luca',age}],400);
 for(const players of [[],null,[null],[{age:9,name:'<x>'}],[{age:10,name:'A'.repeat(41)}],Array(31).fill(valid),
  [{...valid,profileId:id},{...valid,profileId:id}]])await onboard(players,400);
 await onboard([...Array(29).fill(valid)],400);
 await onboard([valid,{...valid,profileId:foreign}],403);
 await edit({operation:'delete',profileId:id},403,uuid());
 await edit({operation:'update',profileId:foreign,...valid},403);
 await edit({operation:'update',profileId:id,name:'Noor',age:2.5},400);
 assert.deepEqual(await saved(),initial);
 const {family}=await onboard([valid,{name:'Noortje',age:31,profileId:id}]);
 assert.equal(family.profiles.length,3);
 assert.deepEqual(family.profiles[1],second);
 assert.equal(family.accountProfileId,id);
 assert.equal(family.ownerName,'Noortje');
});

test('oude clients kunnen nog aanmelden zonder een nieuwe geboortedatum op te slaan',async t=>{
 const {call,edit,saved}=await fixture(t);
 await call('player/onboarding',{brandId:'vlampie',name:'Jo',dateOfBirth:'2000-02-02',profileId:null});
 await edit({name:'Sam',dateOfBirth:'2015-02-02'},201);
 const family=await saved();
 assert.equal(family.profiles.length,2);
 assert.ok(family.profiles.every(p=>Number.isInteger(p.age)&&!Object.hasOwn(p,'dateOfBirth')));
});

test('profielen beheren is herhaalbaar, inclusief wisseling van hoofdspeler en bescherming laatste speler',async t=>{
 const {onboard,edit,saved}=await fixture(t);
 const {family}=await onboard([{name:'Jo',age:38}]),profileId=family.accountProfileId;
 const add={name:'Sam',age:42,requestId:uuid()},first=(await edit(add,201)).result;
 assert.equal((await edit(add,201)).result.id,first.id);
 const update={operation:'update',profileId,name:'Jan',age:38,requestId:uuid()};
 await edit(update);
 await edit({...update,name:'Janne',requestId:uuid()});
 assert.equal((await edit(update)).family.ownerName,'Janne');
 const remove={operation:'delete',profileId,requestId:uuid()};
 await edit(remove);
 await edit(remove);
 const current=await saved();
 assert.deepEqual(current.profiles,[first]);
 assert.equal(current.accountProfileId,first.id);
 assert.equal(current.ownerName,'Sam');
 assert.equal((await edit({...remove,profileId:first.id,requestId:uuid()},409)).error.code,'profile_last');
 assert.deepEqual(await saved(),current);
});

test('beheer beschermt 175 gekoppelde boekjes, QR-codes, loten en openstaande bestellingen',async t=>{
 const {store,user,onboard,edit}=await fixture(t);
 const {family}=await onboard([{name:'Jo',age:38},{name:'Sam',age:10},{name:'Ella',age:7}]);
 const [first,second,third]=family.profiles;
 const game=makeGame({date:'2027-12-31T11:00',timeZone:'Europe/Amsterdam',brandId:'vlampie'},uuid(),origin);
 for(const count of [25,50,100])generateBooks(game,count,uuid());
 for(const book of game.books)Object.assign(book,{accountId:user,profileId:first.id,name:first.name,age:first.age});
 game.orders=[{accountId:user,profileIds:[second.id],status:'payment_pending'},{accountId:user,profileIds:[third.id],status:'cancelled'}];
 await store.create(game);
 const before=(await store.game(game.id)).document;
 await edit({operation:'update',profileId:first.id,name:'Joey',age:39});
 assert.equal((await edit({operation:'delete',profileId:first.id},409)).error.code,'profile_book');
 assert.equal((await edit({operation:'delete',profileId:second.id},409)).error.code,'profile_order');
 await edit({operation:'delete',profileId:third.id});
 assert.equal((await store.game(game.id)).document===before,true);
});

test('bellen gebruikt na afmelden de actuele leeftijd en bestaande toestemming wordt niet overgedragen',async t=>{
 const {store,user,onboard,edit,call}=await fixture(t);
 const {family}=await onboard([{name:'Pim',age:23},{name:'Sam',age:10}]);
 const profileId=family.profiles[0].id;
 const game=makeGame({date:'2027-12-31T11:00',timeZone:'Europe/Amsterdam',brandId:'vlampie'},uuid(),origin);
 generateBooks(game,1,uuid());
 publishGameRules(game);
 Object.assign(game.books[0],{accountId:user,profileId,name:'Pim',age:23});
 game.production={calls:{enabled:true}};
 game.participation=[{id:uuid(),accountId:user,profileId,name:'Pim',child:false,callStatus:'withdrawn',greeting:false}];
 await store.create(game);
 const path='bingo/games/'+game.id+'/participation';
 const update={operation:'update',profileId,name:'Pim',age:12};
 await edit(update);
 const consent={kind:'call',profileId,enabled:true,consent:true,parentConsent:false,expectedConsentRevision:0};
 assert.match((await call(path,consent,400)).error.message,/ouder/);
 assert.match((await call(path,{...consent,enabled:1},400)).error.message,/ouder/);
 await call(path,{...consent,parentConsent:true});
 const entry=(await store.game(game.id)).data.participation[0];
 assert.equal(entry.child,true);
 assert.equal(entry.parentConsent,true);
 assert.equal((await edit({...update,age:18},409)).error.code,'profile_consent');
 assert.equal((await edit({...update,name:'Sam'},409)).error.code,'profile_consent');
 await edit({...update,age:13});
 await call(path,{kind:'call',profileId,enabled:false});
 await edit({...update,age:18});
});

test('een boekje dat tijdens verwijderen wordt gekoppeld blijft geldig en houdt zijn speler',async t=>{
 const {store,user,email,saved,call}=await fixture(t);
 const profileId=uuid();
 await store.editFamily(user,email,f=>{
  f.profiles=[{id:profileId,name:'Jo',age:9,dateOfBirth:'2000-01-01'},{id:uuid(),name:'Sam',age:7}];
 });
 const game=makeGame({date:'2027-12-31T11:00',timeZone:'Europe/Amsterdam',brandId:'vlampie'},uuid(),origin);
 generateBooks(game,1,uuid());
 publishGameRules(game);
 await store.create(game);

 // Force registration between a successful initial deletion check and the
 // conditional family write. The retry must see the newly linked book.
 let registered=false;
 const edit=store.editFamily.bind(store);
 t.mock.method(store,'editFamily',(id,email,run)=>edit(id,email,async family=>{
  const result=await run(family);
  if(!registered){
   const response=await call('bingo/games/'+game.id+'/register',{profileId,code:game.books[0].code});
   assert.equal(Object.hasOwn(response.family.profiles[0],'dateOfBirth'),false);
   registered=true;
  }
  return result;
 }));
 await assert.rejects(editProfile(store,{user,email},{operation:'delete',profileId},uuid()),{code:'profile_book'});
 assert.equal(registered,true);
 assert.equal((await saved()).profiles[0].id,profileId);
 const linked=(await store.game(game.id)).data.books[0];
 assert.equal(linked.accountId,user);
 assert.equal(linked.profileId,profileId);
 assert.equal(linked.admitted,true);
});
