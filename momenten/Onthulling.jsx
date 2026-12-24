import React, { useEffect, useRef, useState } from 'react';
import './onthulling.css';

// Pure drawing functions. All motion is derived from elapsed time. The winning
// ticket is an input, never a choice made by the display or the participant.
const TAU=Math.PI*2;
const {sin,cos,abs,min,max,pow}=Math;
const clip=n=>max(0,min(1,n));
const step=(p,a,b)=>clip((p-a)/(b-a));
const ease=t=>t*t*(3-2*t);
const hash=i=>{const s=sin(i*4.354+34.014)*16935.8;return s-Math.floor(s)};
const stops=[.21,.39,.57,.75];
const labels={vuurwerk:'De vuurwerktrekking',machine:'De geluksmachine',geluksvuur:'Het geluksvuur'};
const metallic=['#fff2a1','#fffdf1','#f5b740','#ac5314','#ffcb50','#fff4ba','#702f10'];
function grad(g,colors){
  colors.forEach((value,i)=>g.addColorStop(i/(colors.length-1),value));return g;
}
const vertical=(c,y,h,colors)=>grad(c.createLinearGradient(0,y,0,y+h),colors);
const horizontal=(c,x,w,colors)=>grad(c.createLinearGradient(x,0,x+w,0),colors);
function panel(c,x,y,w,h,r,fill,edge,width=1){
  c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
  c.fillStyle=fill;c.fill();
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
function rect(c,x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h)}
function dot(c,x,y,r,fill,ry=r){
  c.beginPath();c.ellipse(x,y,r,ry,0,0,TAU);c.fillStyle=fill;c.fill();
}
function line(c,x,y,u,v,color,w=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
function poly(c,points,fill){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();
}
function glow(c,x,y,r,color,k=1){
  if(r<=0)return;
  c.save();c.translate(x,y);c.scale(1,k);
  const g=c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  rect(c,-r,-r,r*2,r*2,g);c.restore();
}
function star(c,x,y,r,fill='#fff4bc',count=4){
  const pts=[];
  for(let i=0;i<2*count;i++){
    const a=TAU*i/(2*count),m=i%2?r*(count===4?.18:.46):r;
    pts.push([x+m*sin(a),y-m*cos(a)]);
  }
  poly(c,pts,fill);
}
function lens(c,x,y,r,col='#ffbc47'){
  glow(c,x,y,r*1.1,col+'ac');glow(c,x,y,r*2.8,col+'b0',.045);
  star(c,x,y,r*.54,'#ffffff');dot(c,x,y,max(1.5,r*.1),'#fff');
}
function skyline(c,fire){
  // Distant dunes, harbour, illuminated windows, ferris wheel and beacon.
  const sea=fire?642:655;
  for(let i=0;i<3;i++){
    c.beginPath();c.moveTo(0,sea);
    for(let x=0;x<=1610;x+=10){
      c.lineTo(x,sea-75+i*26+sin(x/94+i)*19+sin(x/24)*6);
    }
    c.lineTo(1600,sea);c.fillStyle=['#7b426877','#492752ad','#231e49'][i];c.fill();
  }
  let x=0;
  for(let i=0;x<1600;i++){
    const w=20+Math.floor(hash(i)*40),h=20+hash(i+3)*60+(i%13===0?36:0),y=sea-h;
    rect(c,x,y,w,h,'#101937');
    if(i%3===0)poly(c,[[x,y],[x+w/2,y-w*.28],[x+w,y]],'#101937');
    else if(i%5===0)rect(c,x+3,y-12,7,12,'#101937');
    for(let a=5;a<w-4;a+=10)for(let b=7;b<h-2;b+=13){
      if(hash(200*i+a*4+b)>.68)rect(c,x+a,y+b,3,5,hash(i*a*b)>.55?'#ffe5a7':'#ce7949');
    }
    x+=w;
  }
  c.save();c.translate(230,sea-125);
  for(const r of [97,91,31]){
    c.beginPath();c.arc(0,0,r,0,TAU);c.lineWidth=r>50?4:2;c.strokeStyle='#ffba68';c.stroke();
  }
  for(let i=0;i<24;i++){
    const a=i/24*TAU,u=sin(a)*97,v=cos(a)*97;
    line(c,0,0,u,v,'#ffecb373',2);dot(c,u,v,8,'#180f2e');
    panel(c,u-5,v-3,10,7,2,i%2?'#fb7c52':'#fff9c6');
  }
  [-1,1].forEach(i=>line(c,0,0,i*40,125,'#061029',12));dot(c,0,0,12,'#ffbd68');glow(c,0,0,35,'#ffc251');
  c.restore();
  rect(c,0,sea-20,375,20,'#081331');
  c.save();c.translate(1392,sea);
  const beam=c.createLinearGradient(0,-242,440,-333);beam.addColorStop(0,'#ffebb67a');beam.addColorStop(1,'#ffcf6e00');
  poly(c,[[0,-252],[510,-414],[510,-280],[0,-244]],beam);
  for(let i=0;i<5;i++){
    const y=-i*44,w=40-i*3;
    poly(c,[[-w,y],[w,y],[w-3,y-44],[-w+3,y-44]],horizontal(c,-w,w*2,i%2?['#a7a4bd','#7a7ca2','#42375e']:['#fa7548','#b33945','#491841']));
  }
  rect(c,-36,-226,72,9,'#171031');rect(c,-20,-254,40,28,'#ffdf85');
  poly(c,[[-29,-254],[0,-280],[29,-254]],'#301634');line(c,0,-280,0,-301,'#111937',3);
  lens(c,0,-240,42);c.restore();
  rect(c,0,sea,1600,900-sea,vertical(c,sea,900-sea,['#342356','#151d43','#061834','#050e23']));
  for(let i=0;i<660;i++){
    const k=hash(i+923),y=sea+pow(k,2)*230,u=hash(i+713)*1600;
    line(c,u,y,u+3+k*48*hash(i+43),y,abs(u-1392)<47||abs(u-220)<92?'#ffcd795e':'#ffb28527',1+k*2);
  }
  if(fire){
    poly(c,[[0,802],[360,704],[812,663],[1278,705],[1600,804],[1600,900],[0,900]],vertical(c,664,240,['#412349','#18142d','#070f25']));
    glow(c,800,710,610,'#ff7229bf',.22);
  }
}
function backdrop(c,theme){
  const machine=theme==='machine',fire=theme==='geluksvuur';
  rect(c,0,0,1600,900,vertical(c,0,900,machine?['#060e35','#1043ad','#07173e']:['#020c28','#12245b',fire?'#531b49':'#2b3074','#dc6749','#152143']));
  glow(c,810,290,740,machine?'#1160feca':'#004ff470');
  if(machine){
    for(let i=-3;i<=3;i++){
      const rx=896+i*29;
      c.beginPath();c.ellipse(800,865,rx,892+i*21,0,Math.PI,TAU);
      c.lineWidth=i%3===0?9:2;c.strokeStyle=i%3===0?'#0068ed':'#5fbcff';c.stroke();
    }
    for(const mirror of [-1,1]){
      c.save();c.translate(800,0);c.scale(mirror,1);
      for(let i=0;i<16;i++){
        const d=250+38*i,y=519+i*17;
        line(c,d,y,d+220,870,'#69caff28',5);
      }
      for(let i=0;i<12;i++){
        const a=i*.068;
        const x=760*cos(a),y=688-690*sin(a);
        glow(c,x,y,39,'#398effd0');dot(c,x,y,6,'#a8e8ff');
      }
      c.restore();
    }
    rect(c,0,715,1600,185,vertical(c,715,185,['#143898','#051e58','#071438']));
    for(const m of [1,.91,.75]){
      c.beginPath();c.ellipse(800,760,820*m,95*m,0,0,TAU);
      c.lineWidth=4;c.strokeStyle='#89bfff70';c.stroke();
    }
  }else{
    glow(c,782,530,870,fire?'#fa3e1f98':'#dd69fb55',.42);skyline(c,fire);
  }
  for(let i=0;i<185;i++){
    const x=hash(i+3)*1600,y=hash(i+200)*545;
    if(i%19===1)star(c,x,y,4+hash(i)*6,'#fff5ceaa');
    else dot(c,x,y,.5+hash(i)*1.6,'#fffbdd99');
  }
  rect(c,0,0,1600,205,vertical(c,0,205,['#02082295','#02082200']));
  rect(c,0,696,1600,204,vertical(c,696,204,['#02082200','#030920c0']));
}

// Drag and gravity bend the sparks. All burst paths stay stable across frames.
function burst(c,x,y,size,color,age,seed){
  if(age<0||age>1)return;
  const r=size*(1-Math.exp(-age*3.2));
  c.save();c.globalAlpha=pow(1-age,.64);
  glow(c,x,y,size*.8,color+'44');
  for(let i=0;i<84;i++){
    const a=i*TAU/84+hash(seed+i)*.04;
    const k=.48+hash(seed*4+33*i)*.59;
    const u=cos(a)*r*k,v=sin(a)*r*k;
    const tail=.42+.42*age;
    const d=size*.45*age*age;
    const px=x+u,py=y+v+d;
    const shade=i%5?color:'#fff4b4';
    line(c,x+u*tail,y+v*tail+d*tail*tail,px,py,shade+'7d',1.8);
    dot(c,px,py,i%4?2:3.3,shade);
    if(i%6===0)star(c,px,py,5,'#ffffff');
    if(i%3===1)dot(c,x+u*.72,y+v*.72+d*.5,1.8,'#ffce87');
  }
  if(age<.4)lens(c,x,y,size*.36*(1-age/.4),color);
  c.restore();
}
function fireworks(c,p){
  for(const [x,y,t,r,col] of [
    [315,339,.045,233,'#ffb83d'],[1304,235,.155,257,'#ffe68f'],[144,265,.335,230,'#86ccff'],
    [1375,322,.54,238,'#ff627a'],[328,225,.71,273,'#ffc151'],
    [1302,239,.805,223,'#59d6ff'],[131,332,.884,251,'#ff818b'],[1456,181,.905,198,'#ffca44'],
    [354,180,.93,130,'#ffe8a6']
  ])burst(c,x,y,r,col,(p-t)/.27,x);
}
function arc(c,x,y,x2,y2,age,bend){
  if(age<0||age>1)return;
  const pos=t=>[x+(x2-x)*t*(2-t)+sin(t*Math.PI)*bend,y+(y2-y)*t*(2-t)];
  for(let i=0;i<36;i++){
    const s=max(0,age-i*.0085),a=pos(s),b=pos(max(0,s-.009));
    line(c,...a,...b,'#ff9d38ad',max(.4,(36-i)*.18));
    dot(c,a[0]+(hash(i+144)-.5)*i,a[1]+(hash(i+3)-.5)*i,1.6,'#ffdc8a');
  }
  lens(c,...pos(age),41);
}

function firepit(c,p){
  const t=p*12;
  c.save();c.translate(800,704);
  glow(c,0,-87,452,'#ff4400b3',.76);
  for(let i=0;i<8;i++){
    const y=-i*23,w=210-12*i,offset=hash(i+21)*8;
    c.save();c.translate(offset,y);
    rect(c,-w,-21,w*2,22,'#461720');
    for(let j=-1;j<2;j++)rect(c,j*(w-20)-14,-18,28,21,'#aa4126');
    poly(c,[[-w,-8],[w,-8],[w+17,-14],[-w+17,-14]],'#f67734');
    rect(c,-w,-8,2*w,10,horizontal(c,-w,w*2,['#6e201e','#fe8f31','#903421','#811c19']));
    line(c,-w,-8,w,-8,'#ffc450',2);
    for(let j=0;j<20;j++){
      const left=(hash(i*40+j)-.5)*w*1.9;
      line(c,left,-6+j%8,left+11,-6+j%8,'#471725bf',1);
    }
    c.restore();
  }
  // Layered curved flame tips, buoyant embers and separate airborne sparks.
  c.globalCompositeOperation='lighter';
  for(let i=0;i<42;i++){
    const x=(hash(i+2)-.5)*348;
    const h=(.68-.0016*abs(x))*(204+hash(i+36)*205)*(1+.18*sin(5*t+i));
    const y=-27-hash(i*4+25)*113,w=19+hash(i)*32;
    const sway=sin(i*2.7+t*4.5)*30+x*.13;
    c.beginPath();c.moveTo(x-w,y);
    c.bezierCurveTo(x-w*2,y-h*.51,x+sway,y-h*.43,x+sway*.5,y-h);
    c.bezierCurveTo(x+w*.3+sway*1.5,y-h*.62,x+w,y-h*.44,x+w,y);c.closePath();
    c.fillStyle=vertical(c,y-h,h,['#ff370000','#fa41003a','#ff6f003b','#ff812000']);c.fill();
  }
  for(let i=0;i<107;i++){
    const a=(hash(i*24+1)+t*(.22+hash(i)*.27))%1;
    const x=(hash(302+i)-.5)*(294+430*a)+46*sin(7*a+i),y=-40-a*(256+275*hash(200+i));
    c.globalAlpha=1-a;line(c,x,y,x-5*cos(7*a+i),y+9,'#ff9424',2.4);
    if(i%8===0)star(c,x,y,10,'#ffe085');
  }
  c.restore();
  for(let i=0;i<4;i++){
    const t0=stops[i]-.162,q=(p-t0)/.158;
    if(q>0&&q<1)arc(c,800,575,800+(i-1.5)*218,363,q,i%2?282:-282);
  }
  if(p>.73){
    const t=step(p,.73,.96);
    lens(c,800+sin(t*TAU)*(1-t)*145,608-48*t,42+24*sin(t*Math.PI));
  }
}
function number(c,n,x,y,h,machine=false){
  c.save();
  c.font='800 '+h+'px Manrope, "DM Sans", sans-serif';c.textAlign='center';c.textBaseline='alphabetic';
  const measure=c.measureText('0');
  const cy=y+((measure.actualBoundingBoxAscent||h*.72)-(measure.actualBoundingBoxDescent||0))/2;
  const txt=String(n);
  c.fillStyle=machine?'#ffffff':'#8c3409';
  c.fillText(txt,x,cy+(machine?3:8),h*.78);
  if(!machine){
    c.lineWidth=4;c.strokeStyle='#fff7c0';c.strokeText(txt,x,cy,h*.78);
  }
  c.fillStyle=machine?vertical(c,y-h*.36,h*.77,['#1745a3','#001d51','#061235']):
    vertical(c,y-h*.4,h*.8,['#ffffff','#fff3bd','#ffd05a','#ffb433','#ffeaa3']);
  c.fillText(txt,x,cy,h*.78);c.restore();
}
function lightFrames(c,p,chars,fire,still){
  const y=fire?354:420;
  for(let i=0;i<4;i++){
    const x=800+(i-1.5)*218,t=p-stops[i];
    if(!fire&&!still){
      if(t<0)arc(c,x+(i%2?145:-145),645,x,y,(t+.117)/.115,i%2?32:-32);
      burst(c,x,y,242,i%2?'#ff8e47':'#66ceff',t/.265,i+3);
    }
    const open=t>=0&&chars,drift=still?0:sin(p*30+i)*3*(1-step(p,.75,.9));
    const pop=!still&&open&&t<.12?sin(t/.12*Math.PI)*.085:0;
    c.save();c.translate(x,y+drift);c.scale(1+pop,1+pop);
    if(open)glow(c,0,0,200,'#ffa40042');
    panel(c,-97,-125,194,250,37,vertical(c,-125,250,fire?['#32132bed','#3c1830ef','#1a0e27fa']:['#133995e5','#11285fec','#071539f2']),
      open?vertical(c,-125,250,metallic):'#aec9ff66',open?6:3);
    panel(c,-88,-116,176,232,29,vertical(c,-116,232,['#ffffff1c','#ffffff00','#ffb45009']),open?'#ffdf7170':'#b4d2ff3f',1.5);
    if(open){
      number(c,chars[i],0,0,196);
      if(!still&&t<.135)lens(c,-67+140*t/.135,-107,26);
    }else{
      const k=still?0:sin(t*38)*.17;
      c.rotate(k);star(c,0,0,49,'#ffd56b',5);star(c,0,-3,31,'#fff2b0',5);
    }
    c.restore();
  }
}
function machine(c,p,chars,still){
  // Marquee, chrome trim, lever and independent cylindrical reels.
  for(const direction of [-1,1]){
    c.save();c.translate(800,0);c.scale(direction,1);
    const dx=still?0:sin(p*9)*93*(1-step(p,.85,1));
    poly(c,[[675,60],[690,70],[dx+205,790],[dx-180,790]],vertical(c,60,730,['#abdeff52','#3370f200']));
    lens(c,677,63,29,'#80cfff');
    c.restore();
  }
  const lever=still?0:ease(step(p,0,.065))-ease(step(p,.07,.155));
  dot(c,1327,485,67,vertical(c,417,134,metallic));dot(c,1327,485,54,'#031943');
  const y=277+lever*286;
  line(c,1338,485,1401,y,'#331e29',30);line(c,1339,485,1402,y,'#ffa43a',23);
  line(c,1340,485,1403,y,'#fff6b8',8);
  const ball=grad(c.createRadialGradient(1385,y-20,1,1401,y,49),['#fff2ce','#ff655b','#ec1336','#570627']);
  dot(c,1401,y,49,ball);lens(c,1383,y-21,13);
  panel(c,257,236,1086,422,83,'#070d24');
  panel(c,259,203,1082,432,82,vertical(c,203,432,metallic),'#522514',6);
  panel(c,270,214,1060,408,73,vertical(c,214,408,['#3d89ff','#124dc3','#072478','#030e37','#11275f']),'#02134d',5);
  panel(c,311,257,978,321,42,vertical(c,257,321,['#021238','#071845','#2456b6']),vertical(c,257,321,metallic),10);
  for(let i=0;i<21;i++){
    for(let row=0;row<2;row++){
      const x=360+i*44,y=236+row*365;
      const lit=still||p>.86||sin(i*.67-p*52+row*3)>-.14;
      dot(c,x,y,10,'#a8792f');dot(c,x,y,8,lit?'#fffbd5':'#e69733');
      if(lit)glow(c,x,y,23,'#ffe780b0');
    }
  }
  for(let i=0;i<4;i++){
    const cx=800+(i-1.5)*231,cy=418;
    const t=p-stops[i],stop=t>=0&&chars;
    panel(c,cx-111,278,222,279,24,'#0b1236','#031236',4);c.save();
    panel(c,cx-106,281,212,273,20,horizontal(c,cx-106,212,['#cfaa61','#fff8dc','#fffdf4','#ffedb5','#d1ad61']));
    c.clip();
    // Digits on the in-flight surface are decorative and never used as a result.
    if(!still&&t<0&&chars){
      const theta=min(-t*79,(-t)*(-t)*1200);
      const n=Math.floor(theta/1.26);
      for(let j=n-1;j<=n+2;j++){
        const a=j*1.26-theta;
        if(abs(a)>1.57)continue;
        c.save();c.translate(cx,cy+202*sin(a));c.scale(1,max(.03,cos(a)));
        if(j===0)star(c,0,0,60,'#d38713',5);
        else number(c,(j*7+i*3)%10,0,0,227,true);
        c.restore();
      }
    }else if(stop){
      const bump=!still&&t<.065?sin(t/.065*Math.PI)*8:0;
      number(c,chars[i],cx,cy+bump,232,true);
    }else star(c,cx,cy,62,'#be6c17',5);
    rect(c,cx-107,281,214,273,vertical(c,281,273,['#321d10ad','#70330019','#ffffff00','#ffffff00','#6f270007','#311607ae']));
    rect(c,cx-107,315,214,29,vertical(c,315,29,['#ffffff40','#ffffff00']));
    c.restore();
    if(stop&&!still&&t<.165)lens(c,cx,277,49*(1-t/.165)+2);
  }
  for(const sign of [-1,1]){
    c.save();c.translate(800+sign*501,418);c.scale(sign,1);
    poly(c,[[23,-26],[23,26],[-15,0]],vertical(c,-26,52,metallic));c.restore();
  }
  if(!still&&chars&&p>.749){
    for(let i=0;i<105;i++){
      const t=step(p,.75,.986),s=i%2?1:-1,k=(hash(18+i)+.5);
      const x=800+s*(495-t*375*(hash(541+i)-.2));
      const y=536-t*1324*k+1660*t*t;
      c.save();c.translate(x,y);c.rotate(i+13*t);c.globalAlpha=1-step(t,.75,1);
      rect(c,-5,-9,10,18*sin(i+28*t),['#ffcd56','#ff5965','#7fd9ff'][i%3]);c.restore();
    }
  }
  lens(c,345,207,36);lens(c,1261,625,27);
}


function scene(c,theme,chars,progress,reduced){
  c.save();
  if(theme==='machine')machine(c,progress,chars,reduced);
  else{
    const fire=theme==='geluksvuur';
    // Freeze key art in reduced-motion mode and when the result is held.
    if(fire)firepit(c,reduced?1:progress);
    else fireworks(c,reduced?1:progress);
    lightFrames(c,progress,chars,fire,reduced);
  }
  c.restore();
}

function prefersQuiet(){
  return typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
export default function Onthulling({theme='vuurwerk',ticket,startedAt,duration=12000,prize='',image,winner='',reducedMotion=false}){
  const activeTheme=Object.hasOwn(labels,theme)?theme:'vuurwerk';
  const start=Number(startedAt);
  const total=Number(duration)>0&&Number.isFinite(Number(duration))?Number(duration):12000;
  const chars=/^\d{4}$/.test(String(ticket))&&String(ticket)!=='0000'?String(ticket):null;
  const live=!!chars&&Number.isFinite(start)&&start>0;
  const key=activeTheme+':'+start+':'+total+':'+chars;
  const board=useRef(null);
  const [stamp,setStamp]=useState(null);
  const [fallback,setFallback]=useState(false);
  const [imageError,setImageError]=useState(null);
  const ready=live&&stamp===key;
  const title=String(prize||'').trim();
  const name=String(winner||'').trim();
  const picture=typeof image==='string'&&image.startsWith('data:image/png;base64,')&&image!==imageError;
  useEffect(()=>{
    const canvas=board.current,ctx=canvas?.getContext('2d',{alpha:false});
    const base=document.createElement('canvas'),background=base.getContext('2d',{alpha:false});
    const quiet=Boolean(reducedMotion||prefersQuiet());
    let raf=0,timer=0,dead=false,last=-1,readySet=false;
    const paint=force=>{
      if(dead)return;
      const progress=live?clip((Date.now()-start)/total):0;
      const held=progress>=1;
      if(!force&&last>=0&&!held&&progress>0&&(progress-last)*total<31)return;
      if(ctx&&background){
        ctx.setTransform(1,0,0,1,0,0);
        ctx.drawImage(base,0,0);
        ctx.setTransform(canvas.width/1600,0,0,canvas.height/900,0,0);
        scene(ctx,activeTheme,live?chars:null,progress,quiet||held||!live);
      }
      last=progress;
      const final=progress>=stops[3];
      if(final!==readySet){
        readySet=final;setStamp(final?key:null);
      }
    };
    const refresh=()=>{
      if(dead)return;
      cancelAnimationFrame(raf);clearTimeout(timer);paint(false);
      if(!live||last>=1)return;
      const now=Date.now();
      if(now<start||quiet||!ctx||!background){
        const next=[0,...stops,1].find(marker=>start+marker*total>now);
        timer=window.setTimeout(refresh,max(16,(next===undefined?start+total:start+next*total)-now+4));
      }else raf=requestAnimationFrame(refresh);
    };
    const size=()=>{
      if(dead)return;
      const pixelWidth=min(1920,max(480,Math.round(canvas.clientWidth*min(window.devicePixelRatio||1,2))));
      if(ctx&&background){
        canvas.width=base.width=pixelWidth;
        canvas.height=base.height=Math.round(pixelWidth*9/16);
        background.setTransform(base.width/1600,0,0,base.height/900,0,0);backdrop(background,activeTheme);
      }else setFallback(true);
      paint(true);
    };
    size();refresh();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(size):null;
    observer?.observe(canvas);
    document.fonts?.ready?.then(()=>{if(!dead)paint(true)});
    document.addEventListener('visibilitychange',refresh);
    return ()=>{dead=true;cancelAnimationFrame(raf);clearTimeout(timer);observer?.disconnect();document.removeEventListener('visibilitychange',refresh)};
  },[activeTheme,chars,key,live,reducedMotion,start,total]);
  const result=ready?'Winnend lot '+chars+(name?' · '+name:''):'';
  return <section className="v4lt" data-effect={activeTheme} role="group" aria-label={labels[activeTheme]}>
    <canvas key={key} ref={board} aria-hidden="true"/>
    <img className="v4lt-brand" src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/>
    <div className="v4lt-heading">
      <span>{ready?'Winnend lot':live?'Loting':'Lotnummer'}</span>
      <strong>{labels[activeTheme]}</strong>
    </div>
    <div className="v4lt-readout" role="status" aria-atomic="true">{result}</div>
    {fallback&&<div className="v4lt-fallback" aria-hidden="true">{ready?chars:'✦ ✦ ✦ ✦'}</div>}
    {(title||picture||name&&ready)&&<div className="v4lt-caption">
      {picture&&<img className="v4lt-prize" src={image} alt="" onError={()=>setImageError(image)}/>}
      <div>
        <span>{ready?(name?'Gefeliciteerd, '+name+'!':'Gefeliciteerd!'):'Je speelt voor'}</span>
        {title&&<strong style={{fontSize:(title.length>42?'2.6':title.length>26?'3':'3.55')+'cqw'}}>{title}</strong>}
      </div>
    </div>}
  </section>;
}
