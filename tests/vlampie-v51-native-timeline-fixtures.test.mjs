import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {V51_REHEARSAL_TARGETS} from '../server/vlampie-v51-fixture.js';

const native=new URL('../unreal/DuindorpV22/Source/DuindorpLive/',import.meta.url);
const timeline=await readFile(new URL('VlampiePlatformTimelineV51.inl',native),'utf8');

// Interpret the actual small C++ predicate, rather than recreating its allowlist
// in JavaScript. Only its FDict/FString reads, equality and boolean grammar are
// supported; an unexpected C++ construct fails this source-contract test.
function nativePredicate(source){
 const body=source.match(/bool PlatformV51Packet\(const FDict& P\) const\s*\{([\s\S]*?)\n\s*\}/)?.[1];
 const expression=body?.match(/^\s*if\(!P\)return false;FString Show,Origin;\s*return ([\s\S]*);\s*$/)?.[1];
 assert(expression,'the real null check and FString declarations must remain explicit');
 const token=/\s*(?:P->TryGetStringField\(TEXT\(("(?:[^"\\]|\\.)*")\),(Show|Origin)\)|TEXT\(("(?:[^"\\]|\\.)*")\)|(Show|Origin)|(&&|\|\||==)|([()]))/y;
 const tokens=[];let offset=0;
 while(offset<expression.trimEnd().length){
  token.lastIndex=offset;const match=token.exec(expression);
  assert(match,'unsupported native predicate syntax at '+offset);offset=token.lastIndex;
  if(match[1])tokens.push({kind:'field',key:JSON.parse(match[1]),variable:match[2]});
  else if(match[3])tokens.push({kind:'string',value:JSON.parse(match[3])});
  else if(match[4])tokens.push({kind:'variable',name:match[4]});
  else tokens.push({kind:match[5]||match[6]});
 }
 let cursor=0;
 const accept=kind=>tokens[cursor]?.kind===kind&&tokens[cursor++];
 function primary(){
  if(accept('(')){const value=or();assert(accept(')'));return value;}
  const value=tokens[cursor++];assert(value&&['field','string','variable'].includes(value.kind));return value;
 }
 function equal(){let node=primary();while(accept('=='))node={kind:'==',left:node,right:primary()};return node;}
 function and(){let node=equal();while(accept('&&'))node={kind:'&&',left:node,right:equal()};return node;}
 function or(){let node=and();while(accept('||'))node={kind:'||',left:node,right:and()};return node;}
 const tree=or();assert.equal(cursor,tokens.length);
 return packet=>{
  if(!packet)return false;const variables={};
  function evaluate(node){
   if(node.kind==='field'){if(typeof packet[node.key]!=='string')return false;variables[node.variable]=packet[node.key];return true;}
   if(node.kind==='string')return node.value;
   if(node.kind==='variable')return variables[node.name];
   if(node.kind==='&&')return evaluate(node.left)&&evaluate(node.right);
   if(node.kind==='||')return evaluate(node.left)||evaluate(node.right);
   return evaluate(node.left)===evaluate(node.right);
  }
  return evaluate(tree);
 };
}
const accepts=nativePredicate(timeline),origin='https://milo-staging.dgwebservices.nl';

test('actual native packet expression admits every registered V51 fixture and no additional fixture ID',()=>{
 const ids=Object.keys(V51_REHEARSAL_TARGETS),nativeIds=[...timeline.matchAll(/Show==TEXT\("([a-f0-9-]{36})"\)/g)].map(match=>match[1]);
 assert.deepEqual([...nativeIds].sort(),[...ids].sort());
 assert.equal(new Set(nativeIds).size,nativeIds.length);
 for(const gameId of ids)assert.equal(accepts({gameId,environment:origin}),true,gameId);
 assert.equal(accepts({gameId:'00000000-0000-4000-8000-000000000000',environment:origin}),false);
});

test('the real native expression rejects missing, mistyped and noncanonical origin/fixture fields',()=>{
 const gameId=Object.keys(V51_REHEARSAL_TARGETS).at(-1);
 for(const packet of [null,{},[],{gameId},{environment:origin},{gameId:1,environment:origin},{gameId,environment:1},{gameId:gameId.toUpperCase(),environment:origin},...['https://milo.dgwebservices.nl',origin+'/',origin+'.evil.invalid','http://milo-staging.dgwebservices.nl',''].map(environment=>({gameId,environment}))]){
  assert.equal(accepts(packet),false,JSON.stringify(packet));
 }
});

test('timeline validation, playback and pre-ACK authorization use the same packet predicate while call-magic validation remains required',async()=>{
 const games=await readFile(new URL('VlampiePlatformGamesV5.inl',native),'utf8'),platform=await readFile(new URL('VlampiePlatformV5.inl',native),'utf8'),calls=await readFile(new URL('VlampiePlatformCallV51.inl',native),'utf8');
 assert.match(timeline,/return PlatformV51Packet\(P\)&&S->TryGetObjectField\(TEXT\("resultTimeline"\)/);
 assert.match(timeline,/if\(!PlatformV51Packet\(PlatformPacket\)\|\|!PlatformSnapshot/);
 assert.match(games,/PlatformV51Packet\(PlatformPacket\)&&\(\*Result\)->TryGetBoolField\(TEXT\("presentationAuthorized"\)/);
 assert.match(games,/if\(PlatformV51Packet\(PlatformPacket\)&&!ClockBound\)return;/);
 assert.match(platform,/!ValidatePlatformCallMagicV51\(\*S,Now\)\|\|!ValidatePlatformResultTimelineV51\(\*S,P,Now\)/);
 assert.match(calls,/DurationMs!=\(Choice==TEXT\("stars"\)\?9000:6000\)/);
 assert.match(calls,/!Bound\|\|/);
});

test('the source interpreter refuses a changed or unsupported native predicate instead of silently modeling the old one',()=>{
 assert.throws(()=>nativePredicate(timeline.replace('Origin==TEXT(','Origin!=TEXT(')),/unsupported native predicate syntax/);
 assert.throws(()=>nativePredicate(timeline.replace('if(!P)return false;','')),/real null check/);
});
