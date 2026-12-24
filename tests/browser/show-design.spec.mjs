import {openClassicStudio} from '../helpers/classic-studio.mjs';
import {test,expect} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CHARACTERS} from '../../server/characters.js';
import {makeGame} from '../../server/bingo-model.js';
import {handleBingo} from '../../server/bingo.js';
import {BingoStore} from '../../server/bingo-store.js';
import {createStorageEnvironment} from '../../server/node-storage.js';
import {handleVlampieV5} from '../../server/vlampie-v5.js';
import {handleShowDesign} from '../../server/show-design.js';
import {wakeDesignJobs} from '../../server/show-design-jobs.js';
import {defaultPresentation} from '../../server/presentation-model.js';

test.use({actionTimeout:15000});
const descriptions={avontuur:['Het spoor van de sterren','zoeken spoor verdwalen vinden ontdekken sterren geheim avontuur'],publiek:['Het grote vrolijke samenspel','klappen dansen springen ritme voeten handen meedoen spel beweging'],komedie:['De hoed staat ondersteboven','hoed banaan oeps verwarring vergissing lachen grapje komedie']};
async function fixture(page,testInfo,{partial=false,vlampie=false}={}){
 const origin=new URL(testInfo.project.use.baseURL).origin,path=await mkdtemp(join(tmpdir(),'milo-design-browser-')),storage=await createStorageEnvironment({SQLITE_PATH:join(path,'app.sqlite'),OBJECT_STORAGE_PATH:join(path,'objects')}),owner=crypto.randomUUID(),env={...storage,AUTH_IDENTITY:{user:owner,admin:true,email:'fictional@example.test'},VLAMPIE_SETTINGS_KEY:'03'.repeat(32),OPENAI_API_KEY:'synthetic-no-real-provider',OPENAI_ENV_ONLY:true},games=new BingoStore(env.DB),game=makeGame({brandId:vlampie?'vlampie':'milo',title:'Fictieve browserrepetitie',date:'2027-12-01T18:00Z'},owner,origin),proof={audio:[],forbidden:[],provider:[],errors:[],design:[]};
 if(vlampie){
  game.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:game.id,ownerId:owner};
  game.settings.minigames=['plingo','wheel','race','stack','case','pusher','midnight'];
  Object.assign(env,{APP_URL:origin,NODE_ENV:'test',MILO_LOCAL_AUTH:'true',MAIL_ENVIRONMENT:'staging',
   VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:game.id,profile:'duindorp-v22'})});
  delete env.OPENAI_API_KEY;
 }
 await env.DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(owner,'regie').run();await games.create(game);
 let fail=partial;
 const provider=async(_url,init)=>{const request=JSON.parse(init.body),input=JSON.parse(request.input);proof.provider.push({direction:input.direction.id,slots:input.slots.length});if(fail&&input.direction.id==='avontuur'){fail=false;return Response.json({error:{message:'Synthetic rate limit'}},{status:429});}const [title,words]=descriptions[input.direction.id];const proposal={title,logline:'Een complete vrolijke familieshow: '+words,storyForm:input.direction.title,tone:'Warm en speels',productionNotes:['Alle gezinnen en gebeurtenissen in deze test zijn fictief.'],scenes:input.slots.map(slot=>({slotId:slot.id,title:slot.title,purpose:slot.purpose,speakerTurns:slot.role==='guest'?[{speakerId:input.options.leadId,text:'Wat fijn dat je komt helpen met '+words+'.'},{speakerId:input.options.guestIds[0],text:'Hallo vrienden! Ik help vandaag vrolijk mee met '+words+'.'}]:(slot.role==='random-call'?['Hallo, wat gezellig dat je meedoet!','Kies sterren of bubbels, dan tellen we samen af.','Dank je wel voor je hulp en een vrolijke zwaai!']:['Hallo lieve vrienden! Samen beleven we vandaag '+words+'. Jullie mogen gezellig meedoen, wat wordt het een vrolijk avontuur!']).map(text=>({speakerId:slot.role==='magic'?'milo':input.options.leadId,text:input.feedback?'Een nog enthousiastere, vrolijke versie! '+text:text})),operatorNotes:'Laat het fictieve publiek reageren.',cameraId:null,cueId:slot.role==='magic'?'star-hat':null,durationEstimate:25,fallbackTurns:['magic','guest','random-call'].includes(slot.role)?[{speakerId:input.options.leadId,text:'Dan doen we het gezellig samen vanuit de studio. Een grote zwaai voor iedereen!'}]:[]}))};return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({...proposal,scenes:Object.fromEntries(proposal.scenes.map(scene=>[scene.slotId,scene.slotId==='guest'?{...scene,speakerTurns:{hostOpening:scene.speakerTurns[0],guestReply:scene.speakerTurns[1],hostClosing:scene.speakerTurns[0]}}:scene]))})}]}],usage:{input_tokens:100,output_tokens:1000}});};
 await page.addInitScript(id=>localStorage.setItem('mf-production',id),game.brandId);page.on('pageerror',e=>proof.errors.push(e.message));
 await page.route('**/*',async route=>{
  const target=new URL(route.request().url());if(target.origin!==origin){proof.forbidden.push(target.origin);return route.abort('blockedbyclient');}if(!target.pathname.startsWith('/api/'))return route.continue();
  const req=route.request(),url=new URL(req.url()),method=req.method(),body=method==='GET'?undefined:req.postDataJSON(),request=new Request(req.url(),{method,headers:req.headers(),...(body?{body:JSON.stringify(body)}:{})});let response;
  if(url.pathname==='/api/show-design'){proof.design.push({action:body?.action||'read',method});response=await handleShowDesign(request,env,provider);}
  else if(url.pathname==='/api/vlampie-v5'&&vlampie)response=await handleVlampieV5(request,env);
  else if(url.pathname.startsWith('/api/bingo/'))response=await handleBingo(request,env);
  else if(method!=='GET'){proof.forbidden.push(url.pathname);if(url.pathname.startsWith('/api/openai/'))proof.audio.push(url.pathname);response=Response.json({error:{message:'No real integrations in this test'}},{status:403});}
  else if(url.pathname==='/api/auth/session')response=Response.json({authenticated:true,user:owner,email:'fictional@example.test',role:'regie',configured:true});
  else if(url.pathname==='/api/characters')response=Response.json({characters:Object.values(CHARACTERS),revision:0});
  else if(url.pathname==='/api/openai/status')response=Response.json({configured:true,canManage:true,source:'environment',revision:'synthetic',liveVerified:false});
  else if(url.pathname==='/api/livekit/settings')response=Response.json({configured:false,canManage:true});
  else if(url.pathname==='/api/live-calls')response=Response.json({call:null,serverTime:Date.now()});
  else if(url.pathname==='/api/output')response=Response.json({state:null,serverTime:Date.now()});
  else if(url.pathname==='/api/presentation/document')response=Response.json({document:defaultPresentation(),revision:0});
  else response=Response.json({messages:[],members:[],events:[],cursor:0,self:{canSend:false},serverTime:Date.now()});
  await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
 });
 if(!vlampie)await openClassicStudio(page);
 return {env,owner,game,games,proof,close:async()=>{await page.close();await wakeDesignJobs(env,owner,{fetcher:provider});await env.DB.close();await rm(path,{recursive:true,force:true});}};
}
async function create(page){await page.goto('/#/design');await page.getByLabel(/^Beschrijf je show/).fill('Milo zoekt een verdwenen ster in een vrolijk Nederlands avontuur. Korte grappige publieksmomenten en een warm slot.');await page.getByRole('button',{name:'Maak drie voorstellen',exact:true}).click();await expect(page.getByText('Klaar om te bekijken',{exact:true})).toHaveCount(3);}
test('three durable proposals, manual edit, scene rewrite, reload, variant, new set and ordinary editable import without audio; synthetic provider',async({page},info)=>{
 const h=await fixture(page,info);try{await create(page);await expect(page.locator('.sd-candidate')).toHaveCount(3);await page.screenshot({path:info.outputPath('ai-desktop.png'),fullPage:false});await page.getByRole('button',{name:'Lees het hele draaiboek'}).first().click();await expect(page.locator('.sd-system-cue .sd-goals>div')).toHaveCount(10);const scene=page.locator('.sd-scene').first();await scene.getByRole('button',{name:'Bewerk tekst'}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel(/Spreektekst/).first().fill('Mijn handmatige openingszin blijft bewaard voor alle lieve vrienden.');await dialog.getByRole('button',{name:'Bewaar deze scène'}).click();await expect(scene).toContainText('Mijn handmatige openingszin');
  await page.locator('.sd-scene').nth(2).getByRole('button',{name:'Andere formulering'}).click();await page.getByRole('dialog').getByLabel('Wat wil je anders?').fill('Maak deze scène enthousiaster.');await page.getByRole('dialog').getByRole('button',{name:'Maak een voorbeeld'}).click();await expect(page.getByText('Vergelijk de nieuwe scène',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Nieuwe scène toepassen'}).click();await expect(scene).toContainText('Mijn handmatige openingszin');await page.reload();await page.getByRole('button',{name:'Lees het hele draaiboek'}).first().click();await expect(page.locator('.sd-scene').first()).toContainText('Mijn handmatige openingszin');
  await page.getByRole('button',{name:'Maak een variant',exact:true}).first().click();await page.getByRole('dialog').getByLabel('Wat wil je anders?').fill('Maak dit verhaal extra feestelijk.');await page.getByRole('dialog').getByRole('button',{name:'Maak een voorbeeld'}).click();await expect(page.locator('.sd-candidate')).toHaveCount(1);await expect(page.getByText('Klaar om te bekijken',{exact:true})).toHaveCount(1);await page.getByRole('button',{name:'Nieuwe reeks',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Maak een voorbeeld'}).click();await expect(page.locator('.sd-candidate')).toHaveCount(3);await expect(page.getByText('Klaar om te bekijken',{exact:true})).toHaveCount(3);
  await page.getByRole('button',{name:'Lees het hele draaiboek'}).first().click();await page.getByRole('button',{name:'Gebruik als nieuwe show'}).click();await page.getByRole('dialog').getByRole('button',{name:'Maak conceptshow'}).click();await page.getByRole('button',{name:'Open in draaiboek'}).click();await expect(page.locator('[data-page="script"]')).toBeVisible();await expect(page.locator('.mf-page-head h1')).toHaveText('Het spoor van de sterren');expect((await h.games.games()).length).toBe(2);expect(h.proof.audio).toEqual([]);expect(h.proof.forbidden).toEqual([]);expect(h.proof.errors).toEqual([]);
 }finally{await h.close();}
});
test('partial failure keeps two complete candidates usable and retry generates only the failed proposal',async({page},info)=>{const h=await fixture(page,info,{partial:true});try{await page.goto('/#/design');await page.getByLabel(/^Beschrijf je show/).fill('Een gezellige magische show met veel vrolijke publieksopdrachten.');await page.getByRole('button',{name:'Maak drie voorstellen',exact:true}).click();await expect(page.getByText('Klaar om te bekijken',{exact:true})).toHaveCount(2);await expect(page.getByRole('button',{name:'Probeer dit voorstel opnieuw'})).toBeVisible();await page.getByRole('button',{name:'Probeer dit voorstel opnieuw'}).click();await expect(page.getByText('Klaar om te bekijken',{exact:true})).toHaveCount(3);expect(h.proof.provider).toHaveLength(4);await page.reload();await expect(page.getByText('Klaar om te bekijken',{exact:true})).toHaveCount(3);expect(h.proof.provider).toHaveLength(4);expect(h.proof.errors).toEqual([]);}finally{await h.close();}});
test('selected existing scene changes only after explicit diff confirmation and preserves game structure',async({page},info)=>{const h=await fixture(page,info);try{await create(page);const before=structuredClone((await h.games.game(h.game.id)).data);await page.getByRole('button',{name:'Lees het hele draaiboek'}).first().click();await page.getByRole('button',{name:'Teksten overnemen in huidige show'}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();await dialog.getByLabel('Welkom',{exact:true}).selectOption(h.game.plan.blocks.find(b=>b.type==='welcome').id);await dialog.getByRole('button',{name:'Bekijk de verschillen'}).click();await expect(dialog.getByRole('heading',{name:'Huidige versie'})).toBeVisible();expect((await h.games.game(h.game.id)).data.plan).toEqual(before.plan);await dialog.getByRole('button',{name:'Vervang uitsluitend deze 1 scènes'}).click();await expect(page.locator('[data-page="script"]')).toBeVisible();const after=(await h.games.game(h.game.id)).data;expect(after.preparationRevision).toBe(before.preparationRevision+1);expect(after.plan.blocks.filter(b=>b.type==='round')).toEqual(before.plan.blocks.filter(b=>b.type==='round'));expect(after.plan.blocks.map(b=>b.id)).toEqual(before.plan.blocks.map(b=>b.id));expect(after.plan.blocks.find(b=>b.type==='welcome').text).not.toBe(before.plan.blocks.find(b=>b.type==='welcome').text);expect(h.proof.forbidden).toEqual([]);}finally{await h.close();}});
test('mobile comparison and full script remain within the viewport',async({page},info)=>{await page.setViewportSize({width:390,height:844});const h=await fixture(page,info);try{await create(page);await expect(page.locator('.sd-candidate')).toHaveCount(3);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('button',{name:'Lees het hele draaiboek'}).first().click();await expect(page.locator('.sd-goals>div')).toHaveCount(10);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('ai-mobile.png'),fullPage:false});expect(h.proof.errors).toEqual([]);}finally{await h.close();}});

test('Vlampie Next uses the approved local concept, shows the diff and never calls the proposal provider',async({page},info)=>{
 const h=await fixture(page,info,{vlampie:true});
 try{
  const before=(await h.games.game(h.game.id)).data;
  await page.goto('/#/design');
  await expect(page.getByRole('heading',{name:'Lokale Vlampie-werkversie'})).toBeVisible();
  await page.getByLabel(/^Beschrijf je show/).fill('Een feestelijke Vlampie-werkversie voor de besloten repetitie met een warm welkom en een vrolijk slot.');
  await page.getByRole('button',{name:'Maak lokale werkversie',exact:true}).click();
  await expect(page.locator('.sd-candidate')).toHaveCount(1);
  await page.getByRole('button',{name:'Lees het hele draaiboek'}).click();
  await expect(page.locator('.sd-workspace')).not.toContainText(/Milo|Sterrenplein/);
  await expect(page.getByRole('button',{name:/Andere formulering|Herschrijf met AI|Maak een variant|Gebruik als nieuwe show/})).toHaveCount(0);
  await page.getByRole('button',{name:'Teksten overnemen in huidige show'}).click();
  const dialog=page.getByRole('dialog',{name:'Teksten in je huidige concept overnemen'});
  await dialog.getByRole('combobox').first().selectOption({index:1});
  await dialog.getByRole('button',{name:'Bekijk de verschillen'}).click();
  await expect(dialog.locator('.sd-merge-diffs')).toBeVisible();
  await dialog.getByRole('button',{name:'Annuleren'}).click();
  expect(h.proof.design.filter(r=>r.method==='POST').map(r=>r.action)).toEqual(['create-local','merge-preview']);
  expect((await h.games.game(h.game.id)).data).toEqual(before);
  expect(h.proof.audio).toEqual([]);
  expect(h.proof.provider).toEqual([]);
  expect(h.proof.forbidden).toEqual([]);
  expect(h.proof.errors).toEqual([]);
 }finally{await h.close();}
});
