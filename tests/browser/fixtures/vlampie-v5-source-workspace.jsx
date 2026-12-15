import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import Workspace from '../../../frontend/VlampieV5Workspace.jsx';
import '../../../frontend/studio.css';

// Real workspace and normal fetch entry points. Server answers and Stage are
// explicitly isolated fixtures: this is UI intent evidence, not native/OBS proof.
const fixture=window.__sourceFixture;
const engine=window.__sourceEngine={game:fixture.game,clientId:fixture.clientId,bridge:{id:fixture.instanceId,mixer:{},latest:{output:{id:'SYNTHETIC-EXISTING-AUDIO-OWNER'}}},director:{paused:true,busy:false},previewCamera:'wide',runner:{active:true,index:fixture.game.state.blockIndex,kind:'round',phase:'drawing',autoDraw:false},refresh:async()=>{},previewStage(){return {production:'vlampie',paused:true};},emit(){window.__updateSource();},post:async()=>{},pause:async paused=>{window.__sourceActions.push({action:'official-pause',paused});if(!fixture.rejectPause){engine.game={...engine.game,state:{...engine.game.state,paused}};engine.emit();return true;}return false;},takeScene:async()=>{window.__sourceActions.push({action:'local-2d-take'});}};
window.__sourceActions=[];
function App(){const[,update]=useState(0);window.__updateSource=()=>update(value=>value+1);const s={game:engine.game,demo:false,production:'vlampie',working:false,now:Date.now(),stage:{production:'vlampie',paused:true,mouth:0},runner:engine.runner,previewCamera:engine.previewCamera,voicePhase:'idle',outputRouting:true,outputConnected:true,outputPreparation:{audioActivated:true},characters:[]};return <><p>AFGESCHERMDE UI-PROEF · synthetische server/engine · stilstaande 2D-referentie · geen uitzending</p><Workspace s={s} engine={engine} initialProfile={fixture.profile}/></>;}
createRoot(document.getElementById('root')).render(<App/>);
