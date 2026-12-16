/** Separate R3 fault route; original SHA256 345e6f7c6b723671184eee2eac52d931d19acefad7acd2c124f600d6c0ec4af9. */
import {v51FullRehearsalTarget} from './rehearsal-targets.mjs';
/** Chromium's packetLoss is WebRTC loss, unlike HTTP offline. A successful CDP
 * command is still only setup: actual RTP/ICE measurements must prove loss.
 * https://chromedevtools.github.io/devtools-protocol/tot/Network/#method-emulateNetworkConditions */
import {v51PresenterRehearsalBinding} from './rehearsal-r3-presenter.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function v51CallMediaLossVerdict({before,during,gameId,generation,callId,lossAt}){
 const valid=s=>s?.version===1&&s.gameId===gameId&&s.generation===generation&&s.callId===callId&&Number.isSafeInteger(s.at)&&s.readOnly===true&&Array.isArray(s.peers)&&Array.isArray(s.events),initial=before.filter(valid),lost=during.filter(s=>valid(s)&&s.at>=lossAt),a=initial[0],b=initial.at(-1),flows=[];
 if(a&&b&&b.at-a.at>=750)for(const peer of a.peers)for(const row of peer.rtp||[]){const next=b.peers.find(p=>p.id===peer.id)?.rtp.find(r=>r.id===row.id&&r.type===row.type);if(!next)continue;const key=row.type==='inbound-rtp'?'packetsReceived':'packetsSent';if(Number.isFinite(row[key])&&next[key]>row[key])flows.push({peerId:peer.id,rtpId:row.id,type:row.type,delta:next[key]-row[key]});}
 const ids=new Set(a?.peers.map(p=>p.id)||[]),events=lost.flatMap(s=>s.events).filter(e=>ids.has(e.peerId)&&e.at>=lossAt&&(['disconnected','failed'].includes(e.iceConnectionState)||['disconnected','failed'].includes(e.connectionState))),stalls=[];
 for(const flow of flows.filter(f=>f.type==='inbound-rtp')){const readings=lost.map(s=>({at:s.at,row:s.peers.find(p=>p.id===flow.peerId)?.rtp.find(r=>r.id===flow.rtpId)})).filter(s=>Number.isFinite(s.row?.packetsReceived));for(let i=0;i<readings.length;i++){const tail=readings.slice(i);if(tail.at(-1).at-tail[0].at>=2000&&tail.every(s=>s.row.packetsReceived===tail[0].row.packetsReceived)){stalls.push({peerId:flow.peerId,rtpId:flow.rtpId,from:tail[0].at,to:tail.at(-1).at,packetsReceived:tail[0].row.packetsReceived});break;}}}
 return {version:1,passed:flows.length>0&&(events.length>0||stalls.length>0),baselineRtpFlows:flows,iceInterruptions:events,receivedRtpStalls:stalls,httpFailureAcceptedAsMediaLoss:false,closedPeerAloneAccepted:false,localSentCounterAcceptedAsDelivery:false};
}
export function createV51FamilyPacketLoss({config,page,now=Date.now,sleep=wait,signal}){
 const binding=v51PresenterRehearsalBinding(config,now());check(v51FullRehearsalTarget(binding.gameId)&&page&&typeof page.context==='function','v51_packet_loss_scope');let cdp,applied=false;
 const live=()=>check(!signal?.aborted&&now()<binding.expiresAt,'v51_packet_loss_expired');
 async function sample(callId){live();const value=await page.evaluate(callId=>window.vlampieV51RehearsalCall.networkStats({callId}),callId);check(value?.gameId===binding.gameId&&value.generation===binding.generation&&value.callId===callId&&value.at>now()-1500&&value.at<=now()+500,'v51_packet_loss_sample');return value;}
 async function baseline(callId){const a=await sample(callId);await sleep(1000);return [a,await sample(callId)];}
 async function apply({byRule=false}={}){live();check(!cdp,'v51_packet_loss_already_applied');cdp=await page.context().newCDPSession(page);await cdp.send('Network.enable');if(byRule)await cdp.send('Network.emulateNetworkConditionsByRule',{matchedNetworkConditions:[{urlPattern:'',latency:0,downloadThroughput:-1,uploadThroughput:-1,packetLoss:100,packetQueueLength:0,packetReordering:false}],blockP2P:true});else await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,packetLoss:100,packetQueueLength:0,packetReordering:false});applied=true;return {version:1,at:now(),method:byRule?'actual-cdp-webrtc-packet-loss-by-rule':'actual-cdp-webrtc-packet-loss',packetLoss:100,blockP2P:byRule,httpOffline:false,setupOnly:true,mediaLossProven:false};}
 async function restore({force=false}={}){if(!cdp&&force){cdp=await page.context().newCDPSession(page);await cdp.send('Network.enable');}if(!cdp)return {restored:true,notApplied:true};try{await cdp.send('Network.emulateNetworkConditionsByRule',{matchedNetworkConditions:[],blockP2P:false}).catch(error=>{if(applied)throw error;});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,packetLoss:0,packetQueueLength:0,packetReordering:false});applied=false;return {restored:true,packetLoss:0,blockP2P:false,httpOffline:false,at:now()};}finally{await cdp.detach();cdp=null;}}
 return {sample,baseline,apply,restore,get applied(){return applied;}};
}
