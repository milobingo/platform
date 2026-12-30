import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {nativeCapabilities} from '../scripts/vlampie-v5/adapter.mjs';
import {V22_RESULT_GAMES} from '../scripts/vlampie-v5/result-artifacts.mjs';
import {validateStudioCapabilities} from '../server/studio-3d-model.js';

const hash='a'.repeat(64);
const original=V22_RESULT_GAMES.map(game=>game.id);
const additions=['a1','z'.repeat(24),...Array.from({length:30},(_,i)=>'test-'+i)];
const codes=[...original,...additions];
const receipt={resultProtocolVersion:1,nativeBuildSha256:hash,supportedResultGames:codes};
const label=id=>({id,label:id});
const approved=id=>({...label(id),nativeBuildSha256:hash});

test('the bundled native catalog matches the original V22 geometry limits before any extension',async()=>{
 const games=await readFile(new URL('../unreal/DuindorpV22/Source/DuindorpLive/VlampiePlatformGamesV5.inl',import.meta.url),'utf8');
 const entries=[...games.matchAll(/\{TEXT\("([a-z0-9-]+)"\),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+)\}/g)];
 assert.deepEqual(entries.map(([,id,...limits])=>[id,...limits.map(Number)]),
  V22_RESULT_GAMES.map(({id,min,max,minSeconds,maxSeconds})=>[id,min,max,minSeconds,maxSeconds]));
});

test('a larger native catalog preserves the original games and never grants new ones on its own',()=>{
 const existing={minigames:original.map(approved),rehearsalMinigames:original.map(label)};
 const before=nativeCapabilities({...receipt,supportedResultGames:original},existing);
 assert.deepEqual(nativeCapabilities(receipt,existing),before);
 assert.deepEqual(before.minigames,original.map(label));
 assert.deepEqual(before.rehearsalMinigames,original.map(label));
 assert.deepEqual(nativeCapabilities(receipt).minigames,[]);
 assert.equal(nativeCapabilities(receipt).rehearsalMinigames,undefined);
});

test('39 codes fit the server interface while release and rehearsal use separate intersections',()=>{
 const offered=nativeCapabilities(receipt,{
  minigames:[approved('plingo'),approved('absent'),{...approved('race'),nativeBuildSha256:'b'.repeat(64)}],
  rehearsalMinigames:[...codes,'absent'].map(label),
 });
 assert.equal(codes.length,39);
 assert.deepEqual(offered.minigames,[label('plingo')]);
 assert.deepEqual(offered.rehearsalMinigames,codes.map(label));
 const server=validateStudioCapabilities(offered,'https://example.test');
 assert.deepEqual(server.minigames,offered.minigames);
 assert.deepEqual(server.rehearsalMinigames,offered.rehearsalMinigames);
});

test('reject the entire game list for invalid codes, duplicates, overflow or invalid build evidence',()=>{
 const existing={minigames:[approved('plingo')],rehearsalMinigames:[label('plingo')]};
 const invalid=['plingo','a','A1','1a','-x','a_b','a.b','a b','abc\n','éa','x'.repeat(25),null,1,['valid']];
 for(const change of [
  ...invalid.map(id=>({supportedResultGames:['plingo',id]})),
  {supportedResultGames:[...codes,'overflow']},{supportedResultGames:'plingo'},
  {supportedResultGames:['plingo'].concat(Array(1))},{supportedResultGames:null},
  {simulated:true},{resultProtocolVersion:0},{nativeBuildSha256:'bad'},{nativeBuildSha256:[hash]},
 ]){
  const result=nativeCapabilities({...receipt,...change},existing);
  assert.deepEqual(result.minigames,[],JSON.stringify(change));
  assert.deepEqual(result.rehearsalMinigames,[],JSON.stringify(change));
 }
});
