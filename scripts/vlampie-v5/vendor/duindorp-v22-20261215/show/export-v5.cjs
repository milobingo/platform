// V5 end-exclusive geometry export v1. Original export.cjs remains byte-identical.
'use strict';
// Flat binary, little-endian. Every transform is sampled from the same clock as the broadcast.
const fs=require('fs');
global.THREE=require('./three.min.js');const T=THREE;
require('./machines.js');require('./duels.js');require('./podium.js');
const label=require('./vector.cjs');
const cue=JSON.parse(fs.readFileSync(0,'utf8'));
const root=new T.Group(),update=VPodium.create(root,cue,label);
const out=process.argv[2],f=fs.openSync(out+'.bin','w'),meshes=[],last=[],F=30;
update(0);root.traverse(m=>{if(m.isMesh)meshes.push(m)});
const chunks=[];let size=0;
function send(buf){chunks.push(buf);size+=buf.length;if(size>=262144)flush()}
function flush(){fs.writeSync(f,Buffer.concat(chunks,size));size=0;chunks.length=0}
function i(...x){send(Buffer.from(new Int32Array(x).buffer))}
function a(...x){send(Buffer.from(new Float32Array(x).buffer))}
i(13009,F,cue.total*F,meshes.length);
for(const [k,m] of meshes.entries()){
 let g=m.geometry;if(!g.attributes.normal)g.computeVertexNormals();
 const p=g.attributes.position,n=g.attributes.normal,A=m.material,b=A.isMeshBasicMaterial,em=b?A.color:A.emissive||new T.Color(0);
 if(!p||!n||!A.color)throw Error('Missing attribute '+k);
 const idx=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:p.count},(_,j)=>j);
 i(p.count,idx.length);
 a(...A.color.toArray(),...em.clone().multiplyScalar(b?1.55:A.emissiveIntensity||0).toArray(),A.metalness??0,A.roughness??.44);
 let arr=new Float32Array(p.count*6);
 for(let j=0;j<p.count;j++){
   let l=j*6;
   arr[l]=-p.getZ(j)*100;arr[l+1]=p.getX(j)*100;arr[l+2]=p.getY(j)*100;
   arr[l+3]=-n.getZ(j);arr[l+4]=n.getX(j);arr[l+5]=n.getY(j)
 }
 send(Buffer.from(arr.buffer));send(Buffer.from(idx.buffer));
}
const pos=new T.Vector3(),rot=new T.Quaternion(),sc=new T.Vector3(),frames=[];
for(let fr=0;fr<cue.total*F;fr++){
 let t=fr/F,st=update(t);
 root.updateMatrixWorld(true);
 a(st.walk,st.party,st.talk,st.look,+st.returning,st.lift);
 if(fr%6===0){
   let L=st.live||cue.players.map((_,j)=>j),names=L.length>12?'':L.map(j=>cue.players[j]+(st.scores?'  '+st.scores[j]+(cue.game==='race'?'%':''):'')).join('   •   ');
   frames.push({phase:st.status||'',names});
 }
 for(const [k,m] of meshes.entries()){
  let vis=true;
  for(let o=m;o;o=o.parent)if(!o.visible){vis=false;break}
  if(!vis||m.matrixWorld.determinant()===0){if(last[k]!==null){i(k,0);last[k]=null}continue}
  let old=last[k],e=m.matrixWorld.elements;
  if(old&&old.every((x,j)=>Math.abs(e[j]-x)<.000003))continue;
  m.matrixWorld.decompose(pos,rot,sc);
  if(!Number.isFinite(rot.w+sc.x+pos.y)||!e.every(Number.isFinite))throw Error('Invalid pose '+fr+' '+k);
  last[k]=e.slice();
  let extra=cue.game==='ball'?1-Math.max(0,Math.min(1,(t-.5)/3)):0;
  extra=extra*extra*(3-2*extra);
  i(k,1);
  a(-337-pos.z*100+189*extra,pos.x*100+45*extra,56+pos.y*100+9.5*extra,rot.z,-rot.x,-rot.y,rot.w,sc.z,sc.x,sc.y);
 }
 i(-1)
}
flush();fs.closeSync(f);
const cfg=require('./games.json').find(g=>g.key===cue.game)||{title:({bingo:'Bingo!',ball:'Trekking',false:'Bingo niet bevestigd'})[cue.game],rule:''};
fs.writeFileSync(out+'.json',JSON.stringify({frames,hits:update.hits||[],title:cue.title||cfg.title||cue.game,rule:cfg.rule,objects:meshes.length}));
