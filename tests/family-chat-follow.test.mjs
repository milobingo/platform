import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {LiveChat} from '../public/live-chat.js';

// Beperkte DOM-vervanger met variabele bericht- en vensterhoogte.
class Element extends EventTarget {
  children=[]; dataset={}; value=''; hidden=true; classList={add(){},toggle(){}};
  ownerDocument=globalThis.document;
  clientHeight=200; height=50; top=0;
  set innerHTML(markup) {
    this.refs=[...markup.matchAll(/data-ref="([^"]+)"/g)].map(([,ref])=>{
      const node=new Element();node.dataset.ref=ref;return node;
    });
  }
  get scrollHeight(){return Math.max(this.clientHeight,this.children.reduce((total,row)=>total+row.height,0));}
  get scrollTop(){return Math.max(0,Math.min(this.top,this.scrollHeight-this.clientHeight));}
  set scrollTop(value){this.top=Math.max(0,Math.min(value,this.scrollHeight-this.clientHeight));}
  getBoundingClientRect(){
    const box=this.parent;
    if(!box)return {top:0,bottom:this.clientHeight};
    const top=box.children.slice(0,box.children.indexOf(this)).reduce((sum,node)=>sum+node.height,0)-box.scrollTop;
    return {top,bottom:top+this.height};
  }
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);this.top=0;}
  remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);}
  contains(){return true;}
  querySelectorAll(selector){return selector==='[data-ref]'?this.refs:this.children;}
  querySelector(){return new Element();}
  setAttribute(){}
  focus(){this.dispatchEvent(new Event('focus'));}
}
const makeMessage = seq=>({id:'msg-'+seq,seq,name:'Testspeler',role:'player',memberId:'fictief',text:'Voorbeeld '+seq,at:0});
const event = seq=>({seq,type:'message',message:makeMessage(seq)});
const originalDocument=globalThis.document;
after(()=>{if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;});

async function session(t, initial=12) {
  const view=new EventTarget();
  view.visualViewport=new EventTarget();
  const frames=new Map();
  let tick=0;
  view.requestAnimationFrame=fn=>{frames.set(++tick,fn);return tick;};
  view.cancelAnimationFrame=key=>frames.delete(key);
  const flush=()=>{const entries=[...frames.values()];frames.clear();for(const cb of entries)cb();};
  let observer;
  view.ResizeObserver=class {
    constructor(cb){this.update=cb;this.targets=new Set();observer=this;}
    observe(node){this.targets.add(node);}
    disconnect(){this.targets.clear();}
  };
  globalThis.document=Object.assign(new EventTarget(),{defaultView:view,fonts:new EventTarget(),createElement:()=>new Element()});
  const chat=new LiveChat({root:new Element(),streaming:false,compact:true,fetcher:()=>{throw Error('Geen netwerk verwacht');}});
  t.after(()=>chat.dispose());
  chat.openStream=()=>{};
  chat.beginPolling=()=>{};
  chat.api=async()=>({messages:Array.from({length:initial},(_,i)=>makeMessage(i+1)),cursor:initial,
    self:{memberId:'test',canSend:true,role:'player',profiles:[{id:'p1',name:'Speler'}]}});
  await chat.setGame('voorbeeld');
  flush();
  const {messages:list,input,latest}=chat.refs;
  const scroll=(top)=>{list.scrollTop=top;list.dispatchEvent(new Event('scroll'));};
  const incoming=(seq)=>chat.apply({cursor:seq,events:[event(seq)]});
  const gap=()=>list.scrollHeight-list.clientHeight-list.scrollTop;
  return {chat,list,view,flush,observer,frames,input,latest,scroll,incoming,gap};
}

