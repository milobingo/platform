import React,{useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowRight,Check,ChevronLeft,Gift,Headphones,Pause,Play,QrCode,Sparkles,Star,X} from 'lucide-react';
import {store} from '../storage.js';
import {lockFamilyDialogScroll} from './family-dialog-scroll.js';
import {Speelkaart} from './FamilyPlay.jsx';
import LotTabs from './LotTabs.jsx';
import {oefenSpellen,OefenSpellen} from './OefenSpellen.jsx';
import './speler-tour.css';

// Exercises receive no live game, account, camera, media controller or network adapter.
const books=['Noor','Sam','Luna','Daan','Bo'].map((name,i)=>({name,id:'proef'+i,ticket:'00'+(i+1)}));
const steps=[
 ['login','Welkom bij de bingo!','Meld je aan met de code uit je mail of via Google als je die knop ziet. Gebruik steeds hetzelfde gezinsaccount om je boekjes terug te vinden. Deel je code met niemand.','Code invullen','Je komt binnen bij je eigen gezin.'],
 ['family','Wie spelen er mee?','Ga naar Gezin om roepnamen en hele leeftijden in te vullen of bij te werken. Een verjaardag gehad? Geef er zelf een jaartje bij! Een speler met een boekje blijft bij het gezin.','Bewerk Noor','Hoera! Noor is nu 9 jaar. Jullie leeftijden blijven privé.'],
 ['cards','Leg je boekjes klaar','Kies in Boekjes de juiste show en ronde. Bij de Oudejaarsbingo koop je papieren boekjes bij de container op het strand. Koppel ze vóór de show, één per keer.','Boekje koppelen','Pak het boekje van de juiste speler erbij.'],
 ['link','Van wie is dit boekje?','Scan de QR-code of typ de boekjescode. Kies de speler, controleer alles en bevestig. Toch de verkeerde scan? Annuleer hem. Probeer het hier met mijn voorbeeld!'],
 ['scanner','In beeld!','Zet de camera aan en houd de QR-code in het kader. Lukt het niet? Kies een foto van de code of typ hem zelf in. Hier blijft je camera uit.','Voorbeeldcode scannen','De oefencode staat klaar. Controleer altijd de gekozen speler.'],
 ['orders','Mijn bestellingen','Bij shows met online verkoop kun je bladen bestellen, betalen en de status bekijken. Haal de originele pdf in kleur of zwart-wit op en koppel je bladen. Een extra afdruk is hetzelfde lot.','Mijn bestellingen','Voorbeeld van een betaalde bestelling • 2 bladen'],
 ['payment','Je bestelling volgen','Een betaalverzoek zie je bij je bestelling of in je mail. Je kunt een open aanvraag annuleren. Toch betaald? Meld het bij de organisatie. Wacht bij een betaalmelding op bevestiging.','Bestelling bekijken','Na bevestiging worden de bladen klaargezet. Kies per blad wie meespeelt.'],
 ['show','Schuif gezellig aan!','Bij Spelen zie je wanneer de show begint. Zodra er beeld is, zet je het geluid aan in de speler. Zie je een pauzebericht? Ik wacht ook tot de regie weer verdergaat.','Naar de uitzending','Welkom in de oefenstudio! We spelen voor de vier hoeken.'],
 ['tv','Op het grote scherm','Kies het tv-symbool voor een apart venster of maak de uitzending schermvullend. Gebruik je telefoon voor de kaart. In de app kun je de kleine speler verbergen en via Spelen terugkeren.','Kijken op televisie','Het tv-venster toont de uitzending en de nummers.'],
 ['lots','Wissel van boekje','Dit zijn jullie lotnummers. Veeg opzij voor meer boekjes. Tik eens op 002, dan pakken we Sams kaart erbij!'],
 ['rules','Waar spelen we voor?','Kijk naar het gouden patroon en de prijs bij je kaart. Nu zoeken we vier hoeken. De ster in het midden is vrij. Bij Spelregels vind je de afspraken van jouw show.','Spelregels','Kijk bij elk nieuw patroon goed welke vakjes meetellen.'],
 ['ball','Daar komt nummer 31!','Tik op 31 onder de N. Je kunt een fout tikje weer ongedaan maken. Alleen de officiële trekking en je oorspronkelijke kaart tellen bij de controle.'],
 ['balls','Bal gemist?','Tik op het klokje bij de vorige ballen. Kies een ronde om alle getrokken nummers terug te zien. Op het bord herken je ook de laatste bal.','Alle getrokken nummers','Ronde 1  •  4   63   9   72   31'],
 ['bingo','Vier hoekjes vol!','Nu heeft Sam bingo! Druk op BINGO, kies het juiste boekje en bevestig op tijd. De spelleiding controleert de kaart. Een foutieve bingo kan het hele gezin even laten wachten.'],
 ['tie','Tegelijk bingo!','Hebben meerdere geldige kaarten bij dezelfde bal als eerste bingo? Dan loot de computer tussen die kaarten. Een beslisspel onthult de winnaar. Kijk en juich mee, je hoeft niets in te drukken!','Bekijk de deelnemers','Noor, Sam, Luna en Daan delen in dit voorbeeld de eerste plek.'],
 ...oefenSpellen.map(s=>[s.id,s.title,s.text]),
 ['draw','Drie extra lotingen','Na de eerste drie rondes is er telkens een loting voor geldige, gekoppelde boekjes. Daar hoef je geen bingo voor te hebben. De regie begeleidt de trekking.','Bekijk een oefenloting','Lot 003 van Luna wint een fictieve sterrenbeker!'],
 ['rood','De rode knop','Alleen de gekozen beller ziet deze knop op het toestel van het gesprek. Wacht op het sein en druk één keer. Jij start de loting, de computer loot de winnaar.'],
 ['chat','Groetjes uit de zaal','Kies in de showchat je speler en geef een snelle reactie of schrijf iets aardigs. De regie kan berichten controleren en op het scherm zetten. Deel geen privégegevens.','👏 Goed gedaan!','Sam • 👏 Goed gedaan! Deze reactie blijft hier.'],
 ['participate','Een groet van mij?','Kies bij Meedoen een speler met een geldig boekje. Geef apart toestemming om die voornaam te gebruiken. Voor een kind doet een ouder of verzorger dat. Je kunt de groet ook intrekken.','Begroeting aanmelden','De regie kiest wie er aan de beurt komt.'],
 ['mic','Mag ik jullie bellen?','Geef bij Meedoen per speler en show toestemming voor voornaam en stem. Voor een kind blijft een ouder of verzorger erbij. Test microfoon en verbinding, zet je koptelefoon op en houd de app open.','Test microfoon & verbinding','Voorbeeld geslaagd! Je kunt de beltoestemming weer intrekken.'],
 ['bellen','Tring, tring!','Opnemen of weigeren mag allebei. Eerst praat je privé met de regie. Die kan je microfoon live laten horen. Geen camera! Beëindig het gesprek en bevestig dat je weer meekijkt.'],
 ['offline','Even geen verbinding?','Kijk bovenin voor berichten van de regie en de verbindingsstatus. Bij een storing blijven de laatst bevestigde nummers staan. De app probeert vanzelf opnieuw verbinding te maken.','Verbinding herstellen','We zijn terug! Controleer de laatste ballen en je kaart.'],
 ['prizes','En de winnaar is…','Na de onthulling zie je bij Prijzen de bevestigde uitslagen en wat je zelf hebt gewonnen. Tot dan houd ik het nog even spannend!','Prijzen en uitslagen','Sam • lot 002 • Verrassingspakket'],
 ['memory','Een gouden herinnering','Is de herinneringskaart na afloop beschikbaar? Kies een speler, bepaal zelf of de naam en prijzen erop komen en download of deel de kaart.','Bekijk de kaart','Een gouden groet van Vlampie • Bedankt voor het meespelen!'],
 ['account','Maak het jullie eigen','Tik bovenin op je initialen. Kies rustige animaties of ondertiteling als de uitzending die biedt. Hier regel je ook nieuws per e-mail en vind je de showwebsite, spelafspraken en Uitloggen.','Rustige animaties','Lekker rustig. Dit voorbeeld wijzigt je voorkeuren niet.'],
].map(([id,title,text,action,result])=>({id,title,text,action,result}));
const short=['link','show','lots','ball','bingo','rood','bellen','prizes'];
const games=oefenSpellen.map(s=>s.id);
const routes={
 quick:short,all:steps.map(s=>s.id),show:['show','lots','ball','balls','rules','bingo','tv','offline'],
 cards:['cards','link','scanner','lots','orders','payment'],link:['link','scanner','cards'],scanner:['scanner','link'],orders:['orders','payment','link'],new:['orders','payment','link'],
 family:['family','link','account','login'],profile:['family'],participate:['participate','mic','bellen','rood','memory'],
 prizes:['prizes','draw','tie',...games,'memory'],games:['tie',...games,'draw','rood'],chat:['chat','participate'],
 account:['account','login','offline'],logout:['login'],tv:['tv','show'],balls:['balls','ball'],rules:['rules','bingo','tie'],bingo:['bingo','rules']
};
const labels={show:'Spelen',cards:'Boekjes',family:'Mijn gezin',participate:'Meedoen',prizes:'Prijzen',orders:'Mijn bestellingen',new:'Bestellen'};
const card=[4,17,31,53,63,5,21,32,55,64,7,23,0,57,67,8,24,39,58,70,9,29,44,59,72];
const corners=[0,4,20,24];
// Rotate numbers inside their own B-I-N-G-O columns. The second card is Sam’s.
const practiceCards=books.map((_,i)=>card.map(n=>n?Math.floor((n-1)/15)*15+((n+13+i)%15)+1:0));

