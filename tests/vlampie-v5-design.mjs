import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createStorageEnvironment} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame} from '../server/bingo-model.js';
import {handleShowDesign} from '../server/show-design.js';
import {ShowDesignStore} from '../server/show-design-store.js';
import {runDesignJobs} from '../server/show-design-jobs.js';
import {generateDesignProposal} from '../server/show-design-provider.js';
import {normalizeVlampieV5DesignBriefing,designSlots,designCatalog,localVlampieV5DesignProposal} from '../server/show-design-model.js';
import {assertVlampieV5ExternalRequest} from '../server/vlampie-v5.js';

const origin='https://milo-staging.dgwebservices.nl',briefing='Maak een warme Vlampie-show met gezellige publieksmomenten en een feestelijk slot.';
async function fixture(t){
 const directory=await mkdtemp(join(tmpdir(),'vlampie-v5-design-')),storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'db.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 const owner=crypto.randomUUID(),games=new BingoStore(storage.DB),game=makeGame({brandId:'vlampie',title:'V5 lokale ontwerpbron',date:'2026-12-15T17:00:00Z',roundCount:2},owner,origin);game.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:game.id,ownerId:owner};game.settings.minigames=['plingo','wheel','race','stack','case','pusher','midnight'];await games.create(game);
 const env={...storage,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_SETTINGS_KEY:'a'.repeat(64),VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:game.id,profile:'duindorp-v22'})};await env.DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(owner,'regie').run();
 let providerCalls=0;const fetcher=async()=>{providerCalls++;throw Error('The local rehearsal must never contact an AI provider.');};
 const req=(body,query='')=>new Request(origin+'/api/show-design'+query,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-Show-Design':'1'},...(body?{body:JSON.stringify(body)}:{})});
 const invoke=async(body,status=200,{query='',overrides={}}={})=>{const response=await handleShowDesign(req(body,query),{...env,...overrides},fetcher),data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;};
 const create=()=>invoke({action:'create-local',sourceGameId:game.id,sourceRevision:0,briefing,requestId:crypto.randomUUID(),options:{}},201);
 return {env,games,game,owner,req,invoke,create,fetcher,providerCalls:()=>providerCalls};
}

test('Vlampie design uses the existing draft as protected source, only its own presenter and local text slots; no Milo format is imposed',async t=>{
 const h=await fixture(t),options=normalizeVlampieV5DesignBriefing(briefing,{},h.game).options,catalog=designCatalog(options),proposal=localVlampieV5DesignProposal(options);
 assert.deepEqual(catalog.characters.map(character=>character.id),['vlampie']);assert.deepEqual(catalog.magic,[]);assert.deepEqual(catalog.showCues,[]);assert.equal(catalog.format.rounds,2);assert.equal(catalog.format.randomCalls,0);assert(designSlots(options).every(slot=>['welcome','story','finale'].includes(slot.role)));
 assert.deepEqual(proposal.plan.patterns,h.game.plan.patterns);assert.deepEqual(proposal.plan.prizes,h.game.plan.prizes);assert.deepEqual(proposal.plan.blocks.filter(block=>block.type==='round'),h.game.plan.blocks.filter(block=>block.type==='round'));assert.equal(proposal.plan.studioId,h.game.plan.studioId);assert.equal(proposal.plan.leadId,h.game.plan.leadId);assert.equal(proposal.localOnly,true);assert.equal(proposal.plan.blocks.filter(block=>block.type==='random-call').length,0);
 await assert.rejects(generateDesignProposal({options,catalog,briefing,fetcher:h.fetcher}),error=>error.code==='vlampie_v5_external_disabled');assert.equal(h.providerCalls(),0);
});

