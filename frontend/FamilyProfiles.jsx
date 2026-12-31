import {bookLinkingOpen} from '../server/book-eligibility.js';
import React,{useId,useRef,useState} from 'react';
import {ArrowRight,Check,Pencil,Plus,ShieldCheck,Sparkles,Ticket,Trash2,Users} from 'lucide-react';
import {vlampieArt} from './family-brand.js';
import './family-profiles.css';

const maxPlayers=30;
const draftOf=profile=>({name:profile?.name??'',age:String(profile?.age??''),profileId:profile?.id});
const playerOf=({name,age,profileId})=>({name:name.trim(),age:Number(age),...(profileId?{profileId}:{})});

function validation({name,age}){
 const errors={};
 if(!name.trim())errors.name='Vul een voornaam of roepnaam in.';
 else if(name.trim().length>40)errors.name='Gebruik maximaal 40 tekens.';
 else if(/[<>\x00-\x1f]/.test(name.trim()))errors.name='Vul een naam zonder speciale tekens zoals < of > in.';
 if(!/^\d{1,3}$/.test(age)||Number(age)>120)errors.age='Vul een heel getal van 0 tot en met 120 in.';
 return errors;
}

// A lost response can be retried without accidentally adding the same players twice.
function useConfirmedSubmit(onSave){
 const last=useRef();
 return body=>{
  const key=JSON.stringify(body);
  if(last.current?.key!==key)last.current={key,requestId:crypto.randomUUID()};
  onSave({...body,requestId:last.current.requestId});
 };
}

function checkPlayers(form,players){
 for(const [index,player] of players.entries()){
  const [field]=Object.keys(validation(player));
  if(!field)continue;
  form.elements.namedItem(field+index)?.focus();
  return false;
 }
 return true;
}

function PlayerFields({index=0,draft,change,validate,remove,locked}){
 const id=useId(),errors=validate?validation(draft):{};
 return <div className={'vg-fields'+(remove?' with-remove':'')+(index%5?' vg-repeat':'')} role="group" aria-label={'Speler '+(index+1)}>
  <label>
   <span className="vg-caption">Voornaam of roepnaam</span>
   <input type="text" name={'name'+index} value={draft.name} required
    autoComplete={index===0&&remove&&!draft.profileId?'section-speler1 given-name':'off'}
    autoCapitalize="words" enterKeyHint="next" placeholder="Naam" aria-invalid={!!errors.name}
    aria-describedby={errors.name?id+'-name':undefined} onChange={e=>change({...draft,name:e.target.value})}/>
  </label>
  <label>
   <span className="vg-caption">Leeftijd</span>
   <span className="vg-age">
    <input type="text" name={'age'+index} value={draft.age} required
     autoComplete="off" inputMode="numeric" placeholder="–" aria-invalid={!!errors.age}
     aria-describedby={errors.age?id+'-age':undefined} onChange={e=>change({...draft,age:e.target.value})}/>
    <span aria-hidden="true">jaar</span>
   </span>
  </label>
  {remove&&<button type="button" className="vg-icon vg-trash" disabled={!!locked}
   onClick={remove} title={locked||'Speler verwijderen'} aria-label={'Verwijder speler '+(index+1)}><Trash2 size={19}/></button>}
  {errors.name&&<span className="vg-invalid" role="alert" id={id+'-name'}>{errors.name}</span>}
  {errors.age&&<span className="vg-invalid" role="alert" id={id+'-age'}>{errors.age}</span>}
 </div>;
}

export function FamilyRegistration({profiles=[],demo,busy,error,onSave}){
 const [players,setPlayers]=useState(()=>profiles.length?profiles.map(draftOf):[draftOf()]);
 const [validate,setValidate]=useState(false);
 const form=useRef(null),submit=useConfirmedSubmit(onSave);
 function submitFamily(event){
  event.preventDefault();
  setValidate(true);
  if(!busy&&checkPlayers(event.currentTarget,players))submit({players:players.map(playerOf)});
 }
 function focusName(index){
  requestAnimationFrame(()=>form.current?.elements.namedItem('name'+index)?.focus());
 }
 function addPlayer(){
  setValidate(false);
  setPlayers([...players,draftOf()]);
  focusName(players.length);
 }
 function removePlayer(index){
  setPlayers(players.filter((_,i)=>i!==index));
  focusName(Math.min(index,players.length-2));
 }
 return <main className="vg-welcome">
  <section className="vg-ticket" aria-labelledby="vg-title">
   <header className="vg-head">
    <img className="vg-host" src={vlampieArt.mascot} alt="Vlampie"/>
    <div>
     <span className="vg-brand"><Sparkles size={16}/> {demo?'Oefenmodus':vlampieArt.title}</span>
     <h1 id="vg-title">Wie spelen er <em>allemaal mee?</em></h1>
     <p>Wat gezellig dat jullie meedoen! 🔥<br/>Vertel me wie er klaarzitten voor de bingo.</p>
    </div>
   </header>
   <form ref={form} onSubmit={submitFamily} noValidate>
    {demo&&<p className="vg-demo">Gebruik voor deze oefening alleen verzonnen namen en leeftijden.</p>}
    <fieldset disabled={busy}>
     <legend><Users size={20}/> Jullie spelers</legend>
     {players.map((draft,i)=><PlayerFields key={draft.profileId||i} index={i} draft={draft} validate={validate}
      change={changed=>setPlayers(players.map((p,j)=>j===i?changed:p))}
      locked={draft.profileId?'Je kunt een bestaande speler beheren via Mijn gezin.':players.length===1?'Er moet één speler overblijven.':''}
      remove={()=>removePlayer(i)}/>)}
     {players.length<maxPlayers?<button type="button" className="vg-add" onClick={addPlayer}><Plus size={19}/> Speler toevoegen</button>
       :<p role="status">Er kunnen maximaal {maxPlayers} spelers meedoen op één account.</p>}
    </fieldset>
    {error&&<div className="fam-notice error" role="alert">{error}</div>}
    <button className="vg-next" disabled={busy}>{busy?'Even opslaan…':'Verder naar de bingo'}<ArrowRight size={20}/></button>
    <p className="vg-hint">Later kun je spelers toevoegen, wijzigen of verwijderen via <strong>Mijn gezin</strong>.</p>
   </form>
  </section>
 </main>;
}

