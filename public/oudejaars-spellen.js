import {VLAMPIE_V22_GAMES} from './vlampie-v5-minigames.js';

// The only clock is the show clock. A seek or a paused frame must yield the
// same picture on every display. The winner always comes from the result.
const tau=2*Math.PI,ink='#08122b',white='#fffcf3',gold='#ffd379';
const palette=['#65ece1','#ff966f','#8cbaff','#f895cc','#bf9cff','#c7ed82','#ffc350','#84e0ff','#fe9e8d','#d5b9ff','#a2e8b3','#ffc7a6'];
const themes={
 plingo:['#074454','Volg je bal langs de pinnen'],
 wheel:['#4b236b','Op welk vakje stopt het rad?'],
 race:['#0b4372','Welke bal haalt als eerste de finish?'],
 stack:['#214960','Wie bouwt de hoogste toren?'],
 case:['#653348','In welke koffer zit de gouden ster?'],
 pusher:['#673619','Welke munt valt over de rand?'],
 midnight:['#28266a','Voor wie gaat de poort open?']
};
const clamp=x=>Math.max(0,Math.min(x,1));
function shape(c,fill,line){
 if(fill){c.fillStyle=fill;c.fill();}
 if(line){c.lineWidth=2;c.strokeStyle=line;c.stroke();}
}
function box(c,x,y,w,h,r,fill,line){
 c.beginPath();c.roundRect(x,y,w,h,r);shape(c,fill,line);
}
function disc(c,x,y,r,fill,line){
 c.beginPath();c.arc(x,y,r,0,tau);shape(c,fill,line);
}
function type(c,str,x,y,size,color=white,width=1400){
 c.font='bold '+size+'px Arial, sans-serif';c.fillStyle=color;
 c.fillText(String(str),x,y,width);
}
function sheen(c,y,h,color){
 const g=c.createLinearGradient(0,y,0,y+h);
 g.addColorStop(0,white);g.addColorStop(.14,color);g.addColorStop(.68,color);g.addColorStop(1,ink);
 return g;
}
function star(c,x,y,r){
 c.beginPath();
 for(let j=0;j<10;j++){
  const angle=tau*j/10,rr=j%2?r*.48:r;
  c.lineTo(x+Math.sin(angle)*rr,y-Math.cos(angle)*rr);
 }
 c.closePath();shape(c,gold,white);
}
function ball(c,x,y,r,i){
 const g=c.createRadialGradient(x-.35*r,y-.5*r,r*.05,x,y,r);
 g.addColorStop(0,white);g.addColorStop(.6,palette[i]);g.addColorStop(1,ink);
 disc(c,x,y,r,g,palette[i]);
 disc(c,x,y,r*.54,white);type(c,i+1,x,y+1,r*.69,ink);
}
function badge(c,f,i,x,y,w,h=70){
 const e=f.people[i],lit=f.done&&f.win===i,color=lit?gold:palette[i%12];
 box(c,x-w/2,y-h/2,w,h,14,lit?'#4c3314':ink,color);
 type(c,e.name,x,y-h*.16,h*.38,white,w-22);
 type(c,'BOEKJE '+e.ticket,x,y+h*.24,h*.28,color,w-22);
}
function wheel(c,f){
 const arc=tau/f.n;
 // A whole number of turns, easing to the centre of the confirmed sector.
 const sweep=(tau*7-arc*f.win)*(1-(1-f.p)**3);
 const angle=f.still&&!f.done?0:sweep;
 disc(c,630,523,332,ink,gold);
 for(let i=0;i<f.n;i++){
  const a=angle+i*arc-Math.PI/2;
  c.beginPath();c.moveTo(630,523);c.arc(630,523,301,a-arc/2,a+arc/2);c.closePath();
  shape(c,palette[i],ink);
  type(c,i+1,630+212*Math.cos(a),523+212*Math.sin(a),64,ink);
  const y=523+(i-(f.n-1)/2)*95;
  ball(c,1170,y,36,i);badge(c,f,i,1480,y,492,78);
 }
 for(let j=0;j<48;j++)disc(c,630+317*Math.sin(tau*j/48),523+317*Math.cos(tau*j/48),6,j%2?white:gold);
 disc(c,630,523,69,ink,gold);star(c,630,523,45);
 c.beginPath();c.moveTo(597,179);c.lineTo(663,179);c.lineTo(630,255);c.closePath();shape(c,gold,ink);
}
function race(c,f){
 const h=Math.min(110,648/f.n);
 for(let i=0;i<f.n;i++){
  const y=522+h*(i-(f.n-1)/2);
  badge(c,f,i,306,y,370,Math.min(72,h-5));
  box(c,512,y-h*.43,1240,h*.86,19,ink,'#ffffff25');
  for(let k=0;k<17;k++)box(c,552+k*65,y,28,2,1,'#ffffff39');
  for(let j=0;j<4;j++)box(c,1690+14*(j%2),y-h*.4+j*h*.2,14,h*.2,0,white);
  const p=f.p;
  const motion=p+.19*p*(1-p)*Math.sin(9*p+i*3);
  const lag=f.still&&!f.done?0:i===f.win?0:Math.pow(p,3)*(.08+.02*(i%4));
  ball(c,564+1136*(motion-lag),y,Math.min(42,h*.43),i);
 }
}
function cases(c,f){
 const cols=Math.ceil(f.n/2),step=Math.min(426,1640/cols);
 for(let i=0;i<f.n;i++){
  const count=i<cols?cols:f.n-cols;
  const x=960+step*(i%cols-(count-1)/2),y=i<cols?326:662;
  const lit=f.done?i===f.win:!f.still&&Math.floor(f.p*5*f.n)%f.n===i;
  const color=lit?gold:palette[i];
  if(lit)disc(c,x,y,138,'#ffb8532a',gold);
  box(c,x-49,y-90,98,57,14,ink,color);
  box(c,x-36,y-77,72,48,8,ink,color);
  box(c,x-124,y-60,248,142,19,sheen(c,y-60,156,color),white);
  box(c,x-124,y-11,248,7,2,ink);
  for(const d of [-1,1])box(c,x+d*94-12,y-26,24,44,5,ink,gold);
  disc(c,x,y+1,47,ink,color);
  if(lit&&f.done)star(c,x,y,35);else type(c,i+1,x,y,47);
  badge(c,f,i,x,y+141,step-36);
 }
}
function lanes(c,f){
 const step=Math.min(405,1650/f.n);
 for(let i=0;i<f.n;i++){
  const x=960+step*(i-(f.n-1)/2),w=step-16,color=palette[i];
  const leading=f.done&&i===f.win;
  box(c,x-w/2,209,w,545,22,ink+'bb',leading?gold:color+'88');
  if(f.id==='plingo'){
   for(let j=0;j<10;j++)for(let k=0;k<4-j%2;k++){
    disc(c,x+(k-(3-j%2)/2)*66,274+j*43,6,'#ddeeff',color);
   }
   // Consecutive landings follow the alternating pin grid. The last
   // drop goes through the middle gate only for the confirmed ticket.
   const t=10*f.p+.7*f.p*(1-f.p)*Math.sin(12*f.p+i*3),j=Math.min(9,Math.floor(t)),u=t-j;
   const pin=k=>[1,2,3,2,1,0,-1,-2,-1,0][k]*33*(i%2?-1:1);
   const from=pin(j),to=j<9?pin(j+1):i===f.win?0:i%2?66:-66;
   const end=j===9?u*u:0;
   for(const dx of [-38,38])box(c,x+dx-4,681,8,66,4,color);
   ball(c,x+from*(1-u)+to*u,245+43*t-90*u*(1-u)+end*38,23,i);
   if(leading)star(c,x,632,34);
  }else if(f.id==='stack'){
   const levels=Math.min(11*f.p,i===f.win?11:8+i%3);
   for(let j=0;j<Math.ceil(levels);j++){
    const u=clamp(levels-j),offset=4*Math.sin(i+j*3)+30*(1-u)*Math.sin(10*u);
    const y=730-44*j-42-(465-44*j)*(1-u*u);
    box(c,x+offset-93,y,186,40,9,sheen(c,y,45,color),white);
   }
   if(leading)star(c,x,228,27);
  }else{
   const advance=f.p*8,push=Math.sin(advance*Math.PI)**2;
   box(c,x-w*.44,224,w*.88,61+44*push,14,sheen(c,220,110,color),white);
   box(c,x-w/2+8,658,w-16,9,4,gold);
   for(let j=0;j<4;j++)for(let k=-1;k<=1;k++){
    const y=345+74*j+75*f.p+push*12+(j===3&&k===0&&i===f.win?72*clamp((f.p-.88)*9):0);
    const cx=x+k*90;
    disc(c,cx,y,35,sheen(c,y-35,70,gold),gold);
    disc(c,cx,y,27,color,ink);type(c,i+1,cx,y,28,ink);
   }
  }
  badge(c,f,i,x,810,w,76);
 }
}
function midnight(c,f){
 // Two banks of 64 tickets. Nobody is excluded or sampled in a large tie.
 const rows=Math.ceil(f.n/2),cols=Math.ceil(rows/8),h=Math.min(74,596/Math.min(8,rows));
 const w=Math.min(480,591/cols);
 const active=f.done?f.win:f.still?-1:Math.floor(f.p*f.n*2)%f.n;
 for(let i=0;i<f.n;i++){
  const side=i%2?-1:1,slot=Math.floor(i/2);
  const x=960+side*(302+(Math.floor(slot/8)+.5)*w),y=521+(slot%8-(Math.min(rows,8)-1)/2)*h;
  if(cols===1)badge(c,f,i,x,y,w-12,h-7);
  else{
   const lit=active===i;
   box(c,x-w/2+3,y-h/2+3,w-6,h-6,9,lit?gold:ink,lit?white:'#867bb9');
   type(c,f.people[i].ticket,x,y,Math.min(27,w*.31),lit?ink:white,w-12);
  }
 }
 c.beginPath();c.moveTo(697,847);c.lineTo(697,466);c.arc(960,466,263,Math.PI,tau);c.lineTo(1223,847);c.closePath();shape(c,ink,gold);
 disc(c,960,469,235,'#192049','#8176bd');
 for(let i=0;i<60;i++)disc(c,960+212*Math.sin(i*tau/60),469-212*Math.cos(i*tau/60),i%5?2.5:7,i%5?white:gold);
 for(const [p,length] of [[f.p-1,182],[(f.p-1)/12,132]]){
  c.save();c.translate(960,469);c.rotate(p*tau);box(c,-6,-length,12,length,6,gold);c.restore();
 }
 disc(c,960,469,19,white,gold);
 if(f.done){
  // The clock opens like two hinged doors, revealing the winning ticket.
  const gap=202*f.open;
  c.save();
  c.beginPath();c.arc(960,469,209,0,tau);c.clip();
  const rays=c.createRadialGradient(960,469,10,960,469,306);
  rays.addColorStop(0,'#ffecb3');rays.addColorStop(.47,'#914d3b');rays.addColorStop(1,'#291c4b');
  c.fillStyle=rays;c.fillRect(960-gap,255,gap*2,435);
  for(const sign of [-1,1]){
   const x=960+gap*sign;
   box(c,x-4,252,8,436,4,gold);
   disc(c,x+18*sign,469,11,gold);
  }
  c.restore();
  star(c,960,470,94*f.open);
 }
 if(active>=0)badge(c,f,active,960,772,443,94);
 else type(c,'MIDDERNACHT',960,772,38,gold);
}
const draw={plingo:lanes,pusher:lanes,stack:lanes,wheel,race,case:cases,midnight};
export function drawOudejaarsSpel(c,show,stage){
 const result=stage.result,people=result.entrants,id=result.oudejaarsSpel;
 const spec=VLAMPIE_V22_GAMES.find(g=>g.id===id);
 const win=people?.findIndex(e=>e.bookId&&e.bookId===result.winner?.bookId);
 const valid=spec&&win>=0&&people.length>=spec.minimumEntrants&&people.length<=spec.maximumEntrants;
 c.save();c.textAlign='center';c.textBaseline='middle';
 if(!valid){
  c.fillStyle=ink;c.fillRect(0,0,1920,1080);type(c,'De regie controleert de uitslag',960,540,58);
  c.restore();return;
 }
 const age=Math.max(0,show.age||0),duration=stage.duration||spec.durationSeconds[0],intro=3;
 const progress=clamp((age-intro)/Math.max(1,duration-intro-4));
 const done=progress>=1,still=!!show.reducedMotion,p=still&&!done ? .42 : progress;
 const [color,hint]=themes[id],sky=c.createRadialGradient(960,437,64,960,540,1120);
 sky.addColorStop(0,color);sky.addColorStop(1,ink);
 c.fillStyle=sky;c.fillRect(0,0,1920,1080);
 for(let i=0;i<138;i++){
  const x=(i*379)%1919,y=(i*677)%1080;
  disc(c,x,y,1.8+(still?0:Math.sin(age*1.7+i)),i%5?white+'55':gold);
 }
 type(c,'VLAMPIE   /   OUDEJAARSBINGO   /   '+(show.preview?'OEFENSPEL':'BESLISSPEL'),960,47,22,gold);
 type(c,spec.name,960,111,70);
 type(c,people.length+' finalisten   ·   '+result.prize.title,960,168,28,'#d7e4ff');
 const opening=clamp((age-duration+4)/1.1);
 draw[id](c,{id,n:people.length,people,win,p,done,still,open:still?1:opening*opening*(3-2*opening)});
 if(done&&!still){
  for(let i=0;i<80;i++){
   const t=age-duration+4;
   c.save();c.translate((i*317)%1920,((i*269+t*(175+i%8*25))%1190)-65);
   c.rotate(i+t*2);box(c,-4,-9,8,18,2,palette[i%12]);c.restore();
  }
 }
 box(c,235,887,1450,153,36,ink,done?gold:'#7282aa');
 if(done){
  star(c,332,960,49);star(c,1588,960,49);
  type(c,'Gefeliciteerd, '+result.winner.name+'!',960,942,54,gold,1090);
  type(c,'Boekje '+result.winner.ticket+'   ·   '+result.prize.title,960,1001,33,white,1110);
 }else{
  type(c,hint,960,936,40);
  const seconds=Math.ceil(duration-4-age);
  type(c,age<intro?'We beginnen over '+Math.ceil(intro-age):'Nog '+seconds+(seconds===1?' seconde':' seconden')+' tot de uitslag',960,990,30,gold);
  if(!still&&p>0)box(c,325,1019,p*1270,5,3,gold);
 }
 if(show.paused){
  box(c,1470,40,370,65,21,ink,gold);type(c,'SHOW GEPAUZEERD',1655,74,25,gold);
 }
 c.restore();
}
