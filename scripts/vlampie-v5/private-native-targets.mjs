/** Pinned native tool paths, intersected with the central immutable fixture map. */
import data from './private-native-targets.json' with {type:'json'};
import {ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,privateFixtureTarget} from './private-fixture-targets.mjs';
export const PRIVATE_NATIVE_BUILD='a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0';
if(data.version!==1||data.nativeBuildSha256!==PRIVATE_NATIVE_BUILD||!Array.isArray(data.targets)||data.targets.length!==3||JSON.stringify(data.targets.map(t=>t.gameId))!==JSON.stringify([ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME])||new Set(data.targets.map(t=>t.gameId)).size!==data.targets.length)throw Error('The private native fixture companion differs.');
const targets=Object.freeze(Object.fromEntries(data.targets.map(item=>{
 const canonical=privateFixtureTarget(item.gameId);
 const runtime=canonical?.root==='/var/lib/milobingo-v5-private-broadcast'?'/tmp/vlampie-v5-staging-broadcast-20261215':canonical?.root==='/var/lib/milobingo-v5-private-broadcast-r2'?'/tmp/vlampie-v5-staging-broadcast-20261215-r2':canonical?.root==='/var/lib/milobingo-v5-private-broadcast-r3'?'/tmp/vlampie-v5-staging-broadcast-20261215-r3':null;
 if(!canonical||!runtime||Object.keys(item).sort().join(',')!=='gameId,marker,origin,ownerId,root,runtime'||!['gameId','marker','ownerId','origin','root'].every(key=>item[key]===canonical[key])||item.runtime!==runtime)throw Error('The private native fixture target differs.');
 return [item.gameId,Object.freeze({...item,nativeBuildSha256:PRIVATE_NATIVE_BUILD})];
})));
export function privateNativeTarget(gameId){return typeof gameId==='string'&&Object.hasOwn(targets,gameId)?targets[gameId]:null;}
export function privateNativeRuntime(runtime){return Object.values(targets).find(t=>t.runtime===runtime)||null;}
