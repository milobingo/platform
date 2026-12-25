import React,{useState} from 'react';
import {Mic,Check,Ticket,Trophy,ArrowRight,Trash2,Plus} from 'lucide-react';
import {Button,Field,Panel} from './components.jsx';
import {useMoment} from '../momenten/Beeld.jsx';
import {Png} from '../momenten/ShowDesk.jsx';
import {uploadPrizePng} from '../momenten/live.js';
import {send as sendMoment} from '../momenten/store.js';
import {prijsmomenten,standaardPrijszin,neutraleAankondiging,legePrijs,verrassing} from './oudejaarsprijzen.js';
import {roundEditAccess} from './round-editor-model.js';
import {prijswijzigingToegestaan} from '../server/game-rules.js';
import './oudejaarsregie.css';

function PrijsFormulier({row,rows,moment,s,engine,saving,setSaving,onSaved,onEdit,error,setError}){
 const [slot]=useState(()=>structuredClone(row));
 const [title,setTitle]=useState(slot.prize.title===verrassing?'':slot.prize.title);
 const [description,setDescription]=useState(slot.prize.description);
 const [speech,setSpeech]=useState(slot.speech);
 const [art,setArt]=useState();
 const [confirm,setConfirm]=useState(false);
 const [keepSpeech,setKeepSpeech]=useState(false);
 const access=roundEditAccess(s.game,{demo:s.demo,busy:s.working,runnerActive:s.runner.active});
 const pending=!s.demo&&(!moment.ready||moment.showId!==s.game.id);
 const locked=access.locked||saving||pending||!!s.game.cancelledAt||!s.demo&&(!prijswijzigingToegestaan(s.game)||Object.keys(moment.results).length>0);
 const photo=moment.art[slot.prize.id]||slot.prize.image;
 const empty=legePrijs(slot.prize,photo);
 const shared=rows.some(x=>x.key!==row.key&&x.prize?.id===row.prize.id);
 const changed=title.trim()!==(slot.prize.title===verrassing?'':slot.prize.title)||description!==slot.prize.description||speech!==slot.speech||art!==undefined;
 async function save(remove=false){
  if(locked)return;
  setSaving(true);onEdit();
  let stored=false;
  try{
   const before=engine.game;
   if(before.id!==s.game.id)throw Error('Open de geselecteerde show opnieuw.');
   const image=!s.demo&&!remove&&art?await uploadPrizePng(art):art;
   if(engine.game.id!==before.id)throw Error('De gekozen show is gewijzigd.');
   const {id,options}=await engine.saveOudejaarsPrijs(slot,{title,description,speech,art:image,remove,keepSpeech},moment.cues);
   stored=true;
   // The server already handles the raffle binding and removal atomically.
   // In the isolated preview the moment store is separate from the plan.
   if(s.demo&&options.lotingPrijsWijziging)await sendMoment(before.id,{type:'configure',round:slot.nr,data:{prizeId:id}});
   if(s.demo&&options.verwijderPrijsfoto)await sendMoment(before.id,{type:'art',id,value:''});
   if(s.demo&&!remove&&art)await sendMoment(before.id,{type:'art',id,value:art});
   if(engine.game.id===before.id)onSaved(remove,options);
  }catch(e){
   setError(stored?'De prijs is opgeslagen. Controleer de loting of foto en probeer de laatste wijziging opnieuw. '+e.message:e.message);
  }finally{setSaving(false);}
 }
 return <form className="oj-fields" onSubmit={e=>{e.preventDefault();if(!confirm)void save();}} onChange={onEdit}>
   <small>RONDE {row.nr} · {row.loting?'LOTING':'BINGOPRIJS'}</small>
   <h3>{row.label}</h3>
   <Field label="Prijsnaam"><input maxLength={90} disabled={locked||confirm} placeholder={verrassing} value={title} onChange={e=>setTitle(e.target.value)}/></Field>
   <Field label="Beschrijving op het scherm"><textarea maxLength={180} rows={2} disabled={locked||confirm} value={description} onChange={e=>setDescription(e.target.value)}/></Field>
   <Field label="Wat zegt Vlampie over deze prijs?"><textarea maxLength={10000} required={row.loting} disabled={locked||confirm} rows={5} value={speech} placeholder={standaardPrijszin(title)} onChange={e=>setSpeech(e.target.value)}/></Field>
   <div className="oj-line"><span><Mic size={15}/>{row.loting?'Bij de loting':'Vóór deze prijsstap'}</span><small>{Array.from(speech).length.toLocaleString('nl-NL')} / 10.000</small></div>
   <fieldset className="oj-photo" disabled={locked||confirm}><legend>Prijsfoto</legend><Png value={art??photo} onChange={value=>{setArt(value);onEdit();}}/></fieldset>
   {pending?<p role="status">{moment.error||'De actuele lotingen en foto’s worden opgehaald…'}</p>:locked&&!saving?<p>{access.locked&&access.message||'Deze show staat vast. De prijzen blijven bewaard.'}</p>:shared&&<p>Wijzigingen aan deze prijs gelden alleen voor dit moment.</p>}
   {error&&<p role="alert">{error}</p>}
   {confirm?<div className="oj-remove" role="group" aria-label="Prijs verwijderen">
     <p>Deze prijs, omschrijving en foto verwijderen voor {row.label.toLowerCase()} in ronde {row.nr}? Het moment blijft staan als ‘Verrassing’.</p>
     {slot.speech&&<label className="oj-keep-speech"><input type="checkbox" checked={keepSpeech} disabled={saving} onChange={event=>setKeepSpeech(event.target.checked)}/>De opgeslagen spreektekst behouden</label>}
     {keepSpeech?<p>Vlampie leest de bestaande tekst voor. Controleer of daarin nog een oude prijsnaam staat.</p>
      :<p>Vlampie gebruikt de neutrale aankondiging “{neutraleAankondiging(slot)}”</p>}
     {changed&&<p>Niet-opgeslagen wijzigingen aan dit moment gaan verloren.</p>}
     <div className="oj-actions"><Button type="button" disabled={saving} onClick={()=>setConfirm(false)}>Annuleren</Button>
      <Button type="button" className="oj-delete" icon={Trash2} disabled={locked} onClick={()=>save(true)}>Ja, prijs verwijderen</Button></div>
   </div>:<div className="oj-actions">
    <Button type="submit" kind="primary" icon={empty?Plus:Check} disabled={locked}>{saving?'Opslaan…':empty&&title.trim()?'Prijs toevoegen':'Prijs en tekst opslaan'}</Button>
    {!empty&&<Button type="button" kind="text" className="oj-delete" icon={Trash2} disabled={locked} onClick={()=>{setKeepSpeech(false);setConfirm(true);}}>Prijs verwijderen</Button>}
    {!shared&&!changed&&<a href={'#/showmomenten/prijzen/'+row.prize.id}>In beeld <ArrowRight size={15}/></a>}
   </div>}
 </form>;
}

