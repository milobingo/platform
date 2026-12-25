import test from 'node:test';
import assert from 'node:assert/strict';
import {drawBingoStage} from '../public/bingo-scenes.js';
import {VLAMPIE_V22_GAMES} from '../public/vlampie-v5-minigames.js';

function picture(game,count,age,extra={},winnerIndex=count-1){
 const entrants=Array.from({length:count},(_,i)=>({bookId:'fictief-'+i,name:'Speler '+i,ticket:'T'+(1000+i)}));
 const winner=entrants[winnerIndex]||{bookId:'onbekend'};
 const result={oudejaarsSpel:game.id,minigame:null,entrants,winner:{...winner},prize:{title:'Oefenprijs'}};
 const gameStage={type:'minigame',duration:14,result};
 const before=structuredClone(gameStage),trace=[],texts=[];
 const ctx=new Proxy({},{
  get(_target,method){
   return (...args)=>{
    for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value));
    if(method==='fillText')texts.push(args[0]);
    trace.push([method,...args]);
    if(method.startsWith('create'))return {addColorStop(){}};
   };
  }
 });
 assert.equal(drawBingoStage(ctx,{scene:'minigame',brandId:'vlampie',age,gameStage,...extra}),true);
 assert.deepEqual(gameStage,before);
 assert.equal(trace.filter(([k])=>k==='save').length,trace.filter(([k])=>k==='restore').length);
 return {texts,trace};
}

for(const game of VLAMPIE_V22_GAMES){
 test(game.name+' toont de bestaande uitslag pas in de laatste vier seconden',()=>{
  const n=game.maximumEntrants;
  for(const [age,digit] of [[0,3],[1,2],[2,1]]){
   const {texts}=picture(game,game.minimumEntrants,age);
   assert.ok(texts.includes('We beginnen over '+digit));
  }
  const earlier=picture(game,n,9.99);
  assert.ok(earlier.texts.includes(game.name));
  assert.ok(!earlier.texts.some(t=>t.startsWith('Gefeliciteerd')));
  for(let i=0;i<n;i++)assert.ok(earlier.texts.some(t=>t.endsWith('T'+(1000+i))));
  for(const [age,index] of [[10,n-1],[14,0]]){
   const {texts}=picture(game,n,age,{},index);
   assert.ok(texts.includes('Gefeliciteerd, Speler '+index+'!'));
   assert.ok(texts.includes('Boekje T'+(1000+index)+'   ·   Oefenprijs'));
  }
  const paused=picture(game,n,7,{paused:true});
  assert.ok(paused.texts.includes('SHOW GEPAUZEERD'));
  assert.deepEqual(paused,picture(game,n,7,{paused:true}));
  assert.notDeepEqual(picture(game,n,7.1),picture(game,n,7.2));
  assert.deepEqual(picture(game,n,7.1,{reducedMotion:true}),picture(game,n,7.2,{reducedMotion:true}));
  for(const invalid of [picture(game,n+1,14),picture(game,n,14,{},-1)]){
   assert.deepEqual(invalid.texts,['De regie controleert de uitslag']);
  }
 });
}
