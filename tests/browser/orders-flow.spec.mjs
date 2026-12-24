import {test,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {PDFDocument} from 'pdf-lib';
import {createSqliteDatabase} from '../../server/node-storage.js';
import {BingoStore} from '../../server/bingo-store.js';
import {handleBingo} from '../../server/bingo.js';
import {handleLiveFeed} from '../../server/live-feed.js';
import {handlePlayerAuth} from '../../server/player-auth.js';
import {makeGame} from '../../server/bingo-model.js';
import {prepareAutomaticRules,publishGameRules} from '../../server/game-rules.js';
import {CHARACTERS} from '../../server/characters.js';
import {defaultPresentation} from '../../server/presentation-model.js';

// The normal family/backoffice screens call the actual order, live-feed and
// player-session handlers. Only identity, ancillary studio services and the
// mail adapter are fixtures. No network provider or real account is contacted.
const output=process.env.ORDERS_FLOW_EVIDENCE_ROOT||'/tmp/milo-orders-flow-browser';
const host='orders-browser-host',family='orders-browser-family',stranger='orders-browser-other';
const paymentUrl='https://bunq.me/o/VoorbeeldCode123';
const share='🙏 Betaal € 5,00 voor "test" via '+paymentUrl;
const choices=[['print','Zelf printen',1],['pickup','Ophalen',3],['both','Zelf printen én ophalen',2]];
// Three rounds use the original one-page sheet. Four rounds select the
// V3 booklet, whose two-sided layouts are covered in the print tests below.
async function fixture(page,testInfo,{roundCount=3}={}){
 const origin=new URL(testInfo.project.use.baseURL).origin,db=createSqliteDatabase(':memory:'),store=new BingoStore(db),files=new Map(),state={role:family,failMail:0,failGeneration:0,failApproval:0};
 const brandId='vlampie',game=makeGame({brandId,title:'Vlampie’s Oudejaarsbingo',date:'2028-12-02T12:30:00Z',roundCount},host,origin);
 game.ordering={enabled:true,unitPriceCents:250,maxQuantity:30,description:'Alleen fictieve testbestellingen.',deadline:null};publishGameRules(game);await store.create(game);
 const second=makeGame({brandId,title:'Andere fictieve bestelshow',date:'2028-12-09T12:30:00Z',roundCount},host,origin);second.ordering={...game.ordering};publishGameRules(second);await store.create(second);
 const archived=makeGame({brandId:'milo',title:'Historische bestelshow',date:'2028-12-03T12:30:00Z',roundCount:4},host,origin);archived.ordering={...game.ordering};prepareAutomaticRules(archived);await store.create(archived);
 await store.editFamily(family,'fictief-gezin@example.test',value=>Object.assign(value,{ownerName:'Fictief gezin',onboardingComplete:true,profiles:[{id:'qa-noor',name:'Noor',age:8}],accountProfileId:'qa-noor'}));
 const proof={writes:[],mail:[],errors:[],unexpected:[],external:[],downloads:[],paymentLinkOpens:[],generationFailures:0};
 const batch=db.batch.bind(db);db.batch=async statements=>{if(state.failGeneration&&statements.some(value=>/INSERT INTO bingo_codes/.test(value.sql))){state.failGeneration--;proof.generationFailures++;throw Error('SIMULATIE: opslag van de bladen tijdelijk onderbroken.');}return batch(statements);};
 const env={DB:db,VLAMPIE_ADMIN_EMAIL:'fixture-host@example.test',MAIL_FROM:'fixture-host@example.test',SETTINGS:{get:async key=>files.has(key)?{body:files.get(key)}:null,put:async(key,value)=>{files.set(key,value);}},ORDER_MAIL_DELIVERY:{id:'browser-captured-mail',idempotencyWindowMs:86400000,send:async payload=>{const copy=structuredClone({...payload,signal:undefined});proof.mail.push(copy);if(state.failMail&&payload.context.kind==='payment'){state.failMail--;return {accepted:false,uncertain:false,error:'SIMULATIE: mail niet geaccepteerd.'};}return {accepted:true,messageId:'browser-mail-'+proof.mail.length};}}};
 const identity=who=>({user:who,email:who===host?'fixture-host@example.test':who===family?'fictief-gezin@example.test':'ander-gezin@example.test',admin:who===host,method:'test-provider'});
 const raw=async(path,{user=state.role,method='GET',body,headers={},browser=false}={})=>{
  const url=new URL(path.startsWith('/api/')?path:'/api/bingo'+path,origin),safeHeaders=new Headers(headers);safeHeaders.set('Origin',origin);if(!browser){safeHeaders.set('X-Vlampie-Bingo','1');safeHeaders.set('Content-Type','application/json');}const request=new Request(url,{method,headers:safeHeaders,...(body===undefined?{}:{body:JSON.stringify({requestId:crypto.randomUUID(),...body})})}),local={...env,AUTH_IDENTITY:identity(user)};
  return /\/live$/.test(url.pathname)?handleLiveFeed(request,local):url.pathname.startsWith('/api/player/')?handlePlayerAuth(request,local):handleBingo(request,local);
 };
 const call=async(path,options={},expected=200)=>{const response=await raw(path,options),data=await response.json();expect(response.status,data.error?.message).toBe(expected);return data;};
 await page.context().route('https://bunq.me/**',route=>{proof.paymentLinkOpens.push(route.request().url());return route.fulfill({contentType:'text/html',body:'<!doctype html><p>Fictieve betaalpagina. Geen betaling of providerverbinding.</p>'});});
 await page.addInitScript(brand=>localStorage.setItem('mf-production',brand),brandId);page.on('pageerror',error=>proof.errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());if(url.origin!==origin){proof.external.push(url.origin);return route.abort('blockedbyclient');}if(url.pathname==='/favicon.ico')return route.fulfill({status:204});if(!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/auth/'))return route.continue();
  if(state.failApproval&&request.method()==='POST'&&/\/approve$/.test(url.pathname)){state.failApproval--;proof.writes.push({path:url.pathname,body:request.postDataJSON(),status:503});return route.fulfill({status:503,json:{error:{message:'SIMULATIE: betaling tijdelijk niet opgeslagen. Probeer opnieuw.'}}});}
  if((url.pathname.startsWith('/api/bingo/')&&!/\/chat(?:\/|$)/.test(url.pathname))||url.pathname.startsWith('/api/player/')){
   const response=await raw(url.pathname+url.search,{method:request.method(),...(request.method()==='GET'?{}:{body:request.postDataJSON()}),headers:request.headers(),browser:true}),headers=Object.fromEntries(response.headers),body=Buffer.from(await response.arrayBuffer());
   if(request.method()!=='GET')proof.writes.push({path:url.pathname,body:request.postDataJSON(),status:response.status});if(headers['content-type']==='application/pdf')proof.downloads.push({path:url.pathname,bytes:body.byteLength,status:response.status});
   return route.fulfill({status:response.status,headers,body});
  }
  if(request.method()!=='GET'){proof.unexpected.push({method:request.method(),path:url.pathname});return route.fulfill({status:403,json:{error:{message:'Geen echte provider- of studioactie in deze fixture.'}}});}
  let data;
  if(url.pathname==='/api/auth/session')data={authenticated:true,role:state.role===host?'regie':'player',user:state.role,configured:true,email:identity(state.role).email};
  else if(url.pathname==='/api/characters')data={characters:Object.values(CHARACTERS),revision:0};
  else if(['/api/openai/status','/api/livekit/settings'].includes(url.pathname))data={configured:false,canManage:state.role===host,source:'none',environmentConfigured:false};
  else if(url.pathname==='/api/live-calls')data={call:null,serverTime:Date.now()};
  else if(url.pathname==='/api/output')data={state:null,serverTime:Date.now()};
  else if(url.pathname==='/api/presentation/document')data={document:defaultPresentation(),revision:0};
  else if(/\/chat(?:\/stream)?$/.test(url.pathname)){data={messages:[],events:[],cursor:0,hasMore:false,self:{memberId:state.role,role:state.role===host?'host':'player',canSend:true,profiles:[]},serverTime:Date.now()};if(url.pathname.endsWith('/stream'))return route.fulfill({body:'event: sync\ndata: '+JSON.stringify({...data,reconnect:true})+'\n\n',headers:{'Content-Type':'text/event-stream'}});}
  else if(url.pathname.endsWith('/chat/members'))data={members:[],serverTime:Date.now()};
  else{proof.unexpected.push({method:request.method(),path:url.pathname});return route.fulfill({status:404,json:{error:{message:'Onbekende geïsoleerde endpoint.'}}});}return route.fulfill({json:data});
 });
 return {game,second,archived,db,store,state,files,proof,raw,call,read:async()=>(await store.game(game.id)).data,close:()=>db.close()};
}
async function familyScreen(page,h){h.state.role=family;await page.goto('/spelen?spel='+h.game.id);await expect(page.getByRole('navigation',{name:'Familie-app'})).toBeVisible();await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Boekjes',exact:false}).click();}
async function adminScreen(page,h){h.state.role=host;await page.goto('/#/orders');await expect(page.locator('.oa-workspace')).toBeVisible();}
async function orderThroughScreen(page,h,choice,label,quantity){
 await page.getByRole('navigation',{name:'Boekjes en bestellingen'}).getByRole('button',{name:'Bingobladen bestellen',exact:true}).click();const form=page.getByRole('region',{name:'Bingobladen bestellen',exact:true});await form.getByLabel(/^Kies jullie show/).selectOption(h.game.id);await expect(form.getByLabel(/^Kies jullie show/)).not.toContainText('Historische bestelshow');await form.getByLabel('Aantal bingobladen',{exact:true}).fill(String(quantity));await form.getByRole('radio',{name:label,exact:true}).check();await form.getByRole('button',{name:'Controleer mijn bestelling',exact:true}).click();await expect(form.locator('.fo-review-choice')).toHaveText('Ontvangst: '+label);await form.getByRole('button',{name:'Verstuur mijn bestelling',exact:true}).click();await expect(page.getByRole('region',{name:'Mijn bestellingen',exact:true})).toBeVisible();
 const saved=(await h.read()).orders.at(-1);expect(saved.fulfillmentChoice).toBe(choice);expect(saved.quantity).toBe(quantity);expect(saved.amountCents).toBe(quantity*250);expect(saved.show.id).toBe(h.game.id);return saved;
}
async function paste(input,value){await input.fill('');await input.evaluate((node,text)=>{const clipboardData=new DataTransfer();clipboardData.setData('text/plain',text);node.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));},value);}
async function openPickup(page){
 await page.getByRole('navigation',{name:'Besteloverzichten'}).getByRole('button',{name:/^Ophaalplanning/}).click();
 const pickup=page.getByRole('region',{name:'Ophaalplanning',exact:true});
 await expect(pickup).toBeVisible();
 await expect(pickup.getByLabel('Ophaalbestellingen voor show')).not.toContainText('Historische bestelshow');
 return pickup;
}
async function openOrder(page,number){
 await page.getByRole('navigation',{name:'Besteloverzichten'}).getByRole('button',{name:/^Bestellingen/}).click();
 await page.locator('.mn-order').filter({hasText:number}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();return dialog;}
async function approveThroughScreen(dialog,order){
 await expect(dialog.getByRole('checkbox')).toHaveCount(0);await expect(dialog.getByLabel('Unieke transactie- of terugbetalingsreferentie',{exact:true})).toHaveCount(0);await expect(dialog.getByLabel(/^Bestelreferentie op het bewijs/)).toHaveCount(0);
 await dialog.getByRole('button',{name:'Betaald',exact:true}).click();await expect(dialog.getByRole('heading',{name:'Betaling bevestigen',exact:true})).toBeVisible();await expect(dialog.getByRole('textbox')).toHaveCount(0);await expect(dialog.getByRole('checkbox')).toHaveCount(0);await expect(dialog).toContainText(order.number);await expect(dialog).toContainText(order.customerName);await expect(dialog).toContainText(new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(order.amountCents/100));
 await dialog.getByRole('button',{name:'Ja, betaald',exact:true}).evaluate(node=>{node.click();node.click();});
}
async function noSheets(h){const value=await h.read();expect(value.books).toEqual([]);expect(value.batches).toEqual([]);expect((value.orders??[]).every(order=>order.bookIds.length===0&&!order.issuance?.startedAt)).toBe(true);expect((await h.db.prepare('SELECT count(*) AS n FROM bingo_codes').first()).n).toBe(0);expect([...h.files.keys()].filter(key=>/^bingo-(orders|pdfs)\//.test(key))).toEqual([]);return value;}
async function evidence(page,h,name){await mkdir(output,{recursive:true});await page.screenshot({path:output+'/'+name+'.png',fullPage:false});await writeFile(output+'/'+name+'.json',JSON.stringify({...h.proof,limits:'Isolated real handlers and SQLite memory; supplied server identities; captured mail; no live auth, bank, mail provider or remote storage.'},null,2)+'\n');}

test('historical orders keep the original mail, single-page PDF and booklet identities outside the current chooser',async({page},info)=>{
 const h=await fixture(page,info);
 try{
  const path='/games/'+h.archived.id+'/orders';
  const {order}=await h.call(path,{user:family,method:'POST',body:{quantity:1,profileIds:['qa-noor'],fulfillmentChoice:'both'}},201);
  const base=path+'/'+order.id;
  await h.call(base+'/payment-link',{user:host,method:'POST',body:{paymentUrl,amountCents:250}});
  expect(h.proof.mail.filter(value=>value.context.kind==='payment')).toHaveLength(0);
  await h.call(base+'/payment-link',{user:host,method:'POST',body:{paymentUrl,amountCents:250,sendMail:true}});
  const payment=h.proof.mail.filter(value=>value.context.kind==='payment');expect(payment).toHaveLength(1);
  for(const text of ['Betaal via bunq',paymentUrl,h.archived.title,order.number])expect(payment[0].message.html).toContain(text);
  await h.call(base+'/pdf',{user:family},403);
  await h.call(base+'/approve',{user:host,method:'POST',body:{confirm:true}});
  const before=(await h.store.game(h.archived.id)).data.books;expect(before).toHaveLength(1);
  const pdf=await h.raw(base+'/pdf',{user:family});expect(pdf.status).toBe(200);
  expect((await PDFDocument.load(await pdf.arrayBuffer())).getPageCount()).toBe(1);
  await h.call(base+'/pdf',{user:stranger},403);
  await adminScreen(page,h);await openPickup(page);
  await expect(page.getByRole('region',{name:'Ophaalplanning'})).not.toContainText(order.number);
  await familyScreen(page,h);await page.getByRole('navigation',{name:'Boekjes en bestellingen'}).getByRole('button',{name:'Mijn bestellingen',exact:true}).click();
  await expect(page.getByRole('region',{name:'Mijn bestellingen'})).toHaveAttribute('aria-busy','false');
  await expect(page.locator('.fo-no-orders')).toBeVisible();
  await expect(page.locator('[data-order-id="'+order.id+'"]')).toHaveCount(0);
  expect((await h.store.game(h.archived.id)).data.books).toEqual(before);
  expect(h.proof.errors).toEqual([]);expect(h.proof.unexpected).toEqual([]);expect(h.proof.external).toEqual([]);
 } finally {await page.close();await h.close();}
});

for(const width of [1366,390])test(`order flow ${width}px: three fulfillment choices, explicit bunq mail, paid-only identical family/pickup sheets`,async({page},info)=>{
 test.setTimeout(180000);page.setDefaultTimeout(12000);await page.setViewportSize({width,height:width===390?844:1000});const h=await fixture(page,info);
 try{
  await familyScreen(page,h);const orders=[];for(const [choice,label,quantity] of choices)orders.push(await orderThroughScreen(page,h,choice,label,quantity));await noSheets(h);
  for(const order of orders){await h.call(`/games/${h.game.id}/orders/${order.id}/pdf`,{user:family},403);await h.call(`/games/${h.game.id}/orders/${order.id}/pdf`,{user:host},403);await h.call(`/games/${h.game.id}/orders/${order.id}/approve`,{user:family,method:'POST',body:{confirm:true}},403);}
  await adminScreen(page,h);const pickup=await openPickup(page);await expect(pickup).toContainText(orders[1].number);await expect(pickup).toContainText(orders[2].number);await expect(pickup).not.toContainText(orders[0].number);await expect(pickup).toContainText('Fictief gezin');await expect(pickup.getByRole('link')).toHaveCount(0);await page.getByLabel('Ophaalbestellingen voor show',{exact:true}).selectOption(h.second.id);await expect(pickup).not.toContainText(orders[1].number);await page.getByLabel('Ophaalbestellingen voor show',{exact:true}).selectOption(h.game.id);
  for(let i=0;i<orders.length;i++){
   const order=orders[i],dialog=await openOrder(page,order.number),input=dialog.getByLabel(/^Bunq-betaallink/),url=i===2?'https://bunq.me/o/CaseSensitiveCode?memo=Hi%20Milo&ref=XYZ':paymentUrl;
   await paste(input,i===1?share:i===2?'Betaal via “'+url+'”.':url);await expect(input).toHaveValue(url);await dialog.getByRole('button',{name:'Betaallink opslaan',exact:true}).click();await expect.poll(async()=>(await h.read()).orders.find(value=>value.id===order.id).paymentUrl).toBe(url);expect(h.proof.mail.filter(value=>value.context.kind==='payment')).toHaveLength(i);await noSheets(h);
   const send=dialog.getByRole('button',{name:'Betaalverzoek versturen',exact:true});await expect(send).toBeEnabled();await send.evaluate(node=>{node.click();node.click();});await expect(dialog.getByText('Aangeboden aan de maildienst',{exact:true})).toBeVisible();expect(h.proof.mail.filter(value=>value.context.kind==='payment')).toHaveLength(i+1);const mail=h.proof.mail.filter(value=>value.context.kind==='payment').at(-1);expect(mail.message.to).toEqual(['fictief-gezin@example.test']);expect(mail.message.html).toContain('Open mijn betaallink');expect(mail.message.html).toContain(url.replaceAll('&','&amp;'));expect(mail.message.html).toContain(h.game.title);expect(mail.message.html).toContain(order.number);expect(mail.message.html).toContain(String(order.quantity));expect(mail.message.text).toContain((order.amountCents/100).toFixed(2).replace('.',','));expect((await h.read()).orders.find(value=>value.id===order.id).payment?.state).not.toBe('verified');await noSheets(h);await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();
  }
  await familyScreen(page,h);await page.getByRole('navigation',{name:'Boekjes en bestellingen'}).getByRole('button',{name:'Mijn bestellingen',exact:true}).click();const pendingCard=page.locator(`[data-order-id="${orders[2].id}"]`);const popupReady=page.waitForEvent('popup');await pendingCard.getByRole('link',{name:'Open betaallink',exact:true}).click();const popup=await popupReady;await popup.waitForLoadState('domcontentloaded');await expect(popup.getByText('Fictieve betaalpagina.',{exact:false})).toBeVisible();await popup.close();expect(h.proof.paymentLinkOpens).toHaveLength(1);await noSheets(h);expect((await h.read()).orders.every(order=>order.payment?.state!=='verified')).toBe(true);await adminScreen(page,h);await evidence(page,h,'unpaid-pickup-'+width);
  // One cancelable confirmation replaces the transaction/order inputs and checkbox.
  // All three choices receive exactly the ordered count after backoffice approval.
  for(const order of orders){const dialog=await openOrder(page,order.number);await dialog.getByRole('button',{name:'Betaald',exact:true}).click();await expect(dialog.getByRole('button',{name:'Annuleren',exact:true})).toBeFocused();await dialog.getByRole('button',{name:'Annuleren',exact:true}).click();await expect(dialog.getByRole('button',{name:'Betaald',exact:true})).toBeVisible();expect((await h.read()).orders.find(value=>value.id===order.id).payment?.state).not.toBe('verified');await approveThroughScreen(dialog,order);await expect(dialog.getByRole('heading',{name:'Alles staat klaar.',exact:true})).toBeVisible();await expect(dialog.locator('.oa-book-assignments>div')).toHaveCount(order.quantity);expect(h.proof.writes.filter(value=>value.path.endsWith('/'+order.id+'/approve'))).toHaveLength(1);const approval=h.proof.writes.find(value=>value.path.endsWith('/'+order.id+'/approve'));expect(approval.body.confirm).toBe(true);expect(approval.body.paymentEvidence).toBeUndefined();expect(approval.body.paymentVerified).toBeUndefined();await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();}
  const issued=await h.read(),identity=issued.books.map(book=>({id:book.id,ticket:book.ticket,code:book.code,cards:book.cards}));expect(issued.books).toHaveLength(6);expect((await h.db.prepare('SELECT count(*) AS n FROM bingo_codes').first()).n).toBe(6);expect(issued.orders.every(order=>order.payment.state==='verified'&&order.payment.verifiedBy===host&&order.payment.verifiedAt)).toBe(true);
  await openPickup(page);await expect(pickup.getByRole('link',{name:'Printbladen',exact:true})).toHaveCount(2);
  await familyScreen(page,h);await page.getByRole('navigation',{name:'Boekjes en bestellingen'}).getByRole('button',{name:'Mijn bestellingen',exact:true}).click();
  for(const order of orders){const card=page.locator(`[data-order-id="${order.id}"]`),toggle=card.locator('.fo-order-toggle');await expect(toggle).toBeVisible();if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(card.getByRole('link',{name:'Download kleur',exact:true})).toBeVisible();const stored=issued.orders.find(value=>value.id===order.id);for(const bookId of stored.bookIds)await expect(card.getByText('Blad #'+issued.books.find(book=>book.id===bookId).ticket,{exact:true})).toBeVisible();
   const href=await card.getByRole('link',{name:'Download kleur',exact:true}).getAttribute('href'),download=await page.evaluate(async url=>{const response=await fetch(url);return {status:response.status,type:response.headers.get('content-type'),cache:response.headers.get('cache-control'),bytes:(await response.arrayBuffer()).byteLength};},href);expect(download.status).toBe(200);expect(download.type).toBe('application/pdf');expect(download.cache).toBe('private, no-store');expect(download.bytes).toBeGreaterThan(1000);
   const pdf=await h.raw(`/games/${h.game.id}/orders/${order.id}/pdf`,{user:host});expect((await PDFDocument.load(await pdf.arrayBuffer())).getPageCount()).toBe(order.quantity);await h.call(`/games/${h.game.id}/orders/${order.id}/pdf`,{user:stranger},403);for(const id of stored.bookIds)await h.call(`/games/${h.game.id}/books/${id}/pdf`,{user:stranger},403);
   const repeated=await Promise.all([h.call(`/games/${h.game.id}/orders/${order.id}/approve`,{user:host,method:'POST',body:{}}),h.call(`/games/${h.game.id}/orders/${order.id}/approve`,{user:host,method:'POST',body:{}})]);for(const value of repeated)expect(value.order.bookIds).toEqual(stored.bookIds);
  }
  expect((await h.read()).books.map(book=>({id:book.id,ticket:book.ticket,code:book.code,cards:book.cards}))).toEqual(identity);expect(h.proof.errors).toEqual([]);expect(h.proof.unexpected).toEqual([]);expect(h.proof.external).toEqual([]);h.proof.acceptance={choices:choices.map(value=>value[0]),quantity:6,priceCents:1500,pickupUsesCustomerNumbers:true,noSheetsBeforePaid:true,mailAcceptedOnly:true,explicitSend:true,forgedApprovalDenied:true,otherFamilyDownloadsDenied:true,idempotentApproval:true};await evidence(page,h,'paid-family-'+width);
 }catch(error){if(!page.isClosed()){await evidence(page,h,'failure-'+test.info().title.slice(0,22).replaceAll(/[^a-z0-9]/gi,'-'));await writeFile(output+'/failure-body.txt',await page.locator('body').innerText());}throw error;}finally{await page.close();await h.close();}
});

test('bunq validation retains bad input; captured mail failure retries; generation failure retains payment and safely resumes',async({page},info)=>{
 test.setTimeout(150000);page.setDefaultTimeout(12000);const h=await fixture(page,info);
 try{
  await familyScreen(page,h);const order=await orderThroughScreen(page,h,'both','Zelf printen én ophalen',2);await adminScreen(page,h);let dialog=await openOrder(page,order.number);const input=dialog.getByLabel(/^Bunq-betaallink/);
  for(const bad of ['https://bunq.me.evil.invalid/o/Lookalike','hier staat geen link',paymentUrl+' https://bunq.me/o/OtherCode','https://user:pass@bunq.me/o/Code','https://bunq.me:444/o/Code']){await paste(input,bad);await expect(input).toHaveValue(bad);await expect(dialog.getByRole('alert')).toBeVisible();expect((await h.read()).orders[0].paymentUrl).toBe('');await h.call(`/games/${h.game.id}/orders/${order.id}/payment-link`,{user:host,method:'POST',body:{paymentUrl:bad,amountCents:500,sendMail:true}},400);}
  h.state.failMail=1;await paste(input,share);await expect(input).toHaveValue(paymentUrl);await dialog.getByRole('button',{name:'Betaalverzoek versturen',exact:true}).click();await expect(dialog.locator('.oa-mail-state.failed')).toBeVisible();let saved=(await h.read()).orders[0];expect(saved.paymentMail.status).toBe('failed');expect(saved.paymentMail.acceptedByProvider).not.toBe(true);await noSheets(h);await dialog.locator('.oa-mail-state.failed').getByRole('button',{name:'Opnieuw proberen',exact:true}).click();await expect(dialog.getByText('Aangeboden aan de maildienst',{exact:true})).toBeVisible();expect(h.proof.mail.filter(value=>value.context.kind==='payment')).toHaveLength(2);const failed=h.proof.mail.filter(value=>value.context.kind==='payment');expect(failed[0].idempotencyKey).toBe(failed[1].idempotencyKey);expect(failed[0].message).toEqual(failed[1].message);await noSheets(h);
  h.state.failApproval=3;await approveThroughScreen(dialog,order);await expect(dialog.getByRole('alert')).toContainText('betaling tijdelijk niet opgeslagen');await expect(dialog.getByRole('heading',{name:'Betaling bevestigen',exact:true})).toBeVisible();await expect(dialog.getByRole('textbox')).toHaveCount(0);expect((await h.read()).orders[0].payment?.state).not.toBe('verified');await noSheets(h);
  h.state.failGeneration=1;await dialog.getByRole('button',{name:'Ja, betaald',exact:true}).click();await expect(dialog.getByRole('button',{name:'Bladen opnieuw klaarzetten',exact:true})).toBeVisible();saved=(await h.read()).orders[0];expect(saved.payment.state).toBe('verified');expect(saved.payment.verifiedBy).toBe(host);expect(saved.issuance.state).toBe('failed');expect(saved.bookIds).toEqual([]);expect((await h.read()).books).toEqual([]);await h.call(`/games/${h.game.id}/orders/${order.id}/pdf`,{user:host},403);await evidence(page,h,'generation-failed-paid');
  await familyScreen(page,h);await page.getByRole('navigation',{name:'Boekjes en bestellingen'}).getByRole('button',{name:'Mijn bestellingen',exact:true}).click();await expect(page.getByText('Jullie betaling is bevestigd.',{exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Download kleur',exact:true})).toHaveCount(0);
  await adminScreen(page,h);dialog=await openOrder(page,order.number);await dialog.getByRole('button',{name:'Bladen opnieuw klaarzetten',exact:true}).click();await expect(dialog.getByRole('heading',{name:'Alles staat klaar.',exact:true})).toBeVisible();const complete=await h.read(),identities=structuredClone(complete.books);expect(complete.books).toHaveLength(2);expect(complete.orders[0].payment).toEqual(saved.payment);expect(h.proof.generationFailures).toBe(1);
  // Historic paid orders keep their identities and show an unknown fulfillment
  // choice without interpreting absence as print or pickup.
  await h.store.mutate(h.game.id,{},value=>{delete value.orders[0].fulfillmentChoice;delete value.orders[0].issuance;});await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();await page.getByRole('button',{name:'Bestellingen verversen',exact:true}).click();dialog=await openOrder(page,order.number);await expect(dialog).toContainText('Onbekend');await h.call(`/games/${h.game.id}/orders/${order.id}/approve`,{user:host,method:'POST',body:{}});expect((await h.read()).books).toEqual(identities);await evidence(page,h,'generation-recovered-legacy');
  expect(h.proof.errors).toEqual([]);expect(h.proof.unexpected).toEqual([]);expect(h.proof.external).toEqual([]);
 }catch(error){if(!page.isClosed()){await evidence(page,h,'failure-'+test.info().title.slice(0,22).replaceAll(/[^a-z0-9]/gi,'-'));await writeFile(output+'/failure-body.txt',await page.locator('body').innerText());}throw error;}finally{await page.close();await h.close();}
});

for(const width of [1440,390]) test('Vlampie V3 proefdruk, oplage en herdruk '+width+'px', async({page},info)=>{
  test.setTimeout(100000);
  await page.setViewportSize({width,height:width===390?844:1024});
  const h=await fixture(page,info,{roundCount:4});
  const screenshot=async name=>{
    if(!process.env.BOOKLET_EVIDENCE_ROOT)return;
    await page.screenshot({path:process.env.BOOKLET_EVIDENCE_ROOT+'/'+name+'-'+width+'.png',animations:'disabled'});
  };
  const radio=(scope,name)=>scope.getByRole('radio',{name,exact:true});
  const choose=async(scope,name)=>{
    const target=radio(scope,name);
    await target.locator('..').click();
    await expect(target).toBeChecked();
  };
  try {
    h.state.role=host;
    await page.goto('/#/shows');
    const card=page.locator('[data-show-id="'+h.game.id+'"]');
    await expect(card).toContainText(h.game.title);
    await expect(page.locator('[data-show-id="'+h.archived.id+'"]')).toHaveCount(0);
    await card.getByRole('button',{name:'Open show',exact:true}).click();
    // The title also appears on the card. Wait for navigation to finish
    // before leaving the chosen show's overview for the print controls.
    await expect(page).toHaveURL(/#\/overview$/);
    await expect(page.getByRole('heading',{name:h.game.title,exact:true,level:1})).toBeVisible();
    await page.getByRole('link',{name:/^Bingoboekjes [0-9]+$/}).click();
    await expect(page).toHaveURL(/#\/books$/);
    const preview=page.getByRole('region',{name:'Voorbeeld en drukinstellingen'});
    await expect(preview).toBeVisible();
    await expect(radio(preview,'Vouwboekje')).toBeChecked();
    await expect(radio(preview,'Kleur')).toBeChecked();
    await radio(preview,'Vouwboekje').press('ArrowRight');
    await expect(radio(preview,'Nietboekje')).toBeChecked();
    for(const [layout,layoutName] of [['fold','Vouwboekje'],['staple','Nietboekje']]){
      await choose(preview,layoutName);
      for(const [mode,modeName] of [['color','Kleur'],['mono','Zwart-wit (inktarm)']]){
        await choose(preview,modeName);
        const base='/assets/vlampie-print/'+layout+'-'+mode;
        for(const [n,label] of [[1,'Voorzijde'],[2,'Achterzijde']]){
          await choose(preview,label);
          const image=preview.getByRole('img',{name:/ongeldige proefdruk/});
          await expect(image).toHaveAttribute('src',base+'-'+n+'.webp');
          await image.evaluate(img=>img.decode());
          expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
          await screenshot(layout+'-'+mode+'-'+n);
        }
        const proof=preview.getByRole('link',{name:'Proefdruk als PDF'});
        await expect(proof).toHaveAttribute('href',base+'.pdf');
        const [download]=await Promise.all([page.waitForEvent('download'),proof.click()]);
        expect(await download.failure()).toBeNull();
      }
    }
    await noSheets(h);
    await preview.getByRole('button',{name:'Boekjes genereren'}).click();
    const modal=page.getByRole('dialog');
    await expect(radio(modal,'Nietboekje')).toBeChecked();
    await expect(radio(modal,'Zwart-wit (inktarm)')).toBeChecked();
    for(const text of ['25 boekjes','25 A4-vellen','50 PDF-pagina’s'])await expect(modal).toContainText(text);
    await screenshot('aantal');
    await modal.getByRole('spinbutton').fill('2');
    await expect(modal).toContainText('4 PDF-pagina’s');
    await modal.getByRole('button',{name:'Genereer unieke boekjes'}).click();
    const batch=page.locator('.bp-batch').filter({hasText:'Batch 1'});
    await expect(batch).toContainText('Nietboekje · Zwart-wit (inktarm)');
    const initial=await h.read();
    expect(initial.batches).toHaveLength(1);
    expect(initial.batches[0].print).toMatchObject({layout:'staple',mode:'mono',format:'A4',template:'vlampie-v3'});
    await batch.getByRole('button',{name:'Andere uitvoering'}).click();
    await expect(radio(batch,'Nietboekje')).toBeChecked();
    await choose(batch,'Vouwboekje');
    await choose(batch,'Kleur');
    const link=batch.getByRole('link',{name:'Opnieuw downloaden'});
    await expect(link).toHaveAttribute('href',/pdf\?layout=fold&mode=color$/);
    const file=await link.evaluate(async a=>{
      const response=await fetch(a.href);
      return {status:response.status,header:response.headers.get('content-disposition'),bytes:(await response.arrayBuffer()).byteLength};
    });
    expect(file.status).toBe(200);
    expect(file.header).toContain('Vouwboekje');
    expect(file.bytes).toBeGreaterThan(10000);
    expect(JSON.stringify((await h.read()).books)===JSON.stringify(initial.books)).toBe(true);
    expect(h.proof.writes.filter(p=>p.path.endsWith('/generate'))).toHaveLength(1);
    expect(h.proof.errors).toEqual([]);
  } finally {await page.close();await h.close();}
});

test('Vlampie V3 herdruk via ophaalplanning, bestelling, los boekje en gezinsaccount',async({page},info)=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:390,height:844});
  const h=await fixture(page,info,{roundCount:4});
  const orders='/games/'+h.game.id+'/orders';
  const checkReprint=async(scope,path,{player=false,expanded=false}={})=>{
    const link=scope.getByRole('link',{name:'Opnieuw downloaden',exact:true});
    if(!expanded){
      await expect(link).toHaveAttribute('href','/api/bingo'+path+'/pdf'+(player?'?player=1':''));
      await scope.getByRole('button',{name:'Andere uitvoering',exact:true}).click();
    }
    await expect(scope.getByRole('radio',{name:'Vouwboekje'})).toBeChecked();
    await expect(scope.getByRole('radio',{name:'Kleur',exact:true})).toBeChecked();
    for(const [layout,label] of [['fold','Vouwboekje'],['staple','Nietboekje']]){
      await scope.getByRole('radio',{name:label}).check();
      for(const [mode,variant] of [['color','Kleur'],['mono','Zwart-wit (inktarm)']]){
        await scope.getByRole('radio',{name:variant,exact:true}).check();
        await expect(link).toHaveAttribute('href','/api/bingo'+path+'/pdf?layout='+layout+'&mode='+mode+(player?'&player=1':''));
      }
    }
    const download=await link.evaluate(async anchor=>{
      const response=await fetch(anchor.href);
      return {name:response.headers.get('content-disposition'),bytes:(await response.arrayBuffer()).byteLength};
    });
    expect(download.name).toContain('Nietboekje-zwart-wit');
    expect(download.bytes).toBeGreaterThan(1000);
    expect(h.proof.downloads.at(-1)).toMatchObject({path:'/api/bingo'+path+'/pdf',status:200});
  };
  try{
    const {order}=await h.call(orders,{user:family,method:'POST',body:{quantity:1,profileIds:['qa-noor'],fulfillmentChoice:'both'}},201);
    const orderPath=orders+'/'+order.id;
    const {order:adminOrder}=await h.call(orderPath+'/payment-link',{user:host,method:'POST',body:{paymentUrl,amountCents:250}});
    await adminScreen(page,h);
    const pickup=await openPickup(page);
    await expect(pickup).toContainText(order.number);
    await expect(pickup.getByRole('link')).toHaveCount(0);
    const dialog=await openOrder(page,order.number);
    await approveThroughScreen(dialog,adminOrder);
    await expect(dialog.getByRole('heading',{name:'Alles staat klaar.'})).toBeVisible();
    const before=await h.read();
    expect(before.books).toHaveLength(1);
    const bookPath='/games/'+h.game.id+'/books/'+before.books[0].id;
    await checkReprint(dialog,orderPath);
    await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();
    await openPickup(page);await checkReprint(pickup,orderPath);
    await page.goto('/#/books');
    await page.getByRole('button',{name:'Andere uitvoering voor boekje '+before.books[0].ticket}).click();
    await checkReprint(page.getByRole('dialog'),bookPath,{expanded:true});
    await familyScreen(page,h);
    await checkReprint(page.locator('.fam-book'),bookPath,{player:true});
    await page.getByRole('navigation',{name:'Boekjes en bestellingen'}).getByRole('button',{name:'Mijn bestellingen',exact:true}).click();
    await checkReprint(page.locator('.fo-ready'),orderPath,{player:true});
    const after=await h.read();
    expect(JSON.stringify(after.books)===JSON.stringify(before.books)).toBe(true);
    expect(after.batches).toEqual(before.batches);
    expect(h.proof.writes.some(p=>p.path.endsWith('/generate'))).toBe(false);
    expect(h.proof.errors).toEqual([]);
  } finally {await page.close();await h.close();}
});
