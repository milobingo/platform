import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,normalizeBingoPlan,playerGame} from '../server/bingo-model.js';
import {publishGameRules,rulesContract,projectedGameRules,rulesCurrent} from '../server/game-rules.js';
import {standaardVerrassingen,prepareOudejaarsPrijzen} from '../server/jaarwisselingsprijzen.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {defaultPresentation,freezePresentation,showPresentation} from '../server/presentation-model.js';

const order=rules=>rules.find(r=>r.id==='core-order').text;
const saved={revision:2,document:defaultPresentation()};
function fixture(){
 const g=makeGame({title:'Fictieve show',brandId:'vlampie',date:'2026-12-31T10:00:00Z'},crypto.randomUUID(),'https://example.invalid');
 publishGameRules(g);
 g.plan=normalizeBingoPlan(maakOudejaarsplan(g.plan),g);
 return g;
}
function update(game,plan){
 prepareOudejaarsPrijzen(game,plan);
 game.plan=plan;
}

test('De lobby toont de actuele prijzen met en zonder interne prijsgegevens, de drukversie blijft exact gelijk',()=>{
 const g=fixture(),publication=structuredClone(g.rulesPublication),consent=projectedGameRules(g);
 assert.match(order(publication.rules),/Verrassingspakket/);
 assert.match(order(publication.rules),/De hoofdprijs/);
 update(g,standaardVerrassingen(g));
 const host=structuredClone(g);
 delete host.oudejaarsPrijzen;
 for(const game of [g,host]){
  const before=structuredClone(game);
  const shown=showPresentation(game).rules;
  assert.equal(order(shown).match(/→ Verrassing\b/g)?.length,10);
  assert.doesNotMatch(order(shown),/Verrassingspakket|De hoofdprijs/);
  for(const entry of publication.rules)if(entry.id!=='core-order')assert.deepEqual(shown.find(r=>r.id===entry.id),entry);
  assert.deepEqual(game,before);
 }
 assert.equal(rulesCurrent(g),true);
 assert.deepEqual(g.rulesPublication,publication);
 assert.deepEqual(rulesContract(g),publication.contract);
 assert.deepEqual(projectedGameRules(g),consent);
});

test('De show bevriest alleen de actuele prijs van het betreffende patroon en behoudt de oorspronkelijke toestemming',()=>{
 const g=fixture(),publication=structuredClone(g.rulesPublication);
 const plan=standaardVerrassingen(g),goal=plan.blocks.find(b=>b.type==='round').goals[1];
 goal.prizeId='prijs-eigen';
 plan.prizes.push({id:goal.prizeId,title:'Spellenmand',description:'Nieuwe tekst',image:''});
 update(g,plan);
 const snapshot=freezePresentation(g,saved,45);
 const line=order(snapshot.rules);
 assert.equal(line.match(/→ Spellenmand/g)?.length,1);
 assert.equal(line.match(/→ Verrassing\b/g)?.length,9);
 assert.equal(line,order(showPresentation(g).rules));
 g.presentationSnapshot=snapshot;
 g.status='running';
 const player=playerGame(g,'fictief-gezin');
 assert.equal(order(player.showRules),line);
 assert.deepEqual(player.rulesPublication.contract,publication.contract);
 assert.deepEqual(g.rulesPublication,publication);
 plan.prizes.at(-1).title='Niet in een gestarte show';
 assert.equal(order(showPresentation(g).rules),line);
});

test('Andere shows en technische proefshows houden hun gepubliceerde prijsnamen',()=>{
 for(const kind of ['regular','fixture']){
  const g=fixture();
  if(kind==='fixture')g.technicalFixture={tag:'test'};
  else g.plan.blocks=g.plan.blocks.filter(b=>b.id!=='v31-intro');
  g.plan.prizes[0].title='Ongeldige wijziging';
  assert.equal(order(showPresentation(g).rules),order(g.rulesPublication.rules));
 }
});
