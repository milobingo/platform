/*
 * Flat, triangulated captions for the headless show exporter.
 * fonts/letters.json contains static outlines from Montserrat 700, OFL 1.1.
 * See fonts/montserrat-OFL.txt. The five-point star is drawn procedurally.
 * Coordinates are [advance, flat xy in 1/1000 em, triangle indices].
 * No canvas, browser, native modules, remote fonts or raster textures needed.
 */
'use strict';
const letters=require('./fonts/letters.json');
function glyph(c){
 if(letters[c])return letters[c];
 if(c==='☆'||c==='⭐')return letters['★'];
 if(/\s/u.test(c))return letters[' '];
 if(/[\p{M}\p{Cf}]/u.test(c))return null;
 return letters[c.normalize('NFKD')[0]]||letters['?'];
}
module.exports=function label(text,w,h,fg=0xffffff,bg=null){
 const T=globalThis.THREE,group=new T.Group();
 function add(g,color,z){
  const m=new T.MeshBasicMaterial({color,side:T.DoubleSide});
  const obj=new T.Mesh(g,m);obj.position.z=z;group.add(obj);
 }
 if(bg!=null)add(new T.PlaneGeometry(w,h),bg,0);
 const points=[],indices=[];
 let cursor=0,left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
 for(const c of String(text).normalize('NFC')){
  const ch=glyph(c);if(!ch)continue;
  const [advance,xy,tri]=ch,base=points.length/3;
  for(let i=0;i<xy.length;i+=2){
   const x=cursor+xy[i],y=xy[i+1];points.push(x,y,0);
   left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);
  }
  for(const k of tri)indices.push(k+base);
  cursor+=advance;
 }
 if(!indices.length)return group;
 const scale=Math.min(.97*w/Math.max(1,cursor,right-left),.82*h/Math.max(1,top-bottom));
 const midX=(left+right)*.5,midY=(top+bottom)*.5;
 const normals=[];
 for(let i=0;i<points.length;i+=3){
  points[i]=(points[i]-midX)*scale;points[i+1]=(points[i+1]-midY)*scale;
  normals.push(0,0,1);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 g.setIndex(indices);add(g,fg,bg==null?0:.001);
 return group;
};
