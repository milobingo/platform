import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import './lot-tabs.css';

export default function LotTabs({books,active,choose}){
 const strip=useRef(null);
 const [edges,setEdges]=useState({left:false,right:false});
 function measure(){
  const el=strip.current;
  if(!el)return;
  const left=el.scrollLeft>1,right=el.scrollWidth-el.scrollLeft-el.clientWidth>1;
  setEdges(old=>old.left===left&&old.right===right?old:{left,right});
 }
 useEffect(()=>{
  const el=strip.current;
  // Only scroll this strip. Scrolling the whole page can hide the broadcast.
  const reveal=()=>{
   const tab=el.querySelector('[aria-selected="true"]');
   if(tab){
    const box=el.getBoundingClientRect(),item=tab.getBoundingClientRect();
    el.scrollLeft+=Math.min(0,item.left-box.left-4)+Math.max(0,item.right-box.right+4);
   }
   measure();
  };
  reveal();
  const observer=new ResizeObserver(reveal);
  observer.observe(el);
  return ()=>observer.disconnect();
 },[active,books.length]);
 function keys(e,index){
  const n=books.length;
  const target={ArrowLeft:(index+n-1)%n,ArrowRight:(index+1)%n,Home:0,End:n-1}[e.key];
  if(!Number.isInteger(target))return;
  e.preventDefault();
  choose(books[target].id);
  strip.current.children[target].focus({preventScroll:true});
 }
 function slide(direction){
  const el=strip.current;
  el.scrollLeft+=direction*Math.max(60,el.clientWidth-60);
  measure();
 }
 return <div className="lot-tabs" data-overflow={edges.left||edges.right}>
  <button type="button" aria-label="Eerdere lotnummers" disabled={!edges.left} onClick={()=>slide(-1)}><ChevronLeft/></button>
  <div ref={strip} role="tablist" aria-label="Kies een bingokaart" onScroll={measure}>
   {books.map((b,i)=><button type="button" role="tab" aria-selected={b.id===active} tabIndex={b.id===active?0:-1}
     key={b.id} onClick={()=>choose(b.id)} onKeyDown={e=>keys(e,i)}>{b.ticket}</button>)}
  </div>
  <button type="button" aria-label="Volgende lotnummers" disabled={!edges.right} onClick={()=>slide(1)}><ChevronRight/></button>
 </div>;
}
