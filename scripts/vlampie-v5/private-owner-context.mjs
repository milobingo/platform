import {PRIVATE_FIXTURE_ORIGIN,privateFixtureBinding} from './private-fixture-targets.mjs';
/** CDP's default Playwright context can represent pages from several real Chromium contexts. */
export function actualOwnerContextScope(value,ownerURL){
 if(!value||value.origin!==PRIVATE_FIXTURE_ORIGIN||!privateFixtureBinding(value.gameId,value.fixtureMarker,value.ownerId)||ownerURL!==PRIVATE_FIXTURE_ORIGIN+'/#/vlampie-v5/'+value.gameId)throw Error('private_owner_context_scope');
 return {origin:value.origin,gameId:value.gameId,fixtureMarker:value.fixtureMarker,ownerId:value.ownerId};
}
export async function pageInActualOwnerContext(browser,owner,scope,{timeoutMs=5000,clock=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 actualOwnerContextScope(scope,owner.url());
 if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>5000)throw Error('r3_context_timeout');
 const ownerSession=await owner.context().newCDPSession(owner);let ownerInfo;try{ownerInfo=(await ownerSession.send('Target.getTargetInfo')).targetInfo;}finally{await ownerSession.detach();}
 if(ownerInfo?.type!=='page'||!ownerInfo.browserContextId||!ownerInfo.targetId)throw Error('r3_owner_actual_context');
 const session=await browser.newBrowserCDPSession();let createdId,returned=false;
 const countCookies=async()=>{const result=await session.send('Storage.getCookies',{browserContextId:ownerInfo.browserContextId});if(!Array.isArray(result.cookies))throw Error('r3_context_cookie_inventory');return result.cookies.filter(c=>String(c.domain||'').replace(/^\./,'')==='milo-staging.dgwebservices.nl').length;};
 try{
  const ownerCookieCount=await countCookies();if(ownerCookieCount<1)throw Error('r3_owner_actual_cookie_count');
  const created=await session.send('Target.createTarget',{url:'about:blank',browserContextId:ownerInfo.browserContextId});createdId=created.targetId;if(!createdId||createdId===ownerInfo.targetId)throw Error('r3_context_new_target');
  const deadline=clock()+timeoutMs;
  for(let attempts=0;attempts<100&&clock()<=deadline;attempts++){
   for(const context of browser.contexts())for(const page of context.pages()){
    if(page===owner)continue;const candidate=await context.newCDPSession(page);let info;try{info=(await candidate.send('Target.getTargetInfo')).targetInfo;}finally{await candidate.detach();}
    if(info?.targetId!==createdId)continue;
    if(info.type!=='page'||info.browserContextId!==ownerInfo.browserContextId||page.url()!=='about:blank')throw Error('r3_context_binding');
    const newCookieCount=await countCookies();if(newCookieCount!==ownerCookieCount)throw Error('r3_context_cookie_count_changed');
    returned=true;return {page,targetId:createdId,browserContextId:info.browserContextId,ownerCookieCount,newCookieCount};
   }
   await sleep(50);
  }
  throw Error('r3_context_attach_timeout');
 }finally{if(createdId&&createdId!==ownerInfo.targetId&&!returned)await session.send('Target.closeTarget',{targetId:createdId}).catch(()=>{});await session.detach();}
}
