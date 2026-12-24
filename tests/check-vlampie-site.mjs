// UITSLUITEND tegen de lokale oefenversie. Elke proef begint zonder sessie.
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';

const origin='http://127.0.0.1:4174';
const browser=await chromium.launch();
const errors=[];
try {
 for(const width of [320,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:844},locale:'nl-NL',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
   const request=route.request();
   if(new URL(request.url()).origin===origin&&request.method()==='GET')return route.continue();
   errors.push('Onverwacht netwerkverzoek');
   return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',resp=>{if(resp.status()>=400)errors.push('HTTP '+resp.status());});
  await page.goto(origin+'/bingo/');
  await expect(page.locator('.vw-site h1')).toContainText('Oudejaarsbingo');
  if(width<930){
   const menu=page.getByRole('button',{name:'Menu'});
   await menu.click();
   await expect(page.getByRole('link',{name:'Home'})).toBeFocused();
   await page.keyboard.press('Escape');
   await expect(menu).toBeFocused();
   await expect(menu).toHaveAttribute('aria-expanded','false');
  }
  const studio=page.getByRole('button',{name:'Bekijk de studio'});
  await studio.click();
  const dialog=page.getByRole('dialog',{name:'Studiovoorbeeld'});
  const close=dialog.getByRole('button',{name:'Sluiten'});
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('link')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(studio).toBeFocused();
  await expect(dialog).toHaveCount(0);
  const faq=page.getByRole('button',{name:'Hoeveel rondes spelen we?'});
  await faq.click();
  await expect(faq).toHaveAttribute('aria-expanded','true');
  await expect(page.getByText('Je speelt drie rondes en een finale.',{exact:false})).toBeVisible();
  await page.locator('.vw-actions a').click();
  await expect(page.locator('.vs-tab-page.fam-tab-books')).toBeVisible();
  for(const [path,title] of [['spelregels','Spelregels'],['verslag','Showverslag']]){
   await page.goto(origin+'/'+path+'/');
   await expect(page.locator('.prototype-rules h1')).toHaveText(title);
   await expect(page.getByRole('button',{name:'Afdrukken'})).toBeVisible();
   assert.ok(await page.locator('.prototype-rules section').count()>=3);
  }
  await page.goto(origin+'/login/?next='+encodeURIComponent('/#/shows'));
  await page.getByRole('button',{name:'Gebruik oefencode'}).click();
  const code=page.getByLabel('Inlogcode');
  await code.fill('000000');
  await page.getByRole('button',{name:'Code controleren'}).click();
  await expect(page.getByRole('alert')).toContainText('123456');
  await code.fill('123456');
  await page.getByRole('button',{name:'Code controleren'}).click();
  await expect(page.locator('.mf-shell[data-page="shows"]')).toBeVisible();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.doesNotMatch(await page.locator('body').innerText(),/\bmilo\b/i);
  await context.close();
  console.log('Website, toetsenbord, boekjes, spelregels, verslag, oefencode en regie',width);
 }
 assert.deepEqual(errors,[]);
} finally { await browser.close(); }
