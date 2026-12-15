import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {makeGame,activateBlock} from '../../server/bingo-model.js';

const root=fileURLToPath(new URL('../..',import.meta.url)),evidence='verification/vlampie-v5/browser/programme-monitor';
const show='e3a59cb6-f6f5-4a92-aad8-24561316915c',other='10000000-0000-4000-8000-000000000001';
const bundles=new Map();
async function bundle(name){
 if(bundles.has(name))return bundles.get(name);
 const plugins=name==='source-workspace'?[{name:'label-isolated-stage',setup(b){b.onResolve({filter:/^\.\/components\.jsx$/},args=>args.importer.endsWith('/frontend/VlampieV5Workspace.jsx')?{path:'isolated-stage',namespace:'v5-test'}:undefined);b.onLoad({filter:/.*/,namespace:'v5-test'},()=>({resolveDir:root,loader:'jsx',contents:`import React from 'react';export {Button,Modal,Pattern} from './frontend/components.jsx';export function Stage(){return <div className="mf-stage-frame" aria-label="Synthetische stilstaande 2D-referentie"><p>STILL · GEEN UITZENDPROEF</p></div>;}`}));}}]:[];
 const result=await build({entryPoints:[root+'/tests/browser/fixtures/vlampie-v5-'+name+'.jsx'],bundle:true,write:false,outfile:'/tmp/v5-'+name+'.js',format:'iife',target:'es2022',logLevel:'silent',plugins});
 const files={js:result.outputFiles.find(f=>f.path.endsWith('.js')).text,css:result.outputFiles.find(f=>f.path.endsWith('.css')).text};bundles.set(name,files);return files;
}
async function componentFixture(page,info,{name='programme-monitor',fixture={}}={}){
 const origin=new URL(info.project.use.baseURL).origin,files=await bundle(name),proof={external:[],errors:[],unexpected:[],syntheticLiveKitSDK:true,actualBrowserVideoDecode:true,actualLiveKit:false,actualUnreal:false,actualOBS:false,actualAudio:false};
 page.on('pageerror',error=>proof.errors.push(error.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!==origin){proof.external.push(url.origin+url.pathname);return route.abort();}
  if(url.pathname==='/__v5-component')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="nl"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}main{max-width:1000px;margin:auto}p{overflow-wrap:anywhere}</style><link rel="stylesheet" href="/__v5-component.css"><body><div id="root"></div><script>window.__monitorGame='+JSON.stringify(show)+';window.__sourceFixture='+JSON.stringify(fixture)+'</script><script src="/__v5-component.js"></script></body></html>'});
  if(url.pathname==='/__v5-component.js')return route.fulfill({body:files.js,contentType:'text/javascript'});
  if(url.pathname==='/__v5-component.css')return route.fulfill({body:files.css,contentType:'text/css'});
  if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
  if(name==='source-workspace'&&url.pathname.startsWith('/api/'))return fixture.route(route,url,proof);
  if(name==='source-workspace'&&url.pathname.startsWith('/assets/vlampie-v5/')&&!url.pathname.includes('..'))return route.fulfill({body:await readFile(root+'/public'+url.pathname),contentType:'image/webp'});
  proof.unexpected.push(url.pathname);return route.fulfill({status:404});
 });
 await page.goto('/__v5-component');return {proof,async finish(label){await mkdir(evidence,{recursive:true});await page.screenshot({path:evidence+'/'+label+'.png',fullPage:true});const local=await page.evaluate(()=>window.__monitorProof||null);await writeFile(evidence+'/'+label+'.json',JSON.stringify({...proof,...(local?{local}:{}),viewport:page.viewportSize(),browser:page.context().browser().version()},null,2)+'\n');expect(proof.external).toEqual([]);expect(proof.errors).toEqual([]);expect(proof.unexpected).toEqual([]);}};
}
const monitor=page=>page.locator('.v5-programme-receiver');
const emit=(page,fields)=>page.evaluate(fields=>window.__monitorControl.emit(fields),fields);
async function containedReceiver(page){
 const layout=await monitor(page).evaluate(node=>{const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};},ancestors=[];for(let parent=node.parentElement;parent;parent=parent.parentElement)ancestors.push({tag:parent.tagName,className:parent.className,bounds:box(parent)});return {receiver:box(node),ancestors,label:box(node.querySelector('.v5-programme-receiver-label')),content:[...node.querySelectorAll('.v5-programme-receiver-status strong,.v5-programme-receiver-status button,.v5-programme-receiver-status small')].map(box)};});
 expect(layout.ancestors.some(a=>a.className.includes('v5-monitor program'))).toBe(true);
 expect(layout.ancestors.some(a=>a.className.includes('v5-monitors'))).toBe(true);
 expect(layout.ancestors.some(a=>a.className.includes('v5-workspace'))).toBe(true);
 for(const ancestor of layout.ancestors)for(const item of [layout.receiver,layout.label,...layout.content]){
  expect(item.left,ancestor.tag+' '+ancestor.className+' left').toBeGreaterThanOrEqual(ancestor.bounds.left-1);
  expect(item.right,ancestor.tag+' '+ancestor.className+' right').toBeLessThanOrEqual(ancestor.bounds.right+1);
  expect(item.top,ancestor.tag+' '+ancestor.className+' top').toBeGreaterThanOrEqual(ancestor.bounds.top-1);
  expect(item.bottom,ancestor.tag+' '+ancestor.className+' bottom').toBeLessThanOrEqual(ancestor.bounds.bottom+1);
 }
 for(const item of layout.content)expect(item.bottom).toBeLessThanOrEqual(layout.label.top-1);
 return layout;
}


