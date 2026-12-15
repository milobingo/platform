#!/usr/bin/env node
/** Prepare a fresh full V22 project; never patch a user's working Unreal project in place. */
import {readFile,mkdir,cp,readdir,lstat,writeFile} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const overlay=resolve(dirname(fileURLToPath(import.meta.url)),'../../unreal/DuindorpV22');
async function files(dir){const out=[];for(const entry of await readdir(dir,{withFileTypes:true})){const path=resolve(dir,entry.name);if(entry.isSymbolicLink())throw Error('Use an unmodified complete V22 project without source symlinks.');if(entry.isDirectory())out.push(...await files(path));else if(entry.isFile())out.push(path);}return out;}
export async function prepareUnrealProject({source,target,engine}){
 source=resolve(source);target=resolve(target);engine=resolve(engine);
 if(source===target||!relative(source,target).startsWith('..')||!relative(target,source).startsWith('..'))throw Error('Choose a new target outside the original project.');
 try{await lstat(target);throw Error('The target already exists; choose a fresh directory.');}catch(error){if(error.code!=='ENOENT')throw error;}
 const build=JSON.parse(await readFile(resolve(engine,'Engine/Build/Build.version'),'utf8'));
 if(build.MajorVersion!==5||build.MinorVersion!==9||build.PatchVersion!==0||build.Changelist!==60738873||build.BranchName!=='++UE5+Release-5.9')throw Error('This V22 source requires the verified Unreal 5.9 Preview 2 build CL60738873, not the Milo UE5.8 installation.');
 const project=JSON.parse(await readFile(resolve(source,'DuindorpLive.uproject'),'utf8'));
 if(!project.Modules?.some(x=>x.Name==='DuindorpLive'))throw Error('The complete DuindorpLive project is required.');
 for(const name of ['Source/DuindorpLive/V22Speler.inl','Content/V22/strand.dlv','Content/V14/Sign.dlb','Config/DefaultEngine.ini']){const st=await lstat(resolve(source,name));if(!st.isFile()||st.size<1)throw Error('Full V22 source/content is incomplete: '+name);}
 const expected=JSON.parse(await readFile(resolve(overlay,'Original-Source-SHA256.json'),'utf8'));
 for(const entry of expected.files){
  const path=resolve(source,'Source',entry.path),st=await lstat(path);
  if(!st.isFile()||st.isSymbolicLink()||createHash('sha256').update(await readFile(path)).digest('hex')!==entry.sha256)throw Error('The full V22 source differs from the supplied reference: '+entry.path+'. Rebase the overlay explicitly before building.');
 }
 const originals=await files(resolve(source,'Source'));const originalSource=await Promise.all(originals.map(async path=>({path:relative(source,path).replaceAll('\\','/'),sha256:createHash('sha256').update(await readFile(path)).digest('hex')})));
 await mkdir(target,{recursive:false});
 for(const name of ['DuindorpLive.uproject','Config','Content','Source'])await cp(resolve(source,name),resolve(target,name),{recursive:true,dereference:false,errorOnExist:true,force:false});
 await cp(resolve(overlay,'Source'),resolve(target,'Source'),{recursive:true,force:true});
 const integratedSource=await Promise.all((await files(resolve(target,'Source'))).map(async path=>({path:relative(target,path).replaceAll('\\','/'),sha256:createHash('sha256').update(await readFile(path)).digest('hex')})));
 const receipt={version:1,profile:'duindorp-v22',engineBuild:build,source,target,createdAt:new Date().toISOString(),originalSource,integratedSource,compiled:false,runtimeTested:false};
 await writeFile(resolve(target,'Platform-V5-Source-Receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});return receipt;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==5)throw Error('Usage: node scripts/vlampie-v5/prepare-unreal-project.mjs FULL_V22_PROJECT NEW_TARGET UE_5.9_PREVIEW_2');const r=await prepareUnrealProject({source:process.argv[2],target:process.argv[3],engine:process.argv[4]});process.stdout.write(JSON.stringify({profile:r.profile,files:r.integratedSource.length,compiled:false,runtimeTested:false})+'\n');}
 catch(e){process.stderr.write(e.message+'\n');process.exitCode=1;}
}