function Oefenkaart({id,done,onDone,reducedMotion}){
 const [active,select]=useState(books[0].id);
 const [checked,mark]=useState([]);
 const [marks,setMarks]=useState({});
 const [phase,setPhase]=useState(0);
 const [choice,choose]=useState('002');
 const step=steps.find(s=>s.id===id);
 if(games.includes(id)||id==='rood'||id==='bellen')return <OefenSpellen {...{id,onDone,reducedMotion}}/>;
 if(id==='lots')return <>
  <LotTabs books={books} active={active} choose={key=>{select(key);onDone(key===books[1].id)}}/>
  <strong aria-live="polite">Boekje van {books.find(b=>b.id===active).name}</strong>
  <div className="vl-practice-card">
   <Speelkaart bookId={active} cells={practiceCards[books.findIndex(b=>b.id===active)]} checked={marks[active]||[]} pattern={corners}
    toggle={(key,i)=>setMarks(old=>{
     const prior=old[key]||[];
     return {...old,[key]:prior.includes(i)?prior.filter(n=>n!==i):[...prior,i]};
    })}/>
  </div>
 </>;
 if(id==='ball')return <div className="vl-practice-card">
   <div className="vl-number">Laatste bal <b>31</b></div>
   <Speelkaart bookId="oefen" cells={card} checked={checked} pattern={corners} toggle={(_,i)=>{
    const next=checked.includes(i)?checked.filter(n=>n!==i):[...checked,i];
    mark(next);onDone(next.includes(2));
   }}/>
   {checked.length>0&&!done&&<span role="status">Kijk nog eens bovenaan bij de N.</span>}
 </div>;
 if(id==='bingo')return done?<strong>Geldige oefenbingo voor Sam!</strong>:phase===0?
  <button className="vl-gold" onClick={()=>setPhase(1)}><Sparkles/> BINGO! <Sparkles/></button>:
  <><label>Namens welke speler en welk boekje?
   <select value={choice} onChange={e=>{choose(e.target.value);setPhase(1)}}>{books.slice(0,2).map(b=><option key={b.id} value={b.ticket}>{b.name} · boekje #{b.ticket}</option>)}</select></label>
   {phase===2&&<span role="status">Deze kaart is nog niet vol. Kies Sam met 002.</span>}
   <button className="vl-gold" onClick={()=>choice==='002'?onDone():setPhase(2)}>Ja, meld deze BINGO!</button>
   <button onClick={()=>setPhase(0)}>Nee, ik kijk nog even verder</button></>;
 if(id==='link')return done?<strong>Voorbeeldboekje 002 is van {choice==='002'?'Sam':'Noor'}.</strong>:phase===0?
  <button className="vl-gold" onClick={()=>setPhase(1)}><QrCode/> Oefen met een QR-code</button>:
  <><label>Voor wie is dit oefenboekje?<select value={choice} onChange={e=>choose(e.target.value)}><option value="002">Sam</option><option value="001">Noor</option></select></label>
   <button className="vl-gold" onClick={()=>onDone()}>Koppel dit boekje</button>
   <button onClick={()=>setPhase(0)}>Gescande code annuleren</button></>;
 return <>
  {id==='show'&&<img className="vl-studio" src="/assets/brand/studio.webp" alt="De oefenstudio"/>}
  {id==='rules'&&<div className="vs-goal-pattern">{card.map((_,i)=><i key={i} className={corners.includes(i)?'yes':''}/>)}</div>}
  {id==='family'&&<strong>Noor • {done?9:8} jaar</strong>}
  {done?<strong>{step.result}</strong>:<button className="vl-gold" onClick={()=>onDone()}>{id==='mic'?<Headphones/>:id==='prizes'?<Gift/>:null}{step.action}</button>}
 </>;
}

function readProgress(key){
 try{
  const saved=JSON.parse(store.getItem(key));
  if(Array.isArray(routes[saved?.route])&&routes[saved.route].includes(saved.step))return saved;
 }catch{}
 return null;
}
export default function SpelerTour({accountId,screen,start,onClose,interrupted,reducedMotion,guest=false,onRegister}){
 const key='vl-oefenen:1:'+accountId;
 const [saved,save]=useState(()=>readProgress(key));
 const [mode,change]=useState(start==='screen'?(routes[screen]?screen:'show'):start);
 const [index,move]=useState(0),[done,complete]=useState(false);
 const ref=useRef(null),title=useRef(null);
 const list=routes[mode],step=steps.find(s=>s.id===list?.[index]);
 const welcome=mode==='welcome',menu=mode==='menu';
 function remember(progress){
  save(progress);
  try{if(progress)store.setItem(key,JSON.stringify(progress));else store.removeItem(key)}catch{}
 }
 function goto(route,n=0){
  change(route);move(n);complete(false);
  if(routes[route])remember({route,step:routes[route][n]});
 }
 function exit(){onClose()}
 function finish(){remember(null);goto('finished')}
 useEffect(()=>{
  const dialog=ref.current,unlock=lockFamilyDialogScroll();
  dialog.showModal();
  return ()=>{dialog.close();unlock()};
 },[]);
 useEffect(()=>{if(interrupted)onClose()},[interrupted,onClose]);
 useEffect(()=>{
  ref.current.scrollTop=0;
  title.current?.focus({preventScroll:true});
 },[index,mode]);
 const first=routes[screen]?screen:'show';
 const text=welcome?'Wat leuk dat jullie meedoen aan mijn bingoshow! Zal ik laten zien hoe alles werkt? Dan zijn jullie helemaal klaar voor de grote avond!':
  menu?'Kies een rondleiding of oefen één onderdeel. Alles hier is verzonnen. Jullie eigen boekjes en de echte show blijven zoals ze zijn.':
  step?.text||'Goed gedaan! Tik op het vraagteken als je nog eens wilt oefenen. Tot in de show!';
 return <dialog ref={ref} className="vl-tour" aria-labelledby="vl-title" aria-describedby="vl-text" onCancel={e=>{e.preventDefault();exit()}} data-step={step?.id||mode}>
  <header><span><Star fill="currentColor" size={15}/> Oefenmodus</span>
   {step&&<strong>{index+1} / {list.length}</strong>}
   <button aria-label="Rondleiding sluiten" onClick={exit}><X size={21}/></button>
  </header>
  {step&&<progress value={index+1} max={list.length} aria-label="Voortgang"/>}
  <section className="vl-guide">
   <img alt="Vlampie in zijn zwarte smoking" src="/assets/brand/vlampie.webp"/>
   <div key={mode+index}><h2 ref={title} tabIndex={-1} id="vl-title">{step?.title||(welcome?'Hoi, ik ben Vlampie!':menu?'Waarmee kan ik helpen?':'Jullie zijn er klaar voor!')}</h2>
   <p id="vl-text">{text}</p></div>
  </section>
  {welcome?<div className="vl-choices">
    <button className="vl-gold" onClick={()=>goto('quick')}>Ja, laat maar zien! <ArrowRight/></button>
    <button onClick={exit}>Ik ontdek het zelf</button>
   </div>:menu?<div className="vl-choices">
    {saved&&<button className="vl-gold" onClick={()=>goto(saved.route,routes[saved.route].indexOf(saved.step))}><Play size={18}/>Verder met {steps.find(s=>s.id===saved.step).title}</button>}
    <button className={!saved?'vl-gold':''} onClick={()=>goto(first)}>Hulp bij {labels[first]||'dit scherm'} <ArrowRight size={18}/></button>
    <button onClick={()=>goto('quick')}>Snelle rondleiding <small>60–90 sec.</small></button>
    <button onClick={()=>goto('all')}>Volledige rondleiding <small>{routes.all.length} stappen</small></button>
    {guest&&<button onClick={onRegister}>Een oefengezin invullen</button>}
    <button onClick={()=>goto('games')}>Beslisspellen en lotingen</button>
    <button onClick={()=>goto('participate',2)}>Bellen oefenen</button>
   </div>:step?<><section className="vl-do" aria-label="Oefenopdracht">
    <span className="vl-point" aria-hidden="true">{done?<Check size={18}/>:<ArrowDown size={18}/>}</span>
    <Oefenkaart key={mode+index} id={step.id} done={done} onDone={(status=true)=>complete(status)} reducedMotion={reducedMotion}/>
    <span role="status" className="fam-sr-only">{done?'Gelukt! Je kunt verder.':''}</span>
   </section>
   <footer>
    <button onClick={()=>index?goto(mode,index-1):goto('menu')}><ChevronLeft size={17}/>Vorige</button>
    <button className="vl-gold" onClick={()=>index+1<list.length?goto(mode,index+1):finish()}>{index+1===list.length?'Afronden':'Volgende'} <ArrowRight size={17}/></button>
    <button onClick={exit}><Pause size={15}/>Pauzeren</button>
    <button onClick={()=>{remember(null);exit()}}>Overslaan</button>
   </footer></>:<div className="vl-choices"><button className="vl-gold" onClick={exit}>{guest?'Naar de oefenplek':'Terug naar de bingo'}</button><button onClick={()=>goto('menu')}>Nog meer oefenen</button></div>}
 </dialog>;
}
