import {mkdir,rmdir} from 'node:fs/promises';
import {createV51ResultRehearsal} from './rehearsal-result.mjs';
import {V51_REHEARSAL_TARGETS} from './rehearsal-fixture.mjs';
try{
 const [gameId,action]=process.argv.slice(2);if(process.argv.length!==4||!Object.hasOwn(V51_REHEARSAL_TARGETS,gameId))throw Error('Scope');
 globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]=true;
 const {openV5BroadcastFixtureTools}=await import('../vlampie-v5/staging-fixture.mjs'),tools=await openV5BroadcastFixtureTools({targetGameId:gameId}),view=await tools.probes[0].api('/api/vlampie-v5?game='+gameId+'&regieId='+tools.control.regieId),expiresAt=view.broadcastRehearsal?.expiresAt;
 if(view.broadcastRehearsal?.gameId!==gameId||!Number.isSafeInteger(expiresAt)||expiresAt<=Date.now())throw Error('Expired');
 const lock=tools.root+'/rehearsal-result.lock';await mkdir(lock,{mode:0o700});
 try{const result=await createV51ResultRehearsal({...tools,expiresAt,log:value=>console.log(JSON.stringify(value))}).run(action);if(result)console.log(JSON.stringify(result));}finally{await rmdir(lock);}
}catch(error){console.error(JSON.stringify({version:1,stopped:true,code:/^v51_[a-z0-9_]{1,90}$/.test(error.safeCode||'')?error.safeCode:'v51_result_unconfirmed',automaticRecovery:false,credentialsPrinted:false}));process.exitCode=1;}
