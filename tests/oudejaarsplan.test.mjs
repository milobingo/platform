import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultGamePlan,normalizeBingoPlan} from '../server/bingo-model.js'
import {normalizePlan,planIssues} from '../server/plan-model.js'
import {maakOudejaarsplan} from '../server/oudejaarsplan.js'
import {ShowRunner} from '../public/show-runner.js'
import {ShowDirector} from '../public/show-director.js'
import {normalizePlan as browserPlan} from '../public/plan-model.js'
import {splitSpeechText,MAX_SPEECH_CHUNK_CHARACTERS} from '../public/speech-text.js'
import {roundSpeech,prizeSpeech} from '../public/bingo-speech.js'

const rondes=plan=>plan.blocks.filter(b=>b.type==='round')
function bron() {
  const plan=defaultGamePlan(4)
  plan.title='Oefening oudejaar'
  for (const [i,r] of rondes(plan).entries()) {
    r.id='oefenronde-'+(i+1)
    r.interval=14
    r.operatorNotes='Notitie voor de regie'
  }
  plan.prizes[0].title='Voorbeeldprijs'
  plan.prizes[0].image='/api/planner/images/aaaaaaaa-0000-4000-b000-aaaaaaaaaaaa'
  return normalizeBingoPlan(plan)
}

const tijdlijn=[
  'v31-aftellen','v31-intro','v31-welkom','v31-uitleg-bingo','v31-uitleg-prijzen',
  ...[1,2,3].flatMap(n=>[
    'oefenronde-'+n,'v31-bel-winnaar-'+n,'v31-tussenverhaal-'+n,'v31-bel-loting-'+n,'v31-loting-'+n,
  ]),
  'v31-finaleverhaal','oefenronde-4','v31-bel-winnaar-4','v31-eindshow','v31-outro',
]

test('Vier bestaande rondes, bijbehorende prijzen en patronen blijven intact in een zelfstandige kopie',()=>{
  const oud=bron(),kopie=structuredClone(oud)
  const nieuw=maakOudejaarsplan(oud)
  assert.deepEqual(oud,kopie)
  assert.equal(nieuw.title,oud.title)
  assert.equal(nieuw.leadId,'vlampie')
  assert.equal(nieuw.cohostId,null)
  assert.deepEqual(rondes(nieuw),rondes(oud))
  assert.deepEqual(nieuw.prizes,oud.prizes)
  assert.deepEqual(nieuw.patterns,oud.patterns)
  assert.deepEqual(nieuw.blocks.map(b=>b.id),tijdlijn)
  assert.deepEqual(maakOudejaarsplan(nieuw),nieuw)
  assert.deepEqual(planIssues(nieuw),[])
  for (const normaliseer of [normalizePlan,normalizeBingoPlan,browserPlan]) {
    assert.deepEqual(normaliseer(nieuw),nieuw)
  }
  assert.doesNotMatch(JSON.stringify(nieuw),/pakjes|sinterklaas|\bmilo\b/i)
  rondes(nieuw)[0].goals[0].prizeId='aangepast'
  nieuw.patterns[0].cells.pop()
  nieuw.prizes[0].title='Wijziging'
  assert.deepEqual(oud,kopie)
})

test('Afwijkende patronen, kaartwissels of meldtermijnen krijgen geen onjuiste instructies',()=>{
  for (const wijzig of [
    p=>p.blocks.splice(p.blocks.indexOf(rondes(p)[3]),1),
    p=>rondes(p)[2].goals.reverse(),
    p=>{rondes(p)[2].goals[1].patternId='patroon-twee-rijen'},
    p=>{rondes(p)[0].newBoard=false},
    p=>{p.patterns[0].freeCenter=false},
    p=>{p.patterns[0].cells[0]=1},
    p=>{rondes(p)[3].goals[0].prizeId='ontbreekt'},
    p=>{rondes(p)[1].id='v31-loting-3'},
  ]) {
    const plan=bron()
    wijzig(plan)
    assert.throws(()=>maakOudejaarsplan(plan))
  }
  assert.throws(()=>maakOudejaarsplan(bron(),{claimSeconds:0}))
  const uitleg=maakOudejaarsplan(bron(),{claimSeconds:45}).blocks.find(b=>b.id==='v31-uitleg-bingo')
  assert.match(uitleg.explanationSteps[2].text,/45 seconden/)
})

