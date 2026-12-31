import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm,cp} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {rootCertificates} from 'node:tls';
import {X509Certificate} from 'node:crypto';
import {renderProtectedProductionBundle,protectedProductionPaths,PROTECTED_PRODUCTION_TEMPLATE_PINS} from '../scripts/deploy/protected-production-render.mjs';
import {profileDigest,sha256} from '../scripts/deploy/production-profile.mjs';
import {PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS,PROTECTED_PRODUCTION_CHECKS,validateProtectedProductionAcceptance,verifyProtectedProductionRelease,verifyProtectedProductionPublic,readProtectedProductionFile} from '../scripts/deploy/protected-production-root-gate.mjs';
import {selectDigestVisudo} from './helpers/sudoers-toolchain.mjs';

// Public test-only identities; these are never discovered deployment targets.
const profile={version:1,environment:'production',repository:'milobingo/platform',branch:'main',siteId:'milobingo-fixture',appUrl:'https://production.milo.example',host:'milo-fixture-host',runnerName:'milo-fixture-runner',runnerUser:'run-milo-fixture',buildUser:'build-milo-fixture',appUser:'app-milo-fixture',buildLockGroup:'dg-build',workspace:'/home/run-milo-fixture/_work/platform/platform',port:4173,supabaseRef:'a'.repeat(20),bucket:'milo-fixture',configVersion:'fixture-v2',mailMode:'allowlist'};
const accounts=Object.fromEntries([profile.runnerUser,profile.buildUser,profile.appUser].map((name,i)=>[name,{uid:3100+i,gid:3200+i}]));
const metadata={accounts,configIds:['fixture-v2','fixture-v3']},sha='a'.repeat(40),head='c'.repeat(40),stageControl='b'.repeat(40),now=Date.now();
let cached;const bundle=()=>cached??=(renderProtectedProductionBundle(profile,metadata));
const input=()=>({repository:profile.repository,integrationBranch:'main',sha,requiredChecks:PROTECTED_PRODUCTION_CHECKS,githubToken:'synthetic-read-only-token',deploymentRun:{id:'300',attempt:1},deploymentWorkflow:'deploy-production.yml'});
const acceptance=()=>({format:1,releaseSha:sha,stagingRunId:200,stagingReleaseId:'200-2',observedAt:new Date(now-1000).toISOString(),checks:Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(name=>[name,{status:'passed',evidence:'verification/staging-'+name+'.json'}]))});
function githubFixture(change={},candidate=sha,stageId=200,stageAttempt=2){
 const calls=[];
 const repository={full_name:profile.repository},base={repository,head_repository:repository,head_branch:'main'};
 const ci={...base,id:change.ciId??100,run_attempt:1,head_sha:candidate,workflow_id:10,status:'completed',conclusion:'success',event:'push'};
 const stage={...base,id:stageId,run_attempt:stageAttempt,head_sha:stageControl,workflow_id:20,status:'completed',conclusion:'success',event:'workflow_dispatch',path:'.github/workflows/deploy-staging.yml',html_url:'https://github.com/milobingo/platform/actions/runs/'+stageId,run_started_at:new Date(now-120000).toISOString(),updated_at:new Date(now-60000).toISOString(),...change.stage};
 const production={...base,id:300,run_attempt:1,head_sha:head,workflow_id:30,status:'in_progress',conclusion:null,event:'workflow_dispatch',...change.production};
 const health={status:'ok',revision:candidate,releaseId:stageId+'-'+stageAttempt,configVersion:'staging-v2',...change.health};
 const fetchFn=async(target,options={})=>{
  const url=new URL(target);calls.push({url:url.href,options});assert.equal(options.redirect,'error');
  if(url.origin==='https://milo-staging.dgwebservices.nl'){assert.equal(url.pathname,'/api/health');assert.equal(new Headers(options.headers).has('authorization'),false);return Response.json(health);}
  assert.equal(url.origin,'https://api.github.com');assert.equal(new Headers(options.headers).get('authorization'),'Bearer synthetic-read-only-token');
  const path=url.pathname.replace('/repos/milobingo/platform','');
  if(!path)return Response.json({id:1,full_name:profile.repository});
  if(path==='/branches/main')return Response.json({name:'main',commit:{sha:head}});
  if(path==='/commits/'+candidate)return Response.json({sha:candidate});
  if(path.startsWith('/compare/'))return Response.json({status:change.ancestry||'ahead',base_commit:{sha:path.slice('/compare/'.length).split('...')[0]}});
  if(path.startsWith('/actions/workflows/')){
   const id=path.split('/')[3];
   if(id==='10'&&path.endsWith('/runs'))return Response.json({workflow_runs:change.ciRuns||[ci]});
   const names={'ci.yml':10,'deploy-staging.yml':20,'deploy-production.yml':30};assert(names[id]);return Response.json({id:names[id],state:'active',path:'.github/workflows/'+id});
  }
  if(path==='/actions/runs/'+ci.id+'/attempts/1/jobs')return Response.json({jobs:[{name:'verify',run_id:ci.id,head_sha:candidate,status:'completed',conclusion:'success',...change.ciJob}]});
  if(path==='/actions/runs/'+stageId+'/attempts/'+stageAttempt+'/jobs')return Response.json({jobs:change.stageJobs||['release-gate','deploy','verify-public'].map(name=>({name,run_id:stageId,head_sha:stageControl,status:'completed',conclusion:'success'}))});
  if(path==='/actions/runs/'+ci.id)return Response.json({...ci,...change.latestCi});
  if(path==='/actions/runs/300/approvals')return Response.json(change.approvals??[]);
  if(path==='/actions/runs/'+stageId)return Response.json(stage);
  if(path==='/actions/runs/300')return Response.json(production);
  throw Error('Unexpected external evidence request: '+url.href);
 };
 return {fetchFn,calls,ci};
}
const proofOptions=(fixture,change={})=>({fetchFn:fixture.fetchFn,now,loadRootPolicy:async path=>{assert.equal(path,'/etc/dg-sites/'+profile.siteId+'/protected-deploy.json');return JSON.stringify({productionProfileSha256:profileDigest(profile)});},loadAcceptance:async path=>{assert.equal(path,'/etc/dg-sites/'+profile.siteId+'/staging-acceptance/'+sha+'.json');return JSON.stringify(acceptance());},...change});

