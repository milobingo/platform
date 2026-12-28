import {test,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {CHARACTERS} from '../../server/characters.js';
import {makeGame,generateBooks,activateBlock} from '../../server/bingo-model.js';
import {BingoStore} from '../../server/bingo-store.js';
import {handleBingo} from '../../server/bingo.js';
import {createSqliteDatabase} from '../../server/node-storage.js';
import {prepareAutomaticRules} from '../../server/game-rules.js';
import {createBlock} from '../../server/plan-model.js';
import {defaultPresentation} from '../../server/presentation-model.js';
import {createBrowserAudioFixture} from '../helpers/browser-audio-fixture.mjs';
import {openClassicStudio} from '../helpers/classic-studio.mjs';
import {splitSpeechText} from '../../public/speech-text.js';
import {NUMBER_NINE_AUDIENCE} from '../../public/bingo-speech.js';

const output=process.env.AUDIO_PREPARATION_EVIDENCE_ROOT||'verification/show-audio/browser';
const defer=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

// All APIs are intercepted. Show mutations execute the actual Bingo handler
// and SQLite CAS; the audio fixture uses actual manifest/cache identities and
// a 100ms synthetic WAV. This is cold browser preloading, not a paid provider run.
async function fixture(page,testInfo,{running=false}={}){
 const origin=new URL(testInfo.project.use.baseURL).origin,owner='qa-show-audio',db=createSqliteDatabase(':memory:'),store=new BingoStore(db),game=makeGame({brandId:'milo',title:'QA automatische showaudio',date:'2027-11-18T13:30',timeZone:'Europe/Amsterdam'},owner,origin);
 const story=createBlock('story',game.plan,'milo');Object.assign(story,{title:'Het verhaal van de sterrenhoed',text:'Milo opent de sterrenhoed. Een vrolijke ster zweeft over het plein. '.repeat(8).slice(0,480),hold:0});
 const guest=createBlock('guest',game.plan,'milo');Object.assign(guest,{title:'Kapitein Kora komt op bezoek',text:'Milo verwelkomt zijn beste vriend op het Sterrenplein.',guestId:'kora',dialogue:[{speakerId:'kora',text:'Ahoy, mijn lieve vrienden! Wat zijn jullie kaarten mooi!',animation:'wave'},{speakerId:'milo',text:'Welkom, Kora! Kom er gezellig bij.',animation:'welcome'}]});
 game.plan.blocks.splice(3,0,story,guest);prepareAutomaticRules(game);generateBooks(game,1,'qa-audio-book');Object.assign(game.books[0],{accountId:'qa-family',profileId:'qa-child',name:'Sam',age:9});
 await store.editFamily('qa-family','qa-parent@example.test',family=>Object.assign(family,{accountProfileId:'qa-adult',onboardingComplete:true,profiles:[{id:'qa-adult',name:'Fictieve ouder',age:40},{id:'qa-child',name:'Sam',age:9}]}));
 if(running){game.status='running';game.startedAt=Date.now()-120000;activateBlock(game,game.plan.blocks.findIndex(block=>block.type==='round'),0);Object.assign(game.state,{paused:true,drawn:[1,2,3,4,5,6,7,8],deck:Array.from({length:75},(_,i)=>i+1),lastCommit:{token:'qa-prior-eight',number:8,index:8,at:Date.now()-20000}});}
 await store.create(game);const path='/api/bingo/games/'+game.id,audio=createBrowserAudioFixture({owner,getGame:async()=>(await store.game(game.id)).data}),state={gateText:null,gate:null,gateSeen:false,temporaryClip:null,temporaryFailures:0,missingClip:null},proof={origin,gameId:game.id,errors:[],unexpected:[],external:[],forbiddenWrites:[],bingo:[],audio:[],audioPreparationRequests:audio.requests,expectedTemporaryErrors:[]};
 await page.addInitScript(()=>{
  localStorage.setItem('mf-production','milo');window.__preparedAudioRendering={decodes:[],starts:[]};const Native=window.AudioContext;
  if(Native)window.AudioContext=class extends Native{
   async decodeAudioData(bytes,...args){const result=await super.decodeAudioData(bytes,...args);window.__preparedAudioRendering.decodes.push({at:Date.now(),duration:result.duration,frames:result.length});return result;}
   createBufferSource(){const source=super.createBufferSource(),start=source.start.bind(source);source.start=(...args)=>{window.__preparedAudioRendering.starts.push({at:Date.now(),duration:source.buffer?.duration,frames:source.buffer?.length,state:this.state});return start(...args);};return source;}
  };
 });
 page.on('pageerror',error=>proof.errors.push(error.message));page.on('console',message=>{if(message.type()!=='error')return;const entry={text:message.text(),url:message.location().url};if(state.temporaryClip&&entry.url===origin+'/api/openai/speech'&&/server responded with a status of 503/.test(entry.text))proof.expectedTemporaryErrors.push(entry);else proof.errors.push(entry);});
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),method=request.method();
  if(url.origin!==origin){proof.external.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
  if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
  if(!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/auth/'))return route.continue();
  if(method==='POST'&&['/api/openai/show-audio','/api/openai/speech'].includes(url.pathname)){
   const body=request.postDataJSON(),record={path:url.pathname,at:Date.now(),gameId:body.gameId,text:body.text,characterId:body.characterId,key:body.expectedKey,cacheOnly:body.cacheOnly};proof.audio.push(record);
   if(url.pathname.endsWith('/show-audio')&&state.missingClip){const manifest=await audio.manifest();manifest.items.find(item=>item.key===state.missingClip).ready=false;manifest.ready--;manifest.complete=false;record.simulatedMissingCache=true;record.completedAt=Date.now();return route.fulfill({json:manifest});}
   if(url.pathname.endsWith('/speech')&&body.expectedKey===state.temporaryClip&&state.temporaryFailures>0){state.temporaryFailures--;record.simulatedTemporaryFailure=true;return route.fulfill({status:503,headers:{'Retry-After':'2'},json:{error:{code:'connection',message:'Gesimuleerde tijdelijke verbindingsfout'}}});}
   if(url.pathname.endsWith('/speech')&&body.text===state.gateText){state.gateSeen=true;await state.gate.promise;}
   await audio.handle(route);record.completedAt=Date.now();return;
  }
  const read=method==='GET'&&['/api/bingo/games',path,'/api/bingo/families'].includes(url.pathname),write=method==='PUT'&&url.pathname===path||method==='POST'&&['start','activate','heartbeat','pause','reserve','commit','audio-cue'].some(action=>url.pathname===path+'/'+action);
  if(read||write){const body=write?request.postDataJSON():undefined,record={path:url.pathname,method,at:Date.now(),...(body?{body}:{})};proof.bingo.push(record);const response=await handleBingo(new Request(request.url(),{method,headers:request.headers(),...(body?{body:JSON.stringify(body)}:{})}),{DB:db,AUTH_IDENTITY:{user:owner,email:'regie@example.test',admin:true}});record.status=response.status;record.completedAt=Date.now();return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});}
  if(method!=='GET'){proof.forbiddenWrites.push({path:url.pathname,method});return route.fulfill({status:403,json:{error:{message:'Only isolated show/preparation operations are allowed.'}}});}
  let body;
  if(url.pathname==='/api/auth/session')body={authenticated:true,user:owner,email:'regie@example.test',role:'regie',local:false,configured:true,localAvailable:false};
  else if(url.pathname===path+'/chat'||url.pathname===path+'/chat/stream'){
   body={...(url.searchParams.has('after')?{events:[]}:{messages:[]}),cursor:0,hasMore:false,self:{memberId:'qa-audio-host',role:'host',mutedUntil:0,canSend:true,reason:'',profiles:[]},serverTime:Date.now()};
   if(url.pathname.endsWith('/stream'))return route.fulfill({body:`event: sync\ndata: ${JSON.stringify({...body,reconnect:true})}\n\n`,headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'private, no-store'}});
  }else if(url.pathname===path+'/chat/members')body={members:[],serverTime:Date.now()};
  else if(url.pathname==='/api/characters')body={characters:Object.values(CHARACTERS),revision:0};
  else if(url.pathname==='/api/openai/status')body={configured:true,canManage:true,source:'environment',environmentConfigured:true,revision:'qa-synthetic-only',liveVerified:false};
  else if(url.pathname==='/api/livekit/settings')body={configured:false,canManage:true,source:'none',environmentConfigured:false,revision:null};
  else if(url.pathname==='/api/live-calls')body={call:null,serverTime:Date.now()};
  else if(url.pathname==='/api/output')body={state:null,serverTime:Date.now()};
  else if(url.pathname==='/api/presentation/document')body={document:defaultPresentation(),revision:0};
  else{proof.unexpected.push(url.pathname+url.search);return route.fulfill({status:404,json:{error:{message:'Unknown isolated audio QA endpoint.'}}});}
  return route.fulfill({json:body,headers:{'Cache-Control':'private, no-store'}});
 });
 // The dialogue bank and automatic 15-second draw are specific to version A.
 // Keep their real controls in the isolated browser, outside the Vlampie app.
 await openClassicStudio(page);
 return {game,story,guest,audio,state,proof,read:async()=>(await store.game(game.id)).data,mutate:operation=>store.mutate(game.id,{},operation),close:()=>db.close()};
}

