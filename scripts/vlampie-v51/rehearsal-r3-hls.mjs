/** R3 source-only variant of rehearsal-hls.mjs; original SHA256 d252ca6445f15741fdc0be81b264fa783fa590d179dbaaaadd32ea9ccb650fab. No R2 runtime bytes are changed. */
import {v51R3RuntimeScope as v51FullRuntimeScope} from './rehearsal-r3-binding.mjs';
import {open,lstat,realpath,mkdir,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join} from 'node:path';
import {hostname} from 'node:os';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {loopbackCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';
import {PRIVATE_FIXTURE_ORIGIN,PRIVATE_FIXTURE_OWNER,PRIVATE_FIXTURE_ACCOUNTS} from '../vlampie-v5/private-fixture-targets.mjs';
import {validatePrivateReceiveConfig,runPrivateReceiveProbe} from '../vlampie-v5/private-receive-probe.mjs';
import {commonNtpClockBounds} from '../vlampie-v5/private-clock-bounds.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
export const V51_HLS_GAME='fe57ac30-6154-4f65-8c5a-59709715438b',V51_HLS_MARKER='b2a9ee00-4733-4992-b3c3-497dc70d7112';
const canonical=value=>typeof value==='string'&&value.startsWith('/')&&resolve(value)===value&&!value.includes('\0');
export function v51HlsRehearsalConfig(raw,{now=Date.now()}={}){
 check(raw?.version===1&&raw.origin===PRIVATE_FIXTURE_ORIGIN&&v51FullRuntimeScope(raw,{now})&&raw.ownerId===PRIVATE_FIXTURE_OWNER&&raw.realParticipants===0&&raw.syntheticFamilies===true&&[0,1].includes(raw.familyIndex)&&raw.expiresAt>now+110000&&raw.expiresAt<=now+4*3600000&&Number.isInteger(raw.seconds)&&raw.seconds>=20&&raw.seconds<=90&&canonical(raw.familyBrowserFile)&&canonical(raw.workRoot),'v51_hls_scope');
 check((raw.receiverClockFile===undefined)===(raw.sourceClockFile===undefined)&&(!raw.receiverClockFile||canonical(raw.receiverClockFile)&&canonical(raw.sourceClockFile)),'v51_hls_clock_paths');return raw;
}
async function readPrivate(file,maximumBytes=32768){check(canonical(file),'v51_hls_private_path');const input=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await input.stat();check(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&(st.mode&0o777)===0o600&&st.size>1&&st.size<=maximumBytes&&await realpath(file)===file,'v51_hls_private_file');return JSON.parse(await input.readFile('utf8'));}finally{await input.close();}}
/** Exactly the existing fixed family's ordinary read/watch routes. No login,
 * provider settings, control action, publication or receiver renewal. cast
 * registers one normal short-lived receive-only HLS capability on the server. */
