import {deckSystemRequest} from './regiedeck-client.js';

export async function executeDeckCommand(command,{engine,gameId,binding,ensure,request=deckSystemRequest}){
 ensure();const name=command.action,payload=command.payload||{},id=command.id;
 if(['pause','resume','emergency'].includes(name)){
  const paused=name!=='resume',receipt={requestId:id+'-'+name,remoteCommandId:id};
  if(name==='emergency'){await engine.post('pause',{paused:true,...receipt});engine.director?.pause();}
  else if(await engine.pause(paused,receipt)===false)throw Error('De bestaande regie heeft de pauze of hervatting geweigerd.');
  ensure();await engine.post('pause',{paused,...receipt});
  if(name==='emergency'){engine.stopSpeech();engine.audio?.pause();if(payload.fallback)await request('/api/studio-3d?game='+gameId,{...binding,action:'source-take',source:'2d',transition:'cut',durationMs:0,requestId:id},'X-Milo-Studio-3D');}
 }else if(name==='camera.prepare'){engine.previewCamera=payload.camera;engine.emit();}
 else if(name==='camera.take'){if(engine.previewCamera!==payload.camera)throw Error('De preview op de regietafel is gewijzigd.');await engine.takeScene();}
 else if(name==='draw')await engine.draw();
 else if(name==='start')await engine.start();
 else if(name==='cue.next'){
  if(engine.game.plan.blocks[engine.game.state.blockIndex+1]?.id!==payload.cueId)throw Error('De volgende cue is gewijzigd.');engine.nextCue();
 }else if(name==='preshow')await request('/api/bingo/games/'+gameId+'/moments',{regieId:engine.clientId,requestId:id,action:{type:'preshow',...payload}},'X-Vlampie-Bingo');
 else if(name==='studio.command'||name==='source.take'){
  const fresh=await request('/api/studio-3d?game='+gameId);ensure();
  if((name==='studio.command'&&payload.type==='camera.take'&&fresh.preview?.camera!==payload.payload.camera)||(name==='source.take'&&payload.source==='3d'&&fresh.preview?.camera!==payload.camera))throw Error('De preview is gewijzigd; de oude TAKE wordt niet uitgevoerd.');
  await request('/api/studio-3d?game='+gameId,{...binding,requestId:id,...(name==='studio.command'?{action:'command',...payload}:{action:'source-take',source:payload.source,transition:'cut',durationMs:0,...(payload.source==='3d'?{camera:payload.camera}:{})})},'X-Milo-Studio-3D');
 }else if(name.startsWith('media.'))await request('/api/vlampie-v5/media?game='+gameId,{...binding,regieId:engine.clientId,requestId:id,action:name.split('.')[1],...payload},'X-Vlampie-V5');
 else if(name==='moment')await request('/api/bingo/games/'+gameId+'/moments',{regieId:engine.clientId,requestId:id,action:payload.action},'X-Vlampie-Bingo');
 else throw Error('Deze opdracht is niet door de regietafel herkend.');
 ensure();
}
