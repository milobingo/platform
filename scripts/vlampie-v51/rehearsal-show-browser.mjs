/** Test-only controller access on the already authenticated full-show page.
 * It invokes ordinary controllers and never creates another game/producer. */
export function installV51ShowBrowser(binding){
 const targets={'25adab81-caf4-4f25-b6c0-2cc3a30ba93a':'c5b67543-005d-42cc-9b80-1c0c36305683','ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6':'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0'},gameId=binding.gameId,marker=targets[gameId],owner='23258f80-b4b4-490b-84a3-81cf5ae0416e',uuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||'');
 const fail=()=>{throw Error('De gewone bediening hoort niet bij deze actuele besloten V5.1-show.');};
 if(!Object.hasOwn(targets,gameId)||binding.marker!==marker||binding.ownerId!==owner||!Number.isSafeInteger(binding.expiresAt)||binding.expiresAt<=Date.now()||!Number.isInteger(binding.generation)||binding.generation<1||!uuid(binding.clientId)||!uuid(binding.instanceId))fail();
 function engine(){
  if(Date.now()>=binding.expiresAt||location.origin!=='https://milo-staging.dgwebservices.nl'||location.hash!=='#/vlampie-v5/'+gameId)fail();
  const element=document.querySelector('.v5-workspace');if(!element)fail();let root=element[Object.keys(element).find(key=>key.startsWith('__reactFiber$'))];while(root?.return)root=root.return;const queue=[root],seen=new Set();let e;
  while(queue.length&&seen.size<50000){const node=queue.pop();if(!node||seen.has(node))continue;seen.add(node);if(node.memoizedProps?.engine?.game?.id===gameId){e=node.memoizedProps.engine;break;}if(node.child)queue.push(node.child);if(node.sibling)queue.push(node.sibling);}
  const g=e?.game,p=e?.bridge?.latest?.producer;if(!e||e.demo||e.isOutput||!e.vlampieV51Presenter||g.ownerId!==owner||g.brandId!=='vlampie'||g.technicalFixture?.marker!==marker||g.technicalFixture.broadcastReadyVersion!==51||g.technicalFixture.v51?.kind!=='complete-show'||JSON.stringify(g.technicalFixture.capabilities)!=='["presenter","gpt-live","rehearsal"]'||e.clientId!==binding.clientId||e.bridge.id!==binding.instanceId||p?.id!==binding.clientId||p.instanceId!==binding.instanceId||p.generation!==binding.generation||p.until<=Date.now()||g.state.control?.id!==binding.clientId||g.state.control.until<=Date.now())fail();return e;
 }
 let advanceGate=null;
 function read(){const e=engine(),s=e.game.state;return {version:1,gameId,generation:binding.generation,at:Date.now(),status:e.game.status,epoch:s.epoch,blockIndex:s.blockIndex,roundIndex:s.roundIndex,goalIndex:s.goalIndex,drawn:[...s.drawn],lastNumber:s.lastCommit?.number??null,lastCommitId:s.lastCommit?.token??null,paused:s.paused,pending:!!s.pending,windowOpen:s.window?.status==='open',resultId:s.resultId||null,goalWon:s.goalWon===true,holdId:s.drawHold?.id||null,voicePhase:e.voicePhase,speechFailed:!!e.failedSpeech,caption:e.caption||'',directorFlow:!!e.director.flow,outputConnected:!!e.bridge.connected,outputRouting:!!e.bridge.routing,audioPreparation:e.preparedAudio?.state?{complete:e.preparedAudio.state.complete,fingerprint:e.preparedAudio.state.fingerprint,ready:e.preparedAudio.state.ready,total:e.preparedAudio.state.total}:null,outputAudioPreparation:e.bridge.latest?.output?.audioPreparation||null,runner:{active:e.runner.active,index:e.runner.index,phase:e.runner.phase,autoDraw:e.runner.autoDraw===true}};}
 async function action(input){
  const e=engine();if(!uuid(input?.requestId))fail();
  if(input.name==='refresh'){await e.refresh();return read();}
  if(input.name==='pause'){if(typeof input.paused!=='boolean'||await e.pause(input.paused)!==true)fail();return read();}
  if(input.name==='test-sound'){const result=await e.bridge.testSound();return {...read(),testSound:{id:result.id,status:result.status,at:result.at}};}
  if(input.name==='rundown-cue'){
   await e.refresh();const index=e.game.plan.blocks.findIndex(block=>block.id===input.blockId),block=e.game.plan.blocks[index];if(index!==e.game.state.blockIndex||!block||['round','call'].includes(block.type)||e.game.state.resultId||e.game.state.drawHold)fail();
   if(advanceGate&&advanceGate.blockId!==block.id)fail();if(!advanceGate){const original=e.runner.beforeAdvance;advanceGate={blockId:block.id,original};e.runner.beforeAdvance=target=>target===index?original?.(target):false;}
   if(!e.runner.active)await e.resumeRegie();e.runner.autoDraw=false;if(await e.pause(false)!==true)fail();await e.cue(index);return read();
  }
  if(input.name==='rundown-end'){
   if(advanceGate?.blockId!==input.blockId||e.director.flow||e.voicePhase!=='idle')fail();if(await e.pause(true)!==true)fail();e.runner.beforeAdvance=advanceGate.original;advanceGate=null;e.runner.stop();e.emit();return read();
  }
  if(input.name==='recover-ball'){
   await e.refresh();const prepared=e.preparedAudio?.state,loaded=e.bridge.latest?.output?.audioPreparation;if(prepared?.complete!==true||!Number.isInteger(prepared.total)||prepared.total<1||prepared.ready!==prepared.total||loaded?.fingerprint!==prepared.fingerprint||loaded.ready!==prepared.total||loaded.total!==prepared.total||loaded.error)fail();const s=e.game.state,f=e.failedSpeech,b=f?.options?.officialBall,ball=e.stage().officialBall;if(s.paused!==true||s.lastCommit?.token!==input.commitId||s.lastCommit.number!==input.number||s.epoch!==input.epoch||s.pending||s.resultId||s.callId||s.drawHold||s.window?.status==='open'||e.runner.active||e.runner.autoDraw||e.voicePhase!=='idle'||!e.runner.voiceFailed||!f||f.options?.preparedOnly!==true||b?.gameId!==gameId||b.epoch!==input.epoch||b.commitId!==input.commitId||b.number!==input.number||!ball||!['gameId','roundIndex','epoch','commitId','index','number','at','policyVersion'].every(key=>b[key]===ball[key])||!e.bridge.connected||!e.bridge.routing)fail();
   const original=e.post;let pauses=0;e.post=function(action,body={}){if(action==='pause'){pauses++;return original.call(this,action,{...body,requestId:input.requestId});}return original.call(this,action,body);};try{if(await e.pause(false)!==true||pauses!==1)fail();}finally{e.post=original;}return read();
  }
  if(input.name==='speak-ball'){
   await e.refresh();const ball=e.stage().officialBall;if(!ball||e.game.state.lastCommit?.token!==input.commitId||e.game.state.lastCommit.number!==input.number||e.game.state.epoch!==input.epoch||e.game.state.pending||e.game.state.resultId||e.game.state.drawHold)fail();
   await e.speakOfficialBall(ball);return read();
  }
  if(input.name==='block-line'){
   const block=e.game.plan.blocks[e.game.state.blockIndex];if(!block||block.type==='round'||block.type==='call'||block.id!==input.blockId||!Number.isInteger(input.turnIndex)||input.turnIndex<0)fail();const turn=block.dialogue?.[input.turnIndex]||(input.turnIndex===0?{text:block.text,speakerId:block.speakerId}:null);if(!turn?.text?.trim()||e.voicePhase!=='idle')fail();e.speak(turn.text,turn.speakerId||e.hostId,e.voiceMode,true,{preparedOnly:true});return read();
  }
  if(input.name==='result-fallback-release'){
   if(gameId!=='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6')fail();await e.refresh();const result=e.game.results[7],state=e.game.state;if(!result||e.game.results.length!==8||result.id!==input.resultId||result.minigame!=='plingo'||result.roundIndex!==2||result.goalIndex!==1||e.game.results.slice(0,7).some(r=>!r.acknowledged)||state.pending||state.callId||state.drawHold||state.window?.status==='open'||state.paused!==true||e.voicePhase!=='idle')fail();if(result.acknowledged)return {...read(),alreadyApplied:true};if(state.resultId!==result.id)fail();
   const response=await fetch('/api/studio-3d?game='+gameId,{credentials:'same-origin',cache:'no-store'}),view=await response.json(),p=view.resultPresentation;if(!response.ok||view.producer?.generation!==binding.generation||view.producer.id!==binding.clientId||view.producer.instanceId!==binding.instanceId||view.programme?.source!=='2d'||view.programme.outputStatus!=='verified'||view.compositor?.outputProof?.audioOwner!=='existing-output'||p?.id!==input.presentationId||p.resultId!==result.id||p.mode!=='announcement')fail();
   const original=e.post;let used=0;e.post=function(action,body={}){if(action==='native-result-start')fail();if(action==='finish-result'){used++;return original.call(this,action,{...body,requestId:input.requestId});}return original.call(this,action,body);};try{await e.resultNext({v5PresentationId:input.presentationId,revealConfirmed:true,fallbackConfirmed:true});if(used!==1)fail();}finally{e.post=original;}return read();
  }
  if(input.name==='result-release'){
   await e.refresh();const result=e.game.results.find(result=>result.id===input.resultId);if(!result)fail();if(result.acknowledged)return {...read(),alreadyApplied:true};if(e.game.state.resultId!==result.id||e.voicePhase!=='idle')fail();
   const response=await fetch('/api/studio-3d?game='+gameId,{credentials:'same-origin',cache:'no-store'}),view=await response.json(),p=view.resultPresentation;if(!response.ok||view.producer?.generation!==binding.generation||view.producer.id!==binding.clientId||view.programme?.source!=='3d'||view.programme.outputStatus!=='verified'||p?.id!==input.presentationId||p.resultId!==result.id||p.nativeStatus!=='applied')fail();
   const original=e.post;let used=0;e.post=function(action,body={}){if(['native-result-start','finish-result'].includes(action)){used++;return original.call(this,action,{...body,requestId:input.requestId});}return original.call(this,action,body);};try{await e.resultNext({v5PresentationId:input.presentationId,revealConfirmed:true,...(input.nativeEndEvidence?{nativeEndEvidence:input.nativeEndEvidence}:{})});if(used!==1)fail();}finally{e.post=original;}return read();
  }
  fail();
 }
 window.vlampieV51ShowRehearsal={read,action};return {installed:true,gameId,generation:binding.generation,automaticMutation:false};
}
