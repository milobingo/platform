import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
/** CDP's default Playwright context can list incognito targets while newPage()
 * opens a cookie-empty default target. Create exactly one tab in the actual
 * existing target's context instead; never copy cookies or create a login. */
export async function createV51SameContextPage(browser,oldPage,{signal,now=Date.now,sleep=wait}={}){
 const pageSession=await oldPage.context().newCDPSession(oldPage);let target;
 try{target=(await pageSession.send('Target.getTargetInfo')).targetInfo;}finally{await pageSession.detach();}
 check(target?.type==='page'&&/^[A-Fa-f0-9]{32}$/.test(target.targetId||'')&&/^[A-Fa-f0-9]{32}$/.test(target.browserContextId||''),'v51_authority_target_context');
 const control=await browser.newBrowserCDPSession();let created;
 try{const actual=await control.send('Target.getBrowserContexts');check(actual.browserContextIds?.includes(target.browserContextId),'v51_authority_incognito_context');check(!signal?.aborted,'v51_authority_expired');created=await control.send('Target.createTarget',{url:'about:blank',browserContextId:target.browserContextId});check(/^[A-Fa-f0-9]{32}$/.test(created?.targetId||'')&&created.targetId!==target.targetId,'v51_authority_created_target');}finally{await control.detach();}
 const deadline=now()+10000;
 while(now()<deadline){check(!signal?.aborted,'v51_authority_expired');for(const page of browser.contexts().flatMap(c=>c.pages())){if(page===oldPage)continue;const s=await page.context().newCDPSession(page);let info;try{info=(await s.send('Target.getTargetInfo')).targetInfo;}finally{await s.detach();}if(info.targetId===created.targetId){check(info.type==='page'&&info.browserContextId===target.browserContextId,'v51_authority_new_target_context');return {page,receipt:{version:1,method:'actual-cdp-same-incognito-context',oldTargetId:target.targetId,targetId:created.targetId,browserContextId:target.browserContextId,at:now(),cookiesCopied:false,loginCreated:false}};}}await sleep(50);}
 check(false,'v51_authority_target_not_attached');
}
