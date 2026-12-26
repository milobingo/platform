import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
const root=resolve('unreal/DuindorpV22/Source/DuindorpLive');
test('native SHA-256 executes standard, boundary and binary known vectors without trusting a CLI hash',async t=>{
 const run=promisify(execFile),dir=await mkdtemp(join(tmpdir(),'vlampie-native-sha-'));
 try{await run('c++',['--version']);}catch{await rm(dir,{recursive:true,force:true});t.skip('C++ compiler unavailable');return;}
 try{const source=`#include "VlampieSHA256.h"
#include <cstdio>
#include <vector>
int main(){const char* abc="abc";std::vector<unsigned char> million(1000000,'a');std::vector<unsigned char> all(256);for(int i=0;i<256;++i)all[i]=i;auto print=[](auto d){for(auto b:d)std::printf("%02x",b);std::puts("");};print(VlampieSHA256::Digest(nullptr,0));print(VlampieSHA256::Digest((const unsigned char*)abc,3));print(VlampieSHA256::Digest(million.data(),million.size()));print(VlampieSHA256::Digest(all.data(),all.size()));for(int size:{55,56,63,64,65,119,120,127,128,129}){std::vector<unsigned char> bytes(size,'x');print(VlampieSHA256::Digest(bytes.data(),bytes.size()));}}`;
 await writeFile(join(dir,'sha.cpp'),source);await run('c++',['-std=c++17','-Wall','-Wextra','-Werror','-O2','-I',root,join(dir,'sha.cpp'),'-o',join(dir,'sha')]);
 const {stdout}=await run(join(dir,'sha'));const {createHash}=await import('node:crypto');const inputs=[Buffer.alloc(0),Buffer.from('abc'),Buffer.alloc(1000000,97),Buffer.from(Array.from({length:256},(_,i)=>i)),...[55,56,63,64,65,119,120,127,128,129].map(n=>Buffer.alloc(n,120))];assert.deepEqual(stdout.trim().split('\n'),inputs.map(b=>createHash('sha256').update(b).digest('hex')));
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('V22 move preparation and recovery cannot start standalone game/audio authority',async()=>{
 const move=await readFile(join(root,'VlampiePlatformCameraV5.inl'),'utf8'),bridge=await readFile(join(root,'VlampiePlatformV5.inl'),'utf8');
 assert.match(move,/PlatformPreviewMoveId!=MoveId/);assert.match(move,/PlatformMoveId!=MoveId/);assert.match(move,/if\(Recovery\)PlatformMoveRecoveryHold=true/);assert.match(move,/camera\.move\.prepare/);assert.doesNotMatch(move,/bPlaying\s*=|Kind\s*=|PlayAudio\(|StartTracks\(|DrawNumber\(/);assert.match(bridge,/ReadPlatformMove\(\*S,false,Now,false\)/);assert.match(bridge,/resultProtocolVersion/);assert.match(bridge,/GetModuleFilename\(TEXT\("DuindorpLive"\)\)/);
 const games=await readFile(join(root,'VlampiePlatformGamesV5.inl'),'utf8');assert.match(games,/PlatformSHA256\(Geometry\)!=GeometryHash/);assert.match(games,/WinnerIndex==CanonicalIndex/);assert.match(games,/OrderHash==PlatformSHA256\(OrderBytes\)/);
});
test('private video capture is asynchronous, bounded and separate from any network or audio publisher',async()=>{
 const capture=await readFile(join(root,'VlampiePlatformCaptureV5.h'),'utf8');assert.match(capture,/FSlot Slots\[3\]/);assert.match(capture,/IsReady\(\)/);assert.match(capture,/Busy.exchange\(true\)/);assert.match(capture,/Async\(EAsyncExecution::ThreadPool/);assert.match(capture,/0700/);assert.match(capture,/int32 Width=1280,Height=720/);assert.match(capture,/Pixels.SetNumUninitialized\(Width\*this->Height\*4\)/);assert.match(capture,/Desc.Extent.X!=Width\|\|Desc.Extent.Y!=this->Height/);assert.match(capture,/Dropped/);assert.match(capture,/BindAppliedState/);assert.match(capture,/ERHIAccess::Unknown,ERHIAccess::CopySrc/);assert.match(capture,/ERHIAccess::CopySrc,Role==TEXT\("programme"\)\?ERHIAccess::Present:ERHIAccess::SRVMask/);assert.match(capture,/Binding.ExpiresAt<=UnixNow/);assert.match(capture,/BGRA8/);assert.match(capture,/TEXT\("appliedVersion"\)/);assert.doesNotMatch(capture.slice(capture.indexOf("    void OnFrame(")),/FScreenshotRequest|ReadPixels\(|https?:|WebSocket|PlayAudio|Socket|Wait\(/); // stop only waits for own pending file writer, never during capture
});

test('the native receipt identifies the running binary in modular and monolithic builds', async () => {
  const bridge = await readFile(join(root, 'VlampiePlatformV5.inl'), 'utf8');
  assert.match(bridge, /#if IS_MONOLITHIC[\s\S]*?RuntimeBinary = FPlatformProcess::ExecutablePath\(\);[\s\S]*?#else[\s\S]*?RuntimeBinary = FModuleManager::Get\(\)\.GetModuleFilename\(TEXT\("DuindorpLive"\)\);[\s\S]*?#endif/);
  assert.match(bridge, /LoadFileToArray\(RuntimeBytes, \*RuntimeBinary\)/);
  assert.match(bridge, /PlatformNativeBuildHash = PlatformSHA256\(RuntimeBytes\)/);
});
