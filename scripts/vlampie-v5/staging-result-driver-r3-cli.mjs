import {PLINGO_REPEAT_PRIVATE_FIXTURE_GAME} from './private-fixture-targets.mjs';
globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]=true;
const {resultDriverMain}=await import('./staging-result-driver.mjs');
await resultDriverMain(process.argv.slice(2),{targetGameId:PLINGO_REPEAT_PRIVATE_FIXTURE_GAME}).catch(error=>{console.error(JSON.stringify({message:'De besloten Plingo-herhaalproef is niet bevestigd.',...(typeof error.safeCode==='string'&&/^[a-z0-9_]{1,60}$/.test(error.safeCode)?{code:error.safeCode}:{}),credentialsPrinted:false}));process.exitCode=1;});
