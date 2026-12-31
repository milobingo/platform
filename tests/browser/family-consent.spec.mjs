import {test,expect} from '@playwright/test';
import {createSqliteDatabase} from '../../server/node-storage.js';
import {BingoStore} from '../../server/bingo-store.js';
import {handleBingo} from '../../server/bingo.js';
import {handleLiveFeed} from '../../server/live-feed.js';
import {handlePlayerAuth} from '../../server/player-auth.js';
import {makeGame,generateBooks} from '../../server/bingo-model.js';
import {publishGameRules} from '../../server/game-rules.js';

async function fixture(page,testInfo,{running=false,owned=1,lost=0}={}){
 const origin=new URL(testInfo.project.use.baseURL).origin,DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB),user=crypto.randomUUID(),people=[{id:crypto.randomUUID(),name:'Noor',age:38},{id:crypto.randomUUID(),name:'Sem',age:9}],env={DB,AUTH_IDENTITY:{user,email:'fictional@example.invalid',method:'supabase'}};
 await store.editFamily(user,'fictional@example.invalid',f=>Object.assign(f,{profiles:people,ownerName:'Noor',accountProfileId:people[0].id,onboardingComplete:true}));
 const game=makeGame({title:'Fictieve toestemmingsproef',brandId:'vlampie',date:'2029-12-31T10:00:00Z'},crypto.randomUUID(),origin);game.production={calls:{enabled:true}};generateBooks(game,3,crypto.randomUUID());for(const book of game.books.slice(0,owned))Object.assign(book,{accountId:user,profileId:people[0].id,name:'Noor',age:38});publishGameRules(game);if(running){game.status='running';game.startedAt=Date.now();}await store.create(game);
 const proof={writes:[],errors:[],external:[]},state={lost,failure:false};page.on('pageerror',error=>proof.errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;if(url.origin!==origin){proof.external.push(url.origin);return route.abort();}if(!path.startsWith('/api/'))return route.continue();
  if(path==='/api/auth/session')return route.fulfill({json:{authenticated:true,role:'player',configured:true}});
  if(path==='/api/live-calls')return route.fulfill({json:{calls:[],call:null,serverTime:Date.now()}});
  if(request.method()==='POST')proof.writes.push({path,body:request.postDataJSON()});
  if(path.endsWith('/call-consent')&&state.failure)return route.fulfill({status:503,json:{error:{message:'Fictieve verbindingsstoring'}}});
  const handler=path.startsWith('/api/player/')?handlePlayerAuth:path.endsWith('/live')?handleLiveFeed:handleBingo,response=await handler(new Request(url,{method:request.method(),headers:await request.allHeaders(),body:request.postDataBuffer()}),env);
  if(path.endsWith('/call-consent')&&response.ok&&state.lost-->0)return route.abort('connectionreset');
  if(path.endsWith('/call-consent')&&response.ok&&state.cleanupPending){const value=await response.json();value.callCleanup={pending:true,message:'De beltoestemming is ingetrokken. De regie controleert de afsluiting; de trekking blijft geblokkeerd.'};return route.fulfill({json:value});}
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 return {game,people,user,store,proof,state,read:async()=>(await store.game(game.id)).data,close:async()=>{if(!page.isClosed())await page.unrouteAll({behavior:'wait'});DB.close();}};
}
const dialog=page=>page.getByRole('dialog',{name:'Mag Vlampie jullie bellen?',exact:true});
const choice=(root,name)=>root.getByRole('button',{name,exact:true});

