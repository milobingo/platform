import {CueLink} from '../momenten/ShowDesk.jsx'
import {Signal,useMoment} from '../momenten/Beeld.jsx'
import {rundownStop,rundownAdvanceError} from '../momenten/rundown.js'
import {DirecteUitslag,OudejaarsActie,SpelExport} from './OudejaarsSpellen.jsx';
import React, {useEffect,useRef,useState} from 'react'
import {motion,useReducedMotion,AnimatePresence} from 'motion/react'
import {
  ArrowRight,ArrowRightLeft,AudioLines,BellRing,Camera,Check,ChevronRight,
  CircleStop,CirclePlay,Clock3,CornerDownRight,ExternalLink,Film,Hand,
  Lightbulb,ListVideo,Maximize2,Mic,Monitor,Music2,Pause,Pencil,Play,PlugZap,
  RotateCcw,Send,SkipForward,Sparkles,Square,UsersRound,Video,
  Volume2,VolumeX,WandSparkles,X,ZoomIn
} from 'lucide-react'
import {drawControl} from './RegieWorkspace.jsx'
import {Stage} from './components.jsx'
import {startReadiness} from './start-readiness.js'
import {cueBlockReason} from './ShowCuePanel.jsx'
import {preview as rehearsalServices} from './studio-environment.js'
import {activeGoal} from '../server/bingo-model.js'
import {BLOCK_TYPES,formatDuration} from '../server/plan-model.js'
import {studio3DBinding,studio3DRequest} from './studio-3d-client.js'
import './regie-next.css'
import ManualCueBank from './ManualCueBank.jsx'
import PreShowControls from './PreShowControls.jsx'
import {preShowBlocksStart} from './preshow-view.js'

const shots = [
  ['wide','Totaal',1,50,50],['desk','Desk',1.45,50,41],
  ['portrait','Vlampie',2.12,49,39],['machine','Molen',2.85,21,48],
  ['led','Scorebord',1,50,50],['audience','Publiek',5.35,100,55]
]
const aliases={host:'desk',front:'portrait',board:'led',close:'portrait',draw:'machine',crane:'wide',orbit:'wide',tour:'wide'}
const shot=id=>shots.find(row=>row[0]===(aliases[id]||id))||shots[0]
const moves={'grand-intro':'Intro','grand-opening':'Studiotour','grand-finale':'Finale'}
const lights={warm:['Warm wit','#ffdfb4',''],ocean:['IJsblauw','#72dfff','hue-rotate(-18deg) saturate(.9)'],party:['Feest','#fb83d8','saturate(1.7) hue-rotate(27deg)'],gold:['Goud','#ffc44a','sepia(.53) saturate(1.5)']}
const pads=[['applaus','Applaus'],['bingo','Bingo!'],['bel','Bel'],['gong','Gong'],['draai','Trekking'],['overgang','Overgang'],['prijs','Prijs'],['finale','Finale']]
const tabs=[['host','Presentator',Mic],['speech','Spreekkaarten',ListVideo],['mix','Audio',AudioLines],['media','Media',Film],['lights','Licht',Lightbulb],['unreal','Unreal Engine',PlugZap]]
const digits=n=>String(n).padStart(2,'0')
const timeCode=ms=>[ms/3600000,ms/60000%60,ms/1000%60].map(n=>digits(Math.max(0,Math.floor(n)))).join(':')
const cls=(...items)=>items.filter(Boolean).join(' ')
const nums=Array.from({length:75},(_,n)=>n+1)
function Btn({icon:Icon,children,className,...props}){
  return <button type="button" className={cls('rn-btn',className)} {...props}>{Icon&&<Icon size={15}/>}{children}</button>
}
function Switch({label,checked,onChange,disabled}){
  return <button type="button" className="rn-toggle" role="switch" aria-checked={!!checked} disabled={disabled} onClick={()=>onChange(!checked)}>{label}<i/></button>
}

// Used in both the switcher and output. Camera framing is independent of the control transport.
export function RegieShot({camera='wide',number=null,light='warm',level=.8,caption='',zoom=1,gameId}){
  const [output,setOutput]=useState(null)
  useEffect(()=>{
    if(!gameId)return
    let disposed=false
    const load=()=>studio3DRequest(gameId).then(({state})=>{if(!disposed)setOutput(state)}).catch(()=>{})
    load()
    const timer=setInterval(load,500)
    return()=>{disposed=true;clearInterval(timer)}
  },[gameId])
  if(gameId&&output){
    caption=output.caption||''
    light=output.lighting
    level=output.level
    const framing=output.programme?.framing
    if(framing?.fov)zoom=Math.max(1,50/framing.fov)
  }
  const [id,,scale,x,y]=shot(camera),score=id==='led'
  return <div className="rn-feed">
    <img alt="" draggable="false" className={'rn-image'+(score?' rn-blurred':'')} src="/assets/brand/studio.webp"
       style={{transform:'scale('+scale*zoom+')',transformOrigin:x+'% '+y+'%',filter:'brightness('+(.2+level)+') '+(lights[light]?.[2]||'')+(score?' blur(8px) brightness(.42)':'')}}/>
    {score&&<div className="rn-graphics"><img src="/assets/brand/vlampie.webp" alt="Vlampie"/>{number?<strong>{number}</strong>:<img src="/assets/brand/logo.webp" alt="Bingoshow"/>}</div>}
    {caption&&<span className="rn-caption">{caption}</span>}
  </div>
}

