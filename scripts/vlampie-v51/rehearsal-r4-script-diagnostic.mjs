/** No diagnostic provider request is authorized by preparing R4 source.
 * The pure bounded event tee is reusable; host execution remains unavailable
 * until a concrete new diagnostic, producer and tool pin are reviewed. */
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
import {normalizedScript} from '../../server/gpt-live.js';
const TEXT='Nummer 58. 58!';
export function createV51ScriptDiagnosticTee(fetcher,{now=Date.now}={}){
 const report={version:1,events:{},transcript:'',transcriptTruncated:false,pcm:{bytes:0,samples:0,positiveSamples:0,peak:0,sumSquares:0},providerConnections:0,rawPcmSaved:false,credentialsPrinted:false};
 const observe=event=>{let e;try{e=JSON.parse(event.data);}catch{return;}if(!['session.started','session.output_transcript.delta','session.output_audio.delta','session.closed','error'].includes(e.type))return;report.events[e.type]=(report.events[e.type]||0)+1;report.lastEventAt=now();if(e.type==='session.output_transcript.delta'){const delta=typeof e.delta==='string'?e.delta:'';if(report.transcript.length+delta.length>4096)report.transcriptTruncated=true;report.transcript=(report.transcript+delta).slice(0,4096);}if(e.type==='session.output_audio.delta'&&typeof e.delta==='string'){const bytes=Buffer.from(e.delta,'base64');if(bytes.length%2||report.pcm.bytes+bytes.length>6*1024*1024)return;report.pcm.bytes+=bytes.length;for(let i=0;i<bytes.length;i+=2){const n=bytes.readInt16LE(i)/32768;report.pcm.samples++;report.pcm.sumSquares+=n*n;report.pcm.peak=Math.max(report.pcm.peak,Math.abs(n));if(Math.abs(n)>200/32768)report.pcm.positiveSamples++;}}};
 const wrapped=async(url,options)=>{check(url==='https://api.openai.com/v1/live/sessions'&&options?.headers?.Upgrade==='websocket'&&++report.providerConnections===1,'v51_script_diagnostic_single_connection');const response=await fetcher(url,options);response.webSocket?.addEventListener('message',observe);return response;};
 return {fetcher:wrapped,report:()=>{const {sumSquares,...pcm}=report.pcm;return {...report,pcm:{...pcm,rms:pcm.samples?Math.sqrt(sumSquares/pcm.samples):0,seconds:pcm.samples/24000},expectedNormalized:normalizedScript(TEXT),actualNormalized:normalizedScript(report.transcript),normalizedExact:normalizedScript(TEXT)===normalizedScript(report.transcript)};}};
}

export function assertV51Number58Scope(){check(false,'v51_r4_script_diagnostic_not_issued');}
export async function runV51Number58Diagnostic(){check(false,'v51_r4_script_diagnostic_not_issued');}