test('stille monitor connects only after a click and decodes only the exact programme publisher/video, without microphone or audio',async({page},info)=>{
 await page.setViewportSize({width:390,height:844});const h=await componentFixture(page,info);
 await expect(monitor(page)).toHaveAttribute('data-phase','idle');expect(await page.evaluate(()=>({requests:__monitorProof.requests.length,sdk:__monitorProof.sdkLoads,rooms:__monitorProof.rooms.length,microphone:__monitorProof.permissionRequests}))).toEqual({requests:0,sdk:0,rooms:0,microphone:0});
 await page.getByRole('button',{name:'Open stille programmamonitor',exact:true}).click();await expect(monitor(page)).toHaveAttribute('data-phase','waiting');
 await emit(page,{identity:'backstage-'+show,kind:'audio',name:'programme-video'});await emit(page,{identity:'programme-'+show,kind:'audio',name:'programme-audio'});await emit(page,{identity:'programme-'+other,kind:'video',name:'programme-video'});await emit(page,{identity:'programme-'+show,kind:'video',name:'private-camera'});
 expect(await page.evaluate(()=>__monitorProof.tracks.every(t=>t.attached===0))).toBe(true);
 await emit(page,{identity:'programme-'+show,kind:'video',name:'programme-video'});await expect(monitor(page)).toHaveAttribute('data-phase','waiting');
 await page.evaluate(()=>__monitorControl.startFrames());await expect(monitor(page)).toHaveAttribute('data-phase','live');
 const decoded=await page.locator('video').evaluate(video=>({muted:video.muted,volume:video.volume,width:video.videoWidth,height:video.videoHeight,audio:video.srcObject.getAudioTracks().length,frames:video.getVideoPlaybackQuality().totalVideoFrames}));
 expect(decoded).toMatchObject({muted:true,width:1280,height:720,audio:0});expect(decoded.frames).toBeGreaterThan(0);const liveBounds=await monitor(page).boundingBox();expect(liveBounds.width/liveBounds.height).toBeCloseTo(16/9,2);
 const proof=await page.evaluate(()=>__monitorProof);expect(proof.permissionRequests).toBe(0);expect(proof.audioContexts).toBe(0);expect(proof.rooms[0].connections[0].options).toEqual({autoSubscribe:false});expect(proof.subscriptions.filter(p=>p.value).every(p=>p.identity==='programme-'+show&&p.kind==='video'&&p.name==='programme-video')).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);await h.finish('decoded-synthetic-390');
 await page.evaluate(()=>{__monitorControl.stopFrames();__monitorControl.unmount();});await expect(page.locator('video')).toHaveCount(0);expect(await page.evaluate(()=>__monitorProof.rooms[0].disconnects)).toBeGreaterThanOrEqual(1);expect(await page.evaluate(()=>__monitorProof.requests[0].aborted)).toBe(true);expect(await page.evaluate(()=>__monitorProof.tracks.at(-1).detached)).toBe(1);
});