function MonitorPane({gameId,slot,camera,rig,number,expand,expanded,caption,blend,reduced,moving}){
  const pgm=slot==='program',label=pgm?'Program':'Preview'
  const move=pgm?moving:rig?.preview?.move
  const framing=(pgm?rig?.programme:rig?.preview)?.framing
  const duration=reduced?0:blend
  return <div className={'rn-monitor rn-'+slot} aria-label={label}>
    <div className="rn-monitorhead">
      <b><i/>{label}</b>
      <span>{move?moves[move.move]||'Beweging':'CAM '+digits(shots.indexOf(shot(camera))+1)+' · '+shot(camera)[1]}</span>
      <Btn className="rn-ghost" icon={expanded?X:Maximize2} aria-label={label+(expanded?' sluiten':' vergroten')} onClick={expand}/>
    </div>
    <div className="rn-frame">{pgm&&<Signal id={gameId}/>}
      <AnimatePresence initial={false}>
        <motion.div key={camera} className="rn-feedlayer" initial={{opacity:duration?0:1}} animate={{opacity:1}} exit={{opacity:1,transition:{duration}}} transition={{duration}}>
          <motion.div className="rn-feedlayer" initial={false} animate={{scale:move&&move.status==='running'&&!reduced?1.12:1}} transition={{duration:move&&!reduced?3:0}}>
            <RegieShot camera={camera} light={rig?.lighting} level={rig?.level} number={number} zoom={framing?.fov?Math.max(1,50/framing.fov):1} caption={caption}/>
          </motion.div>
        </motion.div>
      </AnimatePresence>
      {move&&<div className="rn-move-label"><Video size={12}/>{pgm?(move.status==='paused'?'Pauze':Math.ceil((move.durationMs-move.positionMs)/1000)+' s'):'12 s'}</div>}
    </div>
  </div>
}

function Rundown({game,blocks,index,select,selected,jump,locked,go,onClose}){
  const ref=useRef(null)
  const block=blocks[selected]
  useEffect(()=>{
    const list=ref.current,row=list?.querySelectorAll('button.rn-cue')[index]
    if(row)list.scrollTo({top:Math.max(0,row.offsetTop-list.clientHeight*.35)})
  },[index])
  return <div className="rn-rundown rn-panel">
    <div className="rn-head"><h2><ListVideo/>Draaiboek</h2><span>{blocks.length} cues</span>
      {onClose?<Btn className="rn-ghost" icon={X} aria-label="Sluiten" onClick={onClose}/>:<Btn icon={Pencil} className="rn-ghost" aria-label="Draaiboek bewerken" onClick={()=>go('script')}/>}
    </div>
    <div ref={ref} className="rn-cues">
      {blocks.map((b,i)=><React.Fragment key={b.id||i}><button type="button" key={b.id||i} className={cls('rn-cue',i===index&&'rn-now',i<index&&'rn-past')} onClick={()=>select(i)} aria-pressed={i===selected}>
        <span>{i<index?<Check size={14}/>:i===index?<Play size={12} fill="currentColor"/>:digits(i+1)}</span>
        <div><strong>{b.title}</strong><small>{BLOCK_TYPES[b.type]?.short||b.type}
          {i===index?<b>NU</b>:b.type==='round'?' · '+(b.goals?.length||1)+((b.goals?.length||1)===1?' patroon':' patronen'):(b.seconds||b.duration)?' · '+formatDuration(b.seconds||b.duration):null}</small></div>
        {selected===i&&<ChevronRight size={14}/>}
      </button>{rehearsalServices&&<CueLink game={game} blocks={blocks} i={i} live/>}</React.Fragment>)}
    </div>
    <div className="rn-cuedetail">
      <div className="rn-kicker">Cue {digits(selected+1)}</div><strong>{block?.title}</strong>
      {block?.text&&<p title={block.text}>{block.text}</p>}
      <Btn icon={selected===index?RotateCcw:CirclePlay} disabled={locked||!block} onClick={()=>{jump(selected);onClose?.()}}>{selected===index?'Herstart cue':'Start deze cue'}</Btn>
      {onClose&&<Btn icon={Pencil} onClick={()=>go('script')}>Draaiboek bewerken</Btn>}
    </div>
  </div>
}

