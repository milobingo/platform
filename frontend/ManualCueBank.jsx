import React,{useState,useEffect,useRef} from 'react';
import {Plus,Trash2,Volume2,BookOpen} from 'lucide-react';
import {Button,Field,Panel} from './components.jsx';
import {MANUAL_CUE_CONDITIONS,manualCueAvailability,manualCuePlaybackHeld} from '../server/manual-cues.js';
import './rundown-editor.css';

export default function ManualCueBank({s,operator,run,live=false}){
 const [selected,setSelected]=useState(''),bank=useRef(null);
 useEffect(()=>{if(!live)return;const select=event=>{if(event.detail?.gameId!==s.game.id)return;setSelected(event.detail.cueId);if(bank.current){bank.current.open=true;bank.current.scrollIntoView?.({behavior:'smooth',block:'start'});}};globalThis.addEventListener('milo:select-manual-cue',select);return()=>globalThis.removeEventListener('milo:select-manual-cue',select);},[live,s.game.id]);
 const vlampie=s.production==='vlampie';
 if(!vlampie&&s.production!=='milo')return null;
 const speakers=vlampie?s.characters.filter(character=>character.id==='vlampie'):s.characters;
 const defaultSpeaker=vlampie?'vlampie':s.game.plan.leadId||'milo';
 const cues=s.game.plan.manualCues||[],cue=cues.find(item=>item.id===selected)||cues[0],readonly=s.working||(!s.demo&&s.game.status!=='draft'),busy=s.voicePhase!=='idle';
 const edit=patch=>run(()=>operator.editPlan(plan=>{const item=plan.manualCues?.find(item=>item.id===cue.id);if(item)Object.assign(item,patch);}));
 const availability=cue?manualCueAvailability(cue,s.game):{allowed:false,reason:'Voeg eerst een spreekkaart toe.'};
 const playbackIssue=busy?'De presentator spreekt nog.':!s.demo&&s.game.status!=='running'?'Start eerst de show.':!manualCuePlaybackHeld(s.game)?'Pauzeer eerst de show om een spreekkaart af te spelen.':'';
 const content=<div className="mf-manual-bank">
  <p>Losse teksten voor regie, zonder extra bingorondes. Ze worden pas uitgesproken wanneer je op Afspelen drukt. Pauzeer eerst, of gebruik de bestaande bingo- of belblokkade. Na de tekst hervat je bewust.</p>
  {vlampie&&s.game.plan.presenterProfile&&<details className="mf-operator-notes"><summary>Personage voor deze show</summary><p>{s.game.plan.presenterProfile.fields.persona}</p><p>{s.game.plan.presenterProfile.fields.conversationStyle}</p><small>Alleen regie. De opgeslagen stem en technische instellingen blijven gelden.</small></details>}
  {!live&&<Button icon={Plus} disabled={readonly||cues.length>=80} onClick={()=>run(()=>operator.editPlan(plan=>{const item={id:'spreekkaart-'+crypto.randomUUID(),title:'Nieuwe spreekkaart',text:'',speakerId:defaultSpeaker,condition:'always',notes:''};(plan.manualCues??=[]).push(item);setSelected(item.id);}))}>Spreekkaart toevoegen</Button>}
  {cues.length>0?<><Field label="Voorbereide tekst"><select value={cue.id} onChange={e=>setSelected(e.target.value)}>{cues.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></Field>
   {live?<><p className="mf-manual-spoken">{cue.text}</p>{cue.notes&&<p className="mf-operator-notes"><strong>Alleen regie: </strong>{cue.notes}</p>}</>:<fieldset disabled={readonly}>
    <Field label="Naam van de spreekkaart"><input value={cue.title} maxLength={90} onChange={e=>edit({title:e.target.value})}/></Field>
    <Field label="Spreektekst" hint="Maximaal 10.000 tekens. Alleen deze tekst wordt uitgesproken."><textarea value={cue.text} maxLength={10000} rows={6} onChange={e=>edit({text:e.target.value})}/></Field>
    <div className="mf-two-fields"><Field label="Spreker"><select value={vlampie?'vlampie':cue.speakerId||defaultSpeaker} onChange={e=>edit({speakerId:e.target.value})}>{speakers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Wanneer beschikbaar"><select value={cue.condition} onChange={e=>edit({condition:e.target.value})}>{Object.entries(MANUAL_CUE_CONDITIONS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></Field></div>
    {cue.condition==='round-transition'&&<div className="mf-two-fields"><Field label="Ronde (vanaf 1)"><input type="number" min="1" max="10" value={(cue.roundIndex??0)+1} onChange={e=>edit({roundIndex:Math.max(0,Number(e.target.value)-1)})}/></Field><Field label="Nieuwe prijsstap (vanaf 1)"><input type="number" min="1" max="10" value={(cue.goalIndex??1)+1} onChange={e=>edit({goalIndex:Math.max(0,Number(e.target.value)-1)})}/></Field></div>}
    <Field label="Regienotitie — wordt niet voorgelezen"><textarea value={cue.notes||''} maxLength={3000} rows={3} onChange={e=>edit({notes:e.target.value})}/></Field>
    <Button icon={Trash2} onClick={()=>run(()=>operator.editPlan(plan=>{plan.manualCues=plan.manualCues.filter(item=>item.id!==cue.id);}))}>Spreekkaart verwijderen</Button>
   </fieldset>}
   {live&&<><Button icon={Volume2} disabled={s.working||!!playbackIssue||!availability.allowed||!cue.text.trim()} onClick={()=>run(()=>operator.playManualCue(cue.id))}>Afspelen</Button><p role="status">{playbackIssue||availability.reason||'Deze tekst past bij de actuele serverstand. De trekking blijft gepauzeerd.'}</p></>}
  </>:<p>Er zijn nog geen spreekkaarten. Voeg een eigen tekst toe of maak het première-draaiboek uit de bijlage.</p>}
 </div>;
 return live?<details ref={bank} className="mf-live-manual-cues"><summary><BookOpen size={18}/> Voorbereide spreekkaarten ({cues.length})</summary>{content}</details>:<Panel title="Spreekkaarten voor live regie" subtitle="Patroonwissels, meldingen en reserveteksten staan klaar buiten de tijdlijn.">{content}</Panel>;
}
