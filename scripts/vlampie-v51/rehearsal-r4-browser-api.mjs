/** Exact R4 variant, prepared offline. Original R2 implementation remains unchanged. */
import {PRIVATE_FIXTURE_ORIGIN,PRIVATE_FIXTURE_ACCOUNTS} from '../vlampie-v5/private-fixture-targets.mjs';
import {V51_REHEARSAL_TARGETS} from '../../server/vlampie-v51-policy.js';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';

const hostActions=['generate','start','activate','reserve','commit','pause','finish-result','delivery','finish','heartbeat','presentation-recover'];
const familyActions=['register','begin','claim'];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export function v51BrowserRequestAllowed(gameId,role,path,body,header){
 if(!Object.hasOwn(V51_REHEARSAL_TARGETS,gameId)||!['regie','player'].includes(role)||typeof path!=='string')return false;
 const base='/api/bingo/games/'+gameId;if(!body)return path===base||role==='regie'&&path==='/api/studio-3d?game='+gameId;
 if(header==='X-Vlampie-Bingo')return path.startsWith(base+'/')&&(role==='regie'?hostActions:familyActions).includes(path.slice(base.length+1));
 return role==='regie'&&header==='X-Milo-Studio-3D'&&path==='/api/studio-3d?game='+gameId&&(['prepare-result','source-take','command'].includes(body.action)||gameId==='6927c706-5b2c-4170-8499-9d9a90af449e'&&body.action==='fallback-result');
}
/** Ordinary fetch in the existing authenticated page. No cookie, password,
 * service key, SDK login, provider grant or new browser context is exported. */
export async function createV51BrowserProbes({gameId,marker,ownerPage,familyPages,expiresAt,sleep=pause,now=Date.now}){
 check(Object.hasOwn(V51_REHEARSAL_TARGETS,gameId)&&marker===V51_REHEARSAL_TARGETS[gameId]&&ownerPage&&Array.isArray(familyPages)&&familyPages.length===2&&(expiresAt===undefined||Number.isSafeInteger(expiresAt)&&expiresAt>now()),'v51_browser_api_scope');
 const pages=[ownerPage,...familyPages],probes=[];
 for(const [index,page]of pages.entries()){
  const expected=PRIVATE_FIXTURE_ACCOUNTS[index];
  const currentPage=()=>{check(expiresAt===undefined||Number.isSafeInteger(expiresAt)&&expiresAt>now(),'v51_browser_api_expired');let url;try{url=new URL(page.url());}catch{check(false,'v51_browser_api_page');}check(url.origin===PRIVATE_FIXTURE_ORIGIN&&(index===0?url.pathname==='/'&&url.hash==='#/vlampie-v5/'+gameId:url.pathname==='/spelen'&&url.searchParams.get('spel')===gameId),'v51_browser_api_page');};
  currentPage();const identity=await page.evaluate(async expectedHref=>{if(location.href!==expectedHref)throw Error('The selected rehearsal page changed.');const response=await fetch('/api/player/session',{credentials:'same-origin',cache:'no-store'});return {ok:response.ok,value:await response.json()};},page.url());
  check(identity.ok&&identity.value.authenticated===true&&identity.value.accountId===expected.id&&identity.value.host===(index===0),'v51_browser_api_identity');
  if(index>0)check(identity.value.family?.profiles.some(profile=>profile.id===expected.profileId&&profile.name===expected.name),'v51_browser_api_child');
  probes.push({api:async(path,body,header='X-Vlampie-Bingo')=>{
   currentPage();const expectedHref=page.url(),bodySnapshot=body?structuredClone(body):null,bodyJSON=bodySnapshot?JSON.stringify(bodySnapshot):null;
   for(let attempt=0;attempt<3;attempt++){
   currentPage();check(page.url()===expectedHref&&v51BrowserRequestAllowed(gameId,expected.role,path,bodySnapshot,header),'v51_browser_api_request');
   const response=await page.evaluate(async({path,bodyJSON,header,expectedHref})=>{
    if(location.href!==expectedHref)throw Error('The selected rehearsal page changed.');
    const response=await fetch(path,{method:bodyJSON?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),headers:bodyJSON?{'Content-Type':'application/json',[header]:'1'}:{},...(bodyJSON?{body:bodyJSON}:{})});
    return {ok:response.ok,status:response.status,value:await response.json()};
   },{path,bodyJSON,header,expectedHref});
   if(!response.ok&&response.status===409&&response.value?.error?.code==='conflict'&&bodySnapshot&&uuid(bodySnapshot.requestId)&&attempt<2){await sleep((attempt+1)*100);continue;}
   if(!response.ok)throw Object.assign(Error('De normale V5.1-serveractie is geweigerd.'),{safeStatus:response.status,safeCode:/^[a-z0-9_]{1,90}$/.test(response.value.error?.code||'')?response.value.error.code:'v51_browser_api_failed'});
   return response.value;
   }
  }});
 }
 return probes;
}
