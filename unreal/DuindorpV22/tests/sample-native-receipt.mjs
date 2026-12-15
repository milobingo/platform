#!/usr/bin/env node
/** Read-only actor receipt CLI; its library has no executable entry point. */
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sampleGenericNativeReceiptFile} from './native-receipt-library.mjs';
export {genericReceiptConfig,validateGenericReceiptEnvelope,sampleGenericNativeReceipt} from './native-receipt-library.mjs';
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==3)throw Object.assign(Error('native_sample_usage'),{safeCode:'native_sample_usage'});
  process.stdout.write(JSON.stringify(await sampleGenericNativeReceiptFile(process.argv[2]))+'\n');
 }catch(error){process.stderr.write(JSON.stringify({ok:false,code:/^native_sample_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'native_sample_read_failed',credentialsPrinted:false,gameStateChanged:false})+'\n');process.exitCode=1;}
}
