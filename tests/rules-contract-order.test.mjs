import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,generateBooks} from '../server/bingo-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {publishGameRules,rulesCurrent,assertRulesCurrent} from '../server/game-rules.js';
import {rulesCurrent as browserRulesCurrent} from '../public/game-rules.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleBingo} from '../server/bingo.js';
const reorder=value=>Array.isArray(value)?value.map(reorder):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).reverse().map(key=>[key,reorder(value[key])])):value;
function fixture(){const g=makeGame({title:'Fictieve regelscontrole',date:'2026-12-31T10:00:00Z',roundCount:4,brandId:'vlampie'},crypto.randomUUID(),'https://show.invalid');g.plan=maakOudejaarsplan(g.plan);publishGameRules(g);g.rulesPublication.contract=reorder(g.rulesPublication.contract);return g;}
test('JSONB-veldvolgorde maakt ongewijzigde gepubliceerde regels niet ongeldig',()=>{
 const g=fixture(),before=structuredClone(g.rulesPublication);
 assert(rulesCurrent(g));assert(browserRulesCurrent(g));assertRulesCurrent(g);
 assert.deepEqual(g.rulesPublication,before);
});
test('Gewijzigde waarden en andere ronde- of doelvolgorde blijven een echte regelwijziging',()=>{
 const changes=[g=>g.settings.claimSeconds++,g=>g.plan.blocks.filter(b=>b.type==='round')[0].goals.reverse(),g=>g.rulesPublication.contract.rounds.reverse(),g=>g.rulesPublication.contract.rounds[0].goals[0].pattern.cells.pop(),g=>g.rulesPublication.contract.extra='ongepubliceerde regel'];
 for(const change of changes){const g=fixture();change(g);assert.equal(rulesCurrent(g),false);assert.equal(browserRulesCurrent(g),false);assert.throws(()=>assertRulesCurrent(g),/bindende spelregels/);}
});
test('Tekst-PUT na JSONB-volgordewijziging bewaart publicatie, kaarten en QR-index zonder herpubliceren',async t=>{
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const g=fixture();generateBooks(g,3,crypto.randomUUID());g.books[0].accountId=crypto.randomUUID();g.books[0].profileId=crypto.randomUUID();const store=new BingoStore(DB);await store.create(g);
 const before=(await store.game(g.id)).data,codes=(await DB.prepare('SELECT code,game_id FROM bingo_codes ORDER BY code').all()).results,plan=structuredClone(before.plan);plan.blocks.find(b=>b.id==='v31-welkom').text='Volledige fictieve testtekst voor deze ochtend.';
 const body={requestId:crypto.randomUUID(),expectedPreparationRevision:before.preparationRevision,plan},request=()=>new Request('https://show.invalid/api/bingo/games/'+g.id,{method:'PUT',headers:{Origin:'https://show.invalid','Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify(body)}),env={DB,AUTH_IDENTITY:{user:g.ownerId,admin:true}};
 const response=await handleBingo(request(),env);assert.equal(response.status,200,JSON.stringify(await response.json()));const after=(await store.game(g.id)).data;
 for(const key of ['rulesPublication','rulesHistory','books','batches','state','results','settings'])assert.deepEqual(after[key],before[key]);
 assert.deepEqual((await DB.prepare('SELECT code,game_id FROM bingo_codes ORDER BY code').all()).results,codes);assert(rulesCurrent(after));assert.equal(after.preparationRevision,before.preparationRevision+1);
 assert.equal((await handleBingo(request(),env)).status,200);assert.deepEqual((await store.game(g.id)).data,after);
});
