import React,{useRef,useState} from 'react';
import {Archive,Search} from 'lucide-react';
import {Badge,Button,Modal} from './components.jsx';
import './show-archive.css';

export default function ShowLibrary({s,engine,run,search,setSearch,ShowCard,onDuplicate,onOpen,onDemoOpen,onSave}){
 const [archive,setArchive]=useState(null),[archiveOpen,setArchiveOpen]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState('');
 const busy=useRef(false),intent=useRef(null),games=s.games.filter(game=>game.brandId===s.production),query=search.trim().toLocaleLowerCase('nl-NL');
 const matches=game=>game.title.toLocaleLowerCase('nl-NL').includes(query),active=games.filter(game=>!game.archivedAt),archived=games.filter(game=>game.archivedAt);
 const openArchive=game=>{intent.current=crypto.randomUUID();setError('');setArchive(game);};
 const close=()=>{if(!busy.current){setArchive(null);setError('');}};
 const submit=async event=>{
  event.preventDefault();if(busy.current)return;busy.current=true;setPending(true);setError('');
  try{await engine.setShowArchived(archive,true,{requestId:intent.current});setArchive(null);setArchiveOpen(true);}
  catch(error){setError(error.message);}
  finally{busy.current=false;setPending(false);}
 };
 const card=(game,isArchived=false)=><ShowCard key={game.id} g={game} disabled={s.working||pending} onOpen={()=>onOpen(game)} onDuplicate={!isArchived&&onDuplicate?()=>onDuplicate(game):undefined} onArchive={!isArchived?()=>openArchive(game):undefined} onRestore={isArchived?()=>run(()=>engine.setShowArchived(game,false)):undefined} archiveBlocked={game.status==='running'||game.id===s.game.id&&!!s.runner?.active}/>;
 const demo=s.demo&&s.localPreviewAvailable&&!games.some(game=>game.id===s.game.id)&&matches(s.game);
 return <section className="mf-show-library" aria-label="Opgeslagen shows">
  <div className="mf-toolbar"><label className="mf-search"><Search size={17}/><input aria-label="Zoek een show" placeholder="Zoek een show…" value={search} onChange={event=>setSearch(event.target.value)}/></label><Badge tone="gray">{active.length} actief · {archived.length} gearchiveerd</Badge></div>
  {query&&!games.some(matches)&&!demo?<p role="status">Geen shows gevonden. <Button onClick={()=>setSearch('')}>Wis zoekopdracht</Button></p>:<>
   <div className="mf-show-grid" aria-label="Actieve shows">{demo&&<ShowCard g={s.game} demo onOpen={onDemoOpen} onSave={onSave}/>} {active.filter(matches).map(game=>card(game))}</div>
   {!active.some(matches)&&!demo&&<p className="mf-show-library-empty">{query?'Geen actieve shows met deze naam.':'Je hebt geen actieve shows.'}{archived.length>0&&' Je opgeslagen shows vind je in het archief hieronder.'}</p>}
  </>}
  {archived.length>0&&<details className="mf-show-archive" open={archiveOpen} onToggle={event=>setArchiveOpen(event.currentTarget.open)}><summary><Archive size={18}/><span>Archief</span><Badge tone="gray">{archived.length}</Badge></summary><p>Gearchiveerde shows zijn verborgen in de actieve lijst. Boekjes, QR-codes, deelnemers en uitslagen blijven bewaard. Herstel een show om hem weer zichtbaar te maken.</p><div className="mf-show-grid" aria-label="Gearchiveerde shows">{archived.filter(matches).map(game=>card(game,true))}</div>{query&&!archived.some(matches)&&<p>Geen gearchiveerde shows met deze naam.</p>}</details>}
  {archive&&<Modal title="Show archiveren" onClose={close}><form className="mf-archive-dialog" onSubmit={submit}><h3>{archive.title}</h3><p>Deze show verdwijnt uit de actieve lijst en staat daarna in het archief. Boekjes, QR-codes, deelnemers en uitslagen blijven bewaard. Je kunt de show later herstellen.</p>{error&&<p className="mf-archive-error" role="alert">{error}</p>}<div className="mf-archive-dialog-actions"><Button kind="primary" icon={Archive} type="submit" disabled={pending||s.working}>{pending?'Even bezig…':error?'Opnieuw proberen':'Show archiveren'}</Button><Button type="button" disabled={pending} onClick={close}>Annuleren</Button></div></form></Modal>}
 </section>;
}
