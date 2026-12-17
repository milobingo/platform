/** Explicit technical R4 transport before any official draw. No import I/O. */
import {createHash} from 'node:crypto';
import {open,lstat,readFile,realpath,readdir,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {V51_R4,v51R4RuntimeScope} from './rehearsal-r4-binding.mjs';
import {createStagingWhipProxy,validateStagingWhipPublisher} from './video-direct-whip-staging-proxy.mjs';
export const TECHNICAL_WHIP_ROOT='/tmp/vlampie-v51-direct-whip-staging-r4-20261216';
const DIRECT_BINARY='/tmp/vlampie-v51-direct-whip-consent-component-20261216/ffmpeg-candidate8',DIRECT_BINARY_SHA256='29c9e332ebf867bcb960d22e7f5235d59d8f7324cfdd8cf4649f160ccb49c2f0';
const DIRECT_FIXTURE='/tmp/vlampie-v51-video-B4-nanite-B-20261216/codec-nvenc/video-candidate.mp4',DIRECT_WHIP_FIXTURE_SHA256='628c5cf966281400f8a0537cbfe30d87d8ea0e59451a087b52a72000a1b310e1';
const ROOT=TECHNICAL_WHIP_ROOT,hash=v=>createHash('sha256').update(v).digest('hex'),isHash=v=>/^[a-f0-9]{64}$/.test(v||'');
const need=(v,code)=>{if(!v){const e=Error(code);e.code=code;throw e;}};
export function validateTechnicalAuthority(v,b,{now=Date.now()}={}){
 need(v?.version===1&&v.profile==='vlampie-v51-r4-technical-whip-authority'&&['gameId','marker','ownerId','origin','generation','clientId','instanceId','expiresAt'].every(k=>v[k]===b[k]),'technical_authority');
 need(Number.isSafeInteger(v.at)&&v.at<=now+500&&v.at>=now-5000&&v.expiresAt>now&&Number.isSafeInteger(v.publicationAt)&&v.publicationAt<=now+500&&v.publicationAt>=now-8000&&v.controlUntil>now&&v.producerUntil>now,'technical_authority_stale');
 need(v.status==='running'&&v.paused===true&&v.drawnCount===0&&v.results===0&&v.programmeSource==='2d'&&v.relayVoicePhase==='stop'&&v.officialAudioStarted===false&&['pending','resultHold','windowOpen','call','drawHold','hiddenPreparedResult'].every(k=>v[k]===false),'technical_show_already_active');
 need(v.authoritySource==='ordinary-owner-and-readonly-store'&&isHash(v.ownerObservationSha256)&&isHash(v.storeObservationSha256)&&v.scopeExtended===false,'technical_actual_observations');return true;
}
export function validateTechnicalWhipConfig(v){
 const keys=['version','profile','gameId','marker','ownerId','origin','generation','expiresAt','issuedScopeSha256','publisherSessionSha256','sourceSha256','proxySourceSha256','workDirectory'];
 need(v?.version===1&&v.profile==='vlampie-v51-r4-technical-whip-before-show'&&Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k))&&v.gameId===V51_R4.gameId&&v.marker===V51_R4.marker&&v.ownerId===V51_R4.ownerId&&v.origin===V51_R4.origin&&Number.isSafeInteger(v.generation)&&v.generation>0&&Number.isSafeInteger(v.expiresAt)&&['issuedScopeSha256','publisherSessionSha256','sourceSha256','proxySourceSha256'].every(k=>isHash(v[k])),'technical_config');
 need(new RegExp('^'+ROOT+'/run-[a-f0-9-]{36}$').test(v.workDirectory),'technical_new_work_directory');return v;
}
export function technicalWhipArguments({audioFile,endpoint,encoder}){
 need(new RegExp('^'+ROOT+'/run-[a-f0-9-]{36}/synthetic-tone.wav$').test(audioFile)&&/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/whip\/[A-Za-z0-9_-]{32}$/.test(endpoint),'technical_local_only_arguments');
 need(encoder?.width===1280&&encoder.height===720&&encoder.fps===30&&encoder.videoCodec==='H264'&&encoder.audioCodec==='opus'&&encoder.simulcast===false&&Number.isSafeInteger(encoder.videoBitrate)&&encoder.videoBitrate>=750000&&encoder.videoBitrate<=12000000&&Number.isSafeInteger(encoder.audioBitrate)&&encoder.audioBitrate>=16000&&encoder.audioBitrate<=256000&&Number.isSafeInteger(encoder.keyframeSeconds)&&encoder.keyframeSeconds>=1&&encoder.keyframeSeconds<=5,'technical_operator_encoder_contract');
 return ['-hide_banner','-nostdin','-loglevel','warning','-progress','pipe:1','-re','-i',DIRECT_FIXTURE,'-re','-i',audioFile,'-map','0:v:0','-map','1:a:0','-c:v','h264_nvenc','-preset','p4','-tune','ull','-rc','cbr','-b:v',String(encoder.videoBitrate),'-maxrate',String(encoder.videoBitrate),'-bufsize',String(encoder.videoBitrate),'-g',String(encoder.keyframeSeconds*30),'-bf','0','-pix_fmt','yuv420p','-profile:v','baseline','-c:a','libopus','-b:a',String(encoder.audioBitrate),'-ar','48000','-ac','2','-fps_mode','passthrough','-enc_time_base:v','demux','-shortest','-f','whip','-handshake_timeout','5000',endpoint];
}
async function privateBytes(file,max){const s=await lstat(file);need(s.isFile()&&!s.isSymbolicLink()&&s.uid===1000&&(s.mode&0o077)===0&&s.size<=max&&await realpath(file)===file,'technical_private_file');return readFile(file);}
/** Same labelled synthetic tone as the offline83s component; deliberately
 * local so bundling cannot import another executable CLI's top-level guard. */
