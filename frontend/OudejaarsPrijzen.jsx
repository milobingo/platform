import React,{useState} from 'react';
import {Mic,Check,Ticket,Trophy,ArrowRight} from 'lucide-react';
import {Button,Field,Panel} from './components.jsx';
import {useMoment} from '../momenten/Beeld.jsx';
import {prijsmomenten,standaardPrijszin,pasPrijsAan} from './oudejaarsprijzen.js';
import {roundEditAccess} from './round-editor-model.js';
import {rulesCurrent} from '../server/game-rules.js';
import './oudejaarsregie.css';

function PrijsFormulier({row,rows,cues,s,engine,choose,onSaved}){
 const [title,setTitle]=useState(row.prize.title);
 const [description,setDescription]=useState(row.prize.description);
 const [speech,setSpeech]=useState(row.speech);
 const [error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const access=roundEditAccess(s.game,{demo:s.demo,busy:s.working,runnerActive:s.runner.active});
 const locked=access.locked||saving;
 const changeRules=s.game.rulesPublication&&!row.loting&&(title.trim()!==row.prize.title||description.trim()!==row.prize.description);
 const shared=rows.filter(x=>x.prize?.id===row.prize.id).length>1;
 async function save(e){
  e.preventDefault();
  if(locked)return;
  setSaving(true);setError('');
  try{
   engine.editPlan(plan=>pasPrijsAan(plan,row,{title,description,speech},cues));
   if(engine.game.rulesPublication&&!rulesCurrent(engine.game)){
    choose('rules-update');
    return;
   }
   await engine.savePlan();
   onSaved();
  }catch(e){setError(e.message);}
  finally{setSaving(false);}
 }
 return <form className="oj-fields" onSubmit={save}>
   <small>RONDE {row.nr} · {row.loting?'LOTING':'BINGOPRIJS'}</small>
   <h3>{row.label}</h3>
   <Field label="Prijsnaam"><input maxLength={90} required disabled={locked||access.goalsLocked} value={title} onChange={e=>setTitle(e.target.value)}/></Field>
   <Field label="Beschrijving op het scherm"><textarea maxLength={180} rows={2} disabled={locked||access.goalsLocked} value={description} onChange={e=>setDescription(e.target.value)}/></Field>
   <Field label="Wat zegt Vlampie over deze prijs?"><textarea maxLength={10000} required={row.loting} disabled={locked} rows={5} value={speech} placeholder={standaardPrijszin(title)} onChange={e=>setSpeech(e.target.value)}/></Field>
   <div className="oj-line"><span><Mic size={15}/>{row.loting?'Bij de loting':'Vóór deze prijsstap'}</span><small>{Array.from(speech).length.toLocaleString('nl-NL')} / 10.000</small></div>
   {access.goalsLocked?<p>{access.message}</p>:shared&&<p>Wijzigingen aan deze prijs gelden alleen voor dit moment.</p>}
   {changeRules&&<p>De naam en omschrijving staan in de gepubliceerde spelregels. Bevestig een nieuwe versie voordat deelnemers zich aanmelden.</p>}
   {error&&<p role="alert">{error}</p>}
   <div className="oj-actions"><Button type="submit" kind="primary" icon={Check} disabled={locked}>{saving?'Opslaan…':changeRules?'Wijziging beoordelen':'Prijs en tekst opslaan'}</Button>
   <a href={'#/showmomenten/prijzen/'+row.prize.id}>Prijsfoto <ArrowRight size={15}/></a></div>
 </form>;
}

export default function OudejaarsPrijzen({s,engine,choose}){
 const moment=useMoment(s.game.id);
 const rows=prijsmomenten(s.game.plan,moment.cues);
 const [key,setKey]=useState(null);
 const [saved,setSaved]=useState(null);
 const selected=rows.find(x=>x.key===key)||rows[0];
 return <Panel title="Prijzen per moment" subtitle="Kies een prijsstap of loting. Geef elke prijs een eigen naam, schermtekst en aankondiging door Vlampie.">
  <div className="oj-prizes">
   <nav aria-label="Prijsmomenten">{rows.map(row=>{
    const Icon=row.loting?Ticket:Trophy;
    return <button type="button" key={row.key} className={row.loting?'oj-draw':''} aria-pressed={selected===row} onClick={()=>{setKey(row.key);setSaved(null);}}>
      <Icon size={17}/><span><b>R{row.nr} · {row.label}</b><small>{row.prize?.title||'Kies een prijs'}</small></span>{row.speech&&<Mic size={14} aria-label="Spreektekst ingesteld"/>}
    </button>;
   })}</nav>
   <div>{saved&&<p className="oj-ok" role="status">Opgeslagen voor {saved}.</p>}
   {selected?.prize?<PrijsFormulier key={selected.key+'-'+selected.prize.id} row={selected} rows={rows} cues={moment.cues} s={s} engine={engine} choose={choose} onSaved={()=>setSaved('ronde '+selected.nr+' · '+selected.label)}/>:<a href="#/showmomenten/loting">Kies eerst de lotingprijs</a>}</div>
  </div>
 </Panel>;
}
