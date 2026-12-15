// Isolated esbuild CLI-entry regression: package resolution only, no Auth stub.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const root=process.env.CODEX_V5_CLI_NODE_MODULES;
const require=createRequire(pathToFileURL(root+'/../package.json'));
export async function resolve(specifier,context,next){
 if(!specifier.startsWith('.')&&!specifier.startsWith('/')&&!specifier.startsWith('node:')){
  try{return {url:pathToFileURL(require.resolve(specifier)).href,shortCircuit:true};}catch{}
 }
 return next(specifier,context);
}
