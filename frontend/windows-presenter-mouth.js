// Local, opt-in output adapter. Never opens a device, sends audio or modifies
// a call. klank.mjs uses the Windows Studio31/stem implementation (LF).
import {KlankModel} from './klank.mjs';
import {gewoneOproep,gewoneBron,gewoneToestemming} from './windows-gewone-oproep.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const rest=()=>[0,0,0,0,0,0];
const liveTrack=t=>t?.kind==='audio'&&t.readyState==='live'&&t.enabled===true&&!t.muted;
const approvedName=(value,call)=>typeof value==='string'&&value.length<=32&&
 value===call?.context?.callName&&/^\p{L}[\p{L}\p{M}]*(?:[-’']\p{L}[\p{L}\p{M}]*)*$/u.test(value);

// The official 1.2 second poll must have supplied this exact call. Heartbeats
// alone, the local draw hold and an old output snapshot cannot authorize it.
function current(output,gameId,callId,at){
 const {engine,api,call:c,media,audio,sessionCall}=output;
 if(!engine?.isOutput||engine.demo||engine.remoteStage?.gameId!==gameId||engine.remoteStage.cancelledAt||
    output.disposed||output.error||output.status!=='live'||!output.sessionReady||!output.outputReady()||
    api?.role!=='output'||api.disposed||api.call!==c||api.gameId!==gameId||!c||
    sessionCall?.id!==callId||sessionCall.gameId!==gameId||c.id!==callId||c.gameId!==gameId||
    c.transport!=='livekit'||c.phase!=='live'||c.simulated!==false||c.brandId!=='vlampie'||c.characterId!=='vlampie'||
    sessionCall.callProfile!==c.callProfile||
    c.switchingLive||c.mediaRevokedAt||c.drawHeld!==true||c.holdConfirmed!==true||
    !c.profileId||sessionCall.profileId!==c.profileId||sessionCall.liveAt!==c.liveAt||
    c.checks?.soundChecked!==true||c.checks.explanationGiven!==true)return false;
 const {callReceivedAt:received,callServerTime:server}=api,elapsed=at-received;
 if(![at,received,server,c.liveAt,c.liveUntil].every(Number.isSafeInteger)||
    elapsed<0||elapsed>3000||Math.abs(server-received)>5000||
    c.liveAt>server||server+elapsed>=c.liveUntil)return false;
 if(gewoneOproep(c)){
  if(!gewoneBron(output,c,at))return false;
 }else{
  const agreed=c.liveAgreement?.agreedAt;
  if(!(c.callProfile==='vlampie-v5-prepared-v1'&&c.mode==='prepared'||
       c.callProfile==='vlampie-v51-presenter-v1'&&['ai','prepared'].includes(c.mode))||
     !Number.isSafeInteger(agreed)||agreed<=0||agreed>c.liveAt||
     c.liveAgreement.profileId!==c.profileId||sessionCall.liveAgreement?.agreedAt!==agreed)return false;
 }
 const pub=media?.presenter,session=media?.session;
 if(media?.role!=='output'||media.disposed||session?.callId!==callId||session.target!=='live'||
    session.identity!==c.outputIdentity||session.identity!=='output-'+callId||
    !media.sessionValid()||!media.state.connected||!media.state.audioReady||
    !pub?.publication||pub.publication.isMuted||!liveTrack(pub.original)||!liveTrack(pub.clone)||
    !audio?.enabled||audio.callId!==callId||audio.phase!=='live'||audio.context?.state!=='running'||
    !output.guestReady())return false;
 const tracks=audio.presenterStream?.getAudioTracks();
 return tracks?.length===1&&tracks[0]===pub.original;
}

// Observe the voice upstream of the return bus: the public return also carries
// the magic chime and may carry another presenter. Nothing taps guest audio.
function speechSource({call,audio,activeSpeakerId,playing}){
 if(call.aiMuted||audio.aiMuted||!(audio.voice>0)||activeSpeakerId&&activeSpeakerId!=='vlampie')return null;
 if(call.mode==='prepared'){
  const task=audio.preparedTask;
  return playing&&audio.prepared&&task?.speech===true&&task.source===audio.preparedSource&&
   task.source!==audio.guestSource?
   audio.preparedSource:null;
 }
 return !audio.prepared&&liveTrack(audio.presenterTrack)&&audio.presenterTrack!==audio.guestTrack&&
  audio.presenterSource!==audio.guestSource?
  audio.presenterSource:null;
}

/** Synchronous, one-way Windows callback. null revokes this binding.
 * The receiver must independently check the paired show, call, sequence and
 * age, and clear the face and name on expiry even if the browser disappears.
 */
export class WindowsPresenterMouth {
 constructor(output,{gameId,callId,onFrame,approvedFirstName}={}){
  if(typeof gameId!=='string'||typeof callId!=='string'||!uuid.test(gameId)||!uuid.test(callId)||
     typeof onFrame!=='function'||!current(output,gameId,callId,output.now()))
   throw Error('Geen actuele toestemming voor dit livegesprek met Vlampie.');
  if(approvedFirstName!==undefined&&!approvedName(approvedFirstName,output.call))
   throw Error('Gebruik uitsluitend de vrijgegeven voornaam van deze oproep.');
  this.output=output;this.gameId=gameId;this.callId=callId;this.onFrame=onFrame;
  this.firstName=approvedFirstName;this.epoch=output.epoch;this.context=output.audio.context;
  this.presenter=output.media.presenter;this.seq=0;
  this.model=new KlankModel(this.context.sampleRate);
  this.samples=new Float32Array(this.model.n);
 }
 start(){
  if(this.closed||this.timer!==undefined)return;
  this.timer=setInterval(()=>this.sample(),1000/60);
  this.timer?.unref?.();
  this.sample();
 }
 disconnect(){
  // Only release our own analyser, never an existing programme/return edge.
  if(this.node)try{this.node.disconnect(this.analyser);}catch{}
  this.node=null;this.analyser=null;this.samples.fill(0);this.model.reset();
 }
 verify(){
  if(this.closed)return false;
  try{
   const out=this.output,at=out.now();
   if(out.epoch===this.epoch&&out.audio?.context===this.context&&out.media?.presenter===this.presenter&&
      current(out,this.gameId,this.callId,at))return true;
  }catch{}
  this.close();return false;
 }
 sample(){
  if(!this.verify())return;
  try{
   const out=this.output,at=out.now();
   if(this.firstName&&(!approvedName(this.firstName,out.call)||gewoneOproep(out.call)&&
      !gewoneToestemming(out.api,out.call,at,{naam:true,live:true})))this.firstName=undefined;
   const source=speechSource(out);
   if(source!==this.node){
    this.disconnect();
    if(source){
     const analyser=this.context.createAnalyser();
     analyser.fftSize=this.model.n;
     source.connect(analyser);
     this.node=source;this.analyser=analyser;
    }
   }
   let weights=rest();
   if(this.analyser){
    this.analyser.getFloatTimeDomainData(this.samples);
    weights=this.model.frame(this.samples);
    if(!weights.every(v=>Number.isInteger(v)&&v>=0&&v<=100))return this.close();
   }
   const frame={gameId:this.gameId,callId:this.callId,seq:++this.seq,at,weights};
   if(this.firstName)frame.firstName=this.firstName;
   const result=this.onFrame(frame);
   if(result===false)this.close();
   else result?.catch?.(()=>this.close());
  }catch{this.close();}
 }
 close(){
  if(this.closed)return;
  this.closed=true;clearInterval(this.timer);
  this.disconnect();
  const fn=this.onFrame;
  if(this.output.windowsMouth===this)this.output.windowsMouth=null;
  this.output=this.onFrame=this.context=this.presenter=this.firstName=null;
  try{fn(null)?.catch?.(()=>{});}catch{}
 }
}
