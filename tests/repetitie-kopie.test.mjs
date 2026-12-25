import test from 'node:test';
import assert from 'node:assert/strict';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {makeGame,generateBooks,normalizeBingoPlan} from '../server/bingo-model.js';
import {orderingAvailable} from '../server/bingo-order-model.js';
import {publishGameRules,prijswijzigingToegestaan} from '../server/game-rules.js';
import {defaultPresentation,freezePresentation} from '../server/presentation-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {lotingPrijzen,prijsmomenten} from '../frontend/oudejaarsprijzen.js';
import {fresh} from '../momenten/model.js';
import {plannedPrizeId} from '../momenten/rundown.js';
import {maakRepetitie} from '../server/repetitie-kopie.js';
import {handleBingo} from '../server/bingo.js';

const uuid=()=>crypto.randomUUID();
const canary='NOOIT-OVERZETTEN';
const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
const origin='https://repetitie.example.invalid';
const photoKey=(owner,id)=>'show-prizes/'+encodeURIComponent(owner)+'/'+id;
function storage(){
 const files=new Map();
 return {
  files,get:async key=>files.get(key),
  put:async(key,bytes,{httpMetadata,onlyIf})=>{
   if(onlyIf?.etagDoesNotMatch==='*'&&files.has(key))return null;
   const data=Uint8Array.from(bytes);
   files.set(key,{httpMetadata,arrayBuffer:async()=>data.buffer});
   return {size:data.length};
  },
  delete:async key=>files.delete(key),
 };
}
function fixture(){
 const source=makeGame({title:'Oudejaarsbingo',brandId:'vlampie',date:'2026-12-31T10:00:00Z',
  settings:{youtubeId:'abcdefghijk',claimSeconds:75,retroBalls:4,mode:'auto'}},uuid(),'https://bron.example.invalid');
 const plan=lotingPrijzen(maakOudejaarsplan(source.plan,{claimSeconds:75}));
 const [r]=plan.blocks.filter(b=>b.type==='round');
 plan.prizeSpeeches=[{roundId:r.id,goalId:r.goals[0].id,text:'De allereerste prijs!'}];
 plan.manualCues=[{id:'extra',title:'Herstart',condition:'always',text:'Fijn dat jullie er weer zijn.'}];
 plan.blocks.find(b=>b.id==='v31-loting-2').text='Nog een tweede kans!';
 plan.prizes.push({id:'extra-loting',title:'Cadeautje',description:'Nieuwe prijs voor de loting',image:''});
 source.plan=normalizeBingoPlan(plan,source);
 source.showMoments=fresh();
 Object.assign(source.showMoments.cues[1],{theme:'geluksvuur',prizeId:'extra-loting'});
 source.showMoments.cues[2].prizeId='v31-prijs-loting-3';
 source.showMoments.screens.pauze={title:'Pauze',line:'Straks zijn we er weer.'};
 source.production={revision:12,lobby:{startAt:'2026-12-31T09:30:00Z'},calls:{
  enabled:true,connection:canary,requirements:{headphones:true,returnAudio:true,hostMic:true,externalConnection:true},instructions:'Zet je koptelefoon op.',
 },levels:{voice:63,music:11,effects:44},checks:{sound:true,picture:true,books:true,prizes:true}};
 source.presentationSelection={profileId:'grand-show',ruleIds:['regel-kaart','regel-bingo']};
 return {source,ownerId:uuid(),origin,title:'Repetitie 1',date:'2026-12-27T11:00'};
}

