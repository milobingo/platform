/** Separate R3 source-only variant; primary source SHA256 f29e3b60ec3ac9cf0137e95e14a0901f1dc52afbf09e425dea889a7750462528. */
/** Prepared opt-in entry. No active runtime uses this candidate automatically. */
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readPrivateFile} from '../studio-3d/private-file.mjs';
import {runPrivateProgramme} from '../vlampie-v5/private-programme-r3.mjs';
import {programmeFailureReport} from '../vlampie-v5/private-programme-transport-r3.mjs';
import {fullProofReadbackConfig} from './programme-pixel-readback.mjs';

export async function runFullStripCandidate(raw,{signal}={}){
 if(!fullProofReadbackConfig(raw))throw Error('Only the separate full staging fixture can opt into this readback candidate.');
 return runPrivateProgramme(raw,{signal,fullPixelReadbackCandidate:true});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());
 try{if(process.argv.length!==3)throw Error('Private full candidate configuration required.');await runFullStripCandidate(JSON.parse(await readPrivateFile(resolve(process.argv[2]))),{signal:abort.signal});}
 catch(error){process.stderr.write(JSON.stringify(programmeFailureReport(error))+'\n');process.exitCode=1;}
}