export async function collectV51HlsCredentials(page,raw){
 const config=v51HlsRehearsalConfig(raw),account=PRIVATE_FIXTURE_ACCOUNTS[config.familyIndex+1],url=new URL(page.url());check(url.origin===config.origin&&url.pathname==='/spelen'&&url.searchParams.get('spel')===config.gameId,'v51_hls_family_page');
 return page.evaluate(async({gameId,account,expectedHref})=>{
  if(location.href!==expectedHref)throw Error('v51_hls_family_page');
  async function get(path,body){if(location.href!==expectedHref)throw Error('v51_hls_family_page');const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),headers:body?{'Content-Type':'application/json','X-Milo-Broadcast':'1'}:{},...(body?{body:JSON.stringify(body)}:{})});const value=await response.json();if(!response.ok)throw Error('v51_hls_normal_route_refused');return value;}
  const identity=await get('/api/player/session');if(!identity.authenticated||identity.host!==false||identity.accountId!==account.id||!identity.family?.profiles.some(p=>p.id===account.profileId&&p.name===account.name))throw Error('v51_hls_family_identity');
  const game=(await get('/api/bingo/games/'+gameId)).game;if(game?.id!==gameId||game.brandId!=='vlampie'||game.status!=='running'||game.cancelledAt||game.programBroadcast?.privateRehearsal!==true||game.programBroadcast.enabled!==true||!game.books?.some(b=>b.accountId===account.id&&b.profileId===account.profileId&&b.name===account.name&&b.admitted!==false&&!b.revokedAt))throw Error('v51_hls_family_show');
  const hls=await get('/api/broadcast/'+gameId+'/cast',{});if(hls.scope!=='private-broadcast-rehearsal'||hls.restricted!==true||hls.distributionEnabled!==true||hls.bearerForwardable!==true||typeof hls.receiverId!=='string')throw Error('v51_hls_cast_scope');
  const viewer=await get('/api/broadcast/'+gameId+'/token',{});return {viewer,hls,viewerAccountId:account.id,collectedAt:Date.now(),normalReceiveOnly:true};
 },{gameId:config.gameId,account,expectedHref:page.url()});
}
export function buildV51HlsProbeConfig(raw,credentials,{now=Date.now(),workDirectory,clock}={}){
 const config=v51HlsRehearsalConfig(raw,{now}),hls=credentials?.hls,viewer=credentials?.viewer;check(credentials?.normalReceiveOnly===true&&credentials.viewerAccountId===PRIVATE_FIXTURE_ACCOUNTS[config.familyIndex+1].id&&Number.isSafeInteger(credentials.collectedAt)&&credentials.collectedAt>now-5000&&credentials.collectedAt<=now+500&&canonical(workDirectory),'v51_hls_credentials');
 let cap;try{const parsed=new URL(hls.url),part=parsed.pathname.split('/').at(-2).split('.')[0];cap=JSON.parse(Buffer.from(part,'base64url').toString('utf8'));}catch{check(false,'v51_hls_capability');}
 const expiresAt=Math.min(config.expiresAt,hls.expiresAt,viewer.expiresAt-1000,now+118000),probe={format:'vlampie-v5-private-receive-v1',origin:config.origin,ready:true,testOnly:true,realParticipants:0,gameId:config.gameId,fixtureMarker:config.marker,generation:config.generation,broadcastGeneration:cap.n,viewerAccountId:credentials.viewerAccountId,expiresAt,seconds:config.seconds,workDirectory,viewer:{url:viewer.url,token:viewer.token,publisherIdentity:viewer.publisherIdentity},hls:{url:hls.url},referenceSegmentSeconds:1,...(clock?{clock}:{})};
 validatePrivateReceiveConfig(probe,{now});return probe;
}
export function v51HlsComparison(report){
 const h=report?.hls,samples=report?.samples?.hls||[],events=h?.hlsEvents?.events||[],gaps=h?.frameGaps||[],stalls=events.filter(e=>e.details==='bufferStalledError'),end=samples.at(-1),after=stalls.map(e=>{const later=samples.find(s=>s.observedAtMs>e.observedAtMs&&s.lastFrameAt>e.observedAtMs&&s.audioRmsLatest>.0001);return {at:e.observedAtMs,fatal:e.fatal,decodedImageAndPositivePcmRecovered:!!later,recoveredAt:later?.observedAtMs??null,observedRecoveryMs:later?later.observedAtMs-e.observedAtMs:null};});
 return {version:1,gameId:report.gameId,generation:report.generation,executed:report.executed===true,seconds:h?.observedSeconds??null,decodedFrames:h?.frames??0,decodedFps:h?.decodedFps??null,positivePcmSamples:h?.positivePcmSamples??0,recentPcmAtEndMs:h?.recentPcmAtEnd??null,frameGapMs:h?.frameGapMs??null,gapsOver100ms:gaps.length,gaps,stalls:after,hlsPlaybackPassed:h?.playbackPassed===true,completeAvPassed:report.playbackPassed===true,profile30fpsMeasured:h?.profile30fpsMeasured===true,crcValidTimecodes:samples.reduce((n,s)=>n+(s.timecodeSamples?.length||0),0),invalidTimecodes:end?.invalidTimecodes??null,clockVerified:h?.clockVerified===true,clockUncertaintyMs:h?.clockUncertaintyMs??null,latencyMs:h?.latencyMs??null,rawUnverifiedCrossHostMs:h?.rawCrossHostTimecodeMs??null,latencyTargetProved:h?.latencyTargetPassed===true,reference:{requestedV51HitchMs:533,requestedReferenceEvidenceLocated:false,documentedHistoricalHitchMs:842,document:'docs/LIVEKIT-FIREWALL-HERTEST-2026-11-22.md',baseline:'mixed-one-second-r4',sameCapacityConditionsRepeated:false},physicalOBS:false,physicalCast:false,physicalAirPlay:false,publisher:false,capacityTest:false};
}
/** Read-only timing gate, never a decoder/performance success verdict. The
 * pinned existing receiver enters 'measuring' only after both routes really
 * decoded720p and positive PCM; its progress remains updated every500ms. */