test('Drie aparte lege repetities behouden alle 25 blokken, 13 prijskeuzes, stemmen, belstops, schermen en presentatiekeuze',async t=>{
 const args=fixture(),{source,ownerId}=args;
 publishGameRules(source);
 for(const n of [100,50,25])generateBooks(source,n,uuid());
 source.books[0].accountId=canary;
 Object.assign(source,{
  status:'running',startedAt:1,participation:[canary],orders:[canary],ordering:{enabled:true},results:[canary],
  payments:{private:canary},presentationSnapshot:{private:canary},obsAccess:{token:canary},publicToken:canary,
  rulesHistory:[canary],mailEvents:[canary],operationReceipts:[canary],callHistory:[canary],audioCues:{private:canary},
 });
 Object.assign(source.state,{phase:'running',control:{id:canary},drawn:[1,5],drawHold:{id:canary},callId:canary});
 Object.assign(source.showMoments,{history:[canary],call:{nonce:canary},results:{1:{winner:canary}},pending:2,
  display:{type:'chat',ids:[canary]},approved:[canary],reviewed:{private:canary}});
 for(const item of [source.presentationSelection,source.plan,source.plan.blocks[0],source.settings,source.production.calls,
  source.showMoments.cues[1],source.showMoments.screens.pauze])item.private=canary;
 const before=structuredClone(source);
 const db=createSqliteDatabase(':memory:'),store=new BingoStore(db);
 t.after(()=>db.close());
 const drafts=[];
 for(const n of [1,2,3]){
  const game=await maakRepetitie({...args,title:'Repetitie '+n});
  assert.equal(game.testOnly,true);
  assert.deepEqual(game.repetitie,{version:1});
  assert.equal(game.ownerId,ownerId);
  assert.equal(game.origin,origin);
  assert.equal(game.status,'draft');
  assert.equal(game.state.phase,'lobby');
  assert.equal(game.state.blockIndex,-1);
  assert.equal(game.preparationRevision,0);
  assert.equal(game.date,'2026-12-27T10:00:00.000Z');
  assert.equal(game.production.lobby.startAt,'2026-12-27T09:30:00.000Z');
  assert.equal(game.production.calls.enabled,true);
  assert.equal(game.production.calls.connection,'');
  assert.equal(game.production.calls.instructions,source.production.calls.instructions);
  assert.deepEqual(game.production.levels,source.production.levels);
  assert.ok(Object.values(game.production.checks).every(v=>!v));
  assert.ok(Object.values(game.production.calls.requirements).every(v=>!v));
  assert.equal(game.settings.youtubeId,'');
  assert.equal(game.settings.claimSeconds,75);
  assert.equal(orderingAvailable(game),false);
  assert.ok(!game.rulesPublication&&!game.technicalFixture&&!game.presentationSnapshot);
  for(const k of ['books','batches','results','events','orders','participation','mailEvents','ops'])assert.deepEqual(game[k]??[],[]);
  for(const id of [canary,source.id,source.ownerId,source.books[0].code,source.books[0].token])assert.ok(!JSON.stringify(game).includes(id));
  assert.deepEqual(game.plan,normalizeBingoPlan({...source.plan,title:game.title},source));
  assert.equal(game.plan.blocks.length,25);
  assert.equal(game.plan.blocks.filter(b=>b.id.startsWith('v31-bel-')&&b.advance==='manual').length,7);
  const rows=prijsmomenten(game.plan,game.showMoments.cues);
  assert.equal(rows.length,13);
  assert.equal(rows[0].speech,'De allereerste prijs!');
  assert.equal(rows[7].speech,'Nog een tweede kans!');
  assert.deepEqual(game.showMoments.cues.map(c=>plannedPrizeId(game,c)),['v31-prijs-loting-1','extra-loting','v31-prijs-loting-3']);
  const expected=fresh();
  Object.assign(expected.cues[1],{theme:'geluksvuur',prizeId:'extra-loting'});
  expected.cues[2].prizeId='v31-prijs-loting-3';
  expected.screens.pauze={title:'Pauze',line:'Straks zijn we er weer.'};
  assert.deepEqual(game.showMoments,expected);
  assert.ok(prijswijzigingToegestaan(game));
  assert.deepEqual(freezePresentation(game,{document:defaultPresentation(),revision:0}).rules.map(r=>r.id),['regel-kaart','regel-bingo']);
  await store.create(game);
  drafts.push(game);
 }
 assert.equal(new Set(drafts.map(g=>g.id)).size,3);
 assert.equal((await store.games()).length,3);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM bingo_codes').first()).n,0);
 drafts[0].showMoments.cues[0].enabled=false;
 assert.ok(drafts[1].showMoments.cues[0].enabled);
 assert.deepEqual(source,before);
});