test('De speler wacht op de stem, leest alle drie de patroonstappen en stopt op elk handmatig moment',()=>{
  const plan=maakOudejaarsplan(bron())
  const uitspraken=[],stops=[],doelen=[],patronen=[],volgorde=[]
  const director=new ShowDirector({
    config:{brandId:'vlampie'},
    onEvent(event) {
      if (event.type!=='speech') return
      const {id}=runner.block
      const {text}=event
      assert.equal(director.config.speakerId,'vlampie')
      if (director.flow?.kind==='planned') {
        uitspraken.push({id,text})
        if (id==='v31-uitleg-bingo') patronen.push(director.config.roundPatterns[director.config.goalIndex].id)
      }
      if (director.flow?.kind==='round' || director.flow?.kind==='prize') doelen.push(text)
    },
  })
  director.theme='showtime'
  const runner=new ShowRunner(director)
  assert.equal(runner.start(plan),true)
  director.tick(59)
  runner.tick(59)
  assert.equal(director.scene,'opening')
  assert.equal(uitspraken.length,0)
  // Technische afspeelproef. De bevestigingen hieronder stellen spelgebeurtenissen
  // voor. Er is geen netwerk, echte deelnemer, stemdienst of live oproep.
  let getrokken=0,wachtOpBal=0
  for (let t=0;t<3000 && runner.active;t++) {
    const {id}=runner.block
    if (volgorde.at(-1)!==id) volgorde.push(id)
    if (director.flow?.kind==='planned' && director.step.waitVoice) {
      const stap=director.step
      director.tick(120,{voiceBusy:true})
      runner.tick(120)
      assert.equal(director.step,stap)
      assert.equal(runner.block.id,id)
      assert.equal(runner.phase,'flow')
    }
    if (runner.phase==='waiting') {
      assert.equal(runner.block.type,'call')
      assert.equal(runner.block.advance,'manual')
      stops.push(id)
      runner.tick(900)
      assert.equal(runner.phase,'waiting')
      assert.equal(runner.block.id,id)
      assert.equal(runner.next(),true)
      continue
    }
    if (runner.phase==='drawing' && !director.flow) {
      if (director.drawn.length===runner.goal+1) {
        assert.equal(director.reportBingo('Oefenspeler'),true)
        assert.equal(director.resolveBingo(true,{checked:true}),true)
        getrokken++
      } else {
        wachtOpBal++
      }
    }
    const vorigeFlow=director.flow
    director.tick(1)
    runner.tick(1)
    if (!vorigeFlow && director.flow?.kind==='draw') {
      assert.equal(wachtOpBal,14)
      wachtOpBal=0
    }
  }
  assert.equal(runner.phase,'complete')
  assert.deepEqual(volgorde,tijdlijn)
  assert.equal(getrokken,10)
  assert.deepEqual(stops,tijdlijn.filter(id=>/^v31-(bel-|loting-)/.test(id)))
  assert.equal(stops.filter(id=>id.startsWith('v31-bel-')).length,7)
  assert.equal(stops.filter(id=>id.startsWith('v31-loting-')).length,3)
  assert.deepEqual(patronen,rondes(plan)[0].goals.map(g=>g.patternId))
  assert.deepEqual(doelen,rondes(plan).flatMap(r=>r.goals.flatMap(g=>[
    roundSpeech(r.title,plan.patterns.find(p=>p.id===g.patternId).title),
    prizeSpeech(plan.prizes.find(p=>p.id===g.prizeId).title),
  ])))
  const verwacht=plan.blocks.flatMap(b=>(b.explanationSteps || (b.text?[b]:[])).map(({text})=>({id:b.id,text})))
  assert.deepEqual(uitspraken,verwacht)
  for (const {id,text} of uitspraken) {
    const stukken=splitSpeechText(text)
    assert.equal(stukken.join(''),text,id)
    assert.ok(stukken.every(stuk=>stuk.trim() && Array.from(stuk).length<=MAX_SPEECH_CHUNK_CHARACTERS),id)
    assert.doesNotMatch(text,/Voorbeeldprijs|De hoofdprijs|Notitie voor de regie|\bhoofdprijs\b/)
  }
  const gesproken=uitspraken.map(u=>u.text).join('\n')
  for (const regel of [/elf uur/,/Duindorp/,/bovenste én de onderste rij/,/dertig seconden/,/beslisspel/,/rode knop/,/geldige, gekoppelde boekje/,/Doe je mee\?/]) {
    assert.match(gesproken,regel)
  }
  assert.ok(splitSpeechText(uitspraken.find(u=>u.id==='v31-finaleverhaal').text).length>=3)
  assert.equal(uitspraken.at(-1).id,'v31-outro')
})