test('subscription rejects a track whose actual kind disagrees with a video publication',async({page},info)=>{
 const h=await componentFixture(page,info);await page.getByRole('button',{name:'Open stille programmamonitor',exact:true}).click();await expect(monitor(page)).toHaveAttribute('data-phase','waiting');
 await emit(page,{identity:'programme-'+show,kind:'video',trackKind:'audio',name:'programme-video'});
 expect(await page.evaluate(()=>__monitorProof.tracks[0].attached)).toBe(0);expect(await page.evaluate(()=>__monitorProof.subscriptions.at(-1).value)).toBe(false);await h.finish('mismatched-kind-rejected');
});

test('disconnect cannot become live again from late decoded frames and explicit retry disposes the old receiver',async({page},info)=>{
 const h=await componentFixture(page,info);await page.getByRole('button',{name:'Open stille programmamonitor',exact:true}).click();await expect(monitor(page)).toHaveAttribute('data-phase','waiting');await emit(page,{identity:'programme-'+show});await page.evaluate(()=>__monitorControl.startFrames());await expect(monitor(page)).toHaveAttribute('data-phase','live');
 await page.evaluate(()=>{__monitorControl.oldRoom=__monitorControl.room;__monitorControl.room.emit('Disconnected');});await expect(monitor(page)).toHaveAttribute('data-phase','disconnected');await page.waitForTimeout(250);await expect(monitor(page)).toHaveAttribute('data-phase','disconnected');
 await page.getByRole('button',{name:'Opnieuw verbinden',exact:true}).click();await expect(monitor(page)).toHaveAttribute('data-phase','waiting');await page.evaluate(()=>__monitorControl.oldRoom.emit('TrackPublished',{kind:'video',trackName:'programme-video',setSubscribed:value=>__monitorProof.subscriptions.push({stale:true,value})},{identity:'programme-'+__monitorGame}));expect(await page.evaluate(()=>__monitorProof.subscriptions.some(s=>s.stale&&s.value))).toBe(false);expect(await page.evaluate(()=>__monitorProof.rooms[0].disconnects)).toBeGreaterThanOrEqual(1);expect(await page.evaluate(()=>__monitorProof.tracks[0].detached)).toBeGreaterThanOrEqual(1);await h.finish('disconnect-late-frames-retry');
});

test('aborted credential requests cannot create a stale room after unmount',async({page},info)=>{
 const h=await componentFixture(page,info);await page.evaluate(()=>{__monitorControl.deferRequest=true;});await page.getByRole('button',{name:'Open stille programmamonitor',exact:true}).click();await expect(monitor(page)).toHaveAttribute('data-phase','connecting');await page.evaluate(()=>__monitorControl.unmount());await expect(page.locator('video')).toHaveCount(0);await page.evaluate(()=>__monitorControl.resolveRequest());await page.waitForTimeout(100);expect(await page.evaluate(()=>__monitorProof.rooms)).toEqual([]);expect(await page.evaluate(()=>__monitorProof.requests[0].aborted)).toBe(true);await h.finish('aborted-credentials');
});

