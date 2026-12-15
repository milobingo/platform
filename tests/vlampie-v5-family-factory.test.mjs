import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {handlePlayerAuth} from '../server/player-auth.js';
import {makeV5BroadcastFixture,prepareV5BroadcastFamilies} from '../scripts/vlampie-v5/staging-fixture.mjs';
const origin='https://milo-staging.dgwebservices.nl',gameId='e3a59cb6-f6f5-4a92-aad8-24561316915c',owner='23258f80-b4b4-490b-84a3-81cf5ae0416e';
async function fixture(t){const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const manifest={version:1,origin,gameId,marker:crypto.randomUUID(),mode:'private-broadcast',status:'ready',accounts:['regie','gezin-a','gezin-b'].map((name,index)=>({id:index?crypto.randomUUID():owner,email:'vlampie-v5-'+name+'-e3a59cb6@example.invalid',role:index?'player':'regie'}))};const made=makeV5BroadcastFixture(manifest),store=new BingoStore(DB);await store.create(made.game);for(const entry of made.families)await DB.prepare('INSERT INTO bingo_families (account_id,revision,document) VALUES (?,1,?)').bind(entry.accountId,JSON.stringify(entry.family)).run();return {DB,store,manifest,made};}
test('fixture preparation makes the real player session ready while preserving child profiles, cards, consent and all show bytes without mail',async t=>{
 const h=await fixture(t),gameBefore=(await h.store.game(gameId)).document,familiesBefore=await Promise.all(h.manifest.accounts.slice(1).map(a=>h.store.family(a.id,a.email)));assert.equal((await prepareV5BroadcastFamilies(h.DB,h.manifest)).changed,2);
 for(const [index,account]of h.manifest.accounts.slice(1).entries()){
  const after=(await h.store.family(account.id,account.email)).data,before=familiesBefore[index].data;assert.deepEqual(after,{...before,onboardingComplete:true,ownerName:'Technische proefouder '+(index?'B':'A')});
  const request=new Request(origin+'/api/player/session'),response=await handlePlayerAuth(request,{DB:h.DB,AUTH_IDENTITY:{user:account.id,email:account.email,admin:false}}),session=await response.json();assert.equal(session.needsOnboarding,false);assert.equal(session.accountId,account.id);assert.equal(session.family.profiles[0].name,'Proefkind '+(index?'B':'A'));assert.equal(session.family.welcomeMailEvents,undefined);
 }
 assert.equal((await h.store.game(gameId)).document,gameBefore);assert.deepEqual(await prepareV5BroadcastFamilies(h.DB,h.manifest),{prepared:2,changed:0,gameChanged:false,booksChanged:false,consentChanged:false,mailEventsCreated:0,externalRequests:0});
});
test('factory rejects other modes, old fixture, owner/account corruption and changed family/card linkage before either family is written',async t=>{
 for(const damage of ['old','production','mode','owner','email','child','book','welcome']){const h=await fixture(t);if(damage==='old')h.manifest.gameId='a85974aa-534f-4598-9509-1de85e7e272f';if(damage==='production')h.manifest.origin='https://milo.dgwebservices.nl';if(damage==='mode')delete h.manifest.mode;if(damage==='owner')h.manifest.accounts[0].id=crypto.randomUUID();if(damage==='email')h.manifest.accounts[2].email='real@example.com';if(['child','welcome'].includes(damage))await h.store.editFamily(h.manifest.accounts[2].id,h.manifest.accounts[2].email,f=>{if(damage==='child')f.profiles[0].name='Different';else f.welcomeMailEvents={vlampie:{eventId:'existing'}};});if(damage==='book')await h.store.mutate(gameId,{},g=>{g.books[2].profileId=crypto.randomUUID();});const before=await h.DB.prepare('SELECT document FROM bingo_families ORDER BY account_id').all();await assert.rejects(prepareV5BroadcastFamilies(h.DB,h.manifest));assert.deepEqual(await h.DB.prepare('SELECT document FROM bingo_families ORDER BY account_id').all(),before,damage);}
});