async function saveProof(name,h,page){const rendering=await page.evaluate(()=>window.__preparedAudioRendering).catch(()=>null),played=[...(rendering?.starts||[]),...(h.proof.beforeReloadAudio?.starts||[])].some(start=>start.duration>.09&&start.duration<.11&&start.state==='running');await mkdir(output,{recursive:true});await writeFile(`${output}/${name}.json`,JSON.stringify({observedAt:new Date().toISOString(),actualBrowserRendering:true,actualWebAudioDecodeAndPlayback:played,actualBingoHandlers:true,actualSQLiteCAS:true,coldBrowserMemory:true,serverPreparedAudioIsSyntheticFixture:true,syntheticWavDurationMs:100,actualProviderCalls:false,actualAccountWrites:false,actualOBSInstallation:false,scope:'All transport is intercepted; mutations exist only in this test in-memory database.',...h.proof,audioRendering:rendering},null,2)+'\n');}
async function shot(page,name){await mkdir(output+'/screenshots',{recursive:true});await page.screenshot({path:`${output}/screenshots/${name}.png`,fullPage:false});}
const speechRequests=proof=>proof.audio.filter(request=>request.path==='/api/openai/speech');
const starts=proof=>proof.bingo.filter(request=>request.path.endsWith('/start'));
async function ready(page,total){const section=page.locator('section[aria-label="Audio voorbereiden"]');await expect(section).toBeVisible();await expect(section.locator(':scope>p').first()).toHaveText(`Alle ${total} vaste stemfragmenten zijn ingeladen in de regie.`,{timeout:30000});}
function assertBoundaries(proof){expect(proof.errors).toEqual([]);expect(proof.external).toEqual([]);expect(proof.unexpected).toEqual([]);expect(proof.forbiddenWrites).toEqual([]);expect(proof.bingo.every(request=>request.status===200)).toBe(true);}

