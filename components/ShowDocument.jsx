'use client';
import '../welcome.css';

export default function ShowDocument({title, subtitle, sections, report=false}) {
  return <main className="prototype-rules">
    <img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/>
    <p>{subtitle}</p>
    <h1>{title}</h1>
    {sections.map(({title,text},i)=><section key={i}><h2>{title}</h2><p>{text}</p></section>)}
    <button type="button" onClick={()=>window.print()}>Afdrukken</button>
    <a href={report?'/':'/spelen'}>{report?'Naar de studio':'Naar de familie-app'}</a>
  </main>;
}
