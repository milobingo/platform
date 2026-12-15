/* V22 • Duindorp Live. Four seekable 3D contraptions. Metres, +Y up, +Z audience.
   The server owns the draw. Each seed turns a confirmed result into a complete
   mechanical performance with a matching finish and scores, even after a seek. */
(()=>{
'use strict';
const T=THREE, games=globalThis.VGames||(globalThis.VGames={});
const {PI,min,max,sin,cos,sqrt,floor,abs}=Math, tau=2*PI;
const clamp=x=>max(0,min(1,x)), smooth=x=>(x=clamp(x),x*x*(3-2*x));
const V=(...a)=>new T.Vector3(...a);
const rng=s=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
function shuffle(a,r){for(let i=a.length-1;i>0;i--){let j=floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function show(frame,hits){frame.hits=hits.sort((a,b)=>a-b);return frame}
function kit({root,colors,players,label,seed}){
 const n=players.length, rand=rng(seed^0x782c2af9),geo=new Map();
 function geometry(key,fn){if(!geo.has(key))geo.set(key,fn());return geo.get(key)}
 const P=(color,metalness=.48,roughness=.24,emissive=0)=>new T.MeshStandardMaterial({color,metalness,roughness,emissive});
 const L=color=>new T.MeshBasicMaterial({color});
 const navy=P(0x10266d,.41,.26,0x020b32), blue=P(0x1254bf,.48,.29,0x001d53), night=P(0x050c2b,.41,.32,0x01031a),
 gold=P(0xffbf55,.76,.2,0x391601),pale=P(0xffdf8b,.65,.22,0x46300b),brass=P(0xbc6c25,.75,.3,0x290d00),
 steel=P(0x7286b2,.8,.24,0x0b102b),white=L(0xfff5cc),ice=L(0xa6efff),amber=L(0xffb735),mint=L(0x6fffdb);
 const tint=players.map((_,i)=>L(colors[i])), enamel=players.map((_,i)=>P(colors[i],.26,.19,new T.Color(colors[i]).multiplyScalar(.1)));
 const dark=players.map((_,i)=>P(new T.Color(colors[i]).multiplyScalar(.27),.47,.31,new T.Color(colors[i]).multiplyScalar(.047)));
 function at(p,o,x=0,y=0,z=0){o.position.set(x,y,z);p.add(o);return o}
 function group(p,...xyz){return at(p,new T.Group(),...xyz)}
 function mesh(p,g,m,...xyz){return at(p,new T.Mesh(g,m),...xyz)}
 function text(p,tx,w,h,x,y,z,c=0xfff6d2){return at(p,label(String(tx),w,h,c,null),x,y,z)}
 function box(p,m,w,h,d,...xyz){const a=mesh(p,geometry('b',()=>new T.BoxGeometry()),m,...xyz);a.scale.set(w,h,d);return a}
 function block(p,m,w,h,d,x=0,y=0,z=0,b=.028){
  const g=geometry(['k',w,h,d,b].join(),()=>{
   const S=new T.Shape(),u=w/2-b,v=h/2-b,k=min(b*1.6,u*.67,v*.72);
   S.moveTo(-u+k,-v);for(let pt of [[u-k,-v],[u,-v+k],[u,v-k],[u-k,v],[-u+k,v],[-u,v-k],[-u,-v+k]])S.lineTo(...pt);
   S.closePath();const e=new T.ExtrudeGeometry(S,{bevelEnabled:true,bevelSegments:1,depth:d-b*2,steps:1,bevelSize:b,bevelThickness:b});
   e.translate(0,0,b-d/2);e.clearGroups();return e;
  });return mesh(p,g,m,x,y,z);
 }
 function orb(p,m,r,x=0,y=0,z=0,k=12){const a=mesh(p,geometry('s'+k,()=>new T.SphereGeometry(1,k,max(5,floor(k*.62)))),m,x,y,z);a.scale.setScalar(r);return a}
 function disk(p,m,r,h,x=0,y=0,z=0,s=28){
  const a=mesh(p,geometry('d'+s,()=>new T.CylinderGeometry(1,1,1,s)),m,x,y,z);a.scale.set(r,h,r);return a
 }
 function ring(p,m,r,w,...xyz){return mesh(p,geometry('r'+r+'x'+w,()=>new T.TorusGeometry(r,w,6,36)),m,...xyz)}
 function rod(p,m,r,a,b){let v=b.clone().sub(a);const o=disk(p,m,r,v.length(),...a.clone().lerp(b,.5).toArray(),8);
  o.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return o}
 function star(p,m,r,...xyz){
  const g=geometry('star',()=>{let verts=[],idx=[];for(let i=0;i<10;i++){let a=tau*i/10,k=i%2?.475:1;verts.push(-sin(a)*k,cos(a)*k,0);idx.push(i,(i+1)%10,10)}
   verts.push(0,0,.32);let G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(verts,3));G.setIndex(idx);G=G.toNonIndexed();G.computeVertexNormals();return G});
  const o=mesh(p,g,m,...xyz);o.scale.setScalar(r);return o;
 }
 // Bake stationary parts per material in local space, preserving display labels.
 function batch(base){
  const bins=new Map(),normal=new T.Matrix3(),v=V(),removed=[];
  base.updateWorldMatrix(true,true);const inv=base.matrixWorld.clone().invert();
  base.traverse(o=>{
   if(!o.isMesh||o.material.map||o.geometry.type==='PlaneGeometry')return;
   const g=o.geometry,ps=g.attributes.position,ns=g.attributes.normal;if(!ns)return;
   let b=bins.get(o.material);if(!b)bins.set(o.material,b={p:[],n:[],i:[]});
   let k0=b.p.length/3,mat=inv.clone().multiply(o.matrixWorld);normal.getNormalMatrix(mat);
   for(let j=0;j<ps.count;j++){v.fromBufferAttribute(ps,j).applyMatrix4(mat);b.p.push(v.x,v.y,v.z);v.fromBufferAttribute(ns,j).applyNormalMatrix(normal);b.n.push(v.x,v.y,v.z)}
   if(g.index)for(const idx of g.index.array)b.i.push(k0+idx);else for(let j=0;j<ps.count;j++)b.i.push(k0+j);
   removed.push(o)
  });
  for(const o of removed)o.removeFromParent();
  for(let [m,b] of bins){
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));g.setIndex(b.i);mesh(base,g,m);
  }
  function clean(o){for(const c of o.children.slice())if(c.isGroup){clean(c);if(!c.children.length)c.removeFromParent()}}
  clean(base);
 }
 const fixed=group(root);
 function plinth(){
  for(const [w,h,d,y,m] of [[5.23,.116,1.94,.058,navy],[5.16,.037,1.89,.093,pale],[5.08,.055,1.84,.142,brass],[5.04,.024,1.81,.171,white],[4.98,.09,1.76,.228,navy],[5.04,.036,1.79,.277,gold]]){
   block(fixed,m,w,h,d,0,y,0,min(.018,h*.26));
  }
  for(const s of [-1,1])for(let i=0;i<9;i++)box(fixed,i%2?amber:ice,.125,.024,.016,s*(.63+i*.2),.225,.885);
  for(let j=-1;j<2;j++)star(fixed,pale,j?.066:.091,j*.19,.178,.951);
 }
 function marquee(title,w,y,z){
  const a=group(fixed,0,y,z);
  block(a,gold,w,.373,.21);block(a,night,w-.066,.316,.145,0,0,.059);
  text(a,title,w-.85,.191,0,.004,.137);
  for(let s of [-1,1]){
   star(a,pale,.134,s*(w/2-.224),0,.136);
   for(let i=0;i<5;i++){
    box(a,i%2?gold:white,.084,.043,.115,s*(w/2+.116+i*.135),0,-.045);
   }
  }
 }
 return{root,n,players,colors,rand,fixed,group,mesh,text,box,block,orb,disk,ring,rod,star,batch,plinth,marquee,navy,blue,night,gold,pale,brass,steel,white,ice,amber,mint,tint,enamel,dark,P,L};
}
// Each carriage travels five lengths along a private two-rail channel. Speed
// varies between turns and along each open section. All lengths are monotonic.
games.race=function(opt){
 const {root,n,players,rand,fixed,group,text,box,block,orb,disk,ring,rod,star,batch,plinth,marquee,navy,blue,night,gold,pale,brass,steel,white,ice,amber,mint,tint,enamel,dark}=kit(opt);
 const {winner,duration}=opt,hits=[];
 const pitch=2.58/n, radius=min(.345,.406*pitch), left=-1.688+radius+.027,right=2.027,dist=right-left;
 plinth();
 block(fixed,brass,5.044,2.875,.22,0,1.75,-.53,.042);
 block(fixed,night,4.992,2.817,.2,0,1.752,-.48,.04);
 marquee('BINGOBALLENRACE',3.24,3.319,-.31);
 for(let s of [-1,1]){
  const x=s*2.502;
  block(fixed,navy,.201,2.96,.413,x,1.755,-.16,.03);
  for(let d of [-1,1])box(fixed,gold,.024,2.796,.04,x+d*.073,1.75,.045);
  for(let j=0;j<18;j++)orb(fixed,j%3===0?white:amber,.031,x,.434+j*.155,.059,8);
  for(let j=0;j<3;j++)block(fixed,j===1?navy:gold,.266,.085,.467,x,.334+j*.079,-.139,.014);
  orb(fixed,gold,.102,x,3.246,-.15);
  rod(fixed,gold,.052,V(x,.313,.729),V(x,1.28,-.109));
 }
 for(let side of [-1,1]){
  let x=side<0?left:right;
  for(let i=0;i<36;i++)for(let j=0;j<2;j++)box(fixed,(i+j)%2?white:night,.058,.072,.037,x+(j-.5)*.057,.487+i*.0716,-.33);
  for(let d of [-1,1])box(fixed,side>0?amber:ice,.011,2.58,.036,x+d*.069,1.746,-.326);
 }
 const stations=[];
 for(let j=0;j<5;j++){
  const x=(j-2)*.632;
  block(fixed,gold,.543,.147,.233,x,.355,.49,.014);
  block(fixed,night,.495,.12,.233,x,.355,.516,.01);
  stations.push(box(root,ice,.408,.051,.035,x,.351,.642));
 }
 const runners=[];
 const heats=shuffle(players.map((_,i)=>i),rand),chaser=heats.find(i=>i!==winner);
 for(let i=0;i<n;i++){
  const y=1.752+(n/2-.5-i)*pitch, r=radius, z=-.21+r*1.08;
  const railY=y-r-.007;
  block(fixed,dark[i],3.382,pitch-.02,.044,.252,y,-.352,.009);
  if(pitch>.4){
   for(let s of [-1,1]){
    const level=y+s*pitch*.381;
    box(fixed,navy,3.396,.061,.025,.253,level,-.321);
    box(fixed,tint[i],3.378,.011,.014,.253,level,-.303);
    for(let j=0;j<21;j++)box(fixed,j%5===0?amber:steel,.028,.018,.017,-1.34+.158*j,level+s*.047,-.31);
   }
  }
  const chevrons=group(root,.252,y,-.295);
  for(let j=0;j<9;j++){
   const x=(j-4)*.371;
   const span=min(pitch*.255,.151);
   for(let d of [-1,1])box(chevrons,j%2?steel:navy,span*1.52,span*.223,.017,x,d*span*.391,0).rotation.z=-d*.553;
  }
  batch(chevrons);
  block(fixed,navy,.722,min(.43,pitch-.012),.209,-2.047,y,-.11,.011);
  box(fixed,tint[i],.025,min(.37,pitch*.78),.028,-2.361,y,.008);
  text(fixed,players[i],.541,min(.184,pitch*.645),-2.013,y,.01);
  box(fixed,night,4.047,min(.067,pitch*.092),r*1.69,.314,railY-.032,z);
  for(let d of [-1,1]){
   rod(fixed,gold,.013,V(-1.699,railY,z+d*r*.68),V(2.366,railY,z+d*r*.68));
   box(fixed,d<0?steel:tint[i],4.071,.012,.014,.327,railY-.027,z+d*r*.857);
  }
  block(fixed,dark[i],.239,min(.44,pitch-.017),.16,2.269,y,-.181,.012);
  star(fixed,pale,min(.088,pitch*.385),2.269,y,-.096);
  const ball=group(root,left,y,z),shell=group(ball);
  orb(shell,enamel[i],r,0,0,0,30);
  for(let d of [-1,1])ring(shell,pale,.908*r,.024*r,0,d*.41*r,0).rotation.x=PI*.5;
  disk(ball,night,.686*r,.291*r,0,0,.865*r,32).rotation.x=PI*.5;
  ring(ball,pale,.653*r,.049*r,0,0,.992*r);
  disk(ball,white,.608*r,.062*r,0,0,1.012*r,32).rotation.x=PI*.5;
  text(ball,i+1,.977*r,.818*r,0,0,1.055*r,0x061138);
  const tail=box(root,tint[i],.012,.013,.024,0,y,-.254);
  const lamp=orb(root,mint,min(.087,r*.76),2.269,y,-.015);
  const winnerBar=box(root,mint,.688,.022,.025,-2.047,y-min(.189,pitch*.436),.022);
  const turns=[0];for(let j=1;j<5;j++)turns.push(j/5+(rand()-.5)*.112);
  turns.push(i===winner?1:1+(i===chaser?.013+.012*rand():.034+.074*rand()));
  const phase=Array.from({length:5},()=>tau*rand());
  const start=.031,runTime=.954;
  for(let j=1;j<=5;j++){const h=duration*(start+turns[j]*runTime);if(h<=duration&&turns[j]<=1)hits.push(h)}
  runners.push({ball,shell,lamp,tail,chevrons,winnerBar,turns,phase});
 }
 batch(fixed);
 const run=show(t=>{
  const u=clamp((t/duration-.031)/.954),scores=[],progress=[];
  for(let i=0;i<n;i++){
   const {ball,shell,lamp,tail,chevrons,winnerBar,turns,phase}=runners[i];
   let k=0;while(k<4&&u>=turns[k+1])k++;
   let v=clamp((u-turns[k])/(turns[k+1]-turns[k]));
   const h=phase[k],q=tau*v;
   // Continuing roll with moderated deceleration into the spring bumpers.
   const f=v+.40*(sin(q+h)-sin(h))/tau+.20*sin(2*q)/(2*tau)-.27*sin(q)/tau;
   const x=left+dist*(k%2?1-f:f);
   ball.position.x=x;shell.rotation.z=-(x-left)/radius;
   chevrons.rotation.z=PI*(k%2);chevrons.position.x=.252+(k%2?-1:1)*.056*sin(t*5);
   winnerBar.visible=i===winner&&u>=1;
   const trailStart=k%2?right:left;
   tail.position.x=(x+trailStart)*.5;tail.scale.x=max(.001,abs(x-trailStart));tail.visible=abs(x-trailStart)>.025;
   lamp.visible=(i===winner&&u>=1)||(k>0&&v<.094&&k%2===1);
   progress.push(k+f);scores.push(floor((k+f)*20+1e-8));
  }
  const front=progress.indexOf(max(...progress)),leg=min(5,1+floor(progress[front]));
  for(let j=0;j<5;j++)stations[j].visible=j<leg;
  let status=t<.031*duration?'Klaar voor de start':u>=1?'Als eerste over de finish':leg===5?'Eindsprint naar de finish':'Lengte '+leg+' van 5';
  return {scores,status};
 },hits.concat(duration*.031));
 run(0);return run;
};
// The last lift can break a tie. A dropped brick either lands on the stack
// or tips towards the return chute. Motion uses time-of-flight, not frame count.
games.stack=function(opt){
 const {root,n,players,rand,fixed,group,text,box,block,orb,disk,ring,rod,star,batch,plinth,marquee,navy,blue,night,gold,pale,brass,steel,white,ice,amber,mint,tint,enamel,dark}=kit(opt);
 const {winner,duration}=opt,hits=[];
 const rounds=14,step=duration/rounds,runner=shuffle(players.map((_,i)=>i),rand).find(i=>i!==winner);
 const pitch=4.716/n,W=min(1.055,pitch*.68),H=.176,foot=.527,top=2.776,depth=.353,rows=[];
 plinth();
 block(fixed,night,4.935,2.788,.24,0,1.725,-.618,.058);
 block(fixed,gold,5.107,.194,.45,0,3.027,-.17);
 block(fixed,navy,5.13,.127,.451,0,3.021,-.141);
 box(fixed,white,4.918,.016,.028,0,3.016,.087);
 marquee('STAPELSTRIJD',3.007,3.311,-.212);
 for(let s of [-1,1]){
  const x=s*2.453;
  disk(fixed,navy,.115,2.666,x,1.632,-.37);
  for(let j=0;j<5;j++)disk(fixed,[brass,pale,blue,amber,gold][j],.148,.06,x,.337+.059*j,-.37);
  for(let d of [-1,1])rod(fixed,pale,.013,V(x+d*.069,.585,-.285),V(x+d*.069,2.92,-.285));
  for(let j=0;j<12;j++)orb(fixed,j%2?white:ice,.025,x,.683+j*H,-.257,8);
  disk(fixed,gold,.152,.113,x,2.909,-.355);
  orb(fixed,gold,.132,x,3.189,-.266);
  ring(fixed,pale,.177,.015,x,3.19,-.25);
  star(fixed,white,.099,x,3.19,-.12);
 }
 for(let i=0;i<n;i++){
  const x=(i-(n-1)/2)*pitch;
  const cell=group(fixed,x,0,0);
  block(cell,dark[i],pitch-.076,2.466,.161,0,1.704,-.418);
  for(let s of [-1,1]){
   const edge=s*(pitch*.5-.045);
   rod(cell,gold,.021,V(edge,.492,-.301),V(edge,2.91,-.301));
   for(let j=0;j<13;j++){
    box(cell,j%4===0?pale:steel,pitch*.097,.016,.043,edge*.84,foot+j*H,-.321);
    box(cell,j%4===0?amber:tint[i],.021,.08,.04,edge,.616+j*H,-.294);
   }
   for(let j=0;j<3;j++)box(cell,tint[i],.144,.02,.031,s*.065,1.41+j*.108,-.329).rotation.z=-s*.555;
  }
  block(cell,gold,pitch-.027,.259,1.286,0,.397,.077,.02);
  block(cell,navy,pitch-.071,.22,1.289,0,.398,.092,.018);
  block(cell,dark[i],pitch-.108,.18,.036,0,.403,.748,.01);
  box(cell,tint[i],pitch-.15,.016,.022,0,.331,.767);
  text(cell,players[i],min(pitch-.204,1.053),.132,0,.412,.772);
  block(cell,night,pitch-.024,.036,.513,0,.318,.907,.008);
  box(cell,brass,pitch-.035,.106,.066,0,.34,1.152);
  box(cell,amber,pitch-.044,.014,.078,0,.389,1.152);
  for(let d of [-1,1])box(cell,gold,.046,.078,.547,d*(pitch/2-.022),.352,.9);
  // Telescoping brass claws on a front gantry.
  const carriage=group(root,x,0,0),grips=[];
  block(carriage,blue,W*.68,.156,.284,0,2.992,.025,.021);
  box(carriage,gold,W*.71,.033,.297,0,2.951,.033);
  for(let d of [-1,1]){
   disk(carriage,pale,.049,.043,d*W*.257,3.002,.173,14).rotation.x=.5*PI;
   const claw=group(carriage,d*W*.245,2.913,.127);
   box(claw,steel,.047,.145,.05,0,-.041,0);
   box(claw,pale,.088,.049,.059,-d*.017,-.089,.019);
   grips.push(claw);
  }
  orb(carriage,tint[i],.052,0,2.999,.208);
  const win=group(root,x,0,0);
  for(let s of [-1,1])box(win,mint,.03,2.382,.056,s*(pitch*.5-.046),1.713,-.26);
  const successes=i===winner?11:i===runner?10:7+floor(rand()*4);
  const final=i===winner?1:i===runner?0:floor(rand()*2);
  const orders=shuffle(Array.from({length:rounds-1},(_,j)=>+(j<successes-final)),rand).concat(final);
  let count=0;const actions=[];
  for(let j=0;j<rounds;j++){
   const hit=orders[j],mid=foot+H*(count+.5),endX=x+(rand()-.5)*W*.089;
   const tile=group(root,x,top,0);
   block(tile,enamel[i],W,H-.003,depth,0,0,0,.022);
   block(tile,dark[i],W-.077,H-.051,.032,0,0,.172,.011);
   for(let s of [-1,1])box(tile,pale,.028,.111,.023,s*(W*.5-.057),0,.19);
   star(tile,pale,.062,0,0,.192);
   batch(tile);
   const shift=.033*rand(),release=.524+shift,landing=release+sqrt(2*(top-mid)/5.3)/step;
   const phase=rand()*tau;
   hits.push((j+(hit?landing:.94))*step);
   actions.push({mid,endX,hit,release,landing,phase,tile,count});
   count+=hit;
  }
  rows.push({x,carriage,grips,actions,win,count});
 }
 batch(fixed);
 const run=show(t=>{
  const u=clamp(t/duration)*rounds,round=min(rounds-1,floor(u)),v=u-round;
  const scores=rows.map(({x,carriage,grips,actions,win,count},i)=>{
   const a=actions[round],load=smooth(v/.114),drop=smooth((v-a.release+.099)/.091);
   const sway=sin((v*1.65)*tau+a.phase)*min(.211,(pitch-W)*.413);
   const px=x+sway*(1-smooth((v-.321)/.191))+(a.endX-x)*smooth((v-.301)/.208);
   carriage.position.set(px,0,.177*(a.hit?0:smooth((v-.244)/.29)));
   for(let j=0;j<2;j++)grips[j].rotation.z=(j?1:-1)*.988*(drop-smooth((v-.848)/.128));
   win.visible=i===winner&&u>=rounds-.026;
   for(let j=0;j<rounds;j++){
    const {tile,hit,endX,mid,release,landing}=actions[j];
    tile.visible=j<round?!!hit:j===round&&(hit||v<.976);
    tile.scale.setScalar(j===round?max(.001,load):1);
    tile.position.set(endX,mid,0);tile.rotation.set(0,0,0);
    if(j!==round)continue;
    if(v<release){
     tile.position.set(px,top,carriage.position.z);
    }else if(hit){
     const f=clamp((v-release)/(landing-release)),bounce=clamp((v-landing)*step/.203);
     tile.position.y=top-(top-mid)*f*f+.029*sin(bounce*PI);
    }else{
     const f=clamp((v-release)/(.948-release)),tip=smooth(f/.462);
     tile.position.set(endX,top-(top-.392)*f*f,.177+.728*tip);
     tile.rotation.x=PI*1.777*smooth(f);
     tile.rotation.z=.052*sin(tau*f);
     tile.scale.setScalar(max(.001,1-smooth((f-.824)/.176)));
    }
   }
   return a.count+(a.hit&&v>=a.landing?1:0)
  });
  return {scores,status:round===rounds-1?'Laatste blok':('Blok '+(round+1)+' van '+rounds)};
 },hits);
 run(0);return run;
};
// V22 · de laatste duw. At the two rain showers every table sends two
// and three coins over the edge. Gaps are visible and close only on a miss.
// All players have an identical total before the suspended last coin.
// Neither random direction, lane lighting nor impacts encode the winner.
games.pusher=function(opt){
 const {root,n,players,rand,fixed,group,text,box,block,orb,disk,ring,rod,star,batch,plinth,marquee,navy,blue,night,gold,pale,brass,steel,white,ice,amber,mint,tint,enamel,dark,P}=kit(opt);
 const {winner,duration}=opt,hits=[];
 const timing=[];
 function wave(start,end,num,bonus){
  for(let i=0;i<num;i++)timing.push({start:duration*(start+(end-start)*i/num),len:duration*(end-start)/num,count:1});
  if(bonus) timing.push({start:duration*end,len:duration*(bonus.at-end),count:bonus.count});
 }
 wave(0,.307,6,{at:.38,count:2});wave(.38,.621,5,{at:.7,count:3});
 wave(.7,.908,4);wave(.908,1,1);
 const rounds=timing.length,edgeTime=duration-1.5,finish=duration-.375;
 const lap=shuffle(players.map((_,i)=>i),rand);
 const offsetA=floor(rand()*6),offsetB=floor(rand()*5),offsetC=floor(rand()*4);
 const gapsA=[0,2,3].slice(0,1+floor(rand()*3)),gapsB=[0,3,1].slice(0,1+floor(rand()*3));
 // The gap positions rotate per lane. A lead can switch after every stroke.
 function success(i,j){
  let k=lap.indexOf(i);
  if(j<6)return !gapsA.includes((j+offsetA+k*5)%6);
  if(j>=7&&j<12)return !gapsB.includes((j-7+offsetB+k*3)%5);
  if(j>=13&&j<17)return (j-13+offsetC+k)%4!==0;
  return true;
 }
 const pitch=4.698/n,W=pitch-.087,dx=min(.289,(W-.032)/5),dz=.222,r=.098,tilt=.363;
 const channels=[],coinGold=P(0xffbe38,.735,.183,0x522506),face=P(0xffdd77,.63,.187,0x593001);
 plinth();
 block(fixed,night,4.981,2.824,.231,0,1.732,-.83,.043);
 block(fixed,gold,5.156,.267,.596,0,2.982,-.663,.04);
 block(fixed,blue,5.099,.203,.622,0,2.977,-.645,.03);
 const chase=Array.from({length:39},(_,j)=>{
  orb(fixed,brass,.031,(j-19)*.124,2.987,-.33,8);
  return orb(root,j%2?white:amber,.031,(j-19)*.124,2.987,-.313,8)
 });
 // Four physical plaques turn the game into acts. All are present when
 // export.cjs enumerates geometry and only transforms change on the clock.
 const legends=['MUNTSCHUIVER','DUBBELE DUW','MUNTENREGEN','LAATSTE DUW'];
 const signs=legends.map(tx=>text(root,tx,2.225,.201,0,3.319,-.472));
 const spinners=[];
 for(const side of [-1,1]){
  const g=group(root,side*1.944,3.316,-.431);
  disk(g,night,.201,.054).rotation.x=.5*PI;
  ring(g,gold,.188,.021,0,0,.022);
  star(g,white,.138,0,0,.041);
  spinners.push(g);
 }
 marquee(' ',3.11,3.319,-.612);
 for(let s of [-1,1]){
  const x=s*2.444;
  disk(fixed,gold,.122,2.624,x,1.602,-.47);
  disk(fixed,blue,.129,2.36,x,1.613,-.47);
  for(let j=0;j<17;j++)orb(fixed,j%2?ice:amber,.031,x,.534+j*.142,-.344,9);
  for(let y of [.467,2.8])disk(fixed,pale,.163,.114,x,y,-.47);
  rod(fixed,gold,.058,V(x,.367,.911),V(x,1.423,-.44));
  rod(fixed,steel,.025,V(x,.352,.705),V(x,1.264,-.44));
  star(fixed,pale,.17,x,3.215,-.569);
 }
 function coin(parent,hero=false){
  const c=group(parent);
  disk(c,coinGold,r,.045,0,0,0,22);
  disk(c,hero?night:brass,r*.815,.009,0,.022,0,22);
  if(hero){
   ring(c,white,r*.87,.007,0,.023,0).rotation.x=-PI/2;
   star(c,white,r*.68,0,.031,0).rotation.x=-PI/2;
  }
  else star(c,face,r*.688,0,.028,0).rotation.x=-PI/2;
  return c
 }
 const digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
 function digit(x){
  const part=group(root,x,2.653,-.478),lights=[];
  [[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]].forEach(([u,v])=>{
   const x0=u*.061,y0=v*.108,o=box(part,white,u?.021:.099,u?.079:.021,.021,x0,y0,0);
   lights.push(o);
  });
  return value=>lights.forEach((o,j)=>o.visible=digits[value].includes('abcdefg'[j]))
 }
 for(let i=0;i<n;i++){
  const x=(i-(n-1)/2)*pitch;
  const lane=group(fixed,x,0,0),deck=group(lane,0,1.166,.152);
  deck.rotation.x=tilt;
  block(lane,dark[i],W,.966,.151,0,2.359,-.668,.04);
  block(lane,gold,min(.91,W-.112),.412,.101,0,2.657,-.562,.028);
  block(lane,night,min(.855,W-.161),.359,.119,0,2.657,-.555,.021);
  for(let s of [-1,1])star(lane,pale,.092,s*.296,2.65,-.487);
  const counters=[digit(x-.089),digit(x+.089)];
  box(lane,brass,W,.071,.083,0,2.302,-.571);
  box(lane,steel,W,.041,.092,0,2.309,-.56);
  for(let s of [-1,1]){
   const edge=s*(W*.5-.026);
   rod(lane,gold,.031,V(edge,.466,-.55),V(edge,2.849,-.55));
   rod(lane,tint[i],.013,V(edge,.488,-.518),V(edge,2.821,-.518));
   rod(lane,pale,.02,V(edge,.499,.837),V(edge,1.293,-.583));
   rod(lane,brass,.036,V(edge,.399,.922),V(edge,.923,.732));
  }
  block(deck,navy,W,.137,1.508,0,-.076,-.195,.021);
  box(deck,dark[i],W-.052,.021,1.429,0,-.009,-.162);
  for(let j=0;j<6;j++){
   const k=(j-2.5)*dx;
   box(deck,gold,.008,.024,1.325,k,.003,-.12);
   box(deck,tint[i],.006,.002,1.312,k,.016,-.12);
  }
  for(let s of [-1,1]){
   box(deck,gold,.034,.076,1.476,s*(W*.5-.016),.021,-.17);
   box(deck,tint[i],.019,.008,1.471,s*(W*.5-.016),.061,-.17);
  }
  block(deck,gold,W,.089,.05,0,-.056,.56,.01);
  box(deck,amber,W-.057,.023,.014,0,-.051,.586);
  // Foot trough with a recessed collection slot and a colour-coded nameplate.
  block(lane,gold,W+.05,.249,1.739,0,.402,.138,.016);
  block(lane,dark[i],W+.012,.194,1.766,0,.401,.143,.016);
  text(lane,players[i],min(W-.101,1.441),.144,0,.406,1.035);
  box(lane,night,W-.036,.028,.37,0,.536,.815);
  box(lane,tint[i],W-.081,.021,.027,0,.517,1.004);
  // A backlit chute separates loose coins from each player's cash tray.
  block(lane,night,W-.063,.272,.103,0,.703,.604,.019);
  box(lane,gold,W-.075,.026,.033,0,.588,.663);
  for(let k=0;k<5;k++){
   const bar=(k-2)*dx;
   for(let s of [-1,1])box(lane,k%2?steel:brass,.076,.021,.019,bar+s*.026,.715,.666).rotation.z=s*.65;
  }
  for(let j=0;j<9;j++)orb(lane,j%2?amber:tint[i],.016,(j-4)*(W-.19)/8,.831,.669,8);
  for(const s of [-1,1]){
   const edge=s*(W*.5-.068);
   rod(lane,gold,.024,V(edge,.59,.722),V(edge,.89,.696));
  }
  for(let j=0;j<3;j++){
   box(lane,brass,W-.016,.093,.092,0,.544+j*.112,-.43);
   box(lane,amber,W-.044,.013,.028,0,.543+j*.112,-.382);
  }
  const station=group(root,x,1.166,.152);station.rotation.x=tilt;
  const slots=Array.from({length:3},(_,k)=>{
  const slot=group(root,x,2.068,-.471);
  block(slot,navy,.201,.228,.234,0,0,0,.016);
  block(slot,gold,.176,.198,.234,0,0,.033,.021);
  disk(slot,night,.085,.039,0,0,.166).rotation.x=PI*.5;
  ring(slot,k?ice:pale,.082,.009,0,0,.186);
  const crest=star(slot,k?ice:pale,.072,0,0,.187);
  return {slot,crest};
  });
  const lamp=group(root,x,2.655,-.455);
  for(const s of [-1,1]) {
   const wing=group(lamp,s*.306,0,0);star(wing,mint,.096);
   for(let j=0;j<3;j++)box(wing,white,.055,.014,.017,s*.126,(j-1)*.063,.008).rotation.z=s*(j-1)*.241;
  }
  const cueLamps=Array.from({length:5},(_,k)=>box(root,white,.078,.018,.026,x+(k-2)*dx,1.839,-.545));
  box(lane,steel,W-.052,.064,.148,0,1.835,-.63);
  const win=group(root,x,0,0);
  for(let s of [-1,1]){
   const edge=s*(W*.5-.026);
   rod(win,mint,.022,V(edge,.55,-.482),V(edge,2.84,-.482));
   for(let j=0;j<9;j++)orb(win,white,.037,edge,.763+j*.211,-.448,8);
  }
  batch(win);
  const sparks=Array.from({length:9},(_,j)=>star(root,j%2?ice:amber,.036));
  const streaks=Array.from({length:3},()=>box(root,white,.142,.017,.024,0,.721,.683));
  const focus=ring(root,white,.124,.011,x,.935,.731);
  const blade=group(station,0,0,-.822);
  block(blade,steel,W-.084,.107,.166,0,.058,0,.018);
  box(blade,tint[i],W-.107,.026,.014,0,.068,.087);
  for(let s of [-1,1])rod(blade,brass,.027,V(s*W*.31,.06,-.068),V(s*W*.31,.06,-.398));
  const flash=box(root,mint,W-.071,.036,.027,x,.554,1.012);
  const spaces=shuffle([0,1,2,3,4],rand),counts=[5,5,5,5,5];
  // Two lanes start full, with three to seven gaps across the others.
  // The first miss always finishes a new lane before the triple shower.
  const missCols=[spaces[0],...Array.from({length:gapsA.length+gapsB.length},(_,j)=>spaces[1+j%2])];
  missCols.forEach(j=>counts[j]--);
  let score=0,previous=2;const actions=[];
  for(let j=0;j<rounds;j++){
   const full=shuffle([0,1,2,3,4].filter(k=>counts[k]===5),rand);
   const {count,start,len}=timing[j],last=j===rounds-1,good=success(i,j);
   const cols=good?full.slice(0,count):[missCols.shift()];
   const land=cols.map((_,k)=>last?finish:start+len*(.832+rand()*.026)+k*.144);
   if(last)hits.push(...(i===0?[finish]:[]));
   else if(good)hits.push(...land);
   actions.push({score,cols,good,counts:counts.slice(),previous,land});
   previous=cols[0];
   if(good)score+=count;else counts[cols[0]]++;
  }
  const pool=Array.from({length:5},()=>Array.from({length:5},()=>coin(station)));
  const next=Array.from({length:3},()=>coin(station));
  // Final coin has an enamel star. It replaces its ordinary counterpart on all
  // lanes simultaneously during the final lamp wave, before any lane can win.
  const hero=coin(station,true);
  channels.push({x,slots,blade,flash,counters,actions,pool,next,hero,lamp,win,focus,sparks,streaks,cueLamps});
 }
 batch(fixed);
 const run=show(t=>{
  t=max(0,min(t,duration));
  let round=0;
  while(round<rounds-1&&t>=timing[round+1].start)round++;
  const {start,len,count}=timing[round],v=clamp((t-start)/len),last=round===rounds-1;
  const bonus=count>1,contact=last?edgeTime:start+.637*len;
  const sign=last?3:round===6?1:round===12?2:0;
  signs.forEach((g,j)=>g.visible=j===sign);
  chase.forEach((o,j)=>{
   const hot=last?t>=edgeTime:bonus&&v>.44;
   o.scale.setScalar(.031*(hot?1:.27+.76*(.5+.5*cos((last?11:6)*t-abs(j-19)*.5))));
  });
  spinners.forEach((o,j)=>o.rotation.z=(j?1:-1)*tau*(round+smooth(v)));
  const scores=channels.map(({x,slots,blade,flash,counters,actions,pool,next,hero,lamp,win,focus,sparks,streaks,cueLamps},i)=>{
   const {score,cols,good,counts,previous,land}=actions[round];
   const drive=last?.507*smooth((v-.395)/.23):smooth((v-.423)/.285),
    back=last?0:smooth((v-.711)/.269);
   blade.position.z=-.851+dz*(drive-back);
   const fall=clamp((v-.223)/.177);
   for(let l=0;l<3;l++){
    const {slot,crest}=slots[l],c=next[l],col=cols[l]??2,vx=(col-2)*dx;
    slot.visible=l<count;
    slot.position.x=x+((l?col:previous)-2+(l?0:col-previous)*smooth(v/.215))*dx;
    slot.scale.setScalar(l?max(.001,smooth(v/.198)*(1-smooth((v-.845)/.155))):1);
    crest.rotation.z=tau*smooth((v-.196)/.245);
    c.visible=l<count&&v>.223;c.scale.setScalar(max(.001,smooth((v-.223)/.048)));
    c.position.set(vx,.025+.714*(1-fall*fall),-3*dz+dz*drive-.175*(1-fall));
    c.rotation.x=(PI/2-tilt)*(1-smooth(fall));
   }
   const won=last&&i===winner&&t>=finish;
   streaks.forEach((g,l)=>{
    g.visible=l<count&&v>.423&&v<.992;
    g.position.set(x+((cols[l]??2)-2)*dx,.738+.04*cos(v*27),.689);
    g.scale.x=.093+.062*sin(v*15);
   });
   hero.visible=false;
   for(let k=0;k<5;k++){
    const l=cols.indexOf(k);
    cueLamps[k].visible=l>=0&&v>.184&&v<.976;
    for(let j=0;j<5;j++){
     let c=pool[k][j];
     const front=l>=0&&j===4&&good;
     const dropping=front&&t>=contact&&(!last||i===winner);
     if(last&&front){c.visible=false;c=hero}
     c.visible=j<counts[k]&&(!dropping||t<land[l]);
     c.position.set((k-2)*dx,.025,(j-2+(l>=0?drive:0))*dz);
     c.scale.setScalar(1);
     c.rotation.set(0,0,0);
     if(last&&front){
      // A shared rocking motion stops just short of the brass lip.
      const sway=sin((t-contact)*9)*smooth((v-.60)/.096)*(1-smooth((t-contact+.055)/.23));
      c.rotation.x=.114*sway;c.position.z+=.003*sway;
     }
     if(dropping){
      const f=clamp((t-contact)/(land[l]-contact));
      c.position.y-=.347*f*f;
      c.position.z+=(last?.255:.137)*smooth(f);
      c.rotation.x=PI*1.41*smooth(f);
      c.scale.setScalar(max(.001,1-smooth((f-.824)/.176)));
     }
    }
   }
   const increments=good&&(!last||i===winner)?land.filter(u=>t>=u).length:0;
   const result=score+increments;
   counters[0](floor(result/10));counters[1](result%10);
   flash.visible=increments>0&&v<.99||won;
   lamp.visible=increments>0||bonus&&v<.214;
   focus.visible=last&&v>.585&&t<contact;
   focus.position.x=x+(cols[0]-2)*dx;
   focus.position.y=.995+.032*sin(t*8);
   focus.scale.setScalar(1.05+.22*sin(t*8));
   win.visible=won;
   const ag=t-land[0],x0=x+(cols[0]-2)*dx;
   for(let j=0;j<sparks.length;j++){
    const obj=sparks[j],a=PI*(j+1)/10,life=won?.39:.35,s=clamp(ag/life);
    obj.visible=increments>0&&s<1&&s>0;
    obj.scale.setScalar(max(.001,.043*sin(PI*s)));
    obj.position.set(x0+.313*cos(a)*s,.556+.481*sin(a)*4*s*(1-s),.957+.074*sin(a*4));
    obj.rotation.z=tau*s;
   }
   return result;
  });
  let status;
  if(last)status=t>=finish?'De beslissende munt!':v>.552?'Welke munt valt?':'Gelijke stand • laatste duw';
  else if(bonus)status=count===2?'Dubbele duw • twee munten':'Muntenregen • drie tegelijk';
  else if(round>=13)status='Eindsprint • duw '+(round-12)+' van 4';
  else if(round>=7)status='Tweede reeks • duw '+(round-6)+' van 5';
  else status='Eerste reeks • duw '+(round+1)+' van 6';
  return {scores,status};
 },hits);
 run(0);return run;
};
// V22 · de twaalf sloten. All stages are derived directly from show time.
// The initial order is only used to take people OUT of play, never to draw.
// A full field (128 cards) is represented by a counter and two moving dials.
// The twelve locks remain playable for a duel with just two participants.
games.midnight=function(opt){
 const {root,n,players,colors,rand,fixed,group,mesh,text,box,block,orb,disk,ring,rod,star,batch,plinth,navy,blue,night,gold,pale,brass,steel,white,ice,amber,mint,tint,enamel,dark,P}=kit(opt);
 const {winner,duration:D}=opt;
 const bell=D-1.6;
 const hits=[.062,.120,.180,.240,.304,.372,.445,.530,.635,.775,.860].map(f=>D*f).concat(bell);
 const order=shuffle(players.map((_,i)=>i),rand);
 const wi=order.indexOf(winner);
 if(wi<n-2){
  const to=n-2+floor(rand()*2);
  [order[wi],order[to]]=[order[to],order[wi]];
 }
 const stages=Array.from({length:10},(_,i)=>{
  let remain=2+Math.ceil((n-2)*(1-i/9)**2.2);
  return order.slice(n-remain).sort((a,b)=>a-b);
 });
 const final=stages[9],golden=P(0xffcc68,.74,.19,0x563208);
 function coin(p,m,r,d,x=0,y=0,z=0,k=48){
  const a=disk(p,m,r,d,x,y,z,k);a.rotation.x=PI*.5;return a;
 }
 function arc(p,m,r,w,x,y,z,a=PI){
  return mesh(p,new T.TorusGeometry(r,w,8,68,a),m,x,y,z);
 }
 function gear(p,x,y,z,r,teeth){
  const g=group(p,x,y,z);
  ring(g,gold,.822*r,.096*r);
  ring(g,brass,.715*r,.035*r);
  for(let i=0;i<teeth;i++){
   const a=tau*i/teeth,spoke=group(g);
   spoke.rotation.z=a;
   box(spoke,pale,.178*r,.198*r,.139*r,0,.919*r,0);
   if(i%3===0)box(spoke,gold,.109*r,.717*r,.112*r,0,.392*r,0);
  }
  coin(g,navy,.278*r,r*.149);
  coin(g,amber,.123*r,r*.187);
  batch(g);return g;
 }
 // Bent gilded ribs, copper edge, recessed cobalt fan and graduated arcade.
 plinth();
 for(const [r,w,z,m] of [[1.679,.045,-.222,brass],[1.619,.043,-.19,gold],[1.563,.018,-.179,white],[1.444,.089,-.213,navy],[1.334,.052,-.185,gold],[1.259,.018,-.154,ice]]){
  arc(fixed,m,r,w,0,1.598,z);
 }
 for(let j=0;j<49;j++){
  const a=j*PI/48;
  orb(fixed,j%4?amber:white,j%4?.024:.036,1.457*cos(a),1.598+1.457*sin(a),-.104,8);
 }
 block(fixed,night,2.218,1.529,.177,0,1.043,-.929,.04);
 const wheels=[],doors=[],keys=[],columns=[],racks=[];
 for(let idx=0;idx<2;idx++){
  const s=idx?1:-1, x=1.956*s;
  const tower=group(fixed,x,0,-.18);
  block(tower,brass,1.121,2.034,.402,0,1.303,0,.047);
  block(tower,navy,1.058,1.927,.34,0,1.31,.064,.043);
  block(tower,night,.96,1.842,.273,0,1.317,.164,.042);
  for(const [w,y,h,m] of [[1.235,.355,.136,gold],[1.139,.452,.093,blue],[1.173,.534,.055,white],[1.234,2.185,.106,brass],[1.264,2.249,.055,pale],[1.145,2.341,.143,blue],[.998,2.453,.079,gold],[.791,2.53,.088,night],[.603,2.607,.084,gold]]){
   block(tower,m,w,h,.523,0,y,.054,.014);
  }
  for(const sign of [-1,1]){
   let x1=sign*.494;
   disk(tower,gold,.061,1.635,x1,1.342,.358);
   disk(tower,navy,.066,1.393,x1,1.355,.359);
   for(let q=-1;q<=1;q++)rod(tower,q?gold:ice,.012,V(x1+q*.042,.676,.42),V(x1+q*.042,2.039,.42));
   for(const y of [.611,2.111])disk(tower,pale,.093,.092,x1,y,.363);
  }
  coin(tower,night,.376,.052,0,2.208,.366);
  ring(tower,pale,.369,.021,0,2.211,.398);
  wheels.push(gear(root,x,2.21,.259,.329,18));
  star(tower,golden,.187,0,2.776,.124);
  for(let j=0;j<6;j++){
   const y=.736+.188*j;
   for(let side of [-1,1]){
    box(tower,brass,.068,.107,.041,side*.341,y,.322);
    const flash=box(root,side<0?amber:ice,.051,.093,.046,x+side*.341,y,.165);
    columns.push({flash,k:idx+2*j});
   }
  }
  // Opposed hinges. Doors swing toward the viewer through clear space.
  const door=group(root,s*1.065,.297,.013);
  block(door,gold,1.051,1.471,.135,-s*.531,.742,0,.027);
  block(door,blue,.986,1.412,.113,-s*.531,.742,.056,.028);
  block(door,night,.884,1.307,.104,-s*.531,.742,.095,.023);
  for(let j=0;j<5;j++){
   const y=.218+.265*j;
   for(let u of [-1,1]){
    box(door,navy,.479,.106,.017,-s*.531+u*.211,y,.156).rotation.z=u*.491;
    box(door,brass,.479,.016,.018,-s*.531+u*.211,y+.055,.171).rotation.z=u*.491;
   }
  }
  for(const u of [-1,1]){
   const ed=-s*.531+.456*u;
   box(door,pale,.027,1.304,.046,ed,.743,.168);
   box(door,amber,.01,1.301,.014,ed,.743,.201);
   for(let j=0;j<6;j++)orb(door,gold,.022,ed,.159+j*.23,.221,8);
  }
  const lock=group(door,-s*.531,.733,.219);
  coin(lock,brass,.273,.056);ring(lock,gold,.258,.026,0,0,.051);
  coin(lock,night,.215,.035,0,0,.049);
  coin(lock,amber,.069,.014,0,.061,.071);
  box(lock,amber,.075,.159,.014,0,-.052,.072);
  for(const y of [.147,.74,1.343])disk(door,gold,.072,.191,0,y,.041,12);
  batch(door);doors.push(door);
  // A pair of engraved gold keys. The enamel inserts carry the original
  // one-based position, including when two players have the same colour.
  const k=final[idx],key=group(root);
  ring(key,gold,.241,.045,0,.281,0);
  coin(key,enamel[k],.206,.059,0,.281,0);
  ring(key,pale,.196,.012,0,.281,.032);
  text(key,k+1,.32,.153,0,.281,.048,0x071433);
  box(key,gold,.092,.608,.088,0,-.237,0);
  box(key,pale,.024,.469,.016,-.016,-.244,.047);
  for(const y of [.017,-.089,-.417])disk(key,golden,.073,.042,0,y,0,12);
  box(key,brass,.176,.129,.072,-s*.069,-.468,0);
  box(key,pale,.172,.051,.024,-s*.071,-.506,.04);
  const monogram=group(root,x,.631,.514);
  block(monogram,gold,1.427,.361,.114,0,0,0,.021);
  block(monogram,dark[k],1.358,.297,.108,0,0,.021,.014);
  box(monogram,tint[k],1.233,.016,.013,0,-.117,.086);
  text(monogram,players[k],1.234,.169,0,.016,.104);
  const trail=group(root);
  for(let j=0;j<10;j++)star(trail,j%2?amber:ice,.031+j%3*.009,0,0,0);
  keys.push({key,monogram,k,trail});
  const shelf=group(root,x,1.267,.373);
  ring(shelf,gold,.338,.028,0,0,0);
  coin(shelf,blue,.313,.045);
  ring(shelf,ice,.287,.009,0,0,.024);
  star(shelf,pale,.253,0,0,.033);
  racks.push(shelf);
 }
 // The movement of the two hands spans 11:00–12:00. Twelve mechanical
 // tumblers fall in sequence. Only the last stroke unlocks the hatch.
 const cy=2.547,dial=group(fixed,0,cy,.262);
 coin(dial,brass,.973,.128,0,0,-.077,96);
 coin(dial,blue,.908,.063,0,0,-.008,96);
 coin(dial,night,.735,.064,0,0,.001,96);
 for(const [r,w,z,m] of [[.98,.039,-.021,golden],[.919,.016,.024,white],[.736,.023,.049,pale],[.68,.008,.059,amber],[.465,.011,.061,brass],[.429,.008,.067,navy]])arc(dial,m,r,w,0,0,z,tau);
 const tumblers=[];
 for(let j=0;j<60;j++){
  const tick=group(dial,0,0,.065);tick.rotation.z=-tau*j/60;
  box(tick,j%5?gold:white,j%5?.011:.032,j%5?.046:.089,.022,0,.64,0);
  if(j%5)continue;
  const a=tau*(j/5+1)/12,x=.825*sin(a),y=.825*cos(a);
  coin(dial,brass,.082,.041,x,y,.037,16);
  coin(dial,night,.061,.036,x,y,.046,16);
  const v=group(root,x,y+cy,.333);
  coin(v,white,.056,.028,0,0,0,12);
  ring(v,pale,.082,.012,0,0,.04);tumblers.push(v);
 }
 ['XII','III','VI','IX'].forEach((v,j)=>text(dial,v,.192,.119,.532*sin(j*PI/2),.532*cos(j*PI/2),.074));
 const hour=group(root,0,cy,.371),minute=group(root,0,cy,.442);
 for(let [o,len,m] of [[hour,.314,pale],[minute,.491,ice]]){
  box(o,m,.046,len+.126,.039,0,(len-.126)/2,0);
  box(o,m,.079,.079,.031,0,len,0).rotation.z=PI*.25;
 }
 coin(fixed,brass,.087,.048,0,cy,.485);
 coin(fixed,white,.056,.029,0,cy,.514);
 const counter=group(root,0,1.018,.502);
 block(counter,gold,1.747,.822,.119,0,0,0,.051);
 block(counter,night,1.679,.755,.117,0,0,.035,.038);
 for(let side of [-1,1])star(counter,pale,.097,side*.667,.068,.103);
 text(counter,n>2?'IN HET SPEL':'SLOTEN DICHT',1.129,.105,0,-.238,.11,0xf5c671);
 const numerals=Array.from({length:10},(_,j)=>{
  const o=group(counter);text(o,n>2?stages[j].length:12-j,.904,.379,0,.071,.117);
  return o;
 });
 const twinkling=Array.from({length:28},(_,j)=>star(root,[white,amber,ice][j%3],.038));
 const prize=group(root,0,1.028,-.6);
 const halo=group(prize,0,.12,-.036);
 for(let j=0;j<18;j++){
  const spoke=group(halo);spoke.rotation.z=tau*j/18;
  box(spoke,j%2?pale:ice,.045,j%2?.2:.332,.047,0,j%2?.691:.759,0);
 }
 batch(halo);
 orb(prize,enamel[winner],.462,0,.08,0,36);
 coin(prize,white,.301,.043,0,.08,.463);
 ring(prize,gold,.32,.032,0,.08,.467);
 text(prize,winner+1,.476,.275,0,.08,.501,0x081038);
 block(prize,gold,1.957,.39,.166,0,-.446,.212,.04);
 block(prize,night,1.89,.336,.139,0,-.446,.257,.027);
 text(prize,players[winner],1.738,.215,0,-.445,.332);
 batch(fixed);
 const run=show(t=>{
  t=max(0,min(t,D));
  let strike=0;
  while(strike<12&&t>=hits[strike])strike++;
  const live=strike===12?[winner]:stages[min(strike,9)];
  const since=t-(hits[strike-1]??0),span=(hits[strike]??D)-(hits[strike-1]??0);
  const swing=clamp(since/span),clock=min(12,strike+.88*swing+.12*smooth((swing-.79)/.21));
  const open=smooth((t-bell)/.612),reveal=smooth((t-bell-.077)/.809);
  const ready=smooth((t-hits[8])/.645);
  const keyRaised=n===2?1:ready;
  const turn=smooth((t-hits[10])/.863);
  hour.rotation.z=PI/6*(1-clock/12);minute.rotation.z=-clock*PI/6;
  for(let j=0;j<12;j++){
   const q=tumblers[j];
   q.visible=j<strike||j===strike&&swing>.52;
   q.scale.setScalar(j===strike?.29+.709*smooth((swing-.52)/.48):1+.494*sin(PI*clamp((t-hits[j])/.32)));
  }
  columns.forEach(({flash,k})=>flash.visible=k<strike||k===strike&&swing>.622);
  const pulse=sin(PI*clamp(since/.342));
  counter.visible=strike<9||ready<.99;
  counter.scale.setScalar(max(.001,(1-ready)*(1+.047*pulse)));
  numerals.forEach((g,j)=>g.visible=j===min(strike,9));
  for(let j=0;j<2;j++){
   const {key,monogram,k,trail}=keys[j],s=j?1:-1,winning=k===winner;
   wheels[j].rotation.z=s*clock*PI/3;
   doors[j].rotation.y=s*open*1.495;
   racks[j].visible=keyRaised<.998;
   racks[j].scale.setScalar(max(.001,1-ready));
   racks[j].rotation.z=s*(.25*sin(t*2.7)+PI/2*(strike+smooth(swing)));
   const enter=smooth((t-hits[9])/(hits[10]-hits[9]));
   const answer=smooth((t-bell)/.39);
   key.visible=(strike>=9||n===2)&&answer<1;
   key.scale.setScalar(max(.001,keyRaised*(1-answer)));
   key.position.set(s*(1.956-1.422*enter),1.364-.246*enter+.211*sin(PI*enter)+.024*sin(t*5)*(1-enter)+(winning?.46:-.41)*answer,.59+.218*sin(PI*enter)+.08*turn+.389*answer);
   key.rotation.z=s*(-.142*sin(PI*enter)+.313*turn+.046*turn*sin(t*16));
   if(n===2)key.rotation.z+=s*.171*sin(PI*clock)*(1-enter);
   key.rotation.y=s*(tau*(1-keyRaised)+PI*(1-answer)*answer);
   monogram.visible=(strike>=9||n===2)&&answer<.999;
   monogram.scale.setScalar(max(.001,keyRaised*(1-answer)));
   const won=winning&&strike===12;
   trail.visible=enter>0&&enter<1||won&&answer<1;
   if(strike===12){
    racks[j].visible=true;
    racks[j].scale.setScalar(max(.001,answer));
   }
   trail.children.forEach((o,k)=>{
    const u=won?answer:clamp(enter-.019*k);
    o.position.set(s*(1.956-1.422*u)+.092*sin(k*2.7),1.364-.246*u+.204*sin(PI*u)+.093*cos(2*t+k),.433+.229*sin(PI*u));
    o.scale.setScalar(max(.001,.047*sin(PI*u)));
   });
  }
  prize.visible=t>=bell+.077;
  prize.position.z=-.584+1.215*reveal;
  prize.scale.setScalar(max(.001,reveal));
  halo.rotation.z=PI*(1-reveal);
  twinkling.forEach((o,j)=>{
   const f=clamp((t-bell-.044*(j%7))/.97),a=tau*j/28;
   o.visible=f>0&&f<1;
   o.position.set(sin(a)*(1.73+.477*cos(6*a))*f,1.126+(1.337*cos(a)+.328)*f+.324*sin(PI*f),.838+.172*sin(4*a));
   o.rotation.z=tau*f;o.scale.setScalar(max(.001,.066*sin(PI*f)));
  });
  const status=strike===12?'Middernacht • de poort is open':strike===11?'Eén slag tot middernacht':strike===10?'Welke sleutel past?':strike===9?'Twee sleutels • één poort':live.length===2?'Duel • '+strike+' van 12 sloten':live.length+' in het spel • '+strike+'/12 sloten';
  return {live:live.slice(),status,scores:null};
 },hits);
 run(0);return run;
};
})();