test('Kaartfoto en LED-foto krijgen nieuwe lokale adressen, gedeelde PNG wordt eenmaal opgeslagen en is leesbaar na afsluiten van de bron',async t=>{
 const args=fixture(),{source,ownerId}=args;
 const sourceSettings=storage(),targetSettings=storage(),one=uuid(),two=uuid();
 for(const id of [one,two])await sourceSettings.put(photoKey(source.ownerId,id),png,{httpMetadata:{contentType:'image/png',secret:canary}});
 const first=source.plan.prizes[0],second=source.plan.prizes.at(-1);
 first.image=second.image='/api/planner/images/'+one;
 source.showMoments.art[first.id]='/api/bingo/games/'+source.id+'/moments/images/'+one;
 source.showMoments.art[second.id]='/api/bingo/games/'+source.id+'/moments/images/'+two;
 const game=await maakRepetitie({...args,sourceSettings,targetSettings});
 assert.equal(sourceSettings.files.size,2);
 sourceSettings.files.clear();
 assert.equal(targetSettings.files.size,2);
 assert.ok(!JSON.stringify(game).includes(one)&&!JSON.stringify(game).includes(two));
 const newId=game.plan.prizes[0].image.split('/').at(-1);
 assert.equal(game.plan.prizes.at(-1).image,'/api/planner/images/'+newId);
 assert.equal(game.showMoments.art[first.id],'/api/bingo/games/'+game.id+'/moments/images/'+newId);
 assert.notEqual(game.showMoments.art[first.id],game.showMoments.art[second.id]);
 for(const [path,file] of targetSettings.files){
  assert.ok(path.startsWith('show-prizes/'+ownerId+'/'));
  assert.deepEqual(file.httpMetadata,{contentType:'image/png',cacheControl:'private, no-store'});
 }
 const DB=createSqliteDatabase(':memory:');
 t.after(()=>DB.close());
 await new BingoStore(DB).create(game);
 for(const path of Object.values(game.showMoments.art)){
  const res=await handleBingo(new Request(origin+path),{DB,SETTINGS:targetSettings,AUTH_IDENTITY:{user:ownerId,admin:true}});
  assert.equal(res.status,200);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()),png);
 }
});

test('Verkeerde koppelingen, beeld van een andere show of gedeelde opslag leveren geen gebrekkige repetitie op',async()=>{
 const args=fixture(),{source}=args;
 const settings=storage();
 source.showMoments.art[source.plan.prizes[0].id]='/api/bingo/games/'+uuid()+'/moments/images/'+uuid();
 await assert.rejects(maakRepetitie(args),/hoort niet bij deze show/);
 source.showMoments.art={};
 source.plan.prizes[0].image='/api/planner/images/'+uuid();
 await assert.rejects(maakRepetitie({...args,sourceSettings:settings,targetSettings:settings}),/afzonderlijke opslag/);
 source.showMoments.cues[0].prizeId='ontbreekt';
 await assert.rejects(maakRepetitie(args),/prijs voor loting 1/);
 source.showMoments.cues[0].prizeId='';
 source.showMoments.cues[1].round=3;
 await assert.rejects(maakRepetitie(args),/volgorde/);
 source.brandId='onbekend';
 await assert.rejects(maakRepetitie(args),/Vlampie-show/);
 assert.equal(settings.files.size,0);
});

test('Een ontbrekende of ongeldige tweede foto ruimt uitsluitend de nieuw geschreven repetitiefoto op',async()=>{
 const args=fixture(),{source}=args;
 const sourceSettings=storage(),targetSettings=storage();
 const one=uuid(),two=uuid(),old=photoKey(args.ownerId,uuid());
 const metadata={httpMetadata:{contentType:'image/png'}};
 await targetSettings.put(old,png,metadata);
 source.plan.prizes[0].image='/api/planner/images/'+one;
 source.plan.prizes[1].image='/api/planner/images/'+two;
 await sourceSettings.put(photoKey(source.ownerId,one),png,metadata);
 await assert.rejects(maakRepetitie({...args,sourceSettings,targetSettings}),/prijsfoto/);
 assert.deepEqual([...targetSettings.files.keys()],[old]);
 await sourceSettings.put(photoKey(source.ownerId,two),png.slice(0,20),metadata);
 await assert.rejects(maakRepetitie({...args,sourceSettings,targetSettings}),/PNG/);
 assert.deepEqual([...targetSettings.files.keys()],[old]);
 assert.equal(sourceSettings.files.size,2);
});
