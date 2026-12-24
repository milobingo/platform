import React,{useId,useState,useRef} from 'react';
import {BookOpen,Check,ChevronDown,Download,Files,Plus,Printer,Scissors,Maximize2,X,ZoomIn,ZoomOut} from 'lucide-react';
import './booklet-print.css';

const layouts={fold:'Vouwboekje',staple:'Nietboekje'};
const modes={color:'Kleur',mono:'Zwart-wit (inktarm)'};
const sides={1:'Voorzijde',2:'Achterzijde'};
const sample=({layout,mode})=>'/assets/vlampie-print/'+layout+'-'+mode;
export const printName=print=>print?.layout?layouts[print.layout]+' · '+modes[print.mode]:'Oorspronkelijke afdruk'+(print?.mode?' · '+modes[print.mode]:'');

function Choice({label,options,value,onChange,icons={},compact=false}){
 const group=useId();
 return <fieldset className={'bp-choice'+(compact?' bp-sides':'')}>
  <legend>{label}</legend>
  <div>{Object.entries(options).map(([id,title])=>{
   const Icon=icons[id];
   return <label key={id}>
    <input type="radio" name={group} value={id} checked={value===id} onChange={()=>onChange(id)}/>
    <span>
     {Icon?<Icon size={18} aria-hidden="true"/>:!compact&&<i className={'bp-dot '+id}/>}
     {title}
     {!compact&&<Check className="bp-tick" size={15} strokeWidth={3} aria-hidden="true"/>}
    </span>
   </label>;
  })}</div>
 </fieldset>;
}

export function BookletOptions({value,onChange}){
 return <div className="bp-options">
  <Choice label="Boekje" options={layouts} icons={{fold:BookOpen,staple:Files}} value={value.layout} onChange={layout=>onChange({...value,layout})}/>
  <Choice label="Uitvoering" options={modes} value={value.mode} onChange={mode=>onChange({...value,mode})}/>
 </div>;
}

function PrintGuide({layout}){
 return <div className="bp-guide">
  <div><Printer size={17} aria-hidden="true"/><span>A4 staand · 100% / ware grootte · dubbelzijdig · omslaan langs de lange zijde · één PDF-pagina per zijde. Zet de boekjesfunctie van de printer uit.</span></div>
  <div><Scissors size={17} aria-hidden="true"/><span>{layout==='staple'
   ?'Snijd horizontaal en verticaal doormidden. Leg de vier blaadjes met 1, 3, 5 en 7 naar boven op volgorde en niet linksboven.'
   :'Snijd horizontaal doormidden op 148,5 mm. Vouw beide helften en leg pagina 3–6 binnen het deel met de omslag. Niet eventueel in de rug.'}</span></div>
 </div>;
}

