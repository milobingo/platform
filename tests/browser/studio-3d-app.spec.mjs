import {openClassicStudio} from '../helpers/classic-studio.mjs';
import {test,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {makeGame,activateBlock} from '../../server/bingo-model.js';
import {BingoStore} from '../../server/bingo-store.js';
import {handleBingo} from '../../server/bingo.js';
import {createSqliteDatabase} from '../../server/node-storage.js';
import {prepareAutomaticRules,publishGameRules} from '../../server/game-rules.js';
import {CHARACTERS} from '../../server/characters.js';
import {defaultPresentation} from '../../server/presentation-model.js';



/** Classic App/router/StudioEngine/shared CSS and 2D renderer.
 * Bingo GETs run through the production handler and an isolated SQLite store.
 * Studio-side connection observations are explicitly synthetic and read-only.
 */
async function appFixture(page,testInfo,{brandId='milo'}={}){
 const origin=new URL(testInfo.project.use.baseURL).origin,owner='qa-grand-studio-dossier',db=createSqliteDatabase(':memory:'),store=new BingoStore(db),now=Date.now();
 const other=makeGame({brandId,title:'Afzonderlijke fictieve show · niet openen',date:'2027-01-02T18:00:00Z'},owner,origin),game=makeGame({brandId,title:'Grand Studio · afgeschermde dossierproef',date:'2027-01-03T18:00:00Z'},owner,origin);
 for(const entry of [other,game]){if(brandId==='milo')prepareAutomaticRules(entry);else publishGameRules(entry);entry.status='running';entry.startedAt=now-120000;activateBlock(entry,entry.plan.blocks.findIndex(block=>block.type==='round'));Object.assign(entry.state,{paused:true,drawn:[7,19,41],lastCommit:{number:41,at:now-20000},control:{id:'another-authorised-tab',until:now+3600000}});await store.create(entry);}
 const baseline=JSON.stringify((await store.game(game.id)).data),otherBaseline=JSON.stringify((await store.game(other.id)).data),path='/api/bingo/games/'+game.id;
 const studio={version:1,gameId:game.id,enabled:true,available:true,producer:{id:'another-authorised-tab',instanceId:'another-output-instance',generation:7,gameId:game.id,until:now+3600000},programme:{source:'2d',camera:'wide',confirmedAt:null,outputStatus:'unknown',transition:null},preview:{camera:null},engine:null,compositor:null,commands:[],log:[]};
 const proof={browserVersion:page.context().browser().version(),viewport:page.viewportSize(),origin,gameId:game.id,otherGameId:other.id,realNextEntry:brandId==='vlampie',classicEntry:brandId==='milo',realAppRouter:true,realStudioEngine:true,realSharedStyles:true,realBingoHandler:true,isolatedSQLite:true,actual2DRenderer:true,syntheticStudioStatus:true,actualUnreal:false,actualOBS:false,requests:[],writes:[],unexpected:[],external:[],errors:[],screenshots:[]};
 const observe=tab=>tab.on('pageerror',error=>proof.errors.push(error.message));observe(page);page.context().on('page',observe);
 await page.context().addInitScript(({origin,brandId})=>{if(location.origin===origin)localStorage.setItem('mf-production',brandId);},{origin,brandId});
 await page.context().route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),method=request.method();
  if(url.origin!==origin){proof.external.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
  if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
  if(!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/auth/'))return route.continue();
  proof.requests.push({path:url.pathname+url.search,method});
  if(method!=='GET'){proof.writes.push({path:url.pathname,method});return route.fulfill({status:403,json:{error:{message:'Deze geïsoleerde dossierproef staat uitsluitend lezen toe.'}}});}
  if(['/api/bingo/games',path,'/api/bingo/families','/api/bingo/orders',path+'/moments'].includes(url.pathname)){
   const response=await handleBingo(new Request(request.url(),{headers:request.headers()}),{DB:db,AUTH_IDENTITY:{user:owner,email:'fictional-director@example.test',admin:true}});
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  }
  let body;
  if(url.pathname==='/api/auth/session')body={authenticated:true,user:owner,email:'fictional-director@example.test',role:'regie',local:false,localAvailable:false,configured:true};
  else if(url.pathname==='/api/characters')body={characters:Object.values(CHARACTERS),revision:0};
  else if(url.pathname==='/api/openai/status')body={configured:false,canManage:true,source:'none',revision:null};
  else if(url.pathname==='/api/studio-3d'&&url.searchParams.get('game')===game.id)body=studio;
  else if(url.pathname==='/api/livekit/settings')body={configured:false,canManage:true,source:'none',revision:null};
  else if(url.pathname==='/api/live-calls')body={call:null,drawHeld:false,serverTime:Date.now()};
  else if(url.pathname==='/api/output')body={state:null,serverTime:Date.now()};
  else if(url.pathname==='/api/presentation/document')body={document:defaultPresentation(),revision:0};
  else if(url.pathname===path+'/chat'||url.pathname===path+'/chat/stream'){
   body={...(url.searchParams.has('after')?{events:[]}:{messages:[]}),cursor:0,hasMore:false,self:{memberId:'fictional-director',role:'host',mutedUntil:0,canSend:true,profiles:[]},serverTime:Date.now()};
   if(url.pathname.endsWith('/stream'))return route.fulfill({body:'event: sync\ndata: '+JSON.stringify({...body,reconnect:true})+'\n\n',headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'private, no-store'}});
  }
  else if(url.pathname===path+'/chat/members')body={members:[],serverTime:Date.now()};
  else{proof.unexpected.push(url.pathname+url.search);return route.fulfill({status:404,json:{error:{message:'Onverwachte route in de afgeschermde dossierproef.'}}});}
  return route.fulfill({json:body,headers:{'Cache-Control':'private, no-store'}});
 });
 return {game,other,studio,proof,baseline,otherBaseline,read:async()=>(await store.game(game.id)).data,readOther:async()=>(await store.game(other.id)).data,close:()=>{page.context().off('page',observe);db.close();}};
}

