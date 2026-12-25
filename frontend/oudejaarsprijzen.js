import {normalizePlan} from '../server/plan-model.js';
import {prizeSpeech} from '../public/bingo-speech.js';

export const verrassing='Verrassing';
export const legePrijs=(prijs,foto)=>prijs?.title===verrassing&&!prijs.description&&!prijs.image&&!foto;

export function oudejaarsplan(plan){
 return plan?.leadId==='vlampie'&&plan.blocks.some(b=>b.id==='v31-intro');
}
export function lotingPrijzen(plan){
 for(let nr=1;nr<=3;nr++){
  const id='v31-prijs-loting-'+nr;
  if(!plan.prizes.some(p=>p.id===id))plan.prizes.push({id,title:verrassing,description:'',image:''});
 }
 return plan;
}

// Goal and pattern identities always stay with the printed card.
export function prijsmomenten(plan,cues=[]){
 const rows=[];
 for(const [index,b] of plan.blocks.filter(b=>b.type==='round').entries()){
  const nr=index+1;
  for(const [step,g] of b.goals.entries()){
   const prize=plan.prizes.find(p=>p.id===g.prizeId);
   const pattern=plan.patterns.find(p=>p.id===g.patternId);
   const speech=plan.prizeSpeeches?.find(x=>x.roundId===b.id&&x.goalId===g.id)?.text||'';
   rows.push({key:b.id+'/'+g.id,roundId:b.id,goalId:g.id,nr,step,prize,label:pattern?.id==='patroon-boven-onder'?'Bovenste én onderste rij':pattern?.title||'Patroon',speech});
  }
  const cue=plan.blocks.find(block=>block.id==='v31-loting-'+nr);
  if(nr<=3&&cue){
   const prizeId=cues.find(c=>c.round===nr)?.prizeId||'v31-prijs-loting-'+nr;
   rows.push({key:cue.id,nr,loting:true,label:'Loting '+nr,prize:plan.prizes.find(p=>p.id===prizeId),speech:cue.text});
  }
 }
 return rows;
}
export function standaardPrijszin(title){return prizeSpeech(title.trim()||verrassing);}

export function pasPrijsAan(plan,slot,fields,cues=[]){
 const rows=prijsmomenten(plan,cues),row=rows.find(x=>x.key===slot.key);
 if(!row?.prize||row.prize.id!==slot.prize?.id||slot.prize.title!==row.prize.title||slot.prize.description!==row.prize.description||slot.prize.image!==row.prize.image||row.speech!==slot.speech)
  throw Error('De prijs is intussen gewijzigd. Open dit moment opnieuw.');
 const reset=fields.remove===true;
 const title=reset?verrassing:fields.title.trim()||verrassing,description=reset?'':fields.description.trim();
 const speech=reset?row.speech:fields.speech.trim();
 if(title.length>90||description.length>180||Array.from(speech).length>10000)throw Error('Controleer de prijsnaam, omschrijving en spreektekst.');
 if(row.loting&&!speech)throw Error('Vul de aankondiging voor de loting in.');
 const options={};
 let p=row.prize;
 if(reset||fields.art!==undefined||title!==p.title||description!==p.description){
  if(rows.some(x=>x.key!==row.key&&x.prize?.id===p.id)){
   p={...p,id:'prijs-'+crypto.randomUUID()};
   plan.prizes.push(p);
   // The server binds a shared raffle prize to this round in the same save.
   if(row.loting)options.lotingPrijsWijziging={round:row.nr,from:row.prize.id,to:p.id};
   else plan.blocks.find(b=>b.id===row.roundId).goals.find(g=>g.id===row.goalId).prizeId=p.id;
  }
  Object.assign(p,{title,description});
  if(reset||fields.art===''){p.image='';options.verwijderPrijsfoto=p.id;}
 }
 if(row.loting)plan.blocks.find(b=>b.id===row.key).text=speech;
 else if(speech!==row.speech){
  const lines=(plan.prizeSpeeches||[]).filter(x=>x.roundId!==row.roundId||x.goalId!==row.goalId);
  if(speech)lines.push({roundId:row.roundId,goalId:row.goalId,text:speech});
  if(lines.length)plan.prizeSpeeches=lines;else delete plan.prizeSpeeches;
 }
 normalizePlan(plan);
 return {id:p.id,options};
}
