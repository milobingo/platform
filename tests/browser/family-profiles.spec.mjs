import {test,expect} from '@playwright/test';
import {createSqliteDatabase} from '../../server/node-storage.js';
import {BingoStore} from '../../server/bingo-store.js';
import {handleBingo} from '../../server/bingo.js';
import {handleLiveFeed} from '../../server/live-feed.js';
import {handlePlayerAuth} from '../../server/player-auth.js';
import {generateBooks,makeGame} from '../../server/bingo-model.js';
import {publishGameRules} from '../../server/game-rules.js';
import {birthAge} from '../../server/player-identity.js';

// Exercise the real React app and API handlers with an isolated fictitious account.
async function familyFixture(page,testInfo,{existing=false,loseFirstResponse=false}={}){
 const origin=new URL(testInfo.project.use.baseURL).origin;
 const DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB);
 const account={user:crypto.randomUUID(),email:'familie@example.invalid',method:'supabase'};
 const env={DB,AUTH_IDENTITY:account};
 const game=makeGame({title:'Fictieve gezinsbingo',brandId:'vlampie',date:'2028-12-31T11:00',timeZone:'Europe/Amsterdam'},crypto.randomUUID(),origin);
 publishGameRules(game);
 generateBooks(game,1,crypto.randomUUID());
 if(existing){
  const profile={id:crypto.randomUUID(),name:'Sara',dateOfBirth:'2015-04-03'};
  await store.editFamily(account.user,account.email,value=>Object.assign(value,{ownerName:profile.name,onboardingComplete:true,accountProfileId:profile.id,profiles:[profile]}));
  Object.assign(game.books[0],{profileId:profile.id,name:profile.name,accountId:account.user,age:birthAge(profile.dateOfBirth)});
 }
 await store.create(game);
 const writes=[],errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  if(url.origin!==origin){errors.push('External request '+url.origin);return route.abort();}
  if(!path.startsWith('/api/')&&!path.startsWith('/auth/'))return route.continue();
  if(path==='/api/auth/session')return route.fulfill({json:{authenticated:true,role:'player',configured:true}});
  if(request.method()==='POST')writes.push({path,body:request.postDataJSON()});
  const handler=path.startsWith('/api/player/')?handlePlayerAuth:path.endsWith('/live')?handleLiveFeed:handleBingo;
  if(!path.startsWith('/api/player/')&&!path.startsWith('/api/bingo/'))return route.fulfill({status:404,json:{}});
  const local=new Request(url,{method:request.method(),headers:await request.allHeaders(),body:request.postDataBuffer()});
  const response=await handler(local,env);
  if(loseFirstResponse&&path==='/api/player/onboarding'&&response.ok){
   loseFirstResponse=false;
   return route.abort('connectionreset');
  }
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 const saved=async()=>(await store.family(account.user,account.email)).data.profiles;
 const books=async()=>(await store.game(game.id)).data.books;
 return {writes,errors,saved,books,game,close:async()=>{if(!page.isClosed())await page.unrouteAll({behavior:'wait'});DB.close();}};
}

async function fit(page){
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&
  [...document.querySelectorAll('.vg-fields,.vg-player,.vg-ticket,.vg-editor')].every(el=>el.scrollWidth<=el.clientWidth+1))).toBe(true);
}
const button=(root,name)=>root.getByRole('button',{name,exact:true});
async function enterPlayer(root,name,age,index=0){
 await root.getByLabel('Voornaam of roepnaam').nth(index).fill(name);
 await root.getByLabel('Leeftijd').nth(index).fill(String(age));
}

for(const width of [320,1366])test('Gezinsregistratie, leeftijd nul en QR-koppeling na bevestiging op '+width+'px',async({page},testInfo)=>{
 const f=await familyFixture(page,testInfo);
 try{
  await page.setViewportSize({width,height:width===320?568:860});
  await page.goto('/spelen?spel='+f.game.id+'&boek='+f.game.books[0].token);
  const title=page.getByRole('heading',{name:'Wie spelen er allemaal mee?'});
  await expect(title).toBeVisible();
  await expect(page.locator('input[type=date]')).toHaveCount(0);
  await expect(page.getByLabel('Leeftijd')).toHaveAttribute('inputmode','numeric');
  await expect(button(page,'Verwijder speler 1')).toBeDisabled();
  await fit(page);
  const save=button(page,'Verder naar de bingo');
  await enterPlayer(page,'  ','');
  await save.click();
  await expect(page.getByText('Vul een voornaam of roepnaam in.')).toBeVisible();
  for(const age of ['-1','121','2.5',' ']){
   await enterPlayer(page,'Bo',age);
   await save.click();
   await expect(page.getByText('Vul een heel getal van 0 tot en met 120 in.')).toBeVisible();
  }
  expect(f.writes).toEqual([]);
  await enterPlayer(page,' Bo ',38);
  await button(page,'Speler toevoegen').click();
  await enterPlayer(page,'Sam',7,1);
  await button(page,'Speler toevoegen').click();
  await enterPlayer(page,'Luca',0,2);
  await button(page,'Verwijder speler 2').click();
  await expect(page.getByLabel('Voornaam of roepnaam').nth(1)).toHaveValue('Luca');
  await fit(page);
  await expect(page.locator('.vg-host')).toHaveCSS('opacity','1');
  await page.screenshot({path:testInfo.outputPath('registratie-'+width+'.png'),fullPage:true});
  await save.click();
  await button(page,'Ik ontdek het zelf').click();
  expect(f.writes.map(w=>w.path)).toEqual(['/api/player/onboarding']);
  expect(f.writes[0].body.players).toEqual([{name:'Bo',age:38},{name:'Luca',age:0}]);
  expect(await f.books()).toEqual(f.game.books);
  await button(page,'Koppelen').click();
  const dialog=page.getByRole('dialog');
  await button(dialog,'Speler toevoegen').click();
  await enterPlayer(dialog,'Elin',9);
  await fit(page);
  await expect(dialog.locator('.vg-fields')).toHaveCSS('opacity','1');
  await page.screenshot({path:testInfo.outputPath('editor-'+width+'.png')});
  await button(dialog,'Speler toevoegen').click();
  await expect(dialog.getByRole('combobox').locator('option:checked')).toHaveText('Elin');
  expect(await f.books()).toEqual(f.game.books);
  await button(dialog,'Koppel dit boekje').click();
  await expect(dialog).toHaveCount(0);
  const players=await f.saved();
  expect(players.map(p=>p.age)).toEqual([38,0,9]);
  expect(players.every(p=>!Object.hasOwn(p,'dateOfBirth'))).toBe(true);
  expect((await f.books())[0].profileId).toBe(players[2].id);
  expect(f.errors).toEqual([]);
 }finally{await f.close();}
});