export function FamilyPlayers({profiles,game,manage,link}){
 return <>
  <div className="fam-page-heading">
   <div><span className="fam-eyebrow">Spelers</span><h1>Mijn gezin</h1>
    <p>Wie schuift er aan? Voeg spelers toe of pas hun naam en leeftijd aan. Jullie boekjes blijven zoals ze zijn.</p>
   </div>
   <button className="fam-button primary" disabled={profiles.length>=maxPlayers} onClick={()=>manage()}><Plus size={18}/> Speler toevoegen</button>
  </div>
  {profiles.length>=maxPlayers&&<p>Jullie gezin heeft het maximum van {maxPlayers} spelers bereikt.</p>}
  {profiles.length?<div className="fam-family-grid fam-people-list" role="list" aria-label="Spelers in jullie gezin">
   {profiles.map((p,i)=>{
    const books=game?.books?.filter(b=>b.profileId===p.id&&!b.revokedAt)||[];
    return <article className="fam-profile-card fam-profile-row fam-panel vg-player" role="listitem" key={p.id}>
     <span aria-hidden="true" className={'fam-avatar tone-'+i%4}>{Array.from(p.name||'•')[0]}</span>
     <div className="fam-profile-main"><h2>{p.name}</h2><p>{Number.isInteger(p.age)?p.age+' jaar':'Leeftijd nog invullen'}</p></div>
     <div className={'fam-profile-books '+(books.length?'has-books':'')}><Ticket size={17}/><span>{books.length?books.map(b=>'#'+b.ticket).join(' · '):'Nog geen boekje gekoppeld'}</span></div>
     <button className="fam-button secondary" disabled={!bookLinkingOpen(game)} onClick={()=>link(p.id)}>{books.length?'Nog een boekje koppelen':'Boekje koppelen'}<ArrowRight size={16}/></button>
     <div className="vg-actions">
      <button className="vg-icon" title="Speler bewerken" aria-label={'Bewerk '+p.name} onClick={()=>manage('update',p)}><Pencil size={18}/></button>
      <button className="vg-icon vg-trash" title="Speler verwijderen" aria-label={'Verwijder '+p.name} onClick={()=>manage('delete',p)}><Trash2 size={18}/></button>
     </div>
    </article>;
   })}
  </div>:<p>Voeg jullie eerste speler toe. Iedereen kan een eigen boekje koppelen.</p>}
 </>;
}

export function PlayerEditor({operation,profile,players,game,demo,onSave,onCancel,busy}){
 const [draft,setDraft]=useState(()=>draftOf(profile));
 const [validate,setValidate]=useState(false);
 const submit=useConfirmedSubmit(onSave);
 if(operation==='delete'){
  const blocked=players.length<2?'Laat minstens één speler in je gezin staan.':
   game?.books?.some(b=>b.profileId===profile.id&&!b.revokedAt)?'Bij deze speler hoort nog een boekje. Daarom blijft de speler in je gezin.':'';
  return <div className="vg-editor">
   <p><strong>{profile.name}</strong> · {Number.isInteger(profile.age)?profile.age+' jaar':'Leeftijd onbekend'}</p>
   <p>{blocked||'Deze speler verdwijnt uit Mijn gezin. De andere spelers en jullie boekjes blijven gewoon staan.'}</p>
   {!blocked&&<button className="fam-button vg-confirm" disabled={busy} onClick={()=>submit({operation,profileId:profile.id})}><Trash2 size={18}/> Ja, verwijder speler</button>}
   <button className="fam-button secondary" disabled={busy} onClick={onCancel}>{blocked?'Terug naar mijn gezin':'Annuleren'}</button>
  </div>;
 }
 const editing=operation==='update';
 return <form className="vg-editor" onSubmit={event=>{
  event.preventDefault();
  setValidate(true);
  if(!busy&&checkPlayers(event.currentTarget,[draft]))submit({...playerOf(draft),...(editing?{operation}:{})});
 }} noValidate>
  <p>{demo?'Gebruik alleen verzonnen gegevens.':editing?'Een nieuwe naam verandert niets aan al gekoppelde boekjes.':'Nog iemand die meespeelt? Vul de naam en leeftijd in.'}</p>
  <fieldset disabled={busy}><PlayerFields draft={draft} change={setDraft} validate={validate}/></fieldset>
  <p className="vg-privacy"><ShieldCheck size={18}/> Deze gegevens worden niet automatisch gedeeld.</p>
  <button className="fam-button primary" disabled={busy}>{busy?'Even opslaan…':editing?'Wijzigingen opslaan':'Speler toevoegen'}{editing?<Check size={17}/>:<Plus size={17}/>}</button>
  <button type="button" className="fam-text-button" disabled={busy} onClick={onCancel}>Annuleren</button>
 </form>;
}
