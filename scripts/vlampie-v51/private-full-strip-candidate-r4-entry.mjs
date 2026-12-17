/** Exactly one executable entry. All imported library CLI guards stay inert. */
import {resolve} from 'node:path';
import {readPrivateFile} from '../studio-3d/private-file.mjs';
import {runFullStripCandidate} from './private-full-strip-candidate-r4.mjs';
import {programmeFailureReport} from '../vlampie-v5/private-programme-transport-r4.mjs';
const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());
try{if(process.argv.length!==3)throw Error('One private R4 configuration required.');await runFullStripCandidate(JSON.parse(await readPrivateFile(resolve(process.argv[2]))),{signal:abort.signal});}
catch(error){process.stderr.write(JSON.stringify(programmeFailureReport(error))+'\n');process.exitCode=1;}
