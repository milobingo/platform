// Operator opt-in. The official LiveCallRuntime is the sole LiveKit owner.
// The extra local peer can only send already approved programme audio. Never
// open a microphone or a second call here, and never inspect browser storage.
import {gewoneOproep,gewoneToestemming,gewoneBron} from './windows-gewone-oproep.mjs'
const target='http://127.0.0.1:31731/bel31/zend'
const staging='https://milo-staging.dgwebservices.nl'
const allowed=[staging,'https://milo.dgwebservices.nl']
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s)
const paired=new WeakSet()
const delay=t=>new Promise(r=>setTimeout(r,t))
const fail=()=>{throw Error('Controleer de actieve uitvoer, de belkaart en de tijdelijke Windows-code.')}
function check(runtime,gameId,id){
  const c=runtime?.call,api=runtime?.connection,output=runtime?.output,now=Date.now()
  if(!allowed.includes(location.origin)||runtime?.disposed||!runtime?.engine?.isOutput||runtime.engine.demo||
    runtime.showCancelled||runtime.gameId!==gameId||!uuid(gameId)||!uuid(id)||
    !output||output.disposed||output.engine!==runtime.engine||!output.outputReady()||
    api?.role!=='output'||api.disposed||api.call!==c||api.gameId!==gameId||
    !Number.isSafeInteger(api.callReceivedAt)||!Number.isSafeInteger(api.callServerTime)||
    api.callReceivedAt>now||now-api.callReceivedAt>3000||Math.abs(api.callServerTime-api.callReceivedAt)>5000||
    !c||c.id!==id||c.gameId!==gameId||c.brandId!=='vlampie'||c.characterId!=='vlampie'||c.secondPresenterId||
    c.transport!=='livekit'||c.simulated!==false||c.drawHeld!==true||c.holdConfirmed!==true||
    !['preparing','ringing','backstage','staged','live'].includes(c.phase)||
    !((location.origin===staging&&['vlampie-v5-prepared-v1','vlampie-v51-presenter-v1'].includes(c.callProfile))||
    gewoneToestemming(api,c,now)))fail()
  return c
}
export async function koppelUitzending({runtime,code,naamToegestaan=false,onState=()=>{},signal}){
  const gameId=runtime?.gameId,callId=runtime?.call?.id
  const c=check(runtime,gameId,callId)
  if(signal?.aborted||paired.has(runtime)||typeof runtime.bindWindowsPresenter!=='function'||typeof code!=='string'||
    !/^[a-zA-Z0-9_-]{24}$/.test(code)||typeof onState!=='function')fail()
  const ctx=runtime.engine.bridge.context
  if(ctx?.state!=='running')fail()
  const peer=new RTCPeerConnection({iceServers:[]})
  const data=peer.createDataChannel('vlampie31',{ordered:true})
  // This fresh, silent bus warms the local decoder BEFORE live consent. It
  // has no incoming edges until bindWindowsPresenter's first verified frame.
  const stream=ctx.createMediaStreamDestination(),gate=ctx.createGain()
  gate.gain.value=0;gate.connect(stream)
  const track=stream.stream.getAudioTracks()[0]
  peer.addTrack(track,stream.stream)
  const optIn=naamToegestaan===true&&(!gewoneOproep(c)||gewoneToestemming(runtime.connection,c,Date.now(),{naam:true}))
  const approvedName=optIn?c.context?.callName:null
  const closure=crypto.randomUUID()
  let token,closed=false,offered=false,unbind,timer,lastPong=0,pingAt=0,nodes,allowName=false,phase=''
  const emit=next=>{if(phase!==next){phase=next;try{onState(next)}catch{}}}
  paired.add(runtime)
  const post=async(op,extra={})=>{
    const cleanup=op==='stop'||op==='cancel'
    if(closed&&!cleanup)fail()
    const r=await fetch(target,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
      referrerPolicy:'no-referrer',keepalive:cleanup,headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(op==='offer'?30000:1800),body:JSON.stringify({op,key:token,...extra})})
    if(!r.ok)fail()
    const result=await r.json()
    if(closed&&!cleanup){
      // The operator may have closed the popup while the key was still in
      // flight. Acknowledge and retire only that specific late response.
      if(op==='offer'&&result.key)void post('stop',{key:result.key}).catch(()=>{})
      fail()
    }
    return result
  }
  function close(){
    if(closed)return
    closed=true;clearInterval(timer)
    window.removeEventListener('pagehide',close)
    signal?.removeEventListener('abort',close)
    gate.gain.cancelScheduledValues(0);gate.gain.value=0
    for(const n of nodes||[])try{n.disconnect(gate)}catch{}
    gate.disconnect()
    try{if(data.readyState==='open')data.send('stop')}catch{}
    if(token)void post('stop').catch(()=>{})
    else if(offered)void post('cancel',{closure}).catch(()=>{})
    unbind?.()
    track.stop();data.close();peer.close()
    token=null;paired.delete(runtime);emit('gesloten')
  }
  window.addEventListener('pagehide',close)
  signal?.addEventListener('abort',close,{once:true})
  data.onclose=close;data.onerror=close
  data.onmessage=e=>{if(e.data==='pong')lastPong=Date.now();else close()}
  peer.onconnectionstatechange=()=>{if(['closed','failed','disconnected'].includes(peer.connectionState))close()}
  function frame(v){
    if(closed||!v||data.readyState!=='open'||data.bufferedAmount>4096){close();return false}
    try{
      const call=check(runtime,gameId,callId),out=runtime.output,a=out.audio
      if(call.callProfile!==c.callProfile||call.phase!=='live'||a.context!==ctx||a.guestTrack?.readyState!=='live'||a.guestTrack.muted||
        a.guestTrack.enabled!==true||!a.enabled||a.disposed||out.error||!out.sessionReady)fail()
      // Guest and presenter after their existing mutes only. Excludes music,
      // jingles, backstage, the AI input and the separate presenter return.
      // The prepared programme gain also carries magic chimes. Use the
      // isolated speech-only gain fed by playPrepared, never that mix.
      const inputs=[a.guestGain,a.prepared?a.windowsSpeechGain:a.presenterGain]
      if(new Set(inputs).size!==2||inputs.some(n=>!n||n.context!==ctx)||
        nodes&&inputs.some((n,i)=>n!==nodes[i]))fail()
      if(!nodes){nodes=inputs;for(const n of nodes)n.connect(gate)}
      if(v.firstName&&(!allowName||v.firstName!==call.context?.callName))fail()
      const guestLevel=Math.max(0,Math.min(100,Math.round(a.meter('guest')*100)))
      data.send(JSON.stringify({frame:v,guestLevel}))
      const t=ctx.currentTime
      gate.gain.cancelScheduledValues(t);gate.gain.setValueAtTime(1,t)
      gate.gain.setValueAtTime(0,t+.25)
      emit('zendt')
      return true
    }catch{close();return false}
  }
  function tick(){
    try{
      const call=check(runtime,gameId,callId)
      if(closed||call.callProfile!==c.callProfile||data.readyState!=='open'||Date.now()-lastPong>1500)fail()
      if(Date.now()-pingAt>250){data.send('ping');pingAt=Date.now()}
      // Exercise the data channel while both audio gates are still closed.
      // These timestamps carry no name, samples or call metadata.
      if(!unbind&&data.bufferedAmount<2048)data.send('warm '+Date.now())
      if(unbind||call.phase!=='live'||!runtime.onAir||!runtime.output.sessionReady||
        runtime.output.status!=='live'||!runtime.output.guestReady())return
      if(gewoneOproep(call)&&!gewoneBron(runtime.output,call,Date.now()))return
      const name=allowName&&approvedName===call.context?.callName&&
        /^\p{L}[\p{L}\p{M}]*(?:[-’']\p{L}[\p{L}\p{M}]*)*$/u.test(approvedName||'')&&
        approvedName.length<=22?approvedName:undefined
      unbind=runtime.bindWindowsPresenter({gameId,callId,onFrame:frame,approvedFirstName:name})
    }catch{close()}
  }
  try{
    emit('verbinden')
    await peer.setLocalDescription(await peer.createOffer())
    for(let i=0;i<35&&peer.iceGatheringState!=='complete';i++)await delay(30)
    check(runtime,gameId,callId)
    if(closed)fail()
    const {epoch,drawnCount,lastNumber}=c.checkpoint
    offered=true
    const request=await post('offer',{gameId,callId,epoch,drawnCount,lastNumber,code,closure,naamToegestaan:optIn,sdp:peer.localDescription.sdp})
    if(closed){void post('stop',{key:request.key}).catch(()=>{});fail()}
    code='';token=request.key;allowName=optIn&&request.naamToegestaan===true
    const deadline=Date.now()+10000
    let answer
    do{
      if(closed||Date.now()>deadline)fail()
      check(runtime,gameId,callId)
      await delay(120)
      answer=(await post('answer')).answer
    }while(!answer)
    await peer.setRemoteDescription({type:'answer',sdp:answer})
    while(!closed&&data.readyState!=='open'&&Date.now()<deadline)await delay(30)
    if(closed||data.readyState!=='open')fail()
    lastPong=Date.now()
    emit('gereed');timer=setInterval(tick,40)
    tick()
    return {close}
  }catch{close();fail()}
}

// Place this control in a separate operator surface, never in the captured
// programme document. No code, name, or call ID is put into a URL or storage.
export function mountBelkoppeling(element,runtime){
  if(!allowed.includes(location.origin)||!runtime?.engine?.isOutput||runtime.engine.demo||
    !element||element.ownerDocument===document)fail()
  const doc=element.ownerDocument
  const create=(tag,text='')=>{
    const el=doc.createElement(tag);el.textContent=text;element.append(el);return el
  }
  create('h2','Vlampie in Unreal')
  create('p','Koppel het actieve gesprek vanuit Studio 31. Houd de beller privé tot de geluidscheck en toestemming rond zijn.')
  const code=create('input')
  code.type='password';code.autocomplete='off';code.maxLength=24
  code.placeholder='Tijdelijke code uit Studio 31'
  code.setAttribute('aria-label',code.placeholder)
  create('br')
  const label=create('label',' Alleen roepnaam tonen met toestemming van de ouder')
  const name=doc.createElement('input');name.type='checkbox';label.prepend(name)
  create('br')
  const start=create('button','Koppel uitvoer'),stop=create('button','Verbreek koppeling')
  const status=create('p','Nog niet gekoppeld.')
  status.setAttribute('role','status')
  const messages={verbinden:'Lokale verbinding controleren…',gereed:'Gekoppeld. Wacht op Live met Vlampie.',
    zendt:'Vrijgegeven gesprek wordt verzonden. Controleer beeld en geluid in Studio 31.',gesloten:'Verbinding gesloten.'}
  let pair,abort,disposed=false
  stop.disabled=true
  const onState=p=>{
    if(disposed)return
    status.textContent=messages[p]||'Controleer de verbinding.'
    code.disabled=name.disabled=start.disabled=p!=='gesloten'
    stop.disabled=p==='gesloten'
    if(p==='gesloten'){name.checked=false;pair=null}
  }
  start.onclick=async e=>{
    if(!e.isTrusted||disposed||start.disabled)return
    const secret=code.value.trim();code.value=''
    const attempt=abort=new AbortController()
    try{
      const current=await koppelUitzending({runtime,code:secret,naamToegestaan:name.checked,onState,signal:attempt.signal})
      if(disposed||abort!==attempt||attempt.signal.aborted)current.close()
      else pair=current
    }catch{
      if(disposed||abort!==attempt||attempt.signal.aborted)return
      onState('gesloten');status.textContent='Geen verbinding. Controleer de gekozen show, Windows-code en toestemming voor het lokale netwerk.'
    }
  }
  stop.onclick=e=>{if(e.isTrusted){abort?.abort();pair?.close()}}
  return ()=>{disposed=true;abort?.abort();pair?.close();code.value='';element.replaceChildren()}
}

// The user presses Ctrl+Alt+V in the existing output window. The popup is a
// blank child of the same trusted origin. It contains no stream or login UI.
export function installeerBelkoppeling(runtime){
  if(typeof window==='undefined'||window.self!==window.top||!allowed.includes(window.location?.origin)||
    !runtime?.engine?.isOutput)return ()=>{}
  let win,release
  function open(e){
    if(!e.isTrusted||!e.ctrlKey||!e.altKey||e.shiftKey||e.repeat||e.code!=='KeyV')return
    if(runtime.disposed||runtime.engine.demo||!runtime.engine.isOutput||!allowed.includes(window.location?.origin))return
    e.preventDefault()
    if(win&&!win.closed){win.focus();return}
    win=window.open('about:blank','_blank','popup,width=450,height=360')
    if(!win)return
    win.opener=null
    const doc=win.document
    doc.title='Gesprek naar Vlampie Studio'
    doc.body.style.cssText='font:16px/1.5 system-ui;color:#fff4ce;background:#081632;margin:22px'
    const container=doc.createElement('main');doc.body.append(container)
    release=mountBelkoppeling(container,runtime)
    for(const el of container.querySelectorAll('button,input[type=password]'))
      el.style.cssText='font:inherit;margin:7px 5px 7px 0;padding:7px 10px;border:0;border-radius:6px;max-width:90%'
    win.addEventListener('pagehide',release,{once:true})
  }
  window.addEventListener('keydown',open)
  return ()=>{window.removeEventListener('keydown',open);release?.();if(win&&!win.closed)win.close()}
}
