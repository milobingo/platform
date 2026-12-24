import {store} from './storage.js';
import {defaultGamePlan,normalizeBingoPlan} from '../server/bingo-model.js';
import {createBlock} from '../server/plan-model.js';
import {createDemoDesign,localSnapshot,regieApi} from './regie-api.js';

const key='mf-vlampie-designs-v1';
const directions=[
 ['De klok van twaalf','Avontuur','De klok op het podium staat stil. De spelers helpen Vlampie om de wijzers weer op weg te krijgen.',
  'Mijn klok blijft op vijf voor twaalf staan! Willen jullie me helpen om het nieuwe jaar te halen?',
  'Doen jullie de slinger van een klok na? Tik, tak. O, kijk eens, de kleine wijzer beweegt al!',
  'Hoor ik daar een belletje? Maak eens twee kleine belletjes met je handen. Tingeling! De grote wijzer doet ook weer mee.',
  'We zijn bijna bij twaalf. Tel maar met me mee. Drie, twee, één! Alle wijzers staan weer goed.',
  'Dankzij jullie loopt de klok weer. Ik wens iedereen een jaar vol mooie momenten!'],
 ['De huiskamerparade','Publieksshow','Met drie korte ritmes maken de gezinnen samen het muziekstuk waarmee Vlampie het jaar afsluit.',
  'Voor de laatste parade van het jaar zoek ik nog een orkest. Het enige instrument dat je nodig hebt zijn je handen. Doe je mee?',
  'Onze eerste maat klinkt als de klok op het plein. Twee keer klappen, even wachten en nog eens twee keer klappen!',
  'Er ontbreekt nog een trommel. Tik met je vingers zachtjes op tafel. Eerst langzaam en dan steeds sneller.',
  'Tijd voor de generale repetitie. Klap twee keer, trommel op tafel en roep samen met mij een vrolijk hoera!',
  'Wat een slotakkoord! Een groot applaus voor alle huiskamerorkesten. Op een muzikaal nieuwjaar!'],
 ['De wensenslinger','Jaaroverzicht','In elke pauze hangt Vlampie samen met de gezinnen een herinnering of nieuwjaarswens aan de slinger.',
  'Ik heb een hele lange slinger bij me. Er mist alleen nog wat kleur. Verzamelen we samen de mooiste momenten van het afgelopen jaar?',
  'Denk eens aan iets waar je heel hard om moest lachen. Dat wordt het eerste vlaggetje van onze slinger.',
  'Wie heeft jou dit jaar ergens mee geholpen? Geef diegene in gedachten een hele grote glimlach. We hebben er weer een vlaggetje bij!',
  'Maak het laatste vlaggetje af met een wens voor het nieuwe jaar. Je mag je wens ook helemaal voor jezelf houden.',
  'Wat een prachtige slinger hebben we gemaakt. Ik hoop dat er dit nieuwe jaar heel veel wensen van jullie uitkomen!']
];
const id=()=>crypto.randomUUID();
const clone=structuredClone;
const editable=new Set(['welcome','story','explanation','finale','call']);
const sceneFor=block=>({id:block.id,slotId:block.id,role:block.type,title:block.title,purpose:'',cameraId:block.camera,
 operatorNotes:block.operatorNotes||'',speakerTurns:[{speakerId:'vlampie',text:block.text}],fallbackTurns:[]});