for(const [width,height] of [[390,844],[1024,768],[1366,800]])test('beltoestemming verschijnt in stijl; Nee blijft na verversen bewaard op '+width,async({page},testInfo)=>{
 const h=await fixture(page,testInfo);
 try{
  await page.setViewportSize({width,height});await page.goto('/spelen?spel='+h.game.id);const modal=dialog(page);await expect(modal).toBeVisible();await expect(modal).toContainText('Vlampie wil spelers graag bellen als ze bingo hebben of voor een leuk gesprekje, mag hij jou/jullie bellen via deze pagina?');
  for(const name of ['Ja voor alle spelers','Selectie van spelers','Nee'])await expect(choice(modal,name)).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:testInfo.outputPath('beltoestemming-'+width+'.png')});
  await choice(modal,'Nee').click();await expect(modal).toHaveCount(0);expect((await h.read()).participation.every(e=>e.callConsentChoice==='no'&&!e.callConsentEnabled)).toBe(true);await page.reload();await expect(page.locator('.vs-shell')).toBeVisible();await expect(modal).toHaveCount(0);expect(h.proof.writes.filter(w=>w.path.endsWith('/call-consent'))).toHaveLength(1);expect(h.proof.errors).toEqual([]);
 }finally{await page.close();await h.close();}
});
test('Ja voor alle spelers vraagt oudertoestemming en dubbele tikken geven één bevestigde opdracht',async({page},testInfo)=>{
 const h=await fixture(page,testInfo);
 try{
  await page.setViewportSize({width:390,height:844});await page.goto('/spelen?spel='+h.game.id);const modal=dialog(page);await choice(modal,'Ja voor alle spelers').click();await expect(modal.getByText('Toestemming voor alle spelers',{exact:true})).toBeVisible();await expect(choice(modal,'Toestemming opslaan')).toBeDisabled();await modal.getByRole('checkbox').check();
  await choice(modal,'Toestemming opslaan').evaluate(button=>{button.click();button.click();});await expect(modal).toHaveCount(0);const saved=await h.read();expect(saved.participation.every(e=>e.callConsentEnabled&&!e.micChecked&&!e.technicalReadyAt)).toBe(true);expect(h.proof.writes.filter(w=>w.path.endsWith('/call-consent'))).toHaveLength(1);await page.reload();await expect(page.locator('.vs-shell')).toBeVisible();await expect(dialog(page)).toHaveCount(0);expect(h.proof.errors).toEqual([]);
 }finally{await page.close();await h.close();}
});
test('selectie is per speler en een verloren antwoord herhaalt dezelfde opdracht zonder dubbele toestemming',async({page},testInfo)=>{
 const h=await fixture(page,testInfo,{owned:0,lost:1});
 try{
  await page.goto('/spelen?spel='+h.game.id);const modal=dialog(page);await choice(modal,'Selectie van spelers').click();await modal.getByRole('checkbox',{name:'Sem',exact:true}).check();await modal.getByRole('checkbox',{name:/Ik geef als ouder/}).check();await choice(modal,'Toestemming opslaan').click();await expect(modal).toHaveCount(0);
  const saved=await h.read();expect(saved.participation.find(e=>e.profileId===h.people[0].id).callConsentChoice).toBe('no');expect(saved.participation.find(e=>e.profileId===h.people[1].id).callConsentChoice).toBe('yes');expect(saved.callConsentRevisions[h.user]).toBe(1);expect(saved.books.every(b=>!b.accountId)).toBe(true);
  const writes=h.proof.writes.filter(w=>w.path.endsWith('/call-consent'));expect(writes).toHaveLength(2);expect(writes[0].body).toEqual(writes[1].body);expect(h.proof.errors).toEqual([]);
 }finally{await page.close();await h.close();}
});
test('een fout sluit de modal niet en een retry bevestigt de oorspronkelijke keuze',async({page},testInfo)=>{
 const h=await fixture(page,testInfo);
 try{
  await page.goto('/spelen?spel='+h.game.id);h.state.failure=true;const modal=dialog(page);await choice(modal,'Nee').click();await expect(modal.getByRole('alert')).toContainText('Fictieve verbindingsstoring');expect((await h.read()).participation||[]).toEqual([]);h.state.failure=false;await choice(modal,'Nee').click();await expect(modal).toHaveCount(0);const writes=h.proof.writes.filter(w=>w.path.endsWith('/call-consent'));expect(writes).toHaveLength(4);for(const write of writes)expect(write.body).toEqual(writes[0].body);expect(h.proof.errors).toEqual([]);
 }finally{await page.close();await h.close();}
});
test('laatkomer ziet tijdens de show een werkende QR-koppeling met behoud van kaart en serverballen',async({page},testInfo)=>{
 const h=await fixture(page,testInfo,{running:true});
 try{
  const book=h.game.books[1],before=await h.read();await page.goto('/spelen?spel='+h.game.id+'&boek='+book.token);await choice(page,'Koppelen').click();const link=page.getByRole('dialog',{name:'Een eigen boekje voor iedere speler.',exact:true});await expect(link).toBeVisible();await choice(link,'Koppel dit boekje').click();await expect(link).toHaveCount(0);const modal=dialog(page);await expect(modal).toBeVisible();await choice(modal,'Nee').click();
  const saved=await h.read(),after=saved.books.find(b=>b.id===book.id);expect(after.accountId).toBe(h.user);expect(after.profileId).toBe(h.people[0].id);expect(after.cards).toEqual(book.cards);expect(after.token).toBe(book.token);expect(after.code).toBe(book.code);expect(saved.state).toEqual(before.state);expect(saved.results).toEqual(before.results);await page.reload();await expect(page.getByRole('button',{name:'Boekje koppelen',exact:true})).toBeEnabled();expect(h.proof.errors).toEqual([]);
 }finally{await page.close();await h.close();}
});

test('een nog niet afgesloten belverbinding blijft na de opgeslagen Nee als waarschuwing zichtbaar',async({page},testInfo)=>{
 const h=await fixture(page,testInfo);
 try{await page.goto('/spelen?spel='+h.game.id);h.state.cleanupPending=true;await choice(dialog(page),'Nee').click();await expect(dialog(page)).toHaveCount(0);await expect(page.getByRole('alert').filter({hasText:'De beltoestemming is ingetrokken.'})).toContainText('trekking blijft geblokkeerd');expect((await h.read()).participation.every(e=>e.callConsentChoice==='no')).toBe(true);expect(h.proof.errors).toEqual([]);}finally{await page.close();await h.close();}
});