test('Openen en nieuw bericht na toetsenbord passen zonder handmatig scrollen',async t=>{
  const {list,view,flush,input,incoming,gap,chat}=await session(t);
  assert.equal(gap(),0);
  input.focus();
  list.clientHeight=80;
  view.visualViewport.dispatchEvent(new Event('resize'));
  incoming(13); // vóór het geplande frame is de oude afstand al groter dan 65 px
  flush();
  assert.equal(gap(),0);
  assert.equal(chat.unread,0);
});
test('Groeiende invoer en meerdere formaatwijzigingen vragen samen één frame',async t=>{
  const {list,view,observer,flush,input,frames,gap}=await session(t);
  list.clientHeight=115;
  input.dispatchEvent(new Event('input'));
  observer.update();
  view.visualViewport.dispatchEvent(new Event('scroll'));
  assert.equal(frames.size,1);
  flush();
  assert.equal(gap(),0);
  list.clientHeight=220;
  observer.update();flush();
  assert.equal(gap(),0);
});
test('Ook 20 px bewust teruglezen houdt leespositie en telt berichten exact één keer',async t=>{
  const {chat,list,scroll,observer,incoming,flush,latest}=await session(t);
  scroll(list.scrollTop-20);
  const anchor=chat.readingAnchor();
  list.clientHeight=120;
  observer.update();flush();
  incoming(13);incoming(13);incoming(14);
  assert.deepEqual(chat.readingAnchor(),anchor);
  assert.equal(chat.unread,2);
  assert.equal(latest.hidden,false);
  assert.equal(latest.textContent,'2 nieuwe berichten ↓');
});
test('Wijziging boven het leesanker en nieuw bericht behouden relatieve positie',async t=>{
  const {chat,list,scroll,incoming,flush,observer}=await session(t);
  scroll(156);
  const anchor=chat.readingAnchor();
  list.children[0].height+=30;
  incoming(13);observer.update();flush();
  assert.equal(list.scrollTop,186);
  assert.deepEqual(chat.readingAnchor(),anchor);
  assert.equal(chat.unread,1);
});
test('Knop voor nieuwe berichten en handmatig terug naar beneden hervatten volgen',async t=>{
  const {chat,list,scroll,incoming,latest,gap,flush}=await session(t);
  scroll(122);incoming(13);
  chat.click({target:{closest:()=>({dataset:{action:'latest'}})}});
  flush();incoming(14);
  assert.equal(gap(),0);assert.equal(latest.hidden,true);
  scroll(123);incoming(15);
  scroll(list.scrollHeight);incoming(16);
  assert.equal(gap(),0);assert.equal(chat.unread,0);
});
test('Gebruiker scrolt terug terwijl correctie nog op animatieframe wacht',async t=>{
  const {list,chat,observer,incoming,flush}=await session(t);
  list.clientHeight=90;
  observer.update();
  list.scrollTop=70;
  flush();
  incoming(13);
  assert.equal(list.scrollTop,70);assert.equal(chat.unread,1);
});
for (const response of ['message','events']) {
  test('Na eigen bevestigd bericht via '+response+' volgt de chat weer',async t=>{
    const {chat,scroll,input,gap,flush,incoming}=await session(t);
    scroll(32);incoming(13);
    input.value='Hoi';chat.updateComposer();
    chat.api=async()=>response==='message'?{message:makeMessage(14)}:{cursor:14,events:[event(14)]};
    await chat.send();flush();incoming(15);
    assert.equal(gap(),0);assert.equal(chat.unread,0);assert.equal(input.value,'');
  });
}
test('Bij geweigerd bericht blijven tekst en leespositie intact',async t=>{
  const {chat,list,scroll,flush,input,incoming}=await session(t);
  scroll(35);incoming(13);
  input.value='Concept';chat.updateComposer();
  chat.api=async()=>{throw Object.assign(Error('Geweigerd'),{status:403});};
  await chat.send();flush();
  assert.equal(list.scrollTop,35);assert.equal(input.value,'Concept');assert.equal(chat.unread,1);
});
test('Nieuw spel vergeet oud leesanker, sluiten ruimt de geplande correctie en observer op',async t=>{
  const {chat,scroll,incoming,observer,frames,view,gap}=await session(t);
  scroll(40);incoming(13);
  await chat.setGame('volgende-demo');
  assert.equal(gap(),0);assert.equal(chat.unread,0);
  assert.equal(observer.targets.size,2);
  assert.ok(frames.size);
  chat.dispose();
  assert.equal(observer.targets.size,0);assert.equal(frames.size,0);
  view.dispatchEvent(new Event('resize'));
  assert.equal(frames.size,0);
});
