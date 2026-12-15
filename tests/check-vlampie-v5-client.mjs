import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptVlampieV5Profile,vlampieV5Request,vlampieV5Control,vlampieV5Ball,vlampieV5Board,vlampieV5Key} from '../frontend/vlampie-v5-client.js';
import {StudioEngine} from '../frontend/engine.js';

const gameId='11111111-1111-4111-8111-111111111111',owner='regie-tab',instance='producer-instance';
const profile=()=>({version:1,available:true,profile:'duindorp-v22',brandId:'vlampie',scope:'private-rehearsal',gameId,control:{id:owner,until:Date.now()+60000},studio:{producer:{id:owner,instanceId:instance,until:Date.now()+60000}}});
const engine=()=>({game:{id:gameId},clientId:owner,bridge:{id:instance}});

test('V5 gate reads only an explicitly admitted matching private Vlampie show',async()=>{
 let request;const data=await vlampieV5Request(gameId,{regieId:owner,fetcher:async(url,options)=>{request={url,options};return Response.json(profile());}});
 assert.equal(data.gameId,gameId);assert.match(request.url,/regieId=regie-tab/);assert.equal(request.options.credentials,'same-origin');assert.equal(request.options.cache,'no-store');assert.equal(request.options.body,undefined);
 for(const change of [{available:false},{profile:'milo-grand-v2'},{brandId:'milo'},{gameId:'another-show'},{scope:'production'}])await assert.rejects(vlampieV5Request(gameId,{fetcher:async()=>Response.json({...profile(),...change})}),/niet vrijgegeven/);
 await assert.rejects(vlampieV5Request(gameId,{fetcher:async()=>Response.json({error:{message:'Default off'}},{status:404})}),error=>error.status===404);
});
test('both the game lease and producer instance must belong to this exact window',()=>{
 assert(vlampieV5Control(profile(),engine()));
 for(const edit of [p=>p.control.id='another-tab',p=>p.control.until=0,p=>p.studio.producer.id='another-tab',p=>p.studio.producer.instanceId='old-instance',p=>p.studio.producer.until=0,p=>p.gameId='wrong-show',p=>p.brandId='milo']){const p=profile();edit(p);assert.equal(vlampieV5Control(p,engine()),false);}
});
test('a late poll cannot rewind the accepted game revision or producer generation',()=>{
 const previous={...profile(),gameRevision:15};previous.studio.producer.generation=3;
 assert(acceptVlampieV5Profile(previous,{...profile(),gameRevision:16,studio:{producer:{generation:4}}}));
 assert.equal(acceptVlampieV5Profile(previous,{...profile(),gameRevision:14,studio:{producer:{generation:4}}}),false);
 assert.equal(acceptVlampieV5Profile(previous,{...profile(),gameRevision:16,studio:{producer:{generation:2}}}),false);
 assert.equal(acceptVlampieV5Profile(previous,{...profile(),gameId:'other-show',gameRevision:16}),false);
});
test('committed board projection never exposes a reservation, token or invalid ball',()=>{
 const state={drawn:[1,15,16,31,31,0,76,'42'],lastCommit:{number:31,token:'private-commit'},pending:{number:75,token:'hidden-reservation'}},board=vlampieV5Board(state);
 assert.deepEqual(board,{drawn:[1,15,16,31],lastNumber:31,reserving:true});assert.doesNotMatch(JSON.stringify(board),/75|token|private|hidden/);
 assert.equal(vlampieV5Board({...state,lastCommit:{number:75}}).lastNumber,null);
 assert.deepEqual([1,15,16,31,75,0].map(vlampieV5Ball),['B1','B15','I16','N31','O75','–']);
});
test('keyboard respects text, links, modals, read-only tabs and deliberate emergency action',()=>{
 const event={key:' ',code:'Space',target:{tagName:'DIV'}},control={canControl:true};assert.equal(vlampieV5Key(event,control),'draw');
 for(const state of [{canControl:false},{canControl:true,busy:true},{canControl:true,modal:'bingo'}])assert.equal(vlampieV5Key(event,state),null);
 for(const tagName of ['INPUT','TEXTAREA','SELECT','BUTTON','A'])assert.equal(vlampieV5Key({...event,target:{tagName}},control),null);
 assert.equal(vlampieV5Key({...event,key:'N',code:'KeyN',shiftKey:true},control),'emergency');assert.equal(vlampieV5Key({...event,key:'n',code:'KeyN'},control),null);assert.equal(vlampieV5Key({...event,key:'3',code:'Digit3'},control),'camera:3');assert.equal(vlampieV5Key({...event,key:'Enter',code:'Enter'},control),'take');
});
test('an uncertain V5 reserve preserves one request identity after transport retries are exhausted',async()=>{
 const previous=globalThis.fetch,requests=[];const e=Object.create(StudioEngine.prototype);Object.assign(e,{game:{id:gameId,state:{epoch:'round-epoch',drawn:[]}},clientId:owner,production:'vlampie',vlampieV5Active:true});
 globalThis.fetch=async(_url,options)=>{requests.push(JSON.parse(options.body));throw Error('offline');};
 try{await assert.rejects(e.post('reserve'));const original=requests[0].requestId;assert.equal(requests.length,3);assert(requests.every(body=>body.requestId===original));globalThis.fetch=async(_url,options)=>{requests.push(JSON.parse(options.body));return Response.json({pending:{number:31,token:'private-reservation'}});};await e.post('reserve');assert.equal(requests.at(-1).requestId,original);assert.equal(e.vlampieV5Intents.size,0);}finally{globalThis.fetch=previous;}
});
test('V5 local voice cannot open paid AI, and browser speech stays disallowed for ordinary real shows',()=>{
 const prior={speechSynthesis:globalThis.speechSynthesis,SpeechSynthesisUtterance:globalThis.SpeechSynthesisUtterance};const speech=[],failures=[];
 globalThis.speechSynthesis={cancel(){},getVoices:()=>[{lang:'nl-NL'}],speak:u=>{speech.push(u.text);u.onstart?.();u.onend?.();}};globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 const make=()=>{const e=Object.create(StudioEngine.prototype);Object.assign(e,{game:{status:'running'},production:'vlampie',vlampieV5Active:true,demo:false,outputRouting:false,speechToken:0,characters:[{id:'vlampie',speed:1}],liveCalls:null,director:{},audio:{duck(){}},voice:{stop(){},speak(){assert.fail('V5 must not request AI speech');}},stopSpeech(){this.speechToken++;},emit(){},speechEnded(){},speechFailed:m=>failures.push(m)});return e;};
 try{make().speak('Nummer 31. 31!','vlampie','ai',true);assert.deepEqual(speech,['Nummer 31. 31!']);const ordinary=make();ordinary.vlampieV5Active=false;ordinary.speak('Geen proef','vlampie','browser');assert.equal(speech.length,1);assert.match(failures.at(-1),/alleen voor repetities/);const routed=make();routed.outputRouting=true;routed.speak('Niet dubbel','vlampie','browser');assert.equal(speech.length,1);assert.match(failures.at(-1),/bestaande uitzendmix/);}finally{Object.assign(globalThis,prior);}
});
test('bound V5 result release keeps the existing approval/runner transition and announces only once',async()=>{
 const result={id:'canonical-result',type:'bingo',acknowledged:false,winner:{name:'Fictieve winnaar'}},writes=[],speech=[],e=Object.create(StudioEngine.prototype);
 Object.assign(e,{game:{id:gameId,status:'running',state:{resultId:result.id},results:[result]},production:'vlampie',vlampieV5Active:true,demo:false,director:{approvals:0,cancel(){},setScene(scene){this.scene=scene;}},showCallCues:{announce:()=>false},audio:{cue(){}},syncGame(){},emit(){},speak:text=>speech.push(text),post:async(action,body)=>{writes.push({action,body});result.acknowledged=true;e.game.state.resultId=null;return {applied:true};}});
 await e.resultNext({v5PresentationId:'prepared-result',revealConfirmed:true,fallbackConfirmed:true});await e.resultNext({v5PresentationId:'prepared-result',revealConfirmed:true,fallbackConfirmed:true});
 assert.deepEqual(writes,[{action:'finish-result',body:{resultId:result.id,v5PresentationId:'prepared-result',revealConfirmed:true,fallbackConfirmed:true}}]);assert.equal(e.director.approvals,1);assert.equal(e.director.scene,'winner');assert.equal(e.director.lastWinner,result.winner.name);assert.equal(speech.length,1);
});