export function makeTechnicalTone(){const rate=48000,frames=83*rate,data=Buffer.alloc(44+frames*4);data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(2,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*4,28);data.writeUInt16LE(4,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(frames*4,40);for(let i=0;i<frames;i++){const value=Math.round(Math.sin(i*2*Math.PI*440/rate)*6553);data.writeInt16LE(value,44+i*4);data.writeInt16LE(value,46+i*4);}return data;}
async function wx(file,value){const f=await open(file,'wx',0o600);try{await f.writeFile(Buffer.isBuffer(value)?value:JSON.stringify(value));await f.sync();}finally{await f.close();}}
async function absenceOfOtherPublisher(){
 for(const name of await readdir('/proc')){if(!/^[0-9]+$/.test(name)||Number(name)===process.pid)continue;let raw;try{raw=await readFile('/proc/'+name+'/cmdline');}catch(e){if(['ENOENT','EACCES','EPERM','ESRCH'].includes(e.code))continue;throw e;}
  const args=raw.toString('utf8').split('\0');need(!args.includes('/tmp/vlampie-v51-programme-full-r4-20261216/run.mjs')&&!args.includes(DIRECT_BINARY),'technical_other_publisher_present');
 }
}
async function identity(pid){const base='/proc/'+pid,stat=await readFile(base+'/stat','utf8'),tail=stat.slice(stat.lastIndexOf(')')+2).split(' '),status=await readFile(base+'/status','utf8');return {pid,uid:Number(status.match(/^Uid:\s+(\d+)/m)?.[1]),startTicks:tail[19],cmdSha256:hash(await readFile(base+'/cmdline')),exe:await realpath(base+'/exe')};}
/** Caller separately arms an external LiveKit recorder. This receipt cannot
 * certify received frames, positive PCM, a show result or30fps. */
export async function runStagingTechnicalWhip(configFile){
 need(process.getuid()===1000&&configFile===ROOT+'/private/config.json','technical_explicit_owned_cli');
 const parent=await lstat(ROOT);need(parent.isDirectory()&&!parent.isSymbolicLink()&&parent.uid===1000&&(parent.mode&0o777)===0o700&&await realpath(ROOT)===ROOT,'technical_owned_root');
 const raw=await privateBytes(configFile,8192),config=validateTechnicalWhipConfig(JSON.parse(raw));
 need(hash(await readFile(new URL(import.meta.url)))===config.sourceSha256&&hash(await readFile(new URL('./video-direct-whip-staging-proxy.mjs',import.meta.url)))===config.proxySourceSha256,'technical_frozen_sources');
 const scopeRaw=await privateBytes(ROOT+'/private/issued-scope.json',32768),binding=JSON.parse(scopeRaw);need(hash(scopeRaw)===config.issuedScopeSha256&&['gameId','marker','ownerId','origin','generation','expiresAt'].every(k=>binding[k]===config[k])&&v51R4RuntimeScope(binding,{minimumRemainingMs:120000}),'technical_original_scope');
 const publisherRaw=await privateBytes(ROOT+'/private/publisher-session.json',32768),publisher=JSON.parse(publisherRaw);need(hash(publisherRaw)===config.publisherSessionSha256,'technical_actual_publisher_session');validateStagingWhipPublisher(binding,publisher);
 need(hash(await readFile(DIRECT_BINARY))===DIRECT_BINARY_SHA256&&hash(await readFile(DIRECT_FIXTURE))===DIRECT_WHIP_FIXTURE_SHA256,'technical_fixed_binary_fixture');await absenceOfOtherPublisher();
 const authority=async()=>{need(v51R4RuntimeScope(binding),'technical_original_scope');const proof=JSON.parse(await privateBytes(ROOT+'/private/authority.json',16384));return validateTechnicalAuthority(proof,binding);};await authority();
 await mkdir(config.workDirectory,{mode:0o700});await wx(config.workDirectory+'/intent.json',{version:1,at:Date.now(),configSha256:hash(raw),issuedScopeSha256:hash(scopeRaw),publisherSessionSha256:hash(publisherRaw),binarySha256:DIRECT_BINARY_SHA256,fixtureSha256:DIRECT_WHIP_FIXTURE_SHA256,technicalOnly:true,credentialsChanged:false,scopeExtended:false,externalReceiverRequired:true});
 let proxy,child,exit=null,errorCode=null,timeout,watch;const startedAt=Date.now(),progress=[],stderr=[];let bytes=0;
 try{
  const audioFile=config.workDirectory+'/synthetic-tone.wav';await wx(audioFile,makeTechnicalTone());proxy=await createStagingWhipProxy({binding,publisher,assertAuthority:authority});const args=technicalWhipArguments({audioFile,endpoint:proxy.endpoint,encoder:publisher.encoder});
  await authority();await absenceOfOtherPublisher();child=spawn(DIRECT_BINARY,args,{stdio:['ignore','pipe','pipe']});child.stdout.on('data',v=>{bytes+=v.length;if(bytes<=262144)progress.push(v);});child.stderr.on('data',v=>{bytes+=v.length;if(bytes<=262144)stderr.push(v);});
  await new Promise((ok,no)=>{child.once('spawn',ok);child.once('error',no);});await wx(config.workDirectory+'/encoder-start.json',{version:1,at:Date.now(),identity:await identity(child.pid),binarySha256:DIRECT_BINARY_SHA256,argumentsSha256:hash(JSON.stringify(args)),providerAddressInArguments:false});
  timeout=setTimeout(()=>{errorCode='technical_encoder_timeout';child.kill('SIGTERM');},100000);watch=setInterval(()=>{if(proxy.read().failureCode){errorCode='technical_signalling_stopped';if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');}},250);
  let budget;try{exit=await Promise.race([new Promise(ok=>child.once('exit',(code,signal)=>ok({code,signal}))),new Promise((_ok,no)=>{budget=setTimeout(()=>no(Error('technical_encoder_exit_timeout')),110000);})]);}finally{clearTimeout(budget);}
  need(exit.code===0&&!errorCode&&['negotiated','ended'].includes(proxy.read().phase)&&proxy.read().upstreamStatus===201,'technical_encoder_or_signalling_failed');
 }catch(e){errorCode??=/^technical_[a-z_]+$/.test(e.code||e.message||'')?(e.code||e.message):'technical_failed';}finally{
  clearTimeout(timeout);clearInterval(watch);if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([new Promise(ok=>child.once('exit',ok)),new Promise(ok=>setTimeout(ok,10000))]);}
  if(proxy)await proxy.close();
 }
 await wx(config.workDirectory+'/encoder-progress.txt',Buffer.concat(progress));await wx(config.workDirectory+'/encoder-stderr.txt',Buffer.concat(stderr));
 const report={version:1,profile:'vlampie-v51-r4-technical-whip-encoder-result',at:Date.now(),startedAt,gameId:binding.gameId,generation:binding.generation,expiresAt:binding.expiresAt,configSha256:hash(raw),sourceSha256:config.sourceSha256,binarySha256:DIRECT_BINARY_SHA256,fixtureSha256:DIRECT_WHIP_FIXTURE_SHA256,exit,errorCode,signalling:proxy?.read()??null,status:errorCode?'failed':'encoded-awaiting-external-receiver-proof',syntheticAudio:true,officialShow:false,officialAudioReplayed:false,stable30fpsClaimed:false,receivedMediaConfirmed:false,scopeExtended:false,credentialsChanged:false};await wx(config.workDirectory+'/encoder-result.json',report);return report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){need(process.argv.length===4&&process.argv[2]==='--run','technical_explicit_run');const result=await runStagingTechnicalWhip(process.argv[3]);process.stdout.write(JSON.stringify({version:1,status:result.status,at:result.at,errorCode:result.errorCode,receivedMediaConfirmed:false})+'\n');if(result.errorCode)process.exitCode=1;}
