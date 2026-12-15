/* V13 • Three freestanding stage machines. +Y up, +Z towards audience, metres.
   All moving parts are rigid, with a fixed node hierarchy and random-access clock.
   The validated result precedes the animation. Do not use the visual as a draw. */
(()=>{
'use strict';
const T=THREE, PI=Math.PI, TAU=2*PI, S=Math.sin, C=Math.cos;
const games=globalThis.VGames||(globalThis.VGames={});
const clip=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clip(x);return x*x*(3-2*x)};
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function shuffle(a,r){for(let i=a.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function kit({root,label,players,colors}){
 const P=(color,metalness=.48,roughness=.235,emissive=0)=>new T.MeshStandardMaterial({color,metalness,roughness,emissive});
 const L=color=>new T.MeshBasicMaterial({color});
 const gold=P(0xffbf55,.79,.18,0x401702),rim=P(0xffdd97,.75,.19,0x46290b),brass=P(0xb7661e,.75,.27,0x301204),
  midnight=P(0x040d29,.35,.27,0x02051a),navy=P(0x0b2162,.51,.28,0x03103e),blue=P(0x133d91,.47,.25,0x061d51),
  ice=L(0xfff6cf),honey=L(0xffb637),sky=L(0x34c8ff),hot=P(0xe7104d,.4,.21,0x640210);
 const lamps=players.map((_,i)=>L(colors[i]));
 const enamel=players.map((_,i)=>P(colors[i],.35,.24,new T.Color(colors[i]).multiplyScalar(.13)));
 const dark=players.map((_,i)=>P(new T.Color(colors[i]).multiplyScalar(.32),.42,.24,new T.Color(colors[i]).multiplyScalar(.04)));
 const cache={};
 function mesh(parent,g,m,x=0,y=0,z=0){const a=new T.Mesh(g,m);parent.add(a);a.position.set(x,y,z);return a}
 function group(parent,x=0,y=0,z=0){const a=new T.Group();parent.add(a);a.position.set(x,y,z);return a}
 function box(p,m,x,y,z,w,h,d){
  const a=mesh(p,cache.b||(cache.b=new T.BoxGeometry()),m,x,y,z);a.scale.set(w,h,d);return a}
 function disk(p,m,x,y,z,r,h,n=32,flat=false){
  const a=mesh(p,cache['c'+n]||(cache['c'+n]=new T.CylinderGeometry(1,1,1,n)),m,x,y,z);
  if(!flat)a.rotation.x=PI/2;a.scale.set(r,h,r);return a}
 function gem(p,m,x,y,z,r){const a=mesh(p,cache.s||(cache.s=new T.SphereGeometry(1,10,7)),m,x,y,z);a.scale.setScalar(r);return a}
 function ring(p,m,x,y,z,r,w,n=60){
  const k=['t',r,w,n].join();return mesh(p,cache[k]||(cache[k]=new T.TorusGeometry(r,w,7,n)),m,x,y,z)}
 function text(p,tx,x,y,z,w,h,fg=0xfffaeb){
  const a=label(String(tx),w,h,fg,null);p.add(a);a.position.set(x,y,z);return a}
 function relief(points,d,b=.01) {
  const shape=new T.Shape();
  points.forEach(([x,y],j)=>j?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:d,steps:1,bevelEnabled:b>0,bevelSize:b,bevelThickness:b,bevelSegments:1});g.clearGroups();return g;
 }
 function bevel(p,m,x,y,z,w,h,d,b=.018){
  const k=['v',w,h,d,b].join();
  const a=w/2-b,c=h/2-b,t=Math.min(b*1.6,a*.33,c*.5);
  const g=cache[k]||(cache[k]=relief([[-a+t,-c],[a-t,-c],[a,-c+t],[a,c-t],[a-t,c],[-a+t,c],[-a,c-t],[-a,-c+t]],d-b*2,b));
  return mesh(p,g,m,x,y,z-d/2+b)
 }
 function star(p,m,x,y,z,r){
  if(!cache.star){
   const vs=[],idx=[];for(let i=0;i<10;i++){let a=i*PI/5,l=i%2?.485:1;vs.push(-S(a)*l,C(a)*l,0);idx.push(i,(i+1)%10,10)}
   vs.push(0,0,.41);let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setIndex(idx);
   cache.star=g.toNonIndexed();cache.star.computeVertexNormals();
  }
  const a=mesh(p,cache.star,m,x,y,z);a.scale.setScalar(r);return a;
 }
 function base(p,w,d,z=-.19){
  for(const [delta,y,h,m] of [[0,.042,.084,brass],[.02,.094,.023,ice],[.037,.157,.105,navy],[.055,.221,.024,honey],[.07,.252,.04,gold],[.1,.283,.025,midnight]]){
   const o=disk(p,m,0,y,z,w-delta,h,96,true);o.scale.z=d-delta;
  }
 }
 return {root,P,L,lamps,enamel,dark,gold,rim,brass,midnight,navy,blue,ice,honey,sky,hot,group,mesh,box,disk,gem,ring,text,relief,bevel,star,base};
}
// Merge rigid subassemblies per material in the local coordinates of their shaft.
// Labels stay separate for the editor and native text renderer.
function batch(base,moving=[]){
 const skip=new Set(moving),bins=new Map(),temporary=new T.Vector3(),normal=new T.Matrix3();
 function gather(node,matrix){
  if(skip.has(node))return;
  node.updateMatrix();
  const toBase=matrix.clone().multiply(node.matrix);
  if(node.isMesh&&node.geometry.type!=='PlaneGeometry'&&!node.material.map){
   const geo=node.geometry,ps=geo.attributes.position,ns=geo.attributes.normal;
   if(ps&&ns){
    let bin=bins.get(node.material);
    if(!bin)bins.set(node.material,bin={pos:[],norm:[],idx:[]});
    const k=bin.pos.length/3;
    normal.getNormalMatrix(toBase);
    for(let i=0;i<ps.count;i++){
     temporary.fromBufferAttribute(ps,i).applyMatrix4(toBase).toArray(bin.pos,3*(k+i));
     temporary.fromBufferAttribute(ns,i).applyNormalMatrix(normal).toArray(bin.norm,3*(k+i));
    }
    if(geo.index){for(let i of geo.index.array)bin.idx.push(k+i)}
    else for(let i=0;i<ps.count;i++)bin.idx.push(k+i);
    node.removeFromParent();
   }
  }
  for(const child of node.children.slice())gather(child,toBase);
  if(node.isGroup&&!node.children.length)node.removeFromParent();
 }
 for(const child of base.children.slice())gather(child,new T.Matrix4());
 for(const [mat,b] of bins){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(b.norm,3));
  g.setIndex(b.idx);base.add(new T.Mesh(g,mat));
 }
}
// PLINGO. Contact geometry is given in board units (one bin per unit).
const prizes=[500,100,250,50,150,100,750,100,150,50,250,100,500];
const rows=[];
for(let j=0;j<11;j++)for(let k=-6;k<=6;k++){
 let x=k+(j%2?0:.5);if(x<6.45)rows.push([x,7.12-.535*j]);
}
function fall(x,vx){
 let y=7.94,vy=0,dt=1/240,spin=0,pts=[],hits=[],last=-99;
 for(let f=0;f<2500;f++){
  vy-=4.9*dt;x+=dt*vx;y+=dt*vy;spin-=dt*vx*2;
  for(let i=0;i<rows.length+12;i++){
   const edge=i>=rows.length,px=edge?i-rows.length-5.5:rows[i][0],py=edge?Math.min(y,1.32):rows[i][1],r=edge?.302:.332;
   if(Math.abs(y-py)>r||Math.abs(x-px)>r)continue;
   let dx=x-px,dy=y-py,d=Math.hypot(dx,dy);if(d>=r||!d)continue;
   dx/=d;dy/=d;let v=dx*vx+dy*vy;
   x=px+r*dx;y=py+r*dy;
   if(v<0){vx-=1.54*v*dx;vy-=1.54*v*dy;vx*=.98;
     if(!edge&&f-last>16&&v<-.3){hits.push({f,i});last=f}
   }
  }
  if(Math.abs(x)>6.216){x=Math.sign(x)*6.216;vx*=-.58}
  if(y<.895){y=.895;vy*=-.26;vx*=.72}
  pts.push([x,y,spin]);
  if(y<.91&&Math.abs(vy)<.12&&f>150)break;
 }
 return {pts,hits,slot:Math.round(x)+6,done:y<.92};
}
function makeDrops(n,winner,seed,duration){
 const rand=rng(seed),rounds=Math.max(3,Math.round(duration/(5.75*n))),count=rounds*n;
 const paths=[];
 // Generate complete physical paths first. Assign the highest scoring lane
 // to the pre-drawn winner. Retry only the last round if scores are tied.
 function valid(){
  for(let i=0;i<80;i++){
   const p=fall((rand()-.5)*11.76,(rand()-.5)*2.22);
   if(p.done&&p.hits.length>=9)return p;
  }
  throw Error('Plingo kon geen geldige baan berekenen.');
 }
 let high;
 for(let k=0;k<100;k++){
  while(paths.length<count)paths.push(valid());
  const sums=Array(n).fill(0);
  paths.forEach((p,i)=>sums[i%n]+=prizes[p.slot]*(i>=count-n?2:1));
  const top=Math.max(...sums);high=sums.indexOf(top);
  if(high===sums.lastIndexOf(top))break;
  if(k===99)throw Error('Plingo eindigde gelijk.');
  paths.splice(count-n,n);
 }
 for(let j=0;j<count;j+=n)[paths[j+winner],paths[j+high]]=[paths[j+high],paths[j+winner]];
 return paths;
}
games.plingo=function(opts){
 const {root,players,winner,seed,duration}=opts;
 const {lamps,enamel,gold,rim,brass,midnight,navy,blue,ice,honey,group,box,disk,gem,ring,text,bevel,star}=kit(opts);
 const n=players.length,paths=makeDrops(n,winner,seed,duration),count=paths.length,step=duration/count;
 const board=group(root,0,.016,-.025);
 board.scale.set(.32,.373,.35);
 bevel(board,brass,0,4.35,-.3,14.55,8.67,.66,.1);
 bevel(board,gold,0,4.35,.006,14.45,8.56,.19,.06);
 bevel(board,midnight,0,4.35,.07,14.27,8.34,.115,.036);
 box(board,navy,0,4.36,.121,13.07,8.04,.08);
 for(let j=0;j<13;j++)box(board,j%2?navy:blue,j-6,4.49,.173,.986,7.64,.03);
 for(const r of [1.71,1.807,2.52,2.61,3.124])ring(board,blue,0,4.39,.197,r,.018);
 star(board,navy,0,4.39,.207,1.55).scale.z=.038;
 const glow=[];
 for(let s of [-1,1]){
  for(let i=0;i<5;i++){
   const x=s*(7.27+i*.21),h=7.18-i*.92;
   box(board,gold,x,h/2+.065,-.14,.20,h,.37);
   box(board,i%2?honey:ice,x,h/2+.075,.06,.082,h-.18,.06);
   gem(board,ice,x,h+.12,-.12,.105);
  }
  for(const [x,w,m] of [[6.5,.08,gold],[6.62,.053,ice],[6.72,.048,gold],[7.03,.047,honey],[7.11,.032,gold]])box(board,m,x*s,4.36,.32,w,8.17,.54);
  for(let j=0;j<22;j++)glow.push(gem(board,j%2?honey:ice,6.88*s,.56+j*.365,.355,.101));
 }
 for(const [y,w,m] of [[.155,.17,gold],[.246,.039,ice],[8.29,.069,gold],[8.36,.035,ice],[8.48,.078,brass],[8.54,.038,gold]])box(board,m,0,y,.31,14.3,w,.61);
 for(const [y,w,h,m,z] of [[8.65,7.8,.34,brass,.05],[8.78,7.4,.51,gold,.08],[8.81,7.22,.42,midnight,.11],[8.85,4.36,.94,gold,.16],[8.85,4.23,.84,midnight,.21]])bevel(board,m,0,y,z,w,h,.29,.05);
 text(board,'P L I N G O',0,8.855,.42,3.87,.65,0xffe6a1);
 for(let s of [-1,1])for(let i=0;i<5;i++)gem(board,ice,s*(2.36+.263*i),8.805,.33,.079);
 rows.forEach(([x,y])=>{disk(board,gold,x,y,.32,.073,.254,12);disk(board,ice,x,y,.452,.047,.021,12)});
 prizes.forEach((v,i)=>{
  let x=i-6;
  box(board,gold,x,.431,.35,.99,.438,.28);
  box(board,v>=500?blue:midnight,x,.435,.514,.928,.374,.07);
  text(board,v,x,.433,.565,.792,.319,v>=500?0xffdc74:0xfffbef);
  if(i<12)box(board,gold,x+.5,.956,.366,.075,.705,.367);
 });
 batch(board,glow);
 const token=group(board),shade=disk(board,midnight,0,0,.211,.292,.018);
 token.scale.x=1.09;
 disk(token,gold,0,0,0,.263,.115);
 ring(token,ice,0,0,.063,.239,.022,30);
 const badges=players.map((_,i)=>{
  let p=group(token);disk(p,enamel[i],0,0,.071,.213,.045);ring(p,lamps[i],0,0,.094,.178,.018,26);
  text(p,i+1,0,0,.119,.22,.295);return p;
 });
 const goldRing=ring(token,honey,0,0,.117,.235,.035,32);
 const roll=group(token);
 for(let i=0;i<9;i++)gem(roll,ice,.214*S(TAU*i/9),.214*C(TAU*i/9),.149,.013);
 batch(roll);
 const trail=Array.from({length:9},(_,j)=>gem(board,j%2?ice:honey,0,0,.291,.04));
 const ripple=ring(board,honey,0,4,.473,1,.047,26);
 const flare=ring(board,ice,0,0,.474,1,.049,26);
 const totals=[Array(n).fill(0)],hits=[];
 paths.forEach((p,k)=>{
  const sums=totals[k].slice();sums[k%n]+=prizes[p.slot]*(k>=count-n?2:1);totals.push(sums);
  p.hits.forEach(h=>{h.time=k*step+(.043+.845*h.f/(p.pts.length-1))*step;hits.push(h.time)});
 });
 function sample(p,u){let a=p.pts,j=clip((u-.043)/.845)*(a.length-1),b=a[Math.floor(j)],c=a[Math.ceil(j)];return b.map((v,i)=>v+(c[i]-v)*(j%1))}
 function update(t){
  t=clip(t/duration)*duration;
  const k=Math.min(count-1,Math.floor(t/step)),u=t/step-k,p=paths[k],player=k%n,final=k>=count-n;
  const [x,y,spin]=sample(p,u);
  token.position.set(x,y,.344);shade.position.set(x+.038,y-.062,.209);roll.rotation.z=spin;
  badges.forEach((a,i)=>a.visible=i===player);goldRing.visible=final;
  trail.forEach((a,j)=>{let [tx,ty]=sample(p,u-.042*(j+1)/step);a.position.set(tx,ty,.281);a.scale.setScalar(.078*(1-j/9));a.visible=u>.05&&u<.885});
  ripple.visible=false;flare.visible=u>=.888;
  flare.position.set(p.slot-6,.89,.502);flare.scale.setScalar(.284+.162*ease((u-.889)*10));
  for(const h of p.hits){
   let age=t-h.time;if(age<0||age>.19)continue;
   ripple.visible=true;ripple.position.set(rows[h.i][0],rows[h.i][1],.46);ripple.scale.setScalar(.101+age*1.12);
  }
  glow.forEach((a,j)=>a.scale.setScalar(.062+.053*(.5+.5*C(j*.71-t*6))));
  const scored=u>=.888;
  return {status:String(players[player])+'  ·  '+(scored?'+'+(totals[k+1][player]-totals[k][player])+' punten':final?'Gouden schijf ×2':'Ronde '+(Math.floor(k/n)+1)+' van '+count/n),scores:totals[k+Number(scored)].slice()};
 }
 update.hits=hits;
 return update;
};
// RAD VAN VLAMPIE. Equal sectors and identical repetitions for every participant.
// The radial pin pass times and pawl movement are both derived from wheel angle.
games.wheel=function(opts){
 const {root,players,winner,seed,duration}=opts;
 const {lamps,enamel,dark,gold,rim,brass,midnight,navy,blue,ice,honey,hot,group,mesh,box,disk,gem,ring,text,relief,bevel,star,base}=kit(opts);
 const rand=rng(seed),n=players.length,repeats=Math.floor(14/n),segments=n*repeats,gap=TAU/segments;
 const stand=group(root);stand.scale.setScalar(.41);
 base(stand,6.12,2.1,-.38);
 bevel(stand,brass,0,1.3,-.88,2.38,2.0,.62,.08);
 bevel(stand,navy,0,1.31,-.54,2.23,1.89,.11,.04);
 const circle=group(stand,0,4.18,0);
 disk(circle,navy,0,0,-.52,3.8,.52,96);
 for(const [a,w,z,m] of [[3.75,.082,-.25,gold],[3.644,.024,-.225,ice],[3.42,.055,-.20,rim],[3.349,.019,-.2,honey]])ring(circle,m,0,0,z,a,w,96);
 const stripes=[];
 for(const k of [-1,1]){
  for(let j=0;j<6;j++){
   const h=4.12-j*.546,blade=group(stand,k*(3.46+.362*j),.289,-.69-.12*j);
   blade.rotation.z=-k*.108;
   box(blade,brass,0,h/2,0,.353,h,.47);
   box(blade,navy,0,h/2,.205,.28,h-.055,.108);
   box(blade,rim,0,h-.065,0,.365,.12,.58);
   const v=box(blade,j%2?honey:ice,0,h/2,.261,.092,h-.29,.028);
   stripes.push({v,j,k,h});
   gem(blade,ice,0,h+.075,0,.11);
  }
  const b=group(stand,k*4.44,2.21,-.135);b.rotation.z=-k*.108;
  disk(b,gold,0,0,0,.68,.155,40);disk(b,navy,0,0,.083,.59,.056,40);
  ring(b,ice,0,0,.118,.537,.024,40);star(b,rim,0,0,.123,.493);
 }
 const bulbs=[];
 for(let i=0;i<60;i++){
  const a=TAU*i/60,x=-S(a)*3.535,y=C(a)*3.535;
  disk(circle,brass,x,y,-.186,.104,.063,10);
  bulbs.push(gem(circle,i%2?honey:ice,x,y,-.138,.079));
 }
 const rotor=group(circle);
 disk(rotor,brass,0,0,-.02,3.302,.48,96);
 ring(rotor,rim,0,0,.207,3.283,.066,96);ring(rotor,ice,0,0,.218,3.194,.024,96);
 disk(rotor,midnight,0,0,.205,3.157,.054,96);
 function slice(lo,hi,margin,depth,b=.009){
  const vertices=[],ha=gap/2-margin;
  for(let i=0;i<=10;i++){let u=ha*(i/5-1);vertices.push([S(u)*hi,C(u)*hi])}
  for(let i=10;i>=0;i--){let u=ha*(i/5-1);vertices.push([S(u)*lo,C(u)*lo])}
  return relief(vertices,depth,b)
 }
 const wedge=slice(.89,3.127,.009,.048),foil=slice(1.095,2.025,.035,.025),tablet=slice(2.07,2.855,.019,.02),stripe=slice(2.906,3.087,.018,.02),highlights=[];
 for(let i=0;i<segments;i++){
  const k=i%n,g=group(rotor);g.rotation.z=i*gap;
  mesh(g,wedge,enamel[k],0,0,.238);
  mesh(g,foil,dark[k],0,0,.30);
  mesh(g,tablet,midnight,0,0,.297);
  mesh(g,stripe,lamps[k],0,0,.30);
  highlights.push(mesh(g,stripe,ice,0,0,.345));
  disk(g,rim,0,1.593,.349,.294,.046,32);
  disk(g,navy,0,1.593,.379,.241,.033,32);
  text(g,k+1,0,1.593,.406,.301,.344);
  let name=Array.from(String(players[k]).toUpperCase());if(name.length>9)name=name.slice(0,8).concat('…');
  text(g,name.join(''),0,2.46,.344,4.05*S(gap/2)-.08,.479);
  const pin=group(g);pin.rotation.z=gap/2;
  box(pin,gold,0,2.083,.326,.032,2.177,.074);
  disk(pin,brass,0,3.035,.352,.104,.082,16);
  disk(pin,rim,0,3.035,.51,.058,.282,16);
  disk(pin,gold,0,3.035,.656,.077,.037,16);
  gem(pin,ice,0,3.035,.677,.044);
 }
 for(const r of [2.87,2.054,1.032])ring(rotor,rim,0,0,.34,r,.021,96);
 const hub=group(circle,0,0,.4);
 disk(hub,brass,0,0,0,1.06,.22,64);
 ring(hub,rim,0,0,.105,1.017,.06);ring(hub,ice,0,0,.127,.939,.023);
 disk(hub,blue,0,0,.118,.91,.06,64);ring(hub,gold,0,0,.155,.801,.026);
 disk(hub,navy,0,0,.151,.773,.032,64);
 const badge=star(hub,gold,0,0,.179,.709);
 for(let i=0;i<24;i++)gem(rotor,i%2?ice:rim,S(i*PI/12)*.87,C(i*PI/12)*.87,.55,.034);
 const pivot=group(circle,0,3.918,0);
 mesh(pivot,relief([[0,.395],[-.428,.11],[-.327,-.37],[0,-.664],[.327,-.37],[.428,.11]],.532,.035),gold,0,0,-.525);
 const pawl=group(pivot,0,0,.441);
 mesh(pawl,relief([[-.209,.018],[0,-1.045],[.209,.018]],.085,.024),rim,0,0,.002);
 mesh(pawl,relief([[-.124,-.205],[0,-.899],[.124,-.205]],.028,.012),hot,0,0,.114);
 disk(pivot,gold,0,0,.22,.295,.88,40);
 disk(pivot,navy,0,0,.696,.245,.08,40);
 ring(pivot,ice,0,0,.737,.235,.017,44);
 star(pivot,rim,0,0,.758,.19);
 batch(rotor,highlights);
 batch(stand,[rotor,pawl,badge,...bulbs,...stripes.map(o=>o.v)]);
 // Short acceleration, freewheel, then constant braking to a known angle.
 const end=duration-.29,A=1.42,B=.185*duration,travel=(Math.ceil(duration*.24)+Math.floor(rand()*3))*TAU+rand()*TAU;
 const target=Math.floor(rand()*repeats)*n+winner;
 const finalAngle=-target*gap+(.15+rand()*.125)*gap;
 const startAngle=finalAngle+travel,velocity=travel/(A*.5+(B-A)+(end-B)*.5);
 function travelled(t){
  if(t<=0)return 0;
  if(t<A)return velocity*t*t/(2*A);
  if(t<B)return velocity*(t-A*.5);
  if(t<end)return travel-velocity*(end-t)**2/(2*(end-B));
  return travel;
 }
 const ticks=[];
 for(let peg=Math.floor(startAngle/gap-.5);peg>=-target;peg--){
  const dist=startAngle-(peg+.5)*gap;
  if(dist<0||dist>travel)continue;
  let lo=0,hi=end;
  for(let i=0;i<29;i++){const mid=(lo+hi)/2;if(travelled(mid)<dist)lo=mid;else hi=mid}
  ticks.push((lo+hi)/2);
 }
 function update(t){
  t=clip(t/duration)*duration;
  const spin=travelled(t);
  rotor.rotation.z=startAngle-spin;
  const at=(((-rotor.rotation.z/gap)%segments)+segments)%segments;
  const last=Math.round(at)%segments;
  const phase=at-Math.floor(at),i=ticks.findIndex(v=>v>t);
  const prev=i<0?ticks[ticks.length-1]:i>0?ticks[i-1]:-4,since=t-prev;
  const delta=phase-.5;
  const deflect=Math.atan2(Math.max(0,3.035*S(delta*gap)+.10),3.918-3.035*C(delta*gap));
  const release=ease((delta-.154)/.103);
  const spring=since>=0&&since<.48?(.32*Math.cos(since*49-2)*Math.exp(-since*13)):0;
  pawl.rotation.z=deflect*(1-release)+spring*release;
  badge.rotation.y=.118*S(t*.94);
  badge.rotation.z=.036*S(t*.55);
  bulbs.forEach((v,j)=>v.scale.setScalar(.044+.045*(.5+.5*C(TAU*j/10+t*5.8+spin))));
  highlights.forEach((v,j)=>v.visible=j===last);
  stripes.forEach(({v,j,k,h})=>{v.scale.y=(h-.29)*(.71+.29*C(t*3.1+j*.82+k));v.position.y=v.scale.y/2+.145});
  return {status:t>=end?'Het rad staat stil':t<5?'Daar draait het rad!':t<duration*.56?'Bij welke naam stopt de pijl?':t<duration*.84?'Het rad remt af':'De laatste tikken',scores:null};
 }
 update.ticks=update.hits=ticks;
 return update;
};
// GOUDEN KOFFER. A mechanical three-reel code lock releases the cases.
// The last two lids open together so the star is only revealed at the finish.
games.case=function(opts){
 const {root,players,winner,seed,duration}=opts;
 const {lamps,enamel,dark,gold,rim,brass,midnight,navy,blue,ice,honey,sky,group,mesh,box,disk,gem,ring,text,bevel,star,base}=kit(opts);
 const n=players.length,rand=rng(seed),two=n>4,backCount=two?Math.floor(n/2):0;
 const order=shuffle(players.map((_,j)=>j).filter(j=>j!==winner),rand);
 const hits=[],end=duration-2.21,release=duration*(two?.466:.637);
 const first=release+1.79,interval=n>2?(end-first)/(n-2):0;
 const opens=players.map((_,i)=>i===winner||n===2?end:first+order.indexOf(i)*interval);
 const width=2.615;
 base(root,width,1.173,0);
 bevel(root,navy,0,1.48,-.925,4.35,2.52,.23,.055);
 for(const s of [-1,1]){
  for(let i=0;i<4;i++){
   const h=3.12-.29*i,p=group(root,s*(1.909+i*.177),.232,-.862);
   box(p,brass,0,h/2,0,.168,h,.294);
   box(p,blue,0,h/2,.143,.132,h-.058,.058);
   box(p,i%2?honey:ice,0,h/2,.188,.041,h-.114,.036);
   disk(p,gold,0,h,0,.104,.061,12,true);gem(p,ice,0,h+.053,0,.061);
  }
  const tag=group(root,s*1.689,2.877,-.55);
  disk(tag,brass,0,0,-.091,.39,.244,48);disk(tag,navy,0,0,.042,.343,.066,48);
  ring(tag,rim,0,0,.078,.316,.017);ring(tag,honey,0,0,.084,.269,.008);
  star(tag,gold,0,0,.089,.246);
 }
 const vault=group(root,0,2.92,-.559);
 bevel(vault,brass,0,0,-.026,2.969,1.194,.603,.099);
 bevel(vault,gold,0,0,.21,2.85,1.105,.312,.061);
 bevel(vault,midnight,0,0,.366,2.692,.996,.092,.032);
 for(const s of [-1,1]){
  box(vault,honey,0,s*.457,.416,2.399,.025,.02);
  for(let j=0;j<5;j++)gem(vault,ice,s*1.258,.149*(j-2),.417,.031);
 }
 const code=[0,7,5],drums=code.map((v,j)=>{
  // The barrel is fitted behind a fixed aperture. Only the centre digit
  // is aligned exactly to the gold index line when this reel locks.
  const slot=group(vault,(j-1)*.748,0,.204),barrel=group(slot);
  const endTime=release*(.376+.312*j);
  hits.push(endTime);
  const turns=Math.ceil(endTime*.74),stopAngle=(turns+v/10)*TAU,startAngle=rand()*TAU;
  const speed=(stopAngle-startAngle)/(endTime-1.42);
  const barrelBody=disk(barrel,midnight,0,0,0,.369,.646,10);
  barrelBody.rotation.set(PI/10,0,PI/2);
  for(let k=0;k<10;k++){
   const digit=group(barrel);digit.rotation.x=-TAU*k/10;
   box(digit,k%2?blue:navy,0,0,.358,.581,.222,.019);
   text(digit,k,0,0,.372,.338,.228);
  }
  for(const s of [-1,1]){
   const band=disk(slot,rim,s*.337,0,0,.375,.039,42);
   band.rotation.set(0,0,PI/2);
   box(slot,gold,s*.336,0,.389,.054,.647,.028);
   bevel(slot,midnight,0,.298*s,.379,.633,.212,.049,.014);
   box(slot,brass,0,.194*s,.409,.634,.019,.016);
  }
  const lit=group(slot);
  for(const s of [-1,1])box(lit,ice,0,.176*s,.406,.614,.024,.021);
  // A fixed 0.84 s spin-up and 2.00 s coast into the notch.
  return t=>{
   if(t<.84) barrel.rotation.x=startAngle+speed*t*t/(2*.84);
   else if(t<endTime-2)barrel.rotation.x=startAngle+speed*(t-.42);
   else if(t<endTime)barrel.rotation.x=stopAngle-speed*(endTime-t)**2/4;
   else barrel.rotation.x=stopAngle+.039*Math.exp(-9*(t-endTime))*S((t-endTime)*30);
   lit.visible=t>=endTime;
  }
 });
 const models=players.map((name,i)=>{
  const back=i<backCount,k=back?i:i-backCount,count=back?backCount:n-backCount;
  const factor=two?1:Math.min(1.47,4/count),pitch=Math.min(1.29*factor,4.93/count);
  const x=(k-(count-1)/2)*pitch,y=two?(back?1.329:.313):.717,z=two?(back?-.347:.644):.308;
  const table=group(root,x,0,z);
  bevel(table,brass,0,(y+.14)/2,0,1.096*factor,y-.14,.8*factor,.04);
  bevel(table,navy,0,(y+.14)/2,.115*factor,1.042*factor,y-.15,.647*factor,.042);
  bevel(table,rim,0,y-.051,0,1.19*factor,.105,.878*factor,.027);
  bevel(table,midnight,0,y+.004,0,1.14*factor,.058,.831*factor,.019);
  const body=group(table,0,y+.049,0);body.scale.setScalar(factor);
  const chest=group(body);
  bevel(chest,gold,0,.163,0,1.129,.326,.709,.047);
  bevel(chest,dark[i],0,.187,0,1.14,.239,.729,.038);
  bevel(chest,rim,0,.325,0,1.137,.05,.721,.015);
  bevel(chest,midnight,0,.339,0,1.028,.031,.632,.009);
  bevel(chest,midnight,0,.169,.368,.773,.208,.055,.014);
  let short=Array.from(String(name));if(short.length>11)short=short.slice(0,10).concat('…');
  text(chest,short.join(''),0,.166,.398,.708,.125);
  const hinge=group(chest,0,.361,-.345),lid=group(hinge,0,0,.345);
  bevel(lid,brass,0,.065,0,1.131,.129,.712,.03);
  bevel(lid,rim,0,.109,0,1.125,.105,.703,.023);
  bevel(lid,enamel[i],0,.136,0,1.027,.085,.594,.03);
  bevel(lid,navy,0,-.01,0,1.024,.042,.606,.013);
  const cover=group(lid,0,.192,0);cover.rotation.x=-PI/2;
  disk(cover,midnight,0,0,0,.217,.022);ring(cover,rim,0,0,.017,.19,.014,32);
  text(cover,i+1,0,0,.023,.255,.226);
  const under=group(lid,0,-.034,0);under.rotation.x=PI/2;
  ring(under,lamps[i],0,0,.003,.228,.015,36);
  const locks=[-1,1].map(s=>{
   const a=s*.449;
   bevel(chest,gold,a,.207,.366,.107,.223,.045,.009);
   bevel(lid,gold,a,.101,0,.096,.173,.734,.022);
   const latch=group(chest,a,.278,.394);
   box(latch,rim,0,.077,0,.082,.16,.032);
   box(latch,lamps[i],0,.143,.018,.058,.031,.014);
   gem(chest,ice,a,.169,.399,.018);
   return latch;
  });
  const prize=group(chest,0,.361,0);
  const halo=ring(prize,ice,0,0,0,.272,.009,36);
  if(i===winner){
   star(prize,gold,0,0,.029,.314);
   star(prize,rim,0,0,.094,.164);
  }else{
   mesh(prize,new T.OctahedronGeometry(.15),blue,0,0,.023);
  }
  const glow=box(chest,lamps[i],0,.043,.363,.835,.017,.014);
  batch(hinge);batch(chest,[hinge,...locks,prize,glow]);
  const t0=opens[i];hits.push(t0-.675,t0+.55);
  return t=>{
   const u=t-t0;
   const wave=.5+.5*C(4.2*t+.822*i);
   const scan=.5+.5*C(TAU*(i/n-(t*.533)));
   const selected=ease((u+1.29)/.95);
   glow.scale.x=.313+.528*(selected+(1-selected)*wave);
   chest.position.y=.024*scan*(1-selected)+.059*selected;
   hinge.rotation.x=-(PI*.537*ease(u/.823)+.026*S(28*(u-.814))*Math.exp(-6*Math.max(0,u-.814))*ease((u-.814)/.085));
   locks.forEach((v,j)=>v.rotation.x=2.212*ease((u+.724-j*.143)/.34));
   const rise=ease((u-.298)/.778);
   prize.visible=rise>0;prize.scale.setScalar(Math.max(.002,rise));
   prize.position.y=.361+rise*(.331+.017*S(4*u));
   prize.rotation.y=(i===winner?.282:1.415)*S(2.84*u)+TAU*rise;
   halo.visible=i===winner;halo.scale.setScalar(.866+.139*S(5*u));
  }
 });
 function update(t){
  t=clip(t/duration)*duration;
  drums.forEach(f=>f(t));models.forEach(f=>f(t));
  const remain=opens.filter(x=>x+.547>t).length;
  return {scores:null,status:t<release?'Kraak de code  ·  '+code.map((v,j)=>t>=release*(.376+.312*j)?v:'?').join(' '):
   t<first?'De code klopt!':t<end-.76?(remain>2?'Nog '+remain+' koffers':'De laatste twee koffers'):t<end+.977?'Waar zit de gouden ster?':'De gouden ster is gevonden!'};
 }
 update.hits=[...new Set(hits)].sort((a,b)=>a-b);
 return update;
};
})();
