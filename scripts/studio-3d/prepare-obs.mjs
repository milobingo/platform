import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {connectObs,validateObsConfig,verifyObsLink} from './obs-compositor.mjs';
import {readPrivateFile} from './sidecar.mjs';

/** Prepare new scenes without replacing an existing source, changing programme,
 * enabling streaming, or creating another browser audio client. */
export async function prepareObs(obs,raw,obsLink,{verifyLink=verifyObsLink,credentialFiles=true}={}){
 const config=validateObsConfig(raw,{credentialFiles}),url=new URL(obsLink);
 await verifyLink(config,obsLink);
 const {currentProgramSceneName:originalProgramme,scenes=[]}=await obs.request('GetSceneList');
 if(!originalProgramme)throw Error('Wait for a ready OBS programme scene before preparing sources.');
 if(url.origin!==config.origin||url.pathname!=='/uitzending'||!/^#obs=[A-Za-z0-9._-]+$/.test(url.hash)||url.search)throw Error('Use the private OBS link of this environment.');
 const inputs=(await obs.request('GetInputList')).inputs||[];
 if(typeof config.unrealWindow!=='string'||!config.unrealWindow.trim())throw Error('Select the actual Unreal capture window.');
 const two=config.scenes['2d'],three=config.scenes['3d'];
 // Fail before writes when an existing named input has incompatible settings.
 for(const input of [{name:two.videoInput,kind:'browser_source'},{name:three.videoInput,kind:'game_capture'}]){
  const found=inputs.find(entry=>entry.inputName===input.name);
  if(found&&found.inputKind!==input.kind)throw Error('An existing OBS input has a different type. Choose new dedicated Milo names.');
 }
 const browser=inputs.find(entry=>entry.inputName===two.videoInput);
 if(browser){const settings=(await obs.request('GetInputSettings',{inputName:two.videoInput})).inputSettings;if(settings?.url!==obsLink||settings?.shutdown===true)throw Error('The existing browser input must use this OBS link and stay active. It was not overwritten.');}
 if(inputs.some(entry=>entry.inputName===three.videoInput)){const settings=(await obs.request('GetInputSettings',{inputName:three.videoInput})).inputSettings;if(settings?.capture_mode!=='window'||settings.window!==config.unrealWindow||settings.capture_audio===true)throw Error('The existing capture input belongs to another window. It was not overwritten.');}
 const existing=[];
 for(const name of [two.scene,three.scene])if(scenes.some(entry=>entry.sceneName===name))existing.push(name);else await obs.request('CreateScene',{sceneName:name});
 if(!browser)await obs.request('CreateInput',{sceneName:two.scene,inputName:two.videoInput,inputKind:'browser_source',inputSettings:{url:obsLink,width:1280,height:720,shutdown:false,restart_when_active:false,reroute_audio:true},sceneItemEnabled:true});
 if(!inputs.some(entry=>entry.inputName===three.videoInput))await obs.request('CreateInput',{sceneName:three.scene,inputName:three.videoInput,inputKind:'game_capture',inputSettings:{capture_mode:'window',window:config.unrealWindow,capture_cursor:false,capture_audio:false},sceneItemEnabled:true});
 const add=async(sceneName,sourceName)=>{const items=(await obs.request('GetSceneItemList',{sceneName})).sceneItems||[];const prior=items.find(entry=>entry.sourceName===sourceName);return prior?.sceneItemId??(await obs.request('CreateSceneItem',{sceneName,sourceName,sceneItemEnabled:true})).sceneItemId;};
 await add(two.scene,two.videoInput);const unrealItem=await add(three.scene,three.videoInput);
 const audioItem=await add(three.scene,two.videoInput);
 // Same browser instance keeps its audio lease. Its 2D pixels sit outside the
 // canvas in the Unreal scene, rather than disabling (and silencing) it.
 const canvas=await obs.request('GetVideoSettings');if(!(canvas.baseWidth>0&&canvas.baseHeight>0))throw Error('OBS did not report its canvas size.');
 if(!existing.includes(three.scene)){
  await obs.request('SetSceneItemTransform',{sceneName:three.scene,sceneItemId:audioItem,sceneItemTransform:{positionX:canvas.baseWidth,positionY:0,alignment:5,rotation:0,scaleX:1,scaleY:1}});
  await obs.request('SetSceneItemTransform',{sceneName:three.scene,sceneItemId:unrealItem,sceneItemTransform:{positionX:0,positionY:0,alignment:5,rotation:0,scaleX:1,scaleY:1,boundsType:'OBS_BOUNDS_STRETCH',boundsAlignment:5,boundsWidth:canvas.baseWidth,boundsHeight:canvas.baseHeight}});
 }else{const transform=(await obs.request('GetSceneItemTransform',{sceneName:three.scene,sceneItemId:audioItem})).sceneItemTransform;if(!(transform?.positionX>=canvas.baseWidth&&transform.alignment===5&&transform.rotation===0&&transform.scaleX>0&&transform.scaleY>0))throw Error('Move the existing shared browser image outside the 3D canvas with a top-left anchor and no rotation in OBS. Existing transforms were preserved.');}
 await obs.request('SetInputMute',{inputName:three.videoInput,inputMuted:true});
 await obs.request('SetInputAudioMonitorType',{inputName:two.videoInput,monitorType:'OBS_MONITORING_TYPE_NONE'});
 if((await obs.request('GetSceneList')).currentProgramSceneName!==originalProgramme)throw Error('The previous OBS programme could not be confirmed. Check OBS before continuing.');
 return {prepared:true,existingScenesPreserved:existing,programmeUnchanged:true,streamingStarted:false,audioInputsCreated:browser?0:1};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 let obs;
 try{
  if(process.argv.length!==3)throw Error('Use one private OBS configuration file.');
  const config=JSON.parse(await readPrivateFile(resolve(process.argv[2]))),password=await readPrivateFile(resolve(config.obsPasswordFile)),link=await readPrivateFile(resolve(config.obsLinkFile));
  obs=await connectObs(validateObsConfig(config).obsUrl,password);console.log(JSON.stringify(await prepareObs(obs,config,link)));
 }catch{process.stderr.write('OBS-voorbereiding niet bevestigd. Controleer privéconfiguratie en vrije Milo-bronnamen; bestaande invoer wordt niet overschreven.\n');process.exitCode=1;}
 finally{obs?.close();}
}
