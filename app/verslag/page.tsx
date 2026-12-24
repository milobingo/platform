'use client';
import {useEffect, useState} from 'react';
import ShowDocument from '../../components/ShowDocument.jsx';

type Section = {title:string, text:string};
type Round = {title:string, drawn:number[], patterns:string[]};
type Result = {prize:string, announcedAt?:number, winner:{ticket:string}};

export default function Verslag(){
  const [report,setReport]=useState<{title:string,sections:Section[]}>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    async function read(){
      const id=new URLSearchParams(location.search).get('spel');
      if(!id||!/^[a-f0-9-]{36}$/.test(id))throw Error();
      const response=await fetch('/api/bingo/games/'+encodeURIComponent(id)+'/report',{
        credentials:'same-origin', cache:'no-store', signal:controller.signal
      });
      if(!response.ok)throw Error();
      const data=await response.json();
      if(data.format!=='vlampie-show-report-v1'||data.show.id!==id)throw Error();
      const sections=[
        {title:'Boekjes',text:String(data.books.length)},
        ...data.rounds.map((round:Round)=>({title:round.title,text:[
          round.patterns.filter(Boolean).join(' · '),
          'Getrokken nummers: '+(round.drawn.join(', ')||'nog geen')
        ].join('\n')})),
        ...data.results.filter((r:Result)=>r.announcedAt).map((r:Result)=>({title:r.prize,text:'Lot '+r.winner.ticket}))
      ];
      if(!controller.signal.aborted)setReport({title:data.show.title,sections});
    }
    void read().catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[]);
  if(failed)return <main className="prototype-rules"><h1>Showverslag</h1><p>Kies een show waarvoor je toegang hebt.</p><a href="/#/shows">Naar mijn shows</a></main>;
  if(!report)return <div className="app-loading">Verslag laden…</div>;
  return <ShowDocument title="Showverslag" subtitle={report.title} report sections={report.sections}/>;
}
