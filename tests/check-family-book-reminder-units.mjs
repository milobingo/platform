import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {loadProductionProfile,productionPaths} from '../scripts/deploy/production-profile.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
function parseUnit(source){
 const sections={};let section;
 for(const raw of source.split('\n')){
  const line=raw.trim();if(!line||line.startsWith('#'))continue;
  if(/^\[[A-Za-z]+\]$/.test(line)){section=line.slice(1,-1);assert(!Object.hasOwn(sections,section),'Duplicate unit section');sections[section]={};continue;}
  const split=line.indexOf('=');assert(section&&split>0,'Expected a unit section and assignment');
  const key=line.slice(0,split),value=line.slice(split+1);assert(!Object.hasOwn(sections[section],key),'Duplicate unit directive');sections[section][key]=value;
 }
 return sections;
}
const profile=await loadProductionProfile(),paths=productionPaths(profile),current=paths.siteRoot+'/current';
const service=parseUnit(await read('infra/production/family-book-reminders.service'));
const timer=parseUnit(await read('infra/production/family-book-reminders.timer'));

test('reminder service uses the current production runtime and skips releases without the worker',()=>{
 assert.deepEqual(Object.keys(service),['Unit','Service']);
 assert.equal(profile.appUser,'app-mil-prd');
 assert.equal(service.Unit.Wants,'network-online.target');assert.equal(service.Unit.After,'network-online.target');
 assert.equal(service.Unit.ConditionPathExists,current+'/.next/standalone/.milo/family-book-reminders.mjs');
 assert.deepEqual(service.Service,{
  Type:'oneshot',User:profile.appUser,Group:profile.appUser,
  WorkingDirectory:current+'/.next/standalone',Environment:'NODE_ENV=production NEXT_TELEMETRY_DISABLED=1',
  EnvironmentFile:current+'/.runtime.env',ExecStart:paths.node+' .milo/family-book-reminders.mjs --production',
  Restart:'no',TimeoutStartSec:'10min',TimeoutStopSec:'30s',KillMode:'control-group',MemoryMax:'512M',TasksMax:'64',
  UMask:'0077',NoNewPrivileges:'true',PrivateTmp:'true',ProtectHome:'true',ProtectSystem:'strict',
  CapabilityBoundingSet:'',AmbientCapabilities:'',StandardOutput:'journal',StandardError:'journal',SyslogIdentifier:'family-book-reminders',
 });
});

test('reminder timer has only the daily Amsterdam schedule without startup, random delay or catch-up',async()=>{
 assert.deepEqual(Object.keys(timer),['Unit','Timer','Install']);
 assert.deepEqual(timer.Timer,{OnCalendar:'*-*-* 08:00:00 Europe/Amsterdam',Unit:'family-book-reminders.service',Persistent:'false',AccuracySec:'1s',RandomizedDelaySec:'0'});
 assert.deepEqual(timer.Install,{WantedBy:'timers.target'});
 const checks=await read('scripts/run-checks.mjs');
 assert.equal(checks.split("'tests/check-family-book-reminder-units.mjs'").length-1,1,'Run the offline contract once in the normal test suite');
 assert.match(checks,/checks\.unshift\([^\n]*'tests\/check-family-book-reminder-units\.mjs'/);
});

test('systemd calendar parser accepts the daily local-time schedule when installed',t=>{
 const result=spawnSync('systemd-analyze',['calendar','--no-pager','--iterations=2',timer.Timer.OnCalendar],{encoding:'utf8',timeout:10000,env:{...process.env,LC_ALL:'C'}});
 if(result.error?.code==='ENOENT'){t.skip('systemd-analyze is unavailable in this offline environment');return;}
 assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);
 assert.match(result.stdout,/Normalized form: \*-\*-\* 08:00:00 Europe\/Amsterdam/);
});

test('reminder command refuses another origin before storage and keeps diagnostics free of runtime values',()=>{
 const result=spawnSync(process.execPath,['scripts/run-family-book-reminders.mjs','--production','--dry-run'],{cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:10000,env:{MAIL_ENVIRONMENT:'production',APP_URL:'https://wrong.example.invalid',DATABASE_URL:'PRIVATE-DATABASE-RUNTIME-VALUE'}});
 assert.equal(result.error,undefined);assert.equal(result.status,1);assert.equal(result.stdout,'');
 const diagnostic=JSON.parse(result.stderr.trim());assert.equal(diagnostic.status,'failed');assert(!result.stderr.includes('PRIVATE-DATABASE-RUNTIME-VALUE'));assert(!result.stderr.includes('wrong.example.invalid'));assert(!result.stderr.includes(' at '));
});