export function v51HlsWarmupProof(progress,raw,{notBefore=0,now=Date.now()}={}){
 const c=v51HlsRehearsalConfig(raw,{now}),began=Date.parse(progress?.startedAt),hold=Date.parse(progress?.holdStartedAt);
 check(progress?.version===1&&progress.gameId===c.gameId&&progress.generation===c.generation&&progress.stage==='measuring'&&Number.isFinite(began)&&began>=notBefore&&Number.isFinite(hold)&&hold>=began&&hold<=now&&now-hold<=60000&&Number.isSafeInteger(progress.observedAt)&&progress.observedAt>=now-1500&&progress.observedAt<=now+500&&progress.finishedAt===null&&progress.credentialsIncluded===false,'v51_hls_warmup_unconfirmed');
 return {version:1,gameId:c.gameId,generation:c.generation,at:progress.observedAt,startedAt:began,holdStartedAt:hold,measuring:true,decoderWarmupCompleted:true,evidenceSource:'existing-private-receiver-progress',performancePassed:false,physicalDevices:false,readOnly:true};
}
export async function readV51HlsWarmup(raw,file,options={}){
 const c=v51HlsRehearsalConfig(raw,{now:options.now??Date.now()});check(canonical(file)&&file.startsWith(c.workRoot+'/hls-')&&/^hls-\d+-[a-f0-9-]{36}\/receive\/progress\.json$/.test(file.slice(c.workRoot.length+1)),'v51_hls_warmup_path');return v51HlsWarmupProof(await readPrivate(file),c,options);
}
export function v51HlsDecoderStartedProof(progress,raw,{notBefore=0,now=Date.now()}={}){
 const c=v51HlsRehearsalConfig(raw,{now}),began=Date.parse(progress?.startedAt);
 check(progress?.version===1&&progress.gameId===c.gameId&&progress.generation===c.generation&&['decoder-warmup','recording','measuring'].includes(progress.stage)&&Number.isFinite(began)&&began>=notBefore&&began<=now&&Number.isSafeInteger(progress.observedAt)&&progress.observedAt>=now-1500&&progress.observedAt<=now+500&&progress.finishedAt===null&&progress.credentialsIncluded===false,'v51_hls_decoders_not_started');
 return {version:1,gameId:c.gameId,generation:c.generation,at:progress.observedAt,decoderRoutesStarted:true,audioMeasured:false,readOnly:true,physicalDevices:false,performancePassed:false};
}
export async function readV51HlsDecoderStarted(raw,file,options={}){
 const c=v51HlsRehearsalConfig(raw,{now:options.now??Date.now()});check(canonical(file)&&file.startsWith(c.workRoot+'/hls-')&&/^hls-\d+-[a-f0-9-]{36}\/receive\/progress\.json$/.test(file.slice(c.workRoot.length+1)),'v51_hls_warmup_path');return v51HlsDecoderStartedProof(await readPrivate(file),c,options);
}
/** Dev-only collector plus the unchanged bounded receiver. Failed attempts get
 * a new directory and their partial report/movie are preserved, never replaced. */
