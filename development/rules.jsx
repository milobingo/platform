import './sandbox.js';
import {mount} from './mount.jsx';
import {useEffect,useState} from 'react';
import {bindingRules,rulesContract} from '../server/game-rules.js';
import {makeGame} from '../server/bingo-model.js';
import {existingRehearsal} from './regie-api.js';
import ShowDocument from '../components/ShowDocument.jsx';
import {current} from '../momenten/store.js';

function Rules(){
 const [game,setGame]=useState(null);
 const [failed,setFailed]=useState(false);
 const report=location.pathname==='/verslag';
 useEffect(()=>{
   async function load(){
     const id=new URL(location.href).searchParams.get('spel');
     if(id){
       const response=await fetch('/api/bingo/games/'+encodeURIComponent(id));
       const {game}=await response.json();
       if(!response.ok||!game?.plan||game.brandId!=='vlampie')throw Error();
       return game;
     }
     // Reading a report must never generate a new batch of rehearsal books.
     return existingRehearsal('vlampie')??makeGame({
       title:'Vlampie’s Oudejaarsbingo',brandId:'vlampie',roundCount:4,
       date:'2026-12-31T14:00',timeZone:'Europe/Amsterdam'
     },'rehearsal',location.origin);
   }
   load().then(setGame,()=>setFailed(true));
 },[]);
 if(failed)return <main className="prototype-rules"><h1>Show niet gevonden</h1><a href="/#/shows">Kies een oefenshow</a></main>;
 if(!game)return <div className="app-loading">Even laden…</div>;
 const sections=report?[
   {title:'Spelstand',text:'Getrokken nummers: '+(game.state?.drawn?.join(', ')||'nog geen')},
   {title:'Boekjes',text:game.books.length+' oefenboekjes.'},
   ...game.plan.blocks.filter(b=>b.type==='round').map(b=>({title:b.title,text:b.goals.map(x=>game.plan.prizes.find(p=>p.id===x.prizeId)?.title).join(' · ')})),
   ...Object.values(current(game.id).results).filter(result=>result.confirmedAt).map(result=>({title:'Loting na ronde '+result.round,text:'Lot '+result.ticket+' · '+result.prize}))
 ]:bindingRules(rulesContract(game));
 return <ShowDocument report={report} title={report?'Showverslag':'Spelregels'} subtitle={game.title+' · Oefenshow'} sections={sections}/>;
}
mount(Rules);
