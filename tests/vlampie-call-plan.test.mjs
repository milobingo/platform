import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateBlock,beginBingo,claimBook,familyDefault,generateBooks,makeGame,settleWindow,
} from '../server/bingo-model.js';
import {callContext} from '../server/live-call-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {fresh,personId} from '../momenten/model.js';
import {vlampieCallMoment,vlampieCallPlan,vlampieCallContext} from '../frontend/vlampie-call-plan.js';

function setup(round,kind){
  const game=makeGame({title:'Oefenshow',date:'2027-01-01T10:00:00Z',roundCount:4,brandId:'vlampie'},'host','https://local.invalid');
  game.plan=maakOudejaarsplan(game.plan);
  generateBooks(game,4,'test-seven-calls');
  game.production={calls:{enabled:true}};
  game.status='running';
  const families=new Map();
  game.participation=game.books.map((book,i)=>{
    const accountId='family-'+i,profileId='profile-'+i,name=i===3?'Liv':'Sam';
    Object.assign(book,{name,accountId,profileId});
    families.set(accountId,{profiles:[{id:profileId}]});
    return {accountId,profileId,name,id:'person-'+i,child:true,callConsentAt:1,parentConsent:true,
      headphones:true,connectionChecked:true,micChecked:true,callStatus:'accepted'};
  });
  const target=game.plan.blocks.filter(b=>b.type==='round')[round-1];
  const index=game.plan.blocks.indexOf(target);
  activateBlock(game,index,target.goals.length-1,100000);
  const a=game.books[1],b=game.books[2];
  b.cards[round-1]=[...a.cards[round-1]];
  game.state.drawn=a.cards[round-1].filter(Boolean);
  for(const book of [a,b]){
    const family=familyDefault();family.profiles=[{id:book.profileId,name:book.name,age:9}];
    beginBingo(game,family,book.accountId,'claim-'+book.id,110000);
    assert.equal(claimBook(game,family,book.accountId,book.id,111000).status,'valid');
  }
  const result=settleWindow(game,game.state.window.endsAt);
  assert.equal(result.entrants.length,2);
  result.acknowledged=true;
  game.state.resultId=null;
  game.state.phase='running';
  const callIndex=game.plan.blocks.findIndex(b=>b.id==='v31-bel-'+kind+'-'+round);
  assert.equal(game.plan.blocks[callIndex].advance,'manual');
  activateBlock(game,callIndex,0,180000);
  const moments={...fresh(),ready:true,showId:game.id};
  const options={queue:structuredClone(game.participation),families,moments,hasControl:true};
  const chosen=game.participation.find(e=>e.profileId===result.winner.profileId);
  return {game,result,options,chosen,read:()=>vlampieCallPlan(game,options)};
}

for(const round of [1,2,3,4])test('Ronde '+round+' selecteert na gelijkspel uitsluitend de bevestigde vollekaartwinnaar',()=>{
  const {game,chosen,read}=setup(round,'winnaar');
  const snapshot=structuredClone(game);
  const plan=read();
  assert.deepEqual(plan.entries,[chosen]);
  const context=callContext(vlampieCallContext(plan,chosen.name),chosen,game);
  assert.match(context.reason,new RegExp(round===4?'finale':'ronde '+round));
  assert.equal(context.confirmedFacts.at(-1).resultId,plan.result.id);
  assert.equal(context.confirmedFacts.at(-1).prize,plan.result.prize.title);
  assert.equal(plan.lotingHref,null);
  assert.deepEqual(game,snapshot);
});