function makeCandidate(index,options,version=0,source=null){
 const [title,storyForm,logline,hello,first,second,third,end]=directions[(index+version)%directions.length];
 const plan=source?clone(source):defaultGamePlan(4);
 Object.assign(plan,{leadId:'vlampie',cohostId:null,studioId:'showtime'});
 plan.blocks=plan.blocks.filter(b=>!['magic','guest','show','random-call'].includes(b.type));
 if(!source){
  plan.title=((options.title?.trim()||'Vlampie’s Oudejaarsbingo').slice(0,55-title.length)+' · '+title).slice(0,60);
  let round=0;
  plan.blocks=plan.blocks.flatMap(b=>{
   if(b.type==='round')b.callFullCardWinner=!!options.winnerCalls?.[round++];
   if(b.type!=='pause')return [b];
   b.title='Pauze na ronde '+round;
   return [b,{...createBlock('story',plan,'vlampie'),title:['Samen beginnen','Doe je mee?','Op naar de finale'][round-1],camera:'portrait',text:[first,second,third][round-1]}];
  });
 }
 let story=0;
 for(const block of plan.blocks){
  if(!editable.has(block.type)||block.v5Media)continue;
  block.speakerId='vlampie';
  if(block.type==='welcome')block.text='Hallo allemaal, Vlampie hier. Welkom bij '+plan.title+'! '+hello;
  if(block.type==='finale')block.text=end+' Bedankt voor het meespelen en een gelukkig nieuwjaar!';
  if(block.type==='story'&&story<3)block.text=[first,second,third][story++];
 }
 const scenes=plan.blocks.filter(b=>editable.has(b.type)&&!b.v5Media).map(sceneFor);
 const notes=[['Thema',options.theme],['Voor',options.audience],['Gewenste duur in minuten',options.targetMinutes],['Publieksinteractie',options.interaction],['Regiewens',options.required],['Vermijden',options.unwanted]].filter(([,v])=>v).map(([label,v])=>label+' · '+v);
 const fixedSeconds=plan.blocks.reduce((n,b)=>n+(b.seconds||0)+(b.hold||0)+Math.ceil((b.text||'').length/13),0);
 return {id:id(),status:'ready',revision:1,history:[],index,proposal:{plan,title:source?title:plan.title,logline,storyForm,tone:options.tone||'Warm en feestelijk',productionNotes:notes,duration:{fixedSeconds},scenes,warnings:[]}};
}

async function currentDraft(gameId,revision){
 const {game}=await regieApi('/api/bingo/games/'+gameId);
 if(!game||game.brandId!=='vlampie'||game.status!=='draft'||game.cancelledAt)throw Error('Kies een Vlampie-show in voorbereiding.');
 if(revision!=null&&(game.preparationRevision||0)!==revision)throw Error('Dit concept is intussen gewijzigd. Open de meest recente versie.');
 return game;
}
const textual=block=>({text:block.text,operatorNotes:block.operatorNotes||''});
async function merge(batch,c,b){
 const game=await currentDraft(b.targetGameId,b.targetRevision);
 const restore=b.action==='restore-merge';
 const previous=restore&&batch.merges?.find(m=>m.requestId===b.mergeRequestId&&m.gameId===game.id);
 if(restore&&(!previous||previous.restoredAsRevision||previous.revision!==b.targetRevision||!b.confirmed))throw Error('De vorige versie is niet meer beschikbaar.');
 const changes=restore?previous.changes:b.mappings.map(({sceneId,blockId})=>{
  const block=game.plan.blocks.find(row=>row.id===blockId);
  const scene=c.proposal.scenes.find(row=>row.id===sceneId);
  if(!scene||!block||block.type!==scene.role||!editable.has(block.type)||block.v5Media)throw Error('Kies een bijpassend showmoment.');
  return {blockId,title:block.title,before:textual(block),after:{text:scene.speakerTurns[0].text,operatorNotes:scene.operatorNotes||block.operatorNotes||''}};
 });
 if(!changes.length||new Set(changes.map(item=>item.blockId)).size!==changes.length)throw Error('Kies voor elke tekst een eigen showmoment.');
 if(b.action==='merge-preview')return {preview:{changes}};
 for(const change of changes){
  const block=game.plan.blocks.find(row=>row.id===change.blockId);
  if(!block||restore&&block.text!==change.after.text)throw Error('Deze scène is intussen aangepast.');
  Object.assign(block,restore?change.before:change.after);
 }
 normalizeBingoPlan(game.plan,game);
 game.preparationRevision=(game.preparationRevision||0)+1;
 if(restore)previous.restoredAsRevision=game.preparationRevision;
 else batch.merges.unshift({requestId:b.requestId||id(),gameId:game.id,previousRevision:game.preparationRevision-1,revision:game.preparationRevision,status:'applied',changes,at:Date.now()});
 localSnapshot(game);
 return {game,gameId:game.id,batch,merged:!restore,restored:restore};
}