test('manual audio preparation survives one temporary clip failure and finishes without reloading prepared clips or starting the show; isolated API',async({page},testInfo)=>{
 const h=await fixture(page,testInfo);
 try{
  const manifest=await h.audio.manifest();h.state.temporaryClip=manifest.items[0].key;h.state.temporaryFailures=1;
  await page.goto('/#/overview');const preparation=page.locator('section[aria-label="Audio voorbereiden"]');await preparation.getByRole('button',{name:'Audio voorbereiden',exact:true}).click();
  await expect(preparation.getByText(/Tijdelijke onderbreking/)).toBeVisible();await ready(page,manifest.total);
  const requests=speechRequests(h.proof);expect(requests).toHaveLength(manifest.total+1);expect(requests.filter(request=>request.key===h.state.temporaryClip)).toHaveLength(2);
  for(const item of manifest.items.slice(1))expect(requests.filter(request=>request.key===item.key)).toHaveLength(1);
  expect(requests.every(request=>request.cacheOnly)).toBe(true);expect(starts(h.proof)).toHaveLength(0);expect((await h.read()).status).toBe('draft');expect(h.proof.expectedTemporaryErrors).toHaveLength(1);assertBoundaries(h.proof);
 }finally{await saveProof('temporary-preparation-recovery',h,page);await page.close();await h.close();}
});