for(const width of [1920,390])test(`classic App 2D–3D dossier ${width}px: same show, readonly and no automatic source claim`,async({page},testInfo)=>{
 const evidenceRoot=testInfo.outputPath('studio-3d');test.setTimeout(90000);await page.setViewportSize({width,height:width===1920?1080:844});await page.emulateMedia({reducedMotion:'reduce'});const h=await appFixture(page,testInfo),{proof}=h;let second;
 const noOverflow=()=>expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 try{
  await openClassicStudio(page);await page.goto('/#/live/'+h.game.id);await expect(page.getByRole('heading',{name:'Live regie',exact:true})).toBeVisible();await expect(page.locator('.mf-top-show>strong')).toHaveText(h.game.title);await expect(page.locator('.mf-live-ball')).toHaveText('41');
  const workspaces=page.getByRole('navigation',{name:'Regiewerkruimte',exact:true});await workspaces.getByRole('link',{name:'3D-regie',exact:true}).click();
  await expect(page).toHaveURL(new RegExp('#/live3d/'+h.game.id+'$'));await expect(page.getByRole('heading',{name:'3D-regie',exact:true})).toBeVisible();await expect(page.locator('.s3-workspace')).toHaveAttribute('data-studio-show',h.game.id);await expect(page.locator('.mf-top-show>strong')).toHaveText(h.game.title);
  await expect(page.getByText('Je kijkt mee · ander regievenster heeft controle',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'TAKE',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Volgende bal',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Noodstop',exact:true})).toBeDisabled();
  const styling=await page.getByRole('button',{name:'TAKE',exact:true}).evaluate(button=>{const style=getComputedStyle(button);return {borderRadius:parseFloat(style.borderRadius),display:style.display,fontFamily:style.fontFamily,height:button.getBoundingClientRect().height};});expect(styling.borderRadius).toBeGreaterThanOrEqual(8);expect(['flex','inline-flex']).toContain(styling.display);expect(styling.height).toBeGreaterThanOrEqual(40);proof.buttonStyle=styling;
  proof.stylesheets=await page.locator('style').evaluateAll(nodes=>nodes.map(node=>({studio:node.textContent.includes('.s3-workspace'),shared:node.textContent.includes('.mf-stage-frame')})));expect(proof.stylesheets.some(sheet=>sheet.studio&&sheet.shared)).toBe(true);
  proof.monitors=await page.locator('.s3-monitor .mf-stage-frame').evaluateAll(nodes=>nodes.map(node=>{const rect=node.getBoundingClientRect();return {width:rect.width,height:rect.height,ratio:rect.width/rect.height};}));for(const monitor of proof.monitors)expect(Math.abs(monitor.ratio-16/9)).toBeLessThan(.02);
  await noOverflow();expect(proof.writes).toEqual([]);expect(h.studio.programme.source).toBe('2d');await mkdir(evidenceRoot,{recursive:true});const screen=evidenceRoot+'/production-app-'+width+'.png';await page.screenshot({path:screen,fullPage:true});proof.screenshots.push(screen);
  // Reload tests the actual hash router plus initial engine selection. A second
  // stored running show comes first in the database on purpose.
  await page.reload();await expect(page.getByRole('heading',{name:'3D-regie',exact:true})).toBeVisible();await expect(page.locator('.mf-top-show>strong')).toHaveText(h.game.title);await expect(page.locator('.s3-last-ball>strong')).toHaveText('41');await noOverflow();
  second=await page.context().newPage();await openClassicStudio(second);await second.goto('/#/live3d/'+h.game.id);await expect(second.getByText('Je kijkt mee · ander regievenster heeft controle',{exact:true})).toBeVisible();await expect(second.locator('.mf-top-show>strong')).toHaveText(h.game.title);await expect(second.getByRole('button',{name:'TAKE',exact:true})).toBeDisabled();await second.close();second=null;
  await page.getByRole('navigation',{name:'Regiewerkruimte',exact:true}).getByRole('link',{name:'2D-regie',exact:true}).click();await expect(page).toHaveURL(new RegExp('#/live/'+h.game.id+'$'));await expect(page.getByRole('heading',{name:'Live regie',exact:true})).toBeVisible();await expect(page.locator('.mf-live-ball')).toHaveText('41');
  expect(proof.writes).toEqual([]);expect(proof.requests.some(request=>request.path==='/api/bingo/games/'+h.other.id)).toBe(false);expect(h.studio.programme.source).toBe('2d');expect(JSON.stringify(await h.read())).toBe(h.baseline);expect(JSON.stringify(await h.readOther())).toBe(h.otherBaseline);expect(proof.unexpected).toEqual([]);expect(proof.errors).toEqual([]);expect(proof.external).toEqual([]);
 }finally{await second?.close();await mkdir(evidenceRoot,{recursive:true});await writeFile(evidenceRoot+'/production-app-'+width+'.json',JSON.stringify(proof,null,2));h.close();}
});

