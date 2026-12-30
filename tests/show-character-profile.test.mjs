import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePresenterProfile,presenterForShow} from '../server/show-character-profile.js';
import {normalizePlan} from '../server/plan-model.js';
import {normalizePlan as browserNormalizePlan} from '../public/plan-model.js';
import {CHARACTERS,normaliseCharacterSettings} from '../server/characters.js';
import {makeGame,generateBooks,playerGame} from '../server/bingo-model.js';
import {liveCallInstructions} from '../server/live-calls.js';
import {callInstructions} from '../server/calls.js';
import {fixedSpeechFor,characterVoiceKey} from '../server/voice-cache.js';
import {fixedSpeechText,FIXED_SHOW_SPEECH,showSpeechOptions} from '../public/bingo-speech.js';
import {showAudioScripts} from '../server/show-audio-manifest.js';
import {ShowDirector} from '../public/show-director.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleBingo} from '../server/bingo.js';
const profile=()=>({version:1,characterId:'vlampie',source:'Fictieve testgids',fields:{persona:'SHOWPRIVATE: warme jongvolwassen gastheer, licht Haags.',knowledge:'HISTORYPRIVATE: historische wijkkennis, geen huidige brandtijd.',conversationStyle:'TURNPRIVATE: stel één vraag en wacht op antwoord.',examples:'EXAMPLEPRIVATE: dit is een fictieve stijlvoorbeelddialoog.'}});
const game=()=>{const g=makeGame({title:'Fictieve ochtendshow',date:'2026-12-31T10:00:00Z',roundCount:4,brandId:'vlampie'},crypto.randomUUID(),'https://show.invalid');g.plan.leadId='vlampie';g.plan.presenterProfile=profile();return g;};
for(const normalize of [normalizePlan,browserNormalizePlan])test('Showprofiel overleeft plan-normalisatie, stemwijzigingen en ander merk worden geweigerd',()=>{
 const g=game(),before=structuredClone(g.plan);assert.deepEqual(normalize(g.plan).presenterProfile,profile());assert.deepEqual(g.plan,before);
 for(const key of ['voice','customVoiceId','speed','lipSync','speechEngine','childRules']){const bad=profile();bad.fields[key]='verboden';assert.throws(()=>normalizePresenterProfile(bad));}
 const bad=structuredClone(g.plan);bad.leadId='milo';assert.throws(()=>normalize(bad));
 const huge=profile();huge.fields.persona='x'.repeat(4001);assert.throws(()=>normalizePresenterProfile(huge));
});
test('Alle technische stemvelden en globale veiligheidsafspraken blijven identiek',()=>{
 const base=normaliseCharacterSettings('vlampie',{customVoiceId:'voice_fictional',speed:1.1}),copy=structuredClone(base),scoped=presenterForShow(base,game());
 assert.equal(scoped.persona,profile().fields.persona);
 for(const key of ['voice','customVoiceId','voiceDescription','speechEngine','speed','lipSync','childRules','revision','style','approvedMemories','memoryPolicy'])assert.deepEqual(scoped[key],base[key]);
 assert.deepEqual(base,copy);assert.equal(presenterForShow(base,{...game(),brandId:'milo'}),base);assert.equal(presenterForShow(CHARACTERS.milo,game()),CHARACTERS.milo);
 const other=game();delete other.plan.presenterProfile;assert.equal(presenterForShow(base,other),base);
});
test('Werkelijke moderne en oude gespreksinstructies krijgen alleen dit showprofiel en geen toekomstige verhalen',()=>{
 const g=game();g.plan.blocks[0].text='FUTURE_STORY_SECRET';
 const presenter=normaliseCharacterSettings('vlampie'),call={brandId:'vlampie',mode:'ai',presenter,context:{callName:'Oefengast',pronunciation:'',reason:'Fictieve test',note:'PRIVATE_CALL_NOTE',confirmedFacts:[]},source:'manual'};
 const modern=liveCallInstructions(call,g),legacy=callInstructions(g,'Oefengast',presenter);
 for(const text of [modern,legacy])for(const value of Object.values(profile().fields))assert(text.includes(value));
 for(const text of [modern,legacy])assert(!text.includes('FUTURE_STORY_SECRET'));
 assert.match(modern,/geen tools|geen hulpmiddelen/);assert.match(modern,/adres, school/);assert.match(modern,/geen nieuwe vraag/);assert.equal(call.mode,'ai');assert.equal(call.presenter,presenter);
});
test('Personagekennis en regienotities worden niet naar de gezinsapp geprojecteerd',()=>{
 const g=game();g.plan.blocks[0].presenterNote='PRIVATE_NOTE';const payload=JSON.stringify(playerGame(g,crypto.randomUUID()));
 for(const value of ['SHOWPRIVATE','HISTORYPRIVATE','TURNPRIVATE','EXAMPLEPRIVATE','PRIVATE_NOTE','presenterProfile'])assert(!payload.includes(value));
});
test('De75nummerteksten en hun stemcache blijven gelijk bij een showprofiel',async()=>{
 const base=normaliseCharacterSettings('vlampie',{customVoiceId:'voice_fictional'}),numbers=fixedSpeechFor('vlampie').filter(x=>x.id.startsWith('ball-'));assert.equal(numbers.length,75);
 const before=await Promise.all(numbers.map(x=>characterVoiceKey('fictieve-eigenaar',base,base.speed,x.text)));
 presenterForShow(base,game());
 const after=await Promise.all(numbers.map(x=>characterVoiceKey('fictieve-eigenaar',base,base.speed,x.text)));assert.deepEqual(after,before);
});
test('Alleen de Oudejaarsochtend krijgt de ochtendfinale; manifest en afspelen komen overeen',()=>{
 const g=game();g.plan.blocks.push({id:'v31-outro',type:'outro',text:'Fictieve volledige ochtendafsluiting.'});const options=showSpeechOptions(g);assert.equal(options.morning,true);
 assert(!fixedSpeechText('thanks','vlampie',options).includes('avond'));
 const d=new ShowDirector({config:{brandId:'vlampie',...options}});d.take('finale');assert.equal(d.flow.steps[0].speech,showAudioScripts(g).find(x=>x.id==='thanks').text);
 assert.equal(fixedSpeechText('thanks','milo',options),FIXED_SHOW_SPEECH.thanks);assert.equal(fixedSpeechText('thanks','vlampie'),FIXED_SHOW_SPEECH.thanks);
 for(const other of [{...g,date:'2026-12-31T19:00:00Z'},{...g,plan:{...g.plan,blocks:[]}},{...g,brandId:'milo'}])assert.equal(showSpeechOptions(other).morning,false);
});
test('Normale voorbereidings-API bewaart profiel en kaarten en herhaalt dezelfde aanvraag zonder mutatie',async t=>{
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const g=game(),store=new BingoStore(DB);generateBooks(g,4,crypto.randomUUID());await store.create(g);
 const before=(await store.game(g.id)).data,plan=structuredClone(before.plan);plan.presenterProfile.fields.persona+=' Alleen in deze show.';
 const body={plan,expectedPreparationRevision:0,requestId:crypto.randomUUID()},request=()=>new Request('https://show.invalid/api/bingo/games/'+g.id,{method:'PUT',headers:{Origin:'https://show.invalid','Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify(body)}),env={DB,AUTH_IDENTITY:{user:g.ownerId,admin:true}};
 const r=await handleBingo(request(),env);assert.equal(r.status,200,JSON.stringify(await r.json()));const after=(await store.game(g.id)).data;
 assert.deepEqual(after.plan.presenterProfile,plan.presenterProfile);for(const key of ['books','batches','settings','state','results'])assert.deepEqual(after[key],before[key]);
 assert.equal((await handleBingo(request(),env)).status,200);assert.deepEqual((await store.game(g.id)).data,after);
});
