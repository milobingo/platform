(()=>{
'use strict';
const T=THREE,pi=Math.PI,cl=x=>Math.max(0,Math.min(1,x)),sm=x=>cl(x)**2*(3-2*cl(x));
const palette=[0xff3768,0x24c8ff,0xffbb29,0x42eb9f,0xb47cff,0xff7022,0xdafb4f,0xf174cf,0x34ece9,0x727dff,0xffefb0,0x28a85c];
const mat=(color,metalness=.5,roughness=.24)=>new T.MeshStandardMaterial({color,metalness,roughness});
const lit=color=>new T.MeshBasicMaterial({color});
function put(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
function group(p,...xyz){return put(p,new T.Group(),...xyz)}
function block(p,x,y,z,w,h,d,m){return put(p,new T.Mesh(new T.BoxGeometry(w,h,d),m),x,y,z)}
function ring(p,x,y,z,r,w,m,start=0,len=2*pi){let a=put(p,new T.Mesh(new T.TorusGeometry(r,w,8,Math.ceil(len*14),len),m),x,y,z);a.rotation.z=start;return a}
const gold=()=>mat(0xffbb41,.78,.2),blue=()=>mat(0x102e91,.42),ink=()=>mat(0x060e30,.33),lamp=()=>lit(0xffe6a1);
const gens=globalThis.VGames=globalThis.VGames||{};
// V22 · Poort van Middernacht registers in duels.js alongside Muntschuiver.
function create(root,cue,label){
 let {game,players,winner,seed,duration:D}=cue;
 const isGame=!!gens[game],isBall=game==='ball',isBingo=game==='bingo';
 const platform=group(root),work=group(platform,0,.2,0);
 const colors=Array.from({length:players.length},(_,i)=>palette[i%12]);
 let up;
 if(isGame){
  let g=gold(),d=ink(),b=blue(),h=lamp();
  for(let [w,z,y,height,m] of [[5.87,3.04,.048,.095,d],[5.78,2.98,.102,.017,h],[5.76,2.96,.14,.065,b],[5.73,2.94,.188,.024,g]]){
   block(platform,0,y,0,w,height,z,m)
  }
  for(let i=0;i<32;i++)block(platform,(i-15.5)*.177,.143,1.488,.079,.03,.015,i%4===0?h:g);
  up=gens[game]({root:work,players,winner,seed,duration:D,label,colors});
 }
 let ball,num;
 if(isBall){
  ball=group(work);
  put(ball,new T.Mesh(new T.SphereGeometry(.445,48,32),mat(palette[(cue.seed>>>0)%12],.25)));
  const disc=put(ball,new T.Mesh(new T.CylinderGeometry(.311,.311,.035,56),lit(0xfff6df)),0,0,.363);disc.rotation.x=pi/2;
  ring(ball,0,0,.373,.319,.025,gold());
  num=put(ball,label(cue.number,.517,.29,0x101944),0,0,.46);
 }
 const bits=[];let s=seed|0,rand=()=>((s=Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
 if(((isGame||isBingo)&&!cue.final&&!cue.repeat)||game==="finale"){
  const mats=[lamp(),lit(0xffc333),lit(0xff548b),lit(0x43f3ff),lit(0xffbe49),lit(0xe4ddff)];
  for(let i=0;i<220;i++){
   const v=block(root,0,0,0,.026+rand()*.04,.087+rand()*.063,.005,mats[i%6]);
   bits.push([v,i%2?1:-1,rand()*1.8,rand()*3,rand()*3.5+7,rand()*5,rand()*8])
  }
 }
 function update(t){
  let u=t-10,post=u-D,celebration=game==="finale"?t-8:isBingo?t-1:post;
  let party=((isGame||isBingo||game==="finale")&&!cue.final&&!cue.repeat)?sm(celebration/.3)*(1-sm((celebration-4.1)/1.8)):0;
  let lift=isGame?sm((t-.1)/1.6)*(1-sm((post-10)/1.9)):0;
  let rise=isGame?sm((t-5.3)/3.76)*(1-sm((post-3.8)/2.4)):0;
  let walk=isGame?cl((t-1.7)/5)*(1-cl((post-5)/5)):0;
  let look=walk*sm((t-6.55)/1.4)*(1-sm((post+.2)/.63))*(.7+.3*Math.cos(.58*t));
  let talk=cl(.4+.76*Math.sin(t*1.09)+.53*Math.cos(t*2.8));
  platform.visible=!isGame||rise>.003;
  platform.position.y=isGame?-4*(1-rise):0;
  let result=up?up(Math.min(D,Math.max(0,u))):{};
  if(ball){
   num.visible=t>=3.5;
   const f=sm((t-.5)/3);
   // Leave the presenter visible as the camera reveals the lit sign.
   const clearHost=.88*sm((t-3.78)/1.06);
   ball.position.set(-5.15*(1-f)+clearHost,1.83+.69*Math.sin(pi*f),f*1.1-.25);
   ball.rotation.y=(1-f)*pi*5;ball.scale.setScalar((.54+f*.46)*(1-sm((t-5.4)/.6)));
  }
  for(const [obj,side,delay,vx,vy,z,k] of bits){
   const a=celebration-delay;
   const y=.18+vy*a-4.9*a*a;
   obj.visible=a>=0&&y>.02&&a<3;
   if(obj.visible){obj.position.set(side*(3.28-(vx+.37)*a)+.19*Math.sin(5*a+k),y,z-2.2+.22*Math.sin(k*a));obj.rotation.set(a*6+k,a*5,a*10+k)}
  }
  return {...result,party,lift,rise,walk,returning:post>=5,talk,look};
 }
 update.hits=up?.hits||[];return update;
}
globalThis.VPodium={create,palette};
})();
