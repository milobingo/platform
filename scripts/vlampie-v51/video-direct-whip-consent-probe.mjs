/** Explicit post-closure offline component only. Importing performs no I/O. */
import {createHash} from 'node:crypto';
import {open,lstat,readFile,realpath} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createOfflineWhipSink,DIRECT_WHIP_FIXTURE_SHA256} from './video-direct-whip-loopback.mjs';

export const DIRECT_BINARY='/tmp/vlampie-v51-direct-whip-consent-component-20261216/ffmpeg-candidate8';
export const DIRECT_BINARY_SHA256='29c9e332ebf867bcb960d22e7f5235d59d8f7324cfdd8cf4649f160ccb49c2f0';
export const DIRECT_FIXTURE='/tmp/vlampie-v51-video-B4-nanite-B-20261216/codec-nvenc/video-candidate.mp4';
export const DIRECT_CHECKPOINT='/tmp/vlampie-v51-staging-full-show-r3-20261216/private/closed-publication-loss-end-cleanup-checkpoint.json';
const ROOT='/tmp/vlampie-v51-direct-whip-consent-component-20261216',RECEIVERS='/tmp/vlampie-v51-direct-whip-loopback-20261216';
const R3='fe57ac30-6154-4f65-8c5a-59709715438b',sha=v=>createHash('sha256').update(v).digest('hex'),isSha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const need=(v,message)=>{if(!v)throw Error(message);};

export function validateDirectProbeConfig(v){
 const keys=['version','profile','normalCleanupCheckpointSha256','launcherSha256','loopbackSha256','workDirectory','credentialsIncluded'];
 need(v?.version===1&&v.profile==='vlampie-v51-offline-whip-83s-after-normal-close'&&v.credentialsIncluded===false&&Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k)),'Exact credential-free post-closure configuration required.');
 need(['normalCleanupCheckpointSha256','launcherSha256','loopbackSha256'].every(k=>isSha(v[k])),'Explicit actual closure and frozen source hashes required.');
 need(typeof v.workDirectory==='string'&&new RegExp('^'+RECEIVERS+'/run-gpu-[a-f0-9-]{36}$').test(v.workDirectory),'Only a new owned offline receiver directory is supported.');return {...v};
}
export function validateDirectClosedCheckpoint(v){
 need(v?.version===1&&v.profile==='vlampie-v51-r3-closed-publication-loss-end-cleanup'&&v.gameId===R3&&v.generation===12&&v.expiresAt===1797462396789&&v.normalApiOnly===true&&v.scopeExtended===false,'Actual original R3 ordinary closure required.');
 need(v.programmeSourceBeforeRevoke==='2d'&&v.programmeOutputBeforeRevoke==='unavailable'&&v.mediaRecovered===false&&v.outputVerifiedNow===false&&v.historical2DOnly===true&&v.currentRecorderClaimed===false,'Historical failed media must remain explicitly failed.');
 need(['broadcastEnded','engineGrantRevoked','compositorGrantRevoked','obsAccessRevoked','controlExpired','producerExpired','receiverFinalized','rawRehashConfirmed'].every(k=>v[k]===true),'Original grants, leases and receiver must actually be closed.');
 need(isSha(v.canonicalBeforeSha256)&&v.canonicalAfterSha256===v.canonicalBeforeSha256&&isSha(v.receiverFinalizationSha256)&&v.officialStateSeal?.drawnCount===66&&v.officialStateSeal.results===0,'Actual preserved66-ball failed-show checkpoint required.');
 need(v.preserved?.paused===true&&['pending','resultHold','windowOpen','call','drawHold'].every(k=>v.preserved[k]===false)&&v.history?.hourPassed===false,'No active show or false hour claim may enter the offline probe.');
 need(v.actions?.length===4&&['broadcast-stop','revoke-engine','revoke-compositor','revoke-obs'].every((name,i)=>v.actions[i]?.name===name&&v.actions[i].status===200),'Four real ordinary closure receipts required.');return v;
}
export function directWhipArguments({audioFile,endpoint}){
 need(typeof audioFile==='string'&&new RegExp('^'+RECEIVERS+'/run-gpu-[a-f0-9-]{36}/synthetic-tone.wav$').test(audioFile),'Owned synthetic audio only.');
 need(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/whip\/[A-Za-z0-9_-]{32}$/.test(endpoint),'Owned loopback sink only.');
 return ['-hide_banner','-nostdin','-loglevel','warning','-progress','pipe:1','-re','-i',DIRECT_FIXTURE,'-re','-i',audioFile,'-map','0:v:0','-map','1:a:0','-c:v','h264_nvenc','-preset','p4','-tune','ull','-rc','cbr','-b:v','1186k','-maxrate','1186k','-bufsize','1186k','-g','60','-bf','0','-pix_fmt','yuv420p','-profile:v','baseline','-c:a','libopus','-b:a','64k','-ar','48000','-ac','2','-fps_mode','passthrough','-enc_time_base:v','demux','-shortest','-f','whip','-handshake_timeout','5000',endpoint];
}
export function makeSyntheticTone(){
 const seconds=83,rate=48000,frames=seconds*rate,data=Buffer.alloc(44+frames*4);data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(2,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*4,28);data.writeUInt16LE(4,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(frames*4,40);
 for(let i=0;i<frames;i++){const value=Math.round(Math.sin(i*2*Math.PI*440/rate)*6553);data.writeInt16LE(value,44+i*4);data.writeInt16LE(value,46+i*4);}return data;
}
async function wx(file,value){const f=await open(file,'wx',0o600);try{await f.writeFile(typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value));await f.sync();}finally{await f.close();}}
async function privateFile(file,max){const s=await lstat(file);need(s.isFile()&&!s.isSymbolicLink()&&s.uid===1000&&(s.mode&0o077)===0&&s.size<=max&&await realpath(file)===file,'Private bounded real file required.');return readFile(file);}
async function fixedFile(file,bytes,expected){const s=await lstat(file);need(s.isFile()&&!s.isSymbolicLink()&&s.size===bytes&&await realpath(file)===file,'Fixed preserved component differs.');need(sha(await readFile(file))===expected,'Fixed preserved component hash differs.');}
async function allOldRolesAbsent(){for(const pid of [235678,240135,241561,241744,234905,234906,234907,234908]){try{await lstat('/proc/'+pid);throw Error('An old R3 role or reused PID remains present; offline GPU admission refused.');}catch(e){if(e.code!=='ENOENT')throw e;}}}

