import {vlampieV22Profile} from '../server/vlampie-v5-minigames.js';
import {studio3DBinding} from './studio-3d-client.js';
import {vlampieV5Control} from './vlampie-v5-client.js';

// A projection onto the existing programme queue. No player, timer, audio owner or autoplay.
export class V5RundownMediaRuntime{
 constructor(engine,{fetcher=globalThis.fetch,now=Date.now}={}){this.engine=engine;this.fetcher=(...args)=>fetcher(...args);this.now=now;this.generation=0;this.lastPoll=0;this.pending=false;this.context=null;this.view={active:false,phase:'idle'};}
 block(){const e=this.engine;return !e.demo&&!e.isOutput&&e.game.status==='running'&&vlampieV22Profile(e.game)?e.game.plan.blocks[e.game.state.blockIndex]:null;}
 key(block=this.block()){return block?.v5Media?`${this.engine.game.id}:${this.engine.game.state.epoch}:${block.id}`:null;}
 snapshot(){return this.view;}
 readControl(profile){this.control=profile;this.controlReadAt=this.now();return vlampieV5Control(profile,this.engine,this.now());}
 set(fields){this.view={...this.view,...fields};this.engine.emit?.();}
 current(context){return !this.engine.disposed&&this.context===context&&context.generation===this.generation&&this.key()===context.key;}
 async json(path,body){const response=await this.fetcher(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000),...(body?{headers:{'Content-Type':'application/json','X-Vlampie-V5':'1'},body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok)throw Error(data.error?.message||'De draaiboekmedia is niet bevestigd.');return data;}
 contextFor(block,restored){const context={key:this.key(block),generation:++this.generation,gameId:this.engine.game.id,blockId:block.id,assetId:block.v5Media.assetId,cueId:block.id+':program',requestId:crypto.randomUUID()};this.context=context;this.engine.runner.mediaReady=false;this.view={active:true,blockId:block.id,cueId:context.cueId,phase:'waiting',status:null,ready:false,restored,reason:restored?'Bestaand mediamoment herstellen. Er wordt niets opnieuw klaargezet of afgespeeld.':'Mediacue klaarzetten. Afspelen vraagt inladen en een bewuste TAKE.'};return context;}
 async enter(block){if(!block?.v5Media||this.key(block)!==this.key())return false;const context=this.contextFor(block,false);this.engine.emit?.();return this.enqueue(context);}
 async enqueue(context=this.context){if(!context||!this.current(context)||this.pending)return false;this.pending=true;try{
  const profile=await this.json('/api/vlampie-v5?game='+context.gameId+'&regieId='+this.engine.clientId);if(!this.current(context))return false;if(!this.readControl(profile))throw Error('Alleen de actieve regisseur kan dit mediamoment klaarzetten. Verbind de regie opnieuw.');
  const document=await this.json('/api/vlampie-v5/media?game='+context.gameId,{...studio3DBinding(profile.studio,this.engine,'queue',{},context.requestId),action:'queue',cueId:context.cueId,assetId:context.assetId,target:'program'});if(this.current(context))this.accept(document,context);return true;
 }catch(error){if(this.current(context))this.set({phase:'error',ready:false,reason:error.message});return false;}finally{this.pending=false;}}
 accept(document,context){if(!this.current(context)||document.gameId!==context.gameId)return;this.engine.acceptProgramMediaView?.(document);const entry=document.queue?.find(item=>item.cueId===context.cueId&&item.assetId===context.assetId&&item.target==='program');
  const ended=entry?.status==='ended'&&entry.confirmed===true&&entry.observed?.state==='ended',stopped=['skipped','aborted'].includes(entry?.status)&&!!entry.operatorStop?.at;
  const ready=!!(ended||stopped);this.engine.runner.mediaReady=ready;this.set({phase:ready?'complete':entry?.status==='playing'?'playing':'waiting',ready,status:entry?.status||null,reason:ready?'Mediacue afgerond. Kies bewust Volgende cue.':!entry?'Dit herstelde mediamoment staat nog niet klaar. Zet het bewust klaar; er wordt niets automatisch ingehaald.':entry.status==='aborted'?'Afspelen mislukt. Controleer het bestand en breek het moment bewust af om verder te gaan.':entry.status==='playing'?'Media speelt in de bestaande uitzendmix. Het draaiboek wacht op het echte einde.':'Open Media: laad dit bestand in het uitzendvenster en kies bewust TAKE. Pauze of herstel speelt niets opnieuw af.'});
 }
 tick(){const block=this.block(),key=this.key(block);if(!key){if(this.context){this.context=null;this.generation++;this.view={active:false,phase:'idle'};this.engine.runner.mediaReady=false;}return;}if(this.context?.key!==key)this.contextFor(block,true);if(this.pending||this.now()-this.lastPoll<1000)return;this.lastPoll=this.now();const context=this.context;this.pending=true;void Promise.all([this.json('/api/vlampie-v5/media?game='+context.gameId),this.json('/api/vlampie-v5?game='+context.gameId+'&regieId='+this.engine.clientId)]).then(([data,profile])=>{if(this.current(context)){this.readControl(profile);this.accept(data,context);}}).catch(error=>{if(this.current(context)){this.engine.runner.mediaReady=false;this.set({phase:'error',ready:false,reason:error.message});}}).finally(()=>{this.pending=false;});}
 beforeAdvance(index){const block=this.block();if(!block?.v5Media||this.engine.game.plan.blocks[index]?.id===block.id)return true;if(this.engine.runner.mediaReady===true&&this.view.ready===true&&this.now()-this.controlReadAt<5000&&vlampieV5Control(this.control,this.engine,this.now()))return true;this.engine.notify?.('Rond de draaiboekmedia eerst af in Media: echt afspelen tot het einde, of bewust Overslaan/Afbreken.');return false;}
 retry(){return this.enqueue();}
 dispose(){this.generation++;this.context=null;this.view={active:false,phase:'idle'};}
}
