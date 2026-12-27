import {test,expect} from '@playwright/test';
import {createSqliteDatabase} from '../../server/node-storage.js';
import {BingoStore} from '../../server/bingo-store.js';
import {handleBingo} from '../../server/bingo.js';
import {makeGame,generateBooks} from '../../server/bingo-model.js';
import {CHARACTERS} from '../../server/characters.js';
import {defaultPresentation} from '../../server/presentation-model.js';
import {openClassicStudio} from '../helpers/classic-studio.mjs';

async function fixture(page,testInfo,{classic=false,running=false,lostResponse=false,restoreError=false,speech=false}={}){
 const origin=new URL(testInfo.project.use.baseURL).origin,owner='archive-browser-owner',brandId=classic?'milo':'vlampie',db=createSqliteDatabase(':memory:'),store=new BingoStore(db);
 const source=makeGame({brandId,title:'Vlampies bewaarde familieshow',date:'2027-12-31T10:00:00Z'},owner,origin);
 if(speech)source.plan.manualCues=[{id:'speech-wait',title:'Vlampie houdt de spanning erin',text:'Fijn dat jullie er zijn. We wachten samen rustig op het volgende showmoment.',speakerId:'vlampie',condition:'always',notes:'Alleen gebruiken tijdens een bewuste pauze.'}];
 generateBooks(source,2,'archive-isolated-batch');source.books[0].accountId='archive-fictional-family';source.books[0].profileId='archive-fictional-player';
 source.status=speech?'draft':running?'running':'finished';source.state.paused=running;source.results=[{id:'archive-test-result',type:'bingo',acknowledged:true,winner:{ticket:source.books[0].ticket,name:'Fictieve deelnemer'}}];source.orders=[{id:'archive-test-order',status:'fulfilled',bookIds:source.books.map(book=>book.id)}];
 await store.create(source);const before=structuredClone(source),proof={writes:[],unexpected:[],errors:[]},state={lost:lostResponse?3:0,restoreError};
 await page.addInitScript(brand=>localStorage.setItem('mf-production',brand),brandId);page.on('pageerror',error=>proof.errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());if(url.origin!==origin)return route.abort('blockedbyclient');if(url.pathname==='/favicon.ico')return route.fulfill({status:204});if(!url.pathname.startsWith('/api/'))return route.continue();
  const archive=/^\/api\/bingo\/games\/[^/]+\/(archive|restore)$/.test(url.pathname),readGame=request.method()==='GET'&&/^\/api\/bingo\/games(?:\/[^/]+)?$/.test(url.pathname);
  if(readGame||archive&&request.method()==='POST'){
   if(archive){proof.writes.push({path:url.pathname,body:request.postDataJSON()});if(state.restoreError&&url.pathname.endsWith('/restore')){state.restoreError=false;return route.fulfill({status:422,json:{error:{code:'temporary-fixture',message:'Herstellen is nog niet bevestigd. Probeer opnieuw.'}}});}}
   const headers=new Headers(request.headers());headers.set('Origin',origin);const response=await handleBingo(new Request(url.href,{method:request.method(),headers,...(request.method()!=='GET'?{body:request.postData()}:{} )}),{DB:db,AUTH_IDENTITY:{user:owner,admin:true}}),json=await response.json();
   if(archive){proof.writes.at(-1).status=response.status;proof.writes.at(-1).replayed=!!json.replayed;if(response.ok&&state.lost-->0)return route.fulfill({status:503,json:{error:{code:'unavailable',message:'De archiefbevestiging is weggevallen. Probeer dezelfde actie opnieuw.'}}});}
   return route.fulfill({status:response.status,json});
  }
  if(request.method()!=='GET'){proof.unexpected.push(request.method()+' '+url.pathname);return route.fulfill({status:403,json:{error:{message:'Only isolated archive writes allowed.'}}});}
  let json;
  if(url.pathname==='/api/auth/session')json={authenticated:true,role:'regie',user:owner,configured:true,email:'archive@example.invalid',localAvailable:false};
  else if(url.pathname==='/api/characters')json={characters:Object.values(CHARACTERS),revision:0};
  else if(url.pathname==='/api/openai/status'||url.pathname==='/api/livekit/settings')json={configured:false,canManage:true,source:'none',environmentConfigured:false};
  else if(url.pathname==='/api/live-calls')json={call:null,serverTime:Date.now()};
  else if(url.pathname==='/api/output')json={state:null,serverTime:Date.now()};
  else if(url.pathname==='/api/presentation/document')json={document:defaultPresentation(),revision:0};
  else if(url.pathname==='/api/bingo/families')json={families:[]};
  else if(url.pathname==='/api/bingo/orders')json={orders:[]};
  else if(/\/chat(?:\/stream)?$/.test(url.pathname)){json={messages:[],events:[],cursor:0,hasMore:false,self:{memberId:owner,role:'host',canSend:true,profiles:[]},serverTime:Date.now()};if(url.pathname.endsWith('/stream'))return route.fulfill({body:'event: sync\ndata: '+JSON.stringify({...json,reconnect:true})+'\n\n',headers:{'Content-Type':'text/event-stream'}});}
  else if(url.pathname.endsWith('/chat/members'))json={members:[],serverTime:Date.now()};
  else if(url.pathname.endsWith('/moments'))json={version:1,gameId:source.id,revision:0,prizes:[],draws:[],raffles:[]};
  else{proof.unexpected.push(request.method()+' '+url.pathname);return route.fulfill({status:404,json:{error:{message:'Unknown isolated archive endpoint.'}}});}
  return route.fulfill({json});
 });
 if(classic)await openClassicStudio(page);
 return {source,before,proof,read:async()=>(await store.game(source.id)).data,close:()=>db.close()};
}
function unchanged(game,before){for(const key of ['books','batches','results','orders','plan','settings','state'])expect(game[key]).toEqual(before[key]);}
for(const classic of [false,true])test.describe(classic?'Classic show archief':'Vlampie Next show archief',()=>{
 test('archiveren, zoeken, openen en herstellen over herladen bewaart boekjes, QR en uitslagen',async({page},testInfo)=>{
  page.setDefaultTimeout(10000);await page.setViewportSize({width:classic?1280:390,height:900});const h=await fixture(page,testInfo,{classic,restoreError:true});
  try{
   await page.goto('/#/shows');const card=page.locator(`[data-show-id="${h.source.id}"]`);
   await expect(card).toBeVisible();await page.screenshot({path:testInfo.outputPath('show-active.png'),fullPage:true});await card.getByRole('button',{name:'Archiveren',exact:true}).click();const modal=page.getByRole('dialog',{name:'Show archiveren',exact:true});await expect(modal).toContainText('QR-codes');await modal.getByRole('button',{name:'Annuleren',exact:true}).click();expect(h.proof.writes).toEqual([]);
   await card.getByRole('button',{name:'Archiveren',exact:true}).click();await modal.getByRole('button',{name:'Show archiveren',exact:true}).click();await expect(modal).toHaveCount(0);await expect(page.locator('.mf-show-archive')).toHaveAttribute('open','');await expect(card).toContainText('Gearchiveerd');await expect(page.locator('[aria-label="Actieve shows"] [data-show-id]')).toHaveCount(0);await page.screenshot({path:testInfo.outputPath('show-archive.png'),fullPage:true});unchanged(await h.read(),h.before);
   await page.getByLabel('Zoek een show',{exact:true}).fill('ontbrekende show');await expect(card).toHaveCount(0);await expect(page.locator('.mf-show-library').getByRole('status')).toContainText('Geen shows gevonden');await page.getByRole('button',{name:'Wis zoekopdracht',exact:true}).click();await expect(card).toBeVisible();
   await page.reload();await expect(page.getByRole('button',{name:'Nieuwe show',exact:true})).toBeVisible();await page.locator('.mf-show-archive>summary').click();await expect(card).toBeVisible();await expect(page.locator('[aria-label="Actieve shows"] [data-show-id]')).toHaveCount(0);
   await card.getByRole('button',{name:'Open show',exact:true}).click();await expect(page).toHaveURL(/#\/script$/);await expect(page.getByRole('tab',{name:'Draaiboek',exact:true})).toBeVisible();expect(page.url()).not.toContain('vlampie-v5');await page.goto('/#/shows');await expect(page.locator('.mf-show-library')).toBeVisible();await page.locator('.mf-show-archive>summary').click();
   await card.getByRole('button',{name:'Herstellen',exact:true}).click();await expect(page.locator('#mf-main').getByRole('alert')).toContainText('Herstellen is nog niet bevestigd');await expect(card).toContainText('Gearchiveerd');await card.getByRole('button',{name:'Herstellen',exact:true}).click();await expect(page.locator('[aria-label="Actieve shows"] [data-show-id]')).toHaveCount(1);await expect(page.locator('.mf-show-archive')).toHaveCount(0);expect(h.proof.writes[1].body).toEqual(h.proof.writes[2].body);unchanged(await h.read(),h.before);
   await page.reload();await expect(card.getByRole('button',{name:'Archiveren',exact:true})).toBeVisible();await expect(card.getByRole('button',{name:'Herstellen',exact:true})).toHaveCount(0);expect(h.proof.errors).toEqual([]);expect(h.proof.unexpected).toEqual([]);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }finally{await page.close();h.close();}
 });
 test('verloren archiefbevestiging houdt foutmelding en gebruikt dezelfde aanvraag bij opnieuw proberen',async({page},testInfo)=>{
  const h=await fixture(page,testInfo,{classic,lostResponse:true});
  try{
   await page.goto('/#/shows');const card=page.locator(`[data-show-id="${h.source.id}"]`);await card.getByRole('button',{name:'Archiveren',exact:true}).click();const modal=page.getByRole('dialog',{name:'Show archiveren',exact:true});await modal.getByRole('button',{name:'Show archiveren',exact:true}).click();await expect(modal.getByRole('alert')).toContainText('archiefbevestiging is weggevallen');expect(h.proof.writes).toHaveLength(3);await modal.getByRole('button',{name:'Opnieuw proberen',exact:true}).click();await expect(modal).toHaveCount(0);await expect(card.getByRole('button',{name:'Herstellen',exact:true})).toBeVisible();expect(h.proof.writes).toHaveLength(4);for(const write of h.proof.writes)expect(write.body).toEqual(h.proof.writes[0].body);expect(h.proof.writes[3].replayed).toBe(true);unchanged(await h.read(),h.before);expect(h.proof.errors).toEqual([]);expect(h.proof.unexpected).toEqual([]);
  }finally{await page.close();h.close();}
 });
 test('een gepauzeerde lopende show kan niet vanuit beheer worden gearchiveerd',async({page},testInfo)=>{
  const h=await fixture(page,testInfo,{classic,running:true});
  try{await page.goto('/#/shows');const card=page.locator(`[data-show-id="${h.source.id}"]`);await expect(card.getByRole('button',{name:'Archiveren',exact:true})).toBeDisabled();await expect(card).toContainText('Rond eerst de lopende show af');expect(h.proof.writes).toEqual([]);unchanged(await h.read(),h.before);expect(h.proof.errors).toEqual([]);expect(h.proof.unexpected).toEqual([]);}
  finally{await page.close();h.close();}
 });
});

 test('Vlampies spreekkaarten zijn beschikbaar in voorbereiding en compacte regie zonder automatisch afspelen',async({page},testInfo)=>{
  page.setDefaultTimeout(10000);const h=await fixture(page,testInfo,{speech:true});
  try{
   await page.goto('/#/script/speech');await expect(page.getByRole('tab',{name:'Spreekkaarten',exact:true})).toHaveAttribute('aria-selected','true');await expect(page.getByRole('combobox',{name:'Voorbereide tekst',exact:true})).toHaveValue('speech-wait');await expect(page.getByRole('combobox',{name:'Spreker',exact:true})).toHaveValue('vlampie');await expect(page.getByRole('combobox',{name:'Spreker',exact:true}).locator('option')).toHaveCount(1);await expect(page.getByRole('textbox',{name:'Spreektekst',exact:false})).toHaveValue(h.source.plan.manualCues[0].text);
   await page.goto('/#/live/'+h.source.id);const tools=page.getByRole('group',{name:'Regietools',exact:true});await tools.getByRole('button',{name:'Spreekkaarten',exact:true}).click();await page.locator('.mf-live-manual-cues>summary').click();await expect(page.locator('.mf-manual-spoken')).toHaveText(h.source.plan.manualCues[0].text);await expect(page.getByRole('button',{name:'Afspelen',exact:true})).toBeDisabled();await page.screenshot({path:testInfo.outputPath('vlampie-live-spreekkaarten.png'),fullPage:true});expect(h.proof.writes).toEqual([]);expect(h.proof.errors).toEqual([]);expect(h.proof.unexpected).toEqual([]);
  }finally{await page.close();h.close();}
 });