test('protected production refuses incomplete profiles, unverified account metadata and unsafe or missing immutable config IDs',async()=>{
 const empty=JSON.parse(await readFile(new URL('../infra/production/profile.example.json',import.meta.url),'utf8'));await assert.rejects(renderProtectedProductionBundle(empty,metadata));
 for(const p of [{...profile,host:'dg-nxttrack-01',port:4173},{...profile,supabaseRef:'lfsdgxcpdyghidzkzzvn'},{...profile,appUrl:'https://milo-staging.dgwebservices.nl'}])await assert.rejects(renderProtectedProductionBundle(p,metadata));
 for(const options of [{},{...metadata,accounts:null},{...metadata,accounts:{...accounts,[profile.runnerUser]:{uid:0,gid:3200}}},{...metadata,accounts:{...accounts,[profile.appUser]:accounts[profile.buildUser]}},{...metadata,configIds:[]},{...metadata,configIds:['other-v1']},{...metadata,configIds:['fixture-v2','../escape']},{...metadata,configIds:['fixture-v2','fixture-v2']}])await assert.rejects(renderProtectedProductionBundle(profile,options));
});
test('review bundle binds production paths, root profile pin, helper hashes and source provenance without GitHub secrets or runtime variables',async()=>{
 const b=await bundle(),paths=protectedProductionPaths(profile),policy=JSON.parse(b.files['protected-deploy.json'].content);assert.equal(b.manifest.installed,false);assert.equal(b.manifest.credentialsIncluded,false);assert.equal(b.manifest.profileDigest,profileDigest(profile));assert.equal(policy.productionProfileSha256,profileDigest(profile));assert.equal(policy.legacySha256,sha256(b.files['legacy-deploy-helper.py'].content));
 for(const [key,file] of [['gateSha256','release-gate.mjs'],['extractorSha256','extract-source.py'],['guardianSha256','lock-guardian.py']])assert.equal(policy[key],sha256(b.files[file].content));
 assert(b.files['deploy-entry.py'].content.includes(sha256(b.files['deploy-helper.py'].content)));assert.equal(b.files['deploy-entry.py'].path,paths.entry);assert.equal(b.files['deploy-helper.py'].path,paths.helper);assert.equal(b.files['legacy-deploy-helper.py'].path,paths.legacyHelper);
 const workflow=b.files['deploy-production.yml'].content;assert(!workflow.includes('secrets.'));assert(!workflow.includes('vars.'));assert(!workflow.includes('DG_STAGING_ACCEPTANCE_JSON'));assert(workflow.includes('github.token'));assert(workflow.includes('inputs.release_sha'));assert(workflow.includes('inputs.config_id'));assert(workflow.includes('test "$RUNNER_NAME" = \''+profile.runnerName+'\''));assert.equal((workflow.match(/actions\/checkout@/g)||[]).length,3,'Only hosted gates check out code; public verification separates control from application source');
 const deploy=workflow.split('\n  deploy:\n')[1].split('\n  verify-public:\n')[0];assert(!deploy.includes('actions/checkout@'),'The protected self-hosted deploy job never checks out either source');
 const verification=workflow.split('\n  verify-public:\n')[1];
 assert.match(verification,/ref: \$\{\{ github\.sha \}\}\n\s+path: production-control\n\s+persist-credentials: false/);
 assert.match(verification,/ref: \$\{\{ needs\.release-gate\.outputs\.release_sha \}\}\n\s+path: application-source\n\s+persist-credentials: false/);
 assert.match(verification,/working-directory: application-source/);
 assert.match(verification,/run: node \.\.\/production-control\/scripts\/deploy\/protected-production-root-gate\.mjs public --profile=\.\.\/production-control\/infra\/production\/profile\.json/);
 assert(b.files['service.unit'].content.includes('User='+profile.appUser));assert(b.files['service.unit'].content.includes('/srv/sites/'+profile.siteId+'/current/.runtime.env'));assert(b.files['site.caddy'].content.includes('reverse_proxy 127.0.0.1:'+profile.port));
 for(const [name,pin] of Object.entries(PROTECTED_PRODUCTION_TEMPLATE_PINS))assert.equal(sha256(await readFile(new URL('../'+name,import.meta.url))),pin);
 assert(b.manifest.sourcePins['scripts/deploy/protected-production-root-gate.mjs']);assert(b.manifest.sourcePins['scripts/deploy/production-profile.mjs']);assert(!/from ["'](?:pg|\.{1,2}\/)/.test(b.files['release-gate.mjs'].content),'Installed root code has no pg or mutable repository dependency');
});
test('production binding replaces original template bytes once even when confirmed target strings contain staging tokens',async()=>{
 const p={...profile,siteId:'milobingo-milo-staging',host:'dg-nxttrack-01.example',bucket:'run-mil-stg',port:4200},b=await renderProtectedProductionBundle(p,metadata),paths=protectedProductionPaths(p);
 assert(b.files['deploy-helper.py'].content.includes("SITE = '"+p.siteId+"'"));assert(b.files['deploy-helper.py'].content.includes("HOST = '"+p.host+"'"));assert(b.files['deploy-helper.py'].content.includes("LEGACY = Path('"+paths.legacyHelper+"')"));assert(b.files['legacy-deploy-helper.py'].content.includes("values.get('SUPABASE_STORAGE_BUCKET') == 'run-mil-stg'"));assert(b.files['site.caddy'].content.includes('reverse_proxy 127.0.0.1:4200'));
});
test('rendered Python preserves infrastructure validation while rejecting delivery env and keeps settings mode out of runtime.json',async t=>{
 const b=await bundle(),dir=await mkdtemp(join(tmpdir(),'milo-protected-prod-'));t.after(()=>rm(dir,{recursive:true,force:true}));for(const [name,file] of Object.entries(b.files))await writeFile(join(dir,name),file.content);
 const ca=rootCertificates.find(pem=>{const cert=new X509Certificate(pem);return cert.ca&&Date.parse(cert.validFrom)<=now&&Date.parse(cert.validTo)>now;});
 const values={NODE_ENV:'production',HOSTNAME:'127.0.0.1',MILO_LOCAL_AUTH:'false',PORT:String(profile.port),RELEASE_SHA:sha,RELEASE_ID:'300-1',CONFIG_VERSION:'fixture-v2',APP_URL:profile.appUrl,SUPABASE_URL:'https://'+profile.supabaseRef+'.supabase.co',SUPABASE_STORAGE_BUCKET:profile.bucket,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',SUPABASE_SECRET_KEY:'sb_secret_fixture',VLAMPIE_SETTINGS_KEY:'d'.repeat(64),SUPABASE_DB_CA_BASE64:Buffer.from(ca).toString('base64'),DATABASE_URL:'postgresql://milobingo_fixture_runtime:synthetic@db.'+profile.supabaseRef+'.supabase.co:5432/postgres?sslmode=verify-full',MAIL_ENVIRONMENT:'production'};
 const check="import importlib.util,json,sys;sys.dont_write_bytecode=True;s=importlib.util.spec_from_file_location('legacy',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);v=json.load(sys.stdin);assert m.runtime_values(v,sys.argv[2],'300-1',int(v['PORT']))==v;print('valid')";
 assert.equal(execFileSync('python3',['-I','-c',check,join(dir,'legacy-deploy-helper.py'),sha],{input:JSON.stringify(values),encoding:'utf8'}).trim(),'valid');
 for(const change of [{MAIL_MODE:'disabled'},{MAIL_MODE:'live'},{MAIL_ENVIRONMENT:'staging'},{SEND_EMAIL_HOOK_SECRET:'synthetic'},{MAIL_ALLOWED_RECIPIENTS:'parent@example.test'},{DATABASE_URL:values.DATABASE_URL.replace('milobingo_fixture_runtime:','postgres:')},{APP_URL:'https://evil.example'},{SUPABASE_URL:'https://lfsdgxcpdyghidzkzzvn.supabase.co'}])assert.notEqual(spawnSync('python3',['-I','-c',check,join(dir,'legacy-deploy-helper.py'),sha],{input:JSON.stringify({...values,...change})}).status,0);
 const brokerCheck="import importlib.util,json,sys;sys.dont_write_bytecode=True;s=importlib.util.spec_from_file_location('broker',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);assert m.PORT==int(sys.argv[2]);assert str(m.SITE_LOCK).endswith('/'+m.SITE+'.deploy.lock');assert str(m.GLOBAL_LOCK)=='/run/lock/dg-build.lock';assert m.arguments(['deploy',sys.argv[3],'300-1','fixture-v2']);print('broker-valid')";
 assert.equal(execFileSync('python3',['-I','-c',brokerCheck,join(dir,'deploy-helper.py'),String(profile.port),sha],{encoding:'utf8'}).trim(),'broker-valid');
 const privateBroadcast={version:1,enabled:true,environment:profile.appUrl,gameId:'10000000-0000-4000-8000-000000000001',ownerId:'10000000-0000-4000-8000-000000000002',profile:'duindorp-v22',marker:'10000000-0000-4000-8000-000000000003',expiresAt:Date.now()+3600000};
 const rehearsalCheck="import importlib.util,json,sys;sys.dont_write_bytecode=True;s=importlib.util.spec_from_file_location('broker',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);m.broadcast_rehearsal_configuration(json.load(sys.stdin))";
 assert.notEqual(spawnSync('python3',['-I','-c',rehearsalCheck,join(dir,'deploy-helper.py')],{input:JSON.stringify({APP_URL:profile.appUrl,VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify(privateBroadcast)})}).status,0,'The production broker cannot enable the private staging broadcast');
 assert(b.files['deploy-helper.py'].content.includes("'MAIL_ENVIRONMENT': 'production'"));assert(b.files['deploy-helper.py'].content.includes("- {'MAIL_ENVIRONMENT', 'MAIL_MODE', 'MAIL_ALLOWED_RECIPIENTS', 'SEND_EMAIL_HOOK_SECRET'}"));
 execFileSync(selectDigestVisudo().parser,['-cf',join(dir,'deploy.sudoers')],{stdio:'pipe'});
});
test('unreviewed protected source drift refuses rendering rather than silently installing altered root code',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-protected-source-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 for(const name of ['infra/staging/deploy-entry.py','infra/staging/deploy-helper.py','infra/staging/milobingo-staging.service.example','infra/staging/Caddyfile.example','scripts/deploy/provision-runtime.mjs','infra/production/deploy-production.yml.template',...Object.keys(PROTECTED_PRODUCTION_TEMPLATE_PINS)]){await import('node:fs/promises').then(fs=>fs.mkdir(dirname(join(dir,name)),{recursive:true}));await cp(new URL('../'+name,import.meta.url),join(dir,name));}
 await writeFile(join(dir,'infra/protected/deploy-entry.py'),'# unreviewed modified entry\n');await assert.rejects(renderProtectedProductionBundle(profile,{...metadata,sourceRoot:dir}),/beoordeelde/);
});
test('root production gate accepts exact green CI, own running workflow and actual same-SHA staging with five separately recorded checks',async()=>{
 const fixture=githubFixture(),proof=await verifyProtectedProductionRelease(profile,input(),proofOptions(fixture));assert.equal(proof.sha,sha);assert.equal(proof.staging.releaseId,'200-2');assert.equal(proof.stagingAcceptance.checks.length,5);assert.equal(proof.stagingAcceptance.source,'root-only-production-staging-acceptance-record');assert.equal(proof.deploymentRunUrl,'https://github.com/milobingo/platform/actions/runs/300');assert.equal(proof.profileDigest,profileDigest(profile));assert(!JSON.stringify(proof).includes(input().githubToken));
 assert.notEqual(stageControl,sha,'The staging workflow control source may be newer than its explicit candidate');assert(fixture.calls.every(call=>!call.url.includes('resend')&&!call.url.includes('supabase')));
});
test('latest CI, exact jobs, main ancestry and own in-progress production attempt are independently required',async()=>{
 for(const change of [{ciJob:{conclusion:'failure'}},{latestCi:{run_attempt:2}},{ancestry:'behind'},{production:{status:'completed',conclusion:'success'}},{production:{run_attempt:2}},{production:{head_repository:{full_name:'fork/platform'}}}]){const fixture=githubFixture(change);await assert.rejects(verifyProtectedProductionRelease(profile,input(),proofOptions(fixture)));}
 const fixture=githubFixture(),newest={...fixture.ci,id:101,conclusion:'failure'};const failed=githubFixture({ciRuns:[fixture.ci,newest]});await assert.rejects(verifyProtectedProductionRelease(profile,input(),proofOptions(failed)),/Latest/);
 for(const change of [{deploymentWorkflow:'deploy-staging.yml'},{repository:'fork/platform'},{sha:'b'.repeat(40)},{deploymentRun:{id:'300',attempt:0}}])await assert.rejects(verifyProtectedProductionRelease(profile,{...input(),...change},proofOptions(githubFixture())));
});
test('actual staging run, health, all three job identities and full five-check root record cannot be substituted or inferred',async()=>{
 for(const change of [{stage:{conclusion:'failure'}},{stage:{run_attempt:3}},{stage:{head_branch:'feature'}},{health:{revision:'b'.repeat(40)}},{health:{releaseId:'201-1'}},{stageJobs:[{name:'release-gate',status:'completed',conclusion:'success'}]}]){const fixture=githubFixture(change);await assert.rejects(verifyProtectedProductionRelease(profile,input(),proofOptions(fixture)));}
 const binding={releaseSha:sha,stagingRunId:200,stagingReleaseId:'200-2',now,notBefore:now-60000};const good=acceptance();assert.equal(validateProtectedProductionAcceptance(JSON.stringify(good),binding).checks.length,5);
 for(const change of [{releaseSha:'b'.repeat(40)},{stagingRunId:201},{stagingReleaseId:'200-1'},{observedAt:new Date(now-120000).toISOString()},{observedAt:new Date(now+1000).toISOString()},{checks:{...good.checks,mailGateway:{status:'disabled',evidence:'verification/mail.json'}}},{checks:{...good.checks,familyAuth:{status:'pending',evidence:'verification/auth.json'}}},{checks:{...good.checks,showAudioAndLiveCall:{status:'passed',evidence:'https://evil.example/proof'}}},{extra:'unreviewed'}])assert.throws(()=>validateProtectedProductionAcceptance(JSON.stringify({...good,...change}),binding));
 const fixture=githubFixture();await assert.rejects(verifyProtectedProductionRelease(profile,input(),proofOptions(fixture,{loadAcceptance:async()=>{throw Error('missing');}})),/record is missing/);await assert.rejects(verifyProtectedProductionRelease(profile,input(),proofOptions(fixture,{loadRootPolicy:async()=>JSON.stringify({productionProfileSha256:'0'.repeat(64)})})),/profile pin/);
});
test('the Vlampie B proposal is not production acceptance, even for its exact healthy staging release',async()=>{
 const raw=readFileSync(new URL('../infra/production/decisions/vlampie-b-7603000.proposal.json',import.meta.url),'utf8');
 const proposal=JSON.parse(raw);
 assert.equal(proposal.status,'pending-review');
 assert.deepEqual(proposal.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
 assert.equal(proposal.stagingReleaseId,proposal.stagingRunId+'-1');
 const fixture=githubFixture({health:{configVersion:proposal.stagingConfig}},proposal.releaseSha,proposal.stagingRunId,1);
 const candidate={...input(),sha:proposal.releaseSha};
 const options=proofOptions(fixture,{loadAcceptance:async()=>raw});
 const hosted=await verifyProtectedProductionRelease(profile,candidate,{...options,requireAcceptance:false});
 assert.equal(hosted.staging.releaseId,proposal.stagingReleaseId);
 await assert.rejects(verifyProtectedProductionRelease(profile,candidate,options),/Root staging acceptance/);
});
// The decision and profile are public. All provider responses, the clock and
// both protected file reads are local fixtures, including after the expiry date.
const decision=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-metadata-975e59b-2026-12-31.json',import.meta.url)));
const deploymentReview={state:'approved',user:{id:decision.reviewerId},environments:[{id:decision.environmentId,name:'production'}]};
const productionProfile=JSON.parse(readFileSync(new URL('../infra/production/profile.json',import.meta.url)));
const approved=Date.parse(decision.approvedAt);
const relativeTime=ms=>new Date(approved+ms).toISOString();
function checkReleaseException(change={}){
 const candidate=change.candidate??decision.releaseSha;
 const stageId=change.stageId??decision.stagingRunId,stageAttempt=change.stageAttempt??Number(decision.stagingReleaseId.split('-')[1]);
 const productionAttempt=change.productionAttempt??1;
 const fixture=githubFixture({
  ciId:change.ciId??decision.ciRunId,approvals:change.approvals??[deploymentReview],
  ciJob:change.ciJob,stageJobs:change.stageJobs,ancestry:change.ancestry,
  stage:{run_started_at:relativeTime(-120000),updated_at:relativeTime(-60000),...change.stage},
  health:{configVersion:decision.stagingConfig,...change.health},
  production:{created_at:relativeTime(10000),run_attempt:productionAttempt,...change.production},
 },candidate,stageId,stageAttempt);
 const record={
  format:2,decisionSha256:sha256(JSON.stringify(decision)),releaseSha:candidate,
  stagingReleaseId:stageId+'-'+stageAttempt,controlSha:head,productionRunId:300,productionAttempt,...change.record,
 };
 const policy={productionProfileSha256:profileDigest(productionProfile),allowedConfigIds:[decision.productionConfig],...change.policy};
 return verifyProtectedProductionRelease(productionProfile,{...input(),sha:candidate,deploymentRun:{id:'300',attempt:productionAttempt}},{
  fetchFn:fixture.fetchFn,now:change.now??approved+30000,
  loadRootPolicy:async path=>{
   assert.equal(path,'/etc/dg-sites/'+decision.siteId+'/protected-deploy.json');
   return JSON.stringify(policy);
  },
  loadAcceptance:async path=>{
   assert.equal(path,'/etc/dg-sites/'+decision.siteId+'/staging-acceptance/'+candidate+'.json');
   return JSON.stringify(record)+(change.terminator??'\n');
  },
 });
}

test('the archived Vlampie B decision matches its proposal',()=>{
 const decision=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-b-7603000-2026-12-24.json',import.meta.url)));
 const proposal=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-b-7603000.proposal.json',import.meta.url)));
 for(const key of ['siteId','releaseSha','ciRunId','stagingRunId','stagingReleaseId','stagingConfig','productionConfig','observations'])assert.deepEqual(decision[key],proposal[key]);
});

test('the archived booklet decision is restricted to the approved application and does not attest to any field tests',()=>{
 const decision=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-boekjes-88dc0ec-2026-12-26.json',import.meta.url)));
 assert.equal(decision.releaseSha,'88dc0ec18f138fe9b9d9a51dcf65bafe4d97b3ff');
 assert.equal(decision.ciRunId,51958056800);
 assert.equal(decision.ciAttempt,1);
 assert.equal(decision.stagingRunId,51960027461);
 assert.equal(decision.stagingReleaseId,'51960027461-1');
 assert.equal(decision.stagingConfig,'staging-vlampie-v5-2026-12-15');
 assert.equal(decision.productionConfig,'production-2026-11-15-v1');
 assert.equal(decision.siteId,'milobingo-production');
 assert.equal(decision.reviewerId,212954104);
 assert.equal(decision.environmentId,26371862322);
 assert.equal(decision.expiresAt,'2026-12-26T17:30:00Z');
 assert.deepEqual(decision.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
});

test('the archived family and practice release decision is restricted to the approved application and does not attest to any field tests',()=>{
 const decision=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-gezinnen-f30b3ea-2026-12-26.json',import.meta.url)));
 assert.equal(decision.releaseSha,'f30b3ea185b9bfbb1a090bcdc29dee9a0948d4a9');
 assert.equal(decision.ciRunId,51981781698);
 assert.equal(decision.ciAttempt,1);
 assert.equal(decision.stagingRunId,51983971319);
 assert.equal(decision.stagingReleaseId,'51983971319-1');
 assert.equal(decision.stagingConfig,'staging-vlampie-v5-2026-12-15');
 assert.equal(decision.productionConfig,'production-2026-11-15-v1');
 assert.equal(decision.siteId,'milobingo-production');
 assert.equal(decision.reviewerId,212954104);
 assert.equal(decision.environmentId,26371862322);
 assert.equal(decision.expiresAt,'2026-12-26T20:00:00Z');
 assert.deepEqual(decision.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
});

test('the expired archive and speech decision remains unchanged after its rejected deployment',()=>{
 const expired=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-archief-spreekteksten-0b01e0d-2026-12-27.json',import.meta.url)));
 assert.equal(expired.releaseSha,'0b01e0d8d4bef4bb9f3e2c64da2200ab09a122f8');
 assert.equal(expired.expiresAt,'2026-12-27T17:00:00Z');
 assert.deepEqual(expired.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
});

test('the consumed vlampie-archief-spreekteksten-0b01e0d-herstel-2026-12-27 decision remains unchanged',()=>{
 const archived=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-archief-spreekteksten-0b01e0d-herstel-2026-12-27.json',import.meta.url)));
 assert.equal(sha256(JSON.stringify(archived)),'1320c4582bff588fdea394091ad6fcff6d01f9587b377c54ef6753a04fdccd07');
 assert.deepEqual(archived.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
});

test('the consumed vlampie-gezinsboekjes-compat-40a313f-2026-12-28 decision remains unchanged',()=>{
 const archived=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-gezinsboekjes-compat-40a313f-2026-12-28.json',import.meta.url)));
 assert.equal(sha256(JSON.stringify(archived)),'ef28d5ecc5a368fecc0ea0d963f3438c2ade80f7695c637e40de59d99e53a655');
 assert.deepEqual(archived.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
});

test('the consumed booklet upgrade decision remains unchanged',()=>{
 const archived=JSON.parse(readFileSync(new URL('../infra/production/decisions/vlampie-gezinsboekjes-upgrade-86f6321-2026-12-28.json',import.meta.url)));
 assert.equal(sha256(JSON.stringify(archived)),'72ef941fbede016a5eaf118b930fed901827c91da6b3e1de95fd5b7dda2e8a54');
 assert.deepEqual(archived.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
});

test('the current release decision is restricted to the approved application and does not attest to any field tests',async()=>{
 const expected={"releaseSha":"975e59bca92e5e3e48802e97f0f21fc560e91332","ciRunId":52956952598,"ciAttempt":1,"stagingRunId":52959709435,"stagingReleaseId":"52959709435-1","stagingConfig":"staging-vlampie-v5-2026-12-15","productionConfig":"production-2026-11-15-v1","siteId":"milobingo-production","reviewerId":212954104,"environmentId":26371862322,"expiresAt":"2026-12-31T13:57:50.842Z"};
 for(const [key,value] of Object.entries(expected))assert.equal(decision[key],value);
 assert.equal(decision.type,'one-production-dispatch');
 assert.deepEqual(decision.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(key=>[key,'unconfirmed'])));
 const proof=await checkReleaseException();
 assert.equal(proof.sha,decision.releaseSha);
 assert.equal(proof.staging.id,decision.stagingRunId);
 assert.equal(proof.staging.releaseId,decision.stagingReleaseId);
 assert.equal(proof.staging.configVersion,decision.stagingConfig);
 assert.equal(proof.acceptanceRequired,true);
 assert.equal(proof.stagingAcceptance.source,'root-only-release-exception');
 assert.equal(proof.stagingAcceptance.waived,true);
 assert.deepEqual(proof.stagingAcceptance.observations,decision.observations);
 assert.doesNotMatch(JSON.stringify(proof.stagingAcceptance),/"status":"passed"/);
 assert.deepEqual(Object.keys(decision.observations).sort(),[...PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS].sort());
 assert(!Object.values(decision.observations).includes('passed'));
 assert(!JSON.stringify(proof).includes(input().githubToken));
});

test('The one-time release requires personal GitHub approval on the exact production run and environment',async()=>{
 for(const approvals of [
  [],{},[null],[deploymentReview,deploymentReview],
  [{...deploymentReview,state:'rejected'}],[{...deploymentReview,state:'pending'}],
  [{...deploymentReview,user:{id:decision.reviewerId+1}}],[{...deploymentReview,user:null}],
  [{...deploymentReview,environments:[]}],
  [{...deploymentReview,environments:[{id:decision.environmentId,name:'staging'}]}],
  [{...deploymentReview,environments:[{id:decision.environmentId+1,name:'production'}]}],
 ])await assert.rejects(checkReleaseException({approvals}),/Explicit approval/);
});

test('The one-time release still requires the approved green CI run, main ancestry and the exact healthy staging release',async()=>{
 for(const change of [
  {ciId:decision.ciRunId+1},{production:{id:51960622653}},
  {ciJob:{conclusion:'failure'}},{ancestry:'behind'},{stage:{conclusion:'failure'}},{stageJobs:[]},
  {health:{status:'unhealthy'}},{health:{revision:sha}},{health:{configVersion:'other-stage'}},
  // Even synchronized substitutions in CI, health, workflow and the private
  // record must not transfer the public decision to a different candidate.
  {candidate:sha},{stageId:decision.stagingRunId+1},{stageAttempt:2},
  {stage:{updated_at:relativeTime(5000)}},
  {policy:{allowedConfigIds:undefined}},{policy:{allowedConfigIds:['other-production']}},{policy:{allowedConfigIds:[decision.productionConfig,'extra']}},
 ])await assert.rejects(checkReleaseException(change),JSON.stringify(change));
});

test('The one-time release exception is time bounded and locked to one workflow control source, run and attempt',async()=>{
 const expires=Date.parse(decision.expiresAt);
 await checkReleaseException({now:approved,stage:{updated_at:relativeTime(0)},production:{created_at:relativeTime(0)}});
 await checkReleaseException({now:expires-1});
 for(const change of [
  {now:approved-1},{now:expires},{now:expires+1},{production:{created_at:relativeTime(-1)}},
  {production:{created_at:relativeTime(30001)}},{production:{created_at:'invalid'}},
  {production:{head_sha:stageControl},record:{controlSha:stageControl}},{production:{status:'completed',conclusion:'success'}},
  {productionAttempt:2},{record:{controlSha:stageControl}},{record:{productionRunId:301}},{record:{productionAttempt:2}},
  {record:{releaseSha:sha}},{record:{stagingReleaseId:'200-2'}},
  {record:{decisionSha256:'0'.repeat(64)}},{record:{extra:'unreviewed'}},{terminator:''},
 ])await assert.rejects(checkReleaseException(change),JSON.stringify(change));
});

test('hosted gate may report pending root acceptance but cannot manufacture the five-check root receipt',async()=>{
 const fixture=githubFixture(),result=await verifyProtectedProductionRelease(profile,input(),{...proofOptions(fixture),requireAcceptance:false,loadAcceptance:()=>{throw Error('Hosted code cannot read root acceptance');}});assert.equal(result.acceptanceRequired,false);assert(!result.stagingAcceptance);
 const b=await bundle();assert(b.files['release-gate.mjs'].content.includes('runInstalledProtectedProductionGate'));assert(b.files['release-gate.mjs'].content.includes('requireAcceptance = true'));assert(!b.files['deploy-helper.py'].content.includes('requireAcceptance'));
});
test('the actual installed gate subprocess has one production CLI and consumes stdin without running the staging CLI',async t=>{
 const b=await bundle(),dir=await mkdtemp(join(tmpdir(),'milo-production-gate-cli-'));t.after(()=>rm(dir,{recursive:true,force:true}));const gate=join(dir,'installed-gate.mjs');await writeFile(gate,b.files['release-gate.mjs'].content,{mode:0o600});
 const result=spawnSync(process.execPath,[gate,'--stdin'],{input:'{}',encoding:'utf8',cwd:dir,env:{PATH:process.env.PATH},timeout:5000});
 assert.equal(result.status,1);assert.equal(result.stdout,'');assert.deepEqual(result.stderr.trim().split('\n'),['Protected production gate refused: exact CI, own running workflow and complete root-owned staging acceptance are required.']);assert.equal(b.manifest.stagingGateCliRemoved,true);
});
test('root-only record reader refuses a runner-owned file or symbolic path rather than accepting writable evidence',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-untrusted-record-'));t.after(()=>rm(dir,{recursive:true,force:true}));const path=join(dir,'acceptance.json');await writeFile(path,JSON.stringify(acceptance()),{mode:0o600});assert.throws(()=>readProtectedProductionFile(path));
});
test('public production verifier binds config and exact candidate assets even when the control checkout is newer',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-production-public-source-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const applicationSource=join(dir,'application-source'),controlSource=join(dir,'production-control');
 const assets=['/assets/milo-friends/logo.png','/assets/milo-friends/characters/milo.png'];
 for(const root of [applicationSource,controlSource])for(const asset of assets){const path=resolve(root,'public'+asset);await mkdir(dirname(path),{recursive:true});await writeFile(path,root===applicationSource?'accepted-candidate-'+asset:'newer-control-'+asset);}
 const fetchFn=async(target,options={})=>{const url=new URL(target);assert.equal(url.origin,profile.appUrl);assert.equal(options.redirect,'error');if(url.pathname==='/api/health')return Response.json({status:'ok',revision:sha,releaseId:'300-1',configVersion:'fixture-v3'});if(url.pathname==='/spelen')return new Response('<script src="/_next/static/fixture.js"></script>');if(url.pathname.startsWith('/_next/'))return new Response('script');if(url.pathname.startsWith('/assets/'))return new Response(readFileSync(resolve(applicationSource,'public'+url.pathname)));if(url.pathname==='/api/auth/session')return options.headers?.Origin?new Response(null,{status:403}):Response.json({authenticated:false,localAvailable:false,configured:true});if(url.pathname==='/api/bingo/games')return new Response(null,{status:401});if(url.pathname==='/auth/local')return new Response(null,{status:403});throw Error('Unexpected request');};
 const options={releaseSha:sha,releaseId:'300-1',configId:'fixture-v3',fetchFn,sourceRoot:applicationSource};
 assert.equal((await verifyProtectedProductionPublic(profile,options)).status,'passed');
 await assert.rejects(verifyProtectedProductionPublic(profile,{...options,sourceRoot:controlSource}),/asset differs/);
 await assert.rejects(verifyProtectedProductionPublic(profile,{...options,configId:'wrong-config'}),/identity/);
});

function showDispatch(change={}){
 const candidate='6aab99e1e840ab5a06739a5d6ebc35a5420c6e03',release=change.release??candidate,owner={id:212954104},stageId=change.stageId??51723146477;
 const created='2026-12-25T04:00:00Z',attempt=change.attempt??1;
 const fixture=githubFixture({
  ciId:change.ciId??51720632778,ciJob:change.ciJob,stageJobs:change.stageJobs,
  stage:{run_started_at:'2026-12-25T03:50:00Z',updated_at:'2026-12-25T03:59:00Z',...change.stage},
  health:{configVersion:'staging-vlampie-v5-2026-12-15',...change.health},
  production:{created_at:created,run_attempt:attempt,actor:owner,triggering_actor:owner,...change.production},
 },release,stageId,1);
 const binding={format:3,releaseSha:candidate,ciRunId:51720632778,stagingReleaseId:'51723146477-1',controlSha:head,
  productionRunId:300,productionAttempt:1,ownerId:owner.id,
  observations:Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(name=>[name,'unconfirmed'])),...change.binding};
 const policy={productionProfileSha256:profileDigest(productionProfile),allowedConfigIds:[productionProfile.configVersion],...change.policy};
 return verifyProtectedProductionRelease(productionProfile,{...input(),sha:release,deploymentRun:{id:'300',attempt}},{
  fetchFn:fixture.fetchFn,now:Date.parse(change.now??'2026-12-25T04:01:00Z'),
  loadRootPolicy:async()=>JSON.stringify(policy),
  loadAcceptance:async()=>change.raw??JSON.stringify(binding)+'\n',
 });
}
test('owner-directed show dispatch retains the five unconfirmed observations, identity and time limits',async()=>{
 const proof=await showDispatch();
 assert.equal(proof.stagingAcceptance.waived,true);
 assert.deepEqual(proof.stagingAcceptance.observations,Object.fromEntries(PROTECTED_PRODUCTION_ACCEPTANCE_CHECKS.map(k=>[k,'unconfirmed'])));
 for(const change of [
  {raw:''},{binding:{productionRunId:301}},{binding:{controlSha:stageControl}},{binding:{stagingReleaseId:'51723146477-2'}},
  {stageId:123,binding:{stagingReleaseId:'123-1'}},{binding:{observations:{familyAuth:'passed'}}},
  {binding:{checks:{}}},{binding:{ownerId:123}},{binding:{releaseSha:sha}},{ciId:400},{ciJob:{conclusion:'failure'}},
  {release:sha,binding:{releaseSha:sha}},{stageJobs:[]},{health:{configVersion:'other'}},
  {policy:{allowedConfigIds:[productionProfile.configVersion,'another']}},{production:{actor:{id:123}}},
  {production:{triggering_actor:null}},{production:{head_sha:stageControl}},{attempt:2,binding:{productionAttempt:2}},
  {stage:{updated_at:'2026-12-25T04:00:01Z'}},{now:'2026-12-25T03:59:59Z'},{now:'2026-12-25T04:15:00Z'},
  {production:{created_at:'2026-12-25T04:59:00Z'},now:'2026-12-25T05:00:00Z'}
 ])await assert.rejects(showDispatch(change));
});
