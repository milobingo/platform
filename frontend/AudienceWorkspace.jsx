import {preview as rehearsalServices} from './studio-environment.js';
import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {MessageCircle,Phone,PhoneCall,PhoneOff,Mic,MicOff,Headphones,ShieldCheck,Sparkles,Send,Check,CheckCircle2,Clock,Users,Settings,ArrowRight,RefreshCw,Radio,X,VolumeX,ChevronRight} from 'lucide-react';
import LiveCallDesk,{useLiveCallState} from './LiveCallDesk.jsx';
import {Button,Badge,Panel,Field,Empty} from './components.jsx';
import {vlampieCallMoment} from './vlampie-call-plan.js';
import './audience.css';

const noSubscribe=()=>()=>{},emptySnapshot=Object.freeze({call:null,queue:[],busy:false,error:'',review:null,held:false,now:0});
const getEmpty=()=>emptySnapshot;
const callLabels={checking:'Geluidscheck',ready:'Klaar om te bellen',announcing:'De presentator kondigt aan',ringing:'De telefoon gaat over',live:'Live in gesprek',wrapping:'Samen afronden',closing:'Even gedag zeggen',unanswered:'Niet opgenomen',ended:'Gesprek afgerond',missed:'Niet opgenomen',declined:'Oproep geweigerd',failed:'Verbinding onderbroken'};
const entryLabels={requested:'Wil graag meedoen',invited:'Uitnodiging verstuurd',accepted:'Microfoon lokaal getest',checked:'Geluidscheck afgerond',released:'Klaar voor de controle'};
function useAudience(engine){const runtime=engine.calls;const state=useSyncExternalStore(runtime?.subscribe||noSubscribe,runtime?.getSnapshot||getEmpty);return [runtime,state];}
const characters=(s)=>s.characters.filter(c=>s.production==='vlampie'?c.id==='vlampie':c.id!=='vlampie');
function CallStep({done,children}){return <span className={done?'done':''}>{done?<CheckCircle2 size={15}/>:<span className="aw-step-dot"/>}{children}</span>;}

export function AudienceChat({s,engine,compact=false}){const root=useRef();useEffect(()=>engine.calls?.mountChat(root.current,compact),[engine,compact]);useEffect(()=>engine.calls?.syncChat(),[s.demo,s.game.id]);
 return <div className={'aw-chat '+(compact?'compact':'')}><div ref={root} data-compact={compact?'':undefined}/>{(rehearsalServices||s.demo)&&<div className="aw-demo-note"><MessageCircle size={17}/><span>{rehearsalServices?'De oefenchat werkt tussen de regie en de familie-app in deze browser. Antwoorden op kijkersvragen zijn voorbeelden.':'De echte showchat verschijnt na het opslaan van een show. Er worden geen oefenberichten als deelnemers verzonden.'}</span></div>}</div>;
}