function BingoDesk({s,engine,run,go,jump,locked,control,reduced}){
  const state=s.game.state,goal=activeGoal(s.game),drawn=state.drawn||[],last=drawn.at(-1),first=s.game.plan.blocks.findIndex(b=>b.type==='round')
  const result=s.game.results.find(r=>r.id===state.resultId),windowOpen=state.window?.status==='open',claims=state.window?.claims||[]
  const gameFinished=s.game.status==='finished'
  const round=s.runner.kind==='round'&&s.runner.active
  const showClaim=windowOpen||!!result
  return <div className="rn-bingo rn-panel">
    <div className="rn-head"><h2><Sparkles/>Bingoregie</h2>
      <Btn className="rn-ghost" icon={UsersRound} title="Publiek en bellen" onClick={()=>go('audience')}>{s.game.books?.length||0}</Btn>
    </div>
    <div className="rn-bingobody">
      <OudejaarsActie game={s.game}/>
      <div className="rn-round">
        <motion.div className="rn-ball" key={last||0} initial={reduced?false:{scale:.8}} animate={{scale:1}}>{last||'–'}</motion.div>
        <div><strong>{goal?.round?.title||'Nog geen ronde'}</strong><small>{goal?.pattern?.title||'Klaar voor de trekking'}</small>
          <div className="rn-history" aria-label="Vorige nummers">{Array.from({length:5},(_,i)=><span key={i}>{drawn.at(-2-i)||'–'}</span>)}</div>
        </div>
      </div>
      {goal?.prize?.title&&<div className="rn-prize">Prijs <strong>{goal.prize.title}</strong></div>}
      {showClaim&&<div className="rn-claim" role="status">
        <strong>{result?'Uitslag':('Bingomelding · '+Math.max(0,Math.ceil((state.window.endsAt-s.now)/1000))+' s')}</strong>
        {claims.map(c=><span key={c.id}>{c.name} · {c.status==='valid'?'Geldig':c.status==='false'?'Ongeldig':'In controle'}</span>)}
        {result&&<><span>{result.winner?.name} · {result.prize?.title}</span><SpelExport game={s.game} result={result} disabled={!!control.readOnly}/><Btn className="rn-gold" icon={ArrowRight} disabled={s.working||engine.resultBusy||!!control.readOnly} onClick={()=>run(()=>result.oudejaarsSpel?engine.showRuntime.presentResult():engine.resultNext())}>{result.oudejaarsSpel?s.showRuntime?.manual?'Beslisspel bezig':'Speel beslisspel':'Verder met uitslag'}</Btn><DirecteUitslag game={s.game} result={result} engine={engine} run={run} disabled={s.working||!!control.readOnly}/></>}
      </div>}
      <div className="rn-between"><span className="rn-kicker">Nummerbord</span><strong>{drawn.length} / 75</strong></div>
      <div className="rn-numbers" aria-label="Nummerbord">{nums.map(n=><span key={n} className={last===n?'rn-last':drawn.includes(n)?'rn-drawn':''}>{n}</span>)}</div>
      <div className="rn-draw">
        <div className="rn-between"><strong>Trekking</strong><Switch disabled={control.drawHeld||!!control.readOnly} label="Automatisch" checked={s.autoDraw} onChange={v=>{engine.runner.autoDraw=v;engine.emit()}}/></div>
        {!round&&!showClaim?<Btn className="rn-blue" icon={CirclePlay} disabled={locked||first<0||gameFinished} onClick={()=>jump(first)}>Start bingoronde</Btn>:
          <Btn className="rn-gold" icon={Sparkles} title={control.reason} disabled={!control.canDraw} onClick={()=>run(()=>engine.draw())}>Volgende bal <kbd>N</kbd></Btn>}
        {round&&!showClaim&&<small role="status">{control.reason}</small>}
        {s.demo&&<Btn icon={BellRing} disabled={!goal||!last||showClaim||s.working||!round} title="Simuleer een melding van een deelnemer" onClick={()=>run(()=>engine.demoBingo())}>Test bingomelding</Btn>}
      </div>
    </div>
  </div>
}

function Mixer({engine,s,run}){
  const prev=useRef({})
  return <div className="rn-mix">
    {[['voice','Stem'],['music','Muziek'],['effects','Effecten']].map(([key,title])=>{
      const value=engine.bridge?.mixer?.[key]??80
      return <div className="rn-fader" key={key}>
        <Btn className="rn-ghost" icon={value?Volume2:VolumeX} aria-label={title+(value?' dempen':' activeren')} onClick={()=>{if(value)prev.current[key]=value;engine.setMix(key,value?0:prev.current[key]||75)}}/>
        <label>{title}<input type="range" min="0" max="100" aria-label={title} value={value} onChange={e=>engine.setMix(key,e.target.value)}/></label>
        <span>{value}%</span>
      </div>
    })}
    <div className="rn-options">
      <Switch label="Achtergrondmuziek" checked={s.backgroundMusic} onChange={v=>engine.setBackgroundMusic(v)}/>
      <Switch label="Geluid naar uitzending" disabled={!s.outputConnected&&!s.outputRouting} checked={s.outputRouting} onChange={v=>run(()=>engine.routeOutput(v))}/>
      <small>{s.outputConnected?'Uitzendvenster verbonden':'Open het uitzendvenster voor audio-uitvoer.'}</small>
    </div>
  </div>
}

