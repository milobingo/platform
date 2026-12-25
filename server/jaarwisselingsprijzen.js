import {isOudejaarsShow} from './vlampie-v5-minigames.js';
import {plannedPrizeId} from '../momenten/rundown.js';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const rounds=plan=>plan.blocks.filter(b=>b.type==='round');
const slots=plan=>rounds(plan).flatMap(r=>r.goals.map(g=>[r.id,g.id,g.prizeId]));
const surprise=p=>p?.title==='Verrassing'&&!p.description&&!p.image;
const fail=message=>{throw Object.assign(new Error(message),{status:409,code:'prize_conflict'});};

function gameStructure(plan){
 return [plan.patterns.map(p=>[p.id,p.title,p.variant,p.freeCenter,p.cells]),
  rounds(plan).map(r=>[r.id,r.title,r.newBoard,r.interval,r.goals.map(g=>[g.id,g.patternId])])];
}

export function prijswijzigingToegestaan(game,nextPlan=game?.plan){
 return game?.status==='draft'&&!game.cancelledAt&&!game.startedAt&&!game.results?.length&&
  !Object.keys(game.showMoments?.results||{}).length&&isOudejaarsShow(game)&&
  isOudejaarsShow({...game,plan:nextPlan})&&same(gameStructure(game.plan),gameStructure(nextPlan));
}

// The published version and its printed prize references remain untouched.
// Only an exact server-recorded presentation may differ from that publication.
function presentation(plan){
 return slots(plan).map(([round,goal,id])=>{
  const p=plan.prizes.find(item=>item.id===id);
  return [round,goal,id,p?.title,p?.description||''];
 });
}
export function publishedPrizeRounds(game){
 const current=game.oudejaarsPrijzen,publication=game.rulesPublication;
 return current&&publication?.id&&current.publicationId===publication.id&&isOudejaarsShow(game)&&
  same(current.slots,presentation(game.plan))?publication.contract.rounds:null;
}

// Only replace untouched seed labels. A custom name, description or photo
// survives the conversion, even if the original prize ID is still in use.
export function standaardVerrassingen(game){
 if(!prijswijzigingToegestaan(game))fail('Kies een bewerkbare oudejaarsshow.');
 const defaults=new Map([
  ['prijs-verrassing',['Verrassingspakket','Een feestelijk pakket voor de winnaar.']],
  ['prijs-hoofdprijs',['De hoofdprijs','Het mooiste cadeau voor een volle kaart.']],
  ...[1,2,3].map(n=>['v31-prijs-loting-'+n,['Prijs loting '+n,'']])
 ]);
 const plan=structuredClone(game.plan);
 for(const p of plan.prizes){
  if(!p.image&&!game.showMoments?.art?.[p.id]&&same(defaults.get(p.id),[p.title,p.description||''])){
   p.title='Verrassing';
   p.description='';
  }
 }
 return plan;
}

// Invoked inside the normal owner-only preparation transaction, before the
// plan is replaced. No client-supplied publication or drawing state is copied.
export function prepareOudejaarsPrijzen(game,plan,{lotingPrijsWijziging:split,verwijderPrijsfoto:remove,prijsfoto:photo}={}){
 const requested=split!==undefined||remove!==undefined||photo!==undefined;
 if(!isOudejaarsShow(game)&&!requested)return;
 const before=game.plan,m=game.showMoments;
 const oldSlots=slots(before),newSlots=slots(plan);
 if(!requested&&same(oldSlots,newSlots)&&same(before.prizes,plan.prizes))return;
 if(!prijswijzigingToegestaan(game,plan)){
  if(isOudejaarsShow(game)&&(game.startedAt||game.results?.length||Object.keys(m?.results||{}).length))
   fail('De prijzen van de gestarte show of eerdere uitslagen staan vast.');
  if(requested)fail('De prijs kan niet tegelijk met de spelindeling worden aangepast.');
  return;
 }
 const items=new Map(plan.prizes.map(p=>[p.id,p]));
 const previous=new Map(before.prizes.map(p=>[p.id,p]));
 if(photo!==undefined&&(!m?.art||!items.get(photo)?.image||remove!==undefined||m.pending||m.call))
  fail('Controleer de gekozen prijs en wacht tot de loting is afgerond.');
 const copies=[];
 if(split!==undefined){
  const cue=m?.cues?.find(c=>c.round===split?.round);
  if(!cue||!Number.isInteger(split.round)||split.round<1||split.round>3||m.call||m.pending||
    plannedPrizeId(game,cue)!==split.from||!previous.has(split.from)||
    !/^prijs-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(split.to)||previous.has(split.to)||!items.has(split.to)||
    newSlots.some(([,,id])=>id===split.to)||m.cues.some(c=>c.prizeId===split.to))
   fail('De lotingprijs is intussen gewijzigd. Open de loting opnieuw.');
  copies.push([split.from,split.to]);
  cue.prizeId=split.to;
 }
 for(const cue of m?.cues??[1,2,3].map(round=>({round}))){
  const id=plannedPrizeId(game,cue);
  if(id&&!items.get(id)?.title)fail('Geef elke loting een eigen prijs of kies Verrassing.');
 }
 for(const [index,[,,id]] of newSlots.entries()){
  if(!previous.has(id))copies.push([oldSlots[index][2],id]);
 }
 if(remove!==undefined&&(!items.has(remove)||items.get(remove).image))fail('Controleer welke prijsfoto je wilt verwijderen.');
 if(m?.art){
  for(const [from,to] of copies){
   if(m.art[from]&&!surprise(items.get(to)))m.art[to]=m.art[from];
  }
  for(const id of Object.keys(m.art)){
   const next=items.get(id);
   if((!next&&previous.has(id))||id===remove||surprise(next)&&!surprise(previous.get(id)))delete m.art[id];
  }
 }
 if(m?.display?.type==='prize'){
  const next=items.get(m.display.id);
  if(!next||m.display.id===remove||!same(previous.get(m.display.id),next))m.display=null;
 }
 const actual=presentation(plan);
 if(game.rulesPublication?.id&&!same(presentation(before),actual)){
  game.oudejaarsPrijzen={publicationId:game.rulesPublication.id,slots:actual};
 }
}
