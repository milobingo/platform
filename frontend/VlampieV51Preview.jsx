import React,{useEffect,useRef,useState} from 'react';
import {Camera,RefreshCw} from 'lucide-react';
import './vlampie-v51-preview.css';
const PERIOD=250,FRESH=500,MAX_JPEG_BASE64=Math.ceil(250*1024/3)*4;
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
function checkedFrame(value,gameId){
 const f=value?.frame;
 if(value?.version!==1||value.gameId!==gameId||value.previewOnly!==true||value.audio!==false||value.programmeConfirmed!==false||!Number.isSafeInteger(value.serverTime))throw Error('Het previewantwoord hoort niet bij deze besloten show.');
 if(!f)return null;
 if(f.version!==1||f.role!=='preview'||f.independentCamera!==true||!uuid(f.captureId)||!Number.isSafeInteger(f.sequence)||f.sequence<1||!Number.isSafeInteger(f.capturedAt)||f.capturedAt>value.serverTime+100||f.width!==640||f.height!==360||typeof f.camera!=='string'||f.camera.length>80||typeof f.jpeg!=='string'||f.jpeg.length>MAX_JPEG_BASE64||!/^[A-Za-z0-9+/]+={0,2}$/.test(f.jpeg))throw Error('De onafhankelijke preview kon niet worden gecontroleerd.');
 return f;
}
/** Private, silent monitor only. Receiving bytes is not a displayed image or a
 * programme ACK: the actual <img> must decode at its expected dimensions first. */
export default function VlampieV51Preview({gameId,camera}){
 const [displayed,setDisplayed]=useState(null),[candidate,setCandidate]=useState(null),[status,setStatus]=useState('connecting'),[error,setError]=useState(''),[clock,setClock]=useState(Date.now()),[retry,setRetry]=useState(0);
 const lifecycle=useRef(0),expected=useRef(null),decoded=useRef(null),offset=useRef(0);
 useEffect(()=>{
  const generation=++lifecycle.current;let stopped=false,timer,requestController;
  setDisplayed(null);setCandidate(null);setStatus('connecting');setError('');expected.current=null;decoded.current=null;offset.current=0;
  const current=()=>!stopped&&generation===lifecycle.current;
  const poll=async()=>{
   if(!current())return;const start=Date.now();requestController=new AbortController();const timeout=setTimeout(()=>requestController.abort(),1500);
   try{
    const response=await fetch('/api/studio-3d?game='+encodeURIComponent(gameId)+'&preview=1',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal:requestController.signal});
    const text=await response.text();if(text.length>350*1024)throw Error('Het previewantwoord is te groot.');let data;try{data=JSON.parse(text);}catch{throw Error('De preview kon niet worden gelezen.');}
    if(!response.ok)throw Error(data.error?.message||'De studio levert nog geen onafhankelijke preview.');
    const frame=checkedFrame(data,gameId);if(!current())return;offset.current=data.serverTime-(start+Date.now())/2;setError('');
    if(!frame){setStatus('waiting');return;}
    setStatus(data.status==='available'?'connected':'stale');
    const previous=decoded.current;if(previous?.captureId===frame.captureId&&previous.sequence>=frame.sequence)return;
    const key=frame.captureId+':'+frame.sequence;if(expected.current===key)return;
    expected.current=key;setCandidate({...frame,key,scope:generation,src:'data:image/jpeg;base64,'+frame.jpeg});
   }catch(cause){if(current()){setStatus('error');setError(cause.name==='AbortError'?'De preview reageert niet. Probeer opnieuw; de uitzending blijft actief.':cause.message);}}
   finally{clearTimeout(timeout);if(current()){timer=setTimeout(()=>void poll(),Math.max(0,PERIOD-(Date.now()-start)));}}
  };
  if(uuid(gameId))void poll();else{setStatus('error');setError('Kies de besloten show opnieuw.');}
  const tick=setInterval(()=>setClock(Date.now()),100);
  return()=>{stopped=true;lifecycle.current++;clearTimeout(timer);clearInterval(tick);requestController?.abort();expected.current=null;};
 },[gameId,retry]);
 const loaded=event=>{
  if(!candidate||candidate.scope!==lifecycle.current||expected.current!==candidate.key)return;
  if(event.currentTarget.naturalWidth!==640||event.currentTarget.naturalHeight!==360){setError('Het previewbeeld heeft een onverwachte beeldmaat.');setStatus('error');expected.current=null;setCandidate(null);return;}
  const previous=decoded.current,count=previous?.captureId===candidate.captureId?previous.count+1:1;
  decoded.current={captureId:candidate.captureId,sequence:candidate.sequence,count};setDisplayed({...candidate,count,decodedAt:Date.now()});setCandidate(null);
 };
 const failed=()=>{if(candidate?.scope===lifecycle.current){expected.current=null;setCandidate(null);setStatus('error');setError('Het ontvangen previewbeeld kon niet worden getoond. Probeer opnieuw.');}};
 const age=displayed?Math.max(0,clock+offset.current-displayed.capturedAt):Infinity,fresh=!!displayed&&age<=FRESH&&status==='connected'&&(!camera||displayed.camera===camera),moving=fresh&&displayed.count>=2;
 const label=moving?'Bewegende preview':fresh?'Beeld ontvangen · beweging nog controleren':displayed?'Preview stilgezet · laatste ontvangen beeld':status==='connecting'?'Preview verbinden…':status==='waiting'?'Wachten op onafhankelijke preview':'Geen actuele preview';
 return <div className={'v51-preview '+(moving?'is-moving':fresh?'is-image':'is-stale')} data-v51-preview-game={gameId} data-state={moving?'moving':fresh?'image':displayed?'stale':status}>
  <div className="v51-preview-image">
   {displayed?<img className="v51-preview-visible" src={displayed.src} alt={'Onafhankelijke V22-preview · '+displayed.camera} data-sequence={displayed.sequence}/>:<div className="v51-preview-empty"><Camera size={30}/><strong>Onafhankelijk studioshot</strong><span>De studiobron moet eerst een werkelijk beeld leveren.</span></div>}
   {candidate&&<img className="v51-preview-decoding" key={candidate.key} src={candidate.src} alt="" aria-hidden="true" onLoad={loaded} onError={failed}/>}
   <span className="v51-preview-badge">{fresh?'PREVIEW · ZONDER GELUID':'PREVIEW · GEEN ACTUEEL BEELD'}</span>
  </div>
  <div className="v51-preview-status"><div role="status" aria-live="polite"><strong>{label}</strong><small>{displayed?displayed.camera+' · frame '+displayed.sequence+' · ':''}640 × 360 · monitor maximaal 4 beelden/s</small>{error&&<span className="v51-preview-error">{error}</span>}</div><button type="button" title="Preview opnieuw verbinden" aria-label="Preview opnieuw verbinden" onClick={()=>setRetry(value=>value+1)}><RefreshCw size={16}/><span>Opnieuw verbinden</span></button></div>
  <p>Alleen voorbereiding. De programmabron en uitzendmix blijven actief; TAKE bevestigt de uitzending afzonderlijk.</p>
 </div>;
}