function StudioTools({s,run,go,engine,rig,command,send,tab,setTab,audio,pad,setPad}){
  const [script,setScript]=useState(''),[asCaption,setAsCaption]=useState(false)
  const [preset,setPreset]=useState('')
  const speaking=s.voicePhase!=='idle'
  function play(id){
    audio.current?.pause()
    if(pad===id){setPad('');return}
    const track=new Audio('/assets/vlampie-v5/bank/audio/'+id+'.mp3')
    audio.current=track
    track.volume=(engine.bridge?.mixer?.effects??80)/100
    track.onended=()=>{if(audio.current===track)setPad('')}
    setPad(id)
    run(async()=>{try{await track.play()}catch{setPad('');throw Error('Het geluidsfragment kon niet afspelen.')}})
  }
  return <div className="rn-tools rn-panel">
    <div className="rn-tabs" role="group" aria-label="Regietools">
      {tabs.map(([id,label,Icon])=><Btn key={id} icon={Icon} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}{id==='media'&&pad&&' •'}</Btn>)}
      <Btn className="rn-more" icon={ExternalLink} onClick={()=>go('vlampie-v5')} title="Studiotechniek en alle uitgebreide regietools">Meer</Btn>
    </div>
    <div className="rn-toolbody">
      {tab==='host'&&<div className="rn-presenter">
        <div className="rn-person">
          <div className="rn-hosticon"><img alt="" src="/assets/brand/vlampie.webp"/></div>
          <div><strong>Vlampie</strong><small>{speaking?'Aan het woord':s.stage.movement?({wave:'Zwaaien',point:'Wijzen',cheer:'Juichen',bow:'Buigen'}[s.stage.movement.id]||'In beweging'):'Stand-by'}</small></div>
          {(speaking||s.stage.movement)&&<Btn icon={Square} aria-label="Stop presentator" onClick={()=>{engine.stopSpeech();engine.stopShowCue();command('actor.stop')}}/>}
        </div>
        <div className="rn-pose">{[['wave','Zwaai',Hand],['point','Wijs',CornerDownRight],['cheer','Juich',Sparkles],['bow','Buig',WandSparkles]].map(([id,title,icon])=>
          <Btn key={id} icon={icon} disabled={!!s.stage.movement} onClick={()=>run(()=>{engine.showCues?.assertManual();return command('actor.action',{actor:'vlampie',action:id})})}>{title}</Btn>)}</div>
        <div className="rn-say">
          <input value={script} aria-label="Directe tekst" maxLength={420} placeholder={asCaption?'Tekst in beeld…':'Wat mag Vlampie zeggen?'} onChange={e=>setScript(e.target.value)}/>
          <Btn icon={asCaption?Monitor:Mic} title={asCaption?'Wissel naar spraak':'Wissel naar tekst in beeld'} aria-label="Tekst in beeld" aria-pressed={asCaption} onClick={()=>setAsCaption(!asCaption)}/>
          <Btn className="rn-blue" icon={Send} disabled={asCaption?!script.trim()&&!rig?.caption:!script.trim()||speaking} onClick={()=>{
            if(asCaption){command('actor.caption',{text:script.trim()})}else run(()=>engine.speak(script.trim(),'vlampie','browser'))
            setScript('')
          }}>{asCaption?(script.trim()||!rig?.caption?'Toon':'Wis'):'Spreek'}</Btn>
        </div>
      </div>}
      {tab==='speech'&&<ManualCueBank s={s} operator={engine} run={run} live/>}
      {tab==='mix'&&<Mixer {...{engine,s,run}}/>}
      {tab==='media'&&<div className="rn-pads">{pads.map(([id,label])=><Btn key={id} aria-pressed={id===pad} icon={id===pad?Square:Music2} onClick={()=>play(id)}>{label}</Btn>)}<Btn icon={Film} onClick={()=>{engine.regieNextTab='media';go('vlampie-v5')}}>Mediabank</Btn></div>}
      {tab==='lights'&&<div className="rn-light">
        {Object.entries(lights).map(([id,[label,color]])=><Btn key={id} aria-pressed={rig?.lighting===id} onClick={()=>command('light.preset',{preset:id})}><i style={{background:color}}/>{label}</Btn>)}
        <label>Intensiteit<input type="range" aria-label="Intensiteit" min="0" max="100" value={Math.round((rig?.level??.8)*100)} onChange={e=>command('light.intensity',{value:Number(e.target.value)/100})}/>{Math.round((rig?.level??.8)*100)}%</label>
        <Btn icon={RotateCcw} onClick={()=>command('light.mode',{mode:'auto'})}>Herstel</Btn>
      </div>}
      {tab==='unreal'&&<div className="rn-unreal">
        <div className="rn-between"><strong>Unreal Engine · simulatie</strong><Switch label="3D-regie" checked={rig?.enabled} onChange={enabled=>send('configure',{enabled})}/></div>
        {[['engine','Unreal Engine'],['compositor','OBS Studio']].map(([role,label])=>{
          const on=!!rig?.[role]?.connected
          return <div className="rn-link" key={role}><i className={on?'rn-on':''}/><span><strong>{label}</strong><small>{on?'Gekoppeld':'Offline'}</small></span><Btn disabled={!rig?.enabled} onClick={()=>send(on?'revoke':'pair',{role})}>{on?'Ontkoppel':'Koppel'}</Btn></div>
        })}
        <div className="rn-preset">
          <label>Scènepreset
            <select aria-label="Unreal-scènepreset" value={preset} onChange={e=>setPreset(e.target.value)}>
              <option value="">Kies een scène</option><option value="opening">Opening</option>
              <option value="present">Presentatie</option><option value="draw">Trekking</option><option value="finale">Finale</option>
            </select>
          </label>
          <Btn icon={Camera} disabled={!rig?.engine?.connected||!preset} onClick={()=>{
            const [camera,light]={opening:['wide','gold'],present:['portrait','warm'],draw:['machine','ocean'],finale:['audience','party']}[preset]
            engine.setCamera(camera,false)
            command('camera.prepare',{camera})
            command('light.preset',{preset:light})
          }}>Voorbereiden</Btn>
          <small>{rig?.lastAction||'Lokaal · geen externe koppelingen'}</small>
        </div>
      </div>}
    </div>
  </div>
}

export default function RegieNext(props){
  return rehearsalServices?<RehearsalDesk {...props}/>:<ConnectedDesk {...props}/>
}