for(const width of [1920,390])test(`Vlampie Next ${width}px keeps a saved 2D programme read-only on a 3D bookmark`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:width===1920?1080:844});
 const h=await appFixture(page,testInfo,{brandId:'vlampie'});
 try{
  await page.goto('/#/live3d/'+h.game.id);
  for(const reload of [false,true]){
   if(reload)await page.reload();
   const desk=page.locator('.rn-connected');
   await expect(desk).toBeVisible();
   await expect(page.locator('.vc-current')).toHaveText(h.game.title);
   await expect(desk.locator('.rn-live-status')).toContainText('Ander regievenster actief');
   await expect(desk.locator('.rn-monitors canvas')).toHaveCount(2);
   await expect(desk.locator('.rn-numbers .rn-last')).toHaveText('41');
   await expect(desk.getByRole('button',{name:/^TAKE/})).toBeDisabled();
   await expect(desk.getByRole('button',{name:'Hervat regie',exact:true})).toBeDisabled();
   await expect(desk).not.toContainText(/Simulatie|Milo|Sterrenplein/);
   await expect(page.locator('link[rel=stylesheet][href^="/_next/static/"]').first()).toBeAttached();
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  }
  expect(h.proof.writes).toEqual([]);
  expect(h.proof.requests.some(r=>r.path.includes(h.other.id)||r.path.startsWith('/api/studio-3d'))).toBe(false);
  expect(JSON.stringify(await h.read())).toBe(h.baseline);
  expect(JSON.stringify(await h.readOther())).toBe(h.otherBaseline);
  expect(h.proof.unexpected).toEqual([]);
  expect(h.proof.errors).toEqual([]);
  expect(h.proof.external).toEqual([]);
 }finally{h.close();}
});