export async function designApi(method,b={},url){
 const groups=JSON.parse(store.getItem(key)||'[]');
 const batchId=b.batchId||url?.searchParams.get('batchId');
 let batch=groups.find(g=>g.id===batchId);
 if(method==='GET'){
  if(!batchId){
   const source=url?.searchParams.get('sourceGameId');
   return {configured:true,batches:groups.filter(g=>source?g.sourceGameId===source:!g.local),catalog:{characters:[{id:'vlampie',name:'Vlampie'}],magic:[],showCues:[]}};
  }
  if(!batch)throw Error('Dit ontwerp is verwijderd. Kies Nieuw idee om opnieuw te beginnen.');
  return {batch};
 }
 if(['create','create-local','new-set'].includes(b.action)){
  const local=b.action==='create-local',sourceGameId=b.sourceGameId||batch?.sourceGameId;
  const source=local?await currentDraft(sourceGameId,b.sourceRevision):null;
  const options={...(b.options||batch?.options||{}),leadId:'vlampie',guestIds:[],magicCount:0,assetIds:[]};
  const briefing=[b.briefing||batch?.briefing,b.feedback].filter(Boolean).join(' · ');
  const start=(batch?.start!=null?batch.start+1:/muziek|orkest|dans|ritme/i.test(briefing)?1:/wens|herinner|terugblik/i.test(briefing)?2:0)%3;
  batch={id:id(),createdAt:Date.now(),local,start,sourceGameId,briefing,options,merges:[],candidates:(local?[0]:[0,1,2]).map(i=>makeCandidate(i,options,start,source?.plan))};
  groups.unshift(batch);
 }else if(!batch)throw Error('Dit ontwerp bestaat niet meer.');
 else if(b.action==='delete'){store.setItem(key,JSON.stringify(groups.filter(g=>g!==batch)));return {deleted:true}}
 else{
  const c=batch.candidates.find(c=>c.id===b.candidateId);
  if(!c&&b.action!=='restore-merge')throw Error('Kies een voorstel.');
  if(c&&b.expectedRevision!=null&&c.revision!==b.expectedRevision)throw Error('Dit voorstel is gewijzigd. Open de laatste versie.');
  if(['merge-preview','merge','restore-merge'].includes(b.action)){
   const result=await merge(batch,c,b);
   if(!result.preview)store.setItem(key,JSON.stringify(groups));
   return result;
  }
  const proposal=c.proposal;
  if(b.action==='import'){
   const plan=clone(proposal.plan);
   plan.blocks=plan.blocks.filter(block=>!block.v5Media);
   plan.blocks.forEach(block=>delete block.studio3d);
   const game=createDemoDesign(proposal.title,b.date,batch.options.theme,'vlampie',{plan});
   return {game,gameId:game.id,batch};
  }
  if(b.action==='rewrite-scene'){
   const scene=clone(proposal.scenes.find(s=>s.id===b.sceneId));
   scene.speakerTurns[0].text='Luister eens, allemaal! '+scene.speakerTurns[0].text+' Doen jullie mee?';
   scene.operatorNotes=b.feedback||'';
   c.sceneSuggestion={id:id(),slotId:scene.id,scene};
  }else if(b.action==='apply-scene'&&!b.accept)c.sceneSuggestion=null;
  else{
   const prev=c.history.find(h=>h.revision===b.historyRevision);
   c.history.unshift({revision:c.revision,at:Date.now(),proposal:clone(proposal)});
   if(b.action==='variant'){
    c.proposal=makeCandidate(c.index,batch.options,batch.start+c.revision).proposal;
    if(b.feedback)c.proposal.productionNotes.push(b.feedback);
   }else if(b.action==='restore'&&prev)c.proposal=clone(prev.proposal);
   else if(b.action==='edit-scene'||b.action==='apply-scene'){
    const scene=b.scene||c.sceneSuggestion?.scene,block=proposal.plan.blocks.find(row=>row.id===scene?.id);
    if(!block||!editable.has(block.type)||!scene.title.trim()||!scene.speakerTurns[0].text.trim())throw Error('Vul de titel en de spreektekst in.');
    Object.assign(block,{title:scene.title.trim(),operatorNotes:scene.operatorNotes||'',speakerId:'vlampie',text:scene.speakerTurns[0].text.trim()});
    proposal.scenes=proposal.scenes.map(x=>x.id===scene.id?sceneFor(block):x);
   }else throw Error('Deze ontwerpactie is niet beschikbaar.');
   c.sceneSuggestion=null;c.revision++;
  }
 }
 store.setItem(key,JSON.stringify(groups));return {batch};
}