export async function runV51HlsRehearsal(raw,{signal,receive=runPrivateReceiveProbe,onPrepared}={}){
 const config=v51HlsRehearsalConfig(raw);check(hostname()==='codex-worker-01'&&(onPrepared===undefined||typeof onPrepared==='function'),'v51_hls_dev_host');const root=await lstat(config.workRoot);check(root.isDirectory()&&!root.isSymbolicLink()&&root.uid===process.getuid()&&(root.mode&0o777)===0o700&&await realpath(config.workRoot)===config.workRoot,'v51_hls_private_directory');
 const attempt=join(config.workRoot,'hls-'+Date.now()+'-'+randomUUID());await mkdir(attempt,{mode:0o700});let browser,report,probe;const journal={version:1,gameId:config.gameId,generation:config.generation,startedAt:Date.now(),seconds:config.seconds,providerRequests:0,publication:false,physicalDevices:false};
 try{const meta=await readPrivate(config.familyBrowserFile);check(meta.gameId===config.gameId&&meta.generation===config.generation&&(!meta.expiresAt||meta.expiresAt>Date.now()+110000&&meta.expiresAt<=config.expiresAt),'v51_hls_browser_binding');const {chromium}=await import('@playwright/test');browser=await chromium.connectOverCDP(loopbackCdpEndpoint(meta.cdpEndpoint));const pages=browser.contexts().flatMap(c=>c.pages()).filter(page=>{const u=new URL(page.url());return u.origin===config.origin&&u.pathname==='/spelen'&&u.searchParams.get('spel')===config.gameId;});check(pages.length===1,'v51_hls_single_family');const credentials=await collectV51HlsCredentials(pages[0],config);let clock;
  if(config.receiverClockFile){const [dev,source]=await Promise.all([readPrivate(config.receiverClockFile,131072),readPrivate(config.sourceClockFile,131072)]);clock=commonNtpClockBounds(dev,source).clock;}
  probe=buildV51HlsProbeConfig(config,credentials,{workDirectory:join(attempt,'receive'),clock});const file=join(attempt,'receive-private.json');await writeFile(file,JSON.stringify(probe)+'\n',{mode:0o600,flag:'wx'});journal.credentialsFile=file;journal.receiverId=credentials.hls.receiverId;journal.viewerExpiresAt=credentials.viewer.expiresAt;journal.normalReceiveOnly=true;
  // Detach before the external decoder starts; the existing family page lives on.
  await browser.close();browser=null;await onPrepared?.({version:1,gameId:config.gameId,generation:config.generation,expiresAt:config.expiresAt,progressFile:join(probe.workDirectory,'progress.json'),attempt});report=await receive(probe,{signal});journal.result=v51HlsComparison(report);journal.finishedAt=Date.now();journal.reportFile=join(probe.workDirectory,'report.json');return {attempt,...journal.result};
 }catch(error){journal.finishedAt=Date.now();journal.failure={code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_hls_unconfirmed',credentialsPrinted:false};throw Object.assign(Error('De besloten HLS-herhaling is niet bevestigd.'),{safeCode:journal.failure.code,attempt});}
 finally{await browser?.close().catch(()=>{});await writeFile(join(attempt,'attempt.json'),JSON.stringify(journal,null,2)+'\n',{mode:0o600,flag:'wx'});if(report)await writeFile(join(attempt,'comparison.json'),JSON.stringify(v51HlsComparison(report),null,2)+'\n',{mode:0o600,flag:'wx'});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{check(process.argv.length===3,'v51_hls_usage');const result=await runV51HlsRehearsal(await readPrivate(resolve(process.argv[2])),{signal:abort.signal});process.stdout.write(JSON.stringify({...result,credentialsPrinted:false})+'\n');if(!result.completeAvPassed)process.exitCode=1;}catch(error){process.stderr.write(JSON.stringify({version:1,executed:false,code:error.safeCode||'v51_hls_unconfirmed',attempt:error.attempt||null,credentialsPrinted:false})+'\n');process.exitCode=1;}}
