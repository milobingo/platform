// Only use for scenarios specific to the earlier multi-brand console. Keep
// transport fixtures, APIs, observations and all input handling in the test.
// Vlampie scenarios must exercise the default Next.js entry.
import {build} from 'esbuild';
let bundle;
async function classic(){
 const {outputFiles}=await build({
  entryPoints:['frontend/classic-entry.jsx'],bundle:true,minify:true,write:false,
  format:'esm',platform:'browser',target:'es2022',jsx:'automatic',outdir:'out',
  external:['/assets/*'],define:{'process.env.NODE_ENV':'"production"'}
 });
 const text=ext=>outputFiles.find(f=>f.path.endsWith(ext)).text;
 return '<!doctype html><html lang="nl" data-workspace="react-sterrenplein"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>html,body{margin:0;min-height:100%}*{box-sizing:border-box}button,input{font:inherit}'+text('.css')+'</style></head><body><div id="root"></div><script type="module">'+text('.js').replaceAll(/<\/script/gi,'<\\/script')+'</script></body></html>';
}
export async function openClassicStudio(page){
 const body=await (bundle??=classic());
 await page.route(url=>url.pathname==='/'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname),route=>
   route.request().isNavigationRequest()&&route.request().method()==='GET'?
    route.fulfill({contentType:'text/html; charset=utf-8',body}):route.fallback());
}