export function QuestionReview({s,engine,run,compact=false}){const [runtime,state]=useAudience(engine),review=state.review,mode=s.game.presentationSnapshot?.profile?.mode||'guided',[characterId,setCharacterId]=useState(s.stage.speakerId||s.hostId||s.game.plan.leadId||'milo');useEffect(()=>{if(review?.characterId)setCharacterId(review.characterId);},[review?.source?.id]);
 return <section className={'aw-review '+(compact?'compact':'')}><header><span className="aw-section-icon"><Sparkles size={20}/></span><div><span className="aw-kicker">{mode==='auto'?'AUTOMATISCH, MET REGIE':'EERST LEZEN, DAN LIVE'}</span><h2>Kijkersvraag</h2></div>{review&&<button className="aw-icon" type="button" aria-label="Kijkersvraag verwijderen" onClick={()=>runtime.clearQuestion()}><X size={18}/></button>}</header>
 {!review?<div className="aw-review-empty"><MessageCircle size={30}/><h3>Een mooie vraag uit het publiek?</h3><p>Open de drie puntjes bij een chatbericht en kies <b>Klaarzetten als kijkersvraag</b>. Jij leest het antwoord eerst na.</p><span><ShieldCheck size={15}/>De uitzending wacht op jouw goedkeuring</span></div>:<>
 <blockquote><span>VRAAG VAN {review.source.name||'EEN KIJKER'}</span><p>{review.source.text}</p></blockquote>
 <Field label="Wie geeft antwoord?"><select value={characterId} onChange={e=>setCharacterId(e.target.value)} disabled={review.phase==='preparing'}>{characters(s).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
 {['selected','error','skipped'].includes(review.phase)&&<><Button kind="primary" icon={Sparkles} disabled={!rehearsalServices&&!s.apiStatus?.configured} onClick={()=>run(()=>runtime.prepareQuestion(characterId))}>{review.phase==='selected'?'Bereid een antwoord voor':'Opnieuw voorbereiden'}</Button>{rehearsalServices?<p className="aw-note">Je krijgt een voorbeeldantwoord. De voorleesstem komt uit je browser.</p>:!s.apiStatus?.configured&&<p className="aw-note">Voeg eerst de globale sleutel toe bij Instellingen.</p>}</>}
 {review.phase==='preparing'&&<div className="aw-preparing"><span/><p>De gekozen presentator bereidt een antwoord voor. De vraag en reactie worden gecontroleerd.</p></div>}
 {review.text&&<div className="aw-answer"><span>{rehearsalServices?'VOORBEELDREACTIE':'VOORGESTELDE REACTIE'}</span><p>{review.text}</p><small>{s.characters.find(c=>c.id===review.characterId)?.name}</small></div>}
 {review.phase==='review'&&review.automatic&&<p className="aw-note"><ShieldCheck size={14}/> Automatische reactiestand: de gecontroleerde reactie wacht op een rustig moment. Verwijder de vraag om dit te annuleren.</p>}{review.phase==='review'&&!review.automatic&&<><label className="aw-approve"><input type="checkbox" checked={review.approved} onChange={e=>runtime.approveQuestion(e.target.checked)}/><span>Ik heb de reactie nagelezen en keur hem goed voor uitzending.</span></label><div className="aw-row"><Button kind="gold" icon={Radio} disabled={!review.approved||state.held} onClick={()=>run(()=>runtime.airQuestion())}>Laat de presentator antwoorden</Button><Button kind="text" icon={RefreshCw} onClick={()=>run(()=>runtime.prepareQuestion(characterId))}>{rehearsalServices?'Andere voorbeeldreactie':'Andere reactie'}</Button></div></>}
 {review.phase==='aired'&&<div className="aw-aired"><CheckCircle2 size={20}/><div><b>De reactie is aangeboden aan de uitzending.</b><p>Verwijder de vraag om terug te keren naar het vorige beeld.</p></div><Button icon={X} kind="text" onClick={()=>runtime.clearQuestion()}>Terug naar show</Button></div>}
 {review.reason&&<p className={'aw-feedback '+(review.phase==='error'?'error':'')} role="status">{review.reason}</p>}
 </>}
 </section>;
}

export function CallPanel(props){return <LiveCallDesk {...props}/>;}

function useAudienceTab(game,review,calls){
 const cue=vlampieCallMoment(game);
 const openCalls=!!cue||!!(calls.call&&calls.call.phase!=='completed'&&calls.call.gameId===game.id)||globalThis.location?.hash==='#/audience/bellen';
 const [tab,setTab]=useState(openCalls?'calls':'chat');
 useEffect(()=>{if(review?.phase==='selected')setTab('questions');},[review?.source?.id]);
 useEffect(()=>{if(openCalls)setTab('calls');},[openCalls,cue?.id]);
 return [tab,setTab];
}

export function AudienceDock({s,engine,run}){const [,audience]=useAudience(engine),[,calls]=useLiveCallState(engine),state={...audience,queue:calls.queue||[],held:calls.call?.phase==='live'},[tab,setTab]=useAudienceTab(s.game,state.review,calls);return <div className="aw-root aw-dock"><div className="aw-dock-tabs" role="tablist" aria-label="Publieksregie">{[['chat','Chat',MessageCircle],['questions','Vragen',Sparkles],['calls','Bellen',Phone]].map(([id,label,Icon])=><button key={id} role="tab" aria-selected={tab===id} className={tab===id?'active':''} onClick={()=>setTab(id)}><Icon size={15}/>{label}{id==='calls'&&state.queue.length>0&&<b>{state.queue.length}</b>}{id==='questions'&&state.review&&<i/>}</button>)}</div>{tab==='chat'&&<AudienceChat s={s} engine={engine} compact/>}{tab==='questions'&&<QuestionReview s={s} engine={engine} run={run} compact/>}{tab==='calls'&&(s.production==='milo'?<div className="aw-review-empty"><PhoneCall size={25}/><h3>De belkaart staat vast naast Program en Preview.</h3><Button icon={ArrowRight} onClick={()=>document.querySelector('.mf-live-call-wall .mcc-card')?.scrollIntoView({behavior:'smooth',block:'start'})}>Open vaste belkaart</Button></div>:<CallPanel s={s} engine={engine} run={run} compact/>)}<a className="aw-dock-more" href="#/audience">Volledige publieksregie <ArrowRight size={14}/></a></div>;}

export default function AudienceWorkspace({s,engine,run}){const [,audience]=useAudience(engine),[,calls]=useLiveCallState(engine),state={...audience,queue:calls.queue||[],held:calls.call?.phase==='live'},[tab,setTab]=useAudienceTab(s.game,state.review,calls);return <div className="aw-root aw-workspace"><section className="aw-hero"><div><span className="aw-kicker">DICHT BIJ HET PUBLIEK</span><h1>Publiek & bellen</h1><p>Beheer de chat, zet kijkersvragen klaar en begeleid geselecteerde gezinnen naar de uitzending.</p></div><div className="aw-hero-stats"><span><Users size={18}/><b>{state.queue.length}</b> aangemeld voor bellen</span><span><Sparkles size={18}/><b>{state.review?1:0}</b> kijkersvraag klaar</span><span><Radio size={18}/><b>{state.held?'Live':'Stand-by'}</b> belverbinding</span></div></section>
 <nav className="aw-page-tabs" role="tablist" aria-label="Publiekswerkplek">{[['chat','Live chat',MessageCircle],['questions','Kijkersvragen',Sparkles],['calls','Belregie',PhoneCall]].map(([id,label,Icon])=><button key={id} role="tab" aria-selected={tab===id} className={tab===id?'active':''} onClick={()=>setTab(id)}><Icon size={18}/>{label}{id==='calls'&&state.queue.length>0&&<Badge tone="purple">{state.queue.length}</Badge>}</button>)}</nav>
 {tab==='chat'&&<div className="aw-audience-grid"><AudienceChat s={s} engine={engine}/><QuestionReview s={s} engine={engine} run={run}/></div>}
 {tab==='questions'&&<div className="aw-audience-grid"><QuestionReview s={s} engine={engine} run={run}/><details className="aw-how"><summary><ShieldCheck size={17}/><span>Kijkersvragen in drie stappen</span><ChevronRight size={16}/></summary><div className="aw-how-content">{[['01','Kies uit de chat','Zet een vraag klaar via de berichtacties. De bron blijft gekoppeld aan het originele bericht.'],['02','Kies een personage','De reactie volgt het eigen personageboek. Jij leest het voorstel eerst na.'],['03','Geef het woord','Na jouw goedkeuring krijgt de presentator het woord op een rustig showmoment.']].map(([n,title,text])=><div key={n}><span>{n}</span><p><b>{title}</b>{text}</p></div>)}</div></details></div>}
 {tab==='calls'&&<CallPanel s={s} engine={engine} run={run}/>}
 </div>;}
