import {activeGoal,beginBingo,claimBook,playerGame,familyDefault,bookCanParticipate} from './server/bingo-model.js';
// The regie tab is the only writer during an opt-in rehearsal. Only the two sample
// players' public view and the studio's current shot go to the second tab.
export function linkLocalRound(engine){
 if(typeof __VLAMPIE_DEV__==='undefined'||!__VLAMPIE_DEV__||typeof BroadcastChannel==='undefined')return;
 const bus=new BroadcastChannel('vlampie-oefenregie-1');
 const account='demo-0',answers=new Map();
 function active(){
   const g=engine.game;
   return engine.demo && g.brandId==='vlampie' && g.status==='running' && activeGoal(g) && !engine.isOutput
 }
 function announce(){
  if(!active())return;
  const game=playerGame(engine.game,account);
  bus.postMessage({type:'state',game,camera:engine.camera||'wide'});
 }
 bus.onmessage=({data})=>{
   if(data?.type!=='claim'||!data.requestId||!active())return;
   const {requestId,epoch,bookId}=data;
   if(answers.has(requestId)){bus.postMessage(answers.get(requestId));return}
   const reply={type:'answer',requestId};
   try{
    const g=engine.game,book=g.books.find(b=>b.accountId===account&&b.id===bookId&&bookCanParticipate(g,b));
    if(!book||epoch!==g.state.epoch)throw Error('Kijk op je kaart voor de actuele ronde.');
    const family=engine.demoFamily??=familyDefault();
    family.profiles=[{name:book.name}];
    beginBingo(g,family,account,requestId);
    reply.claim=claimBook(g,family,account,book.id);
    engine.director.externalHold=true;
    engine.notify('Bingomelding van '+book.name+' via de gekoppelde speelapp.');
    engine.emit();
   }catch(error){reply.error=error.message}
   answers.set(requestId,reply);
   if(answers.size>60)answers.delete(answers.keys().next().value);
   bus.postMessage(reply);announce()
 };
 const id=setInterval(announce,650);
 announce();
 return ()=>{clearInterval(id);bus.close()};
}
