import React,{useEffect,useRef} from 'react';
import {Camera,Pause,Play,Square} from 'lucide-react';
import {Button} from './components.jsx';

const labels={'grand-opening':'Grand opening','grand-intro':'Grand introductie','grand-finale':'Grand finale'};
const entries=value=>(Array.isArray(value)?value:[]).map(item=>typeof item==='string'?{id:item,label:labels[item]||item}:item).filter(item=>item&&typeof item.id==='string');
const phase={running:'Beweging loopt',paused:'Beweging gepauzeerd',finished:'Eindshot bereikt',cancelled:'Beweging gestopt'};

/** Prepare affects only preview; all clocks and mutations belong to the server. */
export default function VlampieV5CameraMoves({showId,studio,capabilities={},disabled,onPrepare,command}){
 const attempts=useRef(new Map()),moves=entries(capabilities.moves),functions=entries(capabilities.functions),has=type=>functions.some(item=>item.id===type),preview=studio?.preview?.move,active=studio?.cameraMove;
 useEffect(()=>{attempts.current.clear();},[showId]);
 useEffect(()=>{if(preview?.move&&attempts.current.get(preview.move)===preview.id)attempts.current.delete(preview.move);},[preview?.id]);
 const prepare=move=>{if(disabled||!has('camera.move.prepare'))return;let moveId=attempts.current.get(move);if(!moveId){moveId=crypto.randomUUID();attempts.current.set(move,moveId);}onPrepare(move,moveId);};
 const act=verb=>{if(active)command('camera.move.'+verb,{moveId:active.id});};
 return <section className="v5-panel v5-grand-moves" aria-label="Grand camerabewegingen"><header><h2><Camera size={17}/> Grand camerabewegingen</h2><span>Voorbereiden → TAKE → bewust hervatten</span></header>
  {moves.length?<div className="v5-inline">{moves.map(move=><Button key={move.id} disabled={disabled||!has('camera.move.prepare')} aria-pressed={preview?.move===move.id} onClick={()=>prepare(move.id)}>{preview?.move===move.id?'Voorbereid · ':''}{move.label||labels[move.id]||move.id}</Button>)}</div>:<p className="v5-empty">Deze native build meldt nog geen onafhankelijke Grand-bewegingen.</p>}
  <p>{preview?<>In preview: <strong>{labels[preview.move]||preview.move}</strong>. De centrale TAKE neemt deze beweging.</>:'Kies eerst een beweging. Voorbereiden verandert het programmabeeld niet.'}</p>
  {active&&<div role="status"><strong>{phase[active.status]||'Status controleren'} · {labels[active.move]||active.move}</strong><progress aria-label="Bevestigde voortgang camerabeweging" max={active.durationMs} value={active.positionMs}/><small>{(active.positionMs/1000).toFixed(1)} / {(active.durationMs/1000).toFixed(1)} s · officiële studioklok{active.pauseReason==='show-hold'?' · showblokkade actief':active.pauseReason==='studio-reconnected'?' · hersteld; hervat bewust':''}</small><div className="v5-inline"><Button icon={active.status==='paused'?Play:Pause} disabled={disabled||!['running','paused'].includes(active.status)||!has('camera.move.'+(active.status==='paused'?'resume':'pause'))} onClick={()=>act(active.status==='paused'?'resume':'pause')}>{active.status==='paused'?'Hervat beweging':'Pauzeer beweging'}</Button><Button icon={Square} disabled={disabled||!['running','paused'].includes(active.status)||!has('camera.move.cancel')} onClick={()=>act('cancel')}>Stop beweging</Button></div></div>}
  <p className="v5-capability-note">Een showpauze of verbroken verbinding houdt de beweging vast. Herladen start haar niet opnieuw. Native toepassing en ontvangen uitzendbeeld blijven aparte controles.</p>
 </section>;
}
