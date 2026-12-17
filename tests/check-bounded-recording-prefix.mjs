import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,appendFile,readFile,chmod,link,symlink,rename,rm,truncate} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {withV51BoundedRecordingPrefix,runV51BoundedPrefixTool,v51BoundedPrefixUrl} from '../scripts/vlampie-v51/bounded-recording-prefix.mjs';
import {v51BoundedClipArguments} from '../scripts/vlampie-v51/bounded-recording-clip.mjs';
const bytes=Buffer.alloc(100000,97),sha256=createHash('sha256').update(bytes).digest('hex');
async function fixture(fn){const directory=await mkdtemp(join(tmpdir(),'v51-prefix-test-'));await chmod(directory,0o700);try{const file=join(directory,'received.webm');await writeFile(file,bytes,{mode:0o600});await fn({file,bytes:bytes.length,sha256},directory);}finally{await rm(directory,{recursive:true,force:true});}}
test('real inherited fd3 exposes the original prefix; append is allowed and the fixed EOF is explicit',async()=>fixture(async p=>{
 const result=await withV51BoundedRecordingPrefix(p,async input=>{await appendFile(p.file,'new append-only bytes');const r=await runV51BoundedPrefixTool(input,process.execPath,['-e','const fs=require("node:fs");const b=Buffer.alloc(100000);const n=fs.readSync(3,b,0,b.length,0);process.stdout.write(require("node:crypto").createHash("sha256").update(b.subarray(0,n)).digest("hex"));']);assert.equal(r.stdout.toString(),p.sha256);assert.equal(input.inputUrl,'subfile,,start,0,end,100000,,:/proc/self/fd/3');return 42;});
 assert.equal(result.result,42);assert.equal(result.prefix.receivedPrefixRechecked,true);assert.equal(result.prefix.wholeRecordingCopied,false);assert.equal(result.prefix.sourceBytesAfter>result.prefix.sourceBytesBefore,true);assert.equal((await readFile(p.file)).length,result.prefix.sourceBytesAfter);
}));
test('prefix rewrite, truncation or source pathname replacement refuses publication',async()=>{
 for(const change of [async p=>{await writeFile(p.file,Buffer.alloc(100000,98));},async p=>truncate(p.file,99999),async(p,d)=>{await rename(p.file,join(d,'previous.webm'));await writeFile(p.file,bytes,{mode:0o600});}])await fixture(async(p,d)=>assert.rejects(withV51BoundedRecordingPrefix(p,async()=>change(p,d)),/v51_bounded_prefix_/));
});
test('wrong hash and unsafe hardlink, symlink or permissions never enter operation',async()=>{
 for(const change of [async p=>{p.sha256='0'.repeat(64);},async(p,d)=>link(p.file,join(d,'hardlink')),async(p,d)=>{await rename(p.file,join(d,'original.webm'));await symlink(join(d,'original.webm'),p.file);},async p=>chmod(p.file,0o644)])await fixture(async(p,d)=>{await change(p,d);let entered=false;await assert.rejects(withV51BoundedRecordingPrefix(p,async()=>{entered=true;}));assert.equal(entered,false);});
});
test('callback failure closes the descriptor and keeps the original bytes',async()=>fixture(async p=>{
 let descriptor;await assert.rejects(withV51BoundedRecordingPrefix(p,async input=>{descriptor=input.descriptor;throw Error('real callback failure');}),/real callback failure/);
 const {fstatSync}=await import('node:fs');assert.throws(()=>fstatSync(descriptor),{code:'EBADF'});assert.deepEqual(await readFile(p.file),bytes);
}));
test('input URL and child output remain bounded; no unbounded end=0 or invented frame rate',async()=>{
 for(const n of [0,99999,-1,NaN,6*1024**3+1])assert.throws(()=>v51BoundedPrefixUrl(n));
 await fixture(async p=>assert.rejects(withV51BoundedRecordingPrefix(p,input=>runV51BoundedPrefixTool(input,process.execPath,['-e','process.stdout.write("x".repeat(200));'],{maxBytes:100})),/v51_bounded_tool_output_limit/));
});
test('accurate input seek precedes the input; duration and original codec/framerate policy are preserved',()=>{
 const args=v51BoundedClipArguments({prefixBytes:100000,fromSeconds:7000,seconds:86},'/private/temp.mp4');assert.ok(args.indexOf('-ss')<args.indexOf('-i'));assert.ok(args.indexOf('-t')>args.indexOf('-i'));assert.equal(args[args.indexOf('-protocol_whitelist')+1],'file,subfile');assert.equal(args[args.indexOf('-fps_mode')+1],'passthrough');assert.equal(args.includes('-r'),false);assert.equal(args.includes('-noaccurate_seek'),false);assert.equal(args[args.indexOf('-c:v')+1],'libx264');assert.equal(args[args.indexOf('-c:a')+1],'aac');for(const seconds of [-1,0,1,600,NaN])assert.throws(()=>v51BoundedClipArguments({prefixBytes:100000,fromSeconds:0,seconds},'temp.mp4'));
});
