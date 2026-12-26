import {test,expect} from '@playwright/test';
import {oefenGezin} from './oefen-gezin.mjs';

const button=(root,name)=>root.getByRole('button',{name,exact:typeof name==='string'});
const help=page=>button(page,'Hulp en rondleiding met Vlampie').click();
for(const [count,width,height] of [[1,320,568],[2,390,844],[5,768,1024],[10,844,390],[20,320,660],[20,1440,900]]){
 test('Spelen met '+count+' boekjes op '+width+'px',async({page,baseURL})=>{
  await page.setViewportSize({width,height});
  const state=await oefenGezin(page,new URL(baseURL).origin,count);
  await page.goto('/spelen');
  const tabs=page.getByRole('tab'),cell=page.locator('.vs-cells button').first();
  await expect(tabs).toHaveCount(count);
  await expect(tabs).toHaveText(state.game.books.map(b=>b.ticket));
  const frame=page.frameLocator('.vs-monitor iframe');
  const clock=()=>frame.locator('video').evaluate(video=>video.currentTime);
  await expect.poll(clock).toBeGreaterThan(0);
  const started=await clock();
  await cell.click();
  await tabs.first().press('End');
  await expect(tabs.last()).toHaveAttribute('aria-selected','true');
  await expect.poll(()=>tabs.last().evaluate(el=>el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right+1)).toBe(true);
  if(count>1){
   await expect(cell).toHaveAttribute('aria-pressed','false');
   await tabs.last().press('Home');
   await expect(cell).toHaveAttribute('aria-pressed','true');
   await tabs.first().press('ArrowRight');
   await expect(tabs.nth(1)).toHaveAttribute('aria-selected','true');
   if(count>5)await button(page,'Volgende lotnummers').click();
   await tabs.last().click();
  }
  expect(state.frames).toBe(1);
  await expect.poll(clock).toBeGreaterThan(started);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.reload();
  await expect(tabs.last()).toHaveAttribute('aria-selected','true');
  await tabs.last().press('Home');
  await expect(cell).toHaveAttribute('aria-pressed','true');
  if(count===5){
   state.offline=true;
   await expect(page.locator('.vs-demo-tag')).toHaveText('Offline',{timeout:10000});
   state.offline=false;
   state.game.revision++;
   state.game.state.drawn.push(74);
   await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await expect(page.locator('.vs-board .last')).toHaveText('74');
   await expect(cell).toHaveAttribute('aria-pressed','true');
  }
  expect(state.errors).toEqual([]);expect(state.mutations).toEqual([]);
 });
}

test('Snelle en volledige rondleiding, hervatten, hulp per scherm en uitsluitend lokale oefeningen',async({page,baseURL})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 const state=await oefenGezin(page,new URL(baseURL).origin);
 await page.goto('/spelen');
 const tour=page.locator('dialog.vl-tour'),click=name=>button(tour,name).click();
 const next=()=>click('Volgende');
 await help(page);await click(/Snelle rondleiding/);
 await click('Oefen met een QR-code');await click('Koppel dit boekje');
 await next();await next();
 const firstCell=tour.locator('.vs-cells button').first();
 const original=await firstCell.innerText();
 await firstCell.click();
 await tour.getByRole('tab',{name:'002'}).click();
 await expect(firstCell).not.toHaveText(original);
 await expect(firstCell).toHaveAttribute('aria-pressed','false');
 await tour.getByRole('tab',{name:'001'}).click();
 await expect(firstCell).toHaveAttribute('aria-pressed','true');
 await tour.getByRole('tab',{name:'002'}).click();
 await expect(tour.getByText('Boekje van Sam')).toBeVisible();
 await next();await click('Pauzeren');await page.reload();
 await help(page);await click(/Verder met Daar komt/);
 await click('Nummer 31');
 await expect(button(tour,'Nummer 31, afgestreept')).toHaveAttribute('aria-pressed','true');
 await next();await click('BINGO!');await click('Ja, meld deze BINGO!');
 await expect(tour.getByText(/Geldige oefenbingo/)).toBeVisible();
 await next();await click('Druk hier!');await next();await click('Weigeren');await next();
 await click('Afronden');await click('Nog meer oefenen');await click(/Volledige rondleiding/);
 const visited=[];
 while(await tour.getAttribute('data-step')!=='finished'){
  const id=await tour.getAttribute('data-step');
  expect(visited).not.toContain(id);visited.push(id);
  await expect(tour.getByText('Oefenmodus')).toBeVisible();
  expect(await tour.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  if(await tour.locator('[data-oefening] canvas').count())await click(/Toon uitslag/);
  else if(await tour.locator('.vl-do>button.vl-gold').count())await tour.locator('.vl-do>button.vl-gold').click();
  await click(/Volgende|Afronden/);
 }
 expect(visited).toEqual(expect.arrayContaining(['plingo','race','stack','wheel','case','pusher','midnight','rood','bellen','chat','bingo','prizes','account']));
 await click('Terug naar de bingo');
 await expect(page.getByRole('tab').first()).toHaveAttribute('aria-selected','true');
 await expect(page.locator('.vs-cells .marked')).toHaveCount(1);
 for(const [tab,id] of [['Boekjes','cards'],['Gezin','family'],['Meedoen','participate'],['Prijzen','prizes'],['Spelen','show']]){
  await button(page.getByRole('navigation',{name:'Familie-app'}),tab).click();
  await help(page);await click(/Hulp bij/);await expect(tour).toHaveAttribute('data-step',id);await click('Overslaan');
 }
 await page.locator('.vs-ticket .vs-goal').click();
 await button(page,'? Hulp bij dit scherm').click();
 await expect(tour).toHaveAttribute('data-step','rules');
 await page.keyboard.press('Escape');
 await expect(tour).toHaveCount(0);await expect(page.getByRole('dialog')).toBeVisible();
 expect(await page.evaluate(()=>window.mediaAttempts)).toBe(0);
 expect(state.mutations).toEqual([]);expect(state.errors).toEqual([]);
});

test('Vrij oefenen zonder gezinsaccount leest of schrijft geen spelersgegevens',async({page,baseURL})=>{
 const requests=[];
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/auth/session')return route.fulfill({json:{authenticated:false}});
  if(url.origin!==new URL(baseURL).origin||url.pathname.startsWith('/api/')){requests.push(url.pathname);return route.abort();}
  return route.continue();
 });
 await page.goto('/spelen?oefenen=1');
 await button(page.getByRole('dialog'),'Een oefengezin invullen').click();
 await page.getByLabel('Voornaam of roepnaam').first().fill('Proefspeler');
 await page.getByLabel('Leeftijd').first().fill('7');
 await button(page,/Verder naar de bingo/).click();
 await button(page,'Ja, laat maar zien!').click();
 await button(page,'Oefen met een QR-code').click();
 await button(page,'Koppel dit boekje').click();
 await button(page,'Overslaan').click();
 expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('Proefspeler');
 expect(requests).toEqual([]);
});