function RehearsalDesk({s,engine,run,go}){
  const reduced=useReducedMotion()
  const [rig,setRig]=useState(null),[tab,setTab]=useState('host'),[transition,setTransition]=useState('cut'),[expanded,setExpanded]=useState(''),[pad,setPad]=useState(''),[drawer,setDrawer]=useState(false),[elapsed,setElapsed]=useState(0),[blend,setBlend]=useState(0)
  const [toast,setToast]=useState(''),[duration,setDuration]=useState(.6)
  const audio=useRef(null),request=useRef(0),time=useRef(null),toolRef=useRef(null),previousCam=useRef(null)
  const {game,runner,stage}=s,blocks=game.plan.blocks,state=game.state,active=runner.active,paused=!!(state.paused||stage.paused),index=active?runner.index:-1
  const [selected,select]=useState(Math.max(0,index<0?s.selectedCue||0:index))
  const preview=rig?.preview?.camera||'portrait',program=rig?.programme?.camera||'wide',prepared=rig?.preview?.move,moving=['running','paused'].includes(rig?.cameraMove?.status)?rig.cameraMove:null
  const moments=useMoment(game.id)
  const toReveal=moments.call?.status==='waiting'&&index===state.blockIndex&&rundownStop(blocks[index])?.kind==='bel-loting'&&
    !rundownAdvanceError(game,moments,index+1,{rehearsal:true})
  const control=drawControl(s,engine),locked=(!toReveal&&(!!moments.call||!!moments.pending))||moments.display?.type==="draw"||s.working||state.window?.status==='open'||!!state.resultId||!!stage.movement||!!stage.showCue||!!stage.magic||!!s.showRuntime?.manual||control.mediaHeld||control.drawHeld||engine.director?.flow?.kind==='draw'
  const jump=i=>run(()=>engine.cue(i))
  const last=state.drawn?.at(-1)
  const tech=!!rig?.engine?.connected&&!!rig?.enabled,obs=!!rig?.compositor?.connected
  const blocked=!tech||!obs
  const update=async(body)=>{
    const seq=++request.current
    const result=await studio3DRequest(game.id,{body})
    if(seq===request.current)setRig(result.state)
    return result.state
  }
  const send=(action,fields)=>run(()=>update(studio3DBinding(rig,engine,action,fields)))
  const command=(type,payload={})=>send('command',{type,payload})
  function prepare(id){engine.setCamera(id,false);return command('camera.prepare',{camera:id})}
  function take(){
    if(blocked){setTab('unreal');return}
    setBlend(transition==='blend'?duration:0)
    run(async()=>{
      const next=await update(studio3DBinding(rig,engine,'command',prepared?{type:'camera.move.take',payload:{moveId:prepared.id}}:{type:'camera.take',payload:{camera:preview,transition,durationMs:Math.round(duration*1000)}}))
      engine.setCamera(next.programme.camera,true)
      engine.setCamera(program,false)
      await update(studio3DBinding(next,engine,'command',{type:'camera.prepare',payload:{camera:program}}))
    })
  }
  const startPause=()=>{if(game.status!=='finished'&&!s.working&&(active||!locked))run(()=>active?engine.pause(!paused):engine.start())}
  const stop=()=>{
    audio.current?.pause();setPad('')
    engine.runner.autoDraw=false
    if(moving)command('camera.move.cancel')
    run(()=>engine.stop())
    setToast('Show en geluid gestopt')
  }
  useEffect(()=>{
    const load=()=>update().catch(()=>setToast('Geen verbinding met de lokale studio.'))
    load()
    const timer=setInterval(load,500)
    return()=>{clearInterval(timer);request.current++;audio.current?.pause()}
  },[game.id])
  useEffect(()=>{
    if(rig&&previousCam.current==null){
      previousCam.current=program
      engine.setCamera(program,true)
    }else if(moving&&stage.camera!==program)engine.setCamera(program,true)
    else if(rig&&active&&stage.camera!==previousCam.current&&stage.camera){
      previousCam.current=stage.camera
      const camera=shot(stage.camera)[0]
      if(camera!==program&&!blocked)command('camera.take',{camera,transition:'cut',durationMs:0})
    }
  },[program,moving?.status,stage.camera,active,!!rig])
  useEffect(()=>{
    if(index>=0)select(index)
  },[index])
  useEffect(()=>{
    if(!active){setElapsed(0);time.current=null;return}
    const now=Date.now()
    if(paused&&time.current){
      const diff=now-time.current
      setElapsed(v=>v+diff)
      time.current=null
    }else if(!paused)time.current=now
  },[active,paused])
  useEffect(()=>{
    if(audio.current)audio.current.volume=(engine.bridge?.mixer?.effects??80)/100
  },[engine.bridge?.mixer?.effects])
  useEffect(()=>{
    if(tab!=='host')toolRef.current?.querySelector('.rn-tools')?.scrollIntoView({block:'nearest',behavior:reduced?'instant':'smooth'})
  },[tab])
  useEffect(()=>{if(s.error)setToast(s.error)},[s.error])
  useEffect(()=>{
    if(!toast)return
    const t=setTimeout(()=>{if(toast===engine.error){engine.error='';engine.emit()}setToast('')},4500)
    return()=>clearTimeout(t)
  },[toast])
  useEffect(()=>{
    const keys=e=>{
      if(e.key==='Escape'){setExpanded('');setDrawer(false);return}
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||expanded||drawer||e.target.closest?.('input,textarea,select,[contenteditable=true]'))return
      if(e.code==='Space'&&e.target.closest?.('button,a'))return
      if(e.code==='Space')startPause()
      else if(e.key.toLowerCase()==='t')take()
      else if(e.key.toLowerCase()==='n'&&control.canDraw)run(()=>engine.draw())
      else if(/^[1-6]$/.test(e.key))prepare(shots[Number(e.key)-1][0])
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown',keys)
    return()=>window.removeEventListener('keydown',keys)
  })
  const monitor=slot=><MonitorPane gameId={game.id} {...{slot,rig,reduced,moving,blend:slot==='program'?blend:0,expanded,number:last}} camera={slot==='program'?program:preview} caption={rig?.caption||''} expand={()=>setExpanded(expanded?'':slot)}/>
  const rundown={game,blocks,index,select,selected,jump,locked,go}
  return <div className="rn">
    <div className="rn-main">
      <Rundown {...rundown}/>
      <div className="rn-center" ref={toolRef}>
        <div className="rn-monitors">{monitor('preview')}{monitor('program')}</div>
        <div className="rn-switcher">
          <div className="rn-mode">{[['cut','Cut'],['blend','Mix']].map(([id,label])=><Btn key={id} aria-pressed={id===transition} onClick={()=>setTransition(id)}>{label}</Btn>)}</div>
          {transition==='blend'&&<select value={duration} aria-label="Overgangsduur" onChange={e=>setDuration(Number(e.target.value))}>{[.3,.6,1,2].map(n=><option key={n} value={n}>{String(n).replace('.',',')} s</option>)}</select>}
          <span>{blocked?'Controleer verbinding':prepared?moves[prepared.move]:shot(preview)[1]}{!blocked&&<ArrowRight size={14}/>}</span>
          <Btn className="rn-gold" icon={ArrowRightLeft} disabled={blocked} onClick={take}>TAKE <kbd>T</kbd></Btn>
        </div>
        <div className="rn-shotsection">
          <div className="rn-head"><h2><Camera/>Camera’s</h2>
            <Btn className="rn-ghost rn-zoom" icon={ZoomIn} title="Zoom op Preview" aria-label="Zoom op Preview" disabled={!!prepared} onClick={()=>{
              const fov=rig?.preview?.framing?.fov
              command('camera.prepare',{camera:preview,framing:{fov:fov===40?32:fov===32?50:40,offset:{x:0,y:0,z:0}}})
            }}>{rig?.preview?.framing?.fov===40?'1,25×':rig?.preview?.framing?.fov===32?'1,56×':'1×'}</Btn>
            {moving?<><Btn icon={moving.status==='running'?Pause:Play} onClick={()=>command('camera.move.'+(moving.status==='running'?'pause':'resume'))}>{moves[moving.move]}</Btn><Btn icon={Square} aria-label="Stop beweging" onClick={()=>command('camera.move.cancel')}/></>:
            <select aria-label="Camerabeweging voorbereiden" value={prepared?.move||''} onChange={e=>e.target.value?command('camera.move.prepare',{move:e.target.value,moveId:crypto.randomUUID()}):prepare('wide')}>
              <option value="">Camerabeweging</option>{Object.entries(moves).map(([id,label])=><option value={id} key={id}>{label} · 12 s</option>)}
            </select>}
          </div>
          <div className="rn-shots">{shots.map(([id,label],i)=><button type="button" key={id} className={cls('rn-shot',preview===id&&'rn-preview',program===id&&'rn-program')} aria-pressed={preview===id} onClick={()=>prepare(id)} title={label+' in preview · '+(i+1)}>
            <RegieShot camera={id} number={last} light={rig?.lighting} level={rig?.level}/>
            <span>{i+1}</span><strong>{label}</strong>
          </button>)}</div>
        </div>
        <StudioTools {...{s,run,go,engine,rig,command,send,tab,setTab,audio,pad,setPad}}/>
      </div>
      <BingoDesk {...{s,engine,run,go,jump,locked,control,reduced}}/>
    </div>
    <div className="rn-transport">
      <Btn className="rn-open" icon={ListVideo} aria-label="Draaiboek" onClick={()=>setDrawer(true)}/>
      <div className="rn-time"><Clock3 size={17}/><div><strong>{timeCode(elapsed+(time.current?s.now-time.current:0))}</strong><small>{active?(paused?'Gepauzeerd':blocks[index]?.title):game.status==='running'?'Gestopt':'Stand-by'}</small></div></div>
      <Btn className="rn-blue" icon={active&&!paused?Pause:Play} title="Spatiebalk" disabled={s.working||game.status==='finished'||(!active&&locked)} onClick={startPause}>{active?(paused?'Hervat':'Pauze'):game.status==='finished'?'Afgelopen':game.status==='running'?'Hervat show':'START BINGO'}</Btn>
      <Btn icon={SkipForward} aria-label="Volgende cue" disabled={locked||!active||paused} onClick={()=>run(()=>engine.nextCue())}>Volgende cue</Btn>
      <button type="button" className="rn-status" onClick={()=>{setTab('unreal');toolRef.current?.querySelector('.rn-tools')?.scrollIntoView({block:'nearest'})}} aria-label="Verbindingen met Unreal Engine en OBS">
        <span><i className={tech?'rn-on':''}/>Unreal Engine</span><span><i className={obs?'rn-on':''}/>OBS</span><small>Simulatie</small>
      </button>
      <Btn icon={CircleStop} className="rn-stop" onClick={stop} aria-label="Noodstop">Noodstop</Btn>
    </div>
    {toast&&<button type="button" className="rn-toast" onClick={()=>{engine.error='';engine.emit();setToast('')}}><span role="alert">{toast}</span><X size={15}/></button>}
    {expanded&&<div className="rn-overlay" role="dialog" aria-modal="true" aria-label="Monitor" onClick={()=>setExpanded('')}>{monitor(expanded)}</div>}
    {drawer&&<div className="rn-overlay rn-drawer" role="dialog" aria-modal="true" aria-label="Draaiboek" onClick={e=>{if(e.currentTarget===e.target)setDrawer(false)}}><Rundown {...rundown} onClose={()=>setDrawer(false)}/></div>}
  </div>
}