test('resuming a running show with missing cached audio preserves its pause and never generates replacement speech; isolated API',async({page},testInfo)=>{
 const h=await fixture(page,testInfo,{running:true});
 try{
  const manifest=await h.audio.manifest();h.state.missingClip=manifest.items[0].key;const before=await h.read();
  await page.goto('/#/overview');await expect(page.getByRole('button',{name:'Hervat regie',exact:true})).toBeVisible();await page.waitForTimeout(1100);expect(h.proof.audio).toHaveLength(0);
  await page.getByRole('button',{name:'Hervat regie',exact:true}).click();await expect(page.locator('.mf-toast[role="alert"]')).toContainText(/voorbereid|ontbre|opgeslagen|herstel/);
  expect(h.proof.audio.some(request=>request.simulatedMissingCache)).toBe(true);expect(speechRequests(h.proof).every(request=>request.cacheOnly===true)).toBe(true);expect(starts(h.proof)).toHaveLength(0);
  expect(h.proof.bingo.filter(request=>request.method!=='GET').every(request=>request.path.endsWith('/heartbeat'))).toBe(true);
  const after=await h.read();expect(after.status).toBe('running');expect(after.state.paused).toBe(true);expect(after.state.drawn).toEqual(before.state.drawn);expect(after.state.lastCommit).toEqual(before.state.lastCommit);expect(after.state.epoch).toBe(before.state.epoch);expect(after.plan).toEqual(before.plan);
  h.proof.missingCache={simulated:true,serverManifestIncomplete:true,noGeneration:true,noStart:true,noGameplayMutation:true,pausePreserved:true};assertBoundaries(h.proof);
 }finally{await saveProof('running-cache-missing-keeps-pause',h,page);await page.close();await h.close();}
});

