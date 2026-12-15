import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {grandPrepareName} from '../../scripts/vlampie-v5/private-grand-probe.mjs';

test('Grand preparation retries one identity, never starts programme, and targets only the active move',async({page},info)=>{
 const root=fileURLToPath(new URL('../..',import.meta.url)),origin=new URL(info.project.use.baseURL).origin;
 const result=await build({stdin:{resolveDir:root,loader:'jsx',contents:`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import Moves from './frontend/VlampieV5CameraMoves.jsx';import './frontend/vlampie-v5-workspace.css';window.__requests=[];function App(){const[studio,setStudio]=useState({preview:{},cameraMove:null}),[disabled,setDisabled]=useState(false);window.__setStudio=setStudio;return <Moves showId="fictitious-show" studio={studio} disabled={disabled} capabilities={{moves:['grand-opening','grand-intro','grand-finale'],functions:['camera.move.prepare','camera.move.pause','camera.move.resume','camera.move.cancel']}} onPrepare={(move,moveId)=>{window.__requests.push({type:'prepare',move,moveId});setDisabled(true);setTimeout(()=>setDisabled(false),100);}} command={(type,payload)=>window.__requests.push({type,...payload})}/>;}createRoot(document.getElementById('root')).render(<App/>);`},bundle:true,format:'iife',write:false,outfile:'/tmp/v5-grand-ui.js',logLevel:'silent'});
 const js=result.outputFiles.find(f=>f.path.endsWith('.js')).text,css=result.outputFiles.find(f=>f.path.endsWith('.css')).text;
 await page.route(origin+'/__v5-grand-ui',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="nl"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><body><div id="root"></div><script>'+js+'</script></body></html>'}));
 await page.goto('/__v5-grand-ui');const opening=page.getByRole('button',{name:'Grand opening',exact:true});await opening.click();await expect(opening).toBeEnabled();await opening.click();
 let requests=await page.evaluate(()=>window.__requests);expect(requests).toHaveLength(2);expect(requests[0].moveId).toBe(requests[1].moveId);expect(requests.every(r=>r.type==='prepare')).toBe(true);
 const moveId=requests[0].moveId;await page.evaluate(({moveId})=>window.__setStudio({preview:{move:{id:moveId,move:'grand-opening',positionMs:0,durationMs:30000}},cameraMove:{id:moveId,move:'grand-opening',status:'paused',positionMs:7000,durationMs:30000,pauseReason:'studio-reconnected'}}),{moveId});
 await expect(page.getByText('In preview:',{exact:false})).toContainText('Grand opening');await expect(page.getByText('hersteld; hervat bewust',{exact:false})).toBeVisible();await page.getByRole('button',{name:'Hervat beweging',exact:true}).click();await page.getByRole('button',{name:'Stop beweging',exact:true}).click();requests=await page.evaluate(()=>window.__requests);expect(requests.slice(-2)).toEqual([{type:'camera.move.resume',moveId},{type:'camera.move.cancel',moveId}]);
 // The prepared label is a real UI state. A later conscious preparation is
 // a new identity, while the earlier uncertain-command history stays intact.
 await page.getByRole('button',{name:grandPrepareName('grand-opening')}).click();requests=await page.evaluate(()=>window.__requests);expect(requests.at(-1).type).toBe('prepare');expect(requests.at(-1).move).toBe('grand-opening');expect(requests.at(-1).moveId).not.toBe(moveId);expect(requests.filter(r=>r.type==='camera.move.take')).toHaveLength(0);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
