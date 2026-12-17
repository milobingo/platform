import test from 'node:test';
import assert from 'node:assert/strict';
import {mapR4NativeArtifactAlias,validateR4AliasBinding} from '../scripts/vlampie-v51/native-artifact-alias-r4.mjs';
const R='/tmp/vlampie-v51-staging-full-show-r4-20261216',I='/dev/shm/vlampie-v51-staging-full-show-r4-20261216/ipc';
const now=1797468452188,until=1797477672196;
function fixture(){
 const metadata={version:1,gameId:'6927c706-5b2c-4170-8499-9d9a90af449e',ownerId:'23258f80-b4b4-490b-84a3-81cf5ae0416e',fixtureMarker:'c8d8db91-117d-4ff4-89f0-7531a088f4e2',origin:'https://milo-staging.dgwebservices.nl',engineId:'6638053d-12b0-425a-8db6-c26b0baa5163',generation:15,expiresAt:until};
 const scope={...metadata,marker:metadata.fixtureMarker,scopeExtended:false};
 const id='12bafec0-f2dc-4fbb-9ab7-e00599175a4f';
 const packet={version:1,profile:'duindorp-v22',brandId:'vlampie',gameId:metadata.gameId,engineId:metadata.engineId,generation:15,environment:metadata.origin,sessionId:'3ddcb6f6-9a78-468a-9012-1f6dad8ae9fd',sequence:3000,issuedAt:now,expiresAt:now+1000,privateResult:{id,resultId:'aff6d720-cef3-4919-a9f8-17e0a75a7339',gameId:metadata.gameId,mode:'native',winnerId:'unmodified-private-winner',seed:123},artifact:{path:`${I}/results/${id}/geometry.bin`,sha256:'e'.repeat(64),bytes:8103800,preparationHash:'c'.repeat(64)}};
 const dirs=new Set([R,I,`${I}/results`,`${I}/results/${id}`]);
 const regular={uid:1000,mode:0o100600,size:8103800,dev:1,ino:2,nlink:1,isFile:()=>true,isDirectory:()=>false,isSymbolicLink:()=>false};
 const fs={lstat:async p=>dirs.has(p)?{uid:1000,mode:0o40700,isDirectory:()=>true,isSymbolicLink:()=>false}:p===`${R}/ipc`?{uid:1000,isSymbolicLink:()=>true}:regular,realpath:async p=>p===`${R}/ipc`?I:p.startsWith(`${R}/ipc/`)?p.replace(`${R}/ipc`,I):p,stat:async()=>regular};
 return {packet,metadata,scope,fs,directory:I,now};
}
const mapped=f=>mapR4NativeArtifactAlias(f.packet,f);
test('only path spelling changes; exact winner/canonical/geometry and original packet stay intact',async()=>{
 const f=fixture(),before=structuredClone(f.packet),out=await mapped(f);
 assert.equal(out.artifact.path,f.packet.artifact.path.replace(I,`${R}/ipc`));
 assert.deepEqual({...out,artifact:{...out.artifact,path:before.artifact.path}},before);
 assert.deepEqual(f.packet,before);
 assert.equal(out.privateResult,f.packet.privateResult);
});
test('wrong show, engine, generation, expiry, owner, marker or origin is refused',async()=>{
 for(const [object,key,value] of [['metadata','generation',12],['scope','scopeExtended',true],['metadata','engineId','other'],['scope','ownerId','other'],['metadata','fixtureMarker','other'],['metadata','origin','https://example.test'],['packet','gameId','other'],['packet','generation',12],['packet','expiresAt',now],['packet','expiresAt',now+10001]]){
  const f=fixture();f[object][key]=value;await assert.rejects(mapped(f),/alias was not verified/);
 }
 assert.throws(()=>validateR4AliasBinding(fixture().metadata,fixture().scope,until),/alias was not verified/);
});
test('only exact current real IPC/results/id path is accepted',async()=>{
 for(const path of [`${R}/ipc/results/12bafec0-f2dc-4fbb-9ab7-e00599175a4f/geometry.bin`,`${I}/results/../other/geometry.bin`,`${I}/results/foreign/geometry.bin`,`${I}/results/12bafec0-f2dc-4fbb-9ab7-e00599175a4f/other.bin`]){
  const f=fixture();f.packet.artifact.path=path;await assert.rejects(mapped(f));
 }
 const f=fixture();f.directory='/tmp/vlampie-v51-staging-full-show-r3-20261216/ipc';await assert.rejects(mapped(f));
});
test('foreign link, directory mode/uid, file symlink, size or inode substitution is refused',async()=>{
 for(const type of ['link','directory-mode','directory-uid','file-symlink','file-size','file-hardlink','inode']){
  const f=fixture(),ls=f.fs.lstat,real=f.fs.realpath,st=f.fs.stat;
  if(type==='link')f.fs.realpath=async p=>p===`${R}/ipc`?'/another/ipc':real(p);
  if(type==='directory-mode')f.fs.lstat=async p=>p===I?{...await ls(p),mode:0o40755}:ls(p);
  if(type==='directory-uid')f.fs.lstat=async p=>p===I?{...await ls(p),uid:0}:ls(p);
  if(type==='file-symlink')f.fs.lstat=async p=>p===f.packet.artifact.path?{...await ls(p),isSymbolicLink:()=>true}:ls(p);
  if(type==='file-size')f.fs.lstat=async p=>p===f.packet.artifact.path?{...await ls(p),size:1}:ls(p);
  if(type==='file-hardlink')f.fs.lstat=async p=>p===f.packet.artifact.path?{...await ls(p),nlink:2}:ls(p);
  if(type==='inode')f.fs.stat=async p=>({...await st(p),ino:99});
  await assert.rejects(mapped(f),/alias was not verified/);
 }
});