function sourceFixture(info,{allow3D=true,compositor=true,operator=true}={}){
 const origin=new URL(info.project.use.baseURL).origin,clientId=crypto.randomUUID(),instanceId=crypto.randomUUID(),owner=crypto.randomUUID(),until=Date.now()+600000,game=makeGame({title:'Synthetische V5-bronwisselproef',brandId:'vlampie',date:'2027-01-03T18:00:00Z'},owner,origin);game.id=show;game.status='running';activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'));game.state.paused=true;game.state.control={id:clientId,until};
 const profile={available:true,profile:'duindorp-v22',scope:'private-rehearsal',brandId:'vlampie',gameId:show,gameRevision:0,control:{id:operator?clientId:other,until},capabilities:{sourceTake3D:allow3D},broadcastRehearsal:{version:1,testOnly:true},studio:{enabled:true,producer:{id:clientId,instanceId,generation:1,until},engine:{connected:true,capabilities:{cameras:[{id:'wide',label:'V22 Studio totaal'},{id:'machine',label:'V22 Bingomolen'}],functions:['camera.prepare','camera.take']}},compositor:{connected:compositor},programme:{source:'2d',camera:'wide',outputStatus:'unknown'},nativeCamera:'wide',preview:{camera:'wide'},commands:[],log:[]}};
 const writes=[];
 return {game,clientId,instanceId,profile,writes,route:async(route,url,proof)=>{const request=route.request();if(url.pathname==='/api/vlampie-v5')return route.fulfill({json:profile});if(url.pathname==='/api/vlampie-v5/remote')return route.fulfill({json:{gameId:show,commands:[],connected:false,revision:0,stateVersion:0}});if(url.pathname==='/api/vlampie-v5/presenter')return route.fulfill({json:{gameId:show,revision:0,mode:'manual',drafts:[]}});if(url.pathname==='/api/studio-3d'&&request.method()==='POST'){const body=request.postDataJSON();writes.push(body);if(body.action==='command'&&body.type==='camera.prepare'){profile.studio.preview.camera=body.payload.camera;profile.studio.commands.push({id:body.requestId,type:body.type,status:'accepted'});}if(body.action==='source-take')profile.studio.programme.transition={id:body.requestId,source:body.source,status:'waiting-engine',nativeStatus:'pending'};profile.gameRevision++;return route.fulfill({json:{ok:true}});}proof.unexpected.push(url.pathname);return route.fulfill({status:403});}};
}

