// Read-only evidence validation. No network, clock-setting or system writes.
export const NTP_PRIMARY_SOURCE='https://www.rfc-editor.org/rfc/rfc5905.html';
const fail=()=>{throw Error('clock_ntp_evidence_refused');},requireValue=v=>{if(!v)fail();};
const finite=v=>typeof v==='number'&&Number.isFinite(v),close=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<.02;
const stamp=(b,o)=>(b.readUInt32BE(o)-2208988800+b.readUInt32BE(o+4)/4294967296)*1000;
export function validateNtpClockProbe(probe,{now=Date.now()}={}){
 requireValue(probe?.version===1&&probe.method==='read-only-ntpv4-client'&&probe.source===NTP_PRIMARY_SOURCE&&probe.authenticated===false&&probe.systemClockChanged===false&&probe.networkConfigurationChanged===false&&probe.passed===true&&Number.isSafeInteger(probe.measuredAt)&&probe.measuredAt<=now+1000&&now-probe.measuredAt<=300000&&Array.isArray(probe.measurements)&&probe.measurements.length===3);
 for(const [index,m]of probe.measurements.entries()){
  requireValue(m?.attempt===index&&m.valid===true&&m.server==='time.cloudflare.com'&&m.serverIp==='162.159.200.123'&&/^[a-f0-9]{96}$/.test(m.requestHex||'')&&/^[a-f0-9]{96}$/.test(m.replyHex||''));
  const q=Buffer.from(m.requestHex,'hex'),r=Buffer.from(m.replyHex,'hex'),li=r[0]>>6,v=(r[0]>>3)&7,mode=r[0]&7,precision=r.readInt8(3),t1=m.sentAtMs,t4=m.receivedAtMs,t2=stamp(r,32),t3=stamp(r,40),ref=stamp(r,16),rd=r.readInt32BE(4)/65.536,disp=r.readUInt32BE(8)/65.536;
  requireValue(q[0]===0x23&&v===4&&mode===4&&li!==3&&r[1]>=1&&r[1]<=15&&precision>=-40&&precision<=0&&r.subarray(24,32).equals(q.subarray(40,48))&&finite(t1)&&finite(t4)&&close(stamp(q,40),t1)&&t1<=t4&&t4<=probe.measuredAt+1000&&probe.measuredAt-t4<=5000&&t2>0&&t2<=t3&&ref>0&&ref<=t3&&t3-ref<=86400000&&Math.max(Math.abs(t3-t1),Math.abs(t3-t4))<=10000&&rd>=-1000&&rd<=4000&&disp>=0&&disp<=4000&&finite(m.monotonicElapsedMs)&&Math.abs((t4-t1)-m.monotonicElapsedMs)<=5);
  const delay=(t4-t1)-(t3-t2),offset=((t2-t1)+(t3-t4))/2,error=delay/2+Math.max(0,rd)/2+disp+2000*2**precision+1+.000015*m.monotonicElapsedMs;
  requireValue(delay>=0&&delay<=2000&&m.version===v&&m.mode===mode&&m.leap===li&&m.stratum===r[1]&&m.precisionExponent===precision&&m.referenceIdHex===r.subarray(12,16).toString('hex')&&m.originateMatches===true&&close(m.referenceAtMs,ref)&&close(m.serverReceiveAtMs,t2)&&close(m.serverTransmitAtMs,t3)&&close(m.rootDelayMs,rd)&&close(m.rootDispersionMs,disp)&&close(m.roundTripMs,delay)&&close(m.serverMinusLocalMs,offset)&&close(m.errorBoundMs,error)&&close(m.lowerMs,offset-error)&&close(m.upperMs,offset+error));
 }
 requireValue(new Set(probe.measurements.map(v=>v.requestHex)).size===3&&probe.measurements.every((v,index)=>index===0||v.sentAtMs>=probe.measurements[index-1].receivedAtMs));
 const lower=Math.min(...probe.measurements.map(v=>v.lowerMs)),upper=Math.max(...probe.measurements.map(v=>v.upperMs));requireValue(close(probe.serverMinusLocalLowerMs,lower)&&close(probe.serverMinusLocalUpperMs,upper));return {lower,upper,measuredAt:probe.measuredAt};
}
export function commonNtpClockBounds(dev,source,{now=Date.now()}={}){
 const d=validateNtpClockProbe(dev,{now}),s=validateNtpClockProbe(source,{now});
 // Source local minus receiver local = (UTC - receiver) - (UTC - source).
 // Preserve the union, with 15 ppm per clock through the maximum 5 minute
 // config freshness plus a 90 second bounded decoder, rather than averaging.
 const driftBudgetMs=2*.000015*(Math.max(0,now-Math.min(d.measuredAt,s.measuredAt))+390000);
 return {clock:{method:'bounded-ntp-common-source',measuredAt:now,sourceOffsetLowerMs:d.lower-s.upper-driftBudgetMs,sourceOffsetUpperMs:d.upper-s.lower+driftBudgetMs},source:NTP_PRIMARY_SOURCE,sourceServer:'time.cloudflare.com',sourceServerIp:'162.159.200.123',authenticated:false,protocolRepliesValidated:6,driftBudgetMs,systemClockChanged:false,networkConfigurationChanged:false};
}