// A normal Next session uses the two existing 2D stages. A preview selection
// never touches Program, the output bridge or a 3D pairing endpoint.
function LiveMonitor({slot,state,expand,expanded}){
  const name=slot==='program'?'Program':'Preview'
  return <section className={'rn-monitor rn-'+slot} aria-label={name}>
    <div className="rn-monitorhead">
      <b><i/>{name}</b>
      <span>{state.camera==='tour'?'Studiotour':shot(state.camera)[1]}</span>
      <Btn className="rn-ghost" icon={expanded?X:Maximize2} aria-label={name+(expanded?' sluiten':' vergroten')} onClick={expand}/>
    </div>
    <div className="rn-frame">
      <Stage state={state}/>
      {slot==='program'&&state.gameId&&<Signal id={state.gameId}/>}
    </div>
  </section>
}

function LiveTools({engine,s,run,go,readOnly}){
  const [tab,setTab]=useState('host'),[script,setScript]=useState('')
  const speaking=s.voicePhase!=='idle'
  const blocked=readOnly||!!cueBlockReason(s,engine)
  return <div className="rn-tools rn-panel">
    <div className="rn-tabs" role="group" aria-label="Regietools">
      <Btn icon={Mic} aria-pressed={tab==='host'} onClick={()=>setTab('host')}>Presentator</Btn>
      <Btn icon={AudioLines} aria-pressed={tab==='mix'} onClick={()=>setTab('mix')}>Audio</Btn>
      <Btn icon={ListVideo} aria-pressed={tab==='speech'} onClick={()=>setTab('speech')}>Spreekkaarten</Btn>
      <Btn icon={UsersRound} onClick={()=>go('audience')}>Publiek & bellen</Btn>
      <Btn icon={ExternalLink} className="rn-more" onClick={()=>go('live/'+s.game.id+'/uitgebreid')}>Alle functies</Btn>
    </div>
    <div className="rn-toolbody">
      {tab==='speech'?<fieldset disabled={readOnly}><ManualCueBank s={s} operator={engine} run={run} live/></fieldset>:tab==='mix'?<fieldset disabled={readOnly}><Mixer {...{engine,s,run}}/></fieldset>:<div className="rn-presenter">
        <div className="rn-person">
          <div className="rn-hosticon"><img alt="" src="/assets/brand/vlampie.webp"/></div>
          <div><strong>Vlampie</strong><small>{speaking?'Stem actief':s.stage.movement?'In beweging':'Stand-by'}</small></div>
          {speaking&&<Btn icon={Square} aria-label="Stop stem" onClick={()=>run(()=>engine.stopSpeech())}/>}
          {s.stage.movement&&<Btn icon={Square} aria-label="Stop beweging" onClick={()=>run(()=>engine.stopShowCue())}/>}
        </div>
        <div className="rn-pose">{[['wave','Zwaai',Hand],['point','Wijs',CornerDownRight],['cheer','Juich',Sparkles],['bow','Buig',WandSparkles]].map(([id,title,icon])=>
          <Btn key={id} icon={icon} disabled={blocked} onClick={()=>run(()=>engine.setMotion(id))}>{title}</Btn>)}</div>
        <div className="rn-say">
          <input value={script} aria-label="Directe tekst" placeholder="Wat mag Vlampie zeggen?" onChange={e=>setScript(e.target.value)}/>
          <Btn className="rn-blue" icon={Mic} disabled={readOnly||speaking||!script.trim()||s.voiceMode!=='ai'||!s.apiStatus?.configured||engine.liveCalls?.onAir||engine.liveCalls?.switchingLive} onClick={()=>run(()=>engine.speak(script.trim(),'vlampie','ai'))}>Spreek</Btn>
        </div>
      </div>}
    </div>
  </div>
}

