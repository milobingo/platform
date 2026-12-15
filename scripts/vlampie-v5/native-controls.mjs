/** Actual V22 rig functions; no game, winner, audio or programme authority. */
export const NATIVE_CAMERAS=['wide','host','ball','board','prize','crowd','game','sea','sign'];
export const NATIVE_ACTIONS=['rest','wave','offer','listen','nod','applause','stand'];
export const NATIVE_EXPRESSIONS=['warm','proud','excited','calm'];
export const NATIVE_LIGHTS=['idle','opening','ball','control','caller','intro','hold','finale','wait','sign-auto','sign-steady','sign-chase','sign-blink','sign-off'];
export const NATIVE_SCENES=['opening','rules','round-change','pause','call','finale','end'];
export const NATIVE_EFFECTS=['sparks','confetti'];
export const NATIVE_LOOKS=['camera','machine','desk','audience'];
export const NATIVE_DECOR=['sign','prize-display'];
export const NATIVE_MOVES=Object.freeze({'grand-opening':30000,'grand-intro':45000,'grand-finale':20000});
export const NATIVE_TYPES=['camera.prepare','camera.framing','camera.take','camera.reset','camera.move.prepare','camera.move.take','camera.move.pause','camera.move.resume','camera.move.cancel','light.preset','light.intensity','light.pulse','light.mode','actor.action','actor.expression','actor.look','actor.caption','actor.stop','decor.visibility','effect.play','scene.cue'];
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fail=()=>{throw Error('Invalid or unavailable V22 rig command.');};
const exact=(p,keys)=>{if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!keys.includes(k)))fail();};
const member=(a,x)=>{if(!a.includes(x))fail();};
export function validateNativeFraming(p){
 exact(p,['offset','fov']);exact(p.offset,['x','y','z']);
 if(Object.keys(p).length!==2||Object.keys(p.offset).length!==3||!['x','y','z'].every(k=>Number.isFinite(p.offset[k])&&Math.abs(p.offset[k])<=150)||!Number.isFinite(p.fov)||p.fov<15||p.fov>100)fail();
 return {offset:{x:p.offset.x,y:p.offset.y,z:p.offset.z},fov:p.fov};
}
export function validateNativeControl(type,p){
 if(!NATIVE_TYPES.includes(type))fail();
 switch(type){
  case 'camera.prepare':case 'camera.framing':exact(p,['camera','framing']);member(NATIVE_CAMERAS,p.camera);if(p.framing!==undefined)validateNativeFraming(p.framing);else if(type==='camera.framing')fail();break;
  case 'camera.take':exact(p,['camera','transition','durationMs','framing']);if(p.framing!==undefined)validateNativeFraming(p.framing);member(NATIVE_CAMERAS,p.camera);member(['cut','blend'],p.transition);if(!Number.isInteger(p.durationMs)||p.durationMs<0||p.durationMs>5000)fail();break;
  case 'camera.reset':case 'light.pulse':exact(p,[]);break;
  case 'camera.move.prepare':case 'camera.move.take':exact(p,type.endsWith('.take')?['move','moveId','durationMs']:['move','moveId']);if(!UUID.test(p.moveId||'')||!Object.hasOwn(NATIVE_MOVES,p.move)||type.endsWith('.take')&&p.durationMs!==NATIVE_MOVES[p.move])fail();break;
  case 'camera.move.pause':case 'camera.move.resume':case 'camera.move.cancel':exact(p,['moveId']);if(!UUID.test(p.moveId||''))fail();break;
  case 'light.preset':exact(p,['preset']);member(NATIVE_LIGHTS,p.preset);break;
  case 'light.intensity':exact(p,['value']);if(!Number.isFinite(p.value)||p.value<0||p.value>1)fail();break;
  case 'light.mode':exact(p,['mode']);member(['auto','manual'],p.mode);break;
  case 'actor.action':exact(p,['actor','action']);if(p.actor!=='vlampie')fail();member(NATIVE_ACTIONS,p.action);break;
  case 'actor.expression':exact(p,['actor','expression']);if(p.actor!=='vlampie')fail();member(NATIVE_EXPRESSIONS,p.expression);break;
  case 'actor.look':exact(p,['actor','target']);if(p.actor!=='vlampie')fail();member(NATIVE_LOOKS,p.target);break;
  case 'actor.caption':exact(p,['actor','text']);if(p.actor!=='vlampie'||typeof p.text!=='string'||p.text.length>500||/[\p{Cc}]/u.test(p.text))fail();break;
  case 'actor.stop':exact(p,['actor']);if(p.actor!=='vlampie')fail();break;
  case 'decor.visibility':exact(p,['target','visible']);member(NATIVE_DECOR,p.target);if(typeof p.visible!=='boolean')fail();break;
  case 'effect.play':exact(p,['effect']);member(NATIVE_EFFECTS,p.effect);break;
  case 'scene.cue':exact(p,['cue']);member(NATIVE_SCENES,p.cue);break;
 }
 return p;
}
export function validateNativeMove(value,{preview=false}={}){
 if(value===null)return null;
 exact(value,preview?['id','move','positionMs','durationMs']:['id','move','status','positionMs','durationMs','pauseReason']);
 if(!UUID.test(value.id||'')||!Object.hasOwn(NATIVE_MOVES,value.move)||value.durationMs!==NATIVE_MOVES[value.move]||!Number.isFinite(value.positionMs)||value.positionMs<0||value.positionMs>value.durationMs||preview&&value.positionMs!==0||!preview&&!['running','paused','finished','cancelled'].includes(value.status)||value.pauseReason!==undefined&&(typeof value.pauseReason!=='string'||value.pauseReason.length>100||/[\p{Cc}]/u.test(value.pauseReason)))fail();
 return {...value};
}
export function nativeRigSnapshot(snapshot){
 const input=snapshot.studio||{},light=input.light||{},actor=input.actors?.vlampie||{},decor=input.decor||{};
 const result={light:{mode:['auto','manual'].includes(light.mode)?light.mode:'auto',preset:NATIVE_LIGHTS.includes(light.preset)?light.preset:null,intensity:Number.isFinite(light.intensity)?Math.max(0,Math.min(1,light.intensity)):1},actor:{expression:NATIVE_EXPRESSIONS.includes(actor.expression)?actor.expression:'warm',look:NATIVE_LOOKS.includes(actor.look)?actor.look:'camera',caption:typeof actor.caption==='string'?actor.caption.replace(/[\p{Cc}]/gu,' ').slice(0,500):''},decor:Object.fromEntries(NATIVE_DECOR.map(id=>[id,decor[id]!==false]))};
 // Only acknowledged current public results reach the wall. No claims/finalists/private preparation.
 if(['opening','intro','prize','gallery','beach','caller','finale','wait'].includes(snapshot.presentationScene))result.scene=snapshot.presentationScene;
 if(snapshot.prize)result.prize={title:String(snapshot.prize.title||'').slice(0,100),sponsor:String(snapshot.prize.sponsor||'').slice(0,100),model:['cup','ticket','box'].includes(snapshot.prize.model)?snapshot.prize.model:'box'};
 const r=snapshot.result;
 if(r?.acknowledged===true&&r.roundIndex===snapshot.roundIndex&&r.goalIndex===snapshot.goalIndex){if(snapshot.presentationScene==='bingo')result.scene='bingo';result.officialResult={id:r.id,winner:String(r.winner?.name||'').slice(0,100),prize:String(r.prize?.title||'').slice(0,100)};}
 if(snapshot.currentCue&&typeof snapshot.currentCue.id==='string')result.cue={id:snapshot.currentCue.id.slice(0,100),type:String(snapshot.currentCue.type||'').slice(0,40)};
 return result;
}
