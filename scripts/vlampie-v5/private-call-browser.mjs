/** Test-only, read-only media observation plus the existing UI controllers.
 * Loaded by the private browser driver, never by the deployed application.
 */
export function installPrivateCallBrowser({gameId,generation,fixtureMarker,role,callOnly2d=false}){
 if(!['host','family','receiver'].includes(role))throw Error('Ongeldige technische browserrol.');
 if(callOnly2d&&(gameId!=='cedb402c-8da7-4b0f-87ce-b3743ab0b266'||fixtureMarker!=='a24da9e1-a555-45f4-9029-c2c6de0c435c'))throw Error('De afzonderlijke 2D-oproepproef hoort bij een andere fixture.');
 void window.vlampiePrivateCallProbe?.dispose();
 const owned=new Map(),frequencies=[997,1433,1877];let audioContext;
 function props(test){
  const element=document.querySelector(role==='host'?'.v5-workspace':'.family-app');if(!element)throw Error('De echte showpagina ontbreekt.');
  const key=Object.keys(element).find(key=>key.startsWith('__reactFiber$'));let root=element[key];while(root?.return)root=root.return;
  const pending=[root],seen=new Set();while(pending.length&&seen.size<50000){const node=pending.pop();if(!node||seen.has(node))continue;seen.add(node);if(test(node.memoizedProps))return node.memoizedProps;if(node.child)pending.push(node.child);if(node.sibling)pending.push(node.sibling);}
  throw Error('De bestaande showbediening is nog niet beschikbaar.');
 }
 function engine(){const engine=props(p=>p?.engine?.game?.id===gameId&&p.engine.liveCalls).engine,g=engine.game;
  if(engine.demo||engine.isOutput||g.ownerId!=='23258f80-b4b4-490b-84a3-81cf5ae0416e'||g.brandId!=='vlampie'||g.vlampieV5?.profile!=='duindorp-v22'||g.technicalFixture?.marker!==fixtureMarker||g.technicalFixture.broadcastTag!=='vlampie-v5-private-broadcast-v1'||engine.bridge.latest?.producer?.generation!==generation||engine.bridge.latest.producer.id!==engine.clientId||engine.bridge.latest.producer.until<=Date.now()||g.state.control?.id!==engine.clientId||g.state.control.until<=Date.now())throw Error('De bestaande regie heeft geen geldige controle over deze afzonderlijke proef.');return engine;
 }
 function family(){return props(p=>p?.game?.id===gameId&&p.game.brandId==='vlampie'&&p.game.callProfile==='vlampie-v5-prepared-v1'&&p.game.programBroadcast?.privateRehearsal===true&&p.callState?.answer&&p.callState.confirmReturn);}
 const mediaHeld=game=>(game.vlampieV5Media?.queue||[]).some(c=>c.target==='program'&&!['ended','skipped','aborted'].includes(c.status)&&(c.status==='playing'||c.requestedStatus==='playing'));
 const safeCallOnly=engine=>engine.game.status==='running'&&engine.game.state.phase==='running'&&engine.game.state.paused===true&&engine.game.state.goalWon===false&&Array.isArray(engine.game.state.drawn)&&engine.game.state.drawn.length===0&&engine.runner?.autoDraw===false&&!engine.game.state.pending&&!engine.game.state.resultId&&engine.game.state.window?.status!=='open'&&!engine.game.state.window?.claims?.length&&!mediaHeld(engine.game);
 const callView=call=>call?{id:call.id,phase:call.phase,profileId:call.profileId,accountId:call.accountId,callName:call.context?.callName,privateProgramme:call.privateProgramme===true,mode:call.mode,callProfile:call.callProfile,drawHeld:call.drawHeld,resourcesClosed:call.resourcesClosed,endedAt:call.endedAt,aiMuted:call.aiMuted===true,magicReadyAt:call.magicReadyAt||null,magic:call.magic?{id:call.magic.id,choice:call.magic.choice,playedAt:call.magic.playedAt||null}:null,liveAgreed:!!call.liveAgreement?.agreedAt,checks:call.checks,media:call.media,returnState:call.returnState?{method:call.returnState.method,playerConfirmedAt:call.returnState.playerConfirmedAt,hostConfirmedAt:call.returnState.hostConfirmedAt}:null}:null;
 function snapshot(){
  if(role==='receiver')return {role,gameId};
  if(role==='host'){const e=engine(),state=e.liveCalls.getSnapshot();return {role,gameId,generation,owner:e.game.ownerId,status:e.game.status,phase:e.game.state.phase,autoDraw:e.runner?.autoDraw===true,mediaHold:mediaHeld(e.game),claimsPresent:!!e.game.state.window?.claims?.length,paused:e.game.state.paused,goalWon:e.game.state.goalWon===true,drawn:[...e.game.state.drawn],epoch:e.game.state.epoch,pending:!!e.game.state.pending,windowOpen:e.game.state.window?.status==='open',resultOpen:!!e.game.state.resultId,holdId:e.game.state.drawHold?.id||null,programme:e.game.studio3d?.programme?.source||null,routing:e.bridge.routing,outputConnected:e.bridge.connected,busy:state.busy,call:callView(state.call),media:state.media,queue:state.queue.map(entry=>({id:entry.id,profileId:entry.profileId,accountId:entry.accountId,name:entry.name,headphones:entry.headphones,micChecked:entry.micChecked,connectionChecked:entry.connectionChecked,callConsentEnabled:entry.callConsentEnabled,technicalReadyAt:entry.technicalReadyAt,callPresenceAt:entry.callPresenceAt})),error:state.error};}
  const {game,callState,broadcast}=family();return {role,gameId,call:callView(callState.call),media:callState.media,busy:callState.busy,returnReported:callState.returnReported,error:callState.error,programme:broadcast?.getInfo?.()||null,books:game.books.map(book=>({id:book.id,profileId:book.profileId,accountId:book.accountId,name:book.name})),profiles:game.production.participation.map(entry=>({id:entry.id,profileId:entry.profileId,accountId:entry.accountId,name:entry.name,callConsentEnabled:entry.callConsentEnabled,micChecked:entry.micChecked,connectionChecked:entry.connectionChecked,headphones:entry.headphones}))};
 }
 async function hostAction({action,profileId,expectedCallId}){
  const e=engine(),r=e.liveCalls,s=e.game.state;let programmeTest;if(r.busy)throw Error('Wacht op de bestaande belactie.');
  if(action==='prepare'){
   if(callOnly2d&&!safeCallOnly(e))throw Error('De afzonderlijke 2D-oproepproef vereist een handmatig gepauzeerde veilige spelfase zonder media of claims.');
   if(!s.paused||s.pending||s.window?.status==='open'||s.resultId||s.drawHold||r.active||!e.bridge.connected||!e.bridge.routing)throw Error('Begin uitsluitend bij gepauzeerde, verbonden 2D-repetitie zonder andere blokkade.');
   const entry=r.queue().find(entry=>entry.profileId===profileId&&['Proefkind A','Proefkind B'].includes(entry.name));if(!entry||!e.game.rehearsalAccounts.includes(entry.accountId))throw Error('Kies alleen een vast fictief technisch gezin.');
   await r.prepare(entry.id,{callName:entry.name,pronunciation:'',reason:'Besloten technische proef met synthetische volwassen toon; geen echte deelnemer',note:''},90,'vlampie');
  }else{
   if(!expectedCallId||r.call?.id!==expectedCallId||r.call.callProfile!=='vlampie-v5-prepared-v1'||r.call.privateProgramme!==true||r.call.mode!=='prepared')throw Error('De actie hoort niet bij deze voorbereide technische oproep.');
   if(action==='private')await r.connectPrivate();
   else if(action==='backstage-check')await r.action('backstage-ready',{soundChecked:true,explanationGiven:true});
   else if(action==='live')await r.action('go-live',{contextConfirmed:true});
   else if(action==='live-muted'){await r.action('go-live',{contextConfirmed:true});if(r.call?.phase!=='live')throw Error('De normale live-overgang is niet bevestigd.');await r.action('ai-mute',{muted:true});if(r.call?.phase!=='live'||r.call.aiMuted!==true)throw Error('De normale presentatordemping is niet bevestigd.');}
   else if(action==='confirm-return')await r.action('confirm-return',{confirmed:true,manual:false,note:''});
   else if(action==='test-sound'){if(r.call.phase!=='returning'||!r.call.resourcesClosed||e.bridge.latest?.snapshot?.liveCall)throw Error('Sluit eerst het gesprek veilig af en herstel de normale programmaweergave.');programmeTest=await e.bridge.testSound();}
   else if(['ring','stage','thank','finish','cancel'].includes(action))await r.action(action);
   else if(action==='release-hold'){if(callOnly2d?!safeCallOnly(e)||s.drawHold?.id!==expectedCallId||r.call.phase!=='returned'||!r.call.resourcesClosed:!s.goalWon||!s.paused)throw Error('Deze proef geeft alleen de eigen veilig afgesloten belblokkade vrij bij een handmatige pauze.');await r.action('resume-draw');if(!e.game.state.paused)await e.pause(true);}
   else throw Error('Deze opdracht is geen technische belactie.');
  }
  return {...snapshot(),...(programmeTest?{programmeTest:{id:programmeTest.id,status:programmeTest.status,at:programmeTest.at}}:{})};
 }
 async function familyAction({action,expectedCallId}){
  const {callState:c}=family();if(action==='programme'){await c.resumeVideo();return snapshot();}
  if(!expectedCallId||c.call?.id!==expectedCallId||c.call.privateProgramme!==true||c.call.mode!=='prepared')throw Error('Deze oproep hoort niet bij dit technische gezin.');
  if(action==='answer')await c.answer({heard:true,cardsUpdated:true});
  else if(action==='agree')await c.agreeLive({agreed:true});
  else if(action==='return'){await c.resumeVideo();}
  else if(action==='confirm-return')await c.confirmReturn({heardNormalShow:true});
  else if(action==='choice')await c.chooseMagic('stars');
  else if(action==='decline')await c.decline();
  else throw Error('Deze opdracht is geen normale gezinsactie.');return snapshot();
 }
 function sources(){const tracks=new Map();for(const element of document.querySelectorAll('audio,video')){if(!element.srcObject?.getAudioTracks)continue;for(const track of element.srcObject.getAudioTracks()){const previous=tracks.get(track.id);if(!previous||element.paused===false&&element.muted===false)tracks.set(track.id,{track,element});}}return tracks;}
 async function sample(){
  const tracks=sources();if(tracks.size){audioContext??=new AudioContext();await audioContext.resume();}
  for(const [id,entry]of owned)if(!tracks.has(id)){entry.source.disconnect();entry.analyser.disconnect();owned.delete(id);}
  for(const [id,{track}]of tracks)if(!owned.has(id)){const source=audioContext.createMediaStreamSource(new MediaStream([track])),analyser=audioContext.createAnalyser();analyser.fftSize=8192;source.connect(analyser);owned.set(id,{source,analyser,data:new Float32Array(analyser.fftSize)});}
  const observed=[];for(const [id,{track,element}]of tracks){const entry=owned.get(id);entry.analyser.getFloatTimeDomainData(entry.data);let energy=0;for(const n of entry.data)energy+=n*n;const tones={};for(const frequency of frequencies){let re=0,im=0,weight=0;for(let i=0;i<entry.data.length;i++){const w=.5-.5*Math.cos(2*Math.PI*i/(entry.data.length-1)),value=entry.data[i]*w,phase=2*Math.PI*frequency*i/audioContext.sampleRate;re+=value*Math.cos(phase);im-=value*Math.sin(phase);weight+=w;}tones[frequency]=2*Math.hypot(re,im)/weight;}
   observed.push({trackId:id,readyState:track.readyState,muted:track.muted,elementPlaying:element.paused===false&&element.muted===false&&element.readyState>=2,kind:element.dataset.livekitAudio||'programme',rms:Math.sqrt(energy/entry.data.length),tones});}
  const video=[...document.querySelectorAll('video')].map(v=>({width:v.videoWidth,height:v.videoHeight,playing:!v.paused,frames:v.getVideoPlaybackQuality?.().totalVideoFrames||0}));return {version:1,gameId,at:Date.now(),role,sampleRate:audioContext?.sampleRate||null,tracks:observed,video,...(role==='receiver'?{}:{state:snapshot()})};
 }
 async function dispose(){for(const entry of owned.values()){entry.source.disconnect();entry.analyser.disconnect();}owned.clear();await audioContext?.close();}
 window.vlampiePrivateCallProbe={snapshot,hostAction,familyAction,sample,dispose};return {installed:true,role,gameId};
}
