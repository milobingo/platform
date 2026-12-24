// Separate, loopback-only browser rehearsal. No Next middleware, server runtime,
// environment variables, database, outbound requests or real player credentials.
import {context} from 'esbuild';
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,join,extname,sep} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const dev=join(root,'development');
const assets=await realpath(join(root,'public/assets'));
const port=4174;
const pages=new Map([
  ['/',['studio','Productie']],['/regie',['studio','Live regie']],['/klassiek',['studio','Show Studio']],
  ['/uitzending',['studio','Uitzending']],['/spelen',['family','Familie-app']],
  ['/bingo',['website','Doe mee']],['/login',['login','Aanmelden']],
  ['/spelregels',['rules','Spelregels']],['/verslag',['rules','Showverslag']],
  ['/mail/afmelden',['family','E-mailvoorkeuren']]
]);
for (const alias of ['/index.html','/studio-hub.html','/milo-studio.html']) pages.set(alias,pages.get('/'));
for (const alias of ['/player.html','/spelen/klassiek']) pages.set(alias,pages.get('/spelen'));
const types={'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff',
  '.webp':'image/webp','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg',
  '.pdf':'application/pdf','.mp3':'audio/mpeg','.wav':'audio/wav','.webm':'video/webm','.svg':'image/svg+xml'};
const policy="default-src 'self'; connect-src 'self' data: blob:; media-src 'self' data: blob:; img-src 'self' data: blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-src 'self' blob:; frame-ancestors 'self'; form-action 'self'; object-src 'none'; base-uri 'self'";
const documentFor=([entry,title])=>'<!doctype html><html lang="nl"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'+
  '<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#111a30">'+
  '<title>'+title+' · Vlampie’s Oudejaarsbingo</title><link rel="icon" href="/assets/brand/vlampie.webp">'+
  '<link rel="stylesheet" href="/app/'+entry+'.css"><script type="module" src="/app/'+entry+'.js"></script>'+
  '</head><body><div id="root"><div class="app-loading">De studio wordt klaargezet…</div></div></body></html>';

const adapters=new Set(['storage.js','studio-api.js','regie-api.js','familie-api.js','broadcast.js','concepts.js']);
let files = new Map();
const bundle=await context({
  absWorkingDir:root,entryPoints:Object.fromEntries([...new Set([...pages.values()].map(([key])=>key))].map(k=>[k,'development/'+k+'.jsx'])),
  bundle:true,format:'esm',splitting:true,jsx:'automatic',minify:true,write:false,
  outdir:'dist/app',target:'es2022',external:['/assets/*'],define:{__VLAMPIE_DEV__:'true','process.env.NODE_ENV':'"production"'},
  plugins:[{name:'rehearsal',setup(build){
    build.onResolve({filter:/^\..*\.jsx?$/},args=>{
      const target=resolve(args.resolveDir,args.path);
      if (adapters.has(target.slice(root.length)) && target.startsWith(root)) return {path:join(dev,target.slice(root.length))};
      if (!target.startsWith(join(root,'frontend')+sep)) return;
      const preview=target.replace(/(\.jsx?)$/,'.preview$1');
      if(existsSync(preview)) return {path:preview};
      return {path:target,watchFiles:[preview]};
    });
    build.onEnd(result=>{
      if(result.errors.length)return;
      files=new Map(result.outputFiles.map(f=>['/app/'+f.path.split(sep).pop(),f.contents]));
      console.log('Vlampie klaar op http://127.0.0.1:'+port+'/');
    });
  }}]
});
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',policy);
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  const deny=(code=404)=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end('Alleen voor lokale oefengegevens. Gebruik hier geen echte codes.');};
  try {
    if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||!['GET','HEAD'].includes(req.method))return deny(403);
    const url=new URL(req.url,'http://127.0.0.1:'+port);
    if(['boek','token','code','access_token'].some(k=>url.searchParams.has(k)))return deny(403);
    const path=decodeURIComponent(url.pathname).replace(/\/index\.html$|\/$/,'')||'/';
    const page=pages.get(path);
    let bytes=files.get(path);
    if(page) bytes=Buffer.from(documentFor(page));
    else if(path.startsWith('/assets/') && types[extname(path)] && !path.includes('\\') && !path.split('/').some(s=>s.startsWith('.'))){
      const f=await realpath(join(assets,path.slice(8)));
      if(!f.startsWith(assets+sep))return deny();
      bytes=await readFile(f);
    }
    if(!bytes)return deny();
    res.writeHead(200,{'Content-Type':page?'text/html; charset=utf-8':types[extname(path)],'Content-Length':bytes.length});
    res.end(req.method==='HEAD'?undefined:bytes);
  }catch{return deny();}
});
await bundle.watch();
server.listen(port,'127.0.0.1');
async function close(){server.close();await bundle.dispose();}
process.once('SIGINT',close);
process.once('SIGTERM',close);