test('Mijn gezin bewaart bestaande boekjes bij wijzigen, toevoegen en verwijderen',async({page},testInfo)=>{
 const f=await familyFixture(page,testInfo,{existing:true});
 try{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/spelen?tab=family&spel='+f.game.id);
  const rows=page.locator('.vg-player'),dialog=page.getByRole('dialog');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(birthAge('2015-04-03')+' jaar');
  await fit(page);
  await button(page,'Verwijder Sara').click();
  await expect(dialog.getByText(/minstens één speler/)).toBeVisible();
  await button(dialog,'Terug naar mijn gezin').click();
  await button(page,'Speler toevoegen').click();
  await enterPlayer(dialog,'Puck',120);
  await button(dialog,'Speler toevoegen').click();
  await expect(rows).toHaveCount(2);
  await button(page,'Verwijder Sara').click();
  await expect(dialog.getByText(/hoort nog een boekje/)).toBeVisible();
  await button(dialog,'Terug naar mijn gezin').click();
  await button(page,'Bewerk Sara').click();
  await expect(dialog.locator('input[type=date]')).toHaveCount(0);
  await enterPlayer(dialog,'Saartje',0);
  await button(dialog,'Wijzigingen opslaan').click();
  await expect(rows.first()).toContainText('0 jaar');
  await page.reload();
  await expect(rows.first()).toContainText('Saartje');
  await expect(rows.nth(1)).toContainText('120 jaar');
  await expect(page.locator('.fam-tab-family')).toHaveCSS('opacity','1');
  for(const [width,height] of [[320,568],[844,390],[1366,800]]){
   await page.setViewportSize({width,height});
   await fit(page);
   await page.screenshot({path:testInfo.outputPath('mijn-gezin-'+width+'.png'),fullPage:true});
  }
  await button(page,'Verwijder Puck').click();
  await button(dialog,'Annuleren').click();
  await expect(rows).toHaveCount(2);
  await button(page,'Verwijder Puck').click();
  await button(dialog,'Ja, verwijder speler').click();
  await expect(rows).toHaveCount(1);
  const profiles=await f.saved();
  expect(profiles).toHaveLength(1);
  expect(profiles[0]).toMatchObject({name:'Saartje',age:0,id:f.game.books[0].profileId});
  expect(profiles[0]).not.toHaveProperty('dateOfBirth');
  expect(await f.books()).toEqual(f.game.books);
  expect(f.errors).toEqual([]);
 }finally{await f.close();}
});

test('Eén speler houdt zijn gegevens bij een verbroken verbinding tijdens registratie',async({page},testInfo)=>{
 const f=await familyFixture(page,testInfo,{loseFirstResponse:true});
 try{
  await page.setViewportSize({width:844,height:390});
  await page.goto('/spelen?spel='+f.game.id);
  await enterPlayer(page,'Zoë',18);
  const save=button(page,'Verder naar de bingo');
  await save.click();
  await expect(page.locator('main.vg-welcome').getByRole('alert')).toContainText('verbinding is onderbroken');
  await expect(page.getByLabel('Voornaam of roepnaam')).toHaveValue('Zoë');
  await expect(page.getByLabel('Leeftijd')).toHaveValue('18');
  await fit(page);
  await save.click();
  await button(page,'Ik ontdek het zelf').click();
  expect(f.writes).toHaveLength(2);
  expect(f.writes[0].body.requestId).toBeTruthy();
  expect(f.writes[0].body).toEqual(f.writes[1].body);
  expect(await f.saved()).toHaveLength(1);
  expect(await f.books()).toEqual(f.game.books);
  expect(f.errors).toEqual([]);
 }finally{await f.close();}
});
