import {privateCallProbeMain} from './private-call-probe.mjs';
const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());
try{await privateCallProbeMain(process.argv.slice(2),{signal:abort.signal});}catch(error){process.stderr.write(JSON.stringify({stopped:true,code:error.safeCode||'call_probe_not_confirmed',drawingStillProtected:true,automaticRecovery:false,credentialsPrinted:false})+'\n');process.exitCode=1;}
