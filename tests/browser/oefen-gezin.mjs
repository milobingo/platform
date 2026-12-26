import {makeGame,generateBooks,playerGame} from '../../server/bingo-model.js';

export async function oefenGezin(page,origin,count=5){
 const accountId='oefengezin',family={ownerName:'Noor',onboardingComplete:true,profiles:[{id:'p1',name:'Noor',age:9},{id:'p2',name:'Sam',age:36}]};
 const game=makeGame({title:'Oefenshow',date:'2028-12-31T11:00',brandId:'vlampie',timeZone:'Europe/Amsterdam'},crypto.randomUUID(),origin);
 generateBooks(game,count,crypto.randomUUID());
 game.books.forEach((b,i)=>{
  const p=family.profiles[i%2];
  Object.assign(b,{accountId,profileId:p.id,name:p.name,age:p.age,ticket:String(i+1).padStart(3,'0')});
 });
 game.revision=1;game.settings.youtubeId='Z0123456789';game.status='running';game.startedAt=Date.now()-40000;
 Object.assign(game.state,{phase:'running',roundIndex:0,blockIndex:game.plan.blocks.findIndex(b=>b.type==='round'),goalIndex:0,drawn:[2,47,9,31]});
 const state={game:playerGame(game,accountId),offline:false,errors:[],mutations:[],frames:0};
 page.on('pageerror',err=>state.errors.push(err.message));
 await page.addInitScript(()=>{
  window.YT={Player:class {constructor(el,{events}){this.el=el;queueMicrotask(()=>events.onReady())}getPlayerState(){return 1}isMuted(){return true}getVolume(){return 75}destroy(){this.el.remove()}}};
  window.mediaAttempts=0;
  if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.mediaAttempts++;throw Error('Geen fysieke media in deze proef')};
 });
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(req.method()!=='GET')state.mutations.push(path);
  if(url.hostname==='www.youtube-nocookie.com'&&path.startsWith('/embed/')){
   state.frames++;
   // Real progressing HTML video in an intercepted iframe. No external service.
   return route.fulfill({contentType:'text/html',body:`<meta charset="utf-8"><style>body{background:#102348;margin:0}video{width:100%;height:100%}</style>
    <video muted autoplay playsinline></video><script>
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    canvas.width=640;canvas.height=360;
    const video=document.querySelector('video');video.srcObject=canvas.captureStream(20);
    setInterval(()=>{ctx.fillStyle='#102348';ctx.fillRect(0,0,640,360);ctx.fillStyle='#ffdc82';ctx.font='bold 34px sans-serif';ctx.fillText('Vlampie • Oefenuitzending',90,175);ctx.fillRect(Date.now()/12%630,245,10,10)},50);
   </script>`});
  }
  if(url.origin!==origin){state.errors.push(url.origin);return route.abort();}
  if(!path.startsWith('/api/'))return route.continue();
  const base={authenticated:true,role:'player',accountId,family,method:'supabase',brandId:'vlampie',serverTime:Date.now()};
  if(path==='/api/live-calls')return route.fulfill({json:{calls:[],call:null}});
  if(state.offline)return route.abort();
  if(path==='/api/bingo/games')return route.fulfill({json:{...base,games:[state.game]}});
  if(path.endsWith('/live'))return route.fulfill({json:{...base,game:state.game,complete:true,familyRevision:1}});
  return route.fulfill({json:base});
 });
 return state;
}