test('workspace prepares independently and requires deliberate 3D then 2D source requests, keeping the proven source until confirmation',async({page},info)=>{
 await page.setViewportSize({width:390,height:844});const fixture=sourceFixture(info),h=await componentFixture(page,info,{name:'source-workspace',fixture});
 const source=page.locator('.v5-source-actions');await expect(source).toContainText('Op programma: Vlampie · 2D');await expect(page.getByRole('button',{name:'Naar 2D-uitzending',exact:true})).toBeDisabled();
 await page.getByRole('combobox',{name:'Voorbereide bron'}).selectOption('3d');expect(fixture.writes).toEqual([]);await expect(source).toContainText('Op programma: Vlampie · 2D');
 await page.locator('.v5-camera-bank').getByRole('button',{name:'V22 Bingomolen',exact:false}).click();await expect.poll(()=>fixture.writes.length).toBe(1);expect(fixture.writes[0]).toMatchObject({action:'command',type:'camera.prepare',payload:{camera:'machine'}});await expect(source).toContainText('Op programma: Vlampie · 2D');
 await expect(page.getByRole('button',{name:'Neem V22 in uitzending',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Neem V22 in uitzending',exact:true}).evaluate(node=>{node.click();node.click();});await expect.poll(()=>fixture.writes.filter(w=>w.action==='source-take').length).toBe(1);expect(fixture.writes.at(-1)).toMatchObject({action:'source-take',source:'3d',transition:'cut',durationMs:0,clientId:fixture.clientId,instanceId:fixture.instanceId,generation:1});await expect(source).toContainText('Op programma: Vlampie · 2D');await expect(page.getByRole('button',{name:'Neem V22 in uitzending',exact:true})).toBeDisabled();
 fixture.profile.studio.programme={source:'3d',camera:'machine',outputStatus:'verified',transition:{status:'confirmed',nativeStatus:'applied'}};fixture.profile.gameRevision++;await expect(source).toContainText('Op programma: V22 · 3D');await expect(page.getByRole('button',{name:'Naar 2D-uitzending',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Naar 2D-uitzending',exact:true}).click();await expect.poll(()=>fixture.writes.filter(w=>w.action==='source-take').length).toBe(2);expect(fixture.writes.at(-1)).toMatchObject({action:'source-take',source:'2d',transition:'cut',durationMs:0});expect(fixture.writes.at(-1)).not.toHaveProperty('camera');await expect(source).toContainText('Op programma: V22 · 3D');
 expect(await page.evaluate(()=>__sourceActions)).toEqual([]);expect(await page.evaluate(()=>document.querySelector('.v5-programme-receiver').dataset.phase)).toBe('idle');h.proof.actualBrowserVideoDecode=false;h.proof.syntheticServerResponses=true;h.proof.actualWorkspace=true;h.proof.requests=fixture.writes;h.proof.layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,offenders:[...document.querySelectorAll('body *')].map(element=>({tag:element.tagName,className:typeof element.className==='string'?element.className:'',text:element.textContent?.slice(0,100),right:element.getBoundingClientRect().right,width:element.getBoundingClientRect().width,scrollWidth:element.scrollWidth})).filter(element=>element.right>innerWidth+1&&element.width>0)}));await h.finish('deliberate-source-takes-390');expect(h.proof.layout.overflow).toBeLessThanOrEqual(1);
});

for(const mode of ['compositor-missing','observer','source-disabled'])test('workspace source guards: '+mode,async({page},info)=>{
 const fixture=sourceFixture(info,{compositor:mode!=='compositor-missing',operator:mode!=='observer',allow3D:mode!=='source-disabled'}),h=await componentFixture(page,info,{name:'source-workspace',fixture});
 if(mode==='source-disabled')await expect(page.locator('.v5-source-actions')).toHaveCount(0);else await expect(page.getByRole('button',{name:'Neem V22 in uitzending',exact:true})).toBeDisabled();
 expect(fixture.writes).toEqual([]);h.proof.actualBrowserVideoDecode=false;h.proof.syntheticServerResponses=true;h.proof.actualWorkspace=true;await h.finish(mode);
});

for(const width of [320,390])test('actual workspace keeps prepared and programme source labels visible within inset monitor headers at '+width+'px',async({page},info)=>{
 await page.setViewportSize({width,height:844});const fixture=sourceFixture(info),h=await componentFixture(page,info,{name:'source-workspace',fixture});
 await page.locator('.v5-workspace[data-vlampie-v5-show]').evaluate(node=>{node.style.marginInline='26px';node.style.padding='0';node.style.maxWidth='none';});
 const sourceLabels=async()=>{
  const headers=page.locator('.v5-monitors>.v5-monitor>header');await expect(headers).toHaveCount(2);
  const labels=[];
  for(const header of await headers.all()){
   await expect(header.locator('span')).toBeVisible();await expect(header.locator('small')).toBeVisible();
   const layout=await header.evaluate(node=>{const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};},ancestors=[];for(let parent=node.parentElement;parent;parent=parent.parentElement)ancestors.push({className:parent.className,bounds:box(parent)});return {header:box(node),title:box(node.querySelector('span')),metadata:box(node.querySelector('small')),text:node.querySelector('small').textContent,ancestors};});
   expect(layout.metadata.width).toBeGreaterThan(0);expect(layout.metadata.height).toBeGreaterThan(0);
   for(const item of [layout.title,layout.metadata]){
    expect(item.left).toBeGreaterThanOrEqual(layout.header.left);expect(item.right).toBeLessThanOrEqual(layout.header.right);expect(item.top).toBeGreaterThanOrEqual(layout.header.top);expect(item.bottom).toBeLessThanOrEqual(layout.header.bottom);
    for(const ancestor of layout.ancestors){expect(item.left,ancestor.className+' left').toBeGreaterThanOrEqual(ancestor.bounds.left-1);expect(item.right,ancestor.className+' right').toBeLessThanOrEqual(ancestor.bounds.right+1);}
   }
   const a=layout.title,b=layout.metadata;expect(a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1).toBe(true);labels.push(layout);
  }
  return labels;
 };
 h.proof.appInsetsPx=26;h.proof.initialSourceLabels=await sourceLabels();expect(h.proof.initialSourceLabels.map(x=>x.text)).toEqual(['2D voorbereid','Vlampie · 2D']);
 await page.getByRole('combobox',{name:'Voorbereide bron'}).selectOption('3d');
 h.proof.preparedSourceLabels=await sourceLabels();expect(h.proof.preparedSourceLabels.map(x=>x.text)).toEqual(['V22 voorbereiding','Vlampie · 2D']);
 h.proof.receiverContainment=await containedReceiver(page);expect(fixture.writes).toEqual([]);expect(await monitor(page).getAttribute('data-phase')).toBe('idle');
 h.proof.actualBrowserVideoDecode=false;h.proof.syntheticServerResponses=true;h.proof.actualWorkspace=true;await h.finish('source-labels-app-insets26-'+width);
});

test('workspace pause follows the official game while the presentation remains paused after a result',async({page},info)=>{
 const fixture=sourceFixture(info);fixture.game.state.paused=false;fixture.game.state.goalWon=true;
 const h=await componentFixture(page,info,{name:'source-workspace',fixture});
 await expect(page.getByRole('button',{name:'Pauzeer trekking',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Pauzeer trekking',exact:true}).click();
 await expect(page.getByRole('button',{name:'Hervat trekking',exact:true})).toBeEnabled();
 expect(await page.evaluate(()=>__sourceActions)).toEqual([{action:'official-pause',paused:true}]);
 await page.getByRole('button',{name:'Hervat trekking',exact:true}).click();
 await expect(page.getByRole('button',{name:'Pauzeer trekking',exact:true})).toBeEnabled();
 expect(await page.evaluate(()=>__sourceActions)).toEqual([{action:'official-pause',paused:true},{action:'official-pause',paused:false}]);
 expect(await page.evaluate(()=>__sourceEngine.game.state.goalWon)).toBe(true);
 expect(await page.evaluate(()=>__sourceEngine.director.paused)).toBe(true);
 h.proof.actualBrowserVideoDecode=false;h.proof.syntheticServerResponses=true;h.proof.actualWorkspace=true;await h.finish('official-pause-over-presentation');
});

test('workspace keeps the server pause state when the existing pause action is rejected',async({page},info)=>{
 const fixture=sourceFixture(info);fixture.game.state.paused=false;fixture.rejectPause=true;
 const h=await componentFixture(page,info,{name:'source-workspace',fixture});
 await page.getByRole('button',{name:'Pauzeer trekking',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('De server heeft deze pauze- of hervatactie niet bevestigd.');
 await expect(page.getByRole('button',{name:'Pauzeer trekking',exact:true})).toBeEnabled();
 expect(await page.evaluate(()=>__sourceEngine.game.state.paused)).toBe(false);
 expect(await page.evaluate(()=>__sourceActions)).toEqual([{action:'official-pause',paused:true}]);
 h.proof.actualBrowserVideoDecode=false;h.proof.syntheticServerResponses=true;h.proof.actualWorkspace=true;await h.finish('official-pause-rejected');
});

for(const width of [320,390,1920])test('idle and error monitor content remains readable without overlapping controls or labels at '+width+'px',async({page},info)=>{
 await page.setViewportSize({width,height:width===1920?1080:844});const h=await componentFixture(page,info,{fixture:{monitorPair:true}});
 const readable=async()=>{
  const layout=await monitor(page).evaluate(node=>{const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};},status=node.querySelector('.v5-programme-receiver-status'),content=[...status.querySelectorAll('strong,button,small')].map(box),label=box(node.querySelector('.v5-programme-receiver-label')),bounds=box(node);return {viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,bounds,content,label};});
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewport+1);expect(layout.content.length).toBeGreaterThanOrEqual(2);layout.containment=await containedReceiver(page);
  for(const item of layout.content){expect(item.width).toBeGreaterThan(0);expect(item.left).toBeGreaterThanOrEqual(layout.bounds.left);expect(item.right).toBeLessThanOrEqual(layout.bounds.right);expect(item.top).toBeGreaterThanOrEqual(layout.bounds.top);expect(item.bottom).toBeLessThanOrEqual(layout.label.top-1);}
  for(let i=1;i<layout.content.length;i++)expect(layout.content[i].top).toBeGreaterThanOrEqual(layout.content[i-1].bottom);
  await expect(page.getByRole('button',{name:await monitor(page).getAttribute('data-phase')==='idle'?'Open stille programmamonitor':'Opnieuw verbinden',exact:true})).toBeInViewport();return layout;
 };
 h.proof.idleLayout=await readable();await page.screenshot({path:(await mkdir(evidence,{recursive:true}),evidence+'/readable-idle-'+width+'.png'),fullPage:true});
 await page.evaluate(()=>{__monitorControl.credentials={room:'SYNTHETIC-INVALID-ROOM'};});await page.getByRole('button',{name:'Open stille programmamonitor',exact:true}).click();await expect(monitor(page)).toHaveAttribute('data-phase','disconnected');await expect(monitor(page).locator('small')).toContainText('De server heeft geen passende programme-room verstrekt.');h.proof.errorLayout=await readable();expect(await page.evaluate(()=>__monitorProof.rooms.length)).toBe(0);h.proof.actualBrowserVideoDecode=false;h.proof.syntheticError=true;await h.finish('readable-error-'+width);
});


test('320px monitor with 26px app insets stays inside every ancestor in idle and error phases',async({page},info)=>{
 await page.setViewportSize({width:320,height:844});const h=await componentFixture(page,info,{fixture:{monitorPair:true}});
 // Reproduce the real app's inset card, rather than a full-viewport receiver.
 await page.locator('main.v5-workspace').evaluate(node=>{node.style.marginInline='26px';node.style.padding='0';node.style.maxWidth='none';});
 const card=page.locator('.v5-monitor.program');expect((await card.boundingBox()).width).toBeLessThan(270);
 h.proof.appInsetsPx=26;h.proof.idleContainment=await containedReceiver(page);
 await expect(page.getByRole('button',{name:'Open stille programmamonitor',exact:true})).toBeVisible();
 await page.evaluate(()=>{__monitorControl.credentials={room:'SYNTHETIC-INVALID-ROOM'};});await page.getByRole('button',{name:'Open stille programmamonitor',exact:true}).click();
 await expect(monitor(page)).toHaveAttribute('data-phase','disconnected');await expect(monitor(page).locator('small')).toContainText('De server heeft geen passende programme-room verstrekt.');
 h.proof.errorContainment=await containedReceiver(page);expect(await page.evaluate(()=>__monitorProof.rooms.length)).toBe(0);h.proof.actualBrowserVideoDecode=false;h.proof.syntheticError=true;
 await h.finish('contained-app-insets26-320');
});