test('create-local makes one durable ready candidate in the existing encrypted design store, and GET never starts paid jobs',async t=>{
 const h=await fixture(t),requestId=crypto.randomUUID(),body={action:'create-local',sourceGameId:h.game.id,sourceRevision:0,briefing,requestId,options:{}},first=await h.invoke(body,201),retry=await h.invoke(body,201);assert.equal(first.batch.id,retry.batch.id);assert.equal(first.batch.candidates.length,1);assert.equal(first.batch.candidates[0].status,'ready');assert.equal(first.batch.candidates[0].revision,1);assert.equal(first.batch.candidates[0].proposal.localOnly,true);assert.equal(first.localOnly,true);assert.equal(first.batch.options.sourcePlan,undefined);assert.equal(first.batch.options.sourceMarker,undefined);
 const list=await h.invoke(undefined,200,{query:'?sourceGameId='+h.game.id});assert.equal(list.localOnly,true);assert.equal(list.configured,false);assert.equal(list.batches.length,1);assert.equal(list.catalog.characters[0].id,'vlampie');await h.invoke(undefined,200,{query:'?batchId='+first.batch.id});
 await new ShowDesignStore(h.env,h.owner).edit(data=>{data.batches[0].candidates[0].status='waiting';return null;});await runDesignJobs(h.env,h.owner,{fetcher:h.fetcher});assert.equal(h.providerCalls(),0);assert.equal((await new ShowDesignStore(h.env,h.owner).read()).data.usage.requests,0);
});

test('manual scene review, merge preview, revision conflict, selective merge and restore keep all source rules, goals, settings and timeline',async t=>{
 const h=await fixture(t),created=await h.create(),batch=created.batch,candidate=batch.candidates[0],scene=structuredClone(candidate.proposal.scenes[0]);scene.speakerTurns[0].text='Welkom lieve Vlampie-vrienden! Vandaag maken we er samen een gezellige feestshow van.';
 const edited=await h.invoke({action:'edit-scene',batchId:batch.id,candidateId:candidate.id,expectedRevision:1,sceneId:scene.id,scene}),current=edited.batch.candidates[0],block=h.game.plan.blocks.find(block=>'source-'+block.id===scene.slotId),mapping=[{sceneId:current.proposal.scenes[0].id,blockId:block.id}],body={batchId:batch.id,candidateId:candidate.id,expectedRevision:2,targetGameId:h.game.id,targetRevision:0,mappings:mapping};
 await h.invoke({action:'merge-preview',...body,expectedRevision:1},409);const preview=await h.invoke({action:'merge-preview',...body});assert.equal(preview.preview.changes.length,1);assert.equal(preview.preview.changes[0].after.text,scene.speakerTurns[0].text);
 const before=(await h.games.game(h.game.id)).data,requestId=crypto.randomUUID(),merged=await h.invoke({action:'merge',...body,requestId}),after=(await h.games.game(h.game.id)).data;assert.equal(merged.game.id,h.game.id);assert.equal(after.preparationRevision,1);assert.equal(after.plan.blocks.find(entry=>entry.id===block.id).text,scene.speakerTurns[0].text);
 for(const field of ['settings','books','results','state','vlampieV5'])assert.deepEqual(after[field],before[field]);for(const field of ['patterns','prizes'])assert.deepEqual(after.plan[field],before.plan[field]);assert.deepEqual(after.plan.blocks.filter(block=>block.type==='round'),before.plan.blocks.filter(block=>block.type==='round'));assert.deepEqual(after.plan.blocks.map(block=>[block.id,block.type,block.camera,block.hold,block.duration,block.studio3d]),before.plan.blocks.map(block=>[block.id,block.type,block.camera,block.hold,block.duration,block.studio3d]));
 await h.invoke({action:'merge-preview',...body},409);await h.invoke({action:'restore-merge',batchId:batch.id,mergeRequestId:requestId,targetGameId:h.game.id,targetRevision:1,confirmed:true,requestId:crypto.randomUUID()});const restored=(await h.games.game(h.game.id)).data;assert.deepEqual(restored.plan,before.plan);assert.equal(restored.preparationRevision,2);assert.equal(h.providerCalls(),0);assert.equal((await h.games.games()).length,1);
});

