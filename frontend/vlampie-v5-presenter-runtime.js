import {studio3DBinding} from './studio-3d-client.js';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function request(gameId,body){const response=await fetch('/api/vlampie-v5/presenter?game='+gameId,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000),...(body?{method:'POST',headers:{'Content-Type':'application/json','X-Vlampie-V5':'1'},body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Error(result.error?.message||'De voorbereide stem is niet bevestigd.');return result;}
export function bindV5Presenter(engine,{getProfile,canControl}){
 const gameId=engine.game.id,baseline=engine.game.state.epoch+':'+engine.game.state.blockIndex,played=new Set();let disposed=false,polling=false;
 const refresh=async()=>{if(polling||disposed)return;polling=true;try{const result=await request(gameId);if(!disposed&&engine.game.id===gameId){engine.v5PresenterState=result;engine.vlampieV51Presenter=result.callSpeech?.available===true;}}catch{}finally{polling=false;}};void refresh();const timer=setInterval(()=>void refresh(),2000);
 let active=null;
 const abort=async context=>{context.cancelled=true;if(!context.cueId)return;try{const profile=getProfile(),body={...studio3DBinding(profile?.studio,engine,'abort',{}),action:'abort',cueId:context.cueId};await fetch('/api/vlampie-v5/media?game='+gameId,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Vlampie-V5':'1'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});}catch{engine.fail?.('Controleer de gestopte stemcue in het uitzendvenster. De afbreekbevestiging ontbreekt.');}};
 const stop=()=>{if(active)void abort(active);};engine.v5StopPrepared=stop;
 const handler=({text,planned,options,token})=>{
  const game=engine.game,document=engine.v5PresenterState,cue=game.plan.blocks[game.state.blockIndex],draft=document?.drafts.find(entry=>entry.sceneId===cue?.id),key=game.state.epoch+':'+game.state.blockIndex;
  if(disposed||game.id!==gameId||!planned||options.officialBall||options.bingoWindow||document?.gameId!==gameId||document.mode!=='auto'||!draft?.approved||draft.text.trim()!==text.trim())return false;
  const current=()=>!disposed&&engine.game.id===gameId&&engine.speechToken===token;
  if(key===baseline||played.has(key)){engine.speechEnded();return true;}played.add(key);
  const context={cueId:null,cancelled:false};active=context;
  void(async()=>{try{
   if(!canControl()||!engine.outputRouting)throw Error('Automatische opname vereist de bevoegde regie en het actieve uitzendvenster. Controleer de uitvoer.');
   const queued=await request(gameId,{...studio3DBinding(getProfile()?.studio,engine,'queue',{}),action:'queue',expectedRevision:document.revision,sceneId:cue.id,target:'program',automatic:true});const cueId=queued.result?.cueId;if(!cueId)throw Error('Geen voorbereide spreekcue bevestigd.');engine.v5PresenterState=queued;context.cueId=cueId;if(context.cancelled||!current()){await abort(context);return;}
   const requestedAt=Date.now(),deadline=requestedAt+1800000;let started=false;
   while(current()&&Date.now()<deadline){const response=await fetch('/api/vlampie-v5/media?game='+gameId,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000)}),media=await response.json();if(!response.ok)throw Error(media.error?.message||'De uitzendmix kon niet worden gecontroleerd.');const entry=media.queue?.find(item=>item.cueId===cueId);if(!entry)throw Error('De klaargezette opname ontbreekt.');if(media.hold||entry.autoIntent?.armed===false&&entry.requestedStatus!=='playing'&&!['playing','ended'].includes(entry.status))throw Error('De automatische opname is ontwapend. Controleer de show en neem daarna bewust een nieuwe cue.');if(['aborted','skipped'].includes(entry.status)||entry.preparation?.status==='failed'||entry.preparation?.status==='stale')throw Error('De opname is niet vrijgegeven. Controleer goedkeuring en uitzendvenster.');if(entry.status==='playing'){started=true;engine.voicePhase='playing';engine.audio.duck(true);engine.emit();}if(entry.status==='ended'){if(!started&&!entry.observed?.at)throw Error('Geen daadwerkelijk afspelen bevestigd.');if(current())engine.speechEnded();return;}if(!started&&Date.now()-requestedAt>20000)throw Error('Het uitzendvenster heeft de opname niet op tijd bevestigd.');await pause(350);}
   if(current())throw Error('De opname kreeg geen afspeelbevestiging.');
  }catch(cause){await abort(context);if(current())engine.speechFailed(cause.message);}finally{if(active===context)active=null;}})();return true;
 };
 engine.v5PreparedSpeech=handler;
 return ()=>{disposed=true;clearInterval(timer);if(active)void abort(active);if(engine.v5PreparedSpeech===handler)engine.v5PreparedSpeech=null;if(engine.v5StopPrepared===stop)engine.v5StopPrepared=null;};
}
