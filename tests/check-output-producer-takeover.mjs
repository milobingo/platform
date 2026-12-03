import assert from 'node:assert/strict';
import {OutputBridge} from '../public/output-bridge.js';

function fixture({generation=4}={}){
 const calls=[],game={id:'11111111-1111-4111-8111-111111111111',brandId:'milo'},bridge=Object.assign(Object.create(OutputBridge.prototype),{getId:()=> '22222222-2222-4222-8222-222222222222',id:'33333333-3333-4333-8333-333333333333',getGame:()=>game,getSnapshot:()=>({gameId:game.id,paused:true}),getShow:()=>({paused:true,drawBlocked:true}),generation:null,seq:0,events:[],command:null,mixer:{voice:100,music:25,effects:50},routing:true,offset:0,enabled:true});
 let state={generation,producer:{id:'another-tab',instanceId:'another-instance',generation,gameId:game.id,until:Date.now()+15000},seq:12,voice:{id:'old-voice',phase:'play'},events:[{id:'old-effect'}]};
 bridge.api=async body=>{calls.push(body||{action:'read'});if(body?.action==='producer-claim')state={generation:generation+1,producer:{id:bridge.clientId,instanceId:bridge.id,generation:generation+1,gameId:game.id,until:Date.now()+15000},seq:0};if(body?.action==='publish')state={...state,...body};bridge.latest=state;return state;};
 return {bridge,calls,game};
}
{
 const {bridge,calls}=fixture();await bridge.connect();const claim=calls.find(item=>item.action==='producer-claim');assert.equal(Object.hasOwn(claim,'takeover'),false,'ordinary connect must not force another producer out');
}
{
 const {bridge,calls}=fixture();await bridge.connect({takeover:true,expectedProducerGeneration:4});const claim=calls.find(item=>item.action==='producer-claim'),packet=calls.find(item=>item.action==='publish');assert.equal(claim.takeover,true);assert.equal(claim.expectedGeneration,4);assert.equal(packet.generation,5);assert.equal(packet.snapshot.paused,true);assert.equal(packet.show.drawBlocked,true);assert.equal(packet.voice,null,'old producer voice is not replayed');assert.deepEqual(packet.events,[],'old effects are not replayed');
}
{
 const {bridge,calls}=fixture({generation:5});await assert.rejects(bridge.connect({takeover:true,expectedProducerGeneration:4}),/producer is intussen gewijzigd/);assert.equal(calls.filter(item=>item.action==='producer-claim').length,0);assert.equal(calls.filter(item=>item.action==='publish').length,0);
}
{
 const {bridge,calls,game}=fixture(),api=bridge.api;bridge.api=async body=>{const data=await api(body);if(!body)game.id='44444444-4444-4444-8444-444444444444';return data;};await assert.rejects(bridge.connect({takeover:true,expectedProducerGeneration:4}),/gekozen uitzending is gewijzigd/);assert.equal(calls.filter(item=>item.action==='producer-claim').length,0);
}
console.log('Output producer: explicit generation-bound takeover, ordinary claim isolation and no voice/effect replay passed.');
