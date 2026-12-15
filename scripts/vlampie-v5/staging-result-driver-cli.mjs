globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]=true;
const {resultDriverMain}=await import('./staging-result-driver.mjs');
await resultDriverMain().catch(error=>{console.error(JSON.stringify({message:'De besloten V5-uitslagproef is niet bevestigd.',...(Number.isInteger(error.safeStatus)?{status:error.safeStatus}:{}),...(typeof error.safeCode==='string'&&/^[a-z0-9_]{1,60}$/.test(error.safeCode)?{code:error.safeCode}:{}),credentialsPrinted:false,hiddenWinnerPrinted:false}));process.exitCode=1;});