export default function OudejaarsPrijzen({s,engine}){
 const moment=useMoment(s.game.id);
 const rows=prijsmomenten(s.game.plan,moment.cues);
 const [key,setKey]=useState(()=>globalThis.location?.hash?.split('#/script/prizes/')[1]);
 const [saved,setSaved]=useState(null);
 const [error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const [revision,setRevision]=useState(0);
 const selected=rows.find(x=>x.key===key)||rows[0];
 // The plan response excludes showMoments. Wait for the next poll before
 // presenting a replaced raffle binding or a just-removed photo again.
 const confirming=!!saved&&(saved.split&&selected?.prize?.id===saved.split.from||saved.cleared&&moment.art[saved.cleared]);
 function onSaved(removed,options){
  setSaved({message:(removed?'Teruggezet op ‘Verrassing’':'Opgeslagen')+' · Ronde '+selected.nr+' · '+selected.label,
   split:options.lotingPrijsWijziging,cleared:options.verwijderPrijsfoto});
  setRevision(value=>value+1);
 }
 return <Panel title="Prijzen per moment" subtitle="Kies een patroon of loting. Tot de start kun je de prijs veranderen, ook als er al boekjes gekoppeld zijn. Zonder prijsnaam zien gezinnen ‘Verrassing’.">
  <div className="oj-prizes">
   <nav aria-label="Prijsmomenten">{rows.map(row=>{
    const Icon=row.loting?Ticket:Trophy;
    return <button type="button" key={row.key} className={row.loting?'oj-draw':''} aria-pressed={selected===row} disabled={saving} onClick={()=>{setKey(row.key);setSaved(null);setError('');}}>
      <Icon size={17}/><span><b>R{row.nr} · {row.label}</b><small>{row.prize?.title||verrassing}</small></span>{row.speech&&<Mic size={14} aria-label="Spreektekst ingesteld"/>}
    </button>;
   })}</nav>
   <div>{saved&&<p className="oj-ok" role="status">{saved.message}</p>}
   {confirming?<p>De bijgewerkte lotingen en foto’s worden opgehaald…</p>:selected?.prize?<PrijsFormulier key={selected.key+'-'+selected.prize.id+'-'+revision}
    row={selected} rows={rows} moment={moment} s={s} engine={engine} error={error} setError={setError}
    saving={saving} setSaving={setSaving} onSaved={onSaved} onEdit={()=>{setSaved(null);setError('');}}/>:<a href="#/showmomenten/loting">Kies eerst de lotingprijs</a>}</div>
  </div>
 </Panel>;
}
