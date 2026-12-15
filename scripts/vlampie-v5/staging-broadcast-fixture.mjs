// Fixed root-only staging journal; never accepts a path, account or winner.
// Set before evaluating the imported library. In an esbuild bundle its
// import.meta.url equals the wrapper URL; a static import would run the old
// CLI as a second concurrent entrypoint against this private journal.
globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]=true;
const {main}=await import('./staging-fixture.mjs');
await main(process.argv.slice(2),{privateBroadcast:true}).catch(error=>{console.error(JSON.stringify({message:'De besloten V5-uitzendfixture is niet bevestigd.',...(Number.isInteger(error.safeStatus)?{status:error.safeStatus}:{}),...(typeof error.safeCode==='string'&&/^[a-z0-9_]{1,60}$/.test(error.safeCode)?{code:error.safeCode}:{}),credentialsPrinted:false}));process.exitCode=1;});
