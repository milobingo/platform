import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioEngine} from '../frontend/engine.js';
import {activateBlock,makeGame} from '../server/bingo-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {connect,observe} from '../momenten/live.js';
import {fresh} from '../momenten/model.js';
import {rundownAdvanceError} from '../momenten/rundown.js';

function setup(round=1){
 const game=makeGame({title:'Oefenshow',date:'2027-01-01T10:00:00Z',roundCount:4,brandId:'vlampie'},'host','https://local.invalid');
 game.plan=maakOudejaarsplan(game.plan);
 game.status='running';
 const blocks=game.plan.blocks;
 const target=name=>blocks.findIndex(b=>b.id==='v31-'+name+'-'+round);
 const runner={active:true,phase:'waiting',plan:game.plan,
  next(){this.called=true;},enter(){this.called=true;}};
 const engine=Object.assign(Object.create(StudioEngine.prototype),{game,runner,production:'vlampie',
  director:{},liveCalls:{},assertTimelineAvailable(){},emit(){},stopSpeech(){this.interrupted=true;}});
 const set=index=>{activateBlock(game,index);runner.index=index;runner.block=blocks[index];};
 set(blocks.indexOf(blocks.filter(b=>b.type==='round')[round-1]));
 return {engine,game,runner,set,target};
}

test('Volgende cue en een sprong via het draaiboek laten de live beller en een onvoltooide loting ongemoeid',async t=>{
 const {engine,game,runner,set,target}=setup();
 const moment=fresh();
 set(target('bel-winnaar'));
 engine.liveCalls.active=true;
 assert.throws(()=>engine.nextCue(),/belverbinding/);
 engine.liveCalls.active=false;
 await assert.rejects(engine.cue(target('loting')+1),/loting/i);
 set(target('bel-loting'));
 assert.throws(()=>engine.nextCue(),/actuele loting/);
 const publish=async()=>{
  const ready=new Promise(resolve=>{
   const off=observe(()=>{off();resolve();});
  });
  const close=connect(game.id,'oefenregie');
  t.after(close);
  await ready;
 };
 t.mock.method(globalThis,'fetch',async path=>{
  assert.equal(path,'/api/bingo/games/'+game.id+'/moments');
  return Response.json({moment,serverTime:Date.now()});
 });
 moment.call={round:1,status:'armed',liveCallId:'gesprek'};
 await publish();
 assert.throws(()=>engine.nextCue(),/rode knop/);
 moment.call.status='waiting';
 await publish();
 assert.throws(()=>engine.nextCue(),/terugkeer/);
 game.state.lastCallRelease={callId:'gesprek'};
 engine.nextCue();
 assert.equal(runner.called,true);
 runner.called=false;
 engine.interrupted=false;
 set(target('loting'));
 assert.throws(()=>engine.nextCue(),/Showmomenten/);
 await assert.rejects(engine.cue(target('loting')+1),/Showmomenten/);
 assert.equal(runner.called,false);
 assert.equal(engine.interrupted,false);
 moment.call=null;
 moment.cues[0].enabled=false;
 await publish();
 engine.nextCue();
 assert.equal(runner.called,true);
});

test('Vreemde uitslag, verkeerde ronde of ontbrekende bevestiging kan geen stop vrijgeven',()=>{
 const {game,set,target}=setup(2);
 set(target('loting'));
 const m={...fresh(),ready:true,showId:game.id};
 const r={round:2,after:game.plan.blocks.filter(b=>b.type==='round')[1].id,cueId:m.cues[1].id,confirmedAt:50};
 m.results[2]=r;
 const check=()=>rundownAdvanceError(game,m,target('loting')+1);
 assert.equal(check(),'');
 for(const [obj,key,value] of [[r,'confirmedAt',null],[r,'round',1],[r,'after','andere'],[r,'cueId','andere'],[m,'showId','ander'],[m,'ready',false],[m,'pending',1],[m,'display',{type:'draw'}]]){
  const old=obj[key];obj[key]=value;
  assert.ok(check(),key);
  obj[key]=old;
 }
});

test('Ontwikkelshow onderbreekt na geen van de vier rondes automatisch vóór het geplande winnaarsgesprek',async()=>{
 globalThis.__VLAMPIE_DEV__=true;
 try{
  const {pauseForDraw,rehearsal}=await import('../momenten/store.js?test-v31');
  assert.equal(rehearsal,true);
  for(const round of [1,2,3,4]){
   const {engine,runner,target}=setup(round);
   engine.demo=true;
   assert.equal(runner.index+1,target('bel-winnaar'));
   assert.equal(pauseForDraw(engine,runner.index+1),true);
   assert.equal(engine.waitingLottery,undefined);
  }
 }finally{delete globalThis.__VLAMPIE_DEV__;}
});