export function BookletPreview({value,onChange,onGenerate,disabled}){
 const [side,setSide]=useState('1'),[zoom,setZoom]=useState(false);const viewer=useRef(null);
 return <section className="mf-panel bp-preview" aria-label="Voorbeeld en drukinstellingen">
  <div className="bp-paper">
   <button type="button" className="mn-enlarge" aria-label="Vergroot de proefdruk" onClick={()=>{setZoom(false);viewer.current?.showModal();}}><img src={sample(value)+'-'+side+'.webp'} alt={sides[side]+' van de ongeldige proefdruk · '+printName(value)} width="210" height="297"/><span><Maximize2 size={15}/>Vergroten</span></button>
   <dialog className="mn-proof" ref={viewer} aria-label="Vergrote proefdruk" onClick={e=>{if(e.target===viewer.current)viewer.current.close();}}>
    <div><header><strong>{printName(value)}</strong><Choice label="Zijde" options={sides} value={side} onChange={setSide} compact/>
    <button type="button" title={zoom?'Uitzoomen':'Inzoomen'} aria-label={zoom?'Uitzoomen':'Inzoomen'} onClick={()=>setZoom(!zoom)}>{zoom?<ZoomOut size={20}/>:<ZoomIn size={20}/>}</button>
    <button type="button" title="Sluiten" aria-label="Proefdruk sluiten" onClick={()=>viewer.current?.close()}><X size={20}/></button></header>
    <div className="mn-sheet" data-zoom={zoom}><img src={sample(value)+'-'+side+'.webp'} alt={sides[side]+' van de proefdruk'}/></div></div>
   </dialog>
   <Choice label="Kies een zijde" options={sides} value={side} onChange={setSide} compact/>
  </div>
  <div className="bp-settings">
   <div><span className="bp-kicker">A4 · DUBBELZIJDIG · 8 PAGINA’S</span><h2>Drukinstellingen</h2></div>
   <BookletOptions value={value} onChange={onChange}/>
   <div className="bp-actions">
    <a className="bp-button" download={'Vlampie-Proefdruk-'+layouts[value.layout]+'-'+(value.mode==='mono'?'Zwart-Wit':'Kleur')+'.pdf'} href={sample(value)+'.pdf'}><Download size={17}/>Proefdruk als PDF</a>
    <button className="bp-button bp-primary" type="button" disabled={disabled} onClick={onGenerate}><Plus size={17}/>Boekjes genereren</button>
   </div>
   <div className="bp-note">De proefdruk bevat voorbeeldkaarten en is ongeldig voor deelname.{disabled&&' Nieuwe boekjes kun je alleen vóór de start aanmaken.'}</div>
   <details className="mn-guide"><summary><Printer size={16}/>Printen en afwerken<ChevronDown size={16}/></summary><PrintGuide layout={value.layout}/></details>
  </div>
 </section>;
}

export function BookletTotals({count}){
 const valid=Number.isInteger(count)&&count>=1&&count<=150;
 return <output className="bp-totals">{valid?
  <><b>{count} {count===1?'boekje':'boekjes'}</b><span>{count} {count===1?'A4-vel':'A4-vellen'}</span><span>{count*2} PDF-pagina’s</span></>:
  'Kies 1 tot en met 150 boekjes per PDF.'}</output>;
}

// An unqualified download always uses the stored print (including older batches).
// Only an explicit reprint requests V3. No download ever creates another lot.
export function BookletDownload({gameId,resource,id,print,player=false,demo=false,initialOpen=false,heading}){
 const [open,setOpen]=useState(initialOpen);
 const [choice,setChoice]=useState(null);
 const original={layout:print?.layout||'fold',mode:print?.mode||'color'};
 const value=choice||original;
 const guideId=useId();
 const params=new URLSearchParams();
 if(open){params.set('layout',value.layout);params.set('mode',value.mode);}
 if(player)params.set('player','1');
 const href=demo?sample(value)+'.pdf':'/api/bingo/games/'+encodeURIComponent(gameId)+'/'+resource+'/'+encodeURIComponent(id)+'/pdf'+(params.size?'?'+params:'');
 return <div className="bp-downloads">
  <div className="bp-download-row">
   <div className="bp-current">{heading}<span>{printName(print)}</span></div>
   <button type="button" className="bp-other" aria-expanded={open} aria-controls={guideId} onClick={()=>{setChoice(null);setOpen(!open);}}>Andere uitvoering<ChevronDown size={16}/></button>
  </div>
  <div id={guideId} hidden={!open}>{open&&<>
   <div className="bp-note">{demo?'Deze proefdruk bevat uitsluitend fictieve voorbeeldkaarten.':'Alleen de afdruk verandert. Loten, kaarten en QR-codes blijven gelijk.'}</div>
   <BookletOptions value={value} onChange={setChoice}/>
   <PrintGuide layout={value.layout}/>
  </>}</div>
  <div className="bp-actions">
   <a className="bp-button bp-primary" href={href} download><Download size={16}/>{demo?'Proefdruk downloaden':'Opnieuw downloaden'}</a>
   {!open&&(demo||print?.layout)&&<details><summary>Afdrukinstructies</summary><PrintGuide layout={value.layout}/></details>}
  </div>
 </div>;
}
