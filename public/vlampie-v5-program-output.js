import {renderV5Announcement} from './vlampie-v5-announcement.js';
export function programMediaStagePatch(bridge){
 const media=bridge?.programMedia,task=media?.playing,presenter=task?.presenter;
 if(!media?.lastPresenter&&!presenter||bridge?.source&&!presenter)return {};
 const speaking=!!presenter&&presenter.characterId==='vlampie'&&bridge.active===true&&bridge.audioReady===true&&bridge.context?.state==='running'&&task.element?.paused===false;
 return {speaking,speechActive:speaking,mouth:speaking?Math.max(0,Math.min(1,Number(bridge.meter?.())||0)):0,caption:speaking?String(presenter.text||'').slice(0,320):'',...(speaking?{speakerId:'vlampie',expression:presenter.expression,presenterCueId:presenter.sceneId}:{})};
}
// A programme media renderer owned by the existing OutputBridge. It never
// creates an AudioContext, microphone, producer, show or independent audio mix.
export class VlampieV5ProgramOutput {
 constructor(bridge,{fetcher,document=globalThis.document,URL=globalThis.URL,frame=globalThis.requestAnimationFrame?.bind(globalThis)}={}){
  Object.assign(this,{bridge,document,URL,frame});this.fetcher=(...args)=>fetcher(...args);this.ids=new Map();this.seen=new Set();this.epoch=0;
 }
 binding({allowInactiveNative=false}={}){
  const b=this.bridge,s=b.latest,now=Date.now()+(b.offset||0),p=s?.producer,o=s?.output,mark=s?.snapshot?.vlampieV5,preShow=s?.snapshot?.preShowMedia;
  const nativeMedia=mark?.version===1&&mark.profile==='duindorp-v22'&&mark.media===true;
  const mediaAllowed=nativeMedia||preShow?.version===1&&preShow.gameId===p?.gameId&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(preShow.intentId||'');
  if(!b.isOutput||!b.active&&!(allowInactiveNative&&nativeMedia)||!b.audioReady||b.context?.state!=='running'||!s?.routing||!mediaAllowed||p?.gameId!==b.targetGameId||o?.id!==b.id||o.generation!==p.generation||p.until<=now||o.until<=now||!o.seq||now-s.publishedAt>8000)return null;
  return {gameId:p.gameId,outputId:b.id,generation:p.generation};
 }
 async api(binding,body){
  const key=JSON.stringify([binding,body]);if(!this.ids.has(key))this.ids.set(key,crypto.randomUUID());
  const response=await this.fetcher('/api/vlampie-v5/media/program?game='+encodeURIComponent(binding.gameId),{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Vlampie-V5':'1'},body:JSON.stringify({...body,outputId:binding.outputId,generation:binding.generation,requestId:this.ids.get(key)}),signal:AbortSignal.timeout(3500)}),data=await response.json();
  if(!response.ok)throw Error(data.error?.message||'Het programmamoment is niet bevestigd.');
  if(data.gameId!==binding.gameId||data.outputId!==binding.outputId||data.generation!==binding.generation)throw Error('De mediaterugmelding hoort bij een andere uitvoer.');
  this.ids.delete(key);return data;
 }
 async tick(){
  if(this.disposed)return;const binding=this.binding();
  if(!binding){
   this.announcement=renderV5Announcement(this.document,this.announcement,null);
   const recoverable=this.binding({allowInactiveNative:true});
   if(recoverable&&JSON.stringify(recoverable)===this.key)this.stop('Uitvoer niet actief',false);else this.reset();
   return;
  }
  const key=JSON.stringify(binding);if(this.announcement)this.announcement=renderV5Announcement(this.document,this.announcement,this.key===key?this.state?.announcement:null,Date.now()+(this.bridge.offset||0));if(this.busy)return;if(this.key&&this.key!==key)this.reset();this.key=key;this.busy=true;
  try{
   const data=await this.api(binding,{action:'program-poll'});if(this.disposed||JSON.stringify(this.binding())!==key)return;
   this.state=data;this.announcement=renderV5Announcement(this.document,this.announcement,data.announcement,Date.now()+(this.bridge.offset||0));
   if(data.preview&&data.preview.preparationStatus==='requested')void this.prepare(data.preview,binding);
   const program=data.program;
   if(data.hold||!program||program.requestedStatus!=='playing'||['aborted','ended','skipped'].includes(program.status)){this.stop(data.hold||'Programmamoment gepauzeerd',true);return;}
   if(this.playing?.playbackId===program.playbackId)return;
   if(this.seen.has(program.playbackId)){if(this.stopped?.playbackId===program.playbackId)void this.stopped.send(this.stopped.observed).catch(()=>{});return;} // a new server binding is required
   if(this.prepared?.preparationId===program.preparationId&&this.prepared.ready)void this.play(program,binding);
  }catch(error){this.announcement=renderV5Announcement(this.document,this.announcement,null);this.stop('Mediaverbinding onderbroken',true);this.bridge.onNotice?.(error.message);}
  finally{this.busy=false;}
 }
 async prepare(item,binding){
  if(this.loading===item.preparationId)return;
  if(this.prepared?.preparationId===item.preparationId&&this.prepared.ready){await this.ackReady(this.prepared,binding).catch(()=>{});return;}
  if(this.playing)return;this.releasePrepared();const epoch=++this.epoch;this.loading=item.preparationId;this.loadAbort=new AbortController();let objectURL,element,source;
  const current=()=>!this.disposed&&this.epoch===epoch&&JSON.stringify(this.binding())===JSON.stringify(binding);
  try{
   const url=new this.URL(item.asset?.url,globalThis.location?.origin);if(url.origin!==globalThis.location?.origin||!/^\/api\/vlampie-v5\/media\/assets\/[a-f0-9]{64}$/.test(url.pathname)||url.searchParams.get('game')!==binding.gameId||url.searchParams.get('outputId')!==binding.outputId||Number(url.searchParams.get('generation'))!==binding.generation)throw Error('Het mediabestand hoort niet bij deze uitvoer.');
   const response=await this.fetcher(url.href,{credentials:'same-origin',cache:'no-store',signal:this.loadAbort.signal});if(!response.ok)throw Error('Het besloten mediabestand kon niet worden geladen.');const blob=await response.blob();if(!current())return;if(blob.size>25165824||blob.type!==item.asset.mime)throw Error('Het mediabestand wijkt af van de voorbereiding.');
   objectURL=this.URL.createObjectURL(blob);element=this.document.createElement(item.asset.kind==='image'?'img':item.asset.kind==='video'?'video':'audio');element.preload='auto';element.playsInline=true;element.controls=false;element.src=objectURL;
   const loaded=new Promise((resolve,reject)=>{let timer;const clean=()=>{clearTimeout(timer);element.removeEventListener('error',bad);element.removeEventListener(item.asset.kind==='image'?'load':'loadeddata',good);this.loadAbort?.signal.removeEventListener('abort',cancel);};const good=()=>{clean();resolve();},bad=()=>{clean();reject(Error('De browser kan het mediabestand niet afspelen.'));},cancel=()=>{clean();reject(Object.assign(Error('Voorbereiding vervangen.'),{name:'AbortError'}));};element.addEventListener(item.asset.kind==='image'?'load':'loadeddata',good,{once:true});element.addEventListener('error',bad,{once:true});this.loadAbort.signal.addEventListener('abort',cancel,{once:true});timer=setTimeout(bad,15000);});
   if(item.asset.kind!=='image')element.load();await loaded;if(!current())return;
   let observed;if(item.asset.kind==='image'){await element.decode?.();if(!current())return;observed={state:'ready',width:element.naturalWidth,height:element.naturalHeight};}
   else{
    if(!Number.isFinite(element.duration)||element.duration<=0||element.duration>1800)throw Error('Gebruik programmamedia van maximaal 30 minuten.');
    // loadeddata means that the browser has actually decoded the current frame.
    if(element.readyState<2)throw Error('Het mediabestand heeft nog geen gedecodeerd beeld of geluid.');
    source=this.bridge.context.createMediaElementSource(element);source.connect(this.bridge.gain);
    observed=item.asset.kind==='audio'?{state:'ready',decoded:true,duration:element.duration}:{state:'ready',readyState:element.readyState,width:element.videoWidth,height:element.videoHeight,duration:element.duration};
   }
   const prepared={...item,element,source,objectURL,observed,ready:true};this.prepared=prepared;objectURL=null;element=null;source=null;await this.ackReady(prepared,binding);
  }catch(error){if(current()&&error.name!=='AbortError'){this.bridge.onNotice?.(error.message);await this.api(binding,{action:'program-ack',cueId:item.cueId,preparationId:item.preparationId,observed:{state:'failed',error:error.message.slice(0,160)}}).catch(()=>{});}}
  finally{if(this.loading===item.preparationId)this.loading=null;if(element){element.pause?.();element.removeAttribute('src');element.load?.();}source?.disconnect();if(objectURL)this.URL.revokeObjectURL(objectURL);}
 }
 ackReady(prepared,binding){return this.api(binding,{action:'program-ack',cueId:prepared.cueId,preparationId:prepared.preparationId,observed:prepared.observed});}
 async play(item,binding){
  if(this.seen.has(item.playbackId)||!this.prepared?.ready||this.prepared.preparationId!==item.preparationId)return;
  const prepared=this.prepared,element=prepared.element;this.seen.add(item.playbackId);if(this.seen.size>200)this.seen.delete(this.seen.values().next().value);
  const task=this.playing={...item,binding,element};if(item.presenter)this.lastPresenter=item.presenter;this.bridge.showAudio?.duck?.(true);
  const observed=state=>({state,currentTime:Number.isFinite(element.currentTime)?element.currentTime:0,duration:Number.isFinite(element.duration)?element.duration:null});
  const send=details=>{task.acks=(task.acks||Promise.resolve()).catch(()=>{}).then(()=>this.api(binding,{action:'program-ack',cueId:item.cueId,playbackId:item.playbackId,observed:details}));return task.acks;};task.send=send;
  try{
   if(item.asset.kind!=='audio'){
    this.layer??=this.document.createElement('div');this.layer.dataset.vlampieProgramMedia='true';this.layer.style.cssText='position:fixed;inset:0;z-index:20;background:#000;display:grid;place-items:center;pointer-events:none';this.layer.replaceChildren(element);element.style.cssText='width:100%;height:100%;object-fit:contain';this.document.body.append(this.layer);
   }
   if(item.asset.kind==='image'){
    await new Promise(resolve=>this.frame(()=>this.frame(resolve)));if(this.playing!==task||JSON.stringify(this.binding())!==JSON.stringify(binding)){if(this.playing===task)this.stop('Uitvoer gewijzigd',false);return;}
    await send({...observed('playing'),painted:element.isConnected,width:element.naturalWidth,height:element.naturalHeight});
   }else{
    element.playbackRate=Number.isFinite(item.playbackRate)&&item.playbackRate>=.75&&item.playbackRate<=1.25?item.playbackRate:1;element.preservesPitch=true;element.currentTime=Math.max(0,Math.min(item.startOffset||0,element.duration-.01));
    element.onplaying=()=>{if(this.playing===task)void send(observed('playing')).catch(error=>{if(this.playing===task)this.fail(error);else this.bridge.onNotice?.(error.message);});};
    element.onended=()=>{if(this.playing===task){void send(observed('ended')).catch(error=>this.bridge.onNotice?.(error.message));this.stop('Afgespeeld',false);}};
    element.onerror=()=>{if(this.playing===task){void send(observed('failed')).catch(()=>{});this.stop('Afspelen mislukt',false);}};
    await element.play();if(this.playing!==task)element.pause();else if(JSON.stringify(this.binding())!==JSON.stringify(binding))this.stop('Uitvoer gewijzigd',false);
   }
  }catch(error){if(this.playing===task){await send(observed('failed')).catch(()=>{});this.stop('Afspelen niet bevestigd',false);this.bridge.onNotice?.(error.message);}}
 }
 fail(error){this.stop('Terugmelding niet bevestigd',false);this.bridge.onNotice?.(error.message);}
 stop(reason,ack=true){
  const task=this.playing;if(!task)return;this.playing=null;this.bridge.showAudio?.duck?.(!!this.bridge.source||!!this.bridge.liveCallActive);const e=task.element;e.onplaying=e.onended=e.onerror=null;e.pause?.();this.layer?.remove();
  const observed={state:'paused',currentTime:Number.isFinite(e.currentTime)?e.currentTime:0,duration:Number.isFinite(e.duration)?e.duration:null};this.stopped=ack?{playbackId:task.playbackId,send:task.send,observed}:null;if(ack&&this.binding())void task.send(observed).catch(error=>this.bridge.onNotice?.(error.message));
  this.bridge.programMediaStatus={state:'paused',reason};
 }
 releasePrepared(){this.loadAbort?.abort();this.loadAbort=null;const p=this.prepared;this.prepared=null;if(!p)return;p.element.pause?.();p.element.removeAttribute('src');p.element.load?.();p.source?.disconnect();this.URL.revokeObjectURL(p.objectURL);}
 reset(){this.announcement=renderV5Announcement(this.document,this.announcement,null);this.epoch++;this.stop('Uitvoer gewijzigd',false);this.releasePrepared();this.ids.clear();this.state=null;this.key=null;this.stopped=null;this.lastPresenter=null;}
 dispose(){this.disposed=true;this.reset();this.layer?.remove();}
}