function ConnectedDesk({s,engine,run,go}){
  const {game,runner,stage}=s, {state}=game, blocks=game.plan.blocks
  const active=runner.active, index=active?runner.index:-1, paused=state.paused||stage.paused
  const [selected,select]=useState(Math.max(0,active?index:s.selectedCue||0))
  const [drawer,setDrawer]=useState(false),[expanded,setExpanded]=useState('')
  const reduced=useReducedMotion()
  const pending=useRef(false)
  const [busy,setBusy]=useState(false)
  const running=game.status==='running', finished=game.status==='finished'
  const control=drawControl(s,engine), lease=state.control
  const now=engine.serverNow()
  const other=lease&&lease.id!==engine.clientId&&lease.until>now
  const recover=running&&(!active||!lease||lease.id!==engine.clientId||!(lease.until>now))
  const readOnly=!!(busy||s.working||finished||other||recover||!s.serverStatusVerified)
  const held=!!(state.window?.status==='open'||state.resultId||state.pending||state.callId||engine.liveCalls?.active||engine.calls?.held||
    control.mediaHeld||control.drawHeld||s.presentationReplay||s.showRuntime?.manual||stage.movement||stage.showCue||stage.magic||engine.director?.flow?.kind==='draw')
  const locked=readOnly||held||!active
  const readiness=!active&&!running?startReadiness(s,engine.liveCalls?.getSnapshot?.()||{}):null
  const preShowMoment=useMoment(game.id),preShowHeld=!active&&!running&&preShowBlocksStart(preShowMoment.preShow)
  const startBlocked=!!(busy||s.working||other||finished||preShowHeld||(!recover&&(!active?!readiness?.canStart:engine.calls?.held||paused&&held)))
  const preview=engine.previewStage(), previewId=aliases[preview.camera]||preview.camera
  const invoke=fn=>{
    if(pending.current||engine.game.id!==game.id||engine.demo)return
    pending.current=true
    setBusy(true)
    return run(async()=>{try{await fn()}finally{pending.current=false;setBusy(false)}})
  }
  const jump=i=>{if(!locked)invoke(()=>engine.cue(i))}
  const changeCamera=id=>engine.setCamera(id,false)
  const take=()=>{if(!readOnly)invoke(()=>engine.takeScene())}
  const toggle=()=>{if(!startBlocked)invoke(()=>recover?engine.resumeRegie():active?engine.pause(!paused):engine.start())}
  const stop=()=>run(()=>engine.stop())
  const drawReady=control.canDraw&&!locked
  const reason=other?'Ander regievenster actief':recover?'Hervat eerst de bestaande regie':control.reason
  const pickTransition=type=>{engine.cameraTransition=type;engine.emit()}
  useEffect(()=>{if(index>=0)select(index)},[index])
  useEffect(()=>{
    const key=e=>{
      if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
      if(expanded||drawer){if(e.key==='Escape'){setExpanded('');setDrawer(false)}return}
      if(e.target.closest?.('input,textarea,select,button,a,[contenteditable=true],[role=dialog]')||document.querySelector('[aria-modal=true]'))return
      if(e.key==='Escape')stop()
      else if(e.code==='Space'&&active&&!recover)toggle()
      else if(e.key.toLowerCase()==='t')take()
      else if(e.key.toLowerCase()==='n'&&drawReady)invoke(()=>engine.draw())
      else if(/^[1-6]$/.test(e.key))changeCamera(shots[Number(e.key)-1][0])
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  const monitor=slot=><LiveMonitor {...{slot,expanded}} state={slot==='program'?stage:preview} expand={()=>setExpanded(expanded?'':slot)}/>
  const rundown={game,blocks,index,select,selected,jump,locked,go}
  const status=other||recover?reason:preShowHeld?'Rond de introfilm af of kies bewust WACHTBEELD voordat je START BINGO gebruikt.':readiness?.blockers[0]?.detail||((control.drawHeld||control.mediaHeld)&&control.reason)
  return <div className="rn rn-connected">
    <div className="rn-main">
      <Rundown {...rundown}/>
      <div className="rn-center">
        <div className="rn-monitors">{monitor('preview')}{monitor('program')}</div>
        <div className="rn-switcher">
          <div className="rn-mode">{[['cut','Cut'],['smooth','Mix']].map(([id,label])=><Btn key={id} aria-pressed={stage.cameraTransition===id} onClick={()=>pickTransition(id)}>{label}</Btn>)}</div>
          <span>{s.previewSceneId||shot(previewId)[1]}<ArrowRight size={14}/></span>
          <Btn className="rn-gold" icon={ArrowRightLeft} disabled={readOnly} onClick={take}>TAKE <kbd>T</kbd></Btn>
        </div>
        <div className="rn-shotsection">
          <div className="rn-head"><h2><Camera/>Camera’s</h2><small>{s.outputConnected?'Uitzendvenster verbonden':'Geen bevestigde uitvoer'}</small></div>
          <div className="rn-shots">{shots.map(([id,label,scale,x,y],i)=><button key={id} type="button" aria-pressed={previewId===id} onClick={()=>changeCamera(id)}
            className={cls('rn-shot',previewId===id&&'rn-preview',stage.camera===id&&'rn-program')} title={label+' in Preview · '+(i+1)}>
            <img className="rn-image" src="/assets/studio-master-v14.webp" style={{transform:'scale('+scale+')',transformOrigin:x+'% '+y+'%'}} alt=""/>
            <span>{i+1}</span><strong>{label}</strong>
          </button>)}</div>
        </div>
        {status&&<div className="rn-live-status" role="status">{status}{readiness?.blockers.length>0&&<Btn onClick={()=>go('script/check')}>Startcheck</Btn>}</div>}
        <PreShowControls {...{s,engine,readOnly,startBlocked}} onStart={toggle}/><LiveTools {...{s,engine,run,go,readOnly}}/>
      </div>
      <BingoDesk {...{s,engine,run,go,jump,locked,reduced}} control={{...control,reason,canDraw:drawReady,readOnly:readOnly||!active}}/>
    </div>
    <div className="rn-transport">
      <Btn className="rn-open" icon={ListVideo} aria-label="Draaiboek" onClick={()=>setDrawer(true)}/>
      <div className="rn-time"><Clock3 size={17}/><div><strong>{new Date(now).toLocaleTimeString('nl-NL',{timeZone:'Europe/Amsterdam'})}</strong><small>{active?blocks[index]?.title:game.title}</small></div></div>
      <Btn className="rn-blue" icon={active&&!paused&&!recover?Pause:Play} disabled={startBlocked} onClick={toggle}>{finished?'Afgelopen':recover?'Hervat regie':active?(paused?'Hervat':'Pauze'):'START BINGO'}</Btn>
      <Btn icon={SkipForward} aria-label="Volgende cue" disabled={locked||paused} onClick={()=>invoke(()=>engine.nextCue())}>Volgende cue</Btn>
      <button type="button" className="rn-status" onClick={()=>go('live/'+s.game.id+'/uitgebreid')}><span><i className={s.outputConnected?'rn-on':''}/>Uitgebreide regie</span></button>
      <Btn icon={CircleStop} className="rn-stop" onClick={stop} aria-label="Noodstop">Noodstop</Btn>
    </div>
    {(s.error||s.notice)&&<button type="button" className="rn-toast" onClick={()=>{engine.error='';engine.notice='';engine.emit()}}><span role={s.error?'alert':'status'}>{s.error||s.notice}</span><X size={15}/></button>}
    {expanded&&<div className="rn-overlay" role="dialog" aria-modal="true" aria-label="Monitor" onClick={()=>setExpanded('')}>{monitor(expanded)}</div>}
    {drawer&&<div className="rn-overlay rn-drawer" role="dialog" aria-modal="true" aria-label="Draaiboek" onClick={e=>{if(e.currentTarget===e.target)setDrawer(false)}}><Rundown {...rundown} onClose={()=>setDrawer(false)}/></div>}
  </div>
}