test('saved Milo generates audio only after the explicit button, marks edits stale and starts after the last audio byte; isolated API',async({page},testInfo)=>{
 test.setTimeout(90000);await page.setViewportSize({width:1366,height:900});await page.emulateMedia({reducedMotion:'reduce'});const h=await fixture(page,testInfo);
 try{
  const initial=await h.audio.manifest();await page.goto('/#/overview');await expect(page.locator('.mf-top-show>strong')).toHaveText(h.game.title);const prep=page.locator('section[aria-label="Audio voorbereiden"]');await expect(prep.getByRole('button',{name:'Audio voorbereiden',exact:true})).toBeVisible();await page.waitForTimeout(1100);expect(h.proof.audio).toHaveLength(0);await page.getByRole('navigation',{name:'Show voorbereiden'}).getByRole('button',{name:'Start show',exact:false}).click();await page.locator('main#mf-main').getByRole('button',{name:'Start show',exact:true}).click();await expect(page.locator('.mf-toast[role="alert"]')).toContainText('De vaste showaudio is nog niet voorbereid.');expect(h.proof.audio).toHaveLength(0);expect(starts(h.proof)).toHaveLength(0);h.proof.noGenerationOnLoadOrStart=true;await prep.getByRole('button',{name:'Audio voorbereiden',exact:true}).click();await ready(page,initial.total);await page.getByRole('navigation',{name:'Show voorbereiden'}).getByRole('button',{name:'Voorbereiden',exact:false}).click();expect(speechRequests(h.proof)).toHaveLength(initial.total);expect(new Set(speechRequests(h.proof).map(request=>request.key)).size).toBe(initial.total);expect(speechRequests(h.proof).every(request=>request.cacheOnly)).toBe(true);
  expect(initial.items.filter(item=>item.kind==='number')).toHaveLength(75);expect(initial.items.filter(item=>item.sources.some(source=>source.id===h.story.id))).toHaveLength(splitSpeechText(h.story.text).length);expect(initial.items.some(item=>item.characterId==='kora'&&item.kind==='dialogue')).toBe(true);expect(initial.items.some(item=>item.id===NUMBER_NINE_AUDIENCE.id)).toBe(true);h.proof.initialManifest={fingerprint:initial.fingerprint,total:initial.total,numberCalls:75,longStoryCharacters:h.story.text.length,longStoryParts:splitSpeechText(h.story.text).length,guestDialoguePrepared:true};await shot(page,'overview-bank-ready');
  await page.getByRole('button',{name:'Draaiboek bewerken',exact:true}).click();const main=page.locator('main#mf-main');await main.locator('.mf-cue-list').getByRole('button',{name:new RegExp(h.story.title)}).click();const storyText=main.getByLabel('Wat zegt het personage?',{exact:false});await expect(storyText).toHaveValue(h.story.text);const updatedStory='Het licht van Milo’s hoed danst vrolijk over de bingokaarten. '.repeat(9).slice(0,490);await storyText.fill(updatedStory);await expect(main.locator('[data-save-status="saved"]')).toContainText('Opgeslagen');await expect.poll(async()=>(await h.read()).plan.blocks.find(block=>block.id===h.story.id).text).toBe(updatedStory);
  await page.goto('/#/overview');const changed=await h.audio.manifest();await expect(prep.getByRole('button',{name:'Gewijzigde audio voorbereiden',exact:true})).toBeVisible();await page.waitForTimeout(1100);expect(speechRequests(h.proof)).toHaveLength(initial.total);h.proof.noGenerationOnEdit=true;await prep.getByRole('button',{name:'Gewijzigde audio voorbereiden',exact:true}).click();await ready(page,changed.total);const oldKeys=new Set(initial.items.map(item=>item.key)),changedOnly=changed.items.filter(item=>!oldKeys.has(item.key));expect(changedOnly.length).toBeGreaterThan(0);expect(speechRequests(h.proof)).toHaveLength(initial.total+changedOnly.length);expect(speechRequests(h.proof).slice(initial.total).map(request=>request.key).sort()).toEqual(changedOnly.map(item=>item.key).sort());h.proof.editedStory={fingerprint:changed.fingerprint,newKeys:changedOnly.length,oldKeysReused:true};
  await page.getByRole('button',{name:'Draaiboek bewerken',exact:true}).click();await main.locator('.mf-cue-list').getByRole('button',{name:new RegExp(h.guest.title)}).click();const guestText='Ahoy! Een nieuwe magische groet voor alle bingovrienden.';h.state.gateText=guestText;h.state.gate=defer();await main.getByLabel(/^Tekst beurt 1/).fill(guestText);await main.getByRole('tab',{name:'Startcheck',exact:true}).click();const start=main.getByRole('button',{name:'Start show',exact:true});await expect(start).toBeEnabled();const beforeManual=speechRequests(h.proof).length;await start.click();await expect(page.locator('.mf-toast[role="alert"]')).toContainText('Het draaiboek of een stem is gewijzigd.');expect(speechRequests(h.proof)).toHaveLength(beforeManual);expect(starts(h.proof)).toHaveLength(0);await prep.getByRole('button',{name:'Gewijzigde audio voorbereiden',exact:true}).click();await expect.poll(()=>h.state.gateSeen).toBe(true);await start.click();await page.waitForTimeout(200);expect(starts(h.proof)).toHaveLength(0);expect((await h.read()).status).toBe('draft');await expect(main.getByRole('button',{name:'Even bezig…',exact:true})).toBeVisible();h.proof.startWaitedForAudio=true;h.proof.audioGateReleasedAt=Date.now();h.state.gate.resolve();
  await expect(page).toHaveURL(/#\/live/);await expect.poll(async()=>(await h.read()).status).toBe('running');expect(starts(h.proof)).toHaveLength(1);expect(starts(h.proof)[0].at).toBeGreaterThanOrEqual(h.proof.audioGateReleasedAt);expect((await h.read()).events.filter(event=>event.type==='show-started')).toHaveLength(1);expect((await h.read()).plan.blocks.find(block=>block.id===h.guest.id).dialogue[0].text).toBe(guestText);const final=await h.audio.manifest(),allExpected=new Set([...initial.items,...changed.items,...final.items].map(item=>item.key));expect(speechRequests(h.proof)).toHaveLength(allExpected.size);expect(new Set(speechRequests(h.proof).map(request=>request.key)).size).toBe(allExpected.size);h.proof.finalManifest={fingerprint:final.fingerprint,total:final.total,singleStart:true,manualSaveRequired:false,manualAudioPreparationRequired:true};await shot(page,'single-start-after-audio');assertBoundaries(h.proof);
 }finally{h.state.gate?.resolve();await saveProof('manual-bank-and-start',h,page);await page.close();await h.close();}
});

test('prepared live Milo speaks two official balls 15 seconds apart with no hot speech requests, then pause/reload preserves the show; isolated API',async({page},testInfo)=>{
 test.setTimeout(120000);await page.setViewportSize({width:1366,height:900});await page.emulateMedia({reducedMotion:'reduce'});const h=await fixture(page,testInfo,{running:true});
 try{
  const manifest=await h.audio.manifest();await page.goto('/#/overview');await expect(page.getByRole('button',{name:'Hervat regie',exact:true})).toBeVisible();await page.waitForTimeout(1100);expect(h.proof.audio).toHaveLength(0);await page.getByRole('button',{name:'Hervat regie',exact:true}).click();await expect(page).toHaveURL(/#\/live/);const preloaded=speechRequests(h.proof).length;expect(preloaded).toBe(manifest.total);expect(speechRequests(h.proof).every(request=>request.cacheOnly)).toBe(true);const essentials=page.locator('.mf-live-essentials'),timer=essentials.getByRole('timer',{name:'Volgende officiële bal'});await expect(essentials.locator('.mf-live-ball')).toHaveText('8');await expect(timer).toContainText('Gepauzeerd');expect((await h.read()).state.drawn).toEqual([1,2,3,4,5,6,7,8]);
  const resumedAt=Date.now();await essentials.getByRole('button',{name:'Hervat',exact:true}).click();await expect(essentials.getByRole('button',{name:'Pauze',exact:true})).toBeEnabled();await expect.poll(async()=>(await h.read()).state.drawn.length,{timeout:22000}).toBe(9);await expect(essentials.locator('.mf-live-ball')).toHaveText('9');const first=(await h.read()).state.lastCommit;expect(first.at-resumedAt).toBeGreaterThanOrEqual(15000);await expect.poll(async()=>Boolean((await h.read()).audioCues?.[NUMBER_NINE_AUDIENCE.id]),{timeout:7000}).toBe(true);await expect.poll(async()=>(await h.read()).state.drawn.length,{timeout:20000}).toBe(10);await expect(essentials.locator('.mf-live-ball')).toHaveText('10');const second=(await h.read()).state.lastCommit,gap=second.at-first.at;expect(gap).toBeGreaterThanOrEqual(15000);expect(gap).toBeLessThan(17000);expect(speechRequests(h.proof)).toHaveLength(preloaded);expect(starts(h.proof)).toHaveLength(0);await expect.poll(()=>page.evaluate(()=>window.__preparedAudioRendering.starts.filter(start=>start.duration>.09&&start.duration<.11&&start.state==='running').length)).toBeGreaterThanOrEqual(3);
  h.proof.cadence={first:{number:first.number,at:first.at},second:{number:second.number,at:second.at},gapMs:gap,fullBrowserAndServerWallClock:true,hotSpeechRequests:0,numberNineReceipt:(await h.read()).audioCues[NUMBER_NINE_AUDIENCE.id]};await essentials.getByRole('button',{name:'Pauze',exact:true}).click();await expect.poll(async()=>(await h.read()).state.paused).toBe(true);await expect(timer).toContainText('Gepauzeerd');const paused=await h.read();await page.waitForTimeout(16000);expect((await h.read()).state.drawn).toEqual(paused.state.drawn);expect((await h.read()).state.lastCommit).toEqual(paused.state.lastCommit);expect(speechRequests(h.proof)).toHaveLength(preloaded);h.proof.pauseHeldAcrossAnEntireInterval=true;h.proof.beforeReloadAudio=await page.evaluate(()=>window.__preparedAudioRendering);await shot(page,'live-two-official-balls-paused');
  // An isolated server-observed claim window must survive loading the bank and
  // restoring the view; this does not simulate validation of a real claim.
  await h.mutate(game=>{game.state.phase='window';game.state.window={id:'qa-audio-window',status:'open',startedAt:Date.now(),endsAt:Date.now()+600000,frozenAt:game.state.drawn.length,announcements:[],claims:[]};});await expect(timer).toContainText('BINGO-meldvenster',{timeout:7000});await expect(essentials.getByRole('button',{name:'Hervat',exact:true})).toBeDisabled();h.proof.syntheticBingoWindow=true;const window=(await h.read()).state.window;
  await page.reload();await expect(page.locator('.mf-top-show>strong')).toHaveText(h.game.title);await expect(essentials.locator('.mf-live-ball')).toHaveText('10');await expect(timer).toContainText('BINGO-meldvenster');await expect(page.getByRole('button',{name:'Hervat regie',exact:true})).toBeVisible();await page.waitForTimeout(1100);expect(speechRequests(h.proof)).toHaveLength(preloaded);await expect.poll(async()=>((await h.read()).state.control?.until||0)<=Date.now(),{timeout:17000}).toBe(true);h.proof.previousRegieLeaseExpired=true;const writesBefore=h.proof.bingo.length;await page.getByRole('button',{name:'Hervat regie',exact:true}).click();await expect(page.getByRole('button',{name:'Hervat regie',exact:true})).toHaveCount(0);await expect.poll(()=>speechRequests(h.proof).length,{timeout:15000}).toBe(preloaded+manifest.total);expect(speechRequests(h.proof).slice(preloaded).every(request=>request.cacheOnly)).toBe(true);expect(h.proof.bingo.slice(writesBefore).filter(request=>request.method!=='GET').every(request=>request.path.endsWith('/heartbeat'))).toBe(true);await expect(timer).toContainText('BINGO-meldvenster');await expect(essentials.getByRole('button',{name:'Hervat',exact:true})).toBeDisabled();expect((await h.read()).state.drawn).toEqual(paused.state.drawn);expect((await h.read()).state.epoch).toBe(paused.state.epoch);expect((await h.read()).state.window).toEqual(window);expect((await h.read()).audioCues[NUMBER_NINE_AUDIENCE.id]).toEqual(h.proof.cadence.numberNineReceipt);expect(starts(h.proof)).toHaveLength(0);h.proof.reload={sameGame:true,sameRoundEpoch:true,sameDrawn:true,paused:true,openBingoWindowPreserved:true,noAutomaticReloadGeneration:true,bankRestoredByResumeRegie:true,noManualPreparationAfterReload:true,cacheOnly:true,noGameplayMutation:true,numberNineReceiptPreserved:true};assertBoundaries(h.proof);
 }finally{await saveProof('live-cadence-and-reload',h,page);await page.close();await h.close();}
});