for(const round of [1,2,3])test('Loting '+round+' selecteert nieuwe beller en verwijst naar de bijbehorende trekking',()=>{
  const {game,options,read}=setup(round,'loting');
  const [a,b,c,d]=game.participation;
  options.moments.history.push({id:personId(a)});
  b.callId='eerder-gesprek';
  game.callHistory=[{...c,invitedAt:200}];
  const plan=read();
  assert.deepEqual(plan.entries,[d]);
  assert.equal(plan.lotingHref,'#/showmomenten/loting/'+round);
  const context=callContext(vlampieCallContext(plan,d.name),d,game);
  assert.match(context.note,/rode knop/);
  assert.deepEqual(context.confirmedFacts,[]);
  assert.equal(plan.result,null);
  options.moments.ready=false;
  assert.deepEqual(read().entries,[]);
  options.moments.ready=true;
  options.moments.call={round};
  assert.deepEqual(read().entries,[]);
  options.moments.call.status='waiting';
  assert.equal(read().pressed,true);
  options.moments.call=null;
  options.moments.results[round]={ticket:'test'};
  assert.deepEqual(read().entries,[]);
});

test('Geen vervangende beller bij ongeldige bevestiging, ontbrekende toestemming of ontbrekende regierechten',()=>{
  const {game,result,chosen,options,read}=setup(1,'winnaar');
  for(const [object,key,value] of [
    [result,'acknowledged',false],[result,'type','lottery'],[result,'roundIndex',1],
    [result,'entrants',[]],[result.winner,'bookId',game.books[0].id],
    [chosen,'parentConsent',false],[chosen,'micChecked',false],[chosen,'callConsentAt',null],
    [chosen,'blocked',true],[chosen,'callConsentEnabled',false],[chosen,'callStatus','done'],
    [options.families.get(chosen.accountId),'blocked',true],[options,'families',null],
    [game.production.calls,'enabled',false],[options,'hasControl',false],
    [game.state,'roundIndex',2],[game.state,'resultId','pending'],[game.state,'window',{status:'open'}],
    [game.books.find(b=>b.id===result.winner.bookId),'revokedAt',100],
  ]){
    const was=object[key];
    object[key]=value;
    assert.deepEqual(read().entries,[],key);
    object[key]=was;
  }
  assert.deepEqual(read().entries,[chosen]);
  game.results=[];
  assert.deepEqual(read().entries,[]);
});

test('Een afwijkende, vierde of niet-actieve loting bestuurt de belregie niet',()=>{
  const {game}=setup(3,'loting');
  const block=game.plan.blocks[game.state.blockIndex];
  block.id='v31-bel-loting-4';
  assert.equal(vlampieCallMoment(game),null);
  block.id='v31-bel-loting-3';
  block.type='story';
  assert.equal(vlampieCallMoment(game),null);
  block.type='call';
  game.status='finished';
  assert.equal(vlampieCallMoment(game),null);
});

test('De officiële prijs blijft zichtbaar tijdens een geblokkeerde trekking zonder tweede oproep',()=>{
  const {game,result,read}=setup(2,'winnaar');
  game.state.drawHold={callId:'lopende-oproep'};
  const plan=read();
  assert.equal(plan.result.id,result.id);
  assert.deepEqual(plan.entries,[]);
});

test('Een besloten repetitie vereist actuele aanwezigheid en de toegelaten familie op het gecontroleerde apparaat',()=>{
  const {game,chosen,options,read}=setup(2,'winnaar');
  game.technicalFixture={broadcastTag:'vlampie-v5-private-broadcast-v1'};
  options.v5Prepared=true;
  options.now=200000;
  Object.assign(chosen,{callConsentEnabled:true,technicalReadyAt:100000,technicalGameId:game.id,
    callPresenceAt:190000,technicalContext:'telefoon',callPresenceContext:'telefoon'});
  assert.deepEqual(read().entries,[]);
  game.rehearsalAccounts=[chosen.accountId];
  assert.deepEqual(read().entries,[chosen]);
  chosen.callPresenceContext='tablet';
  assert.deepEqual(read().entries,[]);
  chosen.callPresenceContext='telefoon';
  chosen.callPresenceAt=100000;
  assert.deepEqual(read().entries,[]);
});