test('V5 cannot use paid create/rewrite/variants or import a second show; wrong source, owner and disabled gate fail closed',async t=>{
 const h=await fixture(t),created=await h.create(),batch=created.batch,candidate=batch.candidates[0];await h.invoke({action:'create',sourceGameId:h.game.id,sourceRevision:0,briefing,requestId:crypto.randomUUID(),options:{}},403);
 for(const action of ['variant','new-set','retry','rewrite-scene','import'])await h.invoke({action,batchId:batch.id,candidateId:candidate.id,expectedRevision:1,requestId:crypto.randomUUID()},403);
 await h.invoke(undefined,404,{query:'?batchId='+batch.id,overrides:{VLAMPIE_V5_REHEARSAL:undefined}});await h.invoke(undefined,404,{query:'?sourceGameId='+h.game.id,overrides:{AUTH_IDENTITY:{user:crypto.randomUUID(),admin:true}}});assert.equal(h.providerCalls(),0);
 await assert.rejects(assertVlampieV5ExternalRequest(h.req({action:'create',sourceGameId:h.game.id}),h.env),error=>error.code==='vlampie_v5_external_disabled');await assert.doesNotReject(assertVlampieV5ExternalRequest(h.req({action:'create-local',sourceGameId:h.game.id}),h.env));
});
test('local design and selective merge exclude silent media from speech slots and preserve its existing asset binding',async t=>{
 const h=await fixture(t),bytes=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]),assetId=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex'),media={id:'private-film',type:'story',title:'Filmpje bij de opening',text:'',hold:0,v5Media:{version:1,assetId,target:'program',advance:'manual'}};
 await h.env.SETTINGS.put(`vlampie-v5/media/${encodeURIComponent(h.owner)}/${h.game.id}/${assetId}`,bytes,{httpMetadata:{contentType:'image/png'},customMetadata:{sha256:assetId}});
 await h.games.mutate(h.game.id,{},game=>{game.testOnly=true;game.technicalFixture={tag:'vlampie-v5-rehearsal-v1',hidden:true,gameId:game.id,ownerId:h.owner,marker:crypto.randomUUID()};game.rehearsalAccounts=[];game.plan.leadId='vlampie';game.plan.blocks.splice(1,0,media,{id:'spoken-story',type:'story',title:'Een gesproken brug',text:'Welkom bij de gezellige proefshow.',hold:2});game.vlampieV5Media={version:1,assets:[{id:assetId,name:'Opening',kind:'image',mime:'image/png',size:bytes.length,createdAt:Date.now()}],queue:[]};});
 const source=(await h.games.game(h.game.id)).data,options=normalizeVlampieV5DesignBriefing(briefing,{},source).options,proposal=localVlampieV5DesignProposal(options);
 assert(!designSlots(options).some(slot=>slot.id==='source-'+media.id));assert.deepEqual(proposal.plan.blocks.find(block=>block.id===media.id),media);assert(!proposal.scenes.some(scene=>scene.slotId==='source-'+media.id));
 const {batch}=await h.create(),candidate=batch.candidates[0],scene=candidate.proposal.scenes.find(scene=>scene.slotId==='source-spoken-story'),body={batchId:batch.id,candidateId:candidate.id,expectedRevision:1,targetGameId:h.game.id,targetRevision:0};
 await h.invoke({action:'merge-preview',...body,mappings:[{sceneId:scene.id,blockId:media.id}]},409);
 await h.invoke({action:'merge',...body,mappings:[{sceneId:scene.id,blockId:'spoken-story'}],requestId:crypto.randomUUID()});
 const after=(await h.games.game(h.game.id)).data;assert.deepEqual(after.plan.blocks.find(block=>block.id===media.id),media);assert.deepEqual(after.vlampieV5Media.assets,source.vlampieV5Media.assets);assert.deepEqual(after.vlampieV5Media.queue,source.vlampieV5Media.queue);assert.equal(h.providerCalls(),0);
});