export async function runDirectWhipProbe(configFile){
 need(process.getuid()===1000&&configFile===ROOT+'/probe-config.json','Explicit owned isolated Pod CLI only.');
 const raw=await privateFile(configFile,4096),config=validateDirectProbeConfig(JSON.parse(raw));
 need(sha(await readFile(new URL(import.meta.url)))===config.launcherSha256&&sha(await readFile(new URL('./video-direct-whip-loopback.mjs',import.meta.url)))===config.loopbackSha256,'Reviewed source differs.');
 const checkpoint=await privateFile(DIRECT_CHECKPOINT,262144);need(sha(checkpoint)===config.normalCleanupCheckpointSha256,'Actual normal-close checkpoint hash differs.');validateDirectClosedCheckpoint(JSON.parse(checkpoint));await allOldRolesAbsent();
 await fixedFile(DIRECT_BINARY,6547744,DIRECT_BINARY_SHA256);await fixedFile(DIRECT_FIXTURE,36006392,DIRECT_WHIP_FIXTURE_SHA256);
 const parent=await lstat(RECEIVERS);need(parent.isDirectory()&&!parent.isSymbolicLink()&&parent.uid===1000&&(parent.mode&0o777)===0o700&&await realpath(RECEIVERS)===RECEIVERS,'Exclusive owned0700 receiver parent required.');
 const intent=ROOT+'/gpu-probe-intent.json';await wx(intent,{version:1,at:Date.now(),configSha256:sha(raw),checkpointSha256:sha(checkpoint),fixtureSha256:DIRECT_WHIP_FIXTURE_SHA256,binarySha256:DIRECT_BINARY_SHA256,showReplayed:false,externalPublication:false});
 let browser,sink,child,timer,result,error,exit=null;const startedAt=Date.now();
 try{
  const {chromium}=await import('playwright-core').catch(()=>import('@playwright/test'));
  browser=await chromium.launch({headless:true,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false,args:['--disable-gpu','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns']});const context=await browser.newContext();await context.route('**/*',r=>r.abort());const page=await context.newPage();
  const allowedAddresses=['127.0.0.1','::1',...Object.values(networkInterfaces()).flat().filter(Boolean).map(v=>v.address)];
  sink=await createOfflineWhipSink({page,workDirectory:config.workDirectory,allowedAddresses,admission:{version:1,profile:'vlampie-v51-offline-whip-after-normal-close',fixtureSha256:DIRECT_WHIP_FIXTURE_SHA256,isolatedOwnedBrowser:true,normalCleanupCheckpointSha256:sha(checkpoint),credentialsIncluded:false}});
  const audioFile=config.workDirectory+'/synthetic-tone.wav';await wx(audioFile,makeSyntheticTone());const args=directWhipArguments({audioFile,endpoint:sink.endpoint});
  await allOldRolesAbsent();child=spawn(DIRECT_BINARY,args,{stdio:['ignore','pipe','pipe']});
  const progress=[],stderr=[];let outputBytes=0;child.stdout.on('data',b=>{outputBytes+=b.length;if(outputBytes<=262144)progress.push(b);});child.stderr.on('data',b=>{outputBytes+=b.length;if(outputBytes<=262144)stderr.push(b);});
  await new Promise((ok,no)=>{child.once('spawn',ok);child.once('error',no);});
  await wx(config.workDirectory+'/encoder-start.json',{version:1,at:Date.now(),pid:child.pid,uid:process.getuid(),procStat:await readFile('/proc/'+child.pid+'/stat','utf8'),cmdSha256:sha(await readFile('/proc/'+child.pid+'/cmdline')),binarySha256:DIRECT_BINARY_SHA256,argumentsSha256:sha(JSON.stringify(args)),network:'owned-host-loopback-only'});
  let timedOut=false;timer=setTimeout(()=>{timedOut=true;child.kill('SIGTERM');},100000);
  let exitBudget;try{exit=await Promise.race([new Promise(ok=>{child.once('exit',(code,signal)=>ok({code,signal}));}),new Promise((_ok,no)=>{exitBudget=setTimeout(()=>no(Error('Own encoder did not exit after bounded normal SIGTERM; no escalation permitted.')),110000);})]);}finally{clearTimeout(exitBudget);}clearTimeout(timer);timer=null;
  await wx(config.workDirectory+'/encoder-progress.txt',Buffer.concat(progress));await wx(config.workDirectory+'/encoder-stderr.txt',Buffer.concat(stderr));
  result=await sink.close();sink=null;need(!timedOut&&exit.code===0&&result.negotiated&&result.error===null&&result.actual.snapshot.error===null&&result.actual.snapshot.width===1280&&result.actual.snapshot.height===720&&result.actual.snapshot.frames>=2000&&result.actual.snapshot.positivePcmSamples>=500&&result.recordingBytes>0,'Actual83s component incomplete; preserve all failure evidence.');
 }catch(e){error={name:e.name,message:e.message};}finally{
  if(timer)clearTimeout(timer);if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([new Promise(ok=>child.once('exit',ok)),new Promise(ok=>setTimeout(ok,10000))]);}
  if(sink)try{result=await sink.close();}catch(e){error??={name:e.name,message:e.message};}if(browser)await browser.close();
 }
 const report={version:1,profile:'vlampie-v51-offline-direct-whip-actual',at:Date.now(),startedAt,durationMs:Date.now()-startedAt,configSha256:sha(raw),normalCleanupCheckpointSha256:sha(checkpoint),binarySha256:DIRECT_BINARY_SHA256,fixtureSha256:DIRECT_WHIP_FIXTURE_SHA256,exit,error,result,status:error?'mislukt':'geslaagd',source:'preserved-fictitious-offline-component',syntheticAudio:true,officialShow:false,actualM1Claimed:false,stable30fpsClaimed:false,qualityComparisonClaimed:false,externalPublication:false};await wx(config.workDirectory+'/probe-report.json',report);return report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==4||process.argv[2]!=='--run')throw Error('Explicit --run and the exact reviewed private config are required.');
 const result=await runDirectWhipProbe(process.argv[3]);process.stdout.write(JSON.stringify({version:1,status:result.status,at:result.at,reportFile:result.result?.recordingFile?.replace('/received.webm','/probe-report.json')??null,actualM1Claimed:false,stable30fpsClaimed:false})+'\n');if(result.error)process.exitCode=1;
}
